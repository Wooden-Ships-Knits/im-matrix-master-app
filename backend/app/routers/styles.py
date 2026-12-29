"""Style CRUD — the endpoints the React client already calls (api.js)."""
import csv
import io
from datetime import date

from fastapi import APIRouter, Body, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse

from .. import auth, changes, repo, similar

router = APIRouter(prefix="/api/styles", tags=["styles"])


@router.get("")
def list_styles(
    season: str | None = Query(None),
    q: str | None = Query(None),
    color: str | None = Query(None),
    size: str | None = Query(None),
    collection: str | None = Query(None),
    # Only the typeahead passes this. Browse wants the whole list, so the
    # default stays unlimited rather than silently truncating that page.
    limit: int | None = Query(None, ge=1, le=500),
):
    return repo.list_styles(
        season=season, q=q, color=color, size=size, collection=collection,
        limit=limit)


@router.get("/importable")
def importable(source: str = Query(..., min_length=1),
               into: str = Query(..., min_length=1)):
    """`source`'s styles, each saying whether `into` has the garment already.

    What the front door's import lists. Declared before /{style_id}, like
    /rows, so "importable" is not read as an id.
    """
    return repo.importable_styles(source, into)


@router.post("/import-many", status_code=201)
def import_many(payload: dict = Body(...),
                who: dict = Depends(auth.require_style_maker)):
    """Copy several styles into a season, all of them or none of them.

    `{season, items: [{id, parts, collection}]}`. Each item is what
    POST /{id}/import does for one style; together they are one
    transaction (repo.import_styles). Asks what making a style asks.
    """
    season = payload.get("season")
    if not season:
        raise HTTPException(status_code=400, detail="season is required")
    try:
        return repo.import_styles(season, payload.get("items"))
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/rows")
def sheet_rows(
    season: str | None = Query(None),
    q: str | None = Query(None),
    color: str | None = Query(None),
    size: str | None = Query(None),
    collection: str | None = Query(None),
):
    """The same list as `GET /api/styles`, flattened one row per colourway.

    What Sheet view on Browse draws. Declared before /{style_id} so the
    router does not read "rows" as an id, the same reason export.csv is.
    """
    return repo.sheet_rows(season=season, q=q, color=color, size=size,
                           collection=collection)


@router.get("/export.csv")
def export_csv(
    season: str | None = Query(None),
    q: str | None = Query(None),
    color: str | None = Query(None),
    size: str | None = Query(None),
    collection: str | None = Query(None),
):
    """The filtered list as a CSV, one row per style x size x colourway.

    Declared before /{style_id} so the router does not read "export.csv" as an
    id and answer 422.
    """
    rows = repo.export_rows(season=season, q=q, color=color, size=size,
                            collection=collection)
    buf = io.StringIO()
    if rows:
        writer = csv.DictWriter(buf, fieldnames=list(rows[0].keys()))
        writer.writeheader()
        writer.writerows(rows)
    name = f"im-{(season or 'all').lower()}-{date.today().isoformat()}.csv"
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )


@router.get("/lookup")
def lookup(q: str | None = Query(None), limit: int = Query(40, le=200)):
    """One row per garment: the seasons it ran in and the names it used.

    Declared before /{style_id} for the same reason as /matrix.
    """
    return repo.lookup_products(q=q, limit=limit)


