"""Master Data — a season of the MASTER DATA PLANNING sheet (app/master_data.py)."""
from fastapi import APIRouter, HTTPException, Query

from .. import master_data

router = APIRouter(prefix="/api/master-data", tags=["master-data"])


@router.get("/{season}")
def read(season: str, fresh: bool = Query(False)):
    """The season's rows, one per style and colour. `fresh` reads the sheet
    again instead of answering with the last three minutes' copy.

    Anybody signed in may read it, as they may the IM Sheet. Nothing here
    writes: the sheet is where it is typed.
    """
    out = master_data.season(season, fresh)
    if out is None:
        raise HTTPException(404, f"No season {season}")
    return out
