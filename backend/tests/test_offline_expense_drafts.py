"""Offline legacy expense-note drafts (owner ruling 2026-11-27 ~09:47 CST).

The legacy expense-note queue syncs through POST /vendors/expenses.
These tests pin the draft-only contract on vendors.create_expense,
cloned from tests/test_offline_journal_drafts.py and run against the
REAL ledger lib (no faked posting seam):

- an expense carrying the queue's client_key ALWAYS lands as a draft
  (expense status "draft", entry_number None; underlying journal entry
  status "draft", number None), even when the payload asks to post;
- a retried sync returns the same draft — no duplicate expense, no
  duplicate journal entry;
- expenses WITHOUT a client_key behave exactly as before (online
  direct expense still posts and gets an entry number);
- a human can post a synced draft later through the new
  POST /vendors/expenses/{id}/post flow (vendors.post_expense).

Direct-call tests: no mongod, no network. The router endpoint is awaited
directly with a fake user dict and an in-memory FakeDB monkeypatched in
(harness copied from tests/test_offline_journal_drafts.py).

Run from the backend directory with:
    python -m pytest tests/test_offline_expense_drafts.py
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
from routers import vendors as vendors_router

TID = "tenant-offline"
TID2 = "tenant-offline-2"
OWNER = {"id": "user-owner", "email": "owner@test.com", "name": "Olivia Owner",
         "role": "owner", "tenant_id": TID}
OWNER2 = {"id": "user-owner2", "email": "other@test.com", "name": "Omar Other",
          "role": "owner", "tenant_id": TID2}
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
    monkeypatch.setattr(vendors_router, "db", fake)
    for tid, name in ((TID, "Offline Shop"), (TID2, "Other Shop")):
        run(fake.tenants.insert_one({"id": tid, "name": name, "settings": {},
                                     "created_at": T0}))
        run(seed_coa(Scoped(fake.accounts, tid), "barbershop"))
    codes = {a["code"] for a in fake.accounts.docs if a["tenant_id"] == TID}
    assert {"1020", "5700"} <= codes
    return fake


def create(user=OWNER, **kw):
    base = {"vendor": "Supply House", "amount": 42.50, "description": "tape",
            "category_code": "5700", "expense_date": "2026-11-27"}
    base.update(kw)
    return run(vendors_router.create_expense(vendors_router.ExpenseBody(**base), user))


def stored_expenses(env, tid=TID):
    return [d for d in env.expenses.docs if d["tenant_id"] == tid]


def stored_entries(env, tid=TID):
    return [d for d in env.journal_entries.docs if d["tenant_id"] == tid]


# ============================ tests ============================
def test_offline_expense_with_post_true_still_lands_as_draft(env):
    e = create(post=True, draft=False, client_key="fc_exp_1")
    assert e["status"] == "draft"
    assert e["entry_number"] is None
    assert e["entry_id"]
    (entry,) = stored_entries(env)
    assert entry["status"] == "draft"
    assert entry["number"] is None
    assert entry["posted_by"] is None
    assert entry["source"] == "offline_queue"
    assert entry["idempotency_key"] == "offline:fc_exp_1"


def test_offline_expense_sync_retry_returns_same_draft_no_duplicate(env):
    first = create(client_key="fc_exp_2")
    again = create(post=True, client_key="fc_exp_2")
    assert again["id"] == first["id"]
    assert again["status"] == "draft"
    assert again["entry_number"] is None
    assert len(stored_expenses(env)) == 1
    assert len(stored_entries(env)) == 1


def test_two_distinct_offline_expenses_both_land_as_drafts(env):
    create(client_key="fc_exp_a")
    create(client_key="fc_exp_b")
    assert len(stored_expenses(env)) == 2
    assert all(d["status"] == "draft" for d in stored_expenses(env))
    assert all(d["entry_number"] is None for d in stored_expenses(env))
    assert all(r["status"] == "draft" for r in stored_entries(env))


def test_expense_client_key_scoped_per_tenant(env):
    create(client_key="fc_exp_shared")
    create(user=OWNER2, client_key="fc_exp_shared")
    assert len(stored_expenses(env, TID)) == 1
    assert len(stored_expenses(env, TID2)) == 1
    assert len(stored_entries(env, TID)) == 1
    assert len(stored_entries(env, TID2)) == 1


def test_online_expense_without_client_key_still_posts(env):
    e = create()
    assert e["status"] == "posted"
    assert e["entry_number"] is not None
    (entry,) = stored_entries(env)
    assert entry["status"] == "posted"
    assert entry["number"] == e["entry_number"]
    assert entry["source"] == "expense"


def test_synced_draft_expense_can_be_posted_later_by_a_human(env):
    e = create(client_key="fc_exp_3")
    posted = run(vendors_router.post_expense(e["id"], OWNER))
    assert posted["status"] == "posted"
    assert posted["entry_number"] is not None
    (entry,) = stored_entries(env)
    assert entry["status"] == "posted"
    assert entry["number"] == posted["entry_number"]
    # Posting twice is refused — the human flow is not a re-post button.
    with pytest.raises(HTTPException) as ei:
        run(vendors_router.post_expense(e["id"], OWNER))
    assert ei.value.status_code == 409
