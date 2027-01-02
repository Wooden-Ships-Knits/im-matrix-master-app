"""Reading and writing a style, whole.

One GET returns the style with its sizes, colourways, yarn lines and
measurements nested; one PUT takes the same shape back (backend.md §5). The
children are replaced rather than diffed, inside one transaction, so "the API
state equals the payload" is true by construction (flow.md §3).

Field names here match what the React client already sends. The mapping to the
v2 tables lives in this one module so the rest of the code speaks v2.
"""
import re
from decimal import Decimal, InvalidOperation

from psycopg import sql
from psycopg.rows import dict_row

import json

from psycopg.types.json import Jsonb

from .db import pool, transaction

# Columns on `styles` that the client sends and reads back unchanged.
FLAT = [
    "style_name", "status", "style_number", "sku_code", "sub_group", "sell_sy", "sell_000",
    # Where the garment sits on the web store, when that is not where it
    # sits in the season (migration 0034). The season collection is
    # collection_id and is handled apart from these, being a link.
    "collection_sy",
    # The collection inside the season's: HALLOWEEN in FALL (migration 0071).
    "collection_part",
    # The name it is sold under on the web store, when that is not the
    # one everything else matches on (migration 0035).
    "style_name_sy",
    # construction, tension and how it is bagged and packed are NOT here
    # since 14 Dec 2026: they are the same on every style (FIXED, below), so
    # a save does not write them.
    "composition_care", "color_sequence", "gauge_detail", "gauge",
    "total_ends", "logo_label", "details",
    # The box is read here and not written: a new style is given the
    # standard one and nothing changes it after (BOX, below).
    "box_length_cm", "box_depth_cm", "box_height_cm",
    "pcs_per_box",
    # hang_tag is NOT here since 14 Dec 2026: it is worked out from the
    # season (hang_tag_for, below), so a save does not write it and a load
    # does not read the column. Nor, since 25 Dec 2026, how it ships and
    # the special instructions (FIXED), nor the duty category and the HS
    # code, which follow the content code (duty_for, below).
    "notes", "photo_url",
    # what the garment is, collected on the Matrix screen (migration 0008)
    "matrix_construction",
    "based_body", "print_placement", "bottom_type", "bottom_rib",
    "similar_style_past", "distressed", "sleeve_category", "sleeve_length",
    "length_category", "yarn_type", "ply", "other_tags",
    # cost inputs: admin % and the knit minutes the labour cost is built from
    "admin_pct", "knit_minutes_dev", "knit_minutes_prod",
    # The panels knit_minutes_dev is the sum of, once one of them is entered.
    # The database adds them up (migration 0058); nothing here has to.
    "knit_left_sleeve_min", "knit_right_sleeve_min",
    "knit_front_min", "knit_back_min", "knit_collar_min",
    # What a home finisher is paid per piece, on a style finished at home
    # (FAH). The costing's FAH line uses it in place of the FINISHING minutes.
    "finishing_home_price_idr",
    # Which X/S grading factor this style uses, 0.9 or 0.92 (migration 0005).
    "xs_weight_factor",
    # Channel and finishing, read from the DESCRIPTION suffix (migration 0006).
    "whs_channel", "finishing_location",
    "whls_line_price_usd", "whls_retail_price_usd", "sy_retail_price_usd",
    "final_sale_price_usd", "price_000", "final_sample_price_usd",
    # The Pricing Matrix's own rows (migration 0034): the side PB marked on
    # each FAF / FAH row, and the NO X/L note.
    "finishing_000", "finishing_sy", "no_xl",
]

# client name -> column name, where they differ
ALIAS = {
    "name": "style_name",
    # The sheet keeps two: GAUCE (col D, "1") is part of the style code, GAUGE
    # (col V, "1.5GG & 3GG") is the knit detail. The UI collects both.
    "gauge": "gauge_detail",
    "gauge_code": "gauge",
    "wholesale_price": "whls_line_price_usd",
    "retail_price": "whls_retail_price_usd",
    "sy_price": "sy_retail_price_usd",
    "sy_sale_price": "final_sale_price_usd",
    "sample_price": "final_sample_price_usd",
    "image_path": "photo_url",
}
UNALIAS = {v: k for k, v in ALIAS.items()}

# Is a style still called by the temporary name ProtoTap gave it (migration
# 0056)? One rule for every screen that draws such a name yellow. A style
# renamed anywhere, on the Matrix or in the style editor, has been given
# another name and is not temporary any more. Reads `s`, the styles row.
NAME_TEMPORARY = """EXISTS (
    SELECT 1 FROM style_prototypes sp
     WHERE sp.style_id = s.id AND NOT sp.name_final
       AND upper(btrim(sp.temporary_name)) = upper(btrim(s.style_name)))"""

# The rest of what ProtoTap brings in as temporary (20 Dec 2026: "names,
# base body, Lebar, Tinggi, similar style … they're in temporary status").
# style_prototypes.detail keeps what the prototype said. A value on the
# style that still says the same is temporary; one that was changed, or any
# of them once the prototype is Final, is not.
PROTO_TEMPORARY = ("based_body", "lebar_cm", "tinggi_cm")
_PROTO_POMS = {"lebar_cm": "Lebar / Width", "tinggi_cm": "Tinggi / Length"}
BODY_TEMPORARY = """EXISTS (
    SELECT 1 FROM style_prototypes sp
     WHERE sp.style_id = s.id AND sp.final_at IS NULL
       AND sp.detail->'temporary'->>'based_body' = s.based_body)"""

# The similar styles, one to a line of styles.similar_style_past. Several
# since 29 Dec 2026, a list that grows since the 30th (the limit only stops a
# runaway paste): a repeat, a neckline variant, a swapped base body. They
# are yellow on every screen until a checking account approves them, and
# again when they are changed: the approval is a field_mark, which is taken
# at a value. A box somebody filled with a dash has nothing to approve.
SIMILAR_MAX = 20
SIMILAR_PENDING = """(btrim(coalesce(s.similar_style_past, '')) NOT IN ('', '-', 'N', '?')
    AND NOT EXISTS (
        SELECT 1 FROM field_marks fm
         WHERE fm.style_id = s.id AND fm.section = 'measurements'
           AND fm.field = 'similar_style_past'
           AND fm.value = s.similar_style_past))"""


def similar_said(name: str) -> str:
    """A similar style as it is written out: "F26 CHUNKY CREW COTTON". The
    ones stored before 30 Dec 2026 have a dash after the season."""
    return re.sub(r"^([SF]\d\d)\s*-\s*(?=\S)", lambda m: f"{m[1].upper()} ", name, flags=re.I)


def similar_list(value) -> str | None:
    """The similar styles as they are stored: one to a line, in capitals,
    none twice."""
    lines = value if isinstance(value, (list, tuple)) else str(value or "").split("\n")
    out, seen = [], set()
    for line in lines:
        name = " ".join(str(line or "").split()).upper()
        key = similar_said(name)
        if name and key not in seen:
            seen.add(key)
            out.append(name)
    if len(out) > SIMILAR_MAX:
        raise ValueError(f"A style takes up to {SIMILAR_MAX} similar styles")
    if any(len(name) > 200 for name in out):
        raise ValueError("The similar style is too long")
    return "\n".join(out) or None


# Other (31 Dec 2026): what a style is looked up by that its name does not
# say. Mirrored in frontend/src/othertags.js.
TAGS_MAX, TAG_LONGEST = 20, 40


def tag_list(value) -> str | None:
    """The tags as they are stored: one to a line, in capitals, none twice.
    A comma between two of them is a new line."""
    lines = value if isinstance(value, (list, tuple)) else re.split(r"[\n,]", str(value or ""))
    tags = list(dict.fromkeys(filter(None, (" ".join(str(t or "").split()).upper() for t in lines))))
    if len(tags) > TAGS_MAX:
        raise ValueError(f"A style takes up to {TAGS_MAX} tags under Other")
    if any(len(t) > TAG_LONGEST for t in tags):
        raise ValueError(f"A tag under Other has up to {TAG_LONGEST} letters")
    return "\n".join(tags) or None


# Did the style begin in ProtoTap? On a loaded style, {"final": bool} or
# NULL; on a Matrix card, true while it is a ProtoTap not yet Final. Both
# read `s`, the styles row.
PROTOTAP_OF = """(SELECT jsonb_build_object('final', sp.final_at IS NOT NULL)
    FROM style_prototypes sp WHERE sp.style_id = s.id)"""
PROTOTAP_OPEN = """EXISTS (
    SELECT 1 FROM style_prototypes sp
     WHERE sp.style_id = s.id AND sp.final_at IS NULL)"""


def temporary_values(cur, style: dict) -> dict:
    """{field: value} of a loaded style that is still the prototype's own.

    Lebar and Tinggi are named by their point of measure, at S/M, which is
    how the Index Matrix knows its boxes.
    """
    cur.execute("SELECT detail->'temporary' AS said FROM style_prototypes"
                " WHERE style_id = %s AND final_at IS NULL", (style["id"],))
    row = cur.fetchone()
    said, out = (row and row["said"]) or {}, {}
    for key in PROTO_TEMPORARY:
        if key not in said:
            continue
        pom = _PROTO_POMS.get(key)
        if pom is None:
            if style.get(key) == said[key]:
                out[key] = said[key]
            continue
        cm = next((m["value_cm"] for m in style["measurements"]
                   if m["pom"] == pom and m["size"] == "S/M"), None)
        if cm is not None and float(cm) == float(said[key]):
            out[pom] = said[key]
    return out

# Which hang tag goes on the garment. Asked for on 14 Dec 2026:
#
#   "Hang tag For SPRING: #1 PALM OR #2 BEACH + XSMALL WHITE TAG
#    Hang tag for FALL: #3 HORSE OR #4 DESERT + XSMALL WHITE TAG
#    make this automatic and uneditable"
#
# So it is not a thing anybody enters: it follows the season the style is
# in, and moves with the style if the style moves season. Keyed by the first
# letter of the season's code, which the database itself makes from the
# season's type (seasons.code is generated: 'S' for SPRING, 'F' otherwise) —
# so a season added next year has its tag without anything being filled in.
#
# styles.hang_tag is still a column and nothing reads or writes it. It was
# empty on every style in the book when this rule arrived, so there was
# nothing typed to keep.
#
# Mirrored in frontend/src/hangtag.js, for the style page, which shows the
# tag for the season picked before the style has been saved; the test suite
# fails if the two drift.
HANG_TAGS = {
    "S": "#1 PALM OR #2 BEACH + XSMALL WHITE TAG",
    "F": "#3 HORSE OR #4 DESERT + XSMALL WHITE TAG",
}


def hang_tag_for(season: str | None) -> str | None:
    """The hang tag a style in this season carries — S27, F26 — or None
    for a style that is in no season yet."""
    return HANG_TAGS.get((season or "").strip().upper()[:1])


# Answers that are the same on every style. Asked for on 14 Dec 2026:
#
#   "make the Value for Construction MACHINE KNIT is automatic and
#    uneditable. Also with Tension make it Always LIHAT POLA for now"
#
# — and, of Tension, "also uneditable". Handled as the hang tag is: every
# reader is given these, and nothing writes the columns. When the rule
# arrived 15 styles had them filled in, all with exactly these two values,
# and the rest were empty, so it hides nothing anybody typed.
#
# To let one be typed again ("for now"): take it out of here and out of
# frontend/src/fixed.js, and put it back in FLAT, _OPTION_COLS,
# auth.SECTION_FIELDS, the IM Sheet (im_sheet.STYLES, STYLE_CELLS and its
# `edit` in imsheet.js), the Yarn section and wants.js. Styles saved in the
# meantime have the column empty, so fill those first.
#
# styles.construction is the knit method. matrix_construction, the stitch
# pattern the Matrix prints, is a different column and is still typed.
#
# The five packing answers joined them the same day: "for packaging, Make
# the value for all of the attributes as in the screenshot by default and
# uneditable ... the only is editable for Pacakgin is the PIECES PER BOX
# section". The same 15 styles had those filled in, with these values.
#
# Ship via and the special customer order instructions joined on 25 Dec
# 2026: "if the value is always the same then it is not needed to be the
# field for data entry". Both are the same on all 27,045 filled rows of the
# six IM workbooks, S25 to F27.
FIXED = {
    "construction": "MACHINE KNIT",
    "tension": "LIHAT POLA",
    "bagging_method": "MIX BULK PACKING",
    "polybag_sticker": "PCS PER BAG STICKER ONLY",
    "packing_method": "LGHT VAC PACK",
    "packing_in_box": "FLAT",
    "box_labeling": "BARCODED SHIPPING LABEL",
    "ship_via": "SEA OR AIR OK",
    "special_instructions": "AS USUAL. NOTHING SPECIAL",
}

# What customs charges the garment as. Asked for on 25 Dec 2026, with the
# Shipping section on screen: "all of these field ... can be automated".
#
# The duty category follows the content code, by its first letter: cotton
# and acrylic (C, CP, CE, CPE, CC, A) are 345, grassy and poodle (Y, YE, YP,
# YPE, P, PB, PC) are 446. Of the 27,000 rows of the six IM workbooks, three
# say otherwise, all in F25. A style with no content code yet is read off
# its yarn, which gives the stored answer on 1,472 of the 1,474 styles that
# have one. A yarn that is in neither list has no answer, and gets none: a
# guess here would be a wrong duty in every landed cost.
#
# duty_category is STORED, because the costing views read the column, and
# is written by follow_duty() alone (and the IM loader). A style whose
# content and yarn have not changed keeps the one it has, so the rule
# arriving re-costed nothing. The HS code is not stored: it is read off the
# duty category, one for one, on every row of every workbook.
#
# Mirrored in frontend/src/customs.js, for the style page, which shows the
# answer before the style is saved; the test suite fails if the two drift.
DUTY_BY_CONTENT = {"C": "345", "A": "345", "Y": "446", "P": "446"}
DUTY_BY_YARN = {
    "COTTON ACRYLIC": "345",
    "SMALL COTTON": "345",
    "NEW GRASSY (95A 5W)": "446",
    "YP ( POODLE)": "446",
}
HS_CODES = {"345": "6110.20.2020", "446": "6110.30.1520"}


def duty_for(content: str | None, yarn: str | None) -> str | None:
    """The duty category of a content code, or of a yarn when there is no
    code the rule knows. None when neither says."""
    return (DUTY_BY_CONTENT.get((content or "").strip().upper()[:1])
            or DUTY_BY_YARN.get((yarn or "").strip().upper()))


def hs_code_for(duty: str | None) -> str | None:
    """The tariff code that goes with a duty category."""
    return HS_CODES.get((duty or "").strip())


def duty_basis(cur, style_id: int) -> tuple:
    """What a style's duty category is read off, as it is stored now."""
    cur.execute("""
        SELECT upper(btrim(cc.code)) AS content, upper(btrim(m.name)) AS yarn
          FROM styles s
          LEFT JOIN content_codes cc ON cc.id = s.content_code_id
          LEFT JOIN materials m      ON m.id = s.material_id
         WHERE s.id = %s
    """, (style_id,))
    row = cur.fetchone()
    return (row["content"], row["yarn"]) if row else (None, None)


def follow_duty(cur, style_id: int, was: tuple | None = None) -> None:
    """Write the duty category the content code and the yarn give.

    `was` is duty_basis() from before the change. Unchanged, a category
    that is already there stays: see the note above the tables. Changed,
    the new answer is written even when it is "nobody knows", because the
    old one belonged to another yarn. With no `was` the style is new, and
    one that came with a category keeps it if the rule has no answer.
    """
    now = duty_basis(cur, style_id)
    duty = duty_for(*now)
    if was is not None and now != was:
        cur.execute("UPDATE styles SET duty_category = %s WHERE id = %s"
                    " AND duty_category IS DISTINCT FROM %s",
                    (duty, style_id, duty))
    elif duty:
        cur.execute("UPDATE styles SET duty_category = %s WHERE id = %s"
                    " AND (%s OR COALESCE(duty_category, '') = '')",
                    (duty, style_id, was is None))

# The box, in cm, that every NEW style is given — part of the same request:
# "so whenever a style is added this value is added". Nobody types it.
#
# Not in FIXED, because it is not the same on every style. The seasons were
# packed in different cartons (58x34x47 in S25, 41.7x35.9x36.9 in S26) and
# the freight of each is worked out from its own (v_style_costing). So this
# is written once, when a style is made, and a style that was there before
# keeps the box it has — or none, where the costing goes on using its
# estimate. Mirrored in frontend/src/fixed.js.
BOX = {"box_length_cm": 48, "box_depth_cm": 41, "box_height_cm": 39}


NUMERIC = {
    "admin_pct", "knit_minutes_dev", "finishing_home_price_idr",
    "knit_left_sleeve_min", "knit_right_sleeve_min",
    "knit_front_min", "knit_back_min", "knit_collar_min",
    "whls_line_price_usd",
    "whls_retail_price_usd", "sy_retail_price_usd", "final_sale_price_usd",
    "price_000", "final_sample_price_usd",
}
INTEGER = {"pcs_per_box", "style_number"}


def _num(v):
    """'' and None both mean 'not entered'. A blank is never stored as 0."""
    if v is None or v == "":
        return None
    try:
        return Decimal(str(v))
    except (InvalidOperation, ValueError):
        return None


def _int(v):
    n = _num(v)
    return int(n) if n is not None else None


def _clean(v):
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def _flag(v) -> bool:
    """A yes/no that may arrive as JSON true or as the text "false".

    bool("false") is True, so text is read as words rather than truthiness.
    """
    if isinstance(v, str):
        return v.strip().lower() in ("1", "true", "yes", "on", "y")
    return bool(v)


# What a FAF / FAH row on the Pricing Matrix may hold (migration 0034).
FINISHING_SIDES = ("FAF", "FAH", "BOTH")

# How many lines a colourway's BOM holds (migration 0046): Salesforce's
# BOM1..BOM40. The IM has 21 colour slots; the rest come from Salesforce.
BOM_SLOTS = 40


def get_or_create(cur, table, column, value, extra=None, scope=None):
    """Self-teaching reference lists (backend.md §4).

    Matched case- and whitespace-insensitively so `Merino`, `merino ` and
    `MERINO` are one row, not three.

    `scope` narrows that match. Most lists are global — a yarn colour is the
    same yarn in any season — but collections are not: S27's BEACH is a
    different run from S25's BEACH, and without the scope the first season to
    use a name would own it for every season after.
    """
    value = _clean(value)
    if not value:
        return None
    where = f"lower(btrim({column})) = lower(btrim(%s))"
    args = [value]
    for k, v in (scope or {}).items():
        if v is None:
            where += f" AND {k} IS NULL"
        else:
            where += f" AND {k} = %s"
            args.append(v)
    cur.execute(f"SELECT id FROM {table} WHERE {where} LIMIT 1", args)
    row = cur.fetchone()
    if row:
        return row["id"]
    cols, vals = [column], [value]
    for k, v in {**(scope or {}), **(extra or {})}.items():
        cols.append(k)
        vals.append(v)
    ph = ", ".join(["%s"] * len(vals))
    cur.execute(
        f"INSERT INTO {table} ({', '.join(cols)}) VALUES ({ph}) RETURNING id", vals
    )
    return cur.fetchone()["id"]


# Every season_rates column except its own id and the season it belongs to.
_RATE_COLS = (
    "exchange_rate_idr_usd, labour_rate_idr_per_hour, labour_multiplier,"
    " special_op_rate_idr_per_hour, admin_base_idr, additional_admin_idr,"
    " labels_tag_cost_idr, packaging_fee_idr, box_charge_idr, plastic_charge_idr,"
    " plastic_wt_kg, wt_tolerance_low, wt_tolerance_high, pricing_wt_factor,"
    " distribution_wt_add_kg, volumetric_divisor, kg_to_lb, container_20ft_cm3,"
    " sea_c_rate_usd, sea_p_rate_usd, dhl_usd_per_kg, dhl_grassy_usd_per_kg,"
    " fedex_canada_usd_per_kg, disbursement_pct, mpf_pct, canada_duty_pct,"
    " customs_usd, outgoing_freight_usd, sy_only_dhl_1pc_usd, sy_only_dhl_2pc_usd,"
    " reps_commission_factor, retail_markups, target_retail_margin,"
    " min_retail_margin, target_sea_margin, min_order_pcs,"
    " packing_volume_divisor_cm3"
)


def _season_id(cur, code):
    """Seasons are created from their code: S27 -> SPRING/27 (schema.md §4.1.1)."""
    code = _clean(code)
    if not code:
        return None
    cur.execute("SELECT id FROM seasons WHERE code = %s", (code.upper(),))
    row = cur.fetchone()
    if row:
        return row["id"]
    letter, digits = code[0].upper(), "".join(ch for ch in code if ch.isdigit())
    if letter not in ("S", "F") or not digits:
        return None
    cur.execute(
        "INSERT INTO seasons (season_type, year_yy) VALUES (%s, %s) RETURNING id",
        ("SPRING" if letter == "S" else "FALL", int(digits)),
    )
    new_id = cur.fetchone()["id"]

    # A new season starts on the last season's rates. They carry over in
    # practice and are revised, not invented from nothing — and without a row
    # here every calculated figure on the style screens is blank, which reads
    # as broken rather than as "not set yet". Copy everything but the keys.
    cur.execute("""
        INSERT INTO season_rates (season_id, %s)
        SELECT %%s, %s FROM season_rates r
        JOIN seasons se ON se.id = r.season_id
        ORDER BY se.season_number DESC
        LIMIT 1
    """ % (_RATE_COLS, _RATE_COLS), (new_id,))
    return new_id


# --------------------------------------------------------------------- lock
class StyleLocked(Exception):
    """A change asked of a locked style. main.py answers it with a 423."""


def refuse_if_locked(*style_ids) -> None:
    """Raise StyleLocked if any of these styles is locked.

    For the few writes the database's own lock lets through on purpose
    (migration 0055): which seasons a garment is linked to moves product_id,
    which is free so that merging garments elsewhere is never blocked; and
    a photo is stored before its path is written, so without asking first a
    locked style would leave an orphan file behind its refusal.
    """
    ids = [int(i) for i in style_ids if i is not None]
    if not ids:
        return
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT style_name FROM styles"
                        " WHERE id = ANY(%s) AND locked_at IS NOT NULL LIMIT 1",
                        (ids,))
            row = cur.fetchone()
    if row:
        raise StyleLocked(
            f"{row[0]} is locked. Unlock it in the style editor to change it.")


def set_season_lock(season: str, locked: bool, who: str | None) -> dict:
    """Lock every style of a season, or open them all.

    From the 29 Dec 2026 checklist: a season that is final is locked, and a
    change in the middle of it unlocks the one style it is about. The same
    lock as a style's own switch, so one opened on its own stays open until
    it, or the season, is locked again. Drafts are left alone: they are not
    on the sheet the season was finalised from.
    """
    code = (_clean(season) or "").upper()
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT id FROM seasons WHERE code = %s", (code,))
            row = cur.fetchone()
            if not row:
                raise LookupError(f"There is no season {code}")
            cur.execute("""
                UPDATE styles
                   SET locked_at = CASE WHEN %(on)s THEN now() END,
                       locked_by = CASE WHEN %(on)s THEN %(who)s END
                 WHERE season_id = %(season)s AND status <> 'draft'
                   AND (locked_at IS NULL) = %(on)s
             RETURNING id, style_name""",
                        {"on": locked, "who": who, "season": row["id"]})
            changed = cur.fetchall()
            # In the history like a style's own switch, in one statement.
            if changed:
                cur.execute("""
                    INSERT INTO style_changes (style_id, style_name, season, by, place, changes)
                    SELECT id, style_name, %s, %s, 'Season lock', %s
                      FROM styles WHERE id = ANY(%s)""",
                            (code, who, Jsonb([{
                                "field": "Locked", "was": "" if locked else "Yes",
                                "now": "Yes" if locked else ""}]),
                             [r["id"] for r in changed]))
    return {"season": code, "locked": locked, "changed": len(changed)}


