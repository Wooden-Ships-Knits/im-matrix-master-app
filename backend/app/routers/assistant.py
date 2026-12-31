"""The assistant's chat (app/assistant).

For the accounts, and not for guests: a guest signs in without a password,
and every question is paid for. A chat is seen by the person who asked it.
"""
import json

from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.responses import StreamingResponse

from .. import auth
from ..assistant import chat, edits, graph

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


@router.get("")
def start(who: dict = Depends(auth.require_writer)):
    """Whether it can answer, and this person's chats, the latest first."""
    return {"ready": chat.ready(), "chats": chat.chats(who["username"])}


@router.get("/models")
def models(who: dict = Depends(auth.require_writer)):
    """The Claude models to choose from, and the one a person starts on."""
    return chat.choice()


@router.get("/graph")
def linked(season: str, who: dict = Depends(auth.require_writer)):
    """One season of the graph Claude finds its way with, to be drawn."""
    return graph.current().part(season)


@router.get("/chats/{chat_id}")
def read(chat_id: int, who: dict = Depends(auth.require_writer)):
    try:
        return chat.view(chat_id, who["username"])
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.delete("/chats/{chat_id}", status_code=204)
def delete(chat_id: int, who: dict = Depends(auth.require_writer)):
    try:
        chat.delete(chat_id, who["username"])
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc


@router.post("/ask")
def ask(payload: dict = Body(...), who: dict = Depends(auth.require_writer)):
    """`{chat, model, text, place}`. Answers line by line, one JSON event to a line."""
    text = str(payload.get("text") or "").strip()
    chat_id, place = payload.get("chat"), payload.get("place")
    model = payload.get("model")
    if not text:
        raise HTTPException(400, "Write a question first")
    if len(text) > chat.LONGEST_QUESTION:
        raise HTTPException(400, "That question is too long")
    if chat_id is not None and not isinstance(chat_id, int):
        raise HTTPException(400, "chat is a number")
    if chat.chosen(model) is None:
        raise HTTPException(400, chat.GONE)
    if not chat.ready():
        raise HTTPException(503, "The assistant is not set up yet: it needs a Claude API key.")
    if chat_id is not None:
        read(chat_id, who)  # a 404 now, rather than in the middle of a stream

    def lines():
        for event in chat.ask(chat_id, text, place if isinstance(place, dict) else {}, who, model):
            yield json.dumps(event, ensure_ascii=False, default=str) + "\n"

    # Neither nginx nor the gzip layer may hold the words back to pack them.
    return StreamingResponse(lines(), media_type="application/x-ndjson", headers={
        "X-Accel-Buffering": "no", "Content-Encoding": "identity", "Cache-Control": "no-store"})


@router.post("/cards/{card_id}/save")
def save(card_id: int, who: dict = Depends(auth.require_writer)):
    """The person read the list and pressed Save. `again` when it changed."""
    return _answered(chat.save, card_id, who)


@router.post("/cards/{card_id}/decline")
def decline(card_id: int, who: dict = Depends(auth.require_writer)):
    return _answered(chat.decline, card_id, who)


def _answered(what, card_id: int, who: dict) -> dict:
    try:
        return what(card_id, who)
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except edits.Refused as exc:
        raise HTTPException(409, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
