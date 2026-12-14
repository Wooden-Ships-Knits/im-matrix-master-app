"""The IM Sheet — one season, laid out the way its IM MASTER workbook is.

Read only. What it reads and why it is shaped the way it is are in
app/im_sheet.py.
"""
from fastapi import APIRouter, HTTPException

from .. import im_sheet

router = APIRouter(prefix="/api/im-sheet", tags=["im-sheet"])


@router.get("/{season}")
def sheet(season: str):
    """The season's styles, each with its sizes and its colours.

    Anybody signed in may read it, as they may read the Matrix: main.py's
    middleware has already turned away a request with no token, and there
    is nothing here to write.
    """
    out = im_sheet.sheet(season)
    if out is None:
        raise HTTPException(status_code=404, detail="No such season")
    return out