def approve_repeats(style_ids, who: str) -> list[int]:
    """Approve repeats, so they stop being yellow. The ids that were waiting."""
    if not isinstance(style_ids, list) or not style_ids:
        raise ValueError("Pick at least one style to approve")
    ids = [int(i) for i in style_ids]
    refuse_if_locked(*ids)
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE styles SET repeat_pending = false, repeat_approved_by = %s,
                                  repeat_approved_at = now()
                 WHERE id = ANY(%s) AND repeat_pending RETURNING id""", (who, ids))
            return [r[0] for r in cur.fetchall()]


def set_style_lock(style_id: int, locked: bool, who: str | None) -> dict:
    """Lock a style, or open it again. Answers with the lock as it now is.

    Asked for on 22 Dec 2026: a switch in the style editor that stops the
    style's information being edited or deleted. The stopping is done by the
    database (migration 0055), so every screen and script is held by it;
    this only sets and clears the mark. Taking the lock off is allowed by the
    trigger because nothing but the lock changes in the same statement.

    Locking a locked style keeps who locked it first and when.
    """
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            if locked:
                cur.execute("""
                    UPDATE styles
                       SET locked_at = coalesce(locked_at, now()),
                           locked_by = CASE WHEN locked_at IS NULL
                                            THEN %s ELSE locked_by END
                     WHERE id = %s
                 RETURNING locked_at, locked_by""", (who, style_id))
            else:
                cur.execute("""
                    UPDATE styles SET locked_at = NULL, locked_by = NULL
                     WHERE id = %s
                 RETURNING locked_at, locked_by""", (style_id,))
            row = cur.fetchone()
            if not row:
                raise LookupError(f"no style {style_id}")
            return dict(row)


# --------------------------------------------------------------------- read
def style_exists(style_id: int) -> bool:
    """One indexed probe, for routes that only need to 404 cleanly."""
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM styles WHERE id = %s", (style_id,))
            return cur.fetchone() is not None


def load_style(style_id: int) -> dict | None:
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                f"""
                SELECT s.*, se.code AS season, c.name AS collection,
                       cc.code AS content_code, mt.name AS material,
                       {NAME_TEMPORARY} AS name_temporary,
                       {PROTOTAP_OF} AS prototap
                FROM styles s
                LEFT JOIN seasons se ON se.id = s.season_id
                LEFT JOIN collections c ON c.id = s.collection_id
                LEFT JOIN content_codes cc ON cc.id = s.content_code_id
                LEFT JOIN materials mt ON mt.id = s.material_id
                WHERE s.id = %s
                """,
                (style_id,),
            )
            s = cur.fetchone()
            if not s:
                return None

            out = {"id": s["id"], "season": s["season"], "collection": s["collection"],
                   "content_code": s["content_code"], "material": s["material"],
                   "version": s["version"],
                   # Read-only here on purpose. The flag is raised and cleared
                   # on the Matrix layout, which is where the sheet being
                   # handed to the photographer is read; the editor shows it
                   # so somebody opening a style knows it is wanted.
                   #
                   # Deliberately NOT in FLAT: save_style writes every FLAT
                   # column the payload carries, and the editor's form would
                   # send an empty string for it on every save, which would
                   # clear the flag each time a style was edited for any
                   # other reason.
                   "needs_photo": bool(s["needs_photo"]),
                   # The lock (migration 0055). Read-only here for the same
                   # reason as needs_photo: it is set by its own route
                   # (POST /lock), never by a save.
                   "locked_at": s["locked_at"], "locked_by": s["locked_by"],
                   # Still under its ProtoTap name (NAME_TEMPORARY).
                   "name_temporary": s["name_temporary"],
                   # A repeat nobody has approved yet (approve_repeats).
                   "repeat_pending": s["repeat_pending"],
                   # Began in ProtoTap: {"final": bool}, or None. The style
                   # editor offers a way back to its form from this.
                   "prototap": s["prototap"]}
            for col in FLAT:
                out[UNALIAS.get(col, col)] = s.get(col)
            # Worked out, not stored (HANG_TAGS).
            out["hang_tag"] = hang_tag_for(s["season"])
            out.update(FIXED)
            # Kept by follow_duty; the HS code is read off it.
            out["duty_category"] = s["duty_category"]
            out["hs_code"] = hs_code_for(s["duty_category"])

            cur.execute(
                """
                SELECT z.code AS size, ss.finished_wt_kg AS weight_kg,
                       ss.pcs_per_box, ss.pre_component_wt_kg AS pre_wt_kg
                FROM style_sizes ss JOIN sizes z ON z.id = ss.size_id
                WHERE ss.style_id = %s ORDER BY z.sort_order
                """, (style_id,))
            out["sizes"] = [dict(r) for r in cur.fetchall()]

            # `sub_to` is the *name* of the colourway this one was replaced by
            # (identity.md §6). Names rather than ids, because the client sends
            # colourways as a list with no ids of its own.
            cur.execute(
                """
                SELECT cw.id, cw.ws_tag_color AS name, cw.subbed_on, cw.sub_reason,
                       -- This colour's own channel, which need not be the
                       -- style's: a garment sold on both can still have one
                       -- colour that only goes to wholesale.
                       cw.whs_channel,
                       cw.photo_url,
                       -- This colour has to be shot. The first colourway's
                       -- picture is the garment's, so ITS flag is
                       -- styles.needs_photo and this one is false on it.
                       cw.needs_photo,
                       -- Which band of the Matrix card it sits in. Read
                       -- only — the band is set by dragging the row on the
                       -- card, and the editor shows it rather than offering
                       -- it. The BOM section marks the sample colour with
                       -- it; save_style carries it over untouched.
                       cw.zone,
                       -- The pen the colour's name is written in on the
                       -- Matrix card. Read only here, like the band: it
                       -- is set on that screen and save_style carries it
                       -- over untouched. The editor needs it because
                       -- blue and red say THIS COLOUR IS NOT TO BE SOLD
                       -- ON SY (systop.js), and the colour's own SY box
                       -- cannot be offered while one of them is on it.
                       cw.mark,
                       t.ws_tag_color AS sub_to
                FROM style_colorways cw
                LEFT JOIN style_colorways t ON t.id = cw.subbed_to_colorway_id
                WHERE cw.style_id = %s ORDER BY cw.sort_order, cw.id
                """, (style_id,))
            colorways = [dict(r) for r in cur.fetchall()]
            # One query for every colourway's lines, not one per colourway:
            # the editor opens with 5+N round trips otherwise, and PrintSheet
            # pays it again per style. Grouped in Python on colorway_id,
            # which preserves the old per-colourway ORDER BY cy.slot because
            # the single query orders by (colorway_id, slot).
            by_cw: dict = {}
            if colorways:
                cur.execute(
                    """
                    SELECT cy.colorway_id,
                           -- The label IS the name. `yarn_colors.name` holds the
                           -- whole written text ("YST RED PAPRIKA - 893"), and
                           -- prefix/color_code are parts cut OUT of it by
                           -- yarn_names.parse_yarn_name, not parts to build it
                           -- back from: concatenating them printed the prefix and
                           -- the code twice ("YST YST RED PAPRIKA - 893 - 893").
                           -- Measured on the live data — all 394 rows with a
                           -- prefix begin with it, all 386 with a code end with
                           -- it, and the 264 trims have neither and are already
                           -- whole.
                           btrim(y.name) AS yarn,
                           cy.percent, cy.ends, cy.component
                    FROM colorway_yarns cy
                    LEFT JOIN yarn_colors y ON y.id = cy.yarn_color_id
                    WHERE cy.colorway_id = ANY(%s)
                    ORDER BY cy.colorway_id, cy.slot
                    """, ([cw["id"] for cw in colorways],))
                for r in cur.fetchall():
                    line = dict(r)
                    by_cw.setdefault(line.pop("colorway_id"), []).append(line)
            for cw in colorways:
                cw["bom"] = by_cw.get(cw.pop("id"), [])
            out["colorways"] = colorways

            # Every operation, with the minutes this style is costed on.
            # `minutes` is what the editor shows as the Target;
            # `default_minutes` is the season standard it can be compared
            # against. `actual_minutes` is what the operation took when it
            # was timed (11 Dec 2026, migration 0051): its own table, NULL
            # until somebody has, and read by nothing that costs.
            cur.execute(
                """
                SELECT o.code, o.name, o.default_minutes, o.applies_by_default,
                       so.minutes AS override,
                       COALESCE(so.minutes,
                                CASE WHEN o.applies_by_default
                                     THEN o.default_minutes END) AS minutes,
                       sa.minutes AS actual_minutes
                FROM operations o
                LEFT JOIN style_operations so
                       ON so.style_id = %s AND so.operation_id = o.id
                LEFT JOIN style_operation_actuals sa
                       ON sa.style_id = %s AND sa.operation_id = o.id
                ORDER BY o.sort_order, o.code
                """, (style_id, style_id))
            out["operations"] = [dict(r) for r in cur.fetchall()]
            # What the time test timed of the knitting, and weighed. Shown,
            # never typed: `sizes` has the weight that costs.
            from . import time_test  # prototap reads this module
            out["knit_actuals"] = time_test.panels_of(cur, style_id)
            out["weight_actuals"] = time_test.weights_of(cur, style_id)

            cur.execute(
                """
                SELECT m.point AS pom, z.code AS size, m.value_cm
                FROM style_measurements m JOIN sizes z ON z.id = m.size_id
                WHERE m.style_id = %s ORDER BY m.point, z.sort_order
                """, (style_id,))
            out["measurements"] = [dict(r) for r in cur.fetchall()]
            out["temporary"] = temporary_values(cur, out)
            return out


def list_styles(season=None, q=None, color=None, size=None, collection=None,
                limit=None) -> list[dict]:
    """The browse list: one row per style, newest season first.

    The colour and size filters are EXISTS rather than joins. Joining them
    multiplies a style by its colourways times its sizes — 1,462 styles became
    14,479 rows — and every one of those rows then ran the colourway count
    before DISTINCT threw the duplicates away. EXISTS filters without
    multiplying, so the count runs once per style and DISTINCT is not needed.

    `limit` is for the typeahead in the editor header, which shows eight
    hits. Without it a two-letter query matched 803 styles and sent all 803
    — 109kB per pause in typing, to draw eight lines.
    """
    sql = """
        SELECT s.id, s.style_name AS name, s.status, s.photo_url AS image_path,
               se.code AS season, se.season_number,
               (SELECT count(*) FROM style_colorways c2 WHERE c2.style_id = s.id)
                   AS colorway_count,
               -- The code on the row, by the rule sheet_rows and the editor
               -- keep: all six parts or none.
               COALESCE(NULLIF(s.sku_code, ''),
                   CASE WHEN se.cat_code IS NOT NULL
                         AND se.season_number IS NOT NULL
                         AND cc.code IS NOT NULL
                         AND s.gauge IS NOT NULL
                         AND se.style_letter IS NOT NULL
                         AND s.style_number IS NOT NULL
                        THEN concat(se.cat_code, se.season_number, cc.code,
                                    s.gauge, se.style_letter, s.style_number)
                   END) AS sku
        FROM styles s
        LEFT JOIN seasons se ON se.id = s.season_id
        LEFT JOIN content_codes cc ON cc.id = s.content_code_id
        LEFT JOIN collections col ON col.id = s.collection_id
        WHERE 1 = 1
    """
    args: list = []
    if season:
        sql += " AND se.code = %s"; args.append(season)
    # The line sheet's own collection, not the store's. col.name is unique
    # within a season, and a filter without a season matches that name in
    # every season it is used in — which is what "all seasons, BEACH" means.
    if collection:
        sql += " AND col.name = %s"; args.append(collection)
    if q:
        sql += " AND s.style_name ILIKE %s"; args.append(f"%{q}%")
    if color:
        sql += (" AND EXISTS (SELECT 1 FROM style_colorways cw"
                "              WHERE cw.style_id = s.id AND cw.ws_tag_color ILIKE %s)")
        args.append(f"%{color}%")
    if size:
        sql += (" AND EXISTS (SELECT 1 FROM style_sizes ss"
                "              JOIN sizes z ON z.id = ss.size_id"
                "              WHERE ss.style_id = s.id AND z.code = %s)")
        args.append(size)
    # Newest season first, so a repeated style's latest run leads.
    sql += " ORDER BY se.season_number DESC NULLS LAST, s.style_name"
    if limit:
        sql += " LIMIT %s"; args.append(int(limit))
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, args)
            return [dict(r) for r in cur.fetchall()]


def _settled(row: dict) -> dict:
    """A Database row with the answers nobody types put in: how it is packed
    and shipped (FIXED), and the HS code its duty category gives."""
    return {**row, "packing_method": FIXED["packing_method"],
            "ship_via": FIXED["ship_via"],
            "hs_code": hs_code_for(row["duty_category"])}


def export_rows(season=None, q=None, color=None, size=None,
                collection=None) -> list[dict]:
    """One row per style x size x colourway, the way the IM itself reads.

    Same filters as the browse list, so what downloads is what is on screen.
    Calculated figures come from v_sku_costing rather than being recomputed
    here — there is one costing chain and this is not a second one.
    """
    sql = """
        SELECT se.code AS season, s.style_name AS style, v.style_code AS sku,
               z.code AS size, cw.ws_tag_color AS colorway,
               col.name AS collection, s.whs_channel, s.finishing_location,
               cc.code AS content, s.gauge AS gauge_code, s.style_number,
               ss.finished_wt_kg, ss.pcs_per_box,
               s.whls_line_price_usd, s.whls_retail_price_usd,
               s.final_sale_price_usd, s.final_sample_price_usd,
               s.hs_code, s.duty_category, s.ship_via, s.packing_method,
               v.total_all_costs_usd, v.duty_to_usa,
               v.dhl_volumetric_usd, v.landed_dhl_volumetric_usd
        FROM styles s
        JOIN seasons se            ON se.id = s.season_id
        JOIN style_sizes ss        ON ss.style_id = s.id
        JOIN sizes z               ON z.id = ss.size_id
        JOIN style_colorways cw    ON cw.style_id = s.id
        LEFT JOIN collections col  ON col.id = s.collection_id
        LEFT JOIN content_codes cc ON cc.id = s.content_code_id
        LEFT JOIN v_sku_costing v  ON v.style_id = s.id
                                  AND v.size_id = z.id
                                  AND v.colorway_id = cw.id
        WHERE 1 = 1
    """
    args: list = []
    if season:
        sql += " AND se.code = %s"; args.append(season)
    if collection:
        sql += " AND col.name = %s"; args.append(collection)
    if q:
        sql += " AND s.style_name ILIKE %s"; args.append(f"%{q}%")
    if color:
        sql += " AND cw.ws_tag_color ILIKE %s"; args.append(f"%{color}%")
    if size:
        sql += " AND z.code = %s"; args.append(size)
    sql += (" ORDER BY se.season_number DESC, s.style_name,"
            " cw.sort_order, z.sort_order")
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, args)
            return [_settled(r) for r in cur.fetchall()]


def sheet_rows(season=None, q=None, color=None, size=None,
               collection=None) -> list[dict]:
    """The browse list as a sheet: one row per style x colourway.

    The same garments the accordion lists, flattened the way the IM reads —
    every column of a style on the row, repeated down its colours.

    THE JOINS ARE LEFT ON PURPOSE. `export_rows` joins sizes and colourways
    inner, which is right for a CSV of priced SKUs and wrong here: a style
    with no size row or no colour would vanish from a list whose own heading
    says how many styles were found. In S27 that is 9 of 223. They come back
    with the cells they have no answer for empty, which is what the workbook
    does too.

    One row per COLOUR, not per size, because that is what the screen it
    replaces counts. The figures that belong to a size — weight, the box, and
    everything costing derives from them — are therefore folded across the
    style's sizes and come back as a low and a high. Equal means one number
    to print; different means a range, and a range is the truth. Today every
    style has exactly one size row (S/M), so every pair is equal and every
    cell prints a single figure.

    `style_code` is assembled here rather than read from v_sku_costing, which
    is keyed by size: a style with no size row has no row in that view and
    would lose its SKU, which is the one cell that identifies it.
    """
    sql = """
        SELECT s.id AS style_id, s.status,
               se.code AS season, s.style_name AS style,
               -- The same code the editor prints, assembled the same way
               -- and by the same rule: all six parts or none. concat() alone
               -- skips a NULL part and hands back "K58W", which reads as a
               -- code and is not one — most styles are missing content,
               -- gauge or the number. A typed sku_code wins, as it does
               -- there; the column is empty on all 1,675 styles today.
               COALESCE(NULLIF(s.sku_code, ''),
                   CASE WHEN se.cat_code IS NOT NULL
                         AND se.season_number IS NOT NULL
                         AND cc.code IS NOT NULL
                         AND s.gauge IS NOT NULL
                         AND se.style_letter IS NOT NULL
                         AND s.style_number IS NOT NULL
                        THEN concat(se.cat_code, se.season_number, cc.code,
                                    s.gauge, se.style_letter, s.style_number)
                   END) AS sku,
               cw.ws_tag_color AS colorway,
               col.name AS collection,
               s.whs_channel, s.finishing_location,
               cc.code AS content, s.gauge AS gauge_code, s.style_number,
               s.hs_code, s.duty_category, s.ship_via, s.packing_method,
               s.whls_line_price_usd, s.whls_retail_price_usd,
               s.final_sale_price_usd, s.final_sample_price_usd,
               sz.sizes,
               sz.wt_lo, sz.wt_hi, sz.pcs_lo, sz.pcs_hi,
               sz.cost_lo, sz.cost_hi, sz.duty_lo, sz.duty_hi,
               sz.dhl_lo, sz.dhl_hi, sz.landed_lo, sz.landed_hi
        FROM styles s
        LEFT JOIN seasons se       ON se.id = s.season_id
        LEFT JOIN style_colorways cw ON cw.style_id = s.id
        LEFT JOIN collections col  ON col.id = s.collection_id
        LEFT JOIN content_codes cc ON cc.id = s.content_code_id
        LEFT JOIN LATERAL (
            SELECT string_agg(z.code, ', ' ORDER BY z.sort_order) AS sizes,
                   min(ss.finished_wt_kg) AS wt_lo,
                   max(ss.finished_wt_kg) AS wt_hi,
                   min(ss.pcs_per_box) AS pcs_lo,
                   max(ss.pcs_per_box) AS pcs_hi,
                   min(v.total_all_costs_usd) AS cost_lo,
                   max(v.total_all_costs_usd) AS cost_hi,
                   min(v.duty_to_usa) AS duty_lo,
                   max(v.duty_to_usa) AS duty_hi,
                   min(v.dhl_volumetric_usd) AS dhl_lo,
                   max(v.dhl_volumetric_usd) AS dhl_hi,
                   min(v.landed_dhl_volumetric_usd) AS landed_lo,
                   max(v.landed_dhl_volumetric_usd) AS landed_hi
              FROM style_sizes ss
              JOIN sizes z ON z.id = ss.size_id
              LEFT JOIN v_sku_costing v ON v.style_id = s.id
                                       AND v.size_id = z.id
                                       AND v.colorway_id = cw.id
             WHERE ss.style_id = s.id
        ) sz ON true
        WHERE 1 = 1
    """
    args: list = []
    if season:
        sql += " AND se.code = %s"; args.append(season)
    if collection:
        sql += " AND col.name = %s"; args.append(collection)
    if q:
        sql += " AND s.style_name ILIKE %s"; args.append(f"%{q}%")
    # On the colour, not EXISTS on the style: asking for BLACK in a sheet of
    # colours means the BLACK rows, not every colour of every style that has
    # one. This is the one filter that reads differently here than it does on
    # the accordion, and it is the reading the sheet makes true.
    if color:
        sql += " AND cw.ws_tag_color ILIKE %s"; args.append(f"%{color}%")
    if size:
        sql += (" AND EXISTS (SELECT 1 FROM style_sizes ss2"
                "              JOIN sizes z2 ON z2.id = ss2.size_id"
                "              WHERE ss2.style_id = s.id AND z2.code = %s)")
        args.append(size)
    sql += (" ORDER BY se.season_number DESC NULLS LAST, s.style_name,"
            " cw.sort_order NULLS FIRST")
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, args)
            return [_settled(r) for r in cur.fetchall()]

def related_styles(style_id: int) -> list[dict]:
    """The same garment in other seasons, newest first.

    Styles sharing a product are one product; that is what a sales report
    merges on (identity.md).
    """
    sql = """
        SELECT s.id, s.style_name AS name, se.code AS season,
               se.season_number, s.status,
               -- The numeric tail of the style code — K59Y2IW092 ends in 092
               -- — which is what the team reads off the sheet as the SKU.
               -- Padded to three here rather than in the client, so the code
               -- and this panel cannot disagree about what the number is.
               --
               -- NOT sku_code: that column exists and is empty on all 1,467
               -- styles, so reading it would print "-" against every row.
               lpad(s.style_number::text, 3, '0') AS sku_tail
        FROM styles me
        JOIN styles s      ON s.product_id = me.product_id AND s.id <> me.id
        LEFT JOIN seasons se ON se.id = s.season_id
        WHERE me.id = %s AND me.product_id IS NOT NULL
        ORDER BY se.season_number DESC NULLS LAST
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, (style_id,))
            return [dict(r) for r in cur.fetchall()]


def colorway_history(style_id: int) -> dict:
    """Which colour of an earlier season each of this style's colours is.

    Returns `{"links": {COLOUR: [row, ...]}, "candidates": [row, ...]}`.
    A link row carries the earlier style, its season and what the colour is
    called there, plus `source`: "auto" for a name match, "manual" for one
    joined by hand. Candidates are the colours of the earlier seasons that
    are not linked to anything here yet — what the picker offers.

    The default answer is the Matrix's own (matrix_rows, new_colorways): a
    colour ran before when a colour of the same name ran in ANY earlier
    season of this product, renames followed. One rule, two readers — if
    this and the Matrix disagreed, a colour would be a repeat on the sheet
    and new in the editor.

    On top of that sits colorway_links, which holds only what somebody said
    by hand: a pair joined, or a name match broken. Almost no colour has a
    row there, and a colour that has none is answered by the name alone.
    """
    auto_sql = """
        WITH RECURSIVE colour_was AS (
            SELECT style_id,
                   upper(btrim(new_value)) AS now_name,
                   upper(btrim(old_value)) AS was_name
              FROM name_history WHERE scope = 'colorway'
            UNION
            SELECT c.style_id, c.now_name, upper(btrim(h.old_value))
              FROM colour_was c
              JOIN name_history h
                ON h.style_id = c.style_id AND h.scope = 'colorway'
               AND upper(btrim(h.new_value)) = c.was_name
        ),
        me AS (
            SELECT s.id, s.product_id, se.season_number
              FROM styles s
              JOIN seasons se ON se.id = s.season_id
             WHERE s.id = %s AND s.product_id IS NOT NULL
        )
        SELECT upper(btrim(cw.ws_tag_color)) AS name,
               se2.code AS season, se2.season_number,
               o.id AS style_id, o.style_name AS style_name,
               pcw.ws_tag_color AS colorway
          FROM me
          JOIN style_colorways cw ON cw.style_id = me.id
          JOIN styles o  ON o.product_id = me.product_id AND o.id <> me.id
          JOIN seasons se2 ON se2.id = o.season_id
                          AND se2.season_number < me.season_number
          JOIN style_colorways pcw ON pcw.style_id = o.id
         WHERE upper(btrim(pcw.ws_tag_color)) = upper(btrim(cw.ws_tag_color))
            OR upper(btrim(pcw.ws_tag_color)) IN (
                 SELECT w.was_name FROM colour_was w
                  WHERE w.style_id = me.id
                    AND w.now_name = upper(btrim(cw.ws_tag_color)))
         ORDER BY cw.sort_order, se2.season_number DESC
    """
    # Every colour of every earlier season of the garment. The pool both the
    # hand-made links and the picker are drawn from, so a link offered and a
    # link kept cannot come from two different ideas of what exists.
    pool_sql = """
        WITH me AS (
            SELECT s.id, s.product_id, se.season_number
              FROM styles s
              JOIN seasons se ON se.id = s.season_id
             WHERE s.id = %s AND s.product_id IS NOT NULL
        )
        SELECT se2.code AS season, se2.season_number,
               o.id AS style_id, o.style_name AS style_name,
               pcw.ws_tag_color AS colorway
          FROM me
          JOIN styles o  ON o.product_id = me.product_id AND o.id <> me.id
          JOIN seasons se2 ON se2.id = o.season_id
                          AND se2.season_number < me.season_number
          JOIN style_colorways pcw ON pcw.style_id = o.id
         ORDER BY se2.season_number DESC, pcw.sort_order, pcw.ws_tag_color
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(auto_sql, (style_id,))
            auto = [dict(r) for r in cur.fetchall()]
            cur.execute(pool_sql, (style_id,))
            every = [dict(r) for r in cur.fetchall()]
            cur.execute("""
                SELECT upper(btrim(colorway)) AS colorway, other_style_id,
                       upper(btrim(other_colorway)) AS other_colorway, linked
                  FROM colorway_links WHERE style_id = %s
            """, (style_id,))
            said = {(r["colorway"], r["other_style_id"], r["other_colorway"]):
                    r["linked"] for r in cur.fetchall()}
            cur.execute("""
                SELECT upper(btrim(ws_tag_color)) AS name FROM style_colorways
                 WHERE style_id = %s ORDER BY sort_order, ws_tag_color
            """, (style_id,))
            mine = [r["name"] for r in cur.fetchall()]

    by_key = {(r["style_id"], str(r["colorway"]).strip().upper()): r for r in every}
    links: dict[str, list[dict]] = {name: [] for name in mine}
    taken: set[tuple[int, str]] = set()

    def add(name, row, source):
        key = (row["style_id"], str(row["colorway"]).strip().upper())
        bucket = links.setdefault(name, [])
        # A garment can hold two styles in one season (a split run), and a
        # colour can match more than one row on the same style.
        if any((x["style_id"], x["colorway"].strip().upper()) == key for x in bucket):
            return
        bucket.append({**row, "source": source})
        taken.add(key)

    for r in auto:
        name = r.pop("name")
        key = (r["style_id"], str(r["colorway"]).strip().upper())
        # Broken by hand: the names match and somebody said they are not the
        # same colour anyway. That is the whole reason this table exists.
        if said.get((name, key[0], key[1])) is False:
            continue
        add(name, r, "auto")

    for (name, other_id, other_colour), linked in sorted(said.items()):
        if not linked:
            continue
        row = by_key.get((other_id, other_colour))
        # The colour it was linked to is gone — the style was deleted, or
        # that colour was taken off it. Nothing to show and nothing to fix:
        # the row stays, and comes back if the colour does.
        if row is None:
            continue
        add(name, row, "manual")

    candidates = [r for r in every
                  if (r["style_id"], str(r["colorway"]).strip().upper()) not in taken]
    return {"links": links, "candidates": candidates}


def set_colorway_link(style_id: int, colorway: str, other_style_id: int,
                      other_colorway: str, linked: bool | None) -> dict:
    """Say by hand that two colours are, or are not, the same colour.

    `linked` None takes the ruling away again, which is not the same as
    saying no: the pair goes back to being answered by its names.
    """
    name = _clean(colorway).upper()
    other = _clean(other_colorway).upper()
    if not name or not other:
        raise ValueError("Both colours need a name")
    if style_id == other_style_id:
        raise ValueError("A colour cannot be linked to its own style")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT 1 FROM style_colorways
                 WHERE style_id = %s AND upper(btrim(ws_tag_color)) = %s
            """, (style_id, name))
            if not cur.fetchone():
                raise LookupError("No such colour on this style")
            if linked is None:
                cur.execute("""
                    DELETE FROM colorway_links
                     WHERE style_id = %s AND colorway = %s
                       AND other_style_id = %s
                       AND upper(btrim(other_colorway)) = %s
                """, (style_id, name, other_style_id, other))
            else:
                cur.execute("""
                    INSERT INTO colorway_links (style_id, colorway,
                                other_style_id, other_colorway, linked)
                    VALUES (%s, %s, %s, %s, %s)
                    ON CONFLICT (style_id, colorway, other_style_id, other_colorway)
                    DO UPDATE SET linked = EXCLUDED.linked, updated_at = now()
                """, (style_id, name, other_style_id, other, linked))
    return colorway_history(style_id)


# ------------------------------------------------------------- field marks
#
# A confirmation is a row; everything else is derived. See migration 0050.

# The sections whose fields may be confirmed. Yarn first and so far only —
# the flow is proved on one screen before it is repeated on eight.
# "sku" joined on 9 Dec 2026: the content part of the code is entered by
# the data entry account and confirmed by the checking one, the same way a
# yarn figure is. It is not a section of the editor — it is the strip on
# the style panel — but it is the same question asked of the same table,
# and a second table would be a second answer.
# "bom" joined on 10 Dec 2026: a colour's yarn lines are entered and then
# checked as ONE answer. `field` is the colour's name, the key every other
# screen matches a colour on, and `value` is the whole list as text
# (frontend/src/wants.js, bomSignature) — so a line edited since the check
# no longer matches it, the same way an edited figure does not.
# "operations" joined on 11 Dec 2026: an operation's Actual minutes, typed
# in off the time test and then checked. `field` is the operation's code,
# `value` the minutes as text (frontend/src/ops.js, actualValue). The
# Target is not marked: it is the season's standard or the team's own
# figure, and the labour cost is built from it, not checked off it.
# "measurements" is the similar styles alone (SIMILAR_PENDING, 29 Dec 2026).
MARKABLE_SECTIONS = ("yarn", "sku", "bom", "operations", "measurements")


def field_marks(style_id: int) -> list[dict]:
    """Every confirmation on this style, newest first.

    The VALUE confirmed comes back with it. The client compares that against
    what the field says now: equal means still confirmed, different means
    somebody has edited it since and it wants looking at again. Deciding it
    here would mean this function knowing the shape of every section's form,
    which is the client's business.
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT section, field, value, confirmed_by, confirmed_at
                  FROM field_marks WHERE style_id = %s
                 ORDER BY confirmed_at DESC
            """, (style_id,))
            return [dict(r) for r in cur.fetchall()]


def set_field_mark(style_id: int, section: str, field: str,
                   value: str | None, by: str) -> list[dict]:
    """Confirm a field at the value it holds, or take the confirmation off.

    `value` None takes it off — a checker undoing their own yes. Anything
    else records that this is what was approved.

    Confirming is an upsert rather than an insert, so a field edited and
    confirmed again moves to the new value and the new time instead of
    failing on the key.
    """
    section = (section or "").strip().lower()
    field = (field or "").strip()
    if section not in MARKABLE_SECTIONS:
        raise ValueError(f"{section!r} is not a section that takes marks")
    if not field:
        raise ValueError("Which field?")
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT 1 FROM styles WHERE id = %s", (style_id,))
            if cur.fetchone() is None:
                raise LookupError("No such style")
            if value is None:
                cur.execute(
                    "DELETE FROM field_marks"
                    " WHERE style_id = %s AND section = %s AND field = %s",
                    (style_id, section, field))
            else:
                cur.execute("""
                    INSERT INTO field_marks
                        (style_id, section, field, value, confirmed_by)
                    VALUES (%s, %s, %s, %s, %s)
                    ON CONFLICT (style_id, section, field) DO UPDATE
                       SET value = EXCLUDED.value,
                           confirmed_by = EXCLUDED.confirmed_by,
                           confirmed_at = now()
                """, (style_id, section, field, str(value), by))
    return field_marks(style_id)



def link_styles(style_id: int, other_id: int) -> None:
    """Declare two styles the same garment, keeping the older product.

    Everything on the newer product moves across and the empty product goes,
    so a link never leaves two products for one garment.
    """
    if style_id == other_id:
        raise ValueError("A style cannot be linked to itself")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT s.id, s.product_id, se.season_number
                FROM styles s LEFT JOIN seasons se ON se.id = s.season_id
                WHERE s.id IN (%s, %s)
            """, (style_id, other_id))
            rows = cur.fetchall()
            if len(rows) != 2:
                raise LookupError("Style not found")
            if any(r["product_id"] is None for r in rows):
                raise ValueError("Both styles need a product first")
            rows.sort(key=lambda r: (r["season_number"] is None, r["season_number"]))
            keep, drop = rows[0]["product_id"], rows[1]["product_id"]
            if keep == drop:
                return
            cur.execute("UPDATE styles SET product_id = %s WHERE product_id = %s",
                        (keep, drop))
            cur.execute("""
                UPDATE product_identifiers SET product_id = %s
                WHERE product_id = %s
                  AND NOT EXISTS (
                      SELECT 1 FROM product_identifiers x
                      WHERE x.product_id = %s AND x.kind = product_identifiers.kind
                        AND lower(x.value) = lower(product_identifiers.value)
                        AND x.season_id IS NOT DISTINCT FROM product_identifiers.season_id)
            """, (keep, drop, keep))
            cur.execute("DELETE FROM product_identifiers WHERE product_id = %s", (drop,))
            cur.execute("DELETE FROM products WHERE id = %s", (drop,))
            # Sales arrive under whichever name the source uses, so a link
            # made by hand has to record the alias as well as join the styles.
            cur.execute("""
                INSERT INTO product_identifiers (product_id, kind, value, season_id)
                SELECT product_id, 'style_name', style_name, season_id
                  FROM styles WHERE product_id = %s
                ON CONFLICT DO NOTHING
            """, (keep,))


# ---------------------------------------------------------------------------
# Importing a style from an earlier season
# ---------------------------------------------------------------------------

# What belongs to the SEASON rather than to the garment, and so must not be
# carried into the copy.
#
# A deny-list, not an allow-list, and deliberately: most of the 85 columns on
# a style describe what the garment IS — gauge, body, construction, sleeve,
# the finishing and packing instructions — and a column added later is far
# more likely to be another of those than another piece of this season's
# working state. An allow-list would quietly stop copying each new one.
#
# The cost of that choice is that a new per-season column has to be added
# here, or it will be copied. That is the trade: a wrong copy is visible on
# the card and editable, a missing copy is invisible.
_IMPORT_SKIP = {
    # Identity. Set by the import itself.
    "id", "season_id", "collection_id", "product_id",
    "created_at", "updated_at", "version",
    # Where it sits on the sheet, and how it has been marked up. A copy is
    # placed by the slot that created it and has been marked up by nobody.
    "matrix_order", "matrix_parked", "matrix_highlight", "matrix_band",
    "matrix_split",
    # Where it sits on SY-AV, 000-AV and Placement, when it has been placed
    # there at all. Null is the usual state and means "follow matrix_order",
    # which is exactly what a fresh copy should do.
    "syav_order", "av000_order", "placement_order",
    "past_sy_mark", "past_000_mark", "needs_photo", "photo_tbd",
    # Said about the garment this season, by somebody, about this season.
    "notes", "status",
    # Prices are renegotiated every season. Carrying them over would make
    # last season's number look like this season's answer, and the person
    # reading the card cannot tell a carried price from a set one.
    "whls_line_price_usd", "whls_retail_price_usd", "sy_retail_price_usd",
    "sy_mark_up", "final_sale_price_usd", "final_sample_price_usd",
    "price_000", "similar_repeat_price_note",
    # Decided with the prices, on the same sheet, for the same reason.
    # no_xl is not here: the team prints that note, not PB, and it is about
    # the garment (too heavy, too dear in X/L) rather than this season.
    "finishing_000", "finishing_sy",
    # The same on every style, or given to every new one: nothing to bring
    # (FIXED and BOX, at the top).
    "box_type_id", *FIXED, *BOX,
    # A copy starts open. The lock is a decision about THIS season's style
    # (migration 0055), and a copy that arrived locked could not be finished.
    "locked_at", "locked_by",
    # Whether THIS copy was approved (0065). Every copy starts waiting.
    "repeat_pending", "repeat_approved_by", "repeat_approved_at",
}


# WHAT TO BRING, since 12 Dec 2026. Asked for with the front door's "Import a
# style from past seasons": "we could choose what to import by clicking a
# check box. so dont necessarily bring all the information."
#
# An import was all or nothing: every table and every column not in the
# skip list above. Now it is these parts, each a tick box, and an
# import with none named is still all of them — which is what the Matrix's
# own import sends, so that one does exactly what it always did.
#
# Named for the editor's sections where a part IS a section, because those
# are the words the person ticking the boxes already uses.
IMPORT_PARTS = (
    "card",        # the rest of the styles row: warehouse, SY name, code
    "photo",       # styles.photo_url
    "colorways",   # style_colorways
    "bom",         # colorway_yarns and style_trims. Needs the colourways.
    "index",       # style_measurements and the Index Matrix attributes
    "yarn",        # the Yarn section's own columns
    "operations",  # style_operations and the minutes
    # There was a "packaging" until 14 Dec 2026. What it brought is now the
    # same on every new style; the pieces per box come with the sizes.
    "shipping",
    "costing",     # style_sizes — the sizes and their weights — and costing
)

# Which part a styles column belongs to. A column in NONE of these is the
# card's: the same deny-list bargain as _IMPORT_SKIP, one level down. A
# spec column added to styles tomorrow is copied with the card without
# anyone editing this, and a wrong copy is visible where a missing one is
# not.
_IMPORT_PART_COLUMNS = {
    "photo": {"photo_url"},
    "index": {
        "gauge_detail", "matrix_construction", "ply",
        "yarn_type", "print_placement", "based_body", "bottom_type",
        "bottom_rib", "similar_style_past", "distressed", "sleeve_category",
        "sleeve_length", "length_category", "other_tags",
    },
    "yarn": {
        "color_sequence", "composition_care", "care_label_base", "details",
        "logo_label", "material_id",
        "total_ends",
    },
    "operations": {
        # _dev was the Yarn part's until its box moved here (28 Dec 2026).
        "knit_minutes_dev", "knit_minutes_prod", "knit_minutes_breakdown", "knit_minutes_basis",
        "knit_left_sleeve_min", "knit_right_sleeve_min",
        "knit_front_min", "knit_back_min", "knit_collar_min",
        "finishing_home_minutes", "finishing_location",
        "final_finishing_category", "embroidery_minutes",
        "embroidery_price_idr",
    },
    "shipping": {
        "hang_tag", "hs_code", "duty_category", "declared_value_usd",
    },
    "costing": {
        "admin_pct", "finishing_home_price_idr", "xs_weight_factor",
        "distribution_wt_add_kg", "vendor_extra_idr", "raw_extra_idr",
        "pcs_per_box",
    },
}


def _import_part_of(column: str) -> str:
    """The part a styles column is copied with. The card's, unless named."""
    for part, columns in _IMPORT_PART_COLUMNS.items():
        if column in columns:
            return part
    return "card"


def _import_parts(parts) -> frozenset:
    """The parts an import was asked for, checked. None is all of them.

    An unknown name is refused rather than dropped: a tick box whose key
    was misspelt would otherwise import nothing for it and say it had.
    """
    if parts is None:
        return frozenset(IMPORT_PARTS)
    if (not isinstance(parts, (list, tuple, set, frozenset))
            or not all(isinstance(p, str) for p in parts)):
        raise ValueError("parts is a list of names")
    want = frozenset(parts)
    unknown = sorted(want - set(IMPORT_PARTS))
    if unknown:
        raise ValueError(
            f"{', '.join(unknown)} is not a part of a style that can be"
            f" imported. The parts are {', '.join(IMPORT_PARTS)}.")
    # A yarn line hangs off a colourway's row. There is nowhere to put one
    # on a style that was not given the colours.
    if "bom" in want and "colorways" not in want:
        raise ValueError("The BOM cannot be imported without the colourways"
                         " its yarns belong to")
    return want


def _import_columns(cur) -> list[str]:
    """The style columns an import copies, read from the table itself.

    From information_schema rather than a written list, so adding a spec
    column to styles does not also mean remembering to add it here.
    """
    cur.execute("""
        SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'styles'
         ORDER BY ordinal_position
    """)
    return [r["column_name"] for r in cur.fetchall()
            if r["column_name"] not in _IMPORT_SKIP]


def import_style(source_id: int, season: str, collection: str | None = None,
                 name: str | None = None, parts=None) -> dict:
    """Copy an existing style into a season as the same garment.

    The repeat workflow. Most of next season's sheet is last season's sheet,
    and before this the only way to say so was to type the name, then the
    colourways, then every yarn of every colourway again — and then remember
    to link the two, which is a step nobody remembers.

    What comes across is the garment: its name, its colourways and their
    bills of materials, sizes and weights, measurements, trims, operations
    and minutes, and the attribute block. What does not is anything this
    season has to decide for itself — the checklist, the notes, the pens and
    highlights, the position on the sheet, the prices.

    The copy shares the source's product rather than being linked to it
    afterwards. Sharing IS the link — related_styles joins on product_id —
    and doing it at insert avoids link_styles' merge, which moves
    product_identifiers between products but not product_colorways, and so
    would orphan the colour identities the sales matcher reads.

    `parts` says how much of that comes across (IMPORT_PARTS), since 12 Dec
    2026. None is all of it. Whatever is left out is simply not there on
    the copy: its columns take the table's defaults and its rows are not
    made. The name, the season and the shared product are not parts — they
    are what an import IS — so even an import of nothing is linked.

    Returns the new style: {id, name, season, collection, style_number}.
    """
    want = _import_parts(parts)
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            return _import_into(cur, source_id, season, collection, name, want)


