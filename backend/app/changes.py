"""What a save changes on a style: shown before it, and kept after it.

From the 29 Dec 2026 checklist: a "bank-style" confirmation that lists the
exact changes before they are saved, and an edit history. Both read the same
answer, a style as {label: text} before and after, so what the pop-up says
and what the history keeps cannot differ.

The pop-up's answer is made the way the costing preview is: the save is run
by the code a save runs, read back, and rolled back (preview).
"""
from __future__ import annotations

import logging
from contextlib import contextmanager
from decimal import Decimal

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .db import pool, transaction

log = logging.getLogger(__name__)

# The columns people know by another name than their own. Any other column is
# its own name with spaces, so one added later is in the history by itself.
LABELS = {
    "style_name": "Style name", "style_name_sy": "SY style name",
    "collection_part": "Smaller collection", "collection_sy": "Collection-SY",
    "colorway_tag": "Tag", "whs_channel": "Warehouse", "whs_code": "WHS code",
    "gauge": "Gauge in the code", "gauge_detail": "GG (machine)",
    "matrix_construction": "Construction", "based_body": "Base body",
    "similar_style_past": "Similar style", "yarn_type": "Yarn",
    "sleeve_category": "Armhole", "other_tags": "Other",
    "no_xl": "No X/L", "needs_photo": "Need new photo", "photo_tbd": "Photo TBD",
    "photo_extend": "Extended photo",
    "photo_url": "Photo", "matrix_band": "Purple band",
    "matrix_highlight": "Highlight", "matrix_split": "Split card",
    "hs_code": "HS code", "admin_pct": "Admin %",
    "whls_line_price_usd": "WHS line price", "whls_retail_price_usd": "WHS retail price",
    "sy_retail_price_usd": "SY retail price", "final_sale_price_usd": "Sale price",
    "final_sample_price_usd": "Sample price", "price_000": "000 price",
    "knit_minutes_dev": "Knitting minutes (dev)", "knit_minutes_prod": "Knitting minutes (prod)",
    "locked_at": "Locked", "repeat_pending": "Repeat waiting for approval",
}

# Not something somebody changed: identity, bookkeeping, where a card sits,
# and what is shown under a name of its own below.
_SKIP = {
    "id", "season_id", "collection_id", "content_code_id", "material_id",
    "box_type_id", "product_id", "created_at", "updated_at", "version",
    "matrix_order", "matrix_parked", "syav_order", "av000_order",
    "placement_order", "past_sy_mark", "past_000_mark", "design_marks",
    "locked_by", "repeat_approved_by", "repeat_approved_at",
    # Two tick boxes that say what the warehouse says.
    "sell_sy", "sell_000",
}

_ROW = """
SELECT s.style_name, se.code AS season, c.name AS collection,
       cc.code AS content, mt.name AS material, to_jsonb(s) AS cols
  FROM styles s
  JOIN seasons se ON se.id = s.season_id
  LEFT JOIN collections c ON c.id = s.collection_id
  LEFT JOIN content_codes cc ON cc.id = s.content_code_id
  LEFT JOIN materials mt ON mt.id = s.material_id
 WHERE s.id = %s
"""
_COLOURS = """
SELECT cw.ws_tag_color AS name, cw.whs_channel, cw.zone, cw.mark, cw.highlight,
       cw.sub_reason, cw.needs_photo, cw.shoot,
       (SELECT string_agg(concat_ws(' ', yc.name,
                   CASE WHEN y.percent IS NOT NULL THEN trim_scale(y.percent)::text || '%%' END,
                   CASE WHEN y.ends IS NOT NULL THEN y.ends::text || ' ends' END,
                   y.component), ', ' ORDER BY y.slot)
          FROM colorway_yarns y JOIN yarn_colors yc ON yc.id = y.yarn_color_id
         WHERE y.colorway_id = cw.id) AS yarns
  FROM style_colorways cw WHERE cw.style_id = %s
 ORDER BY cw.sort_order, cw.id
"""
_SIZES = """
SELECT z.code, ss.finished_wt_kg, ss.pcs_per_box
  FROM style_sizes ss JOIN sizes z ON z.id = ss.size_id
 WHERE ss.style_id = %s ORDER BY z.sort_order
"""
_MEASURES = """
SELECT m.point, z.code, m.value_cm
  FROM style_measurements m JOIN sizes z ON z.id = m.size_id
 WHERE m.style_id = %s ORDER BY m.point, z.sort_order
"""
_STEPS = """
-- The minutes the style is costed on, its own or the standard: a save drops
-- typed minutes that say the same as the standard, which changes nothing.
SELECT o.name, COALESCE(so.minutes, CASE WHEN o.applies_by_default
                                         THEN o.default_minutes END) AS minutes
  FROM operations o
  LEFT JOIN style_operations so ON so.operation_id = o.id
       AND so.style_id = %s AND so.colorway_id IS NULL
 ORDER BY o.sort_order, o.code
"""
# What is said about a colour besides its yarns, one line each.
_SAID = (", warehouse", ", place", ", pen", ", highlight", ", substitution",
         ", need new photo", ", shoot")
# The bands of a Matrix card, by what they are called there.
_BANDS = {"sample": "above the black line", "main": "between the lines",
          "extra": "below the red line"}


def text(value) -> str:
    """A stored value as a person reads it: '' for empty, 12.50 as 12.5."""
    if value is None or value is False:
        return ""
    if value is True:
        return "Yes"
    if isinstance(value, (int, float, Decimal)):
        n = Decimal(str(value)).normalize()
        return format(n, "f")
    return str(value).strip()


