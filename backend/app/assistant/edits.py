"""A change somebody asked the assistant for: tried out, then saved.

The same rules as the helper Nabu works with (.claude/skills/im-master), kept
in step with it: what a style IS (its name, season, status) is changed by a
person in the app; a new collection, material, content code or yarn is added
by a person; a locked style is left alone.

`preview` stores nothing. `save` runs only when the person has pressed Save,
under their account, and only if the list is still the one they read.
"""
from __future__ import annotations

import re

from psycopg.rows import dict_row
from pydantic import BaseModel, ConfigDict, Field

from .. import auth, changes, repo
from ..db import transaction
from ..routers.styles import _own_half  # what a role may save, said once

MOST_STYLES = 25
CHANNELS = ("BOTH", "000 ONLY", "SY ONLY")
LISTS = {"sizes": "sizes", "measurements": "measurements", "operations": "minutes",
         "colorways": "colours, add_colours or yarns"}
PERSON = {"name", "season", "status", "style_number", "matrix_parked"}
READ_ONLY = {"id", "version", "locked_at", "locked_by", "name_temporary", "repeat_pending",
             "prototap", "needs_photo", "temporary", "knit_actuals", "weight_actuals",
             "hang_tag", "duty_category", "hs_code", "image_path", *repo.FIXED, *repo.BOX}
LEFT_OUT = {"YR", "SALE"}
# A new spelling in one of these makes a new entry for the whole team.
KNOWN = {"collection": "collections_by_season", "content_code": "contentCodes",
         "material": "materials"}

Value = str | float | int | bool | None


