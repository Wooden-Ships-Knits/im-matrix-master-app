"""ProtoTap: the record of one prototype, on the style it is becoming.

A new sweater is entered while it is still being developed, when nobody
knows its code, its price or its warehouse. What is asked comes from Paola's
reviews of 18 and 19 Dec 2026 and the meeting of 20 Dec, which is the later
of the two and wins where they differ:

  * a temporary name and a collection. Nothing else is needed to save
  * the style it is similar to ("one of your first questions"), its base
    body, its armhole, and Lebar and Tinggi ("she's going to have to
    enter some kind of Lebar Tinggi"). The reviews had left these off
  * its yarns and their ply, the colour tested, the gauge
  * whether it is grassy, cotton, mercer or poodle (28 and 29 Dec 2026)
  * minutes per knitted panel and per step, and its weights ("when we do a
    new prototype, we are measuring the time, the weight")
  * a final name, once it has one, and Final, once the team says so

Not asked: size (always S/M), style code, tension, REP, quantity.

"Things that are brought in but are temporary, like names, base body, Lebar,
Tinggi, similar style": those stay yellow on the other screens until they
are changed there or the prototype is Final (repo.temporary_values).

There is no second copy. Everything the app has a place for is written to
the style by repo.write_style, the way every other screen writes it, so a
prototype is on the Matrix and the IM Sheet the moment it is saved.
style_prototypes (migration 0056) keeps only what a style has no place for.

A save carries what was CHANGED on the screen and nothing else. A prototype
is opened again for weeks, and in between somebody corrects its yarn in the
style editor: a screen that sent every box back would undo them.
"""
from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import repo
from .db import pool, transaction

# The machines a gauge is made of, in the order a gauge is written: the main
# machine first. Picked, never typed ("build apps that eliminate errors").
# Read out of the S25 to F27 workbooks on 19 Dec 2026; Paola has still to
# confirm the nine. The form asks for this list (options), and has none.
MACHINES = ("1.5GG", "2GG", "3BP", "3B", "6B", "3GP", "3GG", "5GG", "7GG")

# The gauge in a style code of the IM, K59Y2IW119: its number is the main
# machine, without the ones the trims are knitted on. Read on 2 Jan 2027 out of
# the F27 and S27 packets, which carry the number and the machines side by side.
# 6 stands on one style only, and 8 and 9 are for Novi to confirm.
CODE_MACHINES = {"1": "1.5GG", "2": "3B", "3": "3GG", "4": "6B",
                 "5": "5GG", "6": "2GG", "8": "3GP", "9": "3BP"}

# The knitted panels, as the paper form of the prototype process prints
# them. A style has one knitting figure (knit_minutes_dev); these add up to it.
PANELS = (
    ("penel_tangan", "PANEL TANGAN"), ("rib_tangan", "RIB TANGAN"),
    ("penel_depan", "PANEL DEPAN"), ("rib_badan_depan", "RIB BADAN DEPAN"),
    ("penel_belakang", "PANEL BELAKANG"),
    ("rib_badan_belakang", "RIB BADAN BELAKANG"),
    ("plaket_badan", "PLAKET BADAN"), ("plaket_kerah", "PLAKET KERAH"),
    ("cowl_neck", "COWL NECK"), ("kantong", "KANTONG"),
)
PANEL_KEYS = tuple(k for k, _ in PANELS)

# How far back a base body is offered from, in seasons of half a year: a Fall 27
# prototype is offered Fall 27's and Fall 26's. "Make sure it's a two-year
# limit. And then they can always type in an old one" (28 Dec 2026), the
# base bodies of 2025 being the ones nobody will review.
BODY_SEASONS = 2

SIZE = "S/M"
# What the tested colour is called on the style until somebody names it. The
# yarns hang off a colour, and Paola's rule is that no colour is needed.
UNNAMED = "TEST COLOR"
MAX_NAME = 200
MAX_PLY = 9

# Free text on the style, under the style's own column names.
# The similar styles are a list, one to a line (repo.similar_list), so they
# are cleaned apart from the rest.
SIMILAR = "similar_style_past"
TEXTS = {SIMILAR: "similar style", "based_body": "base body",
         "sleeve_category": "armhole",
         # Grassy, cotton, mercer or poodle, as the code the Matrix's Yarn row
         # has (YST, YCA, YAC, YP: frontend/src/yarn.js, YARN_CODE).
         "yarn_type": "yarn"}
