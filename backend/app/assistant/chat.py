"""The conversation: asking Claude, running what it calls, and keeping it.

The Messages API with a loop of our own rather than a hosted agent, because
the two things this needs are here: the app's database, and the person who
has to say yes before anything is saved.

What Claude was sent is kept word for word and only ever added to. Its
thinking is tied to what came before it, so an edited history is refused.
"""
from __future__ import annotations

import difflib
import hashlib
import json
import logging
import re
from datetime import datetime
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from ..db import pool, transaction
from ..settings import settings
from . import edits, graph, models, tools

log = logging.getLogger(__name__)

SKILL = Path(__file__).with_name("skill.md")
ROUNDS = 30             # one question may look things up this many times
FULL = 200_000          # tokens of conversation; past it, a new chat is cheaper and clearer
LONGEST_QUESTION = 8_000
FALLBACK = "server-side-fallback-2026-07-01"
# A link to a style in what Claude writes, and one that has not come whole yet.
TO_STYLE = re.compile(r"\[([^\[\]\n]+)\]\(#/edit/(\d+)\)")
BEGUN = re.compile(r"\[[^\[\]\n]{0,200}(?:\](?:\([^()\s]{0,40})?)?$")
GONE = "That model is not available any more. Choose another one."
SEASON = re.compile(r"^[SF]\d\d |[ ,(]+[SF]\d\d\)?$")  # told along with a name


class Stopped(Exception):
    """Why there is no answer, in words for the person."""


# ------------------------------------------------------------------ the client
def ready() -> bool:
    return bool(settings.anthropic_api_key)


@lru_cache(maxsize=1)
def client():
    # Imported here, so an app without a key starts without the package.
    import anthropic

    return anthropic.Anthropic(api_key=settings.anthropic_api_key)


def offered() -> list[dict]:
    """The models to choose from. Without a key there is nobody to ask."""
    return models.listed(client) if ready() else models.KNOWN


def choice() -> dict:
    """The same for the page, and where a person starts."""
    every = offered()
    return {"start": models.start(every), "models": [
        {**{k: m[k] for k in ("id", "name", "line", "newest")}, "times": models.times(m["id"])}
        for m in every]}


def chosen(model_id: str | None) -> dict | None:
    """One of them by its id. When none was said, the one a person starts on."""
    every = offered()
    wanted = model_id or models.start(every)
    return next((m for m in every if m["id"] == wanted), None)


@lru_cache(maxsize=1)
def prompt() -> tuple[str, list[dict], str]:
    """The skill, the tools, and a mark that changes when either does."""
    skill, defined = SKILL.read_text(encoding="utf-8"), tools.definitions()
    mark = hashlib.sha256(json.dumps([skill, defined], sort_keys=True).encode()).hexdigest()[:16]
    return skill, defined, mark


# ------------------------------------------------------------------ keeping it
def _one(sql: str, args: tuple) -> dict | None:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, args)
        return cur.fetchone()


def chats(username: str) -> list[dict]:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, title, updated_at FROM assistant_chats"
                    " WHERE username = %s AND messages <> '[]' ORDER BY updated_at DESC LIMIT 40",
                    (username,))
        return cur.fetchall()


def _chat(chat_id: int, username: str) -> dict:
    """A chat is its owner's: anybody else's is not there."""
    row = _one("SELECT * FROM assistant_chats WHERE id = %s AND username = %s",
               (chat_id, username))
    if row is None:
        raise LookupError("That chat is not there any more")
    return row


def _cards(chat_id: int) -> list[dict]:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, tool_use_id, rows, status, told FROM assistant_cards"
                    " WHERE chat_id = %s ORDER BY id", (chat_id,))
        return cur.fetchall()


def shown(card: dict) -> dict:
    return {k: card[k] for k in ("id", "rows", "status")}


