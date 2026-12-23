"""Similar styles, and styles grouped by the body they are built on.

Asked for at the 20 Dec 2026 meeting and made the top priority on 22 Dec:
"show every match, not only one", where a match is decided on base body,
construction, icons, zippers and buttons, so a new style can be priced
against what sold before. And a view that puts every style of one base body
together, "for example all the raglans".

Nothing here is stored. Every answer is worked out from the styles as they
are, so a base body typed in the editor shows up in both the next time
either is read. The pieces of a match:

  base body     styles.based_body, compared without case or spacing
  construction  styles.matrix_construction, as a SET of its "+" parts, so
                "Jersey + Rib + Intarsia" and "Jersey + Intarsia + Rib" are
                one construction
  icons         the motif words of the style name. There is no icon field:
                the motif is only ever written in the name (HEART CREW,
                FLAG SHELL, LOBSTER STRIPED CREW). What is left of the name
                once the garment words are taken out is the icon. Chosen
                with the user on 23 Dec 2026 over a field nobody has filled.
  zipper        a zip among the style's trims or its yarn lines, or ZIP in
                the name: only a fifth of styles list their trims, and
                every zip hoodie says so in its name
  buttons       the same, for buttons and snaps

The answers only ever look BACK: a match is from an earlier season than
the style asked about, because the point is a price that has already been
set. Also chosen on 23 Dec 2026.
"""
from __future__ import annotations

import re
from decimal import Decimal

from psycopg.rows import dict_row

from .db import pool

# Words of a style name that say what the garment is or what it is made of,
# not what is on it. Everything else in the name is taken to be its icon.
# Built from the 160 most common words of the 1,678 names on 23 Dec 2026:
# the garment, fit, neck, sleeve, yarn and finish words are here, and the
# motifs (FLAG, HEART, ANCHOR, LOBSTER, STAR, SKULL ...) are not.
GARMENT_WORDS = frozenset("""
    COTTON CHUNKY LIGHTWEIGHT LW MERCER CASHMERE MOHAIR WOOL ALPACA LINEN
    ACRYLIC MARLED HEATHERED MELANGE SOLID KNIT KNITTED SY
    CREW V NECK VNECK TOP TEE T SHIRT TAIL CARDI CARDIGAN HOODIE HOODY ZIP
    ZIPPER BUTTON BUTTONS POLO TANK VEST SHELL PULLOVER SWEATER JUMPER
    HENLEY ROLLNECK ROLL MOCK TURTLENECK TURTLE COWL WRAP CROP CROPPED
    BOYFRIEND SLOUCHY OVERSIZED BOXY FITTED RAGLAN SLEEVE SLEEVES
    SLEEVELESS 3/4 L/S S/S SHORT LONG HALF QUARTER BACK FRONT POCKET POCKETS
    CHIN STRIPED STRIPE STRIPES PRINTED PRINT EMBROIDERED EMBRO TIPPED
    RIBBED RIB CABLE CROCHET STITCHED TRIM DISTRESSED JERSEY BUM MINI
    MULTI CUSTOM CUSTOMIZABLE PERSONALIZED NAME
    A AN AND THE OF FOR IN WITH ON O OH LA &
""".split())

# What a trim's name starts with, by what it is. Read from the materials and
# yarn lines on 23 Dec 2026: XZIP and ZIPPER for zips; XB (XBP, XBT, XBS,
# XBTULANG, XBPJAS, XBPHORN), XKANCING ("kancing", button) and XSNAP for
# buttons. Gromets, stamps, labels and tags are trims but neither.
_ZIP_RE = re.compile(r"^\s*(XZIP|ZIPPER)", re.I)
_BUTTON_RE = re.compile(r"^\s*(XB|XKANCING|XSNAP)", re.I)

# What a box holds when somebody had nothing to put in it.
_BLANK = {"", "N", "-", "?", "NA", "N/A", "NONE", "TBA", "TBD"}

# How much each piece counts towards the order matches are listed in. The
# base body is the strongest: two styles on one body are cut the same.
WEIGHT = {"base_body": 4, "construction": 2, "icons": 2,
          "zipper": 1, "buttons": 1}

MAX_MATCHES = 60


def _blank(value) -> bool:
    return str(value or "").strip().upper() in _BLANK