# Measured across and down, at S/M. The point of measure is the wording the
# Index Matrix has (frontend/src/wants.js, POMS).
MEASURES = {"lebar_cm": ("Lebar / Width", "Lebar"),
            "tinggi_cm": ("Tinggi / Length", "Tinggi")}

FIELDS = ("season", "temporary_name", "final_name", "collection", "test_color",
          "gauge", "yarns", "knit", "operations", "panel_g", "finished_g",
          *TEXTS, *MEASURES)


class PrototypeFinal(Exception):
    """A change asked of a prototype marked final. The route answers 409."""


# ------------------------------------------------------------------- values
def _text(v) -> str:
    return " ".join(str(v or "").split())


def _same(a, b) -> bool:
    return _text(a).upper() == _text(b).upper()


def _plain(v):
    """A number as JSON writes it: 12.50 and 12.5 are one answer."""
    if v is None:
        return None
    n = Decimal(str(v)).normalize()
    return int(n) if n == n.to_integral_value() else float(n)


def figure(v, what: str):
    """A number that is 0 or more, or None for an empty box. Anything else
    is refused: a typing slip must not be stored as "not entered"."""
    if v is None or (isinstance(v, str) and not v.strip()):
        return None
    try:
        n = Decimal(str(v).strip().replace(",", "."))
    except InvalidOperation:
        raise ValueError(f"{what} must be a number") from None
    if not n.is_finite() or n < 0:
        raise ValueError(f"{what} must be 0 or more")
    if n > 99999:
        raise ValueError(f"{what} is too large")
    return _plain(n)


def machines_of(text) -> list[str]:
    """The machines a stored gauge names: "3B + 3GG" is 3B and 3GG. A part
    that is not one of the nine is left out; the styles imported from the
    workbooks write the gauge in 109 ways."""
    # "1,5GG" is the 1.5 as it is written here, and not a 1 and a 5GG.
    parts = [p.strip().upper().replace(" ", "")
             for p in re.sub(r"\b1,5", "1.5", str(text or "")).replace("&", "+").replace(",", "+").split("+")]
    parts = [re.sub(r"^(\d+(\.\d+)?)G?$", r"\1GG", p) for p in parts]
    return [m for m in MACHINES if m in parts]


def main_machine(code, text) -> str | None:
    """The machine a style is knitted on: the one its IM code names (the 2 of
    "2I"; the letter says how it is patterned). Without a code, as a prototype
    is, the first of the machines written on it: they are kept main one first."""
    found = re.match(r"\s*(\d+)", str(code or ""))
    named = CODE_MACHINES.get(found[1]) if found else None
    return named or next(iter(machines_of(text)), None)


def gauge_text(machines) -> str:
    """A gauge written one way, whatever order the machines were tapped in."""
    if not isinstance(machines, (list, tuple)):
        raise ValueError("The gauge is a list of machines")
    odd = [m for m in machines if m not in MACHINES]
    if odd:
        raise ValueError(f"{odd[0]} is not a machine on the list")
    return " + ".join(m for m in MACHINES if m in machines)


def clean_yarns(rows) -> list[dict]:
    out = []
    for i, row in enumerate(rows or [], start=1):
        if not isinstance(row, dict):
            raise ValueError("The yarns are a list")
        yarn = _text(row.get("yarn")).upper()
        ply = figure(row.get("ply"), f"The ply of yarn {i}")
        before = figure(row.get("before_g"), f"The weight before of yarn {i}")
        after = figure(row.get("after_g"), f"The weight after of yarn {i}")
        if not yarn:
            if ply is None and before is None and after is None:
                continue
            raise ValueError(f"Pick yarn {i}")
        if ply is not None and (not isinstance(ply, int) or not 1 <= ply <= MAX_PLY):
            raise ValueError(f"The ply of {yarn} is 1 to {MAX_PLY}")
        if before is not None and after is not None and after > before:
            raise ValueError(f"{yarn} weighs more after knitting than before")
        out.append({"yarn": yarn, "ply": ply, "before_g": before, "after_g": after})
    if len(out) > repo.BOM_SLOTS:
        # A colour holds this many; write_style would drop the rest unsaid.
        raise ValueError(f"A style takes up to {repo.BOM_SLOTS} yarns")
    return out


