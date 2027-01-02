"""The IM Sheet: a season laid out the way its IM MASTER workbook is.

Asked for on 12 Dec 2026: "we will list it out like the template of IM
MASTER each season with our proper data ... we will show it like the IM
excel file where the breakdown each style is percolor and per size."

The workbook is one row per SIZE x COLOURWAY of a style. Read off S27's own
sheet (header row 57): style 795 has four sizes and two colours and takes
eight rows — every colour of X/S, then every colour of S/M, and so on — and
on each of them

  * what the garment IS is written again (the code, the construction, the
    packing, the prices), because a row of a sheet has to stand on its own;
  * what belongs to the SIZE changes with the size: the weights, the pieces
    in a box, and every cost that hangs off a weight;
  * what belongs to the COLOUR changes with the colour: the tag colour, its
    warehouse, and the yarn in each of its slots (C1Y% / C1 ENDS / COLOR1 ...).

That is exactly how the tables are cut (docs/columns.md §2.2), so nothing
here is worked out: the three kinds are read as they are stored and the page
multiplies them into rows. Sending 3,500 rows with a style's forty columns
repeated on each would be the same data forty times over.

READ ONLY, and not a second costing chain. Every calculated figure is
v_style_costing's (migration 0039) or v_sku_costing's, which is that view
again under the workbook's own column names. This module adds none.

It still writes nothing. Since 14 Dec 2026 the superadmin account types into
the sheet, and that is im_sheet_edit.py — which stores one cell and then
asks THIS module for the style again (`one`), so a figure on the page after
an edit is read by the same queries as the figure before it.
"""
from __future__ import annotations

import re

from psycopg.rows import dict_row

from . import repo
from .db import pool

# Which finishing a row is costed on. A style can be costed finished at the
# factory (FAF) and finished at home (FAH), and the workbook has one row per
# size and colour, not two — so one of them has to be the row.
#
# The rule is v_sku_costing's own, word for word (migration 0039): that view
# is "the export", it already made this choice, and its columns are read
# below beside v_style_costing's. Two different rules would put one
# finishing's weights next to the other's costs on the same row.
# frontend/test/sheet.test.mjs holds the two copies against each other.
COSTED_VARIANT = """CASE
            WHEN s.finishing_000 = 'FAH'::text AND COALESCE(s.finishing_home_price_idr, 0::numeric) > 0::numeric THEN 'FAH'::text
            ELSE 'FAF'::text
        END"""

SEASON = """
SELECT se.code, se.name, se.season_number, se.cat_code, se.style_letter,
       se.default_production_vendor, se.default_lining, se.default_spec,
       r.exchange_rate_idr_usd AS fx,
       r.labour_rate_idr_per_hour * r.labour_multiplier AS labour_idr_per_hour,
       r.min_whls_margin, r.min_retail_margin
  FROM seasons se LEFT JOIN season_rates r ON r.season_id = se.id
 WHERE se.code = %s
"""

# What the garment is. One row per style, in the workbook's order — which is
# the description, A to Z.
STYLES = f"""
SELECT s.id, s.style_name, s.status, s.style_number,
       s.locked_at IS NOT NULL AS locked,
       {repo.NAME_TEMPORARY} AS name_temporary,
       {repo.BODY_TEMPORARY} AS body_temporary,
       s.repeat_pending, s.similar_style_past,
       {repo.SIMILAR_PENDING} AS similar_pending,
       cc.code AS content, s.gauge, s.whs_code, s.cc_marker,
       col.name AS collection,
       s.whs_channel, s.sell_000, s.sell_sy, s.finishing_000, s.finishing_sy,
       s.final_finishing_category,
       s.composition_care, s.logo_label, s.details,
       s.total_ends, s.gauge_detail, s.color_sequence,
       s.knit_minutes_prod, s.knit_minutes_dev, s.knit_minutes_breakdown,
       s.based_body,
       s.finishing_home_price_idr, s.finishing_home_minutes,
       s.embroidery_price_idr, s.embroidery_minutes,
       s.duty_category,
       s.whls_line_price_usd, s.whls_retail_price_usd, s.sy_retail_price_usd,
       s.final_sale_price_usd, s.final_sample_price_usd,
       s.similar_repeat_price_note,
       -- What the costing reads off the STYLE and the sheet prints on its
       -- size rows. A style with no size yet has no costing row to print
       -- them from, and they can be typed into the sheet all the same
       -- (im_sheet_edit.py) — so the stored ones are sent beside it.
       s.box_length_cm, s.box_depth_cm, s.box_height_cm,
       s.admin_pct, s.declared_value_usd,
       mat.name AS material,
       -- The minutes typed for each operation, by its code. A style's own
       -- rows only: colorway_id is for an operation one colour needs and
       -- the others do not, and no season has one yet.
       (SELECT jsonb_object_agg(o.code, so.minutes)
          FROM style_operations so JOIN operations o ON o.id = so.operation_id
         WHERE so.style_id = s.id AND so.colorway_id IS NULL
           AND so.minutes IS NOT NULL) AS ops
  FROM styles s
  JOIN seasons se            ON se.id = s.season_id
  LEFT JOIN content_codes cc ON cc.id = s.content_code_id
  LEFT JOIN collections col  ON col.id = s.collection_id
  LEFT JOIN materials mat    ON mat.id = s.material_id
 WHERE se.code = %(season)s /*one:s.id*/
 ORDER BY s.style_name, s.id
"""