# Most at once. A season's sheet is a few hundred styles, and this is one
# transaction: a long one holds its locks for as long as it runs.
IMPORT_MANY_MAX = 300


def import_styles(season: str, items) -> list[dict]:
    """Copy several styles into a season at once, each with its own parts.

    Asked for on 15 Dec 2026, from the "+" beside the season on the front
    door: "the user can choose which styles to be imported and also a break
    down if that style also add everything or just few information like
    colorways, photo etc."

    `items` is a list of {id, parts, collection}: the style to copy, what of
    it to bring (IMPORT_PARTS; None is all of it) and the collection it lands
    in (None or empty is none). Each is import_style's own copy.

    ONE transaction for the lot. Ten styles of which the seventh fails, one
    at a time, would leave six copies made and a person who has to work out
    which six before trying again — and trying the ten again would make the
    six twice. All of them or none of them, and the refusal names the style
    it stopped at.

    Every item is checked before anything is written, so a typo in the last
    one's parts does not cost the database a rollback of the first 200.
    """
    if not isinstance(items, list) or not items:
        raise ValueError("Pick at least one style to import")
    checked = _import_items(items, IMPORT_MANY_MAX)
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            return _import_checked(cur, season, checked)


def _import_items(items, most: int) -> list[tuple]:
    """The styles an import was asked for, checked: (id, parts, collection).

    Every item before anything is written, so a typo in the last one's parts
    does not cost the database a rollback of the first 200.
    """
    if not isinstance(items, list):
        raise ValueError("The styles to import are a list")
    if len(items) > most:
        raise ValueError(f"At most {most} styles at once; {len(items)} were picked")
    checked = []
    seen = set()
    for it in items:
        if not isinstance(it, dict):
            raise ValueError("Each style to import is {id, parts, collection}")
        try:
            sid = int(it.get("id"))
        except (TypeError, ValueError):
            raise ValueError(f"{it.get('id')!r} is not a style id") from None
        # The same style twice would be two copies of one garment in one
        # season, from one press: never what was meant.
        if sid in seen:
            raise ValueError(f"Style {sid} was picked twice")
        seen.add(sid)
        collection = it.get("collection")
        if collection is not None and not isinstance(collection, str):
            raise ValueError("A collection is a name")
        checked.append((sid, _import_parts(it.get("parts")), collection))
    return checked


def _import_checked(cur, season: str, checked) -> list[dict]:
    """Copy each checked item, in a transaction the caller opened.

    A failure names the style it stopped at, and says that nothing was
    imported: the caller's transaction is rolled back by the raise.
    """
    made = []
    for sid, want, collection in checked:
        try:
            made.append(_import_into(cur, sid, season, collection, None, want))
        except (LookupError, ValueError) as exc:
            cur.execute("SELECT style_name FROM styles WHERE id = %s", (sid,))
            row = cur.fetchone()
            what = row["style_name"] if row else f"style {sid}"
            raise type(exc)(f"Nothing was imported. {what}: {exc}") from exc
    return made


# A whole season, which is more than a pick from one: F26 has 316 styles.
SEASON_COPY_MAX = 1000


def create_season(code: str, source: str | None = None, items=None,
                  rates: bool = True) -> dict:
    """Make a season: empty, or as a copy of a past one.

    Asked for on 15 Dec 2026: "when creating a new seasons add choice to copy
    information from the past seasons". Until then a season was made empty
    and its styles were imported into it afterwards — two steps, and the
    second was easy to miss.

    `source` empty is a fresh season, made as _season_id has always made
    one (on the newest season's rates). With a `source`:
      - `items` is the source's styles to bring, each {id, parts,
        collection} as for import_styles. Empty is none: the season and its
        rates only.
      - `rates` brings the source's own constants (the Parameter page) and
        its duty categories, in place of the newest season's. A copy of F28
        is costed as F28 was, until somebody changes a number.

    ONE transaction, the season with the styles: a copy that fails at the
    250th style leaves no season behind, so pressing again does not meet
    "F29 exists already" over 249 styles nobody asked to keep.
    """
    code = (_clean(code) or "").upper()
    if not re.fullmatch(r"[SF]\d{2}", code):
        raise ValueError("A season code is S or F and two digits, like F29.")
    source = (_clean(source) or "").upper() or None
    if source == code:
        raise ValueError("A season cannot be copied from itself")
    checked = _import_items(items or [], SEASON_COPY_MAX) if source else []
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT 1 FROM seasons WHERE code = %s", (code,))
            if cur.fetchone():
                raise ValueError(f"{code} exists already")
            source_id = None
            if source:
                cur.execute("SELECT id FROM seasons WHERE code = %s", (source,))
                row = cur.fetchone()
                if not row:
                    raise LookupError(f"There is no season {source} to copy")
                source_id = row["id"]
            season_id = _season_id(cur, code)
            if source_id and rates:
                _copy_season_rates(cur, source_id, season_id)
            made = _import_checked(cur, code, checked) if checked else []
    return {"season": code, "source": source, "styles": len(made),
            "rates_from": source if source_id and rates else None}


def _copy_season_rates(cur, source_id: int, season_id: int) -> None:
    """The source season's constants and duty categories, onto a new season.

    Every season_rates column but the keys, read from the table, so a
    constant added later is copied without anyone editing this. The row
    _season_id gave the new season (the newest season's) is replaced. A
    source with no rates leaves that row as it is.
    """
    cur.execute("""
        SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'season_rates'
           AND column_name NOT IN ('id', 'season_id')
         ORDER BY ordinal_position
    """)
    cols = ", ".join(r["column_name"] for r in cur.fetchall())
    cur.execute("SELECT 1 FROM season_rates WHERE season_id = %s", (source_id,))
    if cur.fetchone():
        cur.execute("DELETE FROM season_rates WHERE season_id = %s", (season_id,))
        cur.execute(f"INSERT INTO season_rates (season_id, {cols})"
                    f" SELECT %s, {cols} FROM season_rates WHERE season_id = %s",
                    (season_id, source_id))
    # What the costing joins a style's duty category to, by season.
    cur.execute("""
        INSERT INTO duty_categories
            (season_id, code, tariff_code, usa_duty_rate, declared_value_usd, description)
        SELECT %s, code, tariff_code, usa_duty_rate, declared_value_usd, description
          FROM duty_categories WHERE season_id = %s
    """, (season_id, source_id))


def importable_styles(source: str, into: str) -> list[dict]:
    """A season's styles, as the import that copies them lists them.

    Each with the collection it is in, and `already`: the name it goes by in
    `into` when the same garment is there already, imported before or linked
    by hand. Sharing a product IS being the same garment (related_styles
    joins on it), so that is what is asked. The screen will not copy one of
    those again, which would put the garment on the sheet twice.

    In the order the Matrix draws them, collection by collection.
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT s.id, s.style_name AS name, s.status,
                       s.photo_url AS image_path, col.name AS collection,
                       (SELECT count(*) FROM style_colorways c2
                         WHERE c2.style_id = s.id) AS colorway_count,
                       (SELECT t.style_name
                          FROM styles t JOIN seasons ts ON ts.id = t.season_id
                         WHERE ts.code = %(into)s
                           AND t.product_id = s.product_id
                         ORDER BY t.id LIMIT 1) AS already
                  FROM styles s
                  JOIN seasons se ON se.id = s.season_id
                  LEFT JOIN collections col ON col.id = s.collection_id
                 WHERE se.code = %(source)s
                 ORDER BY col.name NULLS LAST, s.matrix_order NULLS LAST,
                          s.style_name
            """, {"source": source, "into": into})
            return [dict(r) for r in cur.fetchall()]


def _import_into(cur, source_id: int, season: str, collection, name, want) -> dict:
    """import_style's copy, inside a transaction somebody else opened."""
    cur.execute("SELECT * FROM styles WHERE id = %s", (source_id,))
    src = cur.fetchone()
    if not src:
        raise LookupError(f"no style {source_id}")

    season_id = _season_id(cur, season)
    if not season_id:
        raise ValueError(f"{season!r} is not a season code")
    collection_id = get_or_create(
        cur, "collections", "name", collection,
        scope={"season_id": season_id},
    ) if _clean(collection) else None

    # The source needs a product before the copy can share it. Most
    # styles have one; the ones that do not are exactly the ones the
    # manual link used to refuse with "Both styles need a product
    # first", and an import should not fail for that reason.
    _ensure_product(cur, source_id)
    cur.execute("SELECT product_id FROM styles WHERE id = %s", (source_id,))
    product_id = cur.fetchone()["product_id"]

    new_name = _clean(name) or src["style_name"]
    new_name = new_name.upper()

    cols = [c for c in _import_columns(cur)
            if _import_part_of(c) in want]
    values = {c: src[c] for c in cols}
    values["style_name"] = new_name
    values["season_id"] = season_id
    values["collection_id"] = collection_id
    values["product_id"] = product_id
    # Created ready to work on, not as a draft: the sheet filters
    # drafts out, so a style imported onto a page would vanish from
    # the page that imported it. Same reasoning as addStyle.
    values["status"] = "active"
    # Yellow on the Matrix and the IM until somebody approves the repeat
    # (29 Dec 2026, approve_repeats).
    values["repeat_pending"] = True
    # A new style, so the standard box, not last season's.
    values.update(BOX)

    names = list(values)
    # The deny-list design means a column added to styles is copied
    # without anyone editing this function — which is the point, and
    # also how it broke: design_marks (jsonb, 0026) arrives from
    # psycopg as a dict, and a bare dict cannot be bound back into
    # %s. Every jsonb value is re-wrapped, so the NEXT jsonb column
    # is copied instead of 500ing every import for a day.
    cur.execute(
        f"INSERT INTO styles ({', '.join(names)})"
        f" VALUES ({', '.join(['%s'] * len(names))}) RETURNING id",
        [Jsonb(values[c]) if isinstance(values[c], (dict, list))
         else values[c] for c in names])
    new_id = cur.fetchone()["id"]
    follow_duty(cur, new_id)

    # The colourways, and the map from the old row to the new one —
    # the bill of materials and the per-colour operations both hang
    # off style_colorways.id, not off the colour's name.
    #
    # product_colorway_id comes across untouched, which is the point:
    # it is the colour's identity on the shared product, and it is
    # what makes a sales line for OCEAN BLUE in two seasons merge.
    #
    # mark and highlight do not: they are this season's pen marks. Nor does
    # shoot, which is this season's photo shoot.
    # One INSERT per colour, rather than one INSERT ... SELECT for the
    # lot. The set version would be shorter, but RETURNING does not
    # promise to hand the ids back in the order the SELECT produced
    # them, and this map is read by id — so a reordered RETURNING
    # would hang each colour's yarns off the wrong colour. Silently:
    # every row still exists and every count still matches.
    #
    # Not asked for, not read: `remap` stays empty and everything
    # below that hangs off a colour finds nothing to hang off.
    cur.execute("""
        SELECT id, product_colorway_id, ws_tag_color, whs_channel,
               reps_color, color_sequence, sell_restriction, sort_order, zone
          FROM style_colorways WHERE style_id = %s AND %s
         ORDER BY sort_order, id
    """, (source_id, "colorways" in want))
    remap = {}
    for cw in cur.fetchall():
        cur.execute("""
            INSERT INTO style_colorways
                (style_id, product_colorway_id, ws_tag_color, whs_channel,
                 reps_color, color_sequence, sell_restriction, sort_order, zone)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
         RETURNING id
        """, (new_id, cw["product_colorway_id"], cw["ws_tag_color"],
              cw["whs_channel"], cw["reps_color"], cw["color_sequence"],
              cw["sell_restriction"], cw["sort_order"], cw["zone"]))
        remap[cw["id"]] = cur.fetchone()["id"]

    # The bill of materials: which yarn, in which slot, at what
    # percentage and how many ends. And the trims, which are the
    # other half of what the garment is made of.
    if "bom" in want:
        for old, new in remap.items():
            cur.execute("""
                INSERT INTO colorway_yarns
                    (colorway_id, slot, yarn_color_id, percent, ends, component)
                SELECT %s, slot, yarn_color_id, percent, ends, component
                  FROM colorway_yarns WHERE colorway_id = %s
            """, (new, old))
        cur.execute("""
            INSERT INTO style_trims (style_id, material_id, qty_per_piece)
            SELECT %s, material_id, qty_per_piece
              FROM style_trims WHERE style_id = %s
        """, (new_id, source_id))

    # The sizes the garment comes in, and what each one weighs.
    if "costing" in want:
        cur.execute("""
            INSERT INTO style_sizes
                (style_id, size_id, pre_component_wt_kg, finished_wt_kg, pcs_per_box,
                 distribution_wt_kg, pricing_wt_kg)
            SELECT %s, size_id, pre_component_wt_kg, finished_wt_kg, pcs_per_box,
                   distribution_wt_kg, pricing_wt_kg
              FROM style_sizes WHERE style_id = %s
        """, (new_id, source_id))
    # And whichever of them that did not bring: all of them when the
    # part was left unticked, or the ones the source never had.
    _assign_sizes(cur, new_id)

    if "index" in want:
        cur.execute("""
            INSERT INTO style_measurements (style_id, size_id, point, value_cm)
            SELECT %s, size_id, point, value_cm
              FROM style_measurements WHERE style_id = %s
        """, (new_id, source_id))

    # Operations carry their colourway where they have one, remapped
    # to the copy's own row. A NULL stays NULL: that is an operation
    # on the style rather than on one colour.
    #
    # One that belongs to a colour which did not come across is left
    # behind with it. Kept as an operation on the whole style it
    # would be minutes charged to every colour for work done on one.
    cur.execute("""
        SELECT operation_id, colorway_id, minutes, price_idr
          FROM style_operations WHERE style_id = %s AND %s
    """, (source_id, "operations" in want))
    for op in cur.fetchall():
        if op["colorway_id"] and op["colorway_id"] not in remap:
            continue
        cur.execute(
            "INSERT INTO style_operations"
            " (style_id, operation_id, colorway_id, minutes, price_idr)"
            " VALUES (%s, %s, %s, %s, %s)",
            (new_id, op["operation_id"],
             remap.get(op["colorway_id"]) if op["colorway_id"] else None,
             op["minutes"], op["price_idr"]))

    # The name, filed against the shared product for this season, so
    # a sales line arriving under it matches. save_style does this for
    # a style it creates; an import creates one without going through
    # it, and a copy that no report can find is worse than no copy.
    cur.execute(
        "INSERT INTO product_identifiers (product_id, kind, value, season_id)"
        " VALUES (%s, 'style_name', %s, %s) ON CONFLICT DO NOTHING",
        (product_id, new_name, season_id))

    # Last in its collection, which is where the slot that imported
    # it sits.
    _append_to_matrix_order(cur, new_id)

    cur.execute("""
        SELECT s.id, s.style_name AS name, s.style_number,
               se.code AS season, c.name AS collection
          FROM styles s
          LEFT JOIN seasons se ON se.id = s.season_id
          LEFT JOIN collections c ON c.id = s.collection_id
         WHERE s.id = %s
    """, (new_id,))
    return dict(cur.fetchone())


def _append_to_matrix_order(cur, style_id: int) -> None:
    """Put a new style at the end of its collection on the Matrix sheet.

    The sheet orders by `matrix_order NULLS LAST, style_name`, so a new style
    only lands last when the rest of its collection already has explicit
    positions. In a collection nobody has dragged yet every position is NULL,
    they are all sorted by name, and the new one appears wherever its name
    falls — which looks random to someone who just typed it into the slot at
    the end.

    Writing the whole collection's positions is what makes "last" mean last.
    Numbering only the new style cannot work: any number it took would sort
    *before* the NULLs it is supposed to follow.

    Reversible — "Reset order" sets them all back to NULL.
    """
    cur.execute("""
        WITH me AS (
            SELECT season_id, collection_id FROM styles WHERE id = %s
        ), ordered AS (
            SELECT s.id,
                   row_number() OVER (
                       -- false sorts before true, so the new style goes last
                       -- while everything else keeps the order it is shown in.
                       ORDER BY (s.id = %s),
                                s.matrix_order NULLS LAST,
                                s.style_name) AS ord
              FROM styles s, me
             WHERE s.season_id IS NOT DISTINCT FROM me.season_id
               AND s.collection_id IS NOT DISTINCT FROM me.collection_id
        )
        UPDATE styles t SET matrix_order = ordered.ord
          FROM ordered WHERE t.id = ordered.id
    """, (style_id, style_id))


def _derive_channel(cur, style_id: int) -> None:
    """Write whs_channel from the two sell flags.

    The tick boxes are the fact; the channel is how the IM writes it down. It
    used to be editable in its own right, which meant one garment could say
    "000 ONLY" in the dropdown and have both boxes ticked — and one did.

    Done in SQL off the row's own columns so it needs neither flag passed in:
    a payload that sets only one of them still lands on the right channel.
    """
    cur.execute("""
        UPDATE styles SET whs_channel = CASE
            WHEN sell_sy AND sell_000 THEN 'BOTH'
            WHEN sell_000            THEN '000 ONLY'
            WHEN sell_sy             THEN 'SY ONLY'
            ELSE NULL
        END
        WHERE id = %s
    """, (style_id,))


def _record_rename(cur, style_id: int, scope: str, old: str, new: str) -> None:
    """Note that something was called `old` and is now called `new`.

    Nothing is written when the name has not really changed — case and stray
    whitespace are not a rename, and a history full of them is one nobody
    reads.

    For a style the old name is also filed as a product identifier, because
    that is what _sales_index matches on: the history is what people read, the
    identifier is what the matcher reads, and both have to be written here or
    they drift.
    """
    old_t, new_t = _clean(old), _clean(new)
    if not old_t or not new_t or old_t.upper() == new_t.upper():
        return

    cur.execute(
        "INSERT INTO name_history (style_id, scope, old_value, new_value)"
        " VALUES (%s, %s, %s, %s)", (style_id, scope, old_t, new_t))

    if scope == "colorway":
        # Hand-made colour links are keyed by the name, so a rename would
        # orphan them: somebody says BLACK is last season's JET, renames
        # BLACK, and the ruling they made is gone with no sign of it. Moved
        # rather than rewritten, so the ruling outlives the name it was
        # made under.
        #
        # ON CONFLICT DO NOTHING, then delete what is left: renaming onto a
        # name that already has rulings of its own keeps the ones already
        # there, which are about the colour that is staying.
        cur.execute("""
            INSERT INTO colorway_links (style_id, colorway, other_style_id,
                        other_colorway, linked)
            SELECT style_id, %s, other_style_id, other_colorway, linked
              FROM colorway_links
             WHERE style_id = %s AND upper(btrim(colorway)) = %s
            ON CONFLICT DO NOTHING
        """, (new_t.upper(), style_id, old_t.upper()))
        cur.execute(
            "DELETE FROM colorway_links WHERE style_id = %s"
            " AND upper(btrim(colorway)) = %s", (style_id, old_t.upper()))
        # And the check on its yarn lines, which is filed under the
        # colour's name too (field_marks, section 'bom', wants.js bomKey).
        # Added on 10 Dec 2026: without it a colour renamed after the
        # checking account had said yes went back to asking, with the same
        # lines it was passed on. Moved the way the links are — a check
        # already standing under the new name is about the colour that is
        # staying, and wins.
        cur.execute("""
            INSERT INTO field_marks (style_id, section, field, value,
                        confirmed_by, confirmed_at)
            SELECT style_id, section, %s, value, confirmed_by, confirmed_at
              FROM field_marks
             WHERE style_id = %s AND section = 'bom' AND field = %s
            ON CONFLICT DO NOTHING
        """, (new_t.upper(), style_id, old_t.upper()))
        cur.execute(
            "DELETE FROM field_marks WHERE style_id = %s"
            " AND section = 'bom' AND field = %s", (style_id, old_t.upper()))
        return

    if scope != "style":
        return
    cur.execute("SELECT product_id, season_id FROM styles WHERE id = %s", (style_id,))
    row = cur.fetchone()
    if not row or not row["product_id"]:
        return
    cur.execute(
        "INSERT INTO product_identifiers (product_id, kind, value, season_id)"
        " VALUES (%s, 'style_name', %s, %s) ON CONFLICT DO NOTHING",
        (row["product_id"], old_t, row["season_id"]))


def style_name_history(style_id: int) -> list[dict]:
    """Every recorded rename for this style, newest first."""
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT scope, old_value, new_value, changed_at
                  FROM name_history WHERE style_id = %s
                 ORDER BY changed_at DESC, id DESC
            """, (style_id,))
            return [dict(r) for r in cur.fetchall()]


def _ensure_product(cur, style_id: int) -> None:
    """Give a style a product if it has none, reusing one with the same name.

    Case- and whitespace-insensitive, matching link_products.py — `Maui V` and
    `MAUI V ` are the same garment, and two products for one garment is the
    thing this whole table exists to prevent.

    The name is also recorded in product_identifiers, because that is what a
    sales feed looks up: sales arrive under whatever the source calls it.
    """
    cur.execute("SELECT style_name, season_id, product_id FROM styles WHERE id = %s",
                (style_id,))
    row = cur.fetchone()
    if not row or row["product_id"] is not None:
        return
    name = _clean(row["style_name"])
    if not name:
        return

    cur.execute(
        "SELECT id FROM products"
        " WHERE upper(btrim(display_name)) = upper(btrim(%s)) LIMIT 1", (name,))
    found = cur.fetchone()
    if found:
        product_id = found["id"]
    else:
        cur.execute(
            "INSERT INTO products (display_name, first_season_id)"
            " VALUES (%s, %s) RETURNING id", (name, row["season_id"]))
        product_id = cur.fetchone()["id"]

    cur.execute("UPDATE styles SET product_id = %s WHERE id = %s",
                (product_id, style_id))
    cur.execute(
        "INSERT INTO product_identifiers (product_id, kind, value, season_id)"
        " VALUES (%s, 'style_name', %s, %s) ON CONFLICT DO NOTHING",
        (product_id, name, row["season_id"]))


def unlink_style(style_id: int) -> None:
    """Split a style back out onto a product of its own."""
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                SELECT s.style_name, s.season_id FROM styles s WHERE s.id = %s
            """, (style_id,))
            row = cur.fetchone()
            if not row:
                raise LookupError("Style not found")
            cur.execute("""
                INSERT INTO products (display_name, first_season_id)
                VALUES (%s, %s) RETURNING id
            """, (row["style_name"], row["season_id"]))
            new_id = cur.fetchone()["id"]
            cur.execute("UPDATE styles SET product_id = %s WHERE id = %s",
                        (new_id, style_id))


# -------------------------------------------------------------------- write
def _write_operations(cur, style_id: int, rows) -> int:
    """Replace a style's operation minutes with these. Returns rows stored.

    A row is stored only where this style differs from the season standard,
    or uses an operation that is not standard. Blank means "use the
    standard"; 0 means "not used on this style". A code the operations table
    does not know is skipped — which is how four seasons imported before
    seed_s27 created the codes arrived with none (backfill_operations.py).

    Those are the TARGET minutes, and what the costing reads. A row may also
    carry `actual_minutes`, what the operation took when it was timed (11 Dec
    2026). That is written to a table of its own and is not counted in what
    this returns: see `_write_actuals`.
    """
    # An operation costed as money rather than minutes (style_operations.
    # price_idr, from the IM loader) is not in the editor: keep it.
    cur.execute("SELECT operation_id, price_idr FROM style_operations"
                " WHERE style_id = %s AND colorway_id IS NULL AND price_idr IS NOT NULL",
                (style_id,))
    money = {r["operation_id"]: r["price_idr"] for r in cur.fetchall()}
    cur.execute("DELETE FROM style_operations WHERE style_id = %s", (style_id,))
    cur.execute("SELECT id, code, default_minutes, applies_by_default"
                " FROM operations")
    ops = {r["code"]: r for r in cur.fetchall()}
    stored = 0
    for row in rows or []:
        op = ops.get((row.get("code") or "").strip())
        if not op:
            continue
        mins = _num(row.get("minutes"))
        if mins is None:
            continue
        standard = op["default_minutes"] if op["applies_by_default"] else None
        if standard is not None and mins == standard and op["id"] not in money:
            continue          # same as the standard — nothing to store
        cur.execute(
            "INSERT INTO style_operations (style_id, operation_id, minutes, price_idr)"
            " VALUES (%s,%s,%s,%s)", (style_id, op["id"], mins, money.pop(op["id"], None)))
        stored += 1
    for op_id, price in money.items():
        cur.execute(
            "INSERT INTO style_operations (style_id, operation_id, price_idr)"
            " VALUES (%s,%s,%s)", (style_id, op_id, price))
        stored += 1
    _write_actuals(cur, style_id, rows, ops)
    return stored


def _write_actuals(cur, style_id: int, rows, ops: dict) -> None:
    """The minutes each operation actually took, from the same rows.

    Row by row, and only where the row SAYS something about it. The targets
    above are replaced as a list — every row of the style is deleted and the
    ones that differ from the standard are written back — because a row left
    out there means "the standard". Here a row left out means nothing at all,
    and neither does a row with no `actual_minutes` key: a screen left open
    since before the column existed, and the IM backfill that sends a code
    and its minutes, must not wipe what a time test recorded.

    Blank takes the figure away: not timed. 0 is kept, as a figure.
    """
    for row in rows or []:
        if not isinstance(row, dict) or "actual_minutes" not in row:
            continue
        op = ops.get((row.get("code") or "").strip())
        if not op:
            continue
        actual = _num(row.get("actual_minutes"))
        if actual is None:
            cur.execute(
                "DELETE FROM style_operation_actuals"
                " WHERE style_id = %s AND operation_id = %s", (style_id, op["id"]))
            continue
        cur.execute("""
            INSERT INTO style_operation_actuals (style_id, operation_id, minutes)
            VALUES (%s, %s, %s)
            ON CONFLICT (style_id, operation_id) DO UPDATE SET minutes = EXCLUDED.minutes
        """, (style_id, op["id"], actual))


def set_style_operations(style_id: int, rows) -> int:
    """Write only a style's operation minutes — its sizes, colourways and
    prices are not read or touched, which a whole-style PUT cannot promise."""
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT 1 FROM styles WHERE id = %s", (style_id,))
            if not cur.fetchone():
                raise LookupError("Style not found")
            stored = _write_operations(cur, style_id, rows)
            cur.execute("UPDATE styles SET updated_at = now() WHERE id = %s",
                        (style_id,))
            return stored


def _material_id(cur, name, season_id):
    """The yarn a style is costed with, by name, at its own season's price.

    The IM loader keeps one row per yarn per season, because the price
    moves (COTTON ACRYLIC: 192,090 IDR/kg in S25 and F25, 198,493 from S26).
    This used to call get_or_create with the season as `extra` rather than
    `scope`, so the name matched the first row of any season — and every
    save re-priced an F27 style's yarn at S25's rate.

    The season's own row first. A season that has none borrows the newest
    priced row of the same yarn rather than starting a priceless one; a
    name nobody has used yet is created in the style's season.
    """
    name = _clean(name)
    if not name:
        return None
    cur.execute(
        """SELECT m.id FROM materials m LEFT JOIN seasons se ON se.id = m.season_id
            WHERE lower(btrim(m.name)) = lower(btrim(%s))
            ORDER BY (m.season_id IS NOT DISTINCT FROM %s) DESC,
                     (m.price_idr IS NOT NULL) DESC,
                     se.year_yy DESC NULLS LAST, se.season_type ASC, m.id DESC
            LIMIT 1""", (name, season_id))
    row = cur.fetchone()
    if row:
        return row["id"]
    return get_or_create(cur, "materials", "name", name,
                         scope={"season_id": season_id} if season_id else None)


# The sizes a style is made in, and what each is graded from S/M by: weight
# times the first, pieces per box plus the second. grading.js holds the same
# numbers for the browser, and the test suite fails if the two drift. X/S has
# no weight factor here because it is the style's own (xs_weight_factor).
SIZE_GRADES = {
    "X/S": (None, 2),
    "S/M": (1, 0),
    "M/L": (1.1, -2),
    "X/L": (1.21, -4),
}


def _stored_sizes(cur, style_id: int) -> set:
    cur.execute("SELECT z.code FROM style_sizes ss JOIN sizes z ON z.id = ss.size_id"
                " WHERE ss.style_id = %s", (style_id,))
    return {r["code"] for r in cur.fetchall()}


def _assign_sizes(cur, style_id: int) -> None:
    """Give a style the sizes its X/L box says, and take X/L off if it is unticked.

    Asked for on 14 Dec 2026, with a style on the IM Sheet that had a row
    per colour and no size on any: "when a new style is added, does it now
    automatically assign it's size? because I do want it auotmatically
    assign. and X/L only exist when the checkbox is ticked".

    It did not. The style page sends all four for a new style, but sizes
    are the sections' and come out of an operator's save
    (auth.strip_sections), and the Matrix's own add form never sent any. So
    it is done here, behind every door a style is made through, rather than
    asked of each of them.

    X/S, S/M and M/L always; X/L only while `no_xl` is false. A size that is
    already there is not touched. One that is added is graded from S/M when
    S/M has figures, the way the style page grades it, and is blank when it
    does not. The distribution and pricing weights are left for the costing
    to work out, as they are for a weight typed by hand.
    """
    cur.execute("SELECT no_xl, xs_weight_factor FROM styles WHERE id = %s", (style_id,))
    style = cur.fetchone()
    if style["no_xl"]:
        cur.execute("DELETE FROM style_sizes ss USING sizes z WHERE z.id = ss.size_id"
                    " AND ss.style_id = %s AND z.code = 'X/L'", (style_id,))
    for code, (grade, pcs) in SIZE_GRADES.items():
        if code == "X/L" and style["no_xl"]:
            continue
        cur.execute(
            """
            INSERT INTO style_sizes (style_id, size_id, pre_component_wt_kg,
                                     finished_wt_kg, pcs_per_box)
            SELECT %(style)s, z.id, round(sm.pre_component_wt_kg * %(grade)s::numeric, 5),
                   round(sm.finished_wt_kg * %(grade)s::numeric, 5),
                   -- not a bare GREATEST: it skips a NULL, and one piece a
                   -- box would be written where nothing is known
                   CASE WHEN sm.pcs_per_box IS NOT NULL
                        THEN GREATEST(1, sm.pcs_per_box + %(pcs)s::int) END
              FROM sizes z
              LEFT JOIN (SELECT ss.* FROM style_sizes ss JOIN sizes x ON x.id = ss.size_id
                          WHERE ss.style_id = %(style)s AND x.code = 'S/M') sm ON true
             WHERE z.id = %(size)s
            ON CONFLICT (style_id, size_id) DO NOTHING
            """,
            {"style": style_id, "size": get_or_create(cur, "sizes", "code", code),
             "grade": style["xs_weight_factor"] if grade is None else grade, "pcs": pcs})


def save_style(payload: dict, style_id: int | None = None,
               keep_yarns: bool = False) -> int:
    """Create or replace a style and all its children, in one transaction."""
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            return write_style(cur, payload, style_id, keep_yarns)