def used_percents(yarns: list[dict]) -> list | None:
    """Each yarn's share of what was knitted in, or None until every yarn
    has been weighed before and after: a share of part of them is wrong."""
    used = []
    for y in yarns:
        if y["before_g"] is None or y["after_g"] is None:
            return None
        used.append(Decimal(str(y["before_g"])) - Decimal(str(y["after_g"])))
    total = sum(used)
    if not used or total <= 0:
        return None
    return [round(u * 100 / total, 4) for u in used]


def _free(key: str, v) -> str | None:
    """One of TEXTS, ready to store."""
    return repo.similar_list(v) if key == SIMILAR else _words(v, TEXTS[key])


def _words(v, what: str) -> str | None:
    """Free text as it was typed, but a base body is a name and names are in
    capitals (migration 0075), here too: the two are compared."""
    words = _text(v)
    if what == TEXTS["based_body"]:
        words = words.upper()
    if len(words) > MAX_NAME:
        raise ValueError(f"The {what} is too long")
    return words or None


def _main_ply(yarns: list[dict]):
    """The ply the style is known by: its first yarn's. The Matrix tags the
    card with it, which is how a chunky sweater is seen at a glance."""
    return yarns[0]["ply"] if yarns else None


def _still_temporary(given: dict, before: dict) -> dict:
    """What this form last said for the fields that come in as temporary.
    Kept beside the style so another screen can tell a value that is still
    the prototype's from one somebody has replaced since."""
    out = dict(before or {})
    for key in repo.PROTO_TEMPORARY:
        if key not in given:
            continue
        said = figure(given[key], MEASURES[key][1]) if key in MEASURES else (
            _words(given[key], TEXTS[key]))
        if said is None:
            out.pop(key, None)
        else:
            out[key] = said
    return out


def _measurements(given: dict, stored: list[dict]) -> list[dict]:
    """The style's measurements with the S/M ones this form asks replaced.
    The other sizes come later, from the spec, and are left as they are."""
    asked = {MEASURES[k][0]: figure(given[k], MEASURES[k][1])
             for k in MEASURES if k in given}
    rows = [m for m in stored if not (m["size"] == SIZE and m["pom"] in asked)]
    return rows + [{"pom": pom, "size": SIZE, "value_cm": cm}
                   for pom, cm in asked.items() if cm is not None]


def _figures(given, known, what) -> dict:
    """A {key: number} of boxes, refusing a key the form does not have."""
    if not isinstance(given, dict):
        raise ValueError(f"{what} is a list of figures")
    for key in given:
        if key not in known:
            raise ValueError(f"{key!r} is not a step on ProtoTap")
    return {k: figure(v, known[k]) for k, v in given.items()}


# ------------------------------------------------------------------ reading
def _tested(style: dict, proto: dict) -> dict | None:
    """The style's colour that ProtoTap writes. By name; the first one when
    it has been renamed on another screen since."""
    colours = style.get("colorways") or []
    for cw in colours:
        if _same(cw["name"], proto["test_color"]):
            return cw
    return colours[0] if colours else None


def named_final(style: dict, proto: dict) -> bool:
    """Has it its final name? Given here, or on any other screen: a style
    no longer called by its temporary name has been given another."""
    return proto["name_final"] or not _same(style["name"], proto["temporary_name"])