# The yarn written after a body's name. "Lobster Striped Crew Cotton" and
# "Lobster Striped Crew" are one body; the yarn is the yarn field's.
_BODY_YARN = {"cotton", "ctn"}


def body_key(value) -> str:
    """A base body as it is compared.

    One body is written more than one way, so the comparison leaves out
    what does not change the body: case and spacing, the order of the
    words ("Ava Raglan Chunky Crew" is "Ava Raglan Crew Chunky"), the yarn
    named after it, a note in brackets ("(tanpa rib)", without rib) and a
    length added or taken off ("+ 4cm", "- 3 cm"). Those last two are the
    same body altered, and a match is about which body it was cut from.
    """
    if _blank(value):
        return ""
    text = str(value).lower()
    text = re.sub(r"\([^)]*\)?", " ", text)
    text = re.sub(r"[+-]\s*\d+(?:[.,]\d+)?\s*cm\b", " ", text)
    words = [w for w in re.split(r"[^a-z0-9/]+", text)
             if w and w not in _BODY_YARN]
    return " ".join(sorted(words))


def construction_key(value) -> frozenset:
    """The parts of a construction, in no order."""
    if _blank(value):
        return frozenset()
    parts = re.split(r"\s*\+\s*|\n", str(value))
    return frozenset(" ".join(p.split()).lower() for p in parts if p.strip())


def _singular(word: str) -> str:
    # STARS -> STAR, SKULLS -> SKULL; not GLASS, not BUS.
    if len(word) > 3 and word.endswith("S") and not word.endswith("SS"):
        return word[:-1]
    return word


def icons_of(name) -> list[str]:
    """The motif words of a style name, in the order they are written.

    "MINI STARFISH PRINTED CREW CHUNKY COTTON" -> ["STARFISH"];
    "KEY WEST CLOVER CREW CHUNKY COTTON" -> ["KEY", "WEST", "CLOVER"].
    """
    out = []
    for raw in re.split(r"[^A-Z0-9/&']+", str(name or "").upper()):
        word = raw.strip("'")
        if not word or word in GARMENT_WORDS or word.isdigit():
            continue
        word = _singular(word)
        if word in GARMENT_WORDS or word in out:
            continue
        out.append(word)
    return out


def _has(pattern: re.Pattern, trims: list[str]) -> list[str]:
    return [t for t in trims if pattern.match(t)]


def _money(value):
    return None if value is None else float(value) if isinstance(value, Decimal) else value


_STYLES_SQL = """
    SELECT s.id, s.style_name AS name, s.product_id,
           se.code AS season, se.season_number,
           col.name AS collection,
           s.photo_url AS image_path,
           s.based_body, s.matrix_construction, s.bottom_rib,
           s.similar_style_past,
           s.whls_line_price_usd, s.whls_retail_price_usd,
           s.final_sale_price_usd, s.final_sample_price_usd
      FROM styles s
      LEFT JOIN seasons se     ON se.id = s.season_id
      LEFT JOIN collections col ON col.id = s.collection_id
     WHERE s.status = 'active'
"""

# Every trim a style carries, from both places one is written: the style's
# own trims, and a trim entered as a yarn line on one of its colours.
_TRIMS_SQL = """
    SELECT t.style_id, m.name
      FROM style_trims t JOIN materials m ON m.id = t.material_id
    UNION
    SELECT cw.style_id, y.name
      FROM colorway_yarns cy
      JOIN yarn_colors y      ON y.id = cy.yarn_color_id
      JOIN style_colorways cw ON cw.id = cy.colorway_id
     WHERE y.name ~* '^\\s*(XZIP|ZIPPER|XB|XKANCING|XSNAP)'
"""