def write_style(cur, payload: dict, style_id: int | None = None,
                keep_yarns: bool = False) -> int:
    """save_style's writes, on a cursor whose transaction the caller owns.

    The costing preview (costing.preview) runs this and rolls back, so the
    figures it shows are the ones a save would leave, by the same code.

    `keep_yarns` is for a save from an account that names colours and does
    not enter their yarn lines — the operator's, since 10 Dec 2026. Every
    colour then comes out of the save with the lines it went in with,
    whatever the payload says about them. See the colourway loop below.
    """
    season_id = _season_id(cur, payload.get("season"))
    collection_id = get_or_create(
        cur, "collections", "name", payload.get("collection"),
        scope={"season_id": season_id},
    ) if _clean(payload.get("collection")) else None

    # A key the client did not send is left alone: on insert the column
    # default applies, on update the stored value stays. Writing NULL
    # for an absent key would override `status` and the sell flags,
    # which carry NOT NULL defaults.
    values = {}
    for col in FLAT:
        key = UNALIAS.get(col, col)
        if key not in payload or col in BOX:
            continue
        raw = payload[key]
        if col in NUMERIC:
            values[col] = _num(raw)
        elif col in INTEGER:
            values[col] = _int(raw)
        elif col in ("sell_sy", "sell_000"):
            values[col] = bool(raw)
        elif col == "no_xl":
            # NOT NULL with a default: a blank from a form is "no
            # note", and the string "false" must not read as true.
            values[col] = _flag(raw)
        elif col == "similar_style_past":
            values[col] = similar_list(raw)
        elif col == "other_tags":
            values[col] = tag_list(raw)
        else:
            values[col] = _clean(raw)
    # The content code decides the duty category, and with it every
    # duty and landed figure (schema.md §2.3): follow_duty, below, once the
    # row is written.
    #
    # A code `content_codes` has not seen is LEARNED, not dropped — asked
    # for on 10 Dec 2026. Until then an unknown code was written as NULL,
    # and the table has no rows, so the Content cell could not be typed in
    # at all and no style in the book had a whole SKU. Kept in upper case:
    # it is how the book writes them, and it is the spelling the seed's
    # ON CONFLICT (code) will meet when the real list is loaded.
    #
    # The costing preview runs this and rolls back, so a code half typed
    # is not learned — only one that was saved.
    if "content_code" in payload:
        code = _clean(payload.get("content_code"))
        values["content_code_id"] = (
            get_or_create(cur, "content_codes", "code", code.upper())
            if code else None)
    # The yarn price drives material cost, and with it landed and margin.
    if "material" in payload:
        values["material_id"] = _material_id(cur, payload.get("material"), season_id)
    is_new = style_id is None
    # These four were written on EVERY save, whatever the payload held —
    # which broke the contract the FLAT loop above keeps, that a key the
    # client did not send is left alone. A save that omitted them blanked
    # the season, dropped the collection, marked the style a draft and was
    # refused for having no name.
    #
    # Nothing omitted them until 9 Dec 2026, when `strip_panel` started
    # taking the style's own fields out of an editor's save. The first
    # editor save after that would have emptied the season off the style it
    # was only trying to enter a measurement on.
    #
    # A creation still needs all of them: there is no stored value to leave
    # alone, and the columns behind three of the four are NOT NULL.
    if is_new or "season" in payload:
        values["season_id"] = season_id
    if is_new or "collection" in payload:
        values["collection_id"] = collection_id
    if is_new or "status" in payload:
        values["status"] = _clean(payload.get("status")) or "draft"
    if is_new and not values.get("style_name"):
        raise ValueError("Style name is required")
    if is_new:
        values.update(BOX)
    if style_id and values.get("style_name"):
        # Read before the UPDATE below overwrites it — afterwards the
        # old spelling is gone and there is nothing to record.
        cur.execute("SELECT style_name FROM styles WHERE id = %s", (style_id,))
        was = cur.fetchone()
        if was:
            _record_rename(cur, style_id, "style",
                           was["style_name"], values["style_name"])
    # The X/L box and the sizes as they stand before this save, for the
    # sizes' turn below.
    was_no_xl, had_xl = None, False
    # And what its duty category was read off, for the same reason.
    was_basis = duty_basis(cur, style_id) if style_id else None
    if style_id:
        cur.execute("SELECT no_xl FROM styles WHERE id = %s", (style_id,))
        stored = cur.fetchone()
        was_no_xl = stored["no_xl"] if stored else None
        had_xl = "X/L" in _stored_sizes(cur, style_id)
    if style_id:
        # Each with its own comma: a save of a list alone (the colours, the
        # sizes) has no column of the style to write, and must still run.
        sets = "".join(f"{k} = %s, " for k in values)
        cur.execute(
            f"UPDATE styles SET {sets}updated_at = now(), version = version + 1 "
            "WHERE id = %s RETURNING id",
            [*values.values(), style_id],
        )
        if not cur.fetchone():
            raise LookupError("Style not found")
    else:
        cols = ", ".join(values)
        ph = ", ".join(["%s"] * len(values))
        cur.execute(
            f"INSERT INTO styles ({cols}) VALUES ({ph}) RETURNING id",
            list(values.values()),
        )
        style_id = cur.fetchone()["id"]

    follow_duty(cur, style_id, was_basis)

    # Every style needs a product, from the moment it exists.
    #
    # Products used to be handed out only by scripts/link_products.py,
    # run by hand after a workbook import — so a style created in the
    # app never got one, and a style with no product cannot be linked
    # to another season ("Both styles need a product first"), shows no
    # related seasons, and is invisible to sales matching, which joins
    # on the product. The app could create styles it could never
    # finish.
    #
    # Matched on the name the same way the script does, so creating
    # F27's MAUI V CHUNKY COTTON where F26 already has one joins them
    # without anybody pressing Link.
    # The channel follows the tick boxes whenever they are written,
    # so the editor's read-only display cannot be contradicted by
    # anything that reaches this function another way.
    if "sell_sy" in values or "sell_000" in values:
        _derive_channel(cur, style_id)

    _ensure_product(cur, style_id)
    if is_new:
        # A style that has just been created has no picture of it, so it
        # needs one. NEED NEW PHOTO is the photographer's list, and a new
        # style belongs on that list from the moment it exists rather than
        # from the moment somebody remembers to press Mark.
        #
        # Only on creation, and only when the creating save did not bring
        # a flag or a picture of its own. Re-running it on every save would
        # put a style back on the list every time anyone corrected a typo,
        # and clearing the flag is a decision somebody made on the editor
        # or the Matrix — a save must not undo it.
        #
        # A season copy does not come through here: scripts/import copies a
        # style with its own INSERT, and needs_photo is in _IMPORT_SKIP, so
        # a copy still starts false.
        if "needs_photo" not in values and not values.get("photo_url"):
            cur.execute(
                "UPDATE styles SET needs_photo = true WHERE id = %s",
                (style_id,))
        if payload.get("matrix_parked"):
            # Created into the tray: no position yet, and it must not
            # be numbered or it would be on the sheet as well.
            cur.execute(
                "UPDATE styles SET matrix_parked = true,"
                " matrix_order = NULL WHERE id = %s", (style_id,))
        else:
            # Last on the sheet, not wherever its name happens to fall.
            # Only on creation: re-running this on every save would
            # shove a style to the end of its collection each time
            # anyone corrected a typo on it.
            _append_to_matrix_order(cur, style_id)

    # Children are replaced, not diffed (flow.md §3).
    #
    # Which means anything on a colourway that the editor does not
    # send would be destroyed by a save. Some of it is set elsewhere
    # entirely — the pen colour comes from the Matrix screen — so the
    # editor legitimately knows nothing about it and cannot send it
    # back. Kept here across the rewrite, keyed by the colourway name,
    # which is unique per style.
    #
    # subbed_to_colorway_id is deliberately not kept: it points at a
    # row id that this rewrite destroys, so restoring it would either
    # dangle or fail the constraint.
    cur.execute("""
        SELECT ws_tag_color, mark, highlight, zone,
               product_colorway_id, whs_channel, photo_url,
               needs_photo, shoot,
               reps_color, color_sequence, sell_restriction,
               subbed_on, sub_reason
          FROM style_colorways WHERE style_id = %s
    """, (style_id,))
    kept = {r["ws_tag_color"]: dict(r) for r in cur.fetchall()}

    # WHICH stored colour a row of the save was, when it has been renamed.
    #
    # Asked for on 10 Dec 2026, by way of "operator can edit colorway
    # name" in the BOM section. Until then a rename made there was, to this
    # function, one colour removed and another added: `kept` is keyed by
    # the name, the new name is not in it, and so the colour came back
    # from one Save without its photograph, its pen, its band and its
    # channel — and with no rename recorded, so every link made to it by
    # hand was orphaned. Run against a real style and rolled back, a
    # sample colour with a photo came back as a main colour with none.
    #
    # The form now sends `was`: the name the row was loaded under. It is
    # honoured only where it is unmistakably a rename — the old name is a
    # stored colour, the new one is not, no other row of this save is
    # still called the old name, and no other row has claimed it. Anything
    # else is read by name, exactly as before. A client that sends no
    # `was` is read exactly as before too.
    sent = [c for c in (payload.get("colorways") or []) if isinstance(c, dict)]
    # A numbered colour is its base colour (_unnumbered): a page left open
    # since before the merge still sends BLUSH CHAMPAGNE 2 beside BLUSH
    # CHAMPAGNE, and must not bring it back.
    if "colorways" in payload:
        names = {_clean(c.get("name")) for c in sent}
        rows = []
        for c in sent:
            name = _clean(c.get("name"))
            base = _unnumbered(name) if name else name
            if name and base != name:
                if base in names:
                    continue
                names.add(base)
                c = {**c, "name": base}
            rows.append(c)
        payload = {**payload, "colorways": rows}
        sent = rows
    sent_names = {_clean(c.get("name")) for c in sent}
    claimed: set = set()

    def renamed_from(cw: dict, name: str) -> str | None:
        was = _clean(cw.get("was"))
        if (not was or was == name or was not in kept or name in kept
                or was in sent_names or was in claimed):
            return None
        claimed.add(was)
        return was

    # The yarn lines as they are stored, for a save that may not change
    # them (`keep_yarns`). Read before the colours are cleared: they hang
    # off the rows that are about to go.
    yarns_of: dict = {}
    if keep_yarns and "colorways" in payload:
        cur.execute("""
            SELECT cw.ws_tag_color, cy.slot, cy.yarn_color_id, cy.percent,
                   cy.ends, cy.component
              FROM colorway_yarns cy
              JOIN style_colorways cw ON cw.id = cy.colorway_id
             WHERE cw.style_id = %s
             ORDER BY cy.slot
        """, (style_id,))
        for r in cur.fetchall():
            yarns_of.setdefault(r["ws_tag_color"], []).append(r)

    # The weights costing reads that the editor does not show
    # (pre-component, distribution, pricing: IM loader) stay as they were.
    cur.execute("""
        SELECT size_id, pre_component_wt_kg, distribution_wt_kg, pricing_wt_kg
          FROM style_sizes WHERE style_id = %s
    """, (style_id,))
    weights = {r["size_id"]: r for r in cur.fetchall()}

    # Each of these is cleared and written again from the payload, so the
    # key being ABSENT has to mean "leave this table alone" rather than
    # "empty it". It is how `operations` has always been handled two
    # hundred lines down (`if "operations" in payload`), and it is what the
    # carry-forward of photo_url and needs_photo above is for: a client
    # that does not know about a thing must not destroy it.
    #
    # Not hypothetical. auth.strip_sections takes `sizes` and
    # `measurements` out of an operator's save, because those belong to the
    # editor's sections — and before this guard that save emptied both
    # tables for the style instead of leaving them as they were.
    #
    # An empty LIST still clears, which is how the last colourway or the
    # last size is removed. Absent and empty are different answers.
    if "sizes" in payload:
        cur.execute("DELETE FROM style_sizes WHERE style_id = %s", (style_id,))
    if "measurements" in payload:
        cur.execute("DELETE FROM style_measurements WHERE style_id = %s",
                    (style_id,))
    if "colorways" in payload:
        cur.execute("DELETE FROM style_colorways WHERE style_id = %s",
                    (style_id,))

    for row in payload.get("sizes") or []:
        size_id = get_or_create(cur, "sizes", "code", row.get("size"))
        if size_id:
            w = weights.get(size_id) or {}
            pre = w.get("pre_component_wt_kg")
            dist, pricing = w.get("distribution_wt_kg"), w.get("pricing_wt_kg")
            # The pre-component weight is what the costing weighs the
            # yarn on (the Costing input card). A client that does not
            # send it leaves it as it was. A new one drops the
            # distribution and pricing weights the IM worked out from
            # the old one: kept, they would win over it in
            # v_style_costing and the new weight would cost nothing.
            if "pre_wt_kg" in row:
                typed = _num(row.get("pre_wt_kg"))
                if typed != pre:
                    pre, dist, pricing = typed, None, None
            cur.execute(
                "INSERT INTO style_sizes (style_id, size_id, finished_wt_kg,"
                " pcs_per_box, pre_component_wt_kg, distribution_wt_kg, pricing_wt_kg)"
                " VALUES (%s,%s,%s,%s,%s,%s,%s)",
                (style_id, size_id, _num(row.get("weight_kg")),
                 # per size, falling back to the style-level figure
                 _int(row.get("pcs_per_box")) or values.get("pcs_per_box"),
                 pre, dist, pricing),
            )

    # A new style is given its sizes, and so is one whose X/L box has just
    # been ticked or unticked (14 Dec 2026, _assign_sizes).
    #
    # Otherwise X/L stays as it was, whatever the list above said about it.
    # The box is the operator's and the size list is the checker's, so a
    # checker's page opened before the box was changed sends the old list —
    # which would put an unticked X/L back, or take a ticked one away.
    now_no_xl = values.get("no_xl", was_no_xl)
    if is_new or now_no_xl != was_no_xl or (
            "sizes" in payload and not now_no_xl and had_xl
            and "X/L" not in _stored_sizes(cur, style_id)):
        _assign_sizes(cur, style_id)
    elif now_no_xl and not had_xl:
        cur.execute("DELETE FROM style_sizes ss USING sizes z WHERE z.id = ss.size_id"
                    " AND ss.style_id = %s AND z.code = 'X/L'", (style_id,))

    for order, cw in enumerate(payload.get("colorways") or []):
        name = _clean(cw.get("name"))
        if not name:
            continue
        cur.execute(
            "INSERT INTO style_colorways (style_id, ws_tag_color, sort_order)"
            " VALUES (%s,%s,%s) RETURNING id",
            (style_id, name, order),
        )
        cw_id = cur.fetchone()["id"]
        # Put back what the editor never had — from the colour this row
        # was, which is the one of the same name unless it was renamed.
        was = renamed_from(cw, name)
        prior = kept.get(was or name)
        if was:
            # The same record the Matrix's own rename leaves
            # (rename_colorway): the history, the hand-made links and the
            # check on the yarn lines all follow the colour to its new name.
            _record_rename(cur, style_id, "colorway", was, name)
        # The channel IS the editor's now, but only when it sent one.
        # A client that does not know the field must not blank it,
        # so the key being absent means "leave it alone" while an
        # empty string means "nobody has said", which is a real
        # answer and different from BOTH.
        if "whs_channel" in cw:
            channel = _clean(cw.get("whs_channel")) or None
            if channel and channel not in WHS_CHANNELS:
                raise ValueError(
                    f"{channel!r} is not a sales channel"
                    f" — expected one of {', '.join(WHS_CHANNELS)}")
        else:
            channel = prior["whs_channel"] if prior else None
        if prior:
            # photo_url is carried, never taken from the payload: it
            # is set by the upload route, the editor has no field for
            # it, and a save that read it from the form would blank
            # every colourway photo the moment an older client saved.
            #
            # needs_photo is carried for the same reason: the editor
            # raises it with its own request, the way the Matrix
            # raises the style's, and it is not in the form. Without
            # this line, saving a style would clear every colour's
            # flag — the one bug this whole `kept` map exists for.
            #
            # So is `zone`, and it was MISSING until 5 Dec 2026: the
            # band was read into `kept` and then never written back,
            # so the INSERT above took the column default and every
            # save in the editor flattened all three bands into
            # 'main'. A style with a sample colour and an SY list
            # came back from one Save with neither, and the Matrix
            # card lost its rules. Nothing in the editor shows the
            # band, which is why it went unnoticed.
            cur.execute("""
                UPDATE style_colorways
                   SET mark = %s, highlight = %s, product_colorway_id = %s,
                       whs_channel = %s, photo_url = %s,
                       needs_photo = %s, zone = %s, reps_color = %s,
                       color_sequence = %s, sell_restriction = %s,
                       subbed_on = %s, sub_reason = %s, shoot = %s
                 WHERE id = %s
            """, (prior["mark"], prior["highlight"], prior["product_colorway_id"],
                  channel, prior["photo_url"], prior["needs_photo"],
                  prior["zone"], prior["reps_color"],
                  prior["color_sequence"], prior["sell_restriction"],
                  prior["subbed_on"], prior["sub_reason"],
                  # How it is to be photographed: the Shoot Matrix's.
                  Jsonb(prior["shoot"]), cw_id))
        elif channel:
            # A colour added in this same save has no prior row to
            # carry anything over from, and would otherwise lose the
            # channel it was given on the way in.
            cur.execute(
                "UPDATE style_colorways SET whs_channel = %s WHERE id = %s",
                (channel, cw_id))
        # A save that names colours and does not enter yarn lines: the
        # colour keeps the lines it had, copied as they are stored, and a
        # colour that is new in this save has none. The payload's own
        # `bom` is not read at all — which also means an operator's screen
        # left open while the yarn was being entered cannot save the lines
        # back as they were an hour ago.
        #
        # Only for a row that says which colour it was, or one that is a
        # stored colour by name. A new name from a client that sends no
        # `was` is passed through as it always was: it may be a rename
        # this function cannot see, and taking its lines away would lose
        # them.
        if keep_yarns and (prior is not None or "was" in cw):
            for line in yarns_of.get(was or name, []):
                cur.execute(
                    "INSERT INTO colorway_yarns (colorway_id, slot, yarn_color_id,"
                    " percent, ends, component) VALUES (%s,%s,%s,%s,%s,%s)",
                    (cw_id, line["slot"], line["yarn_color_id"],
                     line["percent"], line["ends"], line["component"]))
            continue
        for slot, line in enumerate(cw.get("bom") or [], start=1):
            yarn = _clean(line.get("yarn"))
            if not yarn:
                continue
            if slot > BOM_SLOTS:
                break
            yarn_id = get_or_create(cur, "yarn_colors", "name", yarn)
            part = _clean(line.get("component"))
            if part:
                part = part.lower()
                if part not in GARMENT_PARTS:
                    raise ValueError(
                        f"{part!r} is not a part of the garment"
                        f" — expected one of {', '.join(GARMENT_PARTS)}")
            cur.execute(
                "INSERT INTO colorway_yarns (colorway_id, slot, yarn_color_id,"
                " percent, ends, component) VALUES (%s,%s,%s,%s,%s,%s)",
                (cw_id, slot, yarn_id, _num(line.get("percent")),
                 _num(line.get("ends")), part),
            )

    # Resolve "sub to" once every colourway exists, by name within
    # this style. A colourway cannot be subbed to itself.
    cur.execute(
        "SELECT id, ws_tag_color FROM style_colorways WHERE style_id = %s",
        (style_id,))
    by_name = {r["ws_tag_color"].strip().lower(): r["id"] for r in cur.fetchall()}
    for cw in payload.get("colorways") or []:
        name = _clean(cw.get("name"))
        target = _clean(cw.get("sub_to"))
        if not name:
            continue
        src = by_name.get(name.strip().lower())
        dst = by_name.get(target.strip().lower()) if target else None
        if src and (dst or cw.get("sub_reason") or cw.get("subbed_on")):
            cur.execute(
                "UPDATE style_colorways SET subbed_to_colorway_id = %s,"
                " subbed_on = %s, sub_reason = %s WHERE id = %s",
                (dst if dst != src else None,
                 cw.get("subbed_on") or None,
                 _clean(cw.get("sub_reason")), src))

    if "operations" in payload:
        _write_operations(cur, style_id, payload.get("operations"))

    for m in payload.get("measurements") or []:
        point = _clean(m.get("pom"))
        size_id = get_or_create(cur, "sizes", "code", m.get("size"))
        if point and size_id:
            cur.execute(
                "INSERT INTO style_measurements (style_id, size_id, point,"
                " value_cm) VALUES (%s,%s,%s,%s)"
                " ON CONFLICT (style_id, size_id, point) DO UPDATE"
                " SET value_cm = EXCLUDED.value_cm",
                (style_id, size_id, point, _num(m.get("value_cm"))),
            )
    return style_id


# Everything that goes when a style does. Nine tables cascade off styles, so
# a delete is never only a row — and the counts are what make a confirmation
# worth reading rather than a reflex to click through.
_STYLE_CHILDREN = [
    ("colourways", "SELECT count(*) FROM style_colorways WHERE style_id = %s"),
    ("sizes", "SELECT count(*) FROM style_sizes WHERE style_id = %s"),
    ("sales rows", "SELECT count(*) FROM style_sales WHERE style_id = %s"),
    ("checklist ticks", "SELECT count(*) FROM style_steps WHERE style_id = %s"),
    ("operations", "SELECT count(*) FROM style_operations WHERE style_id = %s"),
    ("timed operations",
     "SELECT count(*) FROM style_operation_actuals WHERE style_id = %s"),
    ("measurements", "SELECT count(*) FROM style_measurements WHERE style_id = %s"),
    ("trims", "SELECT count(*) FROM style_trims WHERE style_id = %s"),
    ("market prices", "SELECT count(*) FROM style_market_prices WHERE style_id = %s"),
    # Not a child table, but it goes the same way: the yarn lines hang off the
    # colourways, which hang off the style.
    ("yarn lines",
     "SELECT count(*) FROM colorway_yarns cy"
     " JOIN style_colorways cw ON cw.id = cy.colorway_id WHERE cw.style_id = %s"),
]


def _style_snapshot(cur, style_id: int) -> dict:
    """{table: [rows]} of a style and all that a delete takes with it.

    The tables are asked of the database, not listed here: whatever cascades
    off a style, or off one of its colourways, goes with it, and a table
    added next month must be in the copy without anybody remembering to.
    """
    cur.execute("""
        SELECT c.conrelid::regclass::text AS child, a.attname AS col,
               c.confrelid = 'styles'::regclass AS of_style
          FROM pg_constraint c
          JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
         WHERE c.contype = 'f' AND c.confdeltype = 'c'
           AND c.confrelid IN ('styles'::regclass, 'style_colorways'::regclass)
         ORDER BY 1, 2""")
    wheres: dict = {"styles": ["t.id = %(id)s"]}
    for r in cur.fetchall():
        wheres.setdefault(r["child"], []).append(
            f't."{r["col"]}" = %(id)s' if r["of_style"] else
            f't."{r["col"]}" IN (SELECT id FROM style_colorways WHERE style_id = %(id)s)')
    out = {}
    for table, tests in wheres.items():
        cur.execute(f"SELECT jsonb_agg(to_jsonb(t)) AS rows FROM {table} t"
                    f" WHERE {' OR '.join(tests)}", {"id": style_id})
        rows = cur.fetchone()["rows"]
        if rows:
            out[table] = rows
    # A spec sheet stays when its style goes and forgets whose it was, so
    # which ones they were is kept here for restore_style.
    cur.execute("SELECT jsonb_agg(jsonb_build_object('id', id)) AS rows"
                "  FROM spec_sheets WHERE style_id = %s", (style_id,))
    rows = cur.fetchone()["rows"]
    if rows:
        out["spec_sheets"] = rows
    return out


def deleted_styles(season: str) -> list[dict]:
    """The styles deleted from a season, the latest first (CXL)."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT d.id, d.style_name AS name, d.collection,
                   d.photo_url AS image_path, d.deleted_at, d.deleted_by,
                   coalesce(upper(d.collection), '') <> ALL(%s) AS restorable,
                   ARRAY(SELECT c ->> 'ws_tag_color'
                           FROM jsonb_array_elements(
                                  coalesce(d.data -> 'style_colorways', '[]')) c
                          ORDER BY (c ->> 'sort_order')::int, (c ->> 'id')::bigint
                        ) AS colorways
              FROM deleted_styles d
             WHERE d.season = %s
             ORDER BY d.deleted_at DESC, d.id DESC""",
                    (list(GONE_COLLECTIONS), _clean(season)))
        return [dict(r) for r in cur.fetchall()]


# Removed for good on 30 Dec 2026: they were never collections. A style
# deleted with them stays readable in CXL, and is not put back into one.
GONE_COLLECTIONS = ("YR", "SALE")


def restore_style(deleted_id: int, by: str | None = None) -> dict | None:
    """Put a style in CXL back on its sheet, with all that went with it.

    Asked for on 31 Dec 2026: "when we deleted a style, we will have it in
    trashbin that we can restore it again". It gets its own id back, so its
    edit history and the time testing tablet still find it, and its own
    place in the order. None when CXL has no such row.

    What it pointed at can be gone by now. Its collection is made again by
    name; any other reference is left empty, and a row that cannot do
    without it (a plan that was deleted) stays behind. `left_behind` counts
    those.
    """
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT * FROM deleted_styles WHERE id = %s FOR UPDATE",
                        (deleted_id,))
            was = cur.fetchone()
            if not was:
                return None
            name, collection, season = was["style_name"], was["collection"], was["season"]
            if (collection or "").upper() in GONE_COLLECTIONS:
                raise ValueError(f"{collection} is not a collection any more, so {name}"
                                 " cannot be restored.")
            cur.execute("SELECT id FROM seasons WHERE code = %s", (season,))
            in_season = cur.fetchone()
            if not in_season:
                raise ValueError(f"There is no season {season} any more, so {name}"
                                 " cannot be restored.")
            collection_id = get_or_create(
                cur, "collections", "name", collection,
                scope={"season_id": in_season["id"]}) if collection else None
            cur.execute("SELECT 1 FROM styles WHERE id = %s OR (season_id = %s"
                        " AND collection_id IS NOT DISTINCT FROM %s"
                        " AND upper(btrim(style_name)) = upper(btrim(%s))) LIMIT 1",
                        (was["style_id"], in_season["id"], collection_id, name))
            if cur.fetchone():
                raise ValueError(f"{name} is in {collection or season} already,"
                                 " so it was not restored.")

            data = dict(was["data"])
            style = {**data.pop("styles")[0], "season_id": in_season["id"],
                     "collection_id": collection_id}
            sheets = data.pop("spec_sheets", None) or []
            # The style, its colours, then what hangs off either.
            _put_back(cur, "styles", [style])
            _put_back(cur, "style_colorways", data.pop("style_colorways", []))
            left = sum(len(rows) - _put_back(cur, table, rows)
                       for table, rows in data.items())
            # These outlive the style, and only lost their link to it.
            cur.execute("UPDATE spec_sheets SET style_id = %s"
                        " WHERE style_id IS NULL AND id = ANY(%s)",
                        (was["style_id"], [r["id"] for r in sheets]))
            _ensure_product(cur, was["style_id"])
            cur.execute("DELETE FROM deleted_styles WHERE id = %s", (deleted_id,))
            cur.execute(
                "INSERT INTO style_changes (style_id, style_name, season, by, place, changes)"
                " VALUES (%s,%s,%s,%s,'CXL',%s)",
                (was["style_id"], name, season, by or None,
                 Jsonb([{"field": "Style", "was": "Deleted", "now": "Restored"}])))
            return {"id": was["style_id"], "name": name, "season": season,
                    "collection": collection, "left_behind": left}


def _put_back(cur, table: str, rows: list[dict]) -> int:
    """Write a copy's rows back into `table` as they were; how many went in.

    By the columns the table has today: one dropped since is skipped, one
    added since gets its default.
    """
    if not rows:
        return 0
    cur.execute("SELECT to_regclass(%s) IS NOT NULL AS there", (table,))
    if not cur.fetchone()["there"]:
        return 0
    cur.execute("SELECT attname FROM pg_attribute WHERE attrelid = %s::regclass"
                " AND attnum > 0 AND NOT attisdropped AND attgenerated = ''", (table,))
    has = {r["attname"] for r in cur.fetchall()}
    cur.execute("""
        SELECT a.attname AS col, a.attnotnull AS needed,
               c.confrelid::regclass::text AS parent, f.attname AS key
          FROM pg_constraint c
          JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
          JOIN pg_attribute f ON f.attrelid = c.confrelid AND f.attnum = c.confkey[1]
         WHERE c.contype = 'f' AND c.conrelid = %s::regclass
           AND c.confrelid <> c.conrelid""", (table,))
    links = [r for r in cur.fetchall() if r["col"] in has]
    done = 0
    for link in links:
        asked = [r[link["col"]] for r in rows if r.get(link["col"]) is not None]
        cur.execute(sql.SQL("SELECT {k}::text AS k FROM {t} WHERE {k}::text = ANY(%s)").format(
            k=sql.Identifier(link["key"]), t=sql.Identifier(link["parent"])),
                    ([str(v) for v in asked],))
        found = {r["k"] for r in cur.fetchall()}
        gone = lambda r: (r.get(link["col"]) is not None  # noqa: E731
                          and str(r[link["col"]]) not in found)
        rows = ([r for r in rows if not gone(r)] if link["needed"] else
                [{**r, link["col"]: None} if gone(r) else r for r in rows])
    # One statement for rows of the same shape: a colour may point at another
    # of the same style, whichever of them comes first.
    shapes: dict = {}
    for r in rows:
        shapes.setdefault(tuple(sorted(has & r.keys())), []).append(r)
    # The style and its colours come back whole or not at all. Of the rest, a
    # row whose place something else has taken since is left out.
    lenient = table not in ("styles", "style_colorways")
    for cols, same in shapes.items():
        names = sql.SQL(", ").join(map(sql.Identifier, cols))
        cur.execute(sql.SQL(
            "INSERT INTO {t} ({c}) OVERRIDING SYSTEM VALUE"
            " SELECT {c} FROM jsonb_populate_recordset(NULL::{t}, %s) {tail}").format(
                t=sql.Identifier(table), c=names,
                tail=sql.SQL("ON CONFLICT DO NOTHING" if lenient else "")),
                    (Jsonb(same),))
        done += cur.rowcount
    return done


def delete_style(style_id: int, by: str | None = None) -> dict | None:
    """Remove a style, keep a copy of it in CXL, and say what went with it.

    None when there was no such style, so the route can answer 404 rather
    than reporting a delete that did not happen.
    """
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            return _delete_into_cxl(cur, style_id, by)


def _delete_into_cxl(cur, style_id: int, by: str | None) -> dict | None:
    """delete_style's work, inside a transaction somebody else opened."""
    cur.execute("SELECT s.style_name, s.photo_url, se.code AS season,"
                "       c.name AS collection"
                "  FROM styles s JOIN seasons se ON se.id = s.season_id"
                "  LEFT JOIN collections c ON c.id = s.collection_id"
                " WHERE s.id = %s FOR UPDATE OF s", (style_id,))
    row = cur.fetchone()
    if not row:
        return None

    # Counted first: afterwards there is nothing left to count.
    removed = {}
    for label, sql in _STYLE_CHILDREN:
        cur.execute(sql, (style_id,))
        n = cur.fetchone()["count"]
        if n:
            removed[label] = n

    # In the same transaction: a delete that is refused, a locked
    # style's, leaves nothing in CXL.
    cur.execute(
        "INSERT INTO deleted_styles (style_id, season, collection,"
        " style_name, photo_url, deleted_by, data)"
        " VALUES (%s,%s,%s,%s,%s,%s,%s)",
        (style_id, row["season"], row["collection"], row["style_name"],
         row["photo_url"], by, Jsonb(_style_snapshot(cur, style_id))))
    cur.execute("DELETE FROM styles WHERE id = %s", (style_id,))
    return {"name": row["style_name"], "removed": removed}


def picked_ids(style_ids) -> list[int]:
    """The styles a bulk edit was asked for, checked before anything is written."""
    if not isinstance(style_ids, list) or not style_ids:
        raise ValueError("Pick at least one style")
    if len(style_ids) > IMPORT_MANY_MAX:
        raise ValueError(f"At most {IMPORT_MANY_MAX} styles at once; {len(style_ids)} were picked")
    try:
        return list(dict.fromkeys(int(i) for i in style_ids))
    except (TypeError, ValueError):
        raise ValueError("The styles are a list of ids") from None


def delete_styles(style_ids, by: str | None) -> list[int]:
    """Delete several styles into CXL, all of them or none of them."""
    ids = picked_ids(style_ids)
    refuse_if_locked(*ids)
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            for sid in ids:
                if _delete_into_cxl(cur, sid, by) is None:
                    raise LookupError("One of those styles is gone already. Nothing was deleted.")
    return ids