def form_of(style: dict, proto: dict) -> dict:
    """The form as it stands: the style's own values wherever it has them."""
    detail = proto["detail"] or {}
    cw = _tested(style, proto)
    weighed = [dict(y) for y in detail.get("yarns") or []]
    yarns = []
    for line in (cw or {}).get("bom") or []:
        if not line.get("yarn"):
            continue
        at = next((i for i, y in enumerate(weighed) if _same(y["yarn"], line["yarn"])), None)
        grams = weighed.pop(at) if at is not None else {}
        yarns.append({"yarn": line["yarn"], "ply": _plain(line.get("ends")),
                      "before_g": grams.get("before_g"), "after_g": grams.get("after_g")})
    sm = next((z for z in style.get("sizes") or [] if z["size"] == SIZE), {})
    kg = sm.get("weight_kg")
    return {
        "season": style["season"],
        "temporary_name": proto["temporary_name"],
        "final_name": style["name"] if named_final(style, proto) else "",
        "collection": style["collection"] or "",
        "test_color": "" if cw is None or _same(cw["name"], UNNAMED) else cw["name"],
        "gauge": machines_of(style.get("gauge")),
        "yarns": yarns,
        "knit": {k: v for k, v in (detail.get("knit") or {}).items() if v is not None},
        "operations": {o["code"]: _plain(o["override"])
                       for o in style.get("operations") or [] if o["override"] is not None},
        "panel_g": detail.get("panel_g"),
        "finished_g": _plain(Decimal(str(kg)) * 1000) if kg is not None else None,
        **{k: style.get(k) or "" for k in TEXTS},
        **{k: _plain(next((m["value_cm"] for m in style.get("measurements") or []
                           if m["pom"] == pom and m["size"] == SIZE), None))
           for k, (pom, _) in MEASURES.items()},
    }


def recorded(style: dict) -> dict:
    """What the time test recorded of it (app/time_test.py): the minutes it took
    to make, the knitting and every step, and what it weighed at S/M. "In
    prototype, you should have a weight and you should have the time that the
    prototype took to make" (28 Dec 2026). None: not recorded yet."""
    minutes = [p["minutes"] for p in style["knit_actuals"]] + [
        o["actual_minutes"] for o in style["operations"] if o["actual_minutes"] is not None]
    kg = next((w["weight_kg"] for w in style["weight_actuals"] if w["size"] == SIZE), None)
    return {"minutes": _plain(sum(minutes)) if minutes else None,
            "finished_g": None if kg is None else _plain(kg * 1000)}


def _row(cur, style_id: int, lock: bool = False) -> dict:
    cur.execute("SELECT * FROM style_prototypes WHERE style_id = %s"
                + (" FOR UPDATE" if lock else ""), (style_id,))
    row = cur.fetchone()
    if not row:
        raise LookupError("No such ProtoTap")
    return row


def similar_pending(style_id: int) -> bool:
    """Are its similar styles still waiting to be approved?"""
    with pool.connection() as conn:
        return conn.execute(f"SELECT {repo.SIMILAR_PENDING} FROM styles s"
                            " WHERE s.id = %s", (style_id,)).fetchone()[0]


def load(style_id: int) -> dict:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        proto = _row(cur, style_id)
    style = repo.load_style(style_id)
    if not style:
        raise LookupError("No such ProtoTap")
    return {
        "id": style_id, "name": style["name"],
        "name_temporary": not named_final(style, proto),
        "final": proto["final_at"] is not None, "final_by": proto["final_by"],
        "locked": style["locked_at"] is not None,
        "similar_pending": similar_pending(style_id),
        "updated_at": proto["updated_at"], "updated_by": proto["updated_by"],
        "form": form_of(style, proto), "actual": recorded(style),
    }


def listing(season: str | None = None) -> list[dict]:
    """The prototypes, the ones still being worked on first."""
    sql = f"""
        SELECT s.id, s.style_name AS name, se.code AS season, c.name AS collection,
               s.photo_url AS image_path, {repo.NAME_TEMPORARY} AS name_temporary,
               p.final_at IS NOT NULL AS final, s.locked_at IS NOT NULL AS locked,
               p.updated_at, p.updated_by
          FROM style_prototypes p
          JOIN styles s ON s.id = p.style_id
          JOIN seasons se ON se.id = s.season_id
          LEFT JOIN collections c ON c.id = s.collection_id
    """
    args = []
    if season:
        sql += " WHERE se.code = %s"
        args.append(season.strip().upper())
    sql += " ORDER BY (p.final_at IS NOT NULL), p.updated_at DESC, s.id DESC"
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, args)
        return [dict(r) for r in cur.fetchall()]


