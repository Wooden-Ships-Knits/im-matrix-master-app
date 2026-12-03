"""The release plan: two routes for the PDM page, and /api/v1 for the
Blast Planner. The season's sheet is set in RELEASE_PLAN_SHEETS, not here.

/api/v1 speaks the shape the Blast Planner's own proposal uses for the
Marketing Calendar (marketing-calendar.md): errors as {"error": {"code",
"message"}}, a from/to range of at most 400 days, and 200 with an empty list
when nothing is planned. docs/release-plan-api.md is that contract written
out for them. A read-only token (READ_TOKENS) gets in; nothing here writes.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException, Query

from ..release_plan import store, sync, view
from ..settings import settings

router = APIRouter(tags=["release-plan"])


@router.get("/api/release-plan")
def page(season: str = Query(...)):
    """The page for one season: its sources, the last sync, releases, problems."""
    body = store.page(season)
    if body is None:
        raise HTTPException(404, f"No season {season}")
    return body


@router.post("/api/release-plan/sync")
def run_sync(payload: dict = Body(...)):
    """{season}: read the calendar, the sheet and the photo list now."""
    try:
        return sync.run(payload.get("season") or "")
    except sync.SyncError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


@router.get("/api/v1/release-plan")
def v1_release_plan(start: str | None = Query(None, alias="from"),
                    end: str | None = Query(None, alias="to")):
    """Every dated release overlapping from…to, all seasons, no paging."""
    try:
        first, last = view.parse_range(start, end)
    except view.InvalidRange as exc:
        raise HTTPException(422, {"code": "invalid_range", "message": str(exc)}) from exc
    rows = store.releases(start=first, end=last)
    seasons = sorted({r["season"] for r in rows})
    return view.api_body(rows, store.synced_at(seasons) if seasons else None,
                         settings.public_url, datetime.now(timezone.utc))


@router.api_route("/api/v1/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                  include_in_schema=False)
def v1_not_found(rest: str):
    raise HTTPException(404, {"code": "not_found", "message": "No such endpoint."})