def move_styles(style_ids, season: str) -> list[int]:
    """Move several styles to another season, all of them or none of them.

    Asked for on 29 Dec 2026, beside the repeat. The style itself goes, with
    everything on it, where a repeat leaves it and makes a copy. What belongs
    to the season it leaves is found again in the new one: its collection by
    name, its yarn at that season's price, and a place at the end of the
    sheet. It comes off the old season's release plan, which would go on
    drawing it.

    Refused when the season has the same garment, which would put it on the
    sheet twice, and never makes a season.
    """
    ids = picked_ids(style_ids)
    refuse_if_locked(*ids)
    code = (_clean(season) or "").upper()
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT id FROM seasons WHERE code = %s", (code,))
            to = cur.fetchone()
            if not to:
                raise LookupError(f"There is no season {code}")
            cur.execute("""
                SELECT s.id, s.style_name AS name, s.season_id, s.product_id,
                       c.name AS collection, m.name AS material
                  FROM styles s
                  LEFT JOIN collections c ON c.id = s.collection_id
                  LEFT JOIN materials m ON m.id = s.material_id
                 WHERE s.id = ANY(%s) FOR UPDATE OF s""", (ids,))
            found = {r["id"]: r for r in cur.fetchall()}
            if len(found) < len(ids):
                raise LookupError("One of those styles is gone already. Nothing was moved.")
            for sid in ids:
                was = found[sid]
                cur.execute("SELECT 1 FROM styles WHERE season_id = %s"
                            " AND (id = %s OR product_id = %s) LIMIT 1",
                            (to["id"], sid, was["product_id"]))
                if cur.fetchone():
                    raise ValueError(f"{was['name']} is in {code} already. Nothing was moved.")
                basis = duty_basis(cur, sid)
                collection_id = get_or_create(
                    cur, "collections", "name", was["collection"],
                    scope={"season_id": to["id"]}) if was["collection"] else None
                cur.execute("""
                    UPDATE styles
                       SET season_id = %s, collection_id = %s, material_id = %s,
                           matrix_order = NULL, placement_order = NULL,
                           syav_order = NULL, av000_order = NULL, updated_at = now()
                     WHERE id = %s""",
                            (to["id"], collection_id,
                             _material_id(cur, was["material"], to["id"]), sid))
                follow_duty(cur, sid, basis)
                _append_to_matrix_order(cur, sid)
                cur.execute("DELETE FROM release_plan_assignments"
                            " WHERE style_id = %s AND season_id = %s", (sid, was["season_id"]))
                # A sales line of the new season finds it by this.
                if was["product_id"]:
                    cur.execute(
                        "INSERT INTO product_identifiers (product_id, kind, value, season_id)"
                        " VALUES (%s, 'style_name', %s, %s) ON CONFLICT DO NOTHING",
                        (was["product_id"], was["name"], to["id"]))
    return ids


def set_photo(style_id: int, path: str) -> None:
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("UPDATE styles SET photo_url = %s WHERE id = %s", (path, style_id))


def photo_of(style_id: int, colour: str | None) -> str | None:
    """The path of a style's photo, or of one colour's own."""
    with pool.connection() as conn, conn.cursor() as cur:
        if colour:
            cur.execute("SELECT photo_url FROM style_colorways"
                        " WHERE style_id = %s AND ws_tag_color = %s", (style_id, colour))
        else:
            cur.execute("SELECT photo_url FROM styles WHERE id = %s", (style_id,))
        row = cur.fetchone()
        return row[0] if row else None


def photo_crop(path: str) -> dict:
    """`{original, box}`: what a photo was cut from, or itself with no box."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("SELECT original, box FROM photo_crops WHERE path = %s", (path,))
        row = cur.fetchone()
        return {"original": row[0], "box": row[1]} if row else {"original": path, "box": None}


def add_photo_crop(path: str, original: str, box: dict, who: str) -> None:
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("INSERT INTO photo_crops (path, original, box, by)"
                    " VALUES (%s, %s, %s::jsonb, %s)",
                    (path, original, json.dumps(box), who))


def set_colorway_photo(style_id: int, colour: str, path: str) -> bool:
    """Attach a photo to one colour of one style. False if there is no such
    colour, so the route can answer 404 rather than reporting a silent no-op.

    The colour is named, not numbered: `ws_tag_color` is unique per style and
    is what every other per-colourway call takes. A row id would be the
    wrong key — save_style deletes and re-inserts these rows on every save,
    so the id a client held would be gone by the time it uploaded.
    """
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE style_colorways SET photo_url = %s"
                " WHERE style_id = %s AND ws_tag_color = %s",
                (path, style_id, (colour or "").strip()))
            return cur.rowcount > 0


# --------------------------------------------------------------------- meta
def lookup_products(q=None, limit: int = 40) -> list[dict]:
    """Find a garment and show every season it ran in, under any name.

    What the Master File Lookup workbook pivots by hand: one row per product,
    the seasons it appeared in, and the names it went by. The names differ —
    that is the point — so the search looks at every name a product has been
    known by, not only its current one.
    """
    sql = """
        WITH hit AS (
            SELECT DISTINCT s.product_id
            FROM styles s
            WHERE s.product_id IS NOT NULL
              AND (%s::text IS NULL OR s.style_name ILIKE %s)
            UNION
            SELECT DISTINCT i.product_id
            FROM product_identifiers i
            WHERE %s::text IS NULL OR i.value ILIKE %s
        )
        SELECT p.id, p.display_name,
               count(DISTINCT s.season_id) AS seasons,
               jsonb_agg(jsonb_build_object(
                   'style_id', s.id, 'season', se.code,
                   'season_number', se.season_number, 'name', s.style_name,
                   'colorways', (SELECT count(*) FROM style_colorways cw
                                  WHERE cw.style_id = s.id)
               ) ORDER BY se.season_number DESC) AS runs
        FROM hit
        JOIN products p ON p.id = hit.product_id
        JOIN styles s   ON s.product_id = p.id
        LEFT JOIN seasons se ON se.id = s.season_id
        GROUP BY p.id, p.display_name
        ORDER BY count(DISTINCT s.season_id) DESC, p.display_name
        LIMIT %s
    """
    like = f"%{q}%" if q else None
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, (q, like, q, like, limit))
            return [dict(r) for r in cur.fetchall()]


# Which colours an availability sheet asks for, as SQL.
#
# The rule itself is the one in frontend/src/channel.js and it has to
# stay the same sentence in both: a colour is on a channel when its OWN
# channel says so, and a colour that says nothing inherits the style's
# when the style sells one way only — there is nowhere else for it to
# go. A colour that says nothing on a style that says nothing is left
# out unless `with_unset` asks for it, because "nobody has said" is not
# "yes".
#
# `all` is the shoot sheet: a garment is photographed in a colour
# whoever it is going to be sold to, so no channel comes into it.
AV_CHANNEL_SQL = {
    "sy": "('SY ONLY', 'BOTH')",
    "000": "('000 ONLY', 'BOTH')",
}


# The two pens that take a colour OFF SY.
#
# From the workbook's legend, where they are the only two marks that say a
# colour is not to be sold rather than describing it: blue is "discontinued
# colour for SY", red is "hold colour for SY" (LegendKey.jsx, Misc). Purple
# — "year round colour" — says the opposite and is not here.
#
# They were decoration until now: the card wrote the name in that colour and
# nothing else happened. A mark that means "do not sell this" and leaves the
# colour on the sheet of what is for sale is a mark nobody can trust, so the
# sheet acts on it — and so does anything reading this endpoint, which is
# the point: the availability list is where another system learns what is
# available.
#
# SY only. A colour stopped for SY can still be sold on 000, so 000-AV is
# untouched, and Shoot keeps it too — it still has to be photographed.
SY_STOPPED_PENS = ("blue", "red")


def _colour_filter(channel: str | None, with_unset: bool,
                   with_stopped: bool = False) -> str:
    """The WHERE clause that puts a colourway on one AV sheet.

    `with_stopped` puts the discontinued and held colours back on SY-AV.
    Without a way to see them there is no way to release a hold: the colour
    is gone from the only sheet that would have shown it.
    """
    if channel not in AV_CHANNEL_SQL:
        return "TRUE"
    wanted = AV_CHANNEL_SQL[channel]
    on_channel = f"""(
        CASE
          WHEN cw.whs_channel IS NOT NULL THEN cw.whs_channel IN {wanted}
          -- The colour is silent: the style answers for it, but only
          -- when the style sells one way. BOTH and blank leave the
          -- question genuinely open.
          WHEN s.whs_channel IN ('SY ONLY', '000 ONLY')
               THEN s.whs_channel IN {wanted}
          ELSE {'TRUE' if with_unset else 'FALSE'}
        END)"""
    if channel != "sy" or with_stopped:
        return on_channel
    # coalesce, not `mark NOT IN (...)`: NULL is the state of every
    # colourway that nobody has marked, and NULL NOT IN (...) is NULL, which
    # a WHERE reads as false. Without this the sheet would come back empty.
    pens = ", ".join(f"'{p}'" for p in SY_STOPPED_PENS)
    return f"""({on_channel}
        AND coalesce(cw.mark, '') NOT IN ({pens}))"""


def matrix_rows(season=None, collection=None, q=None,
                start_date=None, end_date=None,
                include_parked=False,
                channel=None, with_unset=False,
                with_stopped=False) -> list[dict]:
    """One row per style, with what a printed review sheet shows.

    `channel` is which availability sheet is asking — "sy" for SY-AV,
    "000" for 000-AV, nothing for the sheets that show every colour.
    The colourway arrays come back already narrowed, so the browser
    draws what it is given rather than deciding again (and differently)
    which colours belong.

    Grouped by collection because that is how the sheet is worked through, one
    worksheet per collection.

    NEW or EXACT REPEAT is not stored — it is whether this garment ran in an
    earlier season, which the product link already answers.
    """
    sql = """
        -- Every name a colourway on a style has been called, so a colour that
        -- was carried over and then renamed is still recognised as carried
        -- over. The team adds it under last season's name and renames it,
        -- which is what leaves the trail this walks.
        --
        -- Recursive so a colour renamed twice still reaches its original.
        -- Seeded from name_history rather than from every colourway, because
        -- that table is small and the join only expands where a rename exists.
        WITH RECURSIVE colour_was AS (
            SELECT style_id,
                   upper(btrim(new_value)) AS now_name,
                   upper(btrim(old_value)) AS was_name
              FROM name_history WHERE scope = 'colorway'
            UNION
            SELECT c.style_id, c.now_name, upper(btrim(h.old_value))
              FROM colour_was c
              JOIN name_history h
                ON h.style_id = c.style_id AND h.scope = 'colorway'
               AND upper(btrim(h.new_value)) = c.was_name
        )
        SELECT s.id, s.style_name AS name,
               -- The name the garment is listed under on the web store,
               -- when it differs (migration 0035). NULL is "no different
               -- name", which is all but one row today.
               --
               -- Sent BESIDE the name, never instead of it. style_name is
               -- the key sales, season links and the SKU all match on, so a
               -- response whose `name` quietly meant something else on one
               -- channel would break a syncing system in a way nothing on
               -- screen would show. The SY sheet picks between the two, and
               -- so does anything else reading this endpoint — one rule,
               -- stated once, in SheetCard.nameOn.
               s.style_name_sy AS name_sy,
               s.ply, s.photo_url AS image_path,
               -- The garment behind the style, and where the style stands.
               -- The sheet reads neither: it has is_repeat for the first and
               -- shows nothing but active styles anyway (WHERE below). They
               -- are here for a system syncing this endpoint, which needs
               -- the product to know that F27's BEACH V COTTON and S26's are
               -- one garment, and the status to know what it is looking at.
               s.product_id, s.status,
               se.code AS season, col.name AS collection,
               -- The pages of the SUMMARY MASTER it is counted on, for the
               -- season summary: 000's, and the store's.
               s.collection_part, s.collection_sy,
               s.gauge_detail, s.whs_channel,
               concat(se.cat_code, se.season_number, cc.code, s.gauge,
                      se.style_letter, s.style_number) AS style_code,
               EXISTS (SELECT 1 FROM styles o
                       WHERE o.product_id = s.product_id AND o.id <> s.id
                         AND o.season_id <> s.season_id) AS is_repeat,
               (SELECT se2.code FROM styles o
                  JOIN seasons se2 ON se2.id = o.season_id
                 WHERE o.product_id = s.product_id AND o.id <> s.id
                   AND se2.season_number < se.season_number
                 ORDER BY se2.season_number DESC LIMIT 1) AS last_season,
               -- The filter below is TRUE for the sheets that show
               -- every colour, and the channel test for SY-AV and
               -- 000-AV (see _colour_filter).
               ARRAY(SELECT cw.ws_tag_color FROM style_colorways cw
                      WHERE cw.style_id = s.id AND {COLOUR_FILTER}
                      ORDER BY cw.sort_order, cw.ws_tag_color) AS colorways,
               -- Which of those colours are NEW — written in green on the
               -- card, where a carried-over colour is plain black.
               --
               -- "Carried over" means the colour ran in ANY earlier season of
               -- this garment, not only the one before: a colour that sits out
               -- a season and comes back was still not invented this season.
               --
               -- A style with no earlier season at all matches nothing here,
               -- so every one of its colours is new. That is intended — a new
               -- style's colours are all new.
               ARRAY(
                   SELECT cw.ws_tag_color FROM style_colorways cw
                    WHERE cw.style_id = s.id
                      AND NOT EXISTS (
                          SELECT 1 FROM styles o
                            JOIN seasons se2 ON se2.id = o.season_id
                            JOIN style_colorways pcw ON pcw.style_id = o.id
                           WHERE o.product_id = s.product_id
                             AND se2.season_number < se.season_number
                             AND (upper(btrim(pcw.ws_tag_color))
                                    = upper(btrim(cw.ws_tag_color))
                                  OR upper(btrim(pcw.ws_tag_color)) IN (
                                       SELECT w.was_name FROM colour_was w
                                        WHERE w.style_id = s.id
                                          AND w.now_name
                                                = upper(btrim(cw.ws_tag_color)))))
                    ORDER BY cw.sort_order, cw.ws_tag_color) AS new_colorways,
               -- The pen colour on a colourway's name, keyed by the name
               -- rather than folded into the array above: the sales table
               -- looks its quantities up by that name, and turning the list
               -- into objects would mean changing every reader of it.
               -- The name is unique per style, so it is a safe key.
               -- Pen, band and background in ONE scan of the colourways,
               -- not three: the FILTER clauses are the old WHERE prefilters,
               -- zones stays unfiltered so a null-zone key survives, and an
               -- aggregate over zero rows still yields its one row of
               -- coalesced '{}'s.
               cwagg.marks AS colorway_marks,
               cwagg.zones AS colorway_zones,
               cwagg.lits  AS colorway_highlights,
               cwagg.photos AS colorway_photos,
               cwagg.chans AS colorway_channels,
               cwagg.shots AS colorway_needs_photo,
               cwagg.plans AS colorway_shoot,
               -- The attribute block the workbook prints under each photo.
               -- Most of these columns exist but were never imported, so they
               -- come back null today and the sheet prints the row blank.
               -- gauge is listed here as well as inside the style_code concat
               -- above: used there it builds a string, and a column that is
               -- only ever concatenated never reaches the sheet.
               s.matrix_highlight,
               s.matrix_band, s.needs_photo, s.photo_tbd, s.notes,
               s.photo_extend,
               -- The colourway naming scheme, printed under the repeat
               -- line: it says what the names below it are naming.
               s.colorway_tag,
               s.gauge, s.gauge_detail, s.matrix_construction,
               s.based_body,
               s.print_placement, s.total_ends,
               s.bottom_type, s.bottom_rib, s.distressed,
               s.sleeve_category, s.other_tags, s.length_category,
               -- On no card since 31 Dec 2026. The Season Summary tells a tee by it.
               s.sleeve_length,
               s.similar_style_past, s.yarn_type, s.matrix_parked,
               -- Drawn as two cards, one per reps' colour (0056).
               s.matrix_split,
               -- Where the card sits on SY-AV and 000-AV, or null
               -- for "follow the Matrix Master". The sheets sort on these
               -- themselves rather than asking the server for another
               -- ORDER BY: all of these sheets are built out of the
               -- SAME fetch as the Matrix, and one query cannot come back
               -- in two orders at once.
               s.syav_order, s.av000_order,
               -- How many styles each row of Placement holds (0066).
               col.placement_rows,
               -- The pricing block. Read by the Pricing Matrix view, which
               -- draws the same styles in the same order as the layout sheet
               -- but shows what each one costs instead of what it is made of.
               s.style_number, s.finishing_location, s.admin_pct,
               s.whls_line_price_usd, s.whls_retail_price_usd,
               s.sy_retail_price_usd, s.final_sale_price_usd,
               s.final_sample_price_usd, s.price_000,
               s.finishing_000, s.finishing_sy, s.no_xl,
               -- The S/M weight is what the workbook shows; the others are
               -- graded from it.
               (SELECT ss.finished_wt_kg FROM style_sizes ss
                  JOIN sizes sz ON sz.id = ss.size_id
                 WHERE ss.style_id = s.id AND sz.code = 'S/M') AS weight_sm,
               -- Tinggi and Lebar at S/M, as Packaging holds them: two of
               -- the four rows the Matrix opens with (28 Dec 2026).
               (SELECT m.value_cm FROM style_measurements m
                  JOIN sizes sz ON sz.id = m.size_id
                 WHERE m.style_id = s.id AND sz.code = 'S/M'
                   AND m.point = 'Tinggi / Length' LIMIT 1) AS length_sm,
               (SELECT m.value_cm FROM style_measurements m
                  JOIN sizes sz ON sz.id = m.size_id
                 WHERE m.style_id = s.id AND sz.code = 'S/M'
                   AND m.point = 'Lebar / Width' LIMIT 1) AS width_sm,
               -- The preparation checklist, same rules as the Checklist page.
               {STEPS_DONE} AS steps,
               -- Locked in the style editor (migration 0055): the card
               -- offers no rename, since the database would refuse it.
               s.locked_at IS NOT NULL AS locked,
               -- A prototype's temporary name, drawn yellow on the card.
               {NAME_TEMPORARY} AS name_temporary,
               {BODY_TEMPORARY} AS body_temporary,
               -- Yellow until approved: a repeat, and the similar styles.
               s.repeat_pending,
               {SIMILAR_PENDING} AS similar_pending,
               -- Still a ProtoTap, not yet Final: the card wears a flask
               -- that opens its form.
               {PROTOTAP_OPEN} AS prototap_open,
               -- A repeat runs a year later in the same half of the year:
               -- F26 -> F27, not F26 -> S27. That is season_number + 2.
               -- The code is computed rather than joined so it can be named
               -- even when that season has not been imported yet.
               CASE WHEN (se.season_number + 2) %% 2 = 0
                    THEN 'S' || ((se.season_number - 2) / 2)
                    ELSE 'F' || ((se.season_number - 3) / 2)
               END AS next_season,
               -- Whether the next season exists at all. Without this,
               -- "not imported" and "decided against" both read as
               -- not-repeating, and the whole sheet comes out red.
               -- Written as IN, not a correlated EXISTS: the answer only
               -- depends on the season, and IN over an uncorrelated subquery
               -- is one hashed subplan for the whole statement instead of
               -- one probe per row. season_number is generated from NOT NULL
               -- columns, so IN keeps EXISTS's strict true/false here.
               (se.season_number + 2) IN (
                   SELECT se3.season_number FROM styles o2
                     JOIN seasons se3 ON se3.id = o2.season_id) AS next_season_loaded,
               EXISTS (SELECT 1 FROM styles o
                         JOIN seasons se2 ON se2.id = o.season_id
                        WHERE o.product_id = s.product_id
                          AND se2.season_number = se.season_number + 2) AS repeats_next,
               -- The circles above the photo. A repeat is the same half of
               -- the year one year earlier, so the previous season is
               -- season_number - 2: F26 (57) repeats F25 (55).
               --
               -- NULL where this garment did not run then, which is what the
               -- card reads to decide whether to draw the circles at all —
               -- a NEW style has no past-season row and gets none.
               -- One lateral probe, not two scalar subqueries that differ
               -- only in the column they pick. The LEFT JOIN keeps the NULL
               -- contract: no past-season row means NULL means "draw no
               -- circles", which SheetCard reads as prev_sells_sy != null.
               prev.sell_sy  AS prev_sells_sy,
               prev.sell_000 AS prev_sells_000,
               -- How many earlier seasons this garment ran in. Not used to
               -- colour anything yet: orange is meant to mean "ran in the two
               -- previous seasons" and yellow "ran before but unconfirmed",
               -- and what makes a past season confirmed is still open
               -- (docs/caveats.md). Shown on the circles' tooltip so the
               -- person applying the ring by hand can see it.
               (SELECT count(DISTINCT o.season_id) FROM styles o
                  JOIN seasons se2 ON se2.id = o.season_id
                 WHERE o.product_id = s.product_id
                   AND se2.season_number < se.season_number) AS past_seasons,
               -- The orange ring: ran in BOTH of the two previous seasons.
               -- F26 (57) wants F25 (55) and F24 (53) — same half of the year,
               -- one and two years back. Computed, not stored: it is a fact
               -- about the links, and a stored copy would be a second answer
               -- to the same question.
               (EXISTS (SELECT 1 FROM styles o
                          JOIN seasons se2 ON se2.id = o.season_id
                         WHERE o.product_id = s.product_id
                           AND se2.season_number = se.season_number - 2)
                AND EXISTS (SELECT 1 FROM styles o
                              JOIN seasons se2 ON se2.id = o.season_id
                             WHERE o.product_id = s.product_id
                               AND se2.season_number = se.season_number - 4)
               ) AS repeats_two_past,
               -- {colourway: {whs_000: n, sy: n}} for the period asked for.
               -- Absent rather than zero when nothing was fetched: a blank
               -- cell means "not known", a 0 means "sold none".
               (SELECT jsonb_object_agg(t.colour, t.channels) FROM (
                    SELECT cw.ws_tag_color AS colour,
                           jsonb_object_agg(lower(sl.channel), sl.quantity) AS channels
                      FROM style_sales sl
                      JOIN style_colorways cw ON cw.id = sl.colorway_id
                     WHERE sl.style_id = s.id
                       AND (%s::date IS NULL OR sl.period_start = %s)
                       AND (%s::date IS NULL OR sl.period_end = %s)
                     GROUP BY cw.ws_tag_color) t) AS sales
        FROM styles s
        JOIN seasons se            ON se.id = s.season_id
        LEFT JOIN collections col   ON col.id = s.collection_id
        LEFT JOIN content_codes cc  ON cc.id = s.content_code_id
        -- The garment's previous-season row, once per style. ORDER BY o.id
        -- LIMIT 1 is the exact tie-break the old scalar subqueries used.
        LEFT JOIN LATERAL (
            SELECT o.sell_sy, o.sell_000 FROM styles o
              JOIN seasons se2 ON se2.id = o.season_id
             WHERE o.product_id = s.product_id
               AND se2.season_number = se.season_number - 2
             ORDER BY o.id LIMIT 1) prev ON true
        LEFT JOIN LATERAL (
            SELECT coalesce(jsonb_object_agg(cw.ws_tag_color, cw.mark)
                        FILTER (WHERE cw.mark IS NOT NULL), '{}'::jsonb) AS marks,
                   coalesce(jsonb_object_agg(cw.ws_tag_color, cw.zone),
                            '{}'::jsonb) AS zones,
                   coalesce(jsonb_object_agg(cw.ws_tag_color, cw.highlight)
                        FILTER (WHERE cw.highlight IS NOT NULL), '{}'::jsonb) AS lits,
                   -- Only the colours that HAVE one. A missing key and a
                   -- null both read as "no photo" on the sheet, and the
                   -- filter keeps the payload to the handful that do.
                   coalesce(jsonb_object_agg(cw.ws_tag_color, cw.photo_url)
                        FILTER (WHERE cw.photo_url IS NOT NULL), '{}'::jsonb) AS photos,
                   -- The channel each colour sells on, for the SY-AV sheet.
                   -- Unset rows are left out: absent means "nobody has
                   -- said", which is not the same as any of the three words.
                   coalesce(jsonb_object_agg(cw.ws_tag_color, cw.whs_channel)
                        FILTER (WHERE cw.whs_channel IS NOT NULL), '{}'::jsonb) AS chans,
                   -- Which colours have been flagged for the photographer.
                   -- Only the ones that HAVE been, like photos above: false
                   -- is the state of all but a handful, and a key per colour
                   -- would be most of the payload saying nothing.
                   --
                   -- The FIRST colourway is not in here even when flagged:
                   -- its picture is the garment's own, so its flag is
                   -- s.needs_photo, selected above. One flag per picture.
                   coalesce(jsonb_object_agg(cw.ws_tag_color, cw.needs_photo)
                        FILTER (WHERE cw.needs_photo), '{}'::jsonb) AS shots,
                   -- The Shoot Matrix's marks, of the colours that have any.
                   coalesce(jsonb_object_agg(cw.ws_tag_color, cw.shoot)
                        FILTER (WHERE cw.shoot <> '{}'::jsonb), '{}'::jsonb) AS plans
              FROM style_colorways cw
             WHERE cw.style_id = s.id AND {COLOUR_FILTER}) cwagg ON true
        WHERE s.status <> 'draft'
    """.replace("{STEPS_DONE}", _STEPS_DONE) \
        .replace("{NAME_TEMPORARY}", NAME_TEMPORARY) \
        .replace("{BODY_TEMPORARY}", BODY_TEMPORARY) \
        .replace("{SIMILAR_PENDING}", SIMILAR_PENDING) \
        .replace("{PROTOTAP_OPEN}", PROTOTAP_OPEN) \
        .replace("{COLOUR_FILTER}",
                 _colour_filter(channel, with_unset, with_stopped))
    # Placeholders bind in the order they appear, and all five are in the
    # SELECT: the checklist's STEP_CODES, then the four sales dates.
    args: list = [STEP_CODES, start_date, start_date, end_date, end_date]
    # A parked style has no place in the running order, so it stays off the
    # sheet and out of the print. Only the Matrix screen asks for them, to
    # fill its tray.
    if not include_parked:
        sql += " AND NOT s.matrix_parked"
    if season:
        sql += " AND se.code = %s"; args.append(season)
    if collection:
        sql += " AND col.name = %s"; args.append(collection)
    if q:
        sql += " AND s.style_name ILIKE %s"; args.append(f"%{q}%")
    sql += (" ORDER BY col.sort_order NULLS LAST, col.name NULLS LAST,"
            " s.matrix_order NULLS LAST, s.style_name")
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, args)
            return [dict(r) for r in cur.fetchall()]


# -------------------------------------------------------------------- sales
def set_design_marks(style_id: int, marks: dict) -> dict:
    """Place the slot markers on a style's photo.

    The whole map is written, not one marker, because that is how the sheet
    holds it: dragging C2 somewhere new is one change to a picture of five
    labels, and sending the picture avoids a merge nobody would get right
    when two people have the sheet open.

    Keys are slot numbers as strings; values are {"x": f, "y": f} with both
    between 0 and 1 — fractions of the photo, so the marker stays on the yoke
    whether the sheet is on screen or printed. A slot that is not in the map
    has not been placed and waits in the tray.
    """
    if not isinstance(marks, dict):
        raise ValueError("marks must be an object of slot -> {x, y}")
    clean: dict[str, dict] = {}
    for key, value in marks.items():
        try:
            slot = int(key)
        except (TypeError, ValueError):
            raise ValueError(f"{key!r} is not a slot number") from None
        if slot < 1 or slot > 99:
            raise ValueError(f"slot {slot} is out of range")
        if not isinstance(value, dict):
            raise ValueError(f"slot {slot} must be an object with x and y")
        try:
            x, y = float(value["x"]), float(value["y"])
        except (KeyError, TypeError, ValueError):
            raise ValueError(f"slot {slot} needs a numeric x and y") from None
        # Clamped rather than refused. A drag that ends a pixel past the edge
        # is a drag to the edge, and failing the save would lose the whole
        # arrangement over something nobody can see.
        clean[str(slot)] = {"x": min(max(x, 0.0), 1.0),
                            "y": min(max(y, 0.0), 1.0)}
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                "UPDATE styles SET design_marks = %s, updated_at = now()"
                " WHERE id = %s RETURNING design_marks",
                (json.dumps(clean), style_id))
            row = cur.fetchone()
            if not row:
                raise LookupError(f"no style {style_id}")
            return row["design_marks"]


# Names that are not yarn. The prefix is the only reliable signal — trims sit
# in slots 2 to 11 mixed in with yarns, so the slot number says nothing, and
# only 22% of trim lines carry a percentage where 99.4% of yarn lines do
# (yarn-split.md §5). Read-only: nothing here decides what gets stored.
_TRIM_PREFIX = ("XZIP", "XB", "XSNAP", "XGROMET", "STAMP", "XLB", "XTAG")


def _is_trim(name) -> bool:
    return bool(name) and str(name).strip().upper().startswith(_TRIM_PREFIX)


def design_rows(season=None, collection=None, style_id: int | None = None) -> list[dict]:
    """The design sheet: what colour goes in each knit slot, per colourway.

    The workbook keeps one sheet per style — `K59Y2IW092 - ARGYLE MOCK T NECK
    CHUNKY` — with the slots down the side and the colourways across:

        C1 PLY  |  2                  |  2
        C1      |  YST ALMOND BUTTER  |  YST SILVER DEW
        C2 PLY  |  2                  |  2
        C2      |  YST HUSKY BEIGE    |  YST FRIGID GRAY
        TAG COLOR | ALMOND BUTTER/HUSKY BEIGE | SILVER DEW/FRIGID GRAY

    Every part of that is already stored. A slot is `colorway_yarns.slot`, the
    yarn is the row it points at, and PLY is `ends` — the workbook's "C1 ENDS"
    column and the sheet's "C1 PLY" are the same number, which is how many
    strands are held together.

    The reason it is worth a page of its own: the style editor shows one
    colourway's bill of materials at a time, so nothing in the app can show
    that C2 is HUSKY BEIGE in one colourway and FRIGID GRAY in another. That
    comparison across the row is the whole point of the sheet, and it is what
    catches a slot somebody forgot to change.

    Returned per style rather than as a flat grid, because a sheet is a style
    and the slots a style uses are its own — one style has 3, another has 17.
    """
    where, args = [], []
    if style_id is not None:
        where.append("s.id = %s"); args.append(int(style_id))
    else:
        where.append("s.status <> 'draft'")
        if season:
            where.append("se.code = %s"); args.append(season)
        if collection:
            where.append("col.name = %s"); args.append(collection)
    sql = f"""
        SELECT s.id, s.style_name AS name, s.photo_url AS image_path,
               se.code AS season, col.name AS collection,
               concat(se.cat_code, se.season_number, cc.code, s.gauge,
                      se.style_letter, s.style_number) AS style_code,
               s.matrix_order, s.colorway_tag, s.design_marks, s.whs_channel,
               cw.id AS cw_id, cw.ws_tag_color AS colorway, cw.sort_order,
               cw.whs_channel AS cw_channel,
               cy.slot, cy.ends, cy.percent, yc.name AS yarn
          FROM styles s
          LEFT JOIN seasons se ON se.id = s.season_id
          LEFT JOIN collections col ON col.id = s.collection_id
          LEFT JOIN content_codes cc ON cc.id = s.content_code_id
          LEFT JOIN style_colorways cw ON cw.style_id = s.id
          LEFT JOIN colorway_yarns cy ON cy.colorway_id = cw.id
          LEFT JOIN yarn_colors yc ON yc.id = cy.yarn_color_id
         WHERE {' AND '.join(where)}
         ORDER BY s.matrix_order NULLS LAST, s.style_name,
                  cw.sort_order, cw.id, cy.slot
    """
    out: dict[int, dict] = {}
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, args)
            for r in cur.fetchall():
                st = out.get(r["id"])
                if st is None:
                    st = out[r["id"]] = {
                        "id": r["id"], "name": r["name"],
                        "style_code": r["style_code"], "image_path": r["image_path"],
                        "season": r["season"], "collection": r["collection"],
                        "colorway_tag": r["colorway_tag"],
                        # What the page's Warehouse filter reads.
                        "whs_channel": r["whs_channel"],
                        # And each colour's own, for the same filter by
                        # colour. A blank one is absent, as in matrix_rows.
                        "colorway_channels": {},
                        # Where each slot's marker sits on the photo, as
                        # fractions. A slot missing from here is unplaced.
                        "design_marks": r["design_marks"] or {},
                        "colorways": [], "slots": [], "cells": {},
                    }
                cw = r["colorway"]
                # A style can have a colourway with no bill of materials at
                # all. It still gets a column — an empty one says "nobody has
                # filled this in", where a missing one says nothing.
                if cw and cw not in st["colorways"]:
                    st["colorways"].append(cw)
                    if r["cw_channel"]:
                        st["colorway_channels"][cw] = r["cw_channel"]
                if r["slot"] is None or not cw:
                    continue
                slot = int(r["slot"])
                if slot not in st["slots"]:
                    st["slots"].append(slot)
                st["cells"].setdefault(str(slot), {})[cw] = {
                    "yarn": r["yarn"],
                    # PLY on the sheet, ENDS in the workbook, `ends` here.
                    "ply": None if r["ends"] is None else float(r["ends"]),
                    "percent": None if r["percent"] is None else float(r["percent"]),
                    # Whether this slot holds a trim rather than a yarn. The
                    # sheet has to say so: 39% of yarn_colors is zips, stamps
                    # and buttons (caveats.md, yarn-split.md §5), and without
                    # the flag "C3 PLY 3" against XBP 729 2 CM-DARK ROAST
                    # reads as three strands of yarn rather than a button.
                    "trim": _is_trim(r["yarn"]),
                }
    for st in out.values():
        st["slots"].sort()
    return list(out.values())


def _sales_index(cur, season_id):
    """Every name a style can be found by, this season, to its colourways.

    Two passes. First the season's own style names. Then every other name the
    same product has been known by, because the sources do not use this
    season's name — Shopify sells "RIHANNA CHUNKY CARDI COTTON" where F26 says
    "RIHANNA CARDI CHUNKY COTTON". That alias comes from product_identifiers,
    so linking two styles by hand improves the matching without anyone
    maintaining a separate mapping table.

    The season's own name wins where both would match.
    """
    cur.execute("""
        SELECT s.id AS style_id, s.product_id,
               upper(btrim(s.style_name)) AS style,
               cw.id AS colorway_id, upper(btrim(cw.ws_tag_color)) AS colour
          FROM styles s
          LEFT JOIN style_colorways cw ON cw.style_id = s.id
         WHERE s.season_id = %s
    """, (season_id,))
    index, by_product = {}, {}
    for r in cur.fetchall():
        index.setdefault(r["style"], {})[r["colour"]] = (r["style_id"], r["colorway_id"])
        if r["product_id"]:
            by_product.setdefault(r["product_id"], r["style"])

    cur.execute("""
        SELECT DISTINCT i.product_id, upper(btrim(i.value)) AS alias
          FROM product_identifiers i
         WHERE i.kind = 'style_name'
    """)
    for r in cur.fetchall():
        own = by_product.get(r["product_id"])
        if own and r["alias"] not in index:
            index[r["alias"]] = index[own]

    # Third pass: colours this season's styles used to be called. Shopify and
    # Salesforce keep selling under the old colour name just as they do with
    # the style name, and until name_history existed there was nowhere to look
    # it up — colour matching was exact-name only, so a renamed colourway lost
    # its figures silently.
    #
    # Chained oldest to newest, so BLUE -> OCEAN BLUE -> DEEP OCEAN resolves
    # from any of the three. Rows are applied in order and each one points at
    # whatever its new name resolves to by then.
    cur.execute("""
        SELECT upper(btrim(s.style_name)) AS style,
               upper(btrim(h.old_value))  AS was,
               upper(btrim(h.new_value))  AS now
          FROM name_history h
          JOIN styles s ON s.id = h.style_id
         WHERE h.scope = 'colorway' AND s.season_id = %s
         ORDER BY h.changed_at, h.id
    """, (season_id,))
    for r in cur.fetchall():
        colours = index.get(r["style"])
        if not colours:
            continue
        target = colours.get(r["now"])
        # Only fills a gap: a colour name in use today always wins over one
        # that used to mean something else.
        if target and r["was"] not in colours:
            colours[r["was"]] = target
    return index


def import_sales(season, start_date, end_date, channel, rows) -> dict:
    """Store one channel's sold quantities for a period.

    Rows that match nothing are kept, with style_id null and the source's own
    spelling in source_style and source_color, so a miss can be looked at
    rather than disappearing.

    Re-importing the same channel and period replaces it — a second run after
    a correction must not double the figures.
    """
    if channel not in ("WHS_000", "SY"):
        raise ValueError("channel must be WHS_000 or SY")
    # Here and not at the top: the package brings the Salesforce client with it.
    from .sales.text import sales_colour

    matched = unmatched = 0
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            season_id = _season_id(cur, season)
            if season_id is None:
                raise ValueError("unknown season: %r" % (season,))

            cur.execute(
                "DELETE FROM style_sales WHERE season_id = %s AND channel = %s"
                "   AND period_start = %s AND period_end = %s",
                (season_id, channel, start_date, end_date))

            index = _sales_index(cur, season_id)

            # More than one source row can land on the same colourway — that
            # is what alias matching is for, and Shopify splits a colour
            # across listings anyway. They add up; one row per colourway is
            # what the sheet prints and what the unique index allows.
            totals, seen_as, misses = {}, {}, []
            for row in rows:
                style = " ".join(str(row.get("style") or "").split()).upper()
                colour = " ".join(str(row.get("color") or "").split()).upper()
                try:
                    qty = int(float(row.get("quantity") or 0))
                except (TypeError, ValueError):
                    continue
                colours = index.get(style)
                # A substitute (OAT HEATHER 2) sells as the colour it stands
                # in for; sales/text.py says why.
                hit = sales_colour(colours, colour) if colours else None
                if hit:
                    matched += 1
                    totals[hit] = totals.get(hit, 0) + qty
                    seen_as.setdefault(hit, (row.get("style"), row.get("color")))
                else:
                    unmatched += 1
                    # A colour we do not list is a different problem from a
                    # style we do not have: the first needs a colourway added,
                    # the second a product link. Keep the style_id when we
                    # know it, so the two can be told apart.
                    style_id = None
                    if colours:
                        style_id = next(iter(colours.values()))[0]
                    misses.append((style_id, row.get("style"),
                                   row.get("color"), qty))

            for (style_id, colorway_id), qty in totals.items():
                src_style, src_colour = seen_as[(style_id, colorway_id)]
                cur.execute("""
                    INSERT INTO style_sales
                        (style_id, colorway_id, season_id, channel, quantity,
                         period_start, period_end, source_style, source_color)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
                """, (style_id, colorway_id, season_id, channel, qty,
                      start_date, end_date, src_style, src_colour))

            for style_id, src_style, src_colour, qty in misses:
                cur.execute("""
                    INSERT INTO style_sales
                        (style_id, season_id, channel, quantity,
                         period_start, period_end, source_style, source_color)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
                """, (style_id, season_id, channel, qty, start_date, end_date,
                      src_style, src_colour))

    return {"channel": channel, "season": season,
            "period": [start_date, end_date],
            "matched": matched, "unmatched": unmatched,
            "colour_only": sum(1 for m in misses if m[0] is not None),
            "colourways": len(totals),
            "rows": matched + unmatched}


def sales_periods(season=None) -> list[dict]:
    """The windows sales have been loaded for, newest first.

    A sheet asking for a window nobody loaded shows empty cells, which look
    exactly like a style that sold nothing. This is what lets it say which
    it is.
    """
    sql = """
        SELECT se.code AS season, sl.period_start, sl.period_end,
               sl.channel, count(*) AS rows, sum(sl.quantity) AS units
          FROM style_sales sl
          LEFT JOIN seasons se ON se.id = sl.season_id
         WHERE (%s::text IS NULL OR se.code = %s)
         GROUP BY se.code, sl.period_start, sl.period_end, sl.channel
         ORDER BY sl.period_start DESC, sl.channel
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, (season, season))
            return [dict(r) for r in cur.fetchall()]