class Part(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SetField(Part):
    field: str = Field(description="A field name as style_details shows it")
    value: Value = Field(description="The new value; null clears the field")


class SizeEdit(Part):
    size: str
    weight_kg: float | None = None
    pre_wt_kg: float | None = None
    pcs_per_box: int | None = None


class MeasureEdit(Part):
    point: str = Field(description="Like 'Lebar / Width'")
    size: str
    cm: float


class MinuteEdit(Part):
    operation: str = Field(description="The operation's code, like LINK")
    minutes: float


class ColourEdit(Part):
    colour: str
    warehouse: str = Field(description="BOTH, 000 ONLY or SY ONLY")


class NewColour(Part):
    colour: str
    warehouse: str | None = None


class YarnEdit(Part):
    colour: str
    line: int = Field(ge=1, description="1 is the first yarn; the next free number adds a line")
    yarn: str | None = Field(None, description="The full name, like 'YCA BREAKER WHITE - 658'")
    percent: float | None = None
    ends: float | None = None


class StyleEdit(Part):
    style_id: int
    set: list[SetField] = []
    sizes: list[SizeEdit] = []
    measurements: list[MeasureEdit] = []
    minutes: list[MinuteEdit] = []
    colours: list[ColourEdit] = []
    add_colours: list[NewColour] = []
    yarns: list[YarnEdit] = []


class Refused(ValueError):
    """Why a change cannot be made, in words to pass on."""


def _same(a, b) -> bool:
    a, b = ("" if v is None else str(v).strip() for v in (a, b))
    if a.lower() == b.lower():
        return True
    try:
        return float(a) == float(b)
    except ValueError:
        return False


def _channel(value) -> str:
    if str(value or "").upper() not in CHANNELS:
        raise Refused(f"{value!r} is not a warehouse: {', '.join(CHANNELS)}")
    return str(value).upper()


def _pick(rows, field, wanted, what) -> dict:
    for row in rows:
        if str(row[field]).upper() == str(wanted).strip().upper():
            return row
    raise Refused(f"No {what} {wanted!r}. It has: " + ", ".join(str(r[field]) for r in rows))


def _given(part: Part, *but) -> dict:
    return {k: v for k, v in part.model_dump(exclude_unset=True).items() if k not in but}


def _fields(style: dict, asked: list[SetField], meta: dict) -> dict:
    out = {}
    for one in asked:
        name, value = one.field.strip(), one.value
        if name in LISTS:
            raise Refused(f"{name} is a list: use {LISTS[name]}")
        if name in PERSON:
            raise Refused(f"{name} is changed by a person, on the style's own page")
        if name in ("sell_sy", "sell_000"):
            raise Refused("Set whs_channel instead: BOTH, 000 ONLY or SY ONLY")
        if name not in style or name in READ_ONLY:
            raise Refused(f"{name!r} is not a field that can be set")
        if isinstance(value, str):
            value = value.strip() or None
        if name == "whs_channel":
            # The two tick boxes decide the channel, and it follows them.
            channel = _channel(value)
            out["sell_sy"], out["sell_000"] = channel != "000 ONLY", channel != "SY ONLY"
            continue
        if name in KNOWN and value:
            have = meta[KNOWN[name]]
            if name == "collection":
                have = have.get(style["season"], [])
            real = {str(h).upper(): h for h in have if str(h).upper() not in LEFT_OUT}
            if str(value).upper() not in real:
                raise Refused(f"{name} {value!r} is not in the app. It has: "
                              + ", ".join(sorted(real)) + ". A person adds a new one.")
            value = real[str(value).upper()]
        out[name] = value
    return out


def _yarn_names(meta: dict) -> dict:
    names = (y if isinstance(y, str) else y.get("name") or "" for y in meta["yarns"])
    return {n.upper(): n for n in names if n}


def payload_of(style: dict, edit: StyleEdit, role: str, meta: dict) -> dict:
    """The save that makes this edit, from the style as it is stored now."""
    out = _fields(style, edit.set, meta)
    for e in edit.sizes:
        _pick(style["sizes"], "size", e.size, "size").update(_given(e, "size"))
    if edit.sizes:
        out["sizes"] = style["sizes"]
    for e in edit.measurements:
        _pick(style["sizes"], "size", e.size, "size")
        for m in style["measurements"]:
            if (m["pom"].lower(), m["size"].upper()) == (e.point.strip().lower(), e.size.upper()):
                m["value_cm"] = e.cm
                break
        else:
            style["measurements"].append(
                {"pom": e.point.strip(), "size": e.size.upper(), "value_cm": e.cm})
    if edit.measurements:
        out["measurements"] = style["measurements"]
    for e in edit.minutes:
        _pick(style["operations"], "code", e.operation, "operation")["override"] = e.minutes
    if edit.minutes:
        # `override` is the style's own figure; without one it uses the standard.
        out["operations"] = [{"code": o["code"], "minutes": o["override"]}
                             for o in style["operations"] if o["override"] is not None]

    colours = style["colorways"]
    for e in edit.add_colours:
        name = " ".join(e.colour.split()).upper()
        if not name:
            raise Refused("A colour needs a name")
        if re.search(r"\s\d+$", name):
            raise Refused(f"{name!r} ends in a number. That is a substitute and not a"
                          " colour: use the name without it.")
        if any(c["name"].upper() == name for c in colours):
            raise Refused(f"{name} is already on this style")
        colours.append({"name": name, "bom": [],
                        **({"whs_channel": _channel(e.warehouse)} if e.warehouse else {})})
    for e in edit.colours:
        _pick(colours, "name", e.colour, "colour")["whs_channel"] = _channel(e.warehouse)
    if edit.yarns and role not in auth.SECTION_WRITERS:
        raise Refused(f"The {role} account does not fill in yarn lines")
    for e in edit.yarns:
        colour = _pick(colours, "name", e.colour, "colour")
        bom, given = colour["bom"], _given(e, "colour", "line")
        if e.line > len(bom) + 1:
            raise Refused(f"{colour['name']} has {len(bom)} yarn lines;"
                          f" the next one is {len(bom) + 1}")
        if "yarn" in given:
            if not given["yarn"]:
                raise Refused("Taking a yarn line away is done by a person, in the app")
            have = _yarn_names(meta)
            if given["yarn"].strip().upper() not in have:
                raise Refused(f"Yarn {given['yarn']!r} is not in the app. A person adds a new one.")
            given["yarn"] = have[given["yarn"].strip().upper()]
        if e.line > len(bom):
            if "yarn" not in given:
                raise Refused("A new yarn line needs its yarn")
            bom.append({"yarn": None, "percent": None, "ends": None, "component": None})
        bom[e.line - 1].update(given)
    if edit.colours or edit.add_colours or edit.yarns:
        out["colorways"] = colours
    if not out:
        raise Refused("No change was named")
    return out


def _try(style_id: int, payload: dict, role: str) -> list[dict]:
    return changes.preview(style_id, _own_half(payload, role),
                           keep_yarns=role not in auth.SECTION_WRITERS) or []


def preview(edit: StyleEdit, role: str, meta: dict | None = None) -> dict:
    """What this edit would change. Nothing is stored."""
    style = repo.load_style(edit.style_id)
    if style is None:
        raise Refused(f"There is no style {edit.style_id}")
    head = f"{style['name']} ({style['season']})"
    if style["locked_at"]:
        raise Refused(f"{head} is locked, which means finished. A person unlocks it in the app.")
    stored = dict(style)
    payload = payload_of(style, edit, role, meta or repo.meta())
    # A field this account may not write is left out of a save without a word,
    # so each one is asked about alone and refused out loud.
    for name, value in payload.items():
        if name not in LISTS and not _same(stored.get(name), value) \
                and not _try(edit.style_id, {name: value}, role):
            said = "whs_channel" if name.startswith("sell_") else name
            raise Refused(f"{head}: {said} would not be stored. The {role} account may not"
                          " write it, or the app works it out by itself.")
    return {"style_id": edit.style_id, "name": style["name"], "season": style["season"],
            "changes": _try(edit.style_id, payload, role), "payload": payload}


def preview_all(edits: list[StyleEdit], role: str) -> list[dict]:
    """Every style's list, those with nothing to change left out."""
    if len({e.style_id for e in edits}) != len(edits):
        raise Refused("A style is in the list twice: put its changes together")
    meta = repo.meta()
    return [p for p in (preview(e, role, meta) for e in edits) if p["changes"]]


def save(plans: list[dict], who: dict, inside) -> None:
    """Store them all or none. `inside(conn)` runs in the same transaction."""
    keep_yarns = who["role"] not in auth.SECTION_WRITERS
    with changes.recorded([p["style_id"] for p in plans], who["username"], "Assistant"):
        with transaction() as conn:
            inside(conn)
            with conn.cursor(row_factory=dict_row) as cur:
                for p in plans:
                    repo.write_style(cur, _own_half(p["payload"], who["role"]),
                                     p["style_id"], keep_yarns)
