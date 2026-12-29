"""The IM Sheet — one season, laid out the way its IM MASTER workbook is.

Everybody reads it; what it reads and why it is shaped the way it is are in
app/im_sheet.py. The superadmin account types into it, a cell at a time
(app/im_sheet_edit.py, 14 Dec 2026).
"""
from fastapi import APIRouter, Body, Depends, File, HTTPException, UploadFile

from .. import auth, changes, im_sheet, im_sheet_edit, sheet_file

router = APIRouter(prefix="/api/im-sheet", tags=["im-sheet"])


@router.put("/{season}/header-color")
def set_header_color(season: str, payload: dict = Body(...),
                     who: str = Depends(auth.require_operator)):
    """Colour one heading of the season's sheet, for everybody.

    Any signed-in account but a guest: a colour is a mark on the sheet, not
    a figure in it, so it is not kept to the superadmin as typing is.
    Answers with every heading colour the season has.
    """
    try:
        colors = im_sheet_edit.set_header_color(
            season, payload.get("key"), payload.get("color"))
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"header_colors": colors}


@router.get("/{season}")
def sheet(season: str):
    """The season's styles, each with its sizes and its colours.

    Anybody signed in may read it, as they may read the Matrix: main.py's
    middleware has already turned away a request with no token.
    """
    out = im_sheet.sheet(season)
    if out is None:
        raise HTTPException(status_code=404, detail="No such season")
    return out


@router.patch("/cell")
def set_cell(payload: dict = Body(...),
             who: dict = Depends(auth.require_sheet_writer)):
    """Store one cell, and answer with its style read again.

    The superadmin account only (auth.SHEET_WRITERS) — asked for on 14 Dec
    2026: "only by the Super admin role". The whole style comes back, not
    the cell: a weight moves a dozen costs along its row, and a style's own
    value is printed on every row the garment has.
    """
    try:
        style_id = int(payload.get("style_id"))
    except (TypeError, ValueError):
        raise HTTPException(400, "Which style?") from None
    try:
        with changes.recorded(style_id, who["username"], "IM"):
            style = im_sheet_edit.set_cell(
                style_id, payload.get("key"), payload.get("value"),
                size=payload.get("size"), colorway_id=payload.get("colorway_id"),
                label=payload.get("label"))
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"style": style}


@router.post("/read-file")
async def read_file(file: UploadFile = File(...),
                    who: dict = Depends(auth.require_sheet_writer)):
    """A spreadsheet sent back for Import, as rows of text.

    Reading only: nothing is stored. The page works out what would change
    from these rows and shows the list before anything is saved. Kept to
    whoever may type into the sheet, since importing is typing in bulk.
    """
    data = await file.read(sheet_file.MAX_BYTES + 1)
    try:
        rows = sheet_file.read(file.filename or "", data)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"name": file.filename, "rows": rows}


def _styles_of(cells) -> list[int]:
    """The styles an import touches. A cell that names none is refused by
    set_cells, with a sentence of its own."""
    return [c["style_id"] for c in cells or []
            if isinstance(c, dict) and isinstance(c.get("style_id"), int)]


@router.post("/{season}/cells")
def set_cells(season: str, payload: dict = Body(...),
              who: dict = Depends(auth.require_sheet_writer)):
    """The cells an import changes, stored together or not at all.

    The page sends the list the person has just read and said yes to
    (im_sheet_edit.set_cells).
    """
    try:
        with changes.recorded(_styles_of(payload.get("cells")), who["username"], "IM import"):
            return im_sheet_edit.set_cells(payload.get("cells"), season)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