def unmatched_sales(season=None) -> list[dict]:
    """Rows no style or colourway was found for — the ones worth reading."""
    sql = """
        SELECT sl.source_style, sl.source_color, sl.channel, sl.quantity,
               sl.period_start, sl.period_end, se.code AS season,
               CASE WHEN sl.style_id IS NULL THEN 'style'
                    ELSE 'colour' END AS missing
          FROM style_sales sl
          LEFT JOIN seasons se ON se.id = sl.season_id
         WHERE sl.colorway_id IS NULL
           AND (%s::text IS NULL OR se.code = %s)
         ORDER BY sl.quantity DESC
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, (season, season))
            return [dict(r) for r in cur.fetchall()]


# ------------------------------------------------------------------ reports
# draft -> submitted -> approved | rejected. A rejected report returns to
# draft, so the same row carries its whole history rather than being replaced.
_FLOW = {
    "draft": {"submitted"},
    "submitted": {"approved", "rejected", "draft"},
    "approved": {"draft"},
    "rejected": {"draft"},
}


def list_reports(status: str | None = None) -> list[dict]:
    sql = """
        SELECT r.*, se.code AS season
        FROM reports r LEFT JOIN seasons se ON se.id = r.season_id
        WHERE (%s::text IS NULL OR r.status = %s)
        ORDER BY r.created_at DESC
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, (status, status))
            return [dict(r) for r in cur.fetchall()]


def _report(cur, report_id):
    cur.execute("""
        SELECT r.*, se.code AS season
        FROM reports r LEFT JOIN seasons se ON se.id = r.season_id
        WHERE r.id = %s
    """, (report_id,))
    row = cur.fetchone()
    if not row:
        raise LookupError("Report not found")
    return dict(row)


def save_report(payload: dict, report_id: int | None = None) -> dict:
    fields = ("title", "kind", "note", "prepared_by")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            season_id = _season_id(cur, payload.get("season"))
            values = {k: _clean(payload.get(k)) for k in fields if k in payload}
            values["season_id"] = season_id
            if "filters" in payload:
                values["filters"] = json.dumps(payload.get("filters") or {})

            if report_id is None:
                cols = list(values)
                cur.execute(
                    f"INSERT INTO reports ({', '.join(cols)})"
                    f" VALUES ({', '.join(['%s'] * len(cols))}) RETURNING id",
                    [values[c] for c in cols],
                )
                report_id = cur.fetchone()["id"]
            elif values:
                sets = ", ".join(f"{c} = %s" for c in values)
                cur.execute(f"UPDATE reports SET {sets} WHERE id = %s",
                            [*values.values(), report_id])
                if cur.rowcount == 0:
                    raise LookupError("Report not found")
            return _report(cur, report_id)


def set_report_status(report_id: int, status, by=None, note=None) -> dict:
    status = _clean(status)
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            current = _report(cur, report_id)["status"]
            if status not in _FLOW.get(current, set()):
                raise ValueError(f"A {current} report cannot become {status}")
            if status == "submitted":
                cur.execute(
                    "UPDATE reports SET status = %s, submitted_at = now(),"
                    " decided_by = NULL, decided_at = NULL, decision_note = NULL"
                    " WHERE id = %s", (status, report_id))
            elif status == "draft":
                cur.execute(
                    "UPDATE reports SET status = 'draft', submitted_at = NULL,"
                    " decided_by = NULL, decided_at = NULL, decision_note = NULL"
                    " WHERE id = %s", (report_id,))
            else:
                cur.execute(
                    "UPDATE reports SET status = %s, decided_by = %s,"
                    " decision_note = %s, decided_at = now() WHERE id = %s",
                    (status, _clean(by), _clean(note), report_id))
            return _report(cur, report_id)


def delete_report(report_id: int) -> None:
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM reports WHERE id = %s", (report_id,))


def _collections_by_season(cur) -> dict:
    """{season code: [collection names]}, in the order the sheet runs."""
    cur.execute("""
        SELECT se.code, c.name
          FROM collections c
          JOIN seasons se ON se.id = c.season_id
         ORDER BY se.season_number, c.sort_order NULLS LAST, c.name
    """)
    out: dict = {}
    for row in cur.fetchall():
        code = row["code"] if isinstance(row, dict) else row[0]
        name = row["name"] if isinstance(row, dict) else row[1]
        out.setdefault(code, []).append(name)
    return out


def _sy_collections_by_season(cur) -> dict:
    """{season code: [collection names used on the store]}.

    The store files a garment under a name a shopper reads — Blossom,
    Americana — where the line sheet files it under an internal one,
    Spring 1. Paola, 5 Dec: offering both in one dropdown hides the
    store's names inside the internal headers, so the two fields are
    given their own lists.

    Read off the styles rather than from a table of its own: there is no
    collections table for the store side, and `collection_sy` is free
    text. A name becomes an option the moment somebody uses it, which is
    the same way the first collection of a new season appears. A style on
    two of the store's pages has both, with a comma between: two options.
    """
    cur.execute("""
        SELECT DISTINCT se.code, btrim(part) AS name
          FROM styles s
          JOIN seasons se ON se.id = s.season_id
         CROSS JOIN LATERAL regexp_split_to_table(s.collection_sy, ',') AS part
         WHERE s.collection_sy IS NOT NULL AND btrim(part) <> ''
         ORDER BY 1, 2
    """)
    out: dict = {}
    for row in cur.fetchall():
        code = row["code"] if isinstance(row, dict) else row[0]
        name = row["name"] if isinstance(row, dict) else row[1]
        out.setdefault(code, []).append(name)
    return out


def meta() -> dict:
    """Every dropdown the editor needs, in one call (backend.md §5)."""
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            def col(sql):
                cur.execute(sql)
                return [r["v"] for r in cur.fetchall()]

            # cat_code / season_number / style_letter are the fixed parts of
            # the style code — the K, the 58 and the W in K58C3W795 — so the
            # editor can show it dissected the way the sheet writes it.
            # `styles` is how the front door tells the season in hand from
            # the ones made ahead of the work (season.js, openingSeason).
            cur.execute("SELECT se.code, se.name, se.cat_code, se.season_number,"
                        "       se.style_letter, (SELECT count(*) FROM styles s"
                        "         WHERE s.season_id = se.id) AS styles"
                        " FROM seasons se ORDER BY se.season_number DESC")
            seasons = [dict(r) for r in cur.fetchall()]

            # One scan of styles for every distinct-values list, not one
            # scan per column: this endpoint used to issue 27 separate
            # `SELECT DISTINCT <col> FROM styles` full scans, serialized on
            # one connection, and every page mounts it. array_agg(DISTINCT
            # .. ORDER BY ..) FILTER gives the same sorted, NULL-and-''-free
            # list per column in a single pass.
            #
            # FILTER returns SQL NULL (not an empty array) for a column with
            # no values, where the old query returned [] — hence `or []` at
            # the unpack, or an empty column's JSON flips from [] to null.
            def distinct_lists(cols):
                sel = ", ".join(
                    f"array_agg(DISTINCT {c} ORDER BY {c})"
                    f" FILTER (WHERE {c} IS NOT NULL AND {c} <> '') AS {c}"
                    for c in cols)
                cur.execute(f"SELECT {sel} FROM styles")
                row = cur.fetchone()
                return {c: (row[c] or []) for c in cols}

            # The weight rates the editor derives its columns from, so the
            # tolerances follow the season instead of being retyped in the UI.
            cur.execute(
                "SELECT se.code, r.wt_tolerance_low, r.wt_tolerance_high,"
                "       r.distribution_wt_add_kg, r.pricing_wt_factor"
                "  FROM season_rates r JOIN seasons se ON se.id = r.season_id"
            )
            rates = {
                r.pop("code"): {k: (float(v) if v is not None else None)
                                for k, v in r.items()}
                for r in (dict(x) for x in cur.fetchall())
            }

            lists = distinct_lists(("sub_group",) + _OPTION_COLS)

            return {
                "seasons": seasons,
                "rates": rates,
                "sizes": col("SELECT code AS v FROM sizes ORDER BY sort_order"),
                "contentCodes": col("SELECT code AS v FROM content_codes ORDER BY v"),
                # One line per yarn: the IM loader keeps a row per season,
                # because the price moves, and the list is of names.
                "materials": col("SELECT DISTINCT name AS v FROM materials WHERE kind = 'yarn'"
                                 " ORDER BY v"),
                "collections": col("SELECT DISTINCT name AS v FROM collections ORDER BY v"),
                # Collections belong to a season — S26's COTTON and F26's
                # COTTON are different rows — so a screen that has picked a
                # season can offer only that season's blocks rather than all
                # 31 names at once.
                "collections_by_season": _collections_by_season(cur),
                "collections_sy_by_season": _sy_collections_by_season(cur),
                "subGroups": lists["sub_group"],
                "yarns": col("SELECT DISTINCT name AS v FROM yarn_colors ORDER BY v"),
                # YCA, YST, YAC, YTX, YP — the code every yarn colour name
                # starts with, which is the vocabulary for `yarn_type`.
                "yarnTypes": col(
                    "SELECT DISTINCT split_part(name, ' ', 1) AS v FROM yarn_colors"
                    " WHERE name ~ '^Y[A-Z]+ ' ORDER BY v"),
                "colorNames": col("SELECT DISTINCT ws_tag_color AS v FROM style_colorways"
                                  " ORDER BY v"),
                "options": {k: lists[k] for k in _OPTION_COLS},
            }


# The free-text columns whose existing values the editor offers as
# suggestions. One tuple, because meta() aggregates all of them in a single
# scan of styles and the keys of options{} must match it exactly.
_OPTION_COLS = (
    # Not construction, tension or the packing: the same on every style
    # (FIXED).
    # Not hang_tag: it follows the season and is not typed (HANG_TAGS).
    # Nor the duty category and HS code, which follow the content code.
    # knit details: gauge_detail is the form's "gauge",
    # gauge is the style-code digit (ALIAS above)
    "gauge_detail", "gauge", "total_ends",
    "composition_care", "color_sequence",
    # matrix_construction is the stitch pattern the Matrix sheet prints — a
    # different column from "construction", which is the knit method.
    "matrix_construction",
    "based_body", "print_placement", "bottom_type",
    "bottom_rib", "similar_style_past", "distressed",
    "sleeve_category", "length_category",
    "yarn_type", "other_tags",
)


def add_meta(kind: str, name: str, season: str | None = None) -> None:
    """Add one entry to a reference list.

    `season` is required for a collection and ignored by everything else.
    collections.season_id is NOT NULL and this function used to insert without
    it, so adding a collection raised a 500 — the only caller that worked was
    save_style, which scopes it properly. A collection is per season by design:
    S27's BEACH is a different run from S25's BEACH.
    """
    targets = {
        "season": None,  # handled by _season_id
        "collection": ("collections", "name"),
        "sub_group": None,
        "yarn": ("yarn_colors", "name"),
    }
    if kind not in targets:
        raise ValueError("Unknown list")
    if kind == "collection" and not _clean(season):
        raise ValueError("A collection belongs to a season — choose one first")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            if kind == "season":
                _season_id(cur, name)
            elif kind == "sub_group":
                pass  # learned from styles.sub_group; nothing to insert
            elif kind == "collection":
                get_or_create(
                    cur, "collections", "name", name,
                    scope={"season_id": _season_id(cur, season)})
            else:
                table, column = targets[kind]
                get_or_create(cur, table, column, name)


def costing(style_id: int) -> list[dict]:
    """Read v_sku_costing for one style (migration 0004)."""
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                "SELECT * FROM v_sku_costing WHERE style_id = %s"
                " ORDER BY colorway, size_id", (style_id,))
            return [dict(r) for r in cur.fetchall()]


# ---------------------------------------------------------------- checklist
# The preparation steps the operators tick off per style (migration 0011).
# The order is the order they read in the workbook, which is the order they
# are worked through; it is not enforced anywhere. Each is about something
# outside the database — a pattern, a spec, a knitted swatch on a rail — so
# all of them are ticked by hand.
#
# Five since 22 Dec 2026, when the page came back on the front door. The
# rows the Matrix Masters dropped the day before went with them: IM,
# IM price (IM-P), Yarn % (Y%), Colour entered in IM (C-IM) and Sent to PB.
# IM-P and C-IM were worked out from the data, both hanging off the IM tick,
# so no step is computed any more. Ticks already made against the five are
# left in style_steps — nothing deletes them — but STEP_CODES keeps them
# out of every read, and set_step refuses them.
#
# On 29 Dec 2026 they were four for a day, Spec and Pola as one S&P and C-PB
# called Discuss. Taken back on 30 Dec: the five below are the ones to keep.
# `short` is what a chip says when that is not its code: SW-S reads SW-S/P
# since 30 Dec 2026, and is still stored as SW-S.
CHECKLIST_STEPS = [
    {"code": "P",    "label": "Pola", "auto": False},
    {"code": "S",    "label": "Spec", "auto": False},
    {"code": "C-PB", "label": "PB has chosen the colour", "auto": False},
    {"code": "SW-S", "short": "SW-S/P", "label": "Hanging swatch — spec / pola", "auto": False},
    {"code": "SW-R", "label": "Hanging swatch — knit", "auto": False},
]

STEP_CODES = [s["code"] for s in CHECKLIST_STEPS]

# The done steps of style `s`, as {step: {by, at}}, only those still on the
# list. Shared by the Checklist and the Matrix, so the two cannot disagree.
# Binds one placeholder: STEP_CODES.
_STEPS_DONE = """(coalesce((
                   SELECT jsonb_object_agg(st.step,
                              jsonb_build_object('by', st.done_by,
                                                 'at', st.done_at))
                     FROM style_steps st
                    WHERE st.style_id = s.id
                      AND st.step = ANY (%s)
               ), '{}'::jsonb))"""


def checklist_rows(season=None, collection=None, q=None,
                   style_id=None) -> list[dict]:
    """One row per style, with the steps already done.

    Returns the done steps as an object keyed by step, so a tick carries its
    own who-and-when rather than the grid having to ask again per cell.
    """
    sql = """
        SELECT s.id, s.style_name AS name, se.code AS season,
               col.name AS collection,
               concat(se.cat_code, se.season_number, cc.code, s.gauge,
                      se.style_letter, s.style_number) AS style_code,
               {STEPS_DONE} AS steps
          FROM styles s
          JOIN seasons se           ON se.id = s.season_id
     LEFT JOIN collections col       ON col.id = s.collection_id
     LEFT JOIN content_codes cc      ON cc.id = s.content_code_id
         WHERE s.status <> 'draft'
    """.replace("{STEPS_DONE}", _STEPS_DONE)
    args: list = [STEP_CODES]        # the placeholder in the SELECT binds first
    if style_id is not None:
        # One row, for the tick round-trip: the server stays the authority
        # on what a tick saved without the client re-downloading the whole
        # season.
        sql += " AND s.id = %s"; args.append(int(style_id))
    if season:
        sql += " AND se.code = %s"; args.append(season)
    if collection:
        sql += " AND col.name = %s"; args.append(collection)
    if q:
        sql += " AND s.style_name ILIKE %s"; args.append(f"%{q}%")
    sql += (" ORDER BY col.sort_order NULLS LAST, col.name NULLS LAST,"
            " s.matrix_order NULLS LAST, s.style_name")
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(sql, args)
            return [dict(r) for r in cur.fetchall()]


def set_step(style_id: int, step: str, done: bool, done_by=None) -> dict:
    """Tick or untick one step. Ticking twice is not an error.

    Unticking deletes the row rather than storing a false: a step that was
    never done and a step that was undone are the same thing to everyone
    reading the sheet, and keeping the difference would mean explaining it.
    """
    step = (step or "").strip()
    if not step:
        raise ValueError("step is required")
    if step not in STEP_CODES:
        # Accepting it would store a tick no screen reads, which looks like
        # the save having failed.
        raise ValueError(f"{step} is not in Tracking Admin")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT 1 FROM styles WHERE id = %s", (style_id,))
            if not cur.fetchone():
                raise ValueError(f"no style {style_id}")
            if done:
                cur.execute("""
                    INSERT INTO style_steps (style_id, step, done_by)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (style_id, step) DO UPDATE
                       SET done_by = EXCLUDED.done_by, done_at = now()
                    RETURNING step, done_by, done_at
                """, (style_id, step, (done_by or "").strip() or None))
                return dict(cur.fetchone())
            cur.execute(
                "DELETE FROM style_steps WHERE style_id = %s AND step = %s",
                (style_id, step))
            return {"step": step, "done_by": None, "done_at": None}


# ----------------------------------------------------------------- matrix
# The fields the Matrix screen collects: what the garment is, as opposed to
# what it costs. Weight is not in this list — it lives on style_sizes, not on
# the style, so update_matrix_fields takes it separately as weight_sm and
# grades the other sizes from it (see _set_weight_sm).
MATRIX_FIELDS = [
    # gauge_detail, not gauge: "gauge" is the single character inside the
    # style code (K57C3W542), and editing it here would silently rename the
    # style. The machine gauge is a spec — "3B + 3GG", "3GP" — and is what
    # the workbook's GG (MACHINE) row shows.
    {"key": "gauge_detail", "label": "GG (machine)"},
    # The Matrix construction, not the knit one on the Yarn screen — that is
    # styles.construction and is MACHINE KNIT on every style (FIXED).
    {"key": "matrix_construction", "label": "Construction"},
    {"key": "based_body", "label": "Base body"},
    # Armhole since 31 Dec 2026: inset, drop, raglan. The column keeps the name
    # it had. Long or short sleeve (sleeve_length) left the sheet the same day,
    # since the style's name says it; what was entered is still stored.
    {"key": "sleeve_category", "label": "Armhole"},
    {"key": "other_tags", "label": "Other"},
    # A closed list, unlike Yarn: these four are the whole vocabulary, and
    # each has a colour on the sheet. Nothing reads `choices` since the grid
    # stopped being editable (caveats §22) — the editor's own field offers
    # what is already in use — but this is where the vocabulary is written
    # down, and it is what a closed field here would read.
    {"key": "length_category", "label": "Length category",
     "choices": ["Cropped", "Super Cropped", "Biasa", "Long"]},
    # An override on the ends count, not a second copy of it: left empty the
    # sheet shows total_ends, and clearing this puts it back to that.
    {"key": "ply", "label": "Ply", "numeric": True, "from": "total_ends"},
    {"key": "yarn_type", "label": "Yarn", "options": "yarn_codes"},
]

# The highlighter bar. Not one of the attribute rows — it says nothing about
# the garment — but it is set from the same screen and saved the same way, so
# it is writable through the same endpoint.
HIGHLIGHT_COLOURS = ["green", "amber", "blue"]

# The ring round a past-season circle. Unlike the highlighter this is NOT a
# pen: orange is derived from the season links (repeats_two_past) and nothing
# writes it. Yellow is reserved for "ran before but unconfirmed", pending a
# definition of confirmed — docs/caveats.md §10. Kept in step with RING_MARKS
# in frontend/src/sections/SheetCard.jsx; frontend/test compares the two.
RING_MARKS = ["yellow", "orange"]

# The second bar. One colour today; a list so a second is CSS, not a migration.
BAND_COLOURS = ["purple"]

# The hand-applied marks a season can record a meaning for (mark_notes).
#
# These four are the marks nothing in the app derives: the band, whose star is
# part of it, and the three highlighter colours. Everything else a card
# draws — the number's channel colour, the repeat circles, a colourway's pen —
# is read off the data, so its meaning is fixed and lives in LegendKey.jsx.
# These mean whatever the team decided this season, and until somebody writes
# it down nobody but them can read the sheet.
#
# Kept in step with MARK_KEYS in frontend/src/sections/SheetCard.jsx.
MARK_KEYS = (
    [f"band-{c}" for c in BAND_COLOURS]
    + [f"hl-{c}" for c in HIGHLIGHT_COLOURS]
)


def mark_notes(season: str | None) -> dict[str, str]:
    """What this season's hand marks mean: {mark: note}.

    An empty answer is the ordinary one — no season has had its marks
    explained yet. The caller draws the mark either way; the note only
    tells the reader why it is there.
    """
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            season_id = _season_id(cur, season)
            if season_id is None:
                return {}
            cur.execute(
                "SELECT mark, note FROM mark_notes WHERE season_id = %s",
                (season_id,))
            return {r["mark"]: r["note"] for r in cur.fetchall()}


def set_mark_note(season: str | None, mark: str, note: str) -> dict[str, str]:
    """Write one mark's meaning, and give back the season's whole set.

    The whole set, because the Legend and every card read it together and a
    partial answer would leave the two disagreeing until the next load.

    An empty note deletes the row rather than storing a blank: "nobody has
    said" and "somebody said nothing" are the same fact, and one of them
    would otherwise sit in the table looking like an answer.
    """
    mark = _clean(mark)
    if mark not in MARK_KEYS:
        raise ValueError(
            f"{mark!r} is not a mark a note can hang on"
            f" — expected one of {', '.join(MARK_KEYS)}")
    note = _clean(note)
    with pool.connection() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            season_id = _season_id(cur, season)
            if season_id is None:
                raise LookupError(f"no season {season!r}")
            if note:
                cur.execute("""
                    INSERT INTO mark_notes (season_id, mark, note)
                         VALUES (%s, %s, %s)
                    ON CONFLICT (season_id, mark)
                      DO UPDATE SET note = EXCLUDED.note, updated_at = now()
                """, (season_id, mark, note))
            else:
                cur.execute(
                    "DELETE FROM mark_notes WHERE season_id = %s AND mark = %s",
                    (season_id, mark))
            cur.execute(
                "SELECT mark, note FROM mark_notes WHERE season_id = %s",
                (season_id,))
            return {r["mark"]: r["note"] for r in cur.fetchall()}

# Which channels a style sells through. The order is the order a click walks
# through them on the Matrix card's number, so BOTH — the plain, unhighlighted
# case — comes first.
#
# A style may also have no channel at all: 257 arrived from the workbook that
# way and a blank is not the same as BOTH. Nothing here sets it back to blank,
# because saying "sells through both" is an answer and leaving it empty is the
# absence of one; the cycle only ever moves between answers.
WHS_CHANNELS = ["BOTH", "000 ONLY", "SY ONLY"]

# The same fact written twice: the channel is what the IM calls it, the two
# flags are the tick boxes in the editor. They are not independent, and the
# workbook never disagreed with itself — 1,207 imported styles map exactly
# this way. So setting one sets the other, or the card and the editor show
# contradictory things about the same garment.
CHANNEL_SELLS = {
    "BOTH":     (True,  True),
    "000 ONLY": (False, True),
    "SY ONLY":  (True,  False),
}

# RING_KEYS is deliberately NOT here any more. The circle rings are computed
# from the season links (repeats_two_past), so accepting a written one would
# put a hand-set value underneath a derived one with nothing to say which the
# card was showing. The columns stay for now — the yellow rule is still open
# and may want somewhere to record a confirmation — but nothing writes them.
# The prices the Pricing Matrix writes. Kept apart from _MATRIX_NUMERIC
# because that one rounds to a whole number — int(float(text)) — which is
# right for an ends count and wrong for $115.50, where it would silently
# store $115 and show it back as if that was what was typed.
_MATRIX_MONEY = {
    "whls_line_price_usd", "whls_retail_price_usd", "sy_retail_price_usd",
    "final_sale_price_usd", "final_sample_price_usd", "price_000", "admin_pct",
}

_MATRIX_KEYS = ({f["key"] for f in MATRIX_FIELDS}
                | {"matrix_highlight", "matrix_band", "needs_photo", "photo_tbd", "notes"}
                | {"matrix_split", "photo_extend"}
                | {"whs_channel", "colorway_tag"}
                | _MATRIX_MONEY | {"finishing_location", "style_number"}
                | {"finishing_000", "finishing_sy", "no_xl"})

_MATRIX_NUMERIC = {f["key"] for f in MATRIX_FIELDS if f.get("numeric")}


def _set_weight_sm(cur, style_id: int, value) -> None:
    """Store the S/M weight and grade the other sizes from it.

    The same arithmetic as regradeSizes in the frontend's grading.js, so the
    Matrix screen and the style editor leave a style in the same state: M/L
    at x1.1, X/L at x1.21, X/S at the style's own factor. A size outside those
    four is left as it stands, and so is the finished weight of any size the
    style does not come in.

    S/M is added to the style's sizes if it is not there — the weight is
    stored on that row, and it is the one the others are graded from.
    Clearing it clears every graded size too, as the editor does.
    """
    text = "" if value is None else str(value).strip()
    if text == "":
        cur.execute(
            "UPDATE style_sizes ss SET finished_wt_kg = NULL FROM sizes z"
            " WHERE z.id = ss.size_id AND ss.style_id = %s"
            "   AND z.code IN ('S/M', 'M/L', 'X/L', 'X/S')", (style_id,))
        return
    weight = _num(text)
    if weight is None or not weight.is_finite() or weight < 0:
        raise ValueError("weight_sm must be a number of kilograms")

    size_id = get_or_create(cur, "sizes", "code", "S/M")
    cur.execute(
        "INSERT INTO style_sizes (style_id, size_id) VALUES (%s, %s)"
        " ON CONFLICT (style_id, size_id) DO NOTHING", (style_id, size_id))
    cur.execute(
        """
        UPDATE style_sizes ss
           SET finished_wt_kg = round(%s * CASE z.code
                   WHEN 'S/M' THEN 1
                   WHEN 'M/L' THEN 1.1
                   WHEN 'X/L' THEN 1.21
                   WHEN 'X/S' THEN s.xs_weight_factor
               END, 5)
          FROM sizes z, styles s
         WHERE z.id = ss.size_id AND s.id = ss.style_id
           AND ss.style_id = %s
           AND z.code IN ('S/M', 'M/L', 'X/L', 'X/S')
        """, (weight, style_id))


