"""The release plan: three routes for the PDM page, and /api/v1 for the
Blast Planner.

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
    """The page for one season: the sheet, the last sync, releases, problems."""
    body = store.page(season)
    if body is None:
        raise HTTPException(404, f"No season {season}")
    return body


@router.put("/api/release-plan/source")
def set_source(payload: dict = Body(...)):
    """{season, sheet}: link a season to its sheet, by URL or bare id."""
    se = store.season(payload.get("season"))
    if not se:
        raise HTTPException(404, f"No season {payload.get('season')}")
    sid = view.sheet_id(payload.get("sheet"))
    if not sid:
        raise HTTPException(400, "That is not a Google Sheets link")
    store.set_source(se["id"], sid)
    return store.page(se["code"])


@router.post("/api/release-plan/sync")
def run_sync(payload: dict = Body(...)):
    """{season}: read the sheet (and the calendar) now."""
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