def past_styles(season: str) -> list[str]:
    """The styles a prototype can be similar to: every one of an earlier
    season, newest first, written the way the style editor's Use button
    writes one into the same box (SimilarStyles.jsx, similarLabel)."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT se.code || ' ' || s.style_name AS label
              FROM styles s JOIN seasons se ON se.id = s.season_id
             WHERE s.status <> 'draft'
               AND se.season_number < (SELECT season_number FROM seasons WHERE code = %s)
             ORDER BY se.season_number DESC, s.style_name
        """, (season.strip().upper(),))
        # A season can hold one name twice; the list offers it once.
        return list(dict.fromkeys(r["label"] for r in cur.fetchall()))


def base_bodies(season: str) -> list[dict]:
    """The base bodies a prototype of `season` can start from, one row for
    each style made on one: its name and yarn code, which say what it is
    knitted in (frontend/src/yarn.js, yarnOf), and its main machine. The form
    narrows them to the yarn and gauge picked (prototap.js, baseBodies).

    The gauge is the IM's and not the Matrix's, which counts the trims: a 3GG
    sweater with a 7GG trim "will say three in IM" (Paola, 31 Dec 2026).

    From this season and the same one a year earlier (BODY_SEASONS): Fall's
    on a Fall prototype, Spring's on a Spring one (29 Dec 2026)."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"""
            SELECT DISTINCT btrim(s.based_body) AS body, s.style_name AS name,
                   s.yarn_type, s.gauge AS code, s.gauge_detail AS machines,
                   {repo.NAME_TEMPORARY} AS name_temporary
              FROM styles s
              JOIN seasons se ON se.id = s.season_id
              JOIN seasons me ON me.code = %s
             WHERE btrim(s.based_body) <> ''
               AND left(se.code, 1) = left(me.code, 1)
               AND se.season_number BETWEEN me.season_number - %s AND me.season_number
             ORDER BY 1, 2
        """, (season.strip().upper(), BODY_SEASONS))
        return [{"body": r["body"], "name": r["name"], "yarn_type": r["yarn_type"],
                 "gauge": main_machine(r["code"], r["machines"]),
                 "name_temporary": r["name_temporary"]} for r in cur.fetchall()]


def options() -> dict:
    """The boxes of the form: its machines, panels and steps, in order."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT code, name, CASE WHEN applies_by_default THEN default_minutes END"
                    " AS standard FROM operations ORDER BY sort_order, code")
        steps = [{**r, "standard": _plain(r["standard"])} for r in cur.fetchall()]
    return {"machines": list(MACHINES), "max_ply": MAX_PLY,
            "max_yarns": repo.BOM_SLOTS, "steps": steps,
            "panels": [{"key": k, "name": n} for k, n in PANELS]}


# ------------------------------------------------------------------ writing
def _name(v, what: str) -> str:
    name = _text(v).upper()
    if len(name) > MAX_NAME:
        raise ValueError(f"The {what} is too long")
    return name


def _refuse_twin(cur, name: str, season: str, style_id: int | None) -> None:
    """One name, one style, in a season. Two prototypes called the same
    would also be taken for one garment (repo._ensure_product)."""
    cur.execute("SELECT 1 FROM styles s JOIN seasons se ON se.id = s.season_id"
                " WHERE se.code = %s AND upper(btrim(s.style_name)) = %s"
                "   AND s.id IS DISTINCT FROM %s", (season, name, style_id))
    if cur.fetchone():
        raise ValueError(f"{season} already has a style called {name}")


def _step_names(cur) -> dict:
    cur.execute("SELECT code, name FROM operations")
    return {r["code"]: r["name"] for r in cur.fetchall()}


def _colour_lines(yarns: list[dict], stored: list[dict]) -> list[dict]:
    """The yarn lines of the tested colour. What ProtoTap does not ask, the
    part of the garment and a share typed in the BOM, stays with its yarn."""
    left, shares, lines = [dict(x) for x in stored or []], used_percents(yarns), []
    for i, y in enumerate(yarns):
        at = next((n for n, x in enumerate(left) if _same(x.get("yarn"), y["yarn"])), None)
        was = left.pop(at) if at is not None else {}
        lines.append({"yarn": y["yarn"], "ends": y["ply"], "component": was.get("component"),
                      "percent": shares[i] if shares else was.get("percent")})
    return lines