def view(chat_id: int, username: str) -> dict:
    """The conversation as the person sees it: what was said, and the cards."""
    chat = _chat(chat_id, username)
    cards = {c["tool_use_id"]: c for c in _cards(chat_id)}
    turns = []
    for m in chat["messages"]:
        if m["role"] == "user":
            said = [b["text"] for b in m["content"] if b["type"] == "text"]
            if said:
                # The first block is what the app adds (_question).
                turns.append({"who": "me", "parts": [{"text": said[-1]}]})
            continue
        if not turns or turns[-1]["who"] == "me":
            turns.append({"who": "claude", "parts": []})
        for b in m["content"]:
            if b["type"] == "text" and b["text"].strip():
                turns[-1]["parts"].append({"text": named(b["text"], chat["messages"])})
            elif b["type"] == "tool_use" and b["id"] in cards:
                turns[-1]["parts"].append({"card": shown(cards[b["id"]])})
    return {"id": chat["id"], "title": chat["title"], "turns": turns}


def delete(chat_id: int, username: str) -> None:
    _chat(chat_id, username)
    with transaction() as conn:
        conn.execute("DELETE FROM assistant_chats WHERE id = %s", (chat_id,))


# ------------------------------------------------------------------ the cards
def _card(card_id: int, username: str) -> dict:
    row = _one("SELECT a.* FROM assistant_cards a JOIN assistant_chats c ON c.id = a.chat_id"
               " WHERE a.id = %s AND c.username = %s", (card_id, username))
    if row is None:
        raise LookupError("That list of changes is not there any more")
    if row["status"] != "waiting":
        raise edits.Refused("That list was answered already")
    return row


def _answer(conn, card_id: int, status: str) -> None:
    done = conn.execute("UPDATE assistant_cards SET status = %s, answered_at = now()"
                        " WHERE id = %s AND status = 'waiting'", (status, card_id))
    if done.rowcount != 1:
        raise edits.Refused("That list was answered already")


def decline(card_id: int, who: dict) -> dict:
    card = _card(card_id, who["username"])
    with transaction() as conn:
        _answer(conn, card_id, "declined")
    return shown({**card, "status": "declined"})


def save(card_id: int, who: dict) -> dict:
    """Store what the card says, if that is still what it would do.

    Worked out again from the styles as they are now. When somebody changed
    one in between, the card gets the new list and the person is asked again:
    they said yes to a list they read, not to another one.
    """
    card = _card(card_id, who["username"])
    plans = edits.preview_all([edits.StyleEdit(**e) for e in card["edits"]], who["role"])
    rows = [{k: p[k] for k in ("style_id", "name", "season", "changes")} for p in plans]
    if rows != card["rows"]:
        if not rows:
            raise edits.Refused("Every value is already like this. There is nothing to save.")
        with transaction() as conn:
            conn.execute("UPDATE assistant_cards SET rows = %s WHERE id = %s",
                         (Jsonb(rows), card_id))
        return {**shown({**card, "rows": rows}), "again": True}
    edits.save(plans, who, lambda conn: _answer(conn, card_id, "saved"))
    graph.forget()
    return shown({**card, "status": "saved"})


# ------------------------------------------------------------------ asking
def _question(text: str, who: dict, place: dict, cards: list[dict]) -> dict:
    """The person's words, with what the app knows about the moment before them.

    Here and not in the skill: the skill is the same for everybody, so it is
    read once and kept, and a date in it would be a new prompt every day.
    """
    now = datetime.now(ZoneInfo("Asia/Makassar"))
    lines = [f"Today is {now:%A %d %B %Y}.",
             f"Asked by {who['username']}, whose account is: {who['role']}."]
    for name, label in (("page", "Page open"), ("season", "Season chosen"),
                        ("style_id", "Style open, by id")):
        if place.get(name):
            lines.append(f"{label}: {str(place[name])[:60]}")
    for c in cards:
        what = {"saved": "The person SAVED it.", "declined": "The person said no to it.",
                "waiting": "The person has not answered it yet; it is NOT saved."}[c["status"]]
        lines.append(f"Card {c['id']}: {what}")
    return {"role": "user", "content": [
        {"type": "text", "text": "<app>\n" + "\n".join(lines) + "\n</app>"},
        {"type": "text", "text": text}]}