@router.get("/matrix")
def matrix(
    season: str | None = Query(None),
    collection: str | None = Query(None),
    q: str | None = Query(None),
    start_date: str | None = Query(None),
    end_date: str | None = Query(None),
    # Only the Matrix screen asks for these — it has a tray to show them in.
    # The printed sheet and the sales report leave it off and never see a
    # style that has no position.
    include_parked: bool = Query(False),
    # Which availability sheet is asking. "sy" is SY-AV, "000" is
    # 000-AV, nothing is every colour — the Master, Pricing and Shoot
    # sheets. The rows come back with their colourways already
    # narrowed, so the browser draws what it is handed.
    channel: str | None = Query(None, pattern="^(sy|000)$"),
    # Colours nobody has given a channel. Left out by default, because
    # "nobody has said" is not "yes" — and shown when the sheet's own
    # toggle asks for them, which is how a season whose channels are
    # not filled in yet is still readable.
    with_unset: bool = Query(False),
    # Colours marked discontinued or on hold for SY. Left out of SY-AV by
    # default — that is what the mark is FOR, and anything reading this
    # endpoint for what is available on SY must not be handed them. Shown
    # when the sheet's own toggle asks, which is how a hold gets released.
    with_stopped: bool = Query(False),
):
    """The styles a printed review sheet covers, grouped by collection.

    Declared before /{style_id}, which would otherwise read "matrix" as an id.
    """
    return repo.matrix_rows(season=season, collection=collection, q=q,
                            start_date=start_date, end_date=end_date,
                            include_parked=include_parked,
                            channel=channel, with_unset=with_unset,
                            with_stopped=with_stopped)


@router.get("/{style_id}")
def get_style(style_id: int):
    style = repo.load_style(style_id)
    if not style:
        raise HTTPException(status_code=404, detail="Style not found")
    return style


@router.get("/{style_id}/related")
def related(style_id: int):
    """The same garment in other seasons."""
    return repo.related_styles(style_id)


@router.get("/{style_id}/similar-packing")
def similar_packing(style_id: int):
    """Styles built like this one, with their pieces per box (similar.py)."""
    out = similar.packing_matches(style_id)
    if out is None:
        raise HTTPException(status_code=404, detail="Style not found")
    return out


@router.get("/{style_id}/similar")
def similar_styles(style_id: int):
    """Every earlier style this one is like, on base body, construction,
    icons, zippers and buttons, best first (app/similar.py)."""
    out = similar.similar_styles(style_id)
    if out is None:
        raise HTTPException(status_code=404, detail="Style not found")
    return out


@router.get("/{style_id}/colorway-history")
def colorway_history(style_id: int):
    """Which of this style's colours ran in an earlier season, by colour."""
    return repo.colorway_history(style_id)


@router.get("/{style_id}/field-marks")
def field_marks(style_id: int):
    """Which of this style's fields have been confirmed, and at what value.

    Readable by anybody signed in, including a guest: grey means checked
    whoever is looking, and a reader who cannot see which figures are
    settled is reading a screen that tells them less than the paper did.
    """
    return repo.field_marks(style_id)


@router.post("/{style_id}/field-mark")
def field_mark(style_id: int, payload: dict = Body(...),
               who: dict = Depends(auth.require_checker)):
    """Confirm a field at the value it holds, or take that back.

    `{section, field, value}`. A null value takes the confirmation off.

    The name on the confirmation comes from the TOKEN, never from the body:
    a confirmation that the sender gets to sign is not a confirmation. This
    is the one route that refuses an editor as well as an operator — see
    auth.require_checker.
    """
    value = payload.get("value")
    try:
        return repo.set_field_mark(
            style_id, payload.get("section") or "", payload.get("field") or "",
            None if value is None else str(value), who["username"])
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/{style_id}/changes")
def style_changes(style_id: int):
    """What was changed on this style, by whom and when, the latest first."""
    return changes.history(style_id)


def _own_half(payload: dict, role: str) -> dict:
    """The part of a save this role may make.

    A save carries the whole form whoever sent it, so each role loses the
    half that is not its own: the sections from an operator, the style's own
    fields from an editor or a checker. An absent key means "leave this as it
    was", so what is dropped comes back exactly as it was rather than being
    blanked.
    """
    payload = auth.strip_sections(payload, role)
    payload = auth.strip_panel(payload, role)
    return auth.strip_checker_only(payload, role)


@router.post("/{style_id}/changes/preview")
def preview_changes(style_id: int, payload: dict = Body(...),
                    who: dict = Depends(auth.require_writer)):
    """What saving this form would change. Nothing is stored (changes.py).

    Declared with the save's own rules, so the list a person says yes to is
    the list the save makes: a half their account may not write is not on it.
    """
    try:
        rows = changes.preview(style_id, _own_half(payload, who["role"]),
                               keep_yarns=who["role"] not in auth.SECTION_WRITERS)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if rows is None:
        raise HTTPException(status_code=404, detail="Style not found")
    return rows


