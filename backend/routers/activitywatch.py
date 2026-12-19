"""ActivityWatch integration surface (adopted 2026-11-17 for bookkeeping).

ActivityWatch (MPL-2.0) is a separate local program on the user's own
machine; this router is only a client of its REST API — see
lib/activitywatch.py. Nothing is vendored, no data is stored in Books, and
no activity is ever invented:

- GET /activitywatch/status  — always answers 200 with an honest state:
  "not_configured" (ACTIVITYWATCH_ENABLED off), "unavailable" (enabled but
  the local server did not answer), or "connected".
- GET /activitywatch/buckets and GET /activitywatch/buckets/{id}/events —
  data reads. When the integration is off they answer 503
  activitywatch_not_configured; when the local server cannot be reached
  they answer 503 activitywatch_unavailable.
- GET /activitywatch/summary — per-bucket event counts and total tracked
  seconds over a start/end window, computed from the events ActivityWatch
  itself reports. Same 503 honesty.

Auth: a signed-in user only (lib.auth.get_current_user, the same
signed-in-only dependency used by e.g. routers/alerts.py and the billing
status surface). Tier placement: no owner ruling gates ActivityWatch to a
plan tier, so these endpoints carry NO invented tier gate. Recorded as an
open owner item in the build report.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import get_current_user
from lib.activitywatch import (ActivityWatchClient, ActivityWatchError,
                               ActivityWatchNotConfigured)

router = APIRouter(prefix="/activitywatch", tags=["activitywatch"])


def _client() -> ActivityWatchClient:
    return ActivityWatchClient()


def _raise_unavailable(exc: ActivityWatchError):
    if isinstance(exc, ActivityWatchNotConfigured):
        raise HTTPException(503, {"error": "activitywatch_not_configured",
                                  "detail": str(exc)})
    raise HTTPException(503, {"error": "activitywatch_unavailable",
                              "detail": str(exc), "upstream_status": exc.status})


@router.get("/status")
async def activitywatch_status(user: dict = Depends(get_current_user)):
    """Honest connection status for the frontend surface (always 200)."""
    return await _client().status()


@router.get("/buckets")
async def activitywatch_buckets(user: dict = Depends(get_current_user)):
    client = _client()
    try:
        buckets = await client.list_buckets()
    except ActivityWatchError as exc:
        _raise_unavailable(exc)
    return {"buckets": buckets, "count": len(buckets)}


@router.get("/buckets/{bucket_id}/events")
async def activitywatch_bucket_events(
    bucket_id: str,
    start: Optional[str] = None,
    end: Optional[str] = None,
    limit: int = Query(100, ge=1, le=1000),
    user: dict = Depends(get_current_user),
):
    client = _client()
    try:
        events = await client.list_events(bucket_id, start=start, end=end, limit=limit)
    except ActivityWatchError as exc:
        _raise_unavailable(exc)
    return {"bucket_id": bucket_id, "events": events, "count": len(events)}


@router.get("/summary")
async def activitywatch_summary(
    start: Optional[str] = None,
    end: Optional[str] = None,
    limit: int = Query(1000, ge=1, le=1000),
    user: dict = Depends(get_current_user),
):
    """Per-bucket totals computed from ActivityWatch's own events."""
    client = _client()
    try:
        buckets = await client.list_buckets()
        rows = []
        for bucket in buckets:
            bucket_id = bucket.get("id")
            if not bucket_id:
                continue
            events = await client.list_events(bucket_id, start=start, end=end, limit=limit)
            total_seconds = 0.0
            for event in events:
                try:
                    total_seconds += float(event.get("duration") or 0)
                except (TypeError, ValueError):
                    continue
            rows.append({
                "bucket_id": bucket_id,
                "type": bucket.get("type"),
                "event_count": len(events),
                "total_seconds": round(total_seconds, 2),
            })
    except ActivityWatchError as exc:
        _raise_unavailable(exc)
    return {"start": start, "end": end, "buckets": rows,
            "total_seconds": round(sum(r["total_seconds"] for r in rows), 2)}
