"""ProtoTap: a new sweater, entered while it is being developed (app/prototap.py)."""
from fastapi import APIRouter, Body, Depends, HTTPException, Query

from .. import auth, changes, prototap, suggest

router = APIRouter(prefix="/api/prototap", tags=["prototap"])


def _answer(work):
    try:
        return work()
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except prototap.PrototypeFinal as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("")
def list_prototypes(season: str | None = Query(None)):
    return prototap.listing(season)


@router.get("/options")
def options():
    """Declared before /{style_id}, so "options" is not read as an id."""
    return prototap.options()


@router.get("/past-styles")
def past_styles(season: str = Query(...)):
    """What a prototype of `season` can be similar to."""
    return prototap.past_styles(season)


@router.get("/base-bodies")
def base_bodies(season: str = Query(...)):
    """The base bodies a prototype of `season` can start from."""
    return prototap.base_bodies(season)


@router.get("/similar")
def similar(season: str = Query(...), name: str = "", based_body: str = "",
            yarn_type: str = "", sleeve_category: str = "",
            gauge: list[str] = Query([]),
            lebar_cm: float | None = None, tinggi_cm: float | None = None):
    """The past styles closest to what is on the form. A read: nothing of the
    form is stored, and it need not have been saved."""
    return suggest.similar_for({
        "season": season, "name": name, "based_body": based_body,
        "yarn_type": yarn_type, "sleeve_category": sleeve_category,
        "gauge": gauge, "lebar_cm": lebar_cm, "tinggi_cm": tinggi_cm})


@router.get("/{style_id}")
def get_prototype(style_id: int):
    return _answer(lambda: prototap.load(style_id))


@router.post("", status_code=201)
def create_prototype(payload: dict = Body(...),
                     who: dict = Depends(auth.require_proto_writer)):
    return _answer(lambda: prototap.load(prototap.save(payload, who["username"])))


@router.put("/{style_id}")
def update_prototype(style_id: int, payload: dict = Body(...),
                     who: dict = Depends(auth.require_proto_writer)):
    """What was changed, and nothing else: a key left out stays as it is."""
    def work():
        with changes.recorded(style_id, who["username"], "ProtoTap"):
            prototap.save(payload, who["username"], style_id)
        return prototap.load(style_id)
    return _answer(work)


@router.post("/{style_id}/final")
def set_final(style_id: int, payload: dict = Body(...),
              who: dict = Depends(auth.require_proto_writer)):
    final = payload.get("final")
    if not isinstance(final, bool):
        raise HTTPException(status_code=400, detail="final is true or false")

    def work():
        prototap.set_final(style_id, final, who["username"])
        return prototap.load(style_id)
    return _answer(work)