def update_matrix_fields(style_id: int, fields: dict) -> dict:
    """Write some of the Matrix attributes on one style.

    Only the keys given are touched, so the grid can save a single cell
    without sending — and risking overwriting — the rest of the row.
    weight_sm is accepted alongside the style's own columns and written to
    its sizes.
    """
    fields = dict(fields)
    has_weight = "weight_sm" in fields
    weight = fields.pop("weight_sm", None)
    # The style's name, typed on the card (22 Dec 2026). Taken out like the
    # weight because it is not a plain column write: a rename is recorded,
    # the way the style editor records one (save_style), so the old name
    # stays findable — in the history people read, and among the product's
    # identifiers, which is what an old sales line is matched on.
    has_name = "name" in fields
    new_name = None
    if has_name:
        new_name = re.sub(r"\s+", " ", str(fields.pop("name") or "")).strip().upper()
        if not new_name:
            raise ValueError("A style needs a name")
        if len(new_name) > 120:
            raise ValueError("That name is too long")
    unknown = set(fields) - _MATRIX_KEYS
    if unknown:
        raise ValueError(f"not a matrix field: {', '.join(sorted(unknown))}")
    if not fields and not has_weight and not has_name:
        raise ValueError("nothing to update")

    sets, args = [], []
    for key, value in fields.items():
        text = "" if value is None else str(value).strip()
        if key == "colorway_tag":
            # A code, not prose. The sheet prints TAG: C1 and never TAG: c1,
            # and the same scheme written two ways reads as two schemes — so
            # the case is settled here rather than left to whoever types it.
            text = text.upper()
        if key == "other_tags":
            text = tag_list(value) or ""
        if key in ("needs_photo", "photo_tbd", "photo_extend", "no_xl", "matrix_split"):
            # It arrives over JSON as a string, and "false" is a true one, so
            # the words are read rather than left to Python's truthiness.
            sets.append(f"{key} = %s")
            args.append(text.lower() in ("1", "true", "yes", "on"))
            continue
        if key in ("finishing_000", "finishing_sy"):
            # The sheet's two FAF / FAH rows. Checked here as well as by the
            # table, so a bad value is a message rather than a 500.
            text = text.upper()
            if text and text not in FINISHING_SIDES:
                raise ValueError(
                    f"{text!r} is not a finishing side"
                    f" — expected one of {', '.join(FINISHING_SIDES)}")
        # An emptied cell is "not known", whatever its type — stored as NULL
        # rather than "" so the sheet and the importer agree on what absent
        # looks like. Half the columns here arrived empty-string from the
        # importer and half NULL, and telling those apart helps nobody.
        if text == "":
            sets.append(f"{key} = NULL")
            continue
        if key == "matrix_band" and text and text not in BAND_COLOURS:
            raise ValueError(
                f"{text!r} is not a band colour"
                f" — expected one of {', '.join(BAND_COLOURS)}")
        if key == "matrix_highlight" and text and text not in HIGHLIGHT_COLOURS:
            raise ValueError(
                f"{text!r} is not a highlight colour"
                f" — expected one of {', '.join(HIGHLIGHT_COLOURS)}")
        # Checked, because this one is not decoration: the sell channel is read
        # by the sales reports, the IM export and the checklist's price step.
        if key == "whs_channel" and text and text not in WHS_CHANNELS:
            raise ValueError(
                f"{text!r} is not a sell channel"
                f" — expected one of {', '.join(WHS_CHANNELS)}")
        if key == "whs_channel" and text:
            # The tick boxes follow. Done here rather than left to the client
            # so it holds whoever writes the channel — the Matrix card's
            # number, the style editor, or an import.
            sy, whs = CHANNEL_SELLS[text]
            sets.append("sell_sy = %s"); args.append(sy)
            sets.append("sell_000 = %s"); args.append(whs)
        if key in _MATRIX_MONEY:
            amount = _num(text)
            if amount is None:
                raise ValueError(f"{key} must be an amount")
            args.append(amount)
        elif key in _MATRIX_NUMERIC:
            try:
                args.append(int(float(text)))
            except ValueError as exc:
                raise ValueError(f"{key} must be a number") from exc
        else:
            args.append(text)
        sets.append(f"{key} = %s")

    args.append(style_id)
    sets.append("updated_at = now()")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            was_no_xl = None
            if "no_xl" in fields:
                cur.execute("SELECT no_xl FROM styles WHERE id = %s FOR UPDATE",
                            (style_id,))
                was = cur.fetchone()
                was_no_xl = was["no_xl"] if was else None
            if has_name:
                # Read before the UPDATE overwrites it — afterwards the old
                # spelling is gone and there is nothing to record.
                cur.execute("SELECT style_name FROM styles WHERE id = %s FOR UPDATE",
                            (style_id,))
                was = cur.fetchone()
                if not was:
                    raise ValueError(f"no style {style_id}")
                _record_rename(cur, style_id, "style", was["style_name"], new_name)
                sets.insert(0, "style_name = %s")
                args.insert(0, new_name)
            # The style first, so an unknown id fails here rather than on the
            # sizes' foreign key.
            cur.execute(
                f"UPDATE styles SET {', '.join(sets)}"
                f" WHERE id = %s RETURNING id, "
                + ", ".join(sorted(_MATRIX_KEYS)), args)
            row = cur.fetchone()
            if not row:
                raise ValueError(f"no style {style_id}")
            row = dict(row)
            if has_name:
                # As the sheet reads it: matrix_rows calls it `name`.
                row["name"] = new_name
                _ensure_product(cur, style_id)
            # NO X/L pressed on the card is the same box as the style
            # page's, so it does the same to the sizes.
            if "no_xl" in fields and row["no_xl"] != was_no_xl:
                _assign_sizes(cur, style_id)
            if has_weight:
                _set_weight_sm(cur, style_id, weight)
                cur.execute(
                    "SELECT ss.finished_wt_kg FROM style_sizes ss"
                    " JOIN sizes z ON z.id = ss.size_id"
                    " WHERE ss.style_id = %s AND z.code = 'S/M'", (style_id,))
                sm = cur.fetchone()
                row["weight_sm"] = sm["finished_wt_kg"] if sm else None
            return row


def set_matrix_order(style_ids: list[int]) -> int:
    """Place these styles in this order, first to last.

    The list is the whole of one collection as the screen showed it, so the
    positions are rewritten rather than nudged — no gaps to run out of, and
    no arithmetic to get wrong when a card moves three places.
    """
    ids = [int(i) for i in style_ids]
    if not ids:
        return 0
    with transaction() as conn:
        with conn.cursor() as cur:
            # matrix_parked is cleared here rather than by its own call:
            # being given a position IS being placed, and a style that was
            # both numbered and parked would show in two places at once.
            cur.execute("""
                UPDATE styles s SET matrix_order = pos.ord, matrix_parked = false
                  FROM unnest(%s::bigint[]) WITH ORDINALITY AS pos(id, ord)
                 WHERE s.id = pos.id
            """, (ids,))
            return cur.rowcount


PLACEMENT_MAX = 8


def set_placement(season: str, collection: str, style_ids: list[int],
                  rows: list[int] | None) -> dict:
    """One collection's order and Placement's row sizes, saved together.

    Together because a style moved into another row changes both, and half of
    that is a layout nobody made. The order is the Matrix Master's own.
    """
    sizes = [int(n) for n in rows or []]
    if any(n < 1 or n > PLACEMENT_MAX for n in sizes):
        raise ValueError(f"A row holds 1 to {PLACEMENT_MAX} styles")
    ids = [int(i) for i in style_ids]
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE collections c SET placement_rows = %s::smallint[]
                  FROM seasons se
                 WHERE se.id = c.season_id AND se.code = %s AND c.name = %s
                RETURNING c.id
            """, (sizes or None, season, collection))
            found = cur.fetchone()
            if not found:
                raise LookupError(f"No collection {collection} in {season}")
            cur.execute("""
                UPDATE styles s SET matrix_order = pos.ord
                  FROM unnest(%s::bigint[]) WITH ORDINALITY AS pos(id, ord)
                 WHERE s.id = pos.id AND s.collection_id = %s
            """, (ids, found[0]))
            return {"placed": cur.rowcount, "rows": sizes or None}


def clear_matrix_order(style_ids: list[int]) -> int:
    """Back to name order for these styles."""
    ids = [int(i) for i in style_ids]
    if not ids:
        return 0
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE styles SET matrix_order = NULL WHERE id = ANY(%s)",
                (ids,))
            return cur.rowcount


# Which column holds each sheet's own running order. A dict, not a format
# string built from whatever arrived: the sheet name comes off the wire, and
# the only names that can reach a SQL statement are these two. Placement
# had one until 29 Dec 2026 and is now the Matrix Master's order
# (set_placement).
#
# 'shoot' is deliberately absent. It keeps the Matrix Master numbering —
# those numbers are what the photographer calls out, and a sheet that
# renumbered them would be giving two names to one garment.
AV_ORDER_COLUMN = {"syav": "syav_order", "000av": "av000_order"}


def _av_column(sheet: str) -> str:
    """The order column for a sheet name, or a ValueError naming them."""
    try:
        return AV_ORDER_COLUMN[sheet]
    except KeyError:
        raise ValueError(
            f"{sheet!r} has no running order of its own"
            f" — expected one of {', '.join(sorted(AV_ORDER_COLUMN))}") from None


def set_av_order(sheet: str, style_ids: list[int]) -> int:
    """Place these styles on one of those sheets, first to last.

    The whole block is sent, as with set_matrix_order, so the server never
    has to work out what the screen meant by "third" — and so a block is
    either wholly placed or wholly inherited. A half-numbered block would
    sort its placed cards first and its unplaced ones after, which is not
    what anybody dragging one card meant to say.

    matrix_order is untouched. Arranging SY-AV is a statement about SY-AV;
    the Matrix Master is the agreed running order and a photo session does
    not get to rewrite it.
    """
    col = _av_column(sheet)
    ids = [int(i) for i in style_ids]
    if not ids:
        return 0
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(f"""
                UPDATE styles s SET {col} = pos.ord
                  FROM unnest(%s::bigint[]) WITH ORDINALITY AS pos(id, ord)
                 WHERE s.id = pos.id
            """, (ids,))
            return cur.rowcount


def clear_av_order(sheet: str, style_ids: list[int]) -> int:
    """Back to the Matrix Master order for these styles on this sheet."""
    col = _av_column(sheet)
    ids = [int(i) for i in style_ids]
    if not ids:
        return 0
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"UPDATE styles SET {col} = NULL WHERE id = ANY(%s)", (ids,))
            return cur.rowcount


def yarn_codes(min_colours: int = 5) -> list[str]:
    """The yarn codes worth offering in a list, commonest first.

    Taken from the prefix on yarn_colors.name — "YCA ALMOND BUTTER - 872" is
    a YCA — because the prefix column exists but was never populated by the
    importer.

    Filtered by how many colours carry the code. The table also holds trims
    and zips under names like "XZIPAB-J4534-65CM-CASHEW", each appearing once;
    a threshold separates the codes that are really in use from the one-offs
    without anyone having to keep a hand-written list in step.
    """
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT split_part(btrim(name), ' ', 1) AS code, count(*) AS n
                  FROM yarn_colors
                 WHERE name IS NOT NULL AND btrim(name) <> ''
                 GROUP BY 1
                HAVING count(*) >= %s
                 ORDER BY n DESC, code
            """, (min_colours,))
            return [r[0] for r in cur.fetchall()]


# The yarn materials. A colour's name always opens with one of these —
# "YCA SCARLET MACAW - 690" — per the team; it is also what the YARN
# ANALYSIS sheets are named after. The board shows ONLY names that
# start this way: a whitelist, not a trim blacklist, because the BOM
# import also swept in annotations ("HOLD RELEASE", "CANCEL RELEASE"),
# haberdashery ("ELASTIC90 BLACK", "BENANG JAHIT") and orphans ("TBD",
# "YELLOW") that no blacklist would ever finish enumerating.
_YARN_MATERIALS = ("YY", "YST", "YCA", "YAC", "YTX", "YP", "BJ")


def _is_yarn(name) -> bool:
    return str(name or "").strip().split(" ", 1)[0].upper() in _YARN_MATERIALS


# The YARN ANALYSIS status column per season, best first. The tabs disagree:
# YCA keeps an old and a new S27 column, YAC spells one "S27 YARN STATUS NEW"
# with no dash, and F26 has a NEW and an OLD. The newest wins, as PPIC reads
# it — the old ones stay in the batch for anyone who wants the history.
SEASON_COLS = {
    "S26": ("S26 YARN STATUS",),
    "F26": ("F26 YARN STATUS - NEW", "F26 YARN STATUS", "F26 YARN STATUS - OLD"),
    "S27": ("S27 YARN STATUS - NEW", "S27 YARN STATUS NEW", "S27 YARN STATUS",
            "S27 YARN STATUS - OLD"),
    "F27": ("F27 YARN STATUS",),
    "S28": ("S28 YARN STATUS",),
}


def _palette_per_season(status: dict | None) -> dict:
    """{season: the status PPIC wrote}, for the seasons the board groups by."""
    out = {}
    for season, cols in SEASON_COLS.items():
        for col in cols:
            value = (status or {}).get(col)
            if value:
                out[season] = value
                break
    return out


def color_table() -> dict:
    """The Color Table: every yarn colour, grouped by palette.

    Only real yarns via _is_yarn — trims and the import's stray rows are
    in yarn_colors because the importer put every BOM line there, not
    because anyone thinks of them as colours. They stay in the table
    (their BOM lines are real); the split (docs/yarn-split.md) is where
    they get reclassified rather than hidden.

    The kilos are NOT on yarn_colors any more (0031). They come from the
    newest loaded YARN ANALYSIS batch through v_yarn_stock_latest, so the
    figures have a file, a stock date and a sha256 behind them, and a
    re-import can never overwrite something a person typed: the two live in
    different tables. `source` is that provenance, for the page to show, and
    `queue` is how many rows of that file nobody could place.

    style_count comes along so the page can say which swatches are actually
    knitted with, without a request per colour. The full style list is a
    separate call (color_styles) made on demand: 676 colours times a style
    list would be most of the payload for rows nobody hovers.
    """
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, name FROM yarn_palettes"
                        " ORDER BY sort_order, name")
            palettes = [{"id": r[0], "name": r[1], "colors": []}
                        for r in cur.fetchall()]
            by_id = {p["id"]: p for p in palettes}
            cur.execute("""
                SELECT y.id, y.name, y.palette_id, y.hex,
                       l.qty_with_proj, l.qty_without_proj,
                       l.qty_with_proj_3m, l.qty_without_proj_3m,
                       l.o4_now, l.on_hand_kg, c.family,
                       COALESCE(u.n, 0), l.detail->'status'
                  FROM yarn_colors y
                  LEFT JOIN v_yarn_stock_latest l ON l.yarn_color_id = y.id
                  LEFT JOIN colors c ON c.id = y.color_id
                  LEFT JOIN (SELECT cy.yarn_color_id,
                                    count(DISTINCT sc.style_id) AS n
                               FROM colorway_yarns cy
                               JOIN style_colorways sc ON sc.id = cy.colorway_id
                              GROUP BY cy.yarn_color_id) u
                         ON u.yarn_color_id = y.id
                 ORDER BY y.name
            """)
            unsorted = []
            for (cid, name, pal, hexv, qw, qo, qw3, qo3,
                 o4, on_hand, family, n, status) in cur.fetchall():
                if not _is_yarn(name):
                    continue
                row = {
                    "id": cid, "name": name, "hex": hexv,
                    "palette_id": pal if pal in by_id else None,
                    "qty_with_proj": float(qw) if qw is not None else None,
                    "qty_without_proj": float(qo) if qo is not None else None,
                    "qty_with_proj_3m": float(qw3) if qw3 is not None else None,
                    "qty_without_proj_3m": float(qo3) if qo3 is not None else None,
                    "o4": o4, "on_hand": float(on_hand) if on_hand is not None else None,
                    "family": family,
                    "pal": _palette_per_season(status),
                    "style_count": n,
                }
                (by_id[pal]["colors"] if pal in by_id else unsorted).append(row)
            changes = open_changes(cur)
            return {"palettes": palettes, "unsorted": unsorted,
                    "source": stock_source(cur), "queue": review_counts(cur),
                    # The deltas ride along with the board so a swatch can
                    # show what the open changes would leave it with, without
                    # a second request per colour.
                    "changes": {"delta": changes["delta"],
                                "subs": len(changes["subs"]),
                                "proposals": len(changes["proposals"])}}


def stock_source(cur) -> dict:
    """Which file the figures on the board come from, and when it was read."""
    cur.execute("""
        SELECT b.id, b.file_name, b.file_modified_at, b.loaded_at, b.notes,
               (SELECT max(stock_on) FROM yarn_stock_lines WHERE batch_id = b.id),
               (SELECT count(*) FROM yarn_stock_lines WHERE batch_id = b.id),
               (SELECT count(*) FROM yarn_stock_lines
                 WHERE batch_id = b.id AND yarn_color_id IS NOT NULL)
          FROM import_batches b
         WHERE b.id = latest_import_batch('yarn_analysis')
    """)
    row = cur.fetchone()
    if row is None:
        return {}
    return {"batch_id": row[0], "file": row[1],
            "file_modified": row[2].isoformat() if row[2] else None,
            "loaded_at": row[3].isoformat() if row[3] else None,
            "notes": row[4] or [],
            "stock_on": row[5].isoformat() if row[5] else None,
            "rows": row[6], "placed": row[7]}


def review_counts(cur) -> dict:
    """Open questions per rule, for the badge on the page."""
    cur.execute("""
        SELECT r.code, r.severity, r.title, count(i.id) FILTER (WHERE i.status = 'open')
          FROM review_rules r
          LEFT JOIN review_items i ON i.rule_code = r.code
         GROUP BY r.code, r.severity, r.title, r.code
         ORDER BY r.code
    """)
    rules = [{"code": r[0], "severity": r[1], "title": r[2], "open": r[3]}
             for r in cur.fetchall()]
    return {"open": sum(r["open"] for r in rules), "rules": rules}


def review_queue(status: str = "open", limit: int = 400) -> list[dict]:
    """The queue itself: what a load could not place, newest sighting first.

    Each item carries the candidates the resolver already found, so the
    answer is usually a click rather than a search.
    """
    if status not in ("open", "confirmed", "dismissed", "all"):
        raise ValueError("status must be open, confirmed, dismissed or all")
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT i.id, i.rule_code, r.severity, r.title, r.description,
                       i.raw_value, i.locator, i.detail, i.status,
                       i.seen_at, b.file_name
                  FROM review_items i
                  JOIN review_rules r ON r.code = i.rule_code
                  LEFT JOIN import_batches b ON b.id = i.batch_id
                 WHERE (%s = 'all' OR i.status = %s)
                 ORDER BY (r.severity = 'error') DESC, i.rule_code, i.raw_value
                 LIMIT %s
            """, (status, status, int(limit)))
            return [{"id": r[0], "rule": r[1], "severity": r[2], "title": r[3],
                     "description": r[4], "raw": r[5], "locator": r[6],
                     "detail": r[7] or {}, "status": r[8],
                     "seen_at": r[9].isoformat() if r[9] else None,
                     "file": r[10]}
                    for r in cur.fetchall()]


def answer_review(item_id: int, yarn_color_id: int | None, who: str | None = None,
                  dismiss: bool = False) -> dict:
    """Answer one question: this text means that yarn, or leave it alone.

    Confirming writes the alias, so the answer holds for every load after
    this one — that is the whole point of the queue. Dismissing closes the
    item without teaching the resolver anything, for a row that is simply
    not ours.
    """
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT raw_value, status FROM review_items WHERE id = %s",
                        (int(item_id),))
            row = cur.fetchone()
            if row is None:
                raise ValueError("No such review item")
            raw, status = row
            if status != "open":
                raise ValueError(f"That question is already {status}")
            if dismiss:
                cur.execute("UPDATE review_items SET status = 'dismissed',"
                            " closed_at = now(), closed_by = %s WHERE id = %s",
                            (who, int(item_id)))
                return {"ok": True, "status": "dismissed"}
            if yarn_color_id in (None, ""):
                raise ValueError("Pick the yarn this text means")
            cur.execute("SELECT name FROM yarn_colors WHERE id = %s",
                        (int(yarn_color_id),))
            yarn = cur.fetchone()
            if yarn is None:
                raise ValueError("No such colour")
            cur.execute("""
                INSERT INTO yarn_aliases (alias_text, source_code, yarn_color_id,
                                          confirmed_by, note)
                VALUES (%s, 'yarn_analysis', %s, %s, 'confirmed in the review queue')
                ON CONFLICT (alias_text, source_code) DO UPDATE
                   SET yarn_color_id = EXCLUDED.yarn_color_id,
                       confirmed_by = EXCLUDED.confirmed_by,
                       confirmed_at = now()
            """, (raw, int(yarn_color_id), who))
            cur.execute("UPDATE review_items SET status = 'confirmed',"
                        " closed_at = now(), closed_by = %s WHERE id = %s",
                        (who, int(item_id)))
            # The figure is in the batch already; point it at the yarn now so
            # the board shows it without waiting for the next import.
            cur.execute("""
                UPDATE yarn_stock_lines l
                   SET yarn_color_id = %s, resolved_by = 'alias'
                 WHERE l.batch_id = latest_import_batch('yarn_analysis')
                   AND upper(btrim(regexp_replace(l.yarn_text, '\\s+', ' ', 'g'))) = %s
                   AND l.yarn_color_id IS NULL
                   AND NOT EXISTS (SELECT 1 FROM yarn_stock_lines k
                                    WHERE k.batch_id = l.batch_id
                                      AND k.yarn_color_id = %s)
            """, (int(yarn_color_id), raw, int(yarn_color_id)))
            return {"ok": True, "status": "confirmed",
                    "yarn": yarn[0], "lines_placed": cur.rowcount}


def color_styles(color_id: int) -> list[dict]:
    """The styles knitted with one yarn colour, newest season first.

    What the hover card shows. DISTINCT because a colour sits in several
    slots of several colourways of the same style, and the question is
    "which styles", not "how many lines".
    """
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT DISTINCT s.id, se.code, s.style_name, se.season_number
                  FROM colorway_yarns cy
                  JOIN style_colorways sc ON sc.id = cy.colorway_id
                  JOIN styles s ON s.id = sc.style_id
                  JOIN seasons se ON se.id = s.season_id
                 WHERE cy.yarn_color_id = %s
                 ORDER BY se.season_number DESC, s.style_name
            """, (int(color_id),))
            return [{"style_id": r[0], "season": r[1], "style_name": r[2]}
                    for r in cur.fetchall()]


def create_palette(name: str) -> dict:
    """Make a palette, or hand back the one that already has that name.

    Idempotent on purpose: the second person to type "Open Color" means the
    same group, not an error.
    """
    name = str(name or "").strip()
    if not name:
        raise ValueError("A palette needs a name")
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                INSERT INTO yarn_palettes (name) VALUES (%s)
                ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
                RETURNING id, name
            """, (name,))
            row = cur.fetchone()
            return {"id": row[0], "name": row[1]}


# ---------------------------------------------------------------- changes
# A sub has to stay inside the yarn type: YST and YY are the same yarn in two
# counts, YP and YTX likewise, and nothing else is interchangeable. Proposing
# acrylic where cotton is knitted is not a colour decision.
_YARN_GROUP = {"YST": "yst", "YY": "yst", "YCA": "yca", "YAC": "yac",
               "YP": "yp", "YTX": "yp", "BJ": "bj"}


def _group(name) -> str:
    return _YARN_GROUP.get(str(name or "").strip().split(" ", 1)[0].upper(), "?")


def _yarn(cur, color_id: int) -> tuple[int, str]:
    cur.execute("SELECT id, name FROM yarn_colors WHERE id = %s", (int(color_id),))
    row = cur.fetchone()
    if row is None:
        raise ValueError("No such colour")
    return row[0], row[1]


def _same_group(a: str, b: str) -> None:
    if _group(a) != _group(b) or _group(a) == "?":
        raise ValueError(f"Different yarn type: {a.split(' ')[0]} cannot stand in "
                         f"for {b.split(' ')[0]}")


def open_changes(cur) -> dict:
    """Every open sub and proposal, and what they do to each yarn's AV.

    The delta is the whole point: a colour short by 40 kg that two open
    changes have already covered is not short any more, and the board has
    to say so before anyone orders yarn.
    """
    cur.execute("""
        SELECT id, short_id, short_label, sub_id, sub_label, kg, note, who,
               created_at
          FROM yarn_subs WHERE status = 'open' ORDER BY id
    """)
    subs = [{"id": r[0], "short_id": r[1], "short_label": r[2], "sub_id": r[3],
             "sub_label": r[4], "kg": float(r[5]), "note": r[6], "who": r[7],
             "created_at": r[8].isoformat() if r[8] else None}
            for r in cur.fetchall()]
    cur.execute("""
        SELECT p.id, p.colorway_id, p.season, p.style_name, p.colorway_name,
               p.slots, p.from_id, p.from_label, p.to_id, p.to_label, p.kg,
               p.note, p.who, p.created_at
          FROM yarn_proposals p WHERE p.status = 'open' ORDER BY p.id
    """)
    proposals = [{"id": r[0], "colorway_id": r[1], "season": r[2],
                  "style_name": r[3], "colorway_name": r[4], "slots": r[5],
                  "from_id": r[6], "from_label": r[7], "to_id": r[8],
                  "to_label": r[9], "kg": float(r[10]) if r[10] is not None else None,
                  "note": r[11], "who": r[12],
                  "created_at": r[13].isoformat() if r[13] else None}
                 for r in cur.fetchall()]

    # The short colour gains the kilos, the colour standing in gives them up.
    delta: dict[int, float] = {}
    for s in subs:
        delta[s["short_id"]] = delta.get(s["short_id"], 0) + s["kg"]
        delta[s["sub_id"]] = delta.get(s["sub_id"], 0) - s["kg"]
    for p in proposals:
        if p["kg"]:
            delta[p["from_id"]] = delta.get(p["from_id"], 0) + p["kg"]
            delta[p["to_id"]] = delta.get(p["to_id"], 0) - p["kg"]
    return {"subs": subs, "proposals": proposals,
            "delta": {str(k): round(v, 2) for k, v in delta.items() if v}}


def color_changes() -> dict:
    with pool.connection() as conn:
        with conn.cursor() as cur:
            return open_changes(cur)


def change_history(limit: int = 200) -> list[dict]:
    """Closed subs and proposals, newest first — why we stopped proposing it."""
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT 'sub' AS kind, id, short_label, sub_label, kg, status,
                       closed_at, closed_by, note, who, created_at, NULL, NULL
                  FROM yarn_subs WHERE status <> 'open'
                UNION ALL
                SELECT 'proposal', id, from_label, to_label, kg, status,
                       closed_at, closed_by, note, who, created_at,
                       season, style_name
                  FROM yarn_proposals WHERE status <> 'open'
                 ORDER BY closed_at DESC NULLS LAST
                 LIMIT %s
            """, (int(limit),))
            return [{"kind": r[0], "id": r[1], "from": r[2], "to": r[3],
                     "kg": float(r[4]) if r[4] is not None else None,
                     "status": r[5],
                     "closed_at": r[6].isoformat() if r[6] else None,
                     "closed_by": r[7], "note": r[8], "who": r[9],
                     "created_at": r[10].isoformat() if r[10] else None,
                     "season": r[11], "style_name": r[12]}
                    for r in cur.fetchall()]


def save_sub(short_id: int, sub_id: int, kg, who=None, note=None) -> dict:
    """Use `kg` of `sub_id` to cover `short_id`. kg 0 withdraws the pair.

    One open sub per pair: saving again replaces the old one, which is kept
    as history rather than edited.
    """
    try:
        kg = round(float(kg), 2)
    except (TypeError, ValueError) as exc:
        raise ValueError("Kilos must be a number") from exc
    if kg < 0 or kg > 100000:
        raise ValueError("Kilos must be between 0 and 100,000")
    with transaction() as conn:
        with conn.cursor() as cur:
            short_id, short_label = _yarn(cur, short_id)
            sub_id, sub_label = _yarn(cur, sub_id)
            if short_id == sub_id:
                raise ValueError("A colour cannot stand in for itself")
            _same_group(sub_label, short_label)
            cur.execute("SELECT id FROM yarn_subs WHERE status = 'open'"
                        "   AND short_id = %s AND sub_id = %s", (short_id, sub_id))
            cur_row = cur.fetchone()
            if cur_row:
                cur.execute("UPDATE yarn_subs SET status = %s, closed_at = now(),"
                            " closed_by = %s WHERE id = %s",
                            ("withdrawn" if kg == 0 else "replaced", who, cur_row[0]))
            if kg == 0:
                return {"ok": True, "withdrawn": cur_row[0] if cur_row else None}
            cur.execute("""
                INSERT INTO yarn_subs (short_id, short_label, sub_id, sub_label,
                                       kg, note, who)
                VALUES (%s, %s, %s, %s, %s, %s, %s) RETURNING id
            """, (short_id, short_label, sub_id, sub_label, kg,
                  (note or None), (who or None)))
            return {"ok": True, "id": cur.fetchone()[0],
                    "replaced": cur_row[0] if cur_row else None}


def withdraw_sub(sub_row_id: int, who=None) -> dict:
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("UPDATE yarn_subs SET status = 'withdrawn',"
                        " closed_at = now(), closed_by = %s"
                        " WHERE id = %s AND status = 'open'",
                        (who, int(sub_row_id)))
            if cur.rowcount == 0:
                raise ValueError("That sub is not open")
    return {"ok": True}


def color_colorways(color_id: int) -> list[dict]:
    """The colourways knitted with this colour, with any open proposal.

    What the panel lists under the styles: a proposal is made against one
    colourway, not against a style, because that is where a yarn sits.
    """
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT sc.id, se.code, s.style_name, sc.ws_tag_color,
                       array_agg(cy.slot ORDER BY cy.slot),
                       p.id, p.to_id, p.to_label, p.kg, s.id
                  FROM colorway_yarns cy
                  JOIN style_colorways sc ON sc.id = cy.colorway_id
                  JOIN styles s ON s.id = sc.style_id
                  JOIN seasons se ON se.id = s.season_id
                  LEFT JOIN yarn_proposals p
                         ON p.colorway_id = sc.id AND p.from_id = cy.yarn_color_id
                        AND p.status = 'open'
                 WHERE cy.yarn_color_id = %s
                 GROUP BY sc.id, se.code, s.id, s.style_name, sc.ws_tag_color,
                          se.season_number, p.id, p.to_id, p.to_label, p.kg
                 ORDER BY se.season_number DESC, s.style_name
            """, (int(color_id),))
            return [{"colorway_id": r[0], "season": r[1], "style_name": r[2],
                     "colorway_name": r[3], "slots": r[4], "style_id": r[9],
                     "proposal": ({"id": r[5], "to_id": r[6], "to_label": r[7],
                                   "kg": float(r[8]) if r[8] is not None else None}
                                  if r[5] else None)}
                    for r in cur.fetchall()]


def save_proposal(colorway_id: int, from_id: int, to_id: int, kg=None,
                  who=None, note=None) -> dict:
    """Propose `to_id` instead of `from_id` in one colourway.

    Proposing the original yarn back (to_id == from_id) withdraws the open
    proposal — the ERP's gesture of dropping a swatch back where it came
    from, in a form that also works from a select.
    """
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT sc.id, se.code, s.style_name, sc.ws_tag_color,
                       array_agg(cy.slot ORDER BY cy.slot)
                  FROM style_colorways sc
                  JOIN styles s ON s.id = sc.style_id
                  JOIN seasons se ON se.id = s.season_id
                  JOIN colorway_yarns cy ON cy.colorway_id = sc.id
                 WHERE sc.id = %s AND cy.yarn_color_id = %s
                 GROUP BY sc.id, se.code, s.style_name, sc.ws_tag_color
            """, (int(colorway_id), int(from_id)))
            cw = cur.fetchone()
            if cw is None:
                raise ValueError("That colourway does not knit with this colour")
            from_id, from_label = _yarn(cur, from_id)
            to_id, to_label = _yarn(cur, to_id)

            cur.execute("SELECT id FROM yarn_proposals WHERE status = 'open'"
                        "   AND colorway_id = %s AND from_id = %s",
                        (int(colorway_id), from_id))
            cur_row = cur.fetchone()
            if to_id == from_id:
                if cur_row:
                    cur.execute("UPDATE yarn_proposals SET status = 'withdrawn',"
                                " closed_at = now(), closed_by = %s WHERE id = %s",
                                (who, cur_row[0]))
                return {"ok": True, "withdrawn": cur_row[0] if cur_row else None}

            _same_group(to_label, from_label)
            # What this colourway would knit with after the OTHER open
            # proposals on it: the yarns it has, less the ones proposed away,
            # plus the ones proposed in. Proposing a yarn it already uses
            # would merge two slots into one, silently.
            cur.execute("SELECT yarn_color_id FROM colorway_yarns WHERE colorway_id = %s",
                        (int(colorway_id),))
            yarns = {r[0] for r in cur.fetchall()}
            cur.execute("""SELECT from_id, to_id FROM yarn_proposals
                            WHERE status = 'open' AND colorway_id = %s AND from_id <> %s""",
                        (int(colorway_id), from_id))
            others = cur.fetchall()
            rest = (yarns - {from_id} - {o[0] for o in others}) | {o[1] for o in others}
            if to_id in rest:
                raise ValueError("This colourway already knits with that colour")

            if kg in (None, ""):
                kilos = None
            else:
                try:
                    kilos = round(float(kg), 2)
                except (TypeError, ValueError) as exc:
                    raise ValueError("Kilos must be a number") from exc
                if kilos < 0 or kilos > 100000:
                    raise ValueError("Kilos must be between 0 and 100,000")

            if cur_row:
                cur.execute("UPDATE yarn_proposals SET status = 'replaced',"
                            " closed_at = now(), closed_by = %s WHERE id = %s",
                            (who, cur_row[0]))
            cur.execute("""
                INSERT INTO yarn_proposals (colorway_id, season, style_name,
                    colorway_name, slots, from_id, from_label, to_id, to_label,
                    kg, note, who)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id
            """, (cw[0], cw[1], cw[2], cw[3],
                  ",".join(f"C{s}" for s in cw[4]), from_id, from_label,
                  to_id, to_label, kilos, (note or None), (who or None)))
            return {"ok": True, "id": cur.fetchone()[0],
                    "replaced": cur_row[0] if cur_row else None}