def _load(cur, where: str = "", args: tuple = ()) -> list[dict]:
    cur.execute(_STYLES_SQL + where, args)
    styles = [dict(r) for r in cur.fetchall()]
    cur.execute(_TRIMS_SQL)
    trims: dict[int, list[str]] = {}
    for r in cur.fetchall():
        trims.setdefault(r["style_id"], []).append(" ".join(r["name"].split()))
    for s in styles:
        own = sorted(trims.get(s["id"], []))
        words = set(re.split(r"[^A-Z]+", str(s["name"] or "").upper()))
        zips = _has(_ZIP_RE, own)
        buttons = _has(_BUTTON_RE, own)
        s["zippers"] = zips
        s["buttons"] = buttons
        s["has_zipper"] = bool(zips) or bool(words & {"ZIP", "ZIPPER"})
        s["has_buttons"] = bool(buttons) or bool(words & {"BUTTON", "BUTTONS"})
        s["icons"] = icons_of(s["name"])
        s["_body"] = body_key(s["based_body"])
        s["_con"] = construction_key(s["matrix_construction"])
        for k in ("whls_line_price_usd", "whls_retail_price_usd",
                  "final_sale_price_usd", "final_sample_price_usd"):
            s[k] = _money(s[k])
    return styles


def _public(s: dict) -> dict:
    return {k: v for k, v in s.items() if not k.startswith("_")}


def compare(me: dict, other: dict) -> dict:
    """What one style shares with another.

    `on` lists the pieces that agree, strongest first. Zipper and buttons
    count only when BOTH have one: two styles without a zip are not similar
    for it, and every crew neck in the book would match every other.
    `differs` names the trim one has and the other does not, since a zip
    moves the price.
    """
    on, differs = [], []
    if me["_body"] and me["_body"] == other["_body"]:
        on.append("base_body")
    if me["_con"] and me["_con"] == other["_con"]:
        on.append("construction")
    shared = [w for w in me["icons"] if w in other["icons"]]
    if shared:
        on.append("icons")
    for key, has in (("zipper", "has_zipper"), ("buttons", "has_buttons")):
        if me[has] and other[has]:
            on.append(key)
        elif me[has] != other[has]:
            differs.append(key)
    return {"on": on, "shared_icons": shared, "differs": differs,
            "score": sum(WEIGHT[k] for k in on)}


def similar_styles(style_id: int) -> dict | None:
    """Every earlier style this one is like, best first.

    A match needs at least one of base body, construction or an icon: a
    shared zip on its own says nothing about the garment. Returns None when
    there is no such style.
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            styles = _load(cur)
    me = next((s for s in styles if s["id"] == style_id), None)
    if me is None:
        return None
    mine = me["season_number"]
    matches = []
    for other in styles:
        if other["id"] == style_id or other["season_number"] is None:
            continue
        if mine is not None and other["season_number"] >= mine:
            continue
        got = compare(me, other)
        if not set(got["on"]) & {"base_body", "construction", "icons"}:
            continue
        matches.append({
            **_public(other), **got,
            # The same garment run before: the closest price there is.
            "same_style": bool(me["product_id"])
                          and other["product_id"] == me["product_id"],
        })
    # The same garment run before comes first whatever it scores: it is
    # the one price that was set for this very style.
    matches.sort(key=lambda m: (-int(m["same_style"]), -m["score"],
                                -(m["season_number"] or 0), m["name"] or ""))
    return {
        "style": _public(me),
        "total": len(matches),
        "matches": matches[:MAX_MATCHES],
        "weights": WEIGHT,
    }


def base_bodies(q: str | None = None, season: str | None = None) -> list[dict]:
    """Every base body with the styles built on it, most-used first.

    `q` keeps the bodies whose name holds every word typed ("raglan" finds
    Dalton Cropped Raglan Top Chunky and every other raglan); `season`
    keeps the styles of that season. The body is shown as it is most often
    written, since one body is spelled more than one way.
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            styles = _load(cur)
    words = str(q or "").lower().split()
    groups: dict[str, dict] = {}
    for s in styles:
        if not s["_body"]:
            continue
        if season and s["season"] != season:
            continue
        if words and not all(w in s["_body"] for w in words):
            continue
        g = groups.setdefault(s["_body"], {"key": s["_body"], "spellings": {},
                                           "styles": []})
        spelled = " ".join(str(s["based_body"]).split())
        g["spellings"][spelled] = g["spellings"].get(spelled, 0) + 1
        g["styles"].append(_public(s))
    out = []
    for g in groups.values():
        spellings = sorted(g["spellings"].items(), key=lambda kv: (-kv[1], kv[0]))
        g["styles"].sort(key=lambda s: (-(s["season_number"] or 0), s["name"] or ""))
        seasons = []
        for s in g["styles"]:
            if s["season"] and s["season"] not in seasons:
                seasons.append(s["season"])
        prices = [s["whls_line_price_usd"] for s in g["styles"]
                  if s["whls_line_price_usd"] is not None]
        out.append({
            "body": spellings[0][0],
            "key": g["key"],
            "spellings": [name for name, _ in spellings],
            "count": len(g["styles"]),
            "seasons": seasons,
            "whls_min": min(prices) if prices else None,
            "whls_max": max(prices) if prices else None,
            "styles": g["styles"],
        })
    out.sort(key=lambda g: (-g["count"], g["body"].lower()))
    return out


