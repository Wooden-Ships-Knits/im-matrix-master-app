"""The one door another system writes through (app/time_test.py).

main.py (guard_api) opens /api/time-test/ to the time test's own token and
to nobody else, and opens nothing else to that token.
"""
from fastapi import APIRouter, Body, HTTPException

from .. import time_test

router = APIRouter(prefix="/api/time-test", tags=["time-test"])


@router.put("/styles/{style_id}/actuals")
def put_actuals(style_id: int, payload: dict = Body(...)):
    try:
        return time_test.save(style_id, payload)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
