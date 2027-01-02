"""The Claude models a person may choose from, and how each one is asked.

The list is Claude's own (31 Dec 2026: "i want the user can really custom the
model"). A new version is on it the day it comes out, one that is gone is off
it, and what a model accepts is read from it too. So a new one needs nothing
here but its price.
"""
from __future__ import annotations

import logging
import re
import threading
import time

log = logging.getLogger(__name__)

# Where a person starts: the cheapest by far, and tried with this app's own
# questions. A newer Haiku is on the list too, but this moves by hand, after
# the same questions were asked to that one.
START = "claude-haiku-5-5"
LINES = ("haiku", "sonnet", "opus", "fable", "mythos")  # the cheapest first
MOST = 32_000                                           # tokens of one answer
KEEP_SECONDS, AGAIN_SECONDS = 3600, 60

# US dollars for a million tokens read, read again and written, from
# platform.claude.com/docs/en/about-claude/pricing on 31 Dec 2026.
PRICES = {
    "claude-haiku-5-5": (0.10, 0.01, 0.50),
    "claude-haiku-4-5": (1, 0.10, 5),
    "claude-sonnet-5-6": (2, 0.10, 10),
    "claude-sonnet-5-5": (2, 0.10, 10),
    "claude-sonnet-5": (2, 0.20, 10),
    "claude-sonnet-4-6": (3, 0.30, 15),
    "claude-opus-5-6": (4, 0.20, 20),
    "claude-opus-5-5": (4, 0.20, 20),
    "claude-opus-5": (5, 0.50, 25),
    "claude-opus-4-8": (5, 0.50, 25),
    "claude-opus-4-7": (5, 0.50, 25),
    "claude-opus-4-6": (5, 0.50, 25),
    "claude-fable-5-2": (8, 0.20, 40),
    "claude-fable-5-1": (10, 0.25, 50),
    "claude-fable-5": (10, 1, 50),
}
# What a usual question came to on 31 Dec 2026: on the first one in dollars, and
# on the others, which think less (settings), in tokens in the same order. What
# is read fresh is kept for the next round, which costs a quarter more.
START_COST, USUAL = 0.00103, (2_200 * 1.25, 22_000, 770)

EFFORTS = ("low", "medium", "high", "xhigh", "max")
# What there is to choose from when Claude's list cannot be read.
KNOWN = [{"id": f"claude-{line}-{number.replace('.', '-')}", "name": f"{line.title()} {number}",
          "line": line, "newest": True, "thinks": "adaptive", "efforts": EFFORTS,
          "most": 128_000, "room": 1_000_000}
         for line, number in (("haiku", "5.5"), ("sonnet", "5.6"), ("opus", "5.6"))]


def _read(info) -> dict:
    """One line of Claude's list, with what the app needs of it."""
    said = info.to_dict(mode="json")

    def can(*path) -> bool:
        at = said.get("capabilities")
        for step in path:
            at = (at or {}).get(step)
        return bool((at or {}).get("supported"))

    return {"id": said["id"], "name": said["display_name"].removeprefix("Claude "),
            "line": said.get("line") or "", "since": said.get("created_at") or "",
            "thinks": next((t for t in ("adaptive", "enabled") if can("thinking", "types", t)), None),
            "efforts": tuple(e for e in EFFORTS if can("effort", e)),
            "most": said.get("max_tokens") or MOST, "room": said.get("max_input_tokens") or 200_000}


def _ordered(found: list[dict]) -> list[dict]:
    """The newest of each line, then the older ones; the cheaper line first."""
    found = sorted(found, key=lambda m: m["since"], reverse=True)
    out = []
    for m in found:
        first = next(o for o in found if o["line"] == m["line"])
        out.append({**m, "newest": first is m})
    return sorted(out, key=lambda m: (not m["newest"], LINES.index(m["line"])
                                      if m["line"] in LINES else len(LINES)))


_held: tuple[float, list[dict]] = (0.0, KNOWN)
_asking = threading.Lock()


def listed(client) -> list[dict]:
    """Claude's list, asked for once an hour. The chat goes on without it: with
    the last one there was, or with the few that are known."""
    global _held
    with _asking:
        until, models = _held
        if time.monotonic() >= until:
            keep = KEEP_SECONDS
            try:
                asked = client().with_options(timeout=10, max_retries=0).models.list(limit=100)
                models = _ordered([_read(m) for m in asked]) or models
            except Exception:  # noqa: BLE001
                log.warning("Claude's list of models could not be read", exc_info=True)
                keep = AGAIN_SECONDS
            _held = (time.monotonic() + keep, models)
        return models


def forget() -> None:
    global _held
    with _asking:
        _held = (0.0, KNOWN)


def start(models: list[dict]) -> str:
    """Where a person starts, as long as Claude still has it."""
    return START if any(m["id"] == START for m in models) else models[0]["id"]


def times(model_id: str) -> int | None:
    """How many times the cost of the one a person starts on, for the same
    question. None when its price is not known here."""
    if model_id == START:
        return 1
    price = PRICES.get(re.sub(r"-\d{8}$", "", model_id))
    if price is None:
        return None
    got = sum(p * n for p, n in zip(price, USUAL)) / 1e6 / START_COST
    return max(1, round(got) if got < 10 else round(got / 5) * 5)


def settings(model: dict) -> dict:
    """What is asked of this model alone."""
    out = {"model": model["id"], "max_tokens": min(MOST, model["most"])}
    if model["thinks"] == "adaptive":
        out["thinking"] = {"type": "adaptive"}
    elif model["thinks"] == "enabled":
        out["thinking"] = {"type": "enabled", "budget_tokens": 8_000}
    # Haiku keeps to its instructions better when it thinks harder, and at its
    # price that costs next to nothing.
    effort = "high" if model["line"] == "haiku" else "medium"
    if effort in model["efforts"]:
        out["output_config"] = {"effort": effort}
    # A question a safety check turned away by mistake goes to another model.
    # Haiku has no such second try.
    if model["line"] != "haiku":
        out["fallbacks"] = "default"
    return out