def _sizes(style: dict, kg) -> list[dict]:
    """Every size of the style with the weights graded from this S/M."""
    out = []
    for z in style["sizes"]:
        grade = repo.SIZE_GRADES.get(z["size"], (None, 0))[0]
        if z["size"] == "X/S":
            grade = style["xs_weight_factor"]
        weight = z["weight_kg"] if grade is None else (
            None if kg is None else round(kg * Decimal(str(grade)), 5))
        out.append({"size": z["size"], "weight_kg": weight, "pcs_per_box": z["pcs_per_box"]})
    return out


def _known(payload: dict) -> dict:
    if not isinstance(payload, dict):
        raise ValueError("A ProtoTap is an object")
    odd = [k for k in payload if k not in FIELDS]
    if odd:
        raise ValueError(f"{odd[0]!r} is not asked on ProtoTap")
    return payload


def save(payload: dict, by: str, style_id: int | None = None) -> int:
    """Make a prototype, or change what `payload` names on one."""
    given = _known(payload)
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        if style_id is None:
            return _create(cur, given, by)
        proto = _row(cur, style_id, lock=True)
        if proto["final_at"] is not None:
            raise PrototypeFinal("This ProtoTap is final. Turn Final off to change it.")
        style = repo.load_style(style_id)
        _update(cur, style_id, style, proto, given, by)
        return style_id


def _create(cur, given: dict, by: str) -> int:
    name = _name(given.get("temporary_name"), "temporary name")
    final = _name(given.get("final_name"), "final name")
    collection = _text(given.get("collection")).upper()
    season = _text(given.get("season")).upper()
    if not name:
        raise ValueError("Give it a temporary name")
    if not collection:
        raise ValueError("Pick a collection")
    cur.execute("SELECT 1 FROM seasons WHERE code = %s", (season,))
    if not cur.fetchone():
        raise ValueError("Choose a season")
    _refuse_twin(cur, final or name, season, None)

    yarns = clean_yarns(given.get("yarns"))
    colour = _text(given.get("test_color")).upper() or (UNNAMED if yarns else None)
    knit = _figures(given.get("knit") or {}, dict(PANELS), "Knitting")
    steps = _figures(given.get("operations") or {}, _step_names(cur), "Steps")
    panel_g = figure(given.get("panel_g"), "Panel + BS")
    finished_g = figure(given.get("finished_g"), "The finished weight")

    style = {
        "name": final or name, "season": season, "collection": collection,
        # Active, not draft: the Matrix leaves drafts out, and a prototype is
        # meant to be seen there. Sold nowhere until somebody says where.
        "status": "active", "sell_sy": False, "sell_000": False,
        "gauge": gauge_text(given.get("gauge") or []),
        "operations": [{"code": c, "minutes": m} for c, m in steps.items()],
        "ply": _main_ply(yarns),
        "measurements": _measurements(given, []),
        **{k: _free(k, given.get(k)) for k in TEXTS},
    }
    if any(v is not None for v in knit.values()):
        style["knit_minutes_dev"] = _total(knit)
    if colour:
        style["colorways"] = [{"name": colour, "bom": _colour_lines(yarns, [])}]
    if finished_g is not None:
        # The other sizes are graded from S/M as they are added.
        style["sizes"] = [{"size": SIZE, "weight_kg": Decimal(str(finished_g)) / 1000}]
    style_id = repo.write_style(cur, style)
    cur.execute(
        "INSERT INTO style_prototypes (style_id, temporary_name, name_final, test_color,"
        " detail, created_by, updated_by) VALUES (%s,%s,%s,%s,%s,%s,%s)",
        (style_id, name, bool(final), colour,
         Jsonb({"knit": knit, "yarns": yarns, "panel_g": panel_g,
                "temporary": _still_temporary(given, {})}), by, by))
    return style_id


def _total(knit: dict):
    done = [Decimal(str(v)) for v in knit.values() if v is not None]
    return round(sum(done), 2) if done else None


