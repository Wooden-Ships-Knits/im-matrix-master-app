"""Costing, read only: per style, per season, and held against Excel.

Nothing here keeps a write. The preview runs a save and rolls it back. The
figures are v_style_costing's (migration 0039);
the inputs are typed in the other sections, the rates come from each
season's IM MASTER (load_costing.py), and the gaps are estimated by
estimate_costing.py — each estimate named as one.
"""
from fastapi import APIRouter, Body, HTTPException, Query

from .. import costing

router = APIRouter(prefix="/api/costing", tags=["costing"])


@router.get("/seasons")
def seasons():
    """Every season's rates, landed recipe and margin targets, with their source."""
    return costing.seasons()


@router.get("/style/{style_id}")
def style(style_id: int):
    """One style: the chain per size and finishing, estimates, Excel's figures."""
    out = costing.style(style_id)
    if out is None:
        raise HTTPException(status_code=404, detail="Style not found")
    return out


@router.post("/preview/{style_id}")
def preview(style_id: int, payload: dict = Body(...)):
    """The style's chain as if the editor's form were saved now. Nothing is
    kept: the save runs inside a transaction that is rolled back. A POST
    because it carries the whole form, so only an operator can ask."""
    try:
        out = costing.preview(style_id, payload)
    except (ValueError, LookupError) as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    if out is None:
        raise HTTPException(status_code=404, detail="Style not found")
    return out


@router.get("/season/{code}")
def board(code: str):
    """The margin board: one line per style and finishing, at M/L."""
    out = costing.board(code.upper())
    if out is None:
        raise HTTPException(status_code=404, detail=f"No season {code}")
    return out


@router.get("/checks")
def checks(season: str | None = Query(None)):
    """The app against Excel row by row, and the costing review queue."""
    code = season.upper() if season else None
    return {"excel": costing.excel_check(code), "review": costing.review(code)}
