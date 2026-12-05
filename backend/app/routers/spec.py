"""Spec & pola sheets: one per style, or loose ones started from scratch.

The editor (frontend/src/spec/) saves the whole sheet at once; app/spec.py
and migration 0040 say why it is one document.
"""
from fastapi import APIRouter, Body, HTTPException, Query

from .. import spec

router = APIRouter(prefix="/api/spec", tags=["spec"])


def _version(value) -> int | None:
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int):
        raise HTTPException(status_code=422, detail="version must be a whole number")
    return value


@router.get("")
def season_list(season: str | None = Query(None)):
    """The season's styles with their sheets, and the loose sheets."""
    return spec.season_list(season)


@router.get("/style/{style_id}")
def for_style(style_id: int):
    """A style's sheet, its sticker and its other seasons' sheets."""
    out = spec.for_style(style_id)
    if out is None:
        raise HTTPException(status_code=404, detail="Style not found")
    return out


@router.get("/{sheet_id}")
def get_sheet(sheet_id: int):
    out = spec.get(sheet_id)
    if out is None:
        raise HTTPException(status_code=404, detail="Sheet not found")
    return out


@router.post("", status_code=201)
def create(payload: dict = Body(...)):
    """{style_id?, doc}. Without a style_id the sheet is a loose one."""
    style_id = payload.get("style_id")
    if style_id is not None and (isinstance(style_id, bool) or not isinstance(style_id, int)):
        raise HTTPException(status_code=422, detail="style_id must be a whole number")
    try:
        return spec.create(style_id, payload.get("doc"))
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except spec.Conflict as e:
        raise HTTPException(status_code=409, detail=str(e)) from e


@router.put("/{sheet_id}")
def save(sheet_id: int, payload: dict = Body(...)):
    """{doc, version, force?}. `version` is the one the editor opened."""
    try:
        return spec.save(sheet_id, payload.get("doc"), _version(payload.get("version")),
                         force=payload.get("force") is True)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    except LookupError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except spec.Conflict as e:
        raise HTTPException(status_code=409, detail=str(e)) from e


@router.delete("/{sheet_id}")
def delete(sheet_id: int):
    if not spec.delete(sheet_id):
        raise HTTPException(status_code=404, detail="Sheet not found")
    return {"ok": True}
