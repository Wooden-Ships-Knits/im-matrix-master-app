"""The Base Bodies page — styles grouped by the body they are built on
(app/similar.py)."""
from fastapi import APIRouter, Query

from .. import similar

router = APIRouter(prefix="/api/base-bodies", tags=["base-bodies"])


@router.get("")
def base_bodies(q: str | None = Query(None, max_length=100),
                season: str | None = Query(None, max_length=8)):
    """Every base body with its styles, most-used first. Read only, so
    anybody signed in may read it."""
    return similar.base_bodies(q=q, season=season)
