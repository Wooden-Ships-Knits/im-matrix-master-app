"""The release plan: two routes for the PDM page, and /api/v1 for the
Blast Planner. The season's sheet is set in RELEASE_PLAN_SHEETS, not here.

/api/v1 speaks the shape the Blast Planner's own proposal uses for the
Marketing Calendar (marketing-calendar.md): errors as {"error": {"code",
"message"}}, a from/to range of at most 400 days, and 200 with an empty list
when nothing is planned. docs/release-plan-api.md is that contract written
out for them. A read-only token (READ_TOKENS) gets in; nothing here writes.
"""
import json
import secrets
from datetime import datetime, timezone

from fastapi import (APIRouter, Body, Depends, File, Form, HTTPException, Query,
                     Security, UploadFile)
from fastapi.security import HTTPBearer

from .. import auth, photos
from ..release_plan import auto, legend, openapi, store, sync, view
from ..settings import settings
from .uploads import ALLOWED, shrink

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
def set_note(payload: dict = Body(...),
             who: dict = Depends(auth.require_plan_writer)):
    """{season, release, style_id, note}: the team's note on a style in a
    release. Empty removes it. Operator-only, like every write."""
    se = store.season(payload.get("season"))
    if not se:
        raise HTTPException(404, f"No season {payload.get('season')}")
    key = str(payload.get("release") or "")
    # The board's "No date yet" is no calendar release, but its styles take notes too.
    if key != store.UNSCHEDULED and not store.release_exists(se["id"], key):
        raise HTTPException(404, "No such release in this season")
    try:
        style_id = int(payload.get("style_id"))
    except (TypeError, ValueError):
        raise HTTPException(400, "style_id must be a number") from None
    note = _note(payload)
    store.set_note(se["id"], key, style_id, note)
    return {"note": note}


def _note(payload):
    """A note as written, on one line; too long is refused."""
    note = " ".join(str(payload.get("note") or "").split())
    if len(note) > NOTE_MAX:
        raise HTTPException(400, f"A note is at most {NOTE_MAX} characters")
    return note


@router.post("/api/release-plan/photos")
async def upload_release_photo(season: str = Form(...), tags: str = Form(...),
                               image: UploadFile = File(...),
                               who: dict = Depends(auth.require_plan_writer)):
    """One photo, tagged with the styles in it — at least one, as many as
    it shows. `tags` is JSON: [{"style_id": 668, "colour": "MYKONOS/…"}, …],
    the colour optional. Same checks and resize as every PDM upload."""
    se = store.season(season)
    if not se:
        raise HTTPException(404, f"No season {season}")
    try:
        wanted = [(int(t["style_id"]), (str(t.get("colour") or "").strip() or None))
                  for t in json.loads(tags)]
    except (ValueError, TypeError, KeyError):
        raise HTTPException(400, "tags must be a list of {style_id, colour}") from None
    if not wanted:
        raise HTTPException(400, "Choose at least one style")
    wanted = list(dict((sid, c) for sid, c in wanted).items())   # one tag per style
    names = store.season_style_names(se["id"], [sid for sid, _ in wanted])
    missing = [sid for sid, _ in wanted if sid not in names]
    if missing:
        raise HTTPException(400, f"Not styles of {se['code']}: {missing}")

    if (image.content_type or "") not in ALLOWED:
        raise HTTPException(400, "Only JPEG, PNG or WebP images")
    data = await image.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"Image is larger than {settings.max_upload_mb} MB")
    try:
        stored, ext = shrink(data)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    name = view.release_photo_name(se["code"], [names[sid] for sid, _ in wanted],
                                   secrets.token_hex(4), ext)
    photos.put(name, stored, {".jpg": "image/jpeg", ".png": "image/png",
                              ".webp": "image/webp"}.get(ext, "application/octet-stream"))
    photo_id = store.add_release_photo(se["id"], f"/uploads/{name}", wanted)
    return {"id": photo_id, "path": f"/uploads/{name}", "styles": len(wanted)}


# ------------------------------------------------------------------ the board
@router.get("/api/release-plan/board")
def board(season: str = Query(...)):
    """The planning board: releases and their collections, what is placed
    where, and the library of the season's SY-AV styles."""
    body = store.board(season)
    if body is None:
        raise HTTPException(404, f"No season {season}")
    return body


def _board_target(payload):
    se = store.season(payload.get("season"))
    if not se:
        raise HTTPException(404, f"No season {payload.get('season')}")
    try:
        style_id = int(payload.get("style_id"))
    except (TypeError, ValueError):
        raise HTTPException(400, "style_id must be a number") from None
    if not store.season_style_names(se["id"], [style_id]):
        raise HTTPException(400, f"Style {style_id} is not a style of {se['code']}")
    return se, str(payload.get("release") or ""), style_id


@router.post("/api/release-plan/board/place")
def board_place(payload: dict = Body(...),
                who: dict = Depends(auth.require_plan_writer)):
    """{season, release, collection, style_id, from_release?}: put a style on
    a release under one of its collections — or move it there."""
    se, key, style_id = _board_target(payload)
    collections = store.placeable(se["id"], key)
    if collections is None:
        raise HTTPException(404, "No such release in this season")
    collection = str(payload.get("collection") or "")
    if collection and collection not in collections:
        raise HTTPException(400, f"{collection} is not a collection of this release")
    store.place(se["id"], key, collection, style_id, payload.get("from_release") or None)
    return {"release": key, "collection": collection, "style_id": style_id}


