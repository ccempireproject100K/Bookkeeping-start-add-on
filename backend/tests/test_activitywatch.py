"""Tests for the ActivityWatch integration (lib/activitywatch.py +
routers/activitywatch.py).

ActivityWatch (MPL-2.0) is a separate local program; this integration is
only a REST client of its aw-server API. Covers:

- Config honesty: env read fresh at call time; disabled integration reports
  state "not_configured" and its client refuses calls with
  ActivityWatchNotConfigured — no network attempted, no data invented.
- Connected path: info / buckets / events driven through
  httpx.MockTransport, zero network, no live ActivityWatch server.
- Unavailable path: connection failure and upstream HTTP errors map to
  ActivityWatchError and the status state "unavailable".
- Router surface: /status always 200 with the honest state; data endpoints
  answer 503 activitywatch_not_configured when disabled and 503
  activitywatch_unavailable when the server does not answer; the summary
  aggregates durations from ActivityWatch's own events only.

Mirrors the AI Office suite of the same name (9 tests); the auth override
targets bookkeeping's lib.auth.get_current_user instead of AI Office's
require_tenant_user.
"""
from __future__ import annotations

import asyncio
import os

import pytest

os.environ.setdefault("JWT_SECRET", "activitywatch-test")
os.environ.setdefault("MONGO_URL", "mongodb://127.0.0.1:9")
os.environ.setdefault("DB_NAME", "activitywatch_test")

import httpx  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import routers.activitywatch as aw_router_mod  # noqa: E402
import lib.activitywatch as aw_mod  # noqa: E402
from lib.auth import get_current_user  # noqa: E402


def _factory(handler):
    def make():
        transport = httpx.MockTransport(handler)
        return httpx.AsyncClient(base_url="http://localhost:5600", transport=transport)
    return make


def _settings(**over):
    s = {"enabled": True, "base_url": "http://localhost:5600",
         "api_token": "", "timeout_seconds": 5.0}
    s.update(over)
    return s


def _run(coro):
    return asyncio.run(coro)


# ---------- config ----------

def test_settings_read_env_fresh(monkeypatch):
    monkeypatch.delenv("ACTIVITYWATCH_ENABLED", raising=False)
    monkeypatch.delenv("ACTIVITYWATCH_BASE_URL", raising=False)
    s = aw_mod.activitywatch_settings()
    assert s["enabled"] is False
    assert aw_mod.is_configured(s) is False
    assert aw_mod.effective_base_url(s) == "http://localhost:5600"

    monkeypatch.setenv("ACTIVITYWATCH_ENABLED", "true")
    monkeypatch.setenv("ACTIVITYWATCH_BASE_URL", "http://127.0.0.1:5600/")
    s = aw_mod.activitywatch_settings()
    assert s["enabled"] is True
    assert aw_mod.is_configured(s) is True
    assert s["base_url"] == "http://127.0.0.1:5600"  # trailing slash stripped


# ---------- unconfigured path ----------

def test_unconfigured_status_and_refusal():
    client = aw_mod.ActivityWatchClient(settings=_settings(enabled=False))
    status = _run(client.status())
    assert status["state"] == "not_configured"
    assert status["configured"] is False
    assert status["info"] is None
    with pytest.raises(aw_mod.ActivityWatchNotConfigured):
        _run(client.list_buckets())


# ---------- connected path (MockTransport, zero network) ----------

def _ok_handler(request):
    if request.url.path == "/api/0/info":
        return httpx.Response(200, json={"version": "0.13.2", "hostname": "testbox"})
    if request.url.path == "/api/0/buckets":
        return httpx.Response(200, json={
            "aw-watcher-window_testbox": {"type": "currentwindow", "hostname": "testbox"},
            "aw-watcher-afk_testbox": {"type": "afkstatus", "hostname": "testbox"},
        })
    if request.url.path == "/api/0/buckets/aw-watcher-window_testbox/events":
        assert request.url.params.get("limit") in ("2", "1000")
        return httpx.Response(200, json=[
            {"timestamp": "2026-12-16T10:00:00+00:00", "duration": 60.0, "data": {"app": "Code"}},
            {"timestamp": "2026-12-16T10:01:00+00:00", "duration": 30.5, "data": {"app": "Browser"}},
        ])
    if request.url.path == "/api/0/buckets/aw-watcher-afk_testbox/events":
        return httpx.Response(200, json=[
            {"timestamp": "2026-12-16T10:00:00+00:00", "duration": 90.5, "data": {"status": "not-afk"}},
        ])
    return httpx.Response(404, json={"detail": "nope"})