def _update(cur, style_id: int, style: dict, proto: dict, given: dict, by: str) -> None:
    now = form_of(style, proto)
    detail = dict(proto["detail"] or {})
    out: dict = {}
    if "season" in given and not _same(given["season"], now["season"]):
        raise ValueError("The season is changed in the style editor")

    temporary, name_final = proto["temporary_name"], named_final(style, proto)
    if "temporary_name" in given:
        temporary = _name(given["temporary_name"], "temporary name")
        if not temporary:
            raise ValueError("Give it a temporary name")
    if "final_name" in given:
        final = _name(given["final_name"], "final name")
        name_final = bool(final)
    else:
        final = style["name"] if name_final else ""
    name = final or temporary
    if not _same(name, style["name"]):
        _refuse_twin(cur, name, style["season"], style_id)
        out["name"] = name

    if "collection" in given:
        collection = _text(given["collection"]).upper()
        if not collection:
            raise ValueError("Pick a collection")
        # A collection is one of its season's: written without it, it is refused.
        out["collection"], out["season"] = collection, style["season"]
    if "gauge" in given:
        out["gauge"] = gauge_text(given["gauge"])

    colour = proto["test_color"]
    if "test_color" in given or "yarns" in given:
        yarns = clean_yarns(given["yarns"]) if "yarns" in given else now["yarns"]
        asked = _text(given.get("test_color", now["test_color"])).upper()
        tested = _tested(style, proto)
        colour = asked or (UNNAMED if yarns else None)
        rows, placed = [], False
        for cw in style["colorways"]:
            if tested is None or cw["name"] != tested["name"]:
                if colour and _same(cw["name"], colour):
                    raise ValueError(f"{colour} is another colour of this style")
                rows.append({**cw, "was": cw["name"]})
                if tested and colour and cw.get("sub_to") == tested["name"]:
                    rows[-1]["sub_to"] = colour
                continue
            placed = True
            if colour:
                bom = _colour_lines(yarns, cw["bom"]) if "yarns" in given else cw["bom"]
                rows.append({**cw, "was": cw["name"], "name": colour, "bom": bom})
        if colour and not placed:
            rows.append({"name": colour, "bom": _colour_lines(yarns, [])})
        out["colorways"] = rows
        if "yarns" in given:
            detail["yarns"] = yarns
            # Unless somebody has set another on the style since.
            if style.get("ply") in (None, _main_ply(now["yarns"])):
                out["ply"] = _main_ply(yarns)

    for key in TEXTS:
        if key in given:
            out[key] = _free(key, given[key])
    if any(k in given for k in MEASURES):
        out["measurements"] = _measurements(given, style["measurements"])
    detail["temporary"] = _still_temporary(given, detail.get("temporary"))

    if "knit" in given:
        detail["knit"] = {**(detail.get("knit") or {}),
                          **_figures(given["knit"], dict(PANELS), "Knitting")}
        out["knit_minutes_dev"] = _total(detail["knit"])
    if "operations" in given:
        steps = {**now["operations"],
                 **_figures(given["operations"], _step_names(cur), "Steps")}
        out["operations"] = [{"code": c, "minutes": m} for c, m in steps.items()]
    if "panel_g" in given:
        detail["panel_g"] = figure(given["panel_g"], "Panel + BS")
    if "finished_g" in given:
        g = figure(given["finished_g"], "The finished weight")
        out["sizes"] = _sizes(style, None if g is None else Decimal(str(g)) / 1000)

    if out:
        repo.write_style(cur, out, style_id)
    cur.execute(
        "UPDATE style_prototypes SET temporary_name = %s, name_final = %s, test_color = %s,"
        " detail = %s, updated_at = now(), updated_by = %s WHERE style_id = %s",
        (temporary, name_final, colour, Jsonb(detail), by, style_id))


def set_final(style_id: int, final: bool, by: str) -> None:
    """Final, or back to being worked on. Nothing about the style changes."""
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        _row(cur, style_id, lock=True)
        cur.execute(
            "UPDATE style_prototypes SET final_at = CASE WHEN %s THEN coalesce(final_at, now()) END,"
            " final_by = CASE WHEN %s THEN coalesce(final_by, %s) END,"
            " updated_at = now(), updated_by = %s WHERE style_id = %s",
            (final, final, by, by, style_id))