@router.post("/api/release-plan/board/remove")
def board_remove(payload: dict = Body(...),
                 who: dict = Depends(auth.require_plan_writer)):
    """{season, release, style_id}: take a style off a release."""
    se, key, style_id = _board_target(payload)
    store.unplace(se["id"], key, style_id)
    return {"removed": True}


@router.post("/api/release-plan/board/seed")
def board_seed(payload: dict = Body(...),
               who: dict = Depends(auth.require_plan_writer)):
    """{season, force?}: fill the board once from the sheet's INDEX."""
    try:
        sync.run(payload.get("season") or "")
        return sync.seed(payload.get("season") or "", force=bool(payload.get("force")))
    except sync.SyncError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


@router.post("/api/release-plan/board/legend")
def board_legend(payload: dict = Body(...),
                 who: dict = Depends(auth.require_plan_writer)):
    """{season, release, style_id, colour, legend}: what one colour box on a
    release means — a key of legend.LEGEND, or null to go by SY-AV again."""
    se, key, style_id = _board_target(payload)
    if store.placeable(se["id"], key) is None:
        raise HTTPException(404, "No such release in this season")
    colour = str(payload.get("colour") or "").strip()
    if not colour:
        raise HTTPException(400, "colour is required")
    mark = payload.get("legend")
    if mark is not None and mark not in legend.LEGEND:
        raise HTTPException(400, f"legend must be one of {', '.join(legend.LEGEND)}, or null")
    store.set_colour_mark(se["id"], key, style_id, colour, mark)
    return {"release": key, "style_id": style_id, "colour": colour, "legend": mark}


@router.post("/api/release-plan/board/double")
def board_double(payload: dict = Body(...),
                 who: dict = Depends(auth.require_plan_writer)):
    """{season, release, style_id, slot, photo_url}: the double photo over a
    style's colours on a release, in one of its slots (0, 1); a null
    photo_url lets the slot fill itself again."""
    se, key, style_id = _board_target(payload)
    if store.placeable(se["id"], key) is None:
        raise HTTPException(404, "No such release in this season")
    try:
        slot = int(payload.get("slot") or 0)
    except (TypeError, ValueError):
        raise HTTPException(400, "slot must be a number") from None
    if slot not in (0, 1):
        raise HTTPException(400, "slot is 0 or 1")
    photo = payload.get("photo_url")
    if photo is not None and not store.is_double_of(se["id"], style_id, str(photo)):
        raise HTTPException(400, "That is not one of the style's double photos")
    store.set_double_pick(se["id"], key, style_id, slot, photo)
    return {"release": key, "style_id": style_id, "slot": slot, "photo_url": photo}


@router.post("/api/release-plan/board/head-note")
def board_head_note(payload: dict = Body(...),
                    who: dict = Depends(auth.require_plan_writer)):
    """{season, release, style_id, slot, note}: the note on a double photo
    slot (0, 1) over a style on a release. Empty removes it."""
    se, key, style_id = _board_target(payload)
    if store.placeable(se["id"], key) is None:
        raise HTTPException(404, "No such release in this season")
    try:
        slot = int(payload.get("slot") or 0)
    except (TypeError, ValueError):
        raise HTTPException(400, "slot must be a number") from None
    if slot not in (0, 1):
        raise HTTPException(400, "slot is 0 or 1")
    note = _note(payload)
    store.set_head_note(se["id"], key, style_id, slot, note)
    return {"release": key, "style_id": style_id, "slot": slot, "note": note}


ORDER_MAX = 60      # colours in one style's order; SY-AV's longest is far under


@router.post("/api/release-plan/board/order")
def board_order(payload: dict = Body(...),
                who: dict = Depends(auth.require_plan_writer)):
    """{season, release, style_id, colours}: a style's colour cells on a
    release, in the order they were dragged into. [] goes back to SY-AV's."""
    se, key, style_id = _board_target(payload)
    if store.placeable(se["id"], key) is None:
        raise HTTPException(404, "No such release in this season")
    colours = payload.get("colours")
    if not isinstance(colours, list) or not all(isinstance(c, str) and c.strip() for c in colours):
        raise HTTPException(400, "colours is a list of colour names")
    colours = [c.strip() for c in colours]
    if len(colours) > ORDER_MAX or len(set(colours)) != len(colours):
        raise HTTPException(400, f"colours is at most {ORDER_MAX} names, each once")
    store.set_colour_order(se["id"], key, style_id, colours)
    return {"release": key, "style_id": style_id, "colours": colours}


@router.post("/api/release-plan/board/printed")
def board_printed(payload: dict = Body(...),
                  who: dict = Depends(auth.require_plan_writer)):
    """{season, release}: the release was printed from the board — its PRINT DATE."""
    se = store.season(payload.get("season"))
    if not se:
        raise HTTPException(404, f"No season {payload.get('season')}")
    key = str(payload.get("release") or "")
    if store.placeable(se["id"], key) is None:
        raise HTTPException(404, "No such release in this season")
    return {"release": key, "printed_at": store.mark_printed(se["id"], key)}


@router.post("/api/release-plan/sync")
def run_sync(payload: dict = Body(...),
             who: dict = Depends(auth.require_plan_writer)):
    """{season}: read the calendar, the sheet and the photo list now. The
    double photos are read from Dropbox after the answer (auto.read_doubles)."""
    try:
        body = sync.run(payload.get("season") or "")
    except sync.SyncError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    auto.read_doubles_soon(body["season"])
    return body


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