def withdraw_proposal(proposal_id: int, who=None) -> dict:
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("UPDATE yarn_proposals SET status = 'withdrawn',"
                        " closed_at = now(), closed_by = %s"
                        " WHERE id = %s AND status = 'open'",
                        (who, int(proposal_id)))
            if cur.rowcount == 0:
                raise ValueError("That proposal is not open")
    return {"ok": True}


# PPIC writes substitutes in prose: "Platinum, Shelter grey, Silver lining".
# Split on the separators they use, then match each piece against the colour
# names of the same yarn type. Nothing is matched across types, and a piece
# that matches nothing is simply not offered.
_SPLIT = re.compile(r",|/|;|&|\bVS\b|\bOR\b|\bAND\b|\bTHEN\b|\?", re.I)
_STRIP = re.compile(r"\bY(ST|CA|AC|Y|P|TX)\b|-?\s*\d{3,4}\b|\(.*?\)", re.I)


def _colour_key(text: str) -> str:
    """A colour name as both spellings write it. GRAY and GREY are the same
    colour and the two spellings are both in use on both sides."""
    return re.sub(r"\bGREY\b", "GRAY", " ".join(str(text or "").split()).upper())


def sub_candidates(color_id: int) -> list[dict]:
    """Substitutes PPIC named for this yarn, matched to colours we have.

    Theirs is the only opinion here: no colour distance, no cleverness. The
    notes come from the loaded batch, so they change when the file does.
    """
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT y.name,
                       l.detail->'notes'->>'POTENTIAL SUBS',
                       l.detail->'notes'->>'COLOR LOOK SIMILAR'
                  FROM yarn_colors y
                  LEFT JOIN v_yarn_stock_latest l ON l.yarn_color_id = y.id
                 WHERE y.id = %s
            """, (int(color_id),))
            row = cur.fetchone()
            if row is None:
                raise ValueError("No such colour")
            name, subs_note, similar_note = row
            group = _group(name)

            # Every colour of the same yarn type, by colour name.
            cur.execute("""
                SELECT y.id, y.name, c.name,
                       l.qty_without_proj, l.qty_with_proj
                  FROM yarn_colors y
                  JOIN colors c ON c.id = y.color_id
                  LEFT JOIN v_yarn_stock_latest l ON l.yarn_color_id = y.id
                 WHERE y.id <> %s
            """, (int(color_id),))
            by_colour: dict[str, dict] = {}
            for cid, label, colour, av, avp in cur.fetchall():
                if _group(label) != group:
                    continue
                by_colour.setdefault(_colour_key(colour), {
                    "id": cid, "name": label,
                    "av": float(av) if av is not None else None,
                    "av_proj": float(avp) if avp is not None else None})

            out, seen, missing = [], set(), []
            for note, why in ((subs_note, "subs"), (similar_note, "similar")):
                if not note:
                    continue
                for piece in _SPLIT.split(note):
                    key = _colour_key(_STRIP.sub(" ", piece))
                    if len(key) < 3:
                        continue
                    hit = by_colour.get(key)
                    if hit is None:
                        # PPIC abbreviates ("GUNMETA"): one unique prefix match
                        # is an answer, two is a guess and is left alone.
                        near = [v for k, v in by_colour.items() if k.startswith(key)]
                        hit = near[0] if len(near) == 1 and len(key) >= 5 else None
                    if hit is None:
                        # Named by PPIC, not a yarn of ours — most of their
                        # catalogue is not in our BOM. Say so rather than
                        # drop it, or the note looks unread.
                        missing.append(piece.strip())
                    elif hit["id"] not in seen:
                        seen.add(hit["id"])
                        out.append({**hit, "why": why, "as_written": piece.strip()})
            return {"notes": {"subs": subs_note, "similar": similar_note},
                    "candidates": out, "unmatched": missing}


def changes_csv() -> str:
    """The open changes as the team writes them in NOTE PERUBAHAN.

    Each row carries the AV of both colours now and after every open change,
    because the question an approver asks is "and then what is left".
    """
    import csv as _csv
    import io as _io

    with pool.connection() as conn:
        with conn.cursor() as cur:
            changes = open_changes(cur)
            cur.execute("""
                SELECT yarn_color_id, qty_with_proj FROM v_yarn_stock_latest
            """)
            av = {r[0]: (float(r[1]) if r[1] is not None else None)
                  for r in cur.fetchall()}

    delta = {int(k): v for k, v in changes["delta"].items()}

    def pair(yid):
        now = av.get(yid)
        if now is None:
            return "", ""
        return f"{now:.1f}", f"{now + delta.get(yid, 0):.1f}"

    buf = _io.StringIO()
    w = _csv.writer(buf, delimiter=";")
    w.writerow(["DATE", "STATUS", "SEASON", "STYLE", "COLOURWAY", "SLOT",
                "FROM YARN", "TO YARN", "KG MOVED", "AV FROM NOW",
                "AV FROM AFTER", "AV TO NOW", "AV TO AFTER", "NOTE", "BY"])
    for p in changes["proposals"]:
        fa, fb = pair(p["from_id"])
        ta, tb = pair(p["to_id"])
        w.writerow([(p["created_at"] or "")[:10], "SUB COLOR (PROPOSAL)",
                    p["season"] or "", p["style_name"] or "",
                    p["colorway_name"] or "", p["slots"] or "",
                    p["from_label"], p["to_label"],
                    f"{p['kg']:.2f}" if p["kg"] else "",
                    fa, fb, ta, tb, p["note"] or "", p["who"] or ""])
    for s in changes["subs"]:
        fa, fb = pair(s["short_id"])
        ta, tb = pair(s["sub_id"])
        w.writerow([(s["created_at"] or "")[:10], "SUB COLOR (KG)", "", "", "", "",
                    s["short_label"], s["sub_label"], f"{s['kg']:.2f}",
                    fa, fb, ta, tb, s["note"] or "", s["who"] or ""])
    # A BOM so Excel opens it as UTF-8 without being asked.
    return "﻿" + buf.getvalue()


# ---------------------------------------------------------------- CSAT
_CSAT_NAME = re.compile(r"^(default|page-([2-9]|[1-9]\d{1,2}))$")


def csat_pages() -> dict:
    """The pages, in order, with how many colours each holds."""
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT name, title, focus_id, jsonb_array_length(items), updated_at
                  FROM csat_pages ORDER BY
                       (CASE WHEN name = 'default' THEN 1
                             ELSE substr(name, 6)::int END)
            """)
            return {"pages": [{"name": r[0], "title": r[1], "focus_id": r[2],
                               "n": r[3],
                               "updated_at": r[4].isoformat() if r[4] else None}
                              for r in cur.fetchall()]}


def csat_page(name: str = "default") -> dict:
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT name, title, focus_id, items, updated_at, updated_by"
                        "  FROM csat_pages WHERE name = %s", (name,))
            row = cur.fetchone()
            if row is None:
                return {"name": name, "title": None, "focus_id": None,
                        "items": [], "updated_at": None, "updated_by": None}
            return {"name": row[0], "title": row[1], "focus_id": row[2],
                    "items": row[3] or [],
                    "updated_at": row[4].isoformat() if row[4] else None,
                    "updated_by": row[5]}


def save_csat(name: str, items, title=None, focus_id=None, who=None) -> dict:
    """Place up to 300 colours on one page. x is a share of the width."""
    name = str(name or "default")
    if not _CSAT_NAME.match(name):
        raise ValueError('A page is "default" or "page-<n>"')
    if not isinstance(items, list) or len(items) > 300:
        raise ValueError("A page holds at most 300 colours")
    clean, seen = [], set()
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM yarn_colors")
            known = {r[0] for r in cur.fetchall()}
            for it in items:
                try:
                    y, x, top = int(it["y"]), float(it["x"]), float(it["top"])
                except (KeyError, TypeError, ValueError) as exc:
                    raise ValueError("Each colour needs y, x and top") from exc
                if y in known and y not in seen:
                    seen.add(y)
                    clean.append({"y": y, "x": round(min(max(x, 0.0), 1.0), 4),
                                  "top": round(min(max(top, 0.0), 20000.0), 1)})
            if focus_id not in (None, "") and int(focus_id) not in known:
                focus_id = None
            cur.execute("""
                INSERT INTO csat_pages (name, title, focus_id, items, updated_at, updated_by)
                VALUES (%s, %s, %s, %s, now(), %s)
                ON CONFLICT (name) DO UPDATE
                   SET title = EXCLUDED.title, focus_id = EXCLUDED.focus_id,
                       items = EXCLUDED.items, updated_at = now(),
                       updated_by = EXCLUDED.updated_by
            """, (name, (str(title).strip()[:60] or None) if title else None,
                  int(focus_id) if focus_id not in (None, "") else None,
                  json.dumps(clean), who))
    return csat_page(name)


def delete_csat(name: str) -> dict:
    """Page 1 is cleared, never deleted: there is always somewhere to start."""
    if not _CSAT_NAME.match(str(name or "")):
        raise ValueError('A page is "default" or "page-<n>"')
    with transaction() as conn:
        with conn.cursor() as cur:
            if name == "default":
                cur.execute("UPDATE csat_pages SET items = '[]'::jsonb,"
                            " focus_id = NULL, updated_at = now() WHERE name = 'default'")
                return {"ok": True, "cleared": "default"}
            cur.execute("DELETE FROM csat_pages WHERE name = %s", (name,))
    return {"ok": True, "deleted": name}


# What the Color Table may write on a colour: the two facts a person owns.
# The kilos used to be here too and are not any more (0031) — they belong to
# the file that states them, in yarn_stock_lines, where no screen can edit
# them and no import can overwrite a person's work.
_COLOR_FIELDS = ("palette_id", "hex")


def update_yarn_color(color_id: int, fields: dict) -> dict:
    """Write the Color Table facts on one colour. Absent keys are left alone."""
    sets, vals = [], []
    for key, raw in fields.items():
        if key not in _COLOR_FIELDS:
            raise ValueError(f"Unknown field: {key}")
        if key == "hex":
            value = str(raw).strip().lower() if raw not in (None, "") else None
            if value is not None and not (
                    len(value) == 7 and value[0] == "#"
                    and all(c in "0123456789abcdef" for c in value[1:])):
                raise ValueError("hex must look like #aabbcc")
        else:
            value = int(raw) if raw not in (None, "") else None
        sets.append(f"{key} = %s")
        vals.append(value)
    if not sets:
        raise ValueError("Nothing to change")
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"UPDATE yarn_colors SET {', '.join(sets)}"
                " WHERE id = %s RETURNING id",
                vals + [int(color_id)])
            if cur.fetchone() is None:
                raise ValueError("No such colour")
    return {"ok": True}


# The parts of a pullover a yarn line can be assigned to.
#
# Tied to the blueprint: each code is a shape on the drawing in
# frontend/src/sections/Blueprint.jsx, and a part with no shape could not be
# pointed at. Kept in step by frontend/test — the drawing decides what can be
# selected, this decides what the server will store.
#
# A line with no part is for the whole garment, which is what every imported
# line means. That is NOT a member of this list: it is the absence of one.
GARMENT_PARTS = ["neck", "body", "sleeve", "cuff", "hem"]


# The colourway naming schemes the TAG line offers.
#
# Offered, never enforced: update_matrix_fields takes any text, because the
# tag that is missing from this list is exactly the one somebody needs on the
# day a new scheme turns up, and a field that refuses it sends them to the
# notes instead.
#
# These five were given by the team, and the imported data agrees with all of
# them and adds nothing:
#
#   * Colour count. Splitting the 3,580 imported colourway names on "/" gives
#     1 colour on 1,848 of them, 2 on 1,610, 3 on 122 and FOUR ON NONE. So the
#     list stops at C1/C2/C3 because the data stops there, not arbitrarily.
#   * Qualifiers. STRIPE appears in 106 style names and MARL in 28; INTARSIA,
#     JACQUARD and OMBRE appear in 1, 0 and 0. The two that were given are the
#     two that exist.
#
# There was nothing to read the tags themselves out of: the TAG row is in the
# layout workbook, not in any of the five IM MASTERs (caveats.md §11).
COLORWAY_TAGS = ["C1", "C1/C2", "C1/C2/C3", "C1 MARL", "C1 STRIPE"]


def colorway_tags() -> list[str]:
    """The tags the TAG field offers: the known schemes, then what is in use.

    Self-teaching, like yarn_codes. The seed list keeps its own order — it
    reads C1, C1/C2, C1/C2/C3 and then the qualifiers, which is the order
    somebody scanning the list expects — and anything the team has typed that
    is not on it follows, commonest first.

    So "C1/C2 STRIPE", typed once by whoever needs it, is on everybody's list
    from then on without a migration. That is the whole mechanism for growing
    the vocabulary; there is no other source to grow it from.
    """
    with pool.connection() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT colorway_tag AS tag, count(*) AS n
                  FROM styles
                 WHERE colorway_tag IS NOT NULL AND btrim(colorway_tag) <> ''
                 GROUP BY 1
                 ORDER BY n DESC, tag
            """)
            used = [r[0] for r in cur.fetchall()]
    known = set(COLORWAY_TAGS)
    return COLORWAY_TAGS + [t for t in used if t not in known]


# The pen colours a colourway name can be written in. Nothing means the
# ordinary colour, which is why it is not in the list.
# Kept in step with COLORWAY_MARKS in frontend/src/sections/SheetCard.jsx —
# the card decides which pen comes next, this decides which it will accept, and
# a list that drifts means a click the server refuses. frontend/test does check.
# Green is gone from this list on purpose: it means "new this season",
# which matrix_rows works out (new_colorways), so nothing writes it.
# Black — no mark — means the colour was carried over.
COLORWAY_MARKS = ["red", "purple", "magenta", "blue"]

# The background behind a colourway name, as opposed to the pen it is
# written in. Yellow first because that is the one reached for; grey is
# the second press, for a name being set aside rather than picked out.
COLORWAY_HIGHLIGHTS = ["yellow", "grey"]


def set_colorway_highlight(style_id: int, colour: str, highlight: str) -> dict:
    """Write the background behind one colourway name, or clear it."""
    return _set_colorway(style_id, colour, "highlight", highlight,
                         COLORWAY_HIGHLIGHTS, "colourway highlight")


def set_colorway_mark(style_id: int, colour: str, mark: str) -> dict:
    """Write the pen colour on one colourway, or clear it.

    Addressed by name rather than id because that is what the sheet has in
    hand — the card renders a list of names, and the unique index on
    (style_id, ws_tag_color) makes it an unambiguous key.
    """
    return _set_colorway(style_id, colour, "mark", mark,
                         COLORWAY_MARKS, "colourway mark")


def set_colorway_needs_photo(style_id: int, colour: str, value) -> dict:
    """Raise or clear NEED NEW PHOTO on one colour.

    A boolean, so it does not go through _set_colorway: that one stores a
    word from a fixed list, or NULL to clear, and this column is NOT NULL.

    The style's own flag (`styles.needs_photo`, migration 0019) is the one
    for the FIRST colourway, whose picture is the garment's. The editor
    sends this request for every other colour and the style one for the
    first — see StyleEditor's flagPhoto.
    """
    name = (colour or "").strip()
    if not name:
        raise ValueError("colour is required")
    # It arrives over JSON as a string as often as a boolean, and "false" is
    # a true string — the same reading update_style_field does for the
    # style's flag, so the two cannot disagree about what "off" means.
    want = (value if isinstance(value, bool)
            else str(value or "").strip().lower() in ("1", "true", "yes", "on"))
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                UPDATE style_colorways SET needs_photo = %s
                 WHERE style_id = %s AND ws_tag_color = %s
             RETURNING ws_tag_color AS color, needs_photo
            """, (want, style_id, name))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"{name!r} is not a colourway of style {style_id}")
            return dict(row)


# The Shoot Matrix, as the workbook's own legend has it. In step with
# frontend/src/shoot.js; the sheet tests fail if the two drift.
SHOOT_MODELS = {"H": "HOLLY", "I": "ILENE", "M": "MIEKE", "A": "ANASTASIA"}
SHOOT_KINDS = {"quick": "quick shoot", "regular": "regular shoot"}
SHOOT_MARKS = {"cc": "color correct", "ai": "plan for AI", "have": "already have image",
               "best": "best for CC", "video": "video only"}
SHOOT_TURNS = {"quick": "quick shot", "later": "planning for another season",
               "again": "reshoot"}
SHOOT_NOTE_LONGEST = 120


def shoot_plan(value) -> dict:
    """How one colour is to be photographed, checked and tidied; {} for none.

    {"kind": "quick" | "regular", "models": [{"who": "M", "quick": true,
    "later": true, "again": true}], "marks": ["cc"], "note": "CC FROM MINK"}.
    What is off is left out, so two plans that say the same are equal.
    """
    if value in (None, ""):
        return {}
    if not isinstance(value, dict):
        raise ValueError("shoot is an object")
    odd = set(value) - {"kind", "models", "marks", "note"}
    if odd:
        raise ValueError(f"{sorted(odd)[0]!r} is not a part of a shoot plan")
    out: dict = {}
    kind = value.get("kind") or None
    if kind is not None:
        if kind not in SHOOT_KINDS:
            raise ValueError(f"{kind!r} is not a kind of shoot"
                             f" — expected one of {', '.join(SHOOT_KINDS)}")
        out["kind"] = kind
    models, marks = value.get("models") or [], value.get("marks") or []
    if not isinstance(models, list) or not isinstance(marks, list):
        raise ValueError("models and marks are lists")
    said = {}
    for m in models:
        who = m.get("who") if isinstance(m, dict) else None
        if who not in SHOOT_MODELS:
            raise ValueError(f"{who!r} is not a model"
                             f" — expected one of {', '.join(SHOOT_MODELS)}")
        said[who] = {"who": who, **{k: True for k in SHOOT_TURNS if m.get(k) is True}}
    if said:
        out["models"] = list(said.values())
    for mark in marks:
        if mark not in SHOOT_MARKS:
            raise ValueError(f"{mark!r} is not a shoot mark"
                             f" — expected one of {', '.join(SHOOT_MARKS)}")
    if marks:
        out["marks"] = [k for k in SHOOT_MARKS if k in marks]
    note = " ".join(str(value.get("note") or "").split())
    if len(note) > SHOOT_NOTE_LONGEST:
        raise ValueError(f"The note is at most {SHOOT_NOTE_LONGEST} letters")
    if note:
        out["note"] = note
    return out


def shoot_said(plan) -> str:
    """A plan in words, for the change history and the assistant."""
    plan = plan or {}
    models = []
    for m in plan.get("models") or []:
        turns = ", ".join(v for k, v in SHOOT_TURNS.items() if m.get(k))
        models.append(SHOOT_MODELS[m["who"]].title() + (f" ({turns})" if turns else ""))
    words = [SHOOT_KINDS.get(plan.get("kind"), ""), ", ".join(models),
             *(SHOOT_MARKS[k] for k in plan.get("marks") or []), plan.get("note") or ""]
    return " · ".join(w for w in words if w)


def set_colorway_shoot(style_id: int, colour: str, value) -> dict:
    """Write how one colour is to be photographed, the whole plan at once."""
    name = (colour or "").strip()
    if not name:
        raise ValueError("colour is required")
    plan = shoot_plan(value)
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                UPDATE style_colorways SET shoot = %s
                 WHERE style_id = %s AND ws_tag_color = %s
             RETURNING ws_tag_color AS color, shoot
            """, (Jsonb(plan), style_id, name))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"{name!r} is not a colourway of style {style_id}")
            return dict(row)


def _set_colorway(style_id: int, colour: str, column: str, value: str,
                  allowed: list, label: str) -> dict:
    """Write one pen-or-background column on one colourway, or clear it.

    Addressed by name rather than id because that is what the sheet has in
    hand — the card renders a list of names, and the unique index on
    (style_id, ws_tag_color) makes it an unambiguous key.

    `column` is never user input: it comes from the two callers above, so it
    can be interpolated where a bind parameter cannot go.
    """
    name = (colour or "").strip()
    if not name:
        raise ValueError("colour is required")
    setting = (value or "").strip() or None
    if setting is not None and setting not in allowed:
        raise ValueError(
            f"{setting!r} is not a {label}"
            f" — expected one of {', '.join(allowed)}")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(f"""
                UPDATE style_colorways SET {column} = %s
                 WHERE style_id = %s AND ws_tag_color = %s
             RETURNING ws_tag_color AS color, mark, highlight
            """, (setting, style_id, name))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"{name!r} is not a colourway of style {style_id}")
            return dict(row)


# The bands of the ruled colourway list, top to bottom. Matches
# COLORWAY_ZONES in frontend/src/sections/SheetCard.jsx.
COLORWAY_ZONES = ("sample", "main", "extra")

# What a colour becomes when it is dragged OUT of the SY band and the
# garment sells both ways. See channel_for_zone.
#
# BOTH rather than 000 ONLY because the two are not equally reversible.
# Widening puts the colour on one more sheet, where it is visible and a
# click undoes it; narrowing takes it off SY-AV, and a row vanishing from a
# sheet because somebody moved it on a different sheet is not a move, it
# reads as a deletion. Flip this one word to change the answer.
#
# Kept in step with OUT_OF_SY in frontend/src/channel.js; the test suite
# fails if the two drift.
OUT_OF_SY = "BOTH"


def channel_for_zone(zone: str, style_channel: str | None) -> str:
    """The channel a colourway sells on, read off the band it sits in.

    The card's three bands ARE the channel question (SheetCard.jsx, and the
    numbered headings in LegendKey.jsx):

        above the black rule    sample   the sample colour  | sells on 000
        between the two rules   main     the 000 list       |
        below the red rule      extra    headed "SY-ONLY"   | SY, nothing else

    So a band answers exactly one question — does this colour go to 000 —
    and crossing the red rule is the only move that answers it differently.
    Every one of the 1,347 colourways stored below the rule is SY ONLY,
    without a single exception, so that direction is not a guess.

    Upward is two channels, not one: of the colours above the rule, 2,281
    are 000 ONLY and 783 are BOTH. The band cannot tell them apart, so the
    STYLE answers what it can — a garment sold on 000 alone has nowhere
    else to put the colour, and all 1,701 of its colours are already stored
    that way — and OUT_OF_SY answers the rest.
    """
    if zone == "extra":
        return "SY ONLY"
    if style_channel in ("000 ONLY", "SY ONLY"):
        return style_channel
    return OUT_OF_SY


def _unnumbered(colour: str) -> str:
    """The name without its substitute number: BLUSH CHAMPAGNE 2 is BLUSH
    CHAMPAGNE. The PLM packets have no numbers, so since 29 Dec 2026
    no colour is added under one (migrations 0063 and 0064 merged those there were)."""
    # Here and not at the top: the package brings the Salesforce client with it.
    from .sales.text import base_colour
    return base_colour(colour)


def add_colorway(style_id: int, name: str, zone: str = "main") -> dict:
    """Add a colourway to a style, at the end of its band.

    `zone` is the band it lands in — there is an add button under each one,
    and a colour typed into the third band's button belongs in the third band.
    Without it every button added to the middle one and the colour appeared
    somewhere the person was not looking.

    The unique index on (style_id, ws_tag_color) does the duplicate check, so
    two people adding the same colour at once get one row and one error rather
    than two rows.
    """
    # Upper-cased here, not only in the browser: the name is the key the pen,
    # the background and the matched sales figures are all filed under, and
    # "Pure Snow" arriving from anywhere else would be a second colourway.
    colour = _unnumbered((name or "").strip().upper())
    if not colour:
        raise ValueError("a colourway needs a name")
    band = (zone or "main").strip() or "main"
    if band not in COLORWAY_ZONES:
        raise ValueError(
            f"{band!r} is not a band — expected one of "
            f"{', '.join(COLORWAY_ZONES)}")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT 1 FROM styles WHERE id = %s", (style_id,))
            if not cur.fetchone():
                raise ValueError(f"no style {style_id}")
            cur.execute("""
                INSERT INTO style_colorways (style_id, ws_tag_color, zone, sort_order)
                SELECT %s, %s, %s, coalesce(max(sort_order) + 1, 0)
                  FROM style_colorways WHERE style_id = %s
                ON CONFLICT (style_id, ws_tag_color) DO NOTHING
             RETURNING ws_tag_color AS color, zone, sort_order
            """, (style_id, colour, band, style_id))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"{colour!r} is already a colourway of this style")
            return dict(row)


def arrange_colorways(style_id: int, items: list[dict]) -> int:
    """Place a style's colourways: which band each is in, and in what order.

    The whole list is sent, not a move, for the same reason set_matrix_order
    takes a whole block — the server never has to work out what the screen
    meant by "third", and there are no gaps to run out of.

    A colour the caller leaves out is left exactly as it is rather than being
    deleted or pushed to the end: dropping a row is what delete_colorway is
    for, and a partial list arriving from a stale screen must not quietly
    rearrange what it did not mention.

    MOVING A COLOUR ACROSS THE RED RULE SETS ITS CHANNEL (channel_for_zone),
    in this transaction, because a band and a channel that disagree is the
    one state the card cannot draw: the band it is in says SY and the pen on
    its name says 000.

    Only colours that actually CROSS the rule are touched. The whole list
    arrives on every drag, so applying the rule to all of it would rewrite
    the channel of every colour on the card the first time anybody moved
    one — and of the colours above the rule, 2,281 are 000 ONLY and 783
    are BOTH, so that would flatten a distinction the sheet is carrying.
    Sliding a colour between the sample band and the list below it is not a
    crossing and changes nothing.

    Returns what moved and what that cost each colour in channel, so the
    screen can show the new pen without asking for the row again.
    """
    rows = []
    for i, item in enumerate(items or []):
        colour = _clean((item or {}).get("color"))
        zone = _clean((item or {}).get("zone")) or "main"
        if not colour:
            continue
        if zone not in COLORWAY_ZONES:
            raise ValueError(
                f"{zone!r} is not a band — expected one of "
                f"{', '.join(COLORWAY_ZONES)}")
        rows.append((colour, zone, i))
    if not rows:
        raise ValueError("nothing to arrange")

    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("SELECT whs_channel FROM styles WHERE id = %s",
                        (style_id,))
            style_row = cur.fetchone()
            style_channel = style_row["whs_channel"] if style_row else None

            # The bands as STORED. Compared against what is arriving to find
            # the colours that cross the rule — which the request itself
            # cannot say, because it carries the whole list either way.
            cur.execute("""
                SELECT upper(btrim(ws_tag_color)) AS key, zone
                  FROM style_colorways WHERE style_id = %s
            """, (style_id,))
            before = {r["key"]: r["zone"] for r in cur.fetchall()}

            moved = 0
            channels: dict[str, str] = {}
            for colour, zone, order in rows:
                key = colour.strip().upper()
                # A colour the style does not have yet is not a crossing.
                was = before.get(key)
                crossed = was is not None and (was == "extra") != (zone == "extra")
                if crossed:
                    channel = channel_for_zone(zone, style_channel)
                    cur.execute("""
                        UPDATE style_colorways
                           SET zone = %s, sort_order = %s, whs_channel = %s
                         WHERE style_id = %s
                           AND upper(btrim(ws_tag_color)) = upper(btrim(%s))
                    """, (zone, order, channel, style_id, colour))
                    if cur.rowcount:
                        channels[colour] = channel
                else:
                    cur.execute("""
                        UPDATE style_colorways SET zone = %s, sort_order = %s
                         WHERE style_id = %s
                           AND upper(btrim(ws_tag_color)) = upper(btrim(%s))
                    """, (zone, order, style_id, colour))
                moved += cur.rowcount
            return {"moved": moved, "channels": channels}


def rename_colorway(style_id: int, colour: str, name: str) -> dict:
    """Rename one colourway, keeping its pen, background and sort order.

    The name is this style's key for a colourway — the sales figures are
    matched to it — so a rename here is a rename everywhere the name is used.
    """
    old = (colour or "").strip()
    new = (name or "").strip().upper()
    if not old:
        raise ValueError("colour is required")
    if not new:
        raise ValueError("a colourway needs a name")
    if old == new:
        return {"color": new}
    new = _unnumbered(new)
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute("""
                UPDATE style_colorways SET ws_tag_color = %s
                 WHERE style_id = %s AND ws_tag_color = %s
                   AND NOT EXISTS (SELECT 1 FROM style_colorways other
                                    WHERE other.style_id = %s
                                      AND other.ws_tag_color = %s)
             RETURNING ws_tag_color AS color, mark, highlight
            """, (new, style_id, old, style_id, new))
            row = cur.fetchone()
            if not row:
                cur.execute(
                    "SELECT 1 FROM style_colorways"
                    " WHERE style_id = %s AND ws_tag_color = %s", (style_id, new))
                if cur.fetchone():
                    raise ValueError(f"{new!r} is already a colourway of this style")
                raise ValueError(f"{old!r} is not a colourway of style {style_id}")
            # Only once the rename has actually happened — a failed one above
            # raises, and a history of renames that did not occur is worse
            # than none.
            _record_rename(cur, style_id, "colorway", old, new)
            return dict(row)


def delete_colorway(style_id: int, colour: str) -> dict:
    """Remove a colourway, and say what went with it.

    Three tables cascade off style_colorways: its yarn lines, any per-colour
    operation overrides, and the sold quantities fetched against it. So this
    is not only a name disappearing from a list, and the counts are returned
    for the message that says so.
    """
    name = (colour or "").strip()
    if not name:
        raise ValueError("colour is required")
    with transaction() as conn:
        with conn.cursor(row_factory=dict_row) as cur:
            cur.execute(
                "SELECT id FROM style_colorways"
                " WHERE style_id = %s AND ws_tag_color = %s", (style_id, name))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"{name!r} is not a colourway of style {style_id}")
            cw_id = row["id"]

            # Counted before the delete: afterwards there is nothing to count.
            cur.execute("SELECT count(*) AS n FROM colorway_yarns WHERE colorway_id = %s",
                        (cw_id,))
            yarns = cur.fetchone()["n"]
            cur.execute("SELECT count(*) AS n FROM style_sales WHERE colorway_id = %s",
                        (cw_id,))
            sales = cur.fetchone()["n"]
            cur.execute("SELECT count(*) AS n FROM style_operations WHERE colorway_id = %s",
                        (cw_id,))
            operations = cur.fetchone()["n"]

            cur.execute("DELETE FROM style_colorways WHERE id = %s", (cw_id,))
            return {"color": name, "yarns": yarns, "sales": sales,
                    "operations": operations}