# ---------------------------------------------------------------- packing
#
# Pieces per box from a style packed before. Asked for on 23 Dec 2026, from
# the 18 Dec meeting's "base body, construction and ribbing as packing
# inputs instead of width and height": under the Packaging section, every
# style built like this one with its pieces per box, and Use copies them.
#
# Not only earlier seasons, unlike the price matches: a box filled in this
# season is as good a guide to the carton as one filled two seasons ago.

PACK_WEIGHT = {"base_body": 4, "construction": 2, "ribbing": 1}


def rib_key(value) -> str:
    """Whether a style has a bottom rib: "Y", "N", or "" when not known.

    The column is mostly Y or N. A few hold the rib itself ("Rib 2x2
    8.5 cm"), which is a yes; lengths typed in the wrong box ("T: 59 cm")
    say nothing about the rib and count as not known.
    """
    text = str(value or "").strip().upper()
    if text in ("Y", "YES") or "RIB" in text:
        return "Y"
    if text in ("N", "NO"):
        return "N"
    return ""


_PACK_SQL = """
    SELECT ss.style_id, z.code AS size, z.sort_order, ss.pcs_per_box
      FROM style_sizes ss JOIN sizes z ON z.id = ss.size_id
     ORDER BY ss.style_id, z.sort_order
"""


def compare_packing(me: dict, other: dict) -> dict:
    """What one style shares with another, for the box.

    Ribbing counts only when both say: a rib nobody wrote down is not a
    match, and a rib on one and not the other is named in `differs`.
    """
    on, differs = [], []
    if me["_body"] and me["_body"] == other["_body"]:
        on.append("base_body")
    if me["_con"] and me["_con"] == other["_con"]:
        on.append("construction")
    if me["_rib"] and other["_rib"]:
        if me["_rib"] == other["_rib"]:
            on.append("ribbing")
        else:
            differs.append("ribbing")
    return {"on": on, "differs": differs,
            "score": sum(PACK_WEIGHT[k] for k in on)}


def packing_matches(style_id: int) -> dict | None:
    """Every other style built like this one that has pieces per box.

    A match shares the base body or the construction; the rib alone says
    nothing about the garment. Each carries its pieces per box by size, in
    the sizes table's order. Returns None when there is no such style.
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            styles = _load(cur)
            cur.execute(_PACK_SQL)
            sizes: dict[int, list[dict]] = {}
            for r in cur.fetchall():
                sizes.setdefault(r["style_id"], []).append(
                    {"size": r["size"], "pcs_per_box": r["pcs_per_box"]})
    me = next((s for s in styles if s["id"] == style_id), None)
    if me is None:
        return None
    me["_rib"] = rib_key(me["bottom_rib"])
    matches = []
    for other in styles:
        if other["id"] == style_id:
            continue
        boxes = [x for x in sizes.get(other["id"], []) if x["pcs_per_box"] is not None]
        if not boxes:
            continue
        other["_rib"] = rib_key(other["bottom_rib"])
        got = compare_packing(me, other)
        if not set(got["on"]) & {"base_body", "construction"}:
            continue
        matches.append({
            **_public(other), **got,
            "ribbing": other["_rib"],
            "pcs": boxes,
            "same_style": bool(me["product_id"])
                          and other["product_id"] == me["product_id"],
        })
    matches.sort(key=lambda m: (-int(m["same_style"]), -m["score"],
                                -(m["season_number"] or 0), m["name"] or ""))
    return {
        "style": {**_public(me), "ribbing": me["_rib"]},
        "total": len(matches),
        "matches": matches[:MAX_MATCHES],
        "weights": PACK_WEIGHT,
    }