@router.get("/{style_id}/names")
def name_history(style_id: int):
    """What this style and its colourways have been called before."""
    return repo.style_name_history(style_id)


@router.post("/move")
def move_styles(payload: dict = Body(...),
                who: dict = Depends(auth.require_panel_writer)):
    """`{season, style_ids}`: move styles to another season (bulk edit).

    The accounts that may delete one: the season it leaves loses it.
    """
    try:
        ids = repo.picked_ids(payload.get("style_ids"))
        with changes.recorded(ids, who["username"], "Bulk edit"):
            return {"moved": repo.move_styles(ids, payload.get("season"))}
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/delete")
def delete_styles(payload: dict = Body(...),
                  who: dict = Depends(auth.require_panel_writer)):
    """`{style_ids}`: delete several styles into CXL (bulk edit)."""
    try:
        return {"deleted": repo.delete_styles(payload.get("style_ids"), who["username"])}
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{style_id}/import", status_code=201)
def import_style(style_id: int, payload: dict = Body(...),
                 who: dict = Depends(auth.require_style_maker)):
    """Copy this style into a season as the same garment.

    `style_id` is the SOURCE — the style being imported from — so the call
    reads "import from 1217 into S27". The copy shares the source's product,
    which is what makes the two show as the same garment in related.

    `parts` is which of it to bring (repo.IMPORT_PARTS), since 12 Dec 2026:
    the front door's import ticks them one by one. Left out, it is all of
    them, which is what the Matrix's import sends.

    An import MAKES a style, so it asks what making one asks. It had no
    gate of its own until the same day — anybody signed in could post
    here, the data entry account included, which is the account that is
    refused a new style by name.
    """
    season = payload.get("season")
    if not season:
        raise HTTPException(status_code=400, detail="season is required")
    try:
        return repo.import_style(style_id, season,
                                 payload.get("collection"), payload.get("name"),
                                 payload.get("parts"))
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{style_id}/colorway-link")
def colorway_link(style_id: int, payload: dict = Body(...)):
    """Say by hand that two colours are, or are not, the same colour.

    `{colorway, other_style_id, other_colorway, linked}`. `linked` null takes
    the ruling away — which is not the same as saying no: the pair goes back
    to being answered by its names.
    """
    other_id = payload.get("other_style_id")
    if not other_id:
        raise HTTPException(status_code=400, detail="other_style_id is required")
    linked = payload.get("linked")
    if linked is not None and not isinstance(linked, bool):
        raise HTTPException(status_code=400, detail="linked is true, false or null")
    try:
        return repo.set_colorway_link(
            style_id, payload.get("colorway") or "", int(other_id),
            payload.get("other_colorway") or "", linked)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/{style_id}/link")
def link(style_id: int, payload: dict = Body(...),
         who: dict = Depends(auth.require_panel_writer)):
    """Declare this style and another the same garment.

    Panel work: Linked seasons is on the style card, and what a garment is
    a repeat of is a fact about the garment rather than a figure on it.
    """
    other = payload.get("style_id")
    if not other:
        raise HTTPException(status_code=400, detail="style_id is required")
    # Either end locked is a refusal: a link changes which garment both are.
    repo.refuse_if_locked(style_id, other)
    try:
        repo.link_styles(style_id, int(other))
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return repo.related_styles(style_id)