def read(cur, style_id: int) -> dict | None:
    """The style as {label: text}, on the cursor given. Empty ones left out."""
    from . import repo  # noqa: PLC0415 — as in the save below

    cur.execute(_ROW, (style_id,))
    head = cur.fetchone()
    if not head:
        return None
    cols = head["cols"]
    out = {LABELS["style_name"]: head["style_name"], "Season": head["season"],
           "Collection": head["collection"], "Content code": head["content"],
           "Material": head["material"]}
    # Named ones first, in LABELS' order; then the rest as the table has them.
    for col in [*LABELS, *(c for c in cols if c not in LABELS)]:
        if col in _SKIP or col not in cols or col == "style_name":
            continue
        value = cols[col]
        if col == "similar_style_past" and value:
            value = ", ".join(repo.similar_said(n) for n in value.split("\n"))
        if col == "other_tags" and value:
            value = value.replace("\n", ", ")
        out[LABELS.get(col) or col.replace("_", " ").capitalize()] = (
            bool(value) if col == "locked_at" else value)
    # Nothing written there means both, and a save writes the word.
    out[LABELS["whs_channel"]] = cols.get("whs_channel") or "BOTH"
    cur.execute(_COLOURS, (style_id,))
    for cw in cur.fetchall():
        name = f"Color {cw['name']}"
        out[name] = cw["yarns"] or "no yarn"
        for end, value in zip(_SAID, (
                cw["whs_channel"], _BANDS.get(cw["zone"], cw["zone"]), cw["mark"],
                cw["highlight"], cw["sub_reason"], cw["needs_photo"],
                repo.shoot_said(cw["shoot"]))):
            out[f"{name}{end}"] = value
    cur.execute(_SIZES, (style_id,))
    for z in cur.fetchall():
        out[f"Size {z['code']}"] = True
        out[f"Weight {z['code']} (kg)"] = z["finished_wt_kg"]
        out[f"Pieces per box {z['code']}"] = z["pcs_per_box"]
    cur.execute(_MEASURES, (style_id,))
    for m in cur.fetchall():
        out[f"{m['point']} {m['code']} (cm)"] = m["value_cm"]
    cur.execute(_STEPS, (style_id,))
    for o in cur.fetchall():
        out[f"{o['name']} (minutes)"] = o["minutes"]
    values = {k: text(v) for k, v in out.items()}
    return {"name": head["style_name"], "season": head["season"],
            "values": {k: v for k, v in values.items() if v}}


def diff(before: dict, after: dict) -> list[dict]:
    """[{field, was, now}], '' where there was nothing.

    A colour that came or went is one line, not one for its yarns and one for
    each thing said about it.
    """
    old, new = before["values"], after["values"]
    fields = [*old, *(k for k in new if k not in old)]
    said = {f"{k}{end}" for k in fields for end in _SAID
            if k.startswith("Color ") and (k in old) != (k in new)}
    out = []
    for k in fields:
        was, now = old.get(k, ""), new.get(k, "")
        if was == now or k in said:
            continue
        if k == LABELS["photo_url"]:
            # A file's address says nothing to anybody.
            was, now = was and "the old photo", now and "a new photo"
        out.append({"field": k, "was": was, "now": now})
    return out


def preview(style_id: int, payload: dict, keep_yarns: bool = False) -> list[dict] | None:
    """What saving this form would change. Nothing it does is kept."""
    from . import repo  # noqa: PLC0415 — repo imports nothing from here

    with pool.connection() as conn:
        try:
            with conn.cursor(row_factory=dict_row) as cur:
                before = read(cur, style_id)
                if before is None:
                    return None
                repo.write_style(cur, payload, style_id, keep_yarns)
                return diff(before, read(cur, style_id))
        finally:
            conn.rollback()


def _now(ids: list[int]) -> dict:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        return {i: read(cur, i) for i in ids}


def keep(style_id: int, by: str | None, place: str, before: dict, after: dict) -> None:
    rows = diff(before, after)
    if not rows:
        return
    with transaction() as conn:
        conn.execute(
            "INSERT INTO style_changes (style_id, style_name, season, by, place, changes)"
            " VALUES (%s,%s,%s,%s,%s,%s)",
            (style_id, after["name"], after["season"], by or None, place, Jsonb(rows)))


@contextmanager
def recorded(style_ids, by: str | None, place: str):
    """Keep what the work inside changes on these styles, signed `by`.

    Read again after it, so what is kept is what was stored and not what was
    asked for. Work that is refused raises through here and leaves nothing.
    The history failing to be written does not undo or hide a save that has
    already landed: it is logged instead.
    """
    ids = [style_ids] if isinstance(style_ids, int) else sorted(set(style_ids))
    before = _now(ids)
    yield
    try:
        after = _now(ids)
        for i in ids:
            if before[i] and after[i]:
                keep(i, by, place, before[i], after[i])
    except Exception:
        log.exception("The edit history of %s was not kept", ids)


def history(style_id: int, limit: int = 100) -> list[dict]:
    """Every kept change of a style, the latest first."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, at, by, place, changes FROM style_changes"
                    " WHERE style_id = %s ORDER BY at DESC, id DESC LIMIT %s",
                    (style_id, limit))
        return [dict(r) for r in cur.fetchall()]