# What belongs to a size. The size row is the stored one; the figures beside
# it are the costing views', which is where a weight that was estimated
# rather than typed comes from — so the view's weight is the one printed,
# and the stored one only when the view has no row for the style at all.
SIZES = """
WITH k AS (
    -- v_sku_costing repeats a size on every colour of the style, and none
    -- of its figures is a colour's. One of each is all there is to read.
    SELECT DISTINCT ON (style_id, size_id) *
      FROM v_sku_costing
     WHERE season = %(season)s /*one:style_id*/
     ORDER BY style_id, size_id
)
SELECT ss.style_id, z.code AS size, z.sort_order,
       v.variant,
       COALESCE(v.pre_wt, ss.pre_component_wt_kg)  AS pre_wt,
       k.wt_low_tolerance, k.wt_high_tolerance,
       COALESCE(v.dist_wt, ss.distribution_wt_kg)  AS dist_wt,
       COALESCE(k.wt_for_pricing, ss.pricing_wt_kg) AS pricing_wt,
       COALESCE(v.fin_wt, ss.finished_wt_kg)       AS fin_wt,
       COALESCE(v.pcs_per_box, ss.pcs_per_box)     AS pcs_per_box,
       v.box_l, v.box_d, v.box_h, v.empty_box_wt,
       v.gross_kg, k.lbs_per_item, k.volumetric_kg_box, k.volumetric_kg_item,
       v.material_name, v.material_price_idr, v.knit_min, v.op_min,
       v.vendor_idr, v.raw_idr, v.knit_idr, v.ops_idr,
       v.takehome_idr, v.embro_idr, v.vendor_extra_idr,
       v.total_usd, v.admin_pct, v.admin_idr, v.labels_idr, v.extra_idr,
       v.recv_usd, v.recvsell_usd, v.extra_usd, v.pack_usd,
       v.duty_category, v.declared_usd, v.duty_rate, k.duty_tax,
       v.duty_usd, v.customs_usd,
       k.dhl_air_usd, v.frt_usd, k.sea_c_usd, k.sea_p_usd, v.outf_usd,
       v.landed_usd, v.sy1_usd, v.sy2_usd,
       v.whls, k.whls_after_commission, v.margin_whls,
       v.retail, k.final_mark_up, v.margin_retail_1pc,
       k.packing_volume,
       v.estimated, v.missing
  FROM style_sizes ss
  JOIN styles s  ON s.id = ss.style_id
  JOIN seasons se ON se.id = s.season_id
  JOIN sizes z   ON z.id = ss.size_id
  LEFT JOIN v_style_costing v ON v.style_id = ss.style_id
                             AND v.size_id = ss.size_id
                             AND v.variant = {variant}
  LEFT JOIN k ON k.style_id = ss.style_id AND k.size_id = ss.size_id
 WHERE se.code = %(season)s /*one:ss.style_id*/
 ORDER BY ss.style_id, z.sort_order
""".format(variant=COSTED_VARIANT)

# What belongs to a colour, with the yarn in each of its slots.
COLORWAYS = """
SELECT cw.id, cw.style_id, cw.ws_tag_color, cw.whs_channel, cw.reps_color,
       cw.color_sequence, cw.sell_restriction,
       (SELECT json_agg(json_build_object(
                   'slot', cy.slot, 'percent', cy.percent, 'ends', cy.ends,
                   'color', yc.name, 'component', cy.component)
                 ORDER BY cy.slot)
          FROM colorway_yarns cy
          LEFT JOIN yarn_colors yc ON yc.id = cy.yarn_color_id
         WHERE cy.colorway_id = cw.id) AS yarns
  FROM style_colorways cw
  JOIN styles s   ON s.id = cw.style_id
  JOIN seasons se ON se.id = s.season_id
 WHERE se.code = %(season)s /*one:cw.style_id*/
 ORDER BY cw.style_id, cw.sort_order NULLS LAST, cw.id
"""

OPERATIONS = "SELECT code, name FROM operations ORDER BY sort_order, id"

# The season a style is in — what `one` needs before it can ask the three
# queries above for that style alone.
SEASON_OF = """
SELECT se.code FROM styles s JOIN seasons se ON se.id = s.season_id
 WHERE s.id = %s
"""


