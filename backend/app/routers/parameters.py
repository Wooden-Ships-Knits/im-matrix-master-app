"""The Parameter page — a season's constants (app/parameters.py)."""
from fastapi import APIRouter, Body, Depends, HTTPException

from .. import auth, parameters

router = APIRouter(prefix="/api/parameters", tags=["parameters"])


@router.get("/{season}")
def read(season: str):
    """Every constant of the season, grouped, with what each one does.
    Anybody signed in may read it: the costing screens print the same."""
    out = parameters.read(season)
    if out is None:
        raise HTTPException(404, "No such season")
    return out


@router.put("/{season}")
def write(season: str, payload: dict = Body(...),
          who: dict = Depends(auth.require_parameter_writer)):
    """Store { changes: {key: value}, was: {key: value} }. The superadmin
    account only: one figure here moves the cost of the whole season."""
    try:
        out = parameters.write(season, payload.get("changes"), payload.get("was"))
    except parameters.Stale as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    if out is None:
        raise HTTPException(404, "No such season")
    return out