def _kept(message) -> list[dict]:
    """Claude's answer as it is sent back next time: unchanged, except that a
    turn another model finished drops what the first one left half done."""
    blocks = [b.to_dict(mode="json") for b in message.content]
    for b in blocks:
        b.pop("parsed_output", None)
    switch = max((i for i, b in enumerate(blocks) if b["type"] == "fallback"), default=-1)
    return [b for i, b in enumerate(blocks)
            if i >= switch or b["type"] in ("text", "fallback")]


def _words_only(messages: list[dict]) -> list[dict]:
    """The conversation without thinking and lookups, for when the skill, the
    tools or the account changed under it and the rest is no longer accepted."""
    out = []
    for m in messages:
        said = [{"type": "text", "text": b["text"]} for b in m["content"]
                if b["type"] == "text" and b["text"].strip()]
        if said:
            out.append({"role": m["role"], "content": said})
    return out


def _count(used: dict, message) -> None:
    u = message.usage
    read, wrote = u.cache_read_input_tokens or 0, u.cache_creation_input_tokens or 0
    used["input"] += u.input_tokens + wrote
    used["cached"] += read
    used["output"] += u.output_tokens
    used["context"] = u.input_tokens + wrote + read + u.output_tokens


def _round(messages: list[dict], model: dict):
    """One request to Claude. Gives its words as they come, then the message."""
    skill, defined, _ = prompt()
    with client().beta.messages.stream(
        **models.settings(model),
        # The skill and tools are the same for everybody, so they are kept on
        # their own; the conversation is kept as it grows.
        system=[{"type": "text", "text": skill, "cache_control": {"type": "ephemeral"}}],
        cache_control={"type": "ephemeral"},
        tools=defined,
        messages=messages,
        # For Haiku too: a chat that was on another model can hold a mark of
        # such a second try, and that is refused without this.
        betas=[FALLBACK],
    ) as stream:
        for event in stream:
            if event.type == "text":
                yield event.text
        return stream.get_final_message()


def _why(exc) -> str:
    import anthropic

    # Used up is not busy: trying again in a minute would not help. An empty
    # balance or a limit set in the Console can come as a plain 400, which
    # only its words tell from the others.
    if isinstance(exc, (anthropic.PaymentRequiredError, anthropic.EnforcedSpendLimitReachedError)) \
            or isinstance(exc, anthropic.BadRequestError) \
            and any(w in str(exc).lower() for w in ("credit balance", "usage limits")):
        return "The app has no Claude credit left. Ask a superadmin to add some, or wait for next month's."
    if isinstance(exc, (anthropic.AuthenticationError, anthropic.PermissionDeniedError)):
        return "Claude did not accept the app's API key. Ask a superadmin to check it."
    if isinstance(exc, (anthropic.RateLimitError, anthropic.OverloadedError)):
        return "Claude is busy right now. Try again in a minute."
    if isinstance(exc, anthropic.NotFoundError):
        return GONE
    if isinstance(exc, anthropic.APIConnectionError):
        return "The app cannot reach Claude. Check the internet and try again."
    return "Claude could not answer. Try again."


