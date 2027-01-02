"""The Matrix Master screen: what the garment is, and how the sheet is laid out.

Two things the team sets up together — the attributes the printed sheet lists
under each photo, and the order the cards sit in. Both are edited across a
whole collection at once, which is why they are here rather than on the
per-style routes.
"""
from fastapi import APIRouter, Body, Depends, HTTPException, Query

from .. import auth, changes, repo

router = APIRouter(prefix="/api/matrix", tags=["matrix"])


@router.get("/fields")
def fields():
    """The editable Matrix attributes, in the order the workbook lists them."""
    return repo.MATRIX_FIELDS


@router.get("/highlights")
def highlights():
    """The colours the highlighter bar offers."""
    return repo.HIGHLIGHT_COLOURS


@router.get("/channels")
def channels():
    """The sell channels the number cell cycles through."""
    return repo.WHS_CHANNELS


@router.get("/mark-notes")
def read_mark_notes(season: str | None = Query(None)):
    """What this season's hand-applied marks mean, as the team wrote it.

    {mark: note}, and usually empty — a season nobody has explained yet is
    the ordinary case, not an error.
    """
    return repo.mark_notes(season)


@router.put("/mark-notes")
def write_mark_note(payload: dict = Body(...),
                    who: dict = Depends(auth.require_matrix_writer)):
    """Write one mark's meaning. Gives back the season's whole set."""
    try:
        return repo.set_mark_note(
            payload.get("season"), payload.get("mark") or "",
            payload.get("note") or "")
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/cxl")
def cxl(season: str = Query(...)):
    """The styles deleted from this season, the latest first."""
    return repo.deleted_styles(season)


@router.post("/cxl/{deleted_id}/restore")
def restore(deleted_id: int, who: dict = Depends(auth.require_panel_writer)):
    """Put a deleted style back. The accounts that may delete one."""
    try:
        back = repo.restore_style(deleted_id, who["username"])
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if back is None:
        raise HTTPException(404, "That style is not in CXL any more.")
    return back


@router.get("/marks")
def marks():
    """The hand marks a note can hang on."""
    return repo.MARK_KEYS


@router.get("/ring-marks")
def ring_marks():
    """The colours a ring round a next-season circle can be."""
    return repo.RING_MARKS


@router.get("/yarn-codes")
def yarn_codes():
    """The codes the Yarn field offers. Not a closed list — the field still
    takes anything typed, because a new yarn arrives before its colours do."""
    return repo.yarn_codes()


@router.get("")
def rows(
    season: str | None = Query(None),
    collection: str | None = Query(None),
    q: str | None = Query(None),
    # Only the Matrix screen wants these — it has a tray to put them in. The
    # printed sheet asks without it and never sees a style with no position.
    include_parked: bool = Query(False),
):
    """The same rows the printed sheet uses, so both read one query."""
    return repo.matrix_rows(season=season, collection=collection, q=q,
                            include_parked=include_parked)


@router.patch("/{style_id}")
def update(style_id: int, payload: dict = Body(...),
           who: dict = Depends(auth.require_matrix_writer)):
    """Write one or more attributes. Absent keys are left alone."""
    try:
        with changes.recorded(style_id, who["username"], "Matrix"):
            return repo.update_matrix_fields(style_id, payload or {})
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/design")
def design(
    season: str | None = Query(None),
    collection: str | None = Query(None),
    style_id: int | None = Query(None),
):
    """The design sheets: slot by colourway, one sheet per style."""
    return repo.design_rows(season=season, collection=collection,
                            style_id=style_id)


@router.put("/design/{style_id}/marks")
def design_marks(style_id: int, payload: dict = Body(...),
                 who: dict = Depends(auth.require_matrix_writer)):
    """Place this style's slot markers on its photo. The whole map at once."""
    try:
        return repo.set_design_marks(style_id, payload.get("marks") or {})
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/colorway-tags")
def colorway_tags():
    """The colourway naming schemes the TAG field offers. Not a closed list —
    the field takes anything typed, and what is typed joins the list."""
    return repo.colorway_tags()


@router.get("/colorway-marks")
def colorway_marks():
    """The pen colours a colourway name can be written in."""
    return repo.COLORWAY_MARKS


@router.get("/colorway-highlights")
def colorway_highlights():
    """The backgrounds a colourway name can sit on."""
    return repo.COLORWAY_HIGHLIGHTS


@router.post("/{style_id}/colorway", status_code=201)
def add_colorway(style_id: int, payload: dict = Body(...),
                 who: dict = Depends(auth.require_matrix_writer)):
    """Add a colourway to this style, at the end of its list."""
    try:
        with changes.recorded(style_id, who["username"], "Matrix"):
            return repo.add_colorway(style_id, payload.get("color"),
                                     payload.get("zone") or "main")
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/{style_id}/colorways/arrange")
def arrange_colorways(style_id: int, payload: dict = Body(...),
                      who: dict = Depends(auth.require_matrix_writer)):
    """Place this style's colourways: band and order, the whole list at once.

    Comes back with `channels`: the colours that crossed the red rule and
    what each one sells on now. Empty on a move that stayed one side of it.
    """
    items = payload.get("colorways")
    if not isinstance(items, list):
        raise HTTPException(400, "colorways must be a list")
    try:
        with changes.recorded(style_id, who["username"], "Matrix"):
            return repo.arrange_colorways(style_id, items)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.get("/colorway-zones")