@router.post("/{style_id}/unlink")
def unlink(style_id: int, who: dict = Depends(auth.require_panel_writer)):
    """Split this style out onto a product of its own."""
    repo.refuse_if_locked(style_id)
    try:
        repo.unlink_style(style_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return repo.related_styles(style_id)


@router.post("", status_code=201)
def create_style(payload: dict = Body(...),
                 who: dict = Depends(auth.require_style_maker)):
    # Making a style IS the panel: a new one is a name and a season and
    # nothing else. Two accounts may: the operator, whose panel it is, and
    # since 12 Dec 2026 the checking one, from "Add a new style to IM
    # (Database)" on the front door (auth.STYLE_ADDERS). The data entry
    # account is refused outright rather than having the payload emptied,
    # which would create a style with no name.
    #
    # The panel is NOT taken out here for anybody — there is no stored
    # style for a dropped name to come back from. It is taken out of every
    # save AFTER this one (update_style, strip_panel), so a checker names
    # a style once, when adding it, and the operator keeps it from there.
    #
    # The sections still come out of an operator's, because an operator
    # does not fill those in either. The editor disables those boxes; this
    # is the half that holds when the request did not come from the editor.
    role = who["role"]
    payload = auth.strip_sections(payload, role)
    payload = auth.strip_checker_only(payload, role)
    try:
        new_id = repo.save_style(
            payload, keep_yarns=role not in auth.SECTION_WRITERS)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return repo.load_style(new_id)


@router.put("/{style_id}")
def update_style(style_id: int, payload: dict = Body(...),
                 who: dict = Depends(auth.require_writer)):
    role = who["role"]
    payload = _own_half(payload, role)
    try:
        # The colours travel in every save; their yarn lines are kept as
        # they are stored unless the account fills the BOM section in
        # (10 Dec 2026 — see write_style).
        with changes.recorded(style_id, who["username"], "Style editor"):
            repo.save_style(payload, style_id,
                            keep_yarns=role not in auth.SECTION_WRITERS)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return repo.load_style(style_id)


@router.post("/{style_id}/lock")
def lock(style_id: int, payload: dict = Body(...),
         who: dict = Depends(auth.require_panel_writer)):
    """`{locked: true|false}`: lock the style, or make it editable again.

    The style editor's switch (22 Dec 2026). While locked, the database
    refuses every change to the style and its deletion (migration 0055);
    this route only sets the mark. The operator's and the superadmin's,
    the same accounts that may delete a style: a lock is there to stop
    exactly that, so whoever may take it off may do the deed anyway.

    The editor asks "are you sure?" before unlocking. The name on the lock
    comes from the token, never from the body.
    """
    locked = payload.get("locked")
    if not isinstance(locked, bool):
        raise HTTPException(status_code=400, detail="locked is true or false")
    try:
        with changes.recorded(style_id, who["username"], "Lock"):
            return repo.set_style_lock(style_id, locked, who["username"])
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Style not found") from exc


@router.put("/{style_id}/operations")
def update_operations(style_id: int, payload: dict = Body(...)):
    """Replace one style's operation minutes and nothing else.

    `{"operations": [{"code": "LINK", "minutes": 30}, ...]}` — the same rows
    the whole-style PUT takes. For the IM backfill, which must not send a
    style's sizes and colourways back through a save to change its minutes.

    `minutes` is the target. A row may also say `actual_minutes`, the timed
    figure; a row that does not leaves the stored one alone.
    """
    rows = payload.get("operations")
    if not isinstance(rows, list):
        raise HTTPException(status_code=400, detail="operations must be a list")
    try:
        stored = repo.set_style_operations(style_id, rows)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"id": style_id, "stored": stored}


@router.delete("/{style_id}")
def delete_style(style_id: int,
                 who: dict = Depends(auth.require_panel_writer)):
    """Remove a style and everything on it. A copy is kept in CXL.

    The button is at the foot of the style panel, and the panel is the
    operator's. Until 9 Dec 2026 any signed-in account could do this, which
    made the most destructive thing in the app the least guarded.
    """
    gone = repo.delete_style(style_id, who["username"])
    if gone is None:
        raise HTTPException(status_code=404, detail="Style not found")
    # What went with it, so the page can say so rather than a bare "deleted".
    return {"ok": True, **gone}


@router.get("/{style_id}/costing")
def get_costing(style_id: int):
    """The calculated columns for this style — one row per size x colourway.

    Nothing here is stored: it is recomputed from the style's inputs and the
    season's rates every time it is asked for (schema.md §5).
    """
    # An existence check, not a full load: load_style builds the whole
    # editor payload (colorways, BOM, sizes, operations) only to be thrown
    # away here. style_exists is one indexed probe.
    if not repo.style_exists(style_id):
        raise HTTPException(status_code=404, detail="Style not found")
    return repo.costing(style_id)