def ask(chat_id: int | None, text: str, place: dict, who: dict, model_id: str | None = None):
    """Answer one question, as events: `chat`, `text`, `step`, `card`, `done`, `error`.

    The model may be another one than the last question's. The conversation
    goes along whole: what the new model cannot read of the old one's
    thinking, Claude leaves out by itself.

    Kept only when it is answered. A question that failed leaves the chat as
    it was, and its cards with it, so asking again starts clean.
    """
    skill_mark = prompt()[2]
    if chat_id is None:
        chat = _one("INSERT INTO assistant_chats (username, title, made_with)"
                    " VALUES (%s, %s, %s) RETURNING *",
                    (who["username"], " ".join(text.split())[:80], skill_mark))
    else:
        chat = _chat(chat_id, who["username"])
    before = len(chat["messages"])
    cards = [c for c in _cards(chat["id"]) if not c["told"]]
    made: list[int] = []
    used = {"input": 0, "cached": 0, "output": 0, "context": 0}
    answered = False
    yield {"type": "chat", "id": chat["id"], "title": chat["title"]}
    try:
        model = chosen(model_id)
        if model is None:
            raise Stopped(GONE)
        # An older model has less room; a part of it is for the answer.
        if chat["context_tokens"] > min(FULL, model["room"] * 4 // 5):
            raise Stopped("This chat is full. Start a new one to go on.")
        messages = chat["messages"] if chat["made_with"] == skill_mark \
            else _words_only(chat["messages"])
        messages = [*messages, _question(text, who, place, cards)]
        yield from _until_answered(messages, model, chat["id"], who, made, used)
        _keep(chat["id"], before, messages, skill_mark, used, cards)
        answered = True
        yield {"type": "done"}
    except Stopped as exc:
        yield {"type": "error", "message": str(exc)}
    except Exception as exc:  # noqa: BLE001 — said in the chat, and logged
        import anthropic

        log.exception("The assistant could not answer in chat %s", chat["id"])
        yield {"type": "error", "message": _why(exc) if isinstance(exc, anthropic.APIError)
               else "Something went wrong in the app. Try again."}
    finally:
        if not answered:
            _undo(chat["id"], made, used)


def _until_answered(messages: list[dict], model: dict, chat_id: int, who: dict,
                    made: list[int], used: dict):
    import anthropic

    again = spoke = False
    for _ in range(ROUNDS):
        try:
            message = yield from _said(messages, model)
        except anthropic.BadRequestError:
            # Thinking from before a change of key can be refused. Only at a
            # fresh question: later on, the words alone are not enough.
            if again or len(messages) < 2 or messages[-1]["content"][0]["type"] != "text":
                raise
            again = True
            messages[:] = _words_only(messages[:-1]) + messages[-1:]
            continue
        except ValueError:
            # Tool input that is not JSON at all: the round is asked for again.
            if again:
                raise
            again = True
            continue
        _count(used, message)
        if message.stop_reason == "refusal":
            raise Stopped("Claude would not answer that. Say it another way, or choose another model.")
        if message.stop_reason == "max_tokens":
            raise Stopped("The answer got too long. Ask for a smaller part of it.")
        if message.stop_reason not in ("end_turn", "tool_use", "stop_sequence"):
            raise Stopped("Claude could not answer. Try again.")
        blocks = _kept(message)
        messages.append({"role": "assistant", "content": blocks})
        spoke = spoke or any(b["type"] == "text" and b["text"].strip() for b in blocks)
        calls = [b for b in blocks if b["type"] == "tool_use"]
        if message.stop_reason != "tool_use" or not calls:
            if not spoke and not made:  # it can think the answer and never say it
                raise Stopped("Claude could not answer. Try again.")
            return
        results = []
        for call in calls:
            yield {"type": "step", "tool": call["name"], "about": tools.about(call["name"],
                                                                              call["input"])}
            fresh: list[dict] = []

            def keep_card(asked, rows, call=call, fresh=fresh):
                card = _one("INSERT INTO assistant_cards (chat_id, tool_use_id, edits, rows)"
                            " VALUES (%s, %s, %s, %s) RETURNING *",
                            (chat_id, call["id"], Jsonb(asked), Jsonb(rows)))
                made.append(card["id"])
                fresh.append(card)
                return card["id"]

            said, wrong = tools.run(call["name"], call["input"], who, keep_card)
            results.append({"type": "tool_result", "tool_use_id": call["id"], "content": said,
                            **({"is_error": True} if wrong else {})})
            for card in fresh:
                yield {"type": "card", "card": shown(card)}
        messages.append({"role": "user", "content": results})
    raise Stopped("That took too many steps. Ask for a smaller part of it.")


def named(text: str, messages: list[dict]) -> str:
    """The text as it is shown: a link to a style has its name and opens it.

    Haiku slips now and then when it copies (31 Dec 2026): FAIR ISLAND for FAIR
    ISLE, or style 596, the number in its code, for style 562. The name and the
    id say the same thing, so one puts the other right. When neither does, the
    words stay without a link.
    """
    if "(#/edit/" not in text:
        return text
    styles = graph.current().names

    @lru_cache(maxsize=1)
    def read() -> set[int]:
        """Every number Claude was shown. A style's id can only come from there."""
        return {int(n) for m in messages if m["role"] == "user" for b in m["content"]
                for n in re.findall(r"\d{1,9}", b.get("text") or b.get("content") or "")}

    def called(style) -> list[str]:
        return [graph.key(style[f]) for f in ("name", "sy_name", "code") if style[f]]

    def right(link):
        words, sid = link[1], int(link[2])
        style, said = styles.get(sid), SEASON.sub("", graph.key(words.replace("*", "")))
        if style and any(name in said for name in called(style)):
            return link[0]
        if not style and sid in read():
            return words  # it was there when Claude read it, and is gone since
        meant = [i for i in read() if i in styles and said in called(styles[i])]
        if meant:
            return f"[{words}](#/edit/{meant[0]})" if len(meant) == 1 else words
        if style and difflib.SequenceMatcher(None, said, graph.key(style["name"])).ratio() >= 0.8:
            return f"[{style['name']}](#/edit/{sid})"
        return link[0] if style and sid in read() else words  # "open it"

    return TO_STYLE.sub(right, text)


def _said(messages, model):
    """_round, with its words turned into events. A link waits until it is
    whole, because it is looked at first."""
    source, held = _round(messages, model), ""
    while True:
        try:
            held += next(source)
        except StopIteration as end:
            if held:
                yield {"type": "text", "text": held}
            return end.value
        begun = BEGUN.search(held)
        at = begun.start() if begun else len(held)
        whole, held = held[:at], held[at:]
        if whole:
            yield {"type": "text", "text": named(whole, messages)}


def _keep(chat_id, before, messages, mark, used, cards) -> None:
    with transaction() as conn:
        # Only onto what was read: the same chat open twice must not lose half.
        kept = conn.execute(
            "UPDATE assistant_chats SET messages = %s, made_with = %s, context_tokens = %s,"
            " input_tokens = input_tokens + %s, cached_tokens = cached_tokens + %s,"
            " output_tokens = output_tokens + %s, updated_at = now()"
            " WHERE id = %s AND jsonb_array_length(messages) = %s",
            (Jsonb(messages), mark, used["context"], used["input"], used["cached"],
             used["output"], chat_id, before))
        if kept.rowcount != 1:
            raise Stopped("This chat is being used in another tab. Open it again to go on.")
        # A card still waiting is told about again, when it has been answered.
        conn.execute("UPDATE assistant_cards SET told = true WHERE id = ANY(%s)"
                     " AND status <> 'waiting'",
                     ([c["id"] for c in cards if c["status"] != "waiting"],))


def _undo(chat_id, made, used) -> None:
    """A question that was not answered: its unanswered cards go, its cost stays."""
    with transaction() as conn:
        conn.execute("DELETE FROM assistant_cards WHERE id = ANY(%s) AND status = 'waiting'",
                     (made,))
        conn.execute("UPDATE assistant_chats SET input_tokens = input_tokens + %s,"
                     " cached_tokens = cached_tokens + %s, output_tokens = output_tokens + %s"
                     " WHERE id = %s", (used["input"], used["cached"], used["output"], chat_id))
