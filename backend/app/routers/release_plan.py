"""The release plan: two routes for the PDM page, and /api/v1 for the
Blast Planner. The season's sheet is set in RELEASE_PLAN_SHEETS, not here.

/api/v1 speaks the shape the Blast Planner's own proposal uses for the
Marketing Calendar (marketing-calendar.md): errors as {"error": {"code",
"message"}}, a from/to range of at most 400 days, and 200 with an empty list
when nothing is planned. docs/release-plan-api.md is that contract written
out for them. A read-only token (READ_TOKENS) gets in; nothing here writes.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException, Query, Security
from fastapi.security import HTTPBearer

from ..release_plan import openapi, store, sync, view
from ..settings import settings

router = APIRouter(tags=["release-plan"])


@router.get("/api/release-plan")
def page(season: str = Query(...)):
    """The page for one season: its sources, the last sync, releases, problems."""
    body = store.page(season)
    if body is None:
        raise HTTPException(404, f"No season {season}")
    return body


NOTE_MAX = 500


@router.put("/api/release-plan/note")
def set_note(payload: dict = Body(...)):
    """{season, release, style_id, note}: the team's note on a style in a
    release. Empty removes it. Operator-only, like every write."""
    se = store.season(payload.get("season"))
    if not se:
        raise HTTPException(404, f"No season {payload.get('season')}")
    key = str(payload.get("release") or "")
    if not store.release_exists(se["id"], key):
        raise HTTPException(404, "No such release in this season")
    try:
        style_id = int(payload.get("style_id"))
    except (TypeError, ValueError):
        raise HTTPException(400, "style_id must be a number") from None
    note = " ".join(str(payload.get("note") or "").split())
    if len(note) > NOTE_MAX:
        raise HTTPException(400, f"A note is at most {NOTE_MAX} characters")
    store.set_note(se["id"], key, style_id, note)
    return {"note": note}


@router.post("/api/release-plan/sync")
def run_sync(payload: dict = Body(...)):
    """{season}: read the calendar, the sheet and the photo list now."""
    try:
        return sync.run(payload.get("season") or "")
    except sync.SyncError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


# The token is checked by the middleware (main.py), for every /api/ path.
# This only puts the Authorize button and the bearer scheme in the Swagger;
# auto_error=False, so it never refuses anything itself.
_bearer = HTTPBearer(auto_error=False, description="blast-planner:<secret> from READ_TOKENS")


@router.get("/api/v1/release-plan", tags=["v1"], summary="The release plan for a date range",
            response_model=openapi.ReleasePlan, responses=openapi.RESPONSES,
            dependencies=[Security(_bearer)])
def v1_release_plan(
        # Typed str and defaulted None on purpose: the Swagger shows a plain
        # string, and a missing one is answered by parse_range as
        # invalid_range, in the contract's shape, rather than by FastAPI.
        start: str = Query(None, alias="from", examples=["2027-01-01"],
                                  description="First day, YYYY-MM-DD. Required."),
        end: str = Query(None, alias="to", examples=["2027-06-30"],
                                description="Last day, inclusive, YYYY-MM-DD, at most 400 days "
                                            "after `from`. Required.")):
    """Every release whose date…end_date overlaps from…to, every season, no paging.
    Releases without a date yet are left out."""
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
