"""ActivityWatch local-server client + configuration.

ActivityWatch (MPL-2.0) runs as a SEPARATE local program on the user's own
machine — nothing of it is vendored into this repo. This module is the only
place that talks to it, over its REST API (aw-server, default
http://localhost:5600, API prefix /api/0).

Adopted 2026-11-17 specifically "to be put in AI Office and bookkeeping"
(screen: ~/workspace/buildout/activitywatch-screen-2026-11-17). This module
closes the bookkeeping half of that plan-vs-build gap. It mirrors the AI
Office adapter (backend/services/activitywatch.py there); bookkeeping's
adapter layer is backend/lib/, so it lives here, not in a services/ dir.

- Configuration is read from the environment at call time (never cached at
  import) so tests and ops can flip it without a code change:
    ACTIVITYWATCH_ENABLED     master switch for the whole integration
    ACTIVITYWATCH_BASE_URL    e.g. http://localhost:5600 (no trailing slash)
    ACTIVITYWATCH_API_TOKEN   optional bearer token (aw-server is usually
                              unauthenticated on localhost; only sent when set)
    ACTIVITYWATCH_TIMEOUT_SECONDS  request timeout (default 5)

- `ActivityWatchClient` is a thin async REST wrapper over httpx with an
  injectable client factory, so tests drive it through httpx.MockTransport
  with zero network. Errors are mapped to `ActivityWatchError` (carrying
  the HTTP status, or 0 for "unreachable") — raw httpx exceptions never
  escape this module.

Honesty rule: when ActivityWatch is not enabled/configured, callers get
`ActivityWatchNotConfigured` / an explicit state of "not_configured"; when
it is configured but not answering, the state is "unavailable" — never
invented activity data.
"""
from __future__ import annotations

import os
from typing import Any, Callable, Optional

import httpx

DEFAULT_BASE_URL = "http://localhost:5600"
DEFAULT_TIMEOUT_SECONDS = 5.0


def _truthy(value: Optional[str]) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


def activitywatch_settings() -> dict:
    """Current ActivityWatch configuration, read fresh from the environment."""
    try:
        timeout = float(os.environ.get("ACTIVITYWATCH_TIMEOUT_SECONDS") or DEFAULT_TIMEOUT_SECONDS)
        if timeout <= 0:
            timeout = DEFAULT_TIMEOUT_SECONDS
    except (TypeError, ValueError):
        timeout = DEFAULT_TIMEOUT_SECONDS
    return {
        "enabled": _truthy(os.environ.get("ACTIVITYWATCH_ENABLED")),
        "base_url": (os.environ.get("ACTIVITYWATCH_BASE_URL") or "").strip().rstrip("/"),
        "api_token": os.environ.get("ACTIVITYWATCH_API_TOKEN") or "",
        "timeout_seconds": timeout,
    }


def is_configured(settings: Optional[dict] = None) -> bool:
    """True when the integration is switched on. A base URL is optional:
    when enabled with no explicit URL, the ActivityWatch default local
    address (http://localhost:5600) is used."""
    s = settings if settings is not None else activitywatch_settings()
    return bool(s["enabled"])


def effective_base_url(settings: Optional[dict] = None) -> str:
    s = settings if settings is not None else activitywatch_settings()
    return s["base_url"] or DEFAULT_BASE_URL


class ActivityWatchError(Exception):
    """An ActivityWatch call failed. `status` is the HTTP status, or 0 when
    the local server could not be reached at all."""

    def __init__(self, message: str, status: int = 0):
        super().__init__(message)
        self.status = status


class ActivityWatchNotConfigured(ActivityWatchError):
    def __init__(self, message: str = "ActivityWatch is not configured"):
        super().__init__(message, status=0)


class ActivityWatchClient:
    """Thin async wrapper over the ActivityWatch REST API (info + buckets
    + events).

    `client_factory` is a zero-arg callable returning an
    `httpx.AsyncClient`-compatible async context manager; tests inject one
    backed by httpx.MockTransport. The default factory builds a real client
    against the configured base URL with the configured timeout.
    """

    def __init__(self, settings: Optional[dict] = None,
                 client_factory: Optional[Callable[[], Any]] = None):
        self.settings = settings if settings is not None else activitywatch_settings()
        self._client_factory = client_factory

    # -- plumbing ---------------------------------------------------------

    def _headers(self) -> dict:
        if self.settings["api_token"]:
            return {"Authorization": f"Bearer {self.settings['api_token']}"}
        return {}

    def _factory(self):
        if self._client_factory is not None:
            return self._client_factory()
        return httpx.AsyncClient(
            base_url=effective_base_url(self.settings),
            timeout=self.settings["timeout_seconds"],
            headers=self._headers(),
        )

    def _require_configured(self) -> None:
        if not is_configured(self.settings):
            raise ActivityWatchNotConfigured(
                "ActivityWatch integration is not enabled "
                "(ACTIVITYWATCH_ENABLED is off)")

    async def _get(self, path: str, params: Optional[dict] = None) -> Any:
        self._require_configured()
        try:
            async with self._factory() as client:
                resp = await client.get(path, params=params or {},
                                        headers=self._headers())
        except ActivityWatchError:
            raise
        except Exception as exc:  # connection refused, timeout, DNS, ...
            raise ActivityWatchError(
                f"ActivityWatch server unreachable: {exc}", status=0) from exc
        if resp.status_code >= 400:
            raise ActivityWatchError(
                f"ActivityWatch returned HTTP {resp.status_code} for {path}",
                status=resp.status_code)
        try:
            return resp.json()
        except Exception as exc:
            raise ActivityWatchError(
                f"ActivityWatch returned a non-JSON response for {path}",
                status=resp.status_code) from exc

    # -- API surface --------------------------------------------------------

    async def get_info(self) -> dict:
        """GET /api/0/info — server version/hostname/device metadata."""
        data = await self._get("/api/0/info")
        return data if isinstance(data, dict) else {"info": data}

    async def list_buckets(self) -> list:
        """GET /api/0/buckets — one dict per watcher bucket."""
        data = await self._get("/api/0/buckets")
        if isinstance(data, dict):
            return [{"id": bucket_id, **(meta or {})}
                    for bucket_id, meta in sorted(data.items())]
        if isinstance(data, list):
            return data
        return []

    async def list_events(self, bucket_id: str, start: Optional[str] = None,
                          end: Optional[str] = None, limit: int = 100) -> list:
        """GET /api/0/buckets/{bucket_id}/events — raw watcher events."""
        params: dict = {"limit": max(1, min(int(limit or 100), 1000))}
        if start:
            params["start"] = start
        if end:
            params["end"] = end
        data = await self._get(f"/api/0/buckets/{bucket_id}/events", params=params)
        return data if isinstance(data, list) else []

    async def status(self) -> dict:
        """Honest connection status — never raises.

        state is exactly one of:
        - "not_configured": integration switched off (nothing attempted)
        - "unavailable":    switched on, but the local server did not answer
                            (not installed / not running / error)
        - "connected":      switched on and /api/0/info answered
        """
        base = {
            "enabled": bool(self.settings["enabled"]),
            "base_url": effective_base_url(self.settings),
            "configured": is_configured(self.settings),
        }
        if not base["configured"]:
            return {**base, "state": "not_configured", "info": None,
                    "detail": "ACTIVITYWATCH_ENABLED is off — ActivityWatch "
                              "data is not being read."}
        try:
            info = await self.get_info()
        except ActivityWatchError as exc:
            return {**base, "state": "unavailable", "info": None,
                    "detail": str(exc)}
        return {**base, "state": "connected", "info": info, "detail": None}
