"""Offline outbox journal drafts (owner order 2026-11-27, empire-wide
offline option — Cluster A, Bookkeeping).

The conservative offline scope for the books: entries captured offline
queue on the device and sync as DRAFTS only. These tests pin the server
half of that contract on POST /ledger/journal-entries:

- a payload carrying the queue's client_key is ALWAYS stored as a draft
  (status "draft", no entry number, nobody recorded as having posted it),
  even when the payload asks for post=true and the caller is the owner;
- the client_key dedupes through the ledger's idempotency key, so a
  retried sync returns the same draft instead of creating a second one;
- entries WITHOUT a client_key behave exactly as before (owner + post
  still posts), so the online flow is untouched.

Direct-call tests: no mongod, no network. The router endpoint is awaited
directly with a fake user dict and an in-memory FakeDB monkeypatched in
(harness shared with the sibling lanes, copied from
tests/test_period_close_lock.py).

Run from the backend directory with:
    python -m pytest tests/test_offline_journal_drafts.py
"""
import asyncio
import copy
import os
import sys
import uuid
from types import SimpleNamespace

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("MONGO_URL", "mongodb://127.0.0.1:27017")
os.environ.setdefault("DB_NAME", "test")
os.environ.setdefault("JWT_SECRET", "test-secret")

import pytest
from fastapi import HTTPException  # noqa: F401  (harness parity)

from lib.base import Scoped
from lib.coa import seed_coa
from routers import ledger as ledger_router

TID = "tenant-offline"
OWNER = {"id": "user-owner", "email": "owner@test.com", "name": "Olivia Owner",
         "role": "owner", "tenant_id": TID}
T0 = "2026-11-27T09:00:00+00:00"


def run(coro):
    return asyncio.run(coro)


# ============================ FakeDB ============================
_MISSING = object()


def _matches(doc, query):
    for key, cond in (query or {}).items():
        val = doc.get(key, _MISSING)
        if isinstance(cond, dict) and cond and all(k.startswith("$") for k in cond):
            for op, operand in cond.items():
                if op == "$in":
                    if val is _MISSING or val not in operand:
                        return False
                elif op == "$ne":
                    if val is not _MISSING and val == operand:
                        return False
                elif op == "$gte":
                    if val is _MISSING or not val >= operand:
                        return False
                elif op == "$lte":
                    if val is _MISSING or not val <= operand:
                        return False
                elif op == "$lt":
                    if val is _MISSING or not val < operand:
                        return False
                elif op == "$gt":
                    if val is _MISSING or not val > operand:
                        return False
                else:
                    raise NotImplementedError(f"FakeDB: operator {op}")
        else:
            if val is _MISSING or val != cond:
                return False
    return True


def _set_path(doc, path, value):
    parts = path.split(".")
    cur = doc
    for p in parts[:-1]:
        cur = cur.setdefault(p, {})
    cur[parts[-1]] = copy.deepcopy(value)


def _get_path(doc, path):
    cur = doc
    for p in path.split("."):
        if not isinstance(cur, dict):
            return None
        cur = cur.get(p)
    return cur


def _apply_update(doc, update):
    for op, fields in (update or {}).items():
        if op == "$set":
            for k, v in fields.items():
                _set_path(doc, k, v)
        elif op == "$inc":
            for k, v in fields.items():
                _set_path(doc, k, (_get_path(doc, k) or 0) + v)
        elif op == "$push":
            for k, v in fields.items():
                lst = _get_path(doc, k)
                if lst is None:
                    _set_path(doc, k, [])
                    lst = _get_path(doc, k)
                lst.append(copy.deepcopy(v))
        else:
            raise NotImplementedError(f"FakeDB: update operator {op}")


def _project(doc, projection):
    if not projection:
        return copy.deepcopy(doc)
    exc = [k for k, v in projection.items() if not v]
    out = copy.deepcopy(doc)
    for k in exc:
        out.pop(k, None)
    return out


class FakeCursor:
    def __init__(self, docs):
        self._docs = list(docs)

    def sort(self, spec):
        items = [spec] if isinstance(spec, tuple) else list(spec)
        for field, direction in reversed(items):
            self._docs.sort(key=lambda d: (d.get(field) is None, d.get(field)),
                            reverse=(direction < 0))
        return self

    def limit(self, n):
        if n:
            self._docs = self._docs[:n]
        return self

    async def to_list(self, length=None):
        docs = self._docs if length is None else self._docs[:length]
        return copy.deepcopy(docs)

    # Merge-train (2026-11-14): main's lock guard async-iterates find
    # cursors; the fake cursor supports it like motor's.
    def __aiter__(self):
        async def gen():
            for d in self._docs:
                yield d
        return gen()


class FakeAggCursor:
    def __init__(self, docs):
        self._docs = docs

    async def to_list(self, length=None):
        return copy.deepcopy(self._docs)