def colorway_zones():
    """The bands a colourway can sit in, top to bottom."""
    return list(repo.COLORWAY_ZONES)


@router.patch("/{style_id}/colorway")
def colorway(style_id: int, payload: dict = Body(...),
             who: dict = Depends(auth.require_matrix_writer)):
    """Set or clear one thing about a colourway.

    The pen on the name, the background behind it, the name itself and
    NEED NEW PHOTO and the Shoot Matrix's plan are separate, so a request carries whichever it is
    changing and the key present says which.
    """
    try:
        with changes.recorded(style_id, who["username"], "Matrix"):
            if "name" in payload:
                return repo.rename_colorway(
                    style_id, payload.get("color"), payload.get("name"))
            if "highlight" in payload:
                return repo.set_colorway_highlight(
                    style_id, payload.get("color"), payload.get("highlight"))
            # Tested for the KEY, not for its truth: `false` is how the flag is
            # cleared, and a check on the value would make clearing it fall
            # through and silently wipe the pen mark instead.
            if "needs_photo" in payload:
                return repo.set_colorway_needs_photo(
                    style_id, payload.get("color"), payload.get("needs_photo"))
            if "shoot" in payload:
                return repo.set_colorway_shoot(
                    style_id, payload.get("color"), payload.get("shoot"))
            return repo.set_colorway_mark(
                style_id, payload.get("color"), payload.get("mark"))
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.delete("/{style_id}/colorway")
def remove_colorway(style_id: int, color: str = Query(...),
                    who: dict = Depends(auth.require_matrix_writer)):
    """Remove a colourway from this style.

    The name travels as a query parameter rather than a body: a DELETE with a
    body is legal but poorly supported, and the name is already the key.
    """
    try:
        with changes.recorded(style_id, who["username"], "Matrix"):
            return repo.delete_colorway(style_id, color)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/season-lock")
def season_lock(payload: dict = Body(...),
                who: dict = Depends(auth.require_panel_writer)):
    """`{season, locked}`: lock every style of a season, or open them all.

    The accounts that may lock one style (routers/styles.py, lock).
    """
    locked = payload.get("locked")
    if not isinstance(locked, bool):
        raise HTTPException(400, "locked is true or false")
    try:
        return repo.set_season_lock(payload.get("season"), locked, who["username"])
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.post("/repeats/approve")
def approve_repeats(payload: dict = Body(...),
                    who: dict = Depends(auth.require_checker)):
    """`{style_ids}`: approve styles repeated from a past season.

    A checking account's, like every other yes to what somebody else entered.
    """
    ids = payload.get("style_ids")
    try:
        with changes.recorded([int(i) for i in ids or []], who["username"], "Repeat approved"):
            return {"approved": repo.approve_repeats(ids, who["username"])}
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/order")
def order(payload: dict = Body(...),
          who: dict = Depends(auth.require_matrix_writer)):
    """Place a collection's styles, first to last.

    The whole block is sent, not a move, so the server never has to work out
    what the screen meant by "third".
    """
    ids = payload.get("style_ids")
    if not isinstance(ids, list):
        raise HTTPException(400, "style_ids must be a list")
    try:
        if payload.get("clear"):
            return {"cleared": repo.clear_matrix_order(ids)}
        return {"placed": repo.set_matrix_order(ids)}
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/placement")
def placement(payload: dict = Body(...),
              who: dict = Depends(auth.require_matrix_writer)):
    """`{season, collection, style_ids, rows}`: one block of Placement.

    `style_ids` is the whole block, first to last, and is the Matrix Master's
    order. `rows` is how many styles each row holds; null is eight in each.
    """
    ids, rows = payload.get("style_ids"), payload.get("rows")
    if not isinstance(ids, list) or not (rows is None or isinstance(rows, list)):
        raise HTTPException(400, "style_ids and rows must be lists")
    try:
        return repo.set_placement(str(payload.get("season") or ""),
                                  str(payload.get("collection") or ""), ids, rows)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/av-order")
def av_order(payload: dict = Body(...),
             who: dict = Depends(auth.require_matrix_writer)):
    """Place the styles of SY-AV or 000-AV, first to last.

    Its own endpoint rather than a `sheet` argument on /order, because the
    two write different things: /order sets the agreed running order and
    unparks what it numbers, this sets where a card sits on that one
    sheet and touches nothing else. Clearing puts the sheet back to
    following the Matrix Master, which is where every block starts.
    """
    ids = payload.get("style_ids")
    sheet = payload.get("sheet")
    if not isinstance(ids, list):
        raise HTTPException(400, "style_ids must be a list")
    if not isinstance(sheet, str):
        raise HTTPException(400, "sheet must be a string")
    try:
        if payload.get("clear"):
            return {"cleared": repo.clear_av_order(sheet, ids)}
        return {"placed": repo.set_av_order(sheet, ids)}
    except (ValueError, TypeError) as exc:
        raise HTTPException(400, str(exc)) from exc