def _only(sql: str) -> str:
    """One of the queries above, narrowed to a single style.

    Each carries a mark where the narrowing goes — /*one:s.id*/ — naming
    the column that holds the style there. For the season they are comments
    and read as nothing; here each becomes `AND <column> = %(style)s`. The
    same text either way, so there is no second copy of a query to keep in
    step with the first.
    """
    return re.sub(r"/\*one:([\w.]+)\*/", r"AND \1 = %(style)s", sql)


def _read(cur, season: str, style_id: int | None = None) -> tuple[list, int]:
    """The season's styles — or one of them — with sizes and colours, and
    the highest yarn slot any of their colours fills."""
    narrow = _only if style_id is not None else (lambda sql: sql)
    args = {"season": season, "style": style_id}

    cur.execute(narrow(STYLES), args)
    styles = [dict(r) for r in cur.fetchall()]
    by_id = {s["id"]: s for s in styles}
    for s in styles:
        s["ops"] = s["ops"] or {}
        s["sizes"] = []
        s["colorways"] = []
        # The hang tag follows the season and is not stored (repo.HANG_TAGS).
        s["hang_tag"] = repo.hang_tag_for(season)
        # Tension, the packing, how it ships: the same on every style
        # (repo.FIXED).
        s.update(repo.FIXED)
        # The HS code goes with the duty category (repo.HS_CODES).
        s["hs_code"] = repo.hs_code_for(s["duty_category"])

    cur.execute(narrow(SIZES), args)
    for r in cur.fetchall():
        row = dict(r)
        by_id[row.pop("style_id")]["sizes"].append(row)

    cur.execute(narrow(COLORWAYS), args)
    max_slot = 0
    for r in cur.fetchall():
        row = dict(r)
        row["yarns"] = row["yarns"] or []
        for y in row["yarns"]:
            max_slot = max(max_slot, y["slot"] or 0)
        by_id[row.pop("style_id")]["colorways"].append(row)
    return styles, max_slot


def one(cur, style_id: int) -> dict | None:
    """One style as the sheet reads it, on the caller's cursor.

    For im_sheet_edit.py: after a cell is stored the page needs that
    garment's rows again — every one of them, because a weight moves a
    dozen costs along the row and a style's own figure is printed on all
    its rows. On the caller's cursor so it reads inside the transaction
    that made the change, before anybody else can see it.
    """
    cur.execute("SET LOCAL jit = off")
    cur.execute(SEASON_OF, (style_id,))
    at = cur.fetchone()
    if not at:
        return None
    styles, _ = _read(cur, at["code"], style_id)
    return styles[0] if styles else None


# The colours the team has given the headings (migration 0054). Green, the
# heading's own, is never stored. HEADER_COLORS is the cycle a click walks
# through, in the order it was asked for (18 Dec 2026).
HEADER_COLORS = ("green", "yellow", "grey", "red", "blue", "pink", "black")

HEADER_COLORS_OF = """
SELECT h.column_key, h.color
  FROM im_sheet_header_colors h JOIN seasons se ON se.id = h.season_id
 WHERE se.code = %s
"""


def sheet(code: str) -> dict | None:
    """One season as the IM reads: its styles, and each one's sizes and
    colours. None when there is no such season.

    Left to the page: multiplying sizes by colours into rows. A style with
    no size row, or no colour, is still returned — with that list empty —
    so the page can draw it with those cells blank, which is what the
    workbook does with a style nobody has finished entering. Dropping it
    would make the sheet's own count of styles a lie.
    """
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        # The costing view is one wide query, and compiling it costs several
        # times what running it does (costing._reading). Local to this
        # transaction, so the pooled connection goes back as it came.
        cur.execute("SET LOCAL jit = off")
        cur.execute(SEASON, (code,))
        head = cur.fetchone()
        if not head:
            return None

        styles, max_slot = _read(cur, code)

        # Only the operations somebody has typed minutes for this season,
        # in the order the Operations section lists them. Twenty-four exist
        # and a season uses about a dozen; twelve empty columns are twelve
        # columns to scroll past.
        used = {c for s in styles for c in s["ops"]}
        cur.execute(OPERATIONS)
        operations = [dict(r) for r in cur.fetchall() if r["code"] in used]

        cur.execute(HEADER_COLORS_OF, (code,))
        header_colors = {r["column_key"]: r["color"] for r in cur.fetchall()}

    return {
        "season": dict(head),
        "operations": operations,
        # How many yarn slots the sheet needs. The workbook has 21 whether
        # they are used or not; this is the highest one any colour fills.
        "max_slot": max_slot,
        "styles": styles,
        # Heading colours the team has set: column key -> colour. A column
        # missing here is green.
        "header_colors": header_colors,
    }