def test_connected_status_buckets_events():
    client = aw_mod.ActivityWatchClient(settings=_settings(), client_factory=_factory(_ok_handler))
    status = _run(client.status())
    assert status["state"] == "connected"
    assert status["info"]["hostname"] == "testbox"

    buckets = _run(client.list_buckets())
    assert [b["id"] for b in buckets] == ["aw-watcher-afk_testbox", "aw-watcher-window_testbox"]
    assert buckets[1]["type"] == "currentwindow"

    events = _run(client.list_events("aw-watcher-window_testbox", limit=2))
    assert len(events) == 2
    assert events[0]["data"]["app"] == "Code"


def test_api_token_header_sent_only_when_set():
    seen = {}

    def handler(request):
        seen["auth"] = request.headers.get("authorization")
        return httpx.Response(200, json={"version": "x"})

    client = aw_mod.ActivityWatchClient(settings=_settings(api_token="tok123"),
                                        client_factory=_factory(handler))
    _run(client.get_info())
    assert seen["auth"] == "Bearer tok123"

    client = aw_mod.ActivityWatchClient(settings=_settings(), client_factory=_factory(handler))
    _run(client.get_info())
    assert seen["auth"] is None


# ---------- unavailable path ----------

def test_unavailable_on_connection_error():
    def handler(request):
        raise httpx.ConnectError("refused", request=request)

    client = aw_mod.ActivityWatchClient(settings=_settings(), client_factory=_factory(handler))
    status = _run(client.status())
    assert status["state"] == "unavailable"
    assert status["info"] is None
    with pytest.raises(aw_mod.ActivityWatchError) as ei:
        _run(client.list_buckets())
    assert ei.value.status == 0


def test_unavailable_on_upstream_http_error():
    def handler(request):
        return httpx.Response(500, json={"detail": "boom"})

    client = aw_mod.ActivityWatchClient(settings=_settings(), client_factory=_factory(handler))
    with pytest.raises(aw_mod.ActivityWatchError) as ei:
        _run(client.get_info())
    assert ei.value.status == 500
    assert _run(client.status())["state"] == "unavailable"


# ---------- router surface ----------

def _app(monkeypatch_client):
    app = FastAPI()
    app.include_router(aw_router_mod.router, prefix="/api")
    app.dependency_overrides[get_current_user] = lambda: {"id": "u1", "tenant_id": "t1"}
    aw_router_mod._client = monkeypatch_client  # router builds clients via _client()
    return TestClient(app, raise_server_exceptions=False)


def test_router_status_not_configured(monkeypatch):
    real = aw_mod.ActivityWatchClient(settings=_settings(enabled=False))
    tc = _app(lambda: real)
    r = tc.get("/api/activitywatch/status")
    assert r.status_code == 200
    assert r.json()["state"] == "not_configured"
    r = tc.get("/api/activitywatch/buckets")
    assert r.status_code == 503
    assert r.json()["detail"]["error"] == "activitywatch_not_configured"


def test_router_connected_buckets_and_summary(monkeypatch):
    real = aw_mod.ActivityWatchClient(settings=_settings(), client_factory=_factory(_ok_handler))
    tc = _app(lambda: real)
    r = tc.get("/api/activitywatch/status")
    assert r.status_code == 200 and r.json()["state"] == "connected"

    r = tc.get("/api/activitywatch/buckets")
    assert r.status_code == 200 and r.json()["count"] == 2

    r = tc.get("/api/activitywatch/summary")
    body = r.json()
    assert r.status_code == 200
    by_id = {row["bucket_id"]: row for row in body["buckets"]}
    assert by_id["aw-watcher-window_testbox"]["total_seconds"] == 90.5
    assert by_id["aw-watcher-window_testbox"]["event_count"] == 2
    assert body["total_seconds"] == 181.0


def test_router_unavailable_503(monkeypatch):
    def handler(request):
        raise httpx.ConnectError("refused", request=request)

    real = aw_mod.ActivityWatchClient(settings=_settings(), client_factory=_factory(handler))
    tc = _app(lambda: real)
    r = tc.get("/api/activitywatch/status")
    assert r.status_code == 200 and r.json()["state"] == "unavailable"
    r = tc.get("/api/activitywatch/buckets")
    assert r.status_code == 503
    assert r.json()["detail"]["error"] == "activitywatch_unavailable"
