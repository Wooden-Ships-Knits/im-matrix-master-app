"""What Claude may call. Everything here reads, except `propose_edits`,
which writes down a list for the person to save or not."""
from __future__ import annotations

import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .. import changes, costing, repo
from . import edits as editing
from . import graph, tables

# An answer longer than this is asked for again, narrower.
LONGEST = 60_000

Kind = Literal["style", "garment", "season", "collection", "smaller collection",
               "SY collection", "colour", "yarn", "yarn type", "base body", "material",
               "construction", "gauge"]


class Args(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Find(Args):
    """Find things by name: styles, garments, colours, yarns, collections, base bodies.
    Every word must be in the name; a style's full code works too. Start here when the
    person names something: the answer has the ids the other tools need."""
    text: str = Field(min_length=1)
    kind: Kind | None = None
    season: str | None = Field(None, description="Only styles and collections of it, like S27")


class Look(Args):
    """One thing in the graph: its facts and everything it is linked to, with counts.
    Follow a link by looking at the thing it leads to. Give `relation` to page through one
    long list of links, 100 at a time from `start`."""
    id: str = Field(description="Like style:947, colour:PURE SNOW, or yarn:YCA WHITE - 658")
    relation: str | None = Field(None, description="One of the link names a look shows")
    start: int = Field(0, ge=0)


class Connect(Args):
    """How two things are related: the shortest path of links between them."""
    a: str
    b: str


class Condition(Args):
    field: str
    is_: Literal["equal", "not equal", "contains", "not contains", "empty", "filled",
                 "above", "below", "at least", "at most"] = Field(alias="is")
    value: str | float | bool | list[str | float] | None = Field(
        None, description="A list with equal or not equal means any of these")


class Measure(Args):
    how: Literal["sum", "average", "min", "max", "distinct"]
    field: str


class Table(Args):
    table: Literal["styles", "colours", "yarn_lines", "sizes", "measurements", "sales",
                   "costing", "planning"]
    season: str | None = None
    where: list[Condition] = []
    group_by: list[str] = []
    measures: list[Measure] = Field([], description="More than the count, which is always given")
    show: list[str] = Field([], description="Fields to list when not grouping")
    sort: str | None = Field(None, description="A field, or count, or a measure, like: sum of pieces")
    descending: bool = False
    limit: int = Field(50, ge=1, le=tables.MOST)


Table.__doc__ = (
    "Filter, list, count and add up rows. Use it for how many, which ones and how much,"
    " instead of looking at things one by one. The tables and their fields: "
    + tables.about()
    + ". `rows_matched` is the true count even when fewer lines are shown.")


class StyleDetails(Args):
    """Everything stored on one style, under the field names an edit uses. Read this
    before proposing an edit. The yarn lines are in `colours`."""
    style_id: int
    parts: list[Literal["fields", "sizes", "measurements", "colours", "minutes", "costing",
                        "history", "names"]] = ["fields"]


class ProposeEdits(Args):
    """Hand the person a list of changes to save. Nothing is stored by this: the app shows
    each change as was -> now with a Save button, and only the person can press it. Put all
    the changes of one request in one call. The answer lists what would change; compare it
    with what was asked."""
    edits: list[editing.StyleEdit] = Field(min_length=1, max_length=editing.MOST_STYLES)


TOOLS = {"find": Find, "look": Look, "connect": Connect, "table": Table,
         "style_details": StyleDetails, "propose_edits": ProposeEdits}


def definitions() -> list[dict]:
    """The tools as Claude is given them. The same every time, in the same order:
    a change in them starts the prompt cache again."""
    return [{"name": name, "description": " ".join(model.__doc__.split()),
             "input_schema": {k: v for k, v in model.model_json_schema().items()
                              if k not in ("title", "description")},
             "eager_input_streaming": True}
            for name, model in TOOLS.items()]


def about(name: str, given) -> str:
    """What a call is for, in a few words, for the line the person sees."""
    given = given if isinstance(given, dict) else {}
    said = {"find": given.get("text"), "look": given.get("id"), "table": given.get("table"),
            "style_details": given.get("style_id")}.get(name)
    if name == "look" and str(said or "").startswith("style:"):
        node = graph.current().nodes.get(said)
        said = node["name"] if node else said
    if name == "style_details" and isinstance(said, int):
        node = graph.current().nodes.get(f"style:{said}")
        said = node["name"] if node else said
    return str(said or "")[:80]


def _details(a: StyleDetails) -> dict:
    style = repo.load_style(a.style_id)
    if style is None:
        raise LookupError(f"There is no style {a.style_id}")
    lists = {"sizes", "measurements", "operations", "colorways", "knit_actuals", "weight_actuals"}
    out = {"style_id": a.style_id, "name": style["name"], "season": style["season"],
           "locked": bool(style["locked_at"])}
    if "fields" in a.parts:
        flat = {k: v for k, v in style.items() if k not in lists and k != "id"}
        out["fields"] = {k: v for k, v in flat.items() if v not in (None, "")}
        out["empty_fields"] = [k for k, v in flat.items() if v in (None, "")]
    for part, field in (("sizes", "sizes"), ("measurements", "measurements"),
                        ("colours", "colorways"), ("minutes", "operations")):
        if part in a.parts:
            out[part] = style[field]
    if "costing" in a.parts:
        out["costing"] = costing.style(a.style_id)
    if "history" in a.parts:
        out["history"] = changes.history(a.style_id, 20)
    if "names" in a.parts:
        out["names"] = repo.style_name_history(a.style_id)
    return out


def run(name: str, given, who: dict, keep_card) -> tuple[str, bool]:
    """(what to tell Claude, whether it went wrong).

    `keep_card(edits, plans)` writes a list of changes down and gives its number.
    """
    model = TOOLS.get(name)
    if model is None:
        return f"There is no tool {name!r}", True
    try:
        a = model.model_validate(given)
    except ValidationError as exc:
        why = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors()[:5])
        return f"The input was not right. {why}", True
    try:
        if name == "find":
            out = graph.current().search(a.text, a.kind, a.season)
        elif name == "look":
            out = graph.current().look(a.id, a.relation, a.start)
        elif name == "connect":
            out = graph.current().connect(a.a, a.b)
        elif name == "table":
            out = tables.ask(graph.current(), a.table, a.season,
                             [w.model_dump(by_alias=True) for w in a.where], a.group_by,
                             [m.model_dump() for m in a.measures], a.show, a.sort,
                             a.descending, a.limit)
        elif name == "style_details":
            out = _details(a)
        else:
            plans = editing.preview_all(a.edits, who["role"])
            if not plans:
                return "Nothing would change: every value is already what was asked for.", False
            rows = [{k: p[k] for k in ("style_id", "name", "season", "changes")} for p in plans]
            card = keep_card([e.model_dump(exclude_unset=True) for e in a.edits], rows)
            out = {"card": card, "status": "shown to the person, not saved yet",
                   "would_change": rows}
    except (LookupError, ValueError) as exc:
        return str(exc.args[0] if exc.args else exc), True
    text = json.dumps(out, ensure_ascii=False, default=str, separators=(",", ":"))
    if len(text) > LONGEST:
        return ("That answer is too long to read. Ask for less: a season, fewer fields,"
                " or a smaller limit."), True
    return text, False