class FakeCollection:
    def __init__(self, name):
        self.name = name
        self.docs = []

    async def find_one(self, query=None, projection=None):
        for d in self.docs:
            if _matches(d, query):
                return _project(d, projection)
        return None

    def find(self, query=None, projection=None):
        return FakeCursor([_project(d, projection) for d in self.docs
                           if _matches(d, query)])

    async def insert_one(self, doc):
        doc = copy.deepcopy(doc)
        doc.setdefault("_id", uuid.uuid4().hex)
        self.docs.append(doc)
        return SimpleNamespace(inserted_id=doc["_id"])

    async def insert_many(self, docs):
        ids = []
        for d in docs:
            res = await self.insert_one(d)
            ids.append(res.inserted_id)
        return SimpleNamespace(inserted_ids=ids)

    async def update_one(self, query, update, upsert=False):
        for d in self.docs:
            if _matches(d, query):
                _apply_update(d, update)
                return SimpleNamespace(matched_count=1, modified_count=1)
        return SimpleNamespace(matched_count=0, modified_count=0)

    async def update_many(self, query, update):
        n = 0
        for d in self.docs:
            if _matches(d, query):
                _apply_update(d, update)
                n += 1
        return SimpleNamespace(matched_count=n, modified_count=n)

    async def count_documents(self, query=None):
        return sum(1 for d in self.docs if _matches(d, query))

    async def find_one_and_update(self, query, update, upsert=False,
                                  return_document=False):
        for d in self.docs:
            if _matches(d, query):
                _apply_update(d, update)
                return copy.deepcopy(d)
        if upsert:
            new = {k: copy.deepcopy(v) for k, v in (query or {}).items()
                   if not isinstance(v, dict)}
            _apply_update(new, update)
            new.setdefault("_id", uuid.uuid4().hex)
            self.docs.append(new)
            return copy.deepcopy(new)
        return None

    def aggregate(self, pipeline):
        rows = [copy.deepcopy(d) for d in self.docs]
        for stage in pipeline:
            if "$match" in stage:
                rows = [d for d in rows if _matches(d, stage["$match"])]
            elif "$group" in stage:
                spec = stage["$group"]
                idf = spec["_id"]
                field = idf[1:] if isinstance(idf, str) and idf.startswith("$") else idf
                groups = {}
                for d in rows:
                    g = groups.setdefault(d.get(field), {"_id": d.get(field)})
                    for out_f, expr in spec.items():
                        if out_f == "_id":
                            continue
                        src = expr["$sum"]
                        sf = src[1:] if isinstance(src, str) and src.startswith("$") else src
                        g[out_f] = g.get(out_f, 0) + (d.get(sf) or 0)
                rows = list(groups.values())
            else:
                raise NotImplementedError(f"FakeDB aggregate: {stage}")
        return FakeAggCursor(rows)


class FakeDB:
    def __init__(self):
        object.__setattr__(self, "_colls", {})

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        colls = object.__getattribute__(self, "_colls")
        if name not in colls:
            colls[name] = FakeCollection(name)
        return colls[name]



# ============================ fixtures ============================
@pytest.fixture()
def env(monkeypatch):
    fake = FakeDB()
    monkeypatch.setattr(ledger_router, "db", fake)
    run(fake.tenants.insert_one({"id": TID, "name": "Offline Shop", "settings": {},
                                 "created_at": T0}))
    run(seed_coa(Scoped(fake.accounts, TID), "barbershop"))
    codes = {a["code"] for a in fake.accounts.docs if a["tenant_id"] == TID}
    assert {"1020", "5300"} <= codes
    return fake


LINES = [{"account_code": "5300", "debit": 42.50, "credit": 0},
         {"account_code": "1020", "debit": 0, "credit": 42.50}]


def create(env, user=OWNER, **kw):
    body = ledger_router.EntryBody(**kw)
    return run(ledger_router.create_entry(body, user))


def stored_entries(env):
    return [d for d in env.journal_entries.docs if d["tenant_id"] == TID]


# ============================ tests ============================
def test_offline_entry_with_post_true_still_lands_as_draft(env):
    e = create(env, entry_date="2026-11-27", memo="Field fix", lines=LINES,
               post=True, client_key="fc_test_1")
    assert e["status"] == "draft"
    assert e["number"] is None
    assert e["posted_by"] is None
    assert e["posted_at"] is None
    assert e["source"] == "offline_queue"
    assert e["idempotency_key"] == "offline:fc_test_1"


def test_offline_sync_retry_returns_same_draft_no_duplicate(env):
    first = create(env, entry_date="2026-11-27", memo="Field fix", lines=LINES,
                   post=False, client_key="fc_test_2")
    again = create(env, entry_date="2026-11-27", memo="Field fix", lines=LINES,
                   post=True, client_key="fc_test_2")
    assert again["id"] == first["id"]
    assert again["status"] == "draft"
    assert len(stored_entries(env)) == 1


def test_two_distinct_offline_entries_both_land_as_drafts(env):
    create(env, entry_date="2026-11-27", memo="One", lines=LINES, client_key="fc_a")
    create(env, entry_date="2026-11-27", memo="Two", lines=LINES, client_key="fc_b")
    rows = stored_entries(env)
    assert len(rows) == 2
    assert all(r["status"] == "draft" for r in rows)


def test_online_entry_without_client_key_still_posts_for_owner(env):
    e = create(env, entry_date="2026-11-27", memo="Normal online", lines=LINES,
               post=True)
    assert e["status"] == "posted"
    assert e["source"] == "manual"
    assert e["idempotency_key"] is None


def test_offline_draft_can_be_posted_later_through_normal_flow(env):
    e = create(env, entry_date="2026-11-27", memo="Review me", lines=LINES,
               client_key="fc_test_3")
    posted = run(ledger_router.post_entry(e["id"], None, OWNER))
    assert posted["status"] == "posted"
