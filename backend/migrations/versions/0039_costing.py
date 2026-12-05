"""Costing the way each season's IM MASTER costs it.

v_sku_costing (0004, 0007) had one formula for every season. The sheets do
not. F27 adds the box and plastic charges inside receiving and leaves
packaging, customs and outgoing freight out of landed cost, then takes a
$0.20 offset off; S25 costs yarn on the pricing weight, not the
distribution weight, and costs SY landed with a 32% duty. The view also
added the standard minutes of nine operations to styles the IM costs
without them (the import wrote no row for an operation a style does not
use), left out the take-home finishing and embroidery money the vendor
price carries, and had no FAF / FAH at all. Its margins were wrong for
every season, and blank wherever an input was missing. (The nine standard
operations are still added at their standard minutes where a style has no
row of its own — that is the app's rule — but the loader now writes an
explicit 0 where the IM costs a style without one.)

What changes:

  * season_rates keeps the season's RECIPE (cost_recipe: which components
    landed and SY landed add up, with their signs, read from the
    workbook's own formulas) and the rates the recipe needs that had
    nowhere to go: the selling factor, the box share (a box costs per four
    pieces), the landed offset, the S25 SY duty, which weight raw material
    is costed on, which knitting minutes count, and the margin targets the
    sheet headers state ("48% (46.5% - 53%)"). rates_source says which
    workbook, which cells and when.
  * styles and style_sizes get the inputs the sheet has and the app did
    not: distribution weight per size, the style's distribution allowance
    (+0.009 / +0.012 kg), raw-material money that is not yarn x weight
    (trims, the 1,500 IDR constants), money the vendor price adds besides
    take-home and embroidery, and a declared-value override for the rare
    style that is not its duty category's.
  * style_operations.price_idr: an operation costed as money, not minutes.
  * style_estimates: values worked out from patterns — the same style in
    another season, similar styles, the sheet's own size grading — kept
    apart from real ones. Nothing here overwrites a real value; the view
    falls back to an estimate only where the real value is missing, and
    names every estimate it used.
  * costing_checks: Excel's own number for every step of every costed row,
    so the view can be held against the sheet at any time.
  * v_style_costing: one row per style, size and finishing variant. FAF is
    every operation; FAH leaves the FINISHING operation out and adds the
    take-home price — the pattern all six workbooks follow.
  * v_sku_costing keeps its columns for the export, now fed from the new
    view: the finishing the style sells under on 000 decides which variant.

Revision ID: 0039_costing
Revises: 0038_merge_heads
Create Date: 2026-12-04
"""
from alembic import op

revision = "0039_costing"
down_revision = "0038_merge_heads"
branch_labels = None
depends_on = None

# Landed and SY landed as S25-S27 build them, for a season whose workbook was
# never read. A season read from its workbook carries its own.
DEFAULT_RECIPE = """{
  "landed": [{"role": "recv","sign": 1},{"role": "extra","sign": 1},{"role": "pack","sign": 1},
             {"role": "duty","sign": 1},{"role": "customs","sign": 1},{"role": "frt","sign": 1},
             {"role": "outf","sign": 1}],
  "sy1": [{"role": "recv","sign": 1},{"role": "extra","sign": 1},{"role": "pack","sign": 1},
          {"role": "duty","sign": 1},{"role": "customs","sign": 1},{"role": "outf","sign": 1},
          {"role": "flat","rate": "sy_flat_1pc","sign": 1}],
  "sy2": [{"role": "recv","sign": 1},{"role": "extra","sign": 1},{"role": "pack","sign": 1},
          {"role": "duty","sign": 1},{"role": "customs","sign": 1},{"role": "outf","sign": 1},
          {"role": "flat","rate": "sy_flat_2pc","sign": 1}]
}"""


def _recipe_sum(key):
    """SQL summing one recipe list over the components of a calc row `c`."""
    return f"""(SELECT CASE WHEN bool_and(x IS NOT NULL) THEN sum(x) END
          FROM (SELECT (e->>'sign')::numeric * CASE e->>'role'
                    WHEN 'recv'    THEN c.recvsell_usd
                    WHEN 'extra'   THEN c.extra_usd
                    WHEN 'pack'    THEN c.pack_usd
                    WHEN 'duty'    THEN c.duty_usd
                    WHEN 'duty_sy' THEN c.duty_sy_usd
                    WHEN 'customs' THEN c.customs_usd
                    WHEN 'frt'     THEN c.frt_usd
                    WHEN 'outf'    THEN c.outf_usd
                    WHEN 'offset'  THEN c.offset_usd
                    WHEN 'flat'    THEN CASE e->>'rate'
                                         WHEN 'sy_flat_1pc' THEN c.sy_flat_1pc
                                         WHEN 'sy_flat_2pc' THEN c.sy_flat_2pc
                                       END
                  END AS x
                  FROM jsonb_array_elements(c.recipe->'{key}') e) parts)"""


V_STYLE_COSTING = f"""
CREATE VIEW v_style_costing AS
WITH est1 AS (
    SELECT style_id,
           max(value) FILTER (WHERE field = 'material_id')              AS material_id,
           max(value) FILTER (WHERE field = 'knit_minutes')             AS knit_minutes,
           max(value) FILTER (WHERE field = 'admin_pct')                AS admin_pct,
           max(value) FILTER (WHERE field = 'finishing_home_price_idr') AS takehome_idr,
           max(value) FILTER (WHERE field = 'box_length_cm')            AS box_l,
           max(value) FILTER (WHERE field = 'box_depth_cm')             AS box_d,
           max(value) FILTER (WHERE field = 'box_height_cm')            AS box_h,
           max(value) FILTER (WHERE field = 'empty_box_wt_kg')          AS empty_box,
           max(value) FILTER (WHERE field = 'whls_line_price_usd')      AS whls,
           max(value) FILTER (WHERE field = 'whls_retail_price_usd')    AS retail,
           max(value) FILTER (WHERE field = 'duty_category')            AS duty_category,
           max(value) FILTER (WHERE field = 'distribution_wt_add_kg')   AS dist_add
      FROM style_estimates WHERE size_id IS NULL GROUP BY style_id
), est2 AS (
    SELECT style_id, size_id,
           max(value) FILTER (WHERE field = 'pre_component_wt_kg') AS pre,
           max(value) FILTER (WHERE field = 'distribution_wt_kg')  AS dist,
           max(value) FILTER (WHERE field = 'finished_wt_kg')      AS fin,
           max(value) FILTER (WHERE field = 'pcs_per_box')         AS pcs
      FROM style_estimates WHERE size_id IS NOT NULL GROUP BY style_id, size_id
), ops AS (
    -- The app's rule (repo._write_operations): a standard operation costs its
    -- standard minutes unless the style has a row of its own (0 = not used);
    -- any other operation only where the style has it.
    SELECT s.id AS style_id,
           bool_or(so.operation_id IS NOT NULL) AS has_rows,
           sum(x.minutes)    FILTER (WHERE o.code <> 'FINISHING')                        AS min_base,
           sum(x.minutes)    FILTER (WHERE o.code =  'FINISHING')                        AS min_fin,
           sum(so.price_idr) FILTER (WHERE so.minutes IS NULL AND o.code <> 'FINISHING') AS idr_base,
           sum(so.price_idr) FILTER (WHERE so.minutes IS NULL AND o.code =  'FINISHING') AS idr_fin
      FROM styles s
      JOIN operations o
        ON o.applies_by_default
        OR EXISTS (SELECT 1 FROM style_operations z
                    WHERE z.style_id = s.id AND z.operation_id = o.id AND z.colorway_id IS NULL)
      LEFT JOIN style_operations so
        ON so.style_id = s.id AND so.operation_id = o.id AND so.colorway_id IS NULL
      CROSS JOIN LATERAL (SELECT COALESCE(so.minutes,
                                          CASE WHEN so.price_idr IS NOT NULL THEN 0 END,
                                          CASE WHEN o.applies_by_default THEN o.default_minutes END)
                                 AS minutes) x
     GROUP BY s.id
), ops_est AS (
    SELECT style_id,
           sum(value) FILTER (WHERE field <> 'op:FINISHING') AS min_base,
           sum(value) FILTER (WHERE field =  'op:FINISHING') AS min_fin
      FROM style_estimates WHERE size_id IS NULL AND field LIKE 'op:%' GROUP BY style_id
), trims AS (
    SELECT st.style_id, sum(st.qty_per_piece * m.price_idr) AS idr, count(*) AS n
      FROM style_trims st JOIN materials m ON m.id = st.material_id GROUP BY st.style_id
), sized AS (
    SELECT style_id, size_id FROM style_sizes
    UNION
    SELECT style_id, size_id FROM style_estimates WHERE size_id IS NOT NULL
), base AS (
    SELECT s.id AS style_id, s.season_id, se.code AS season, s.style_name,
           sz.size_id, z.code AS size, z.sort_order AS size_order, v.variant,
           s.finishing_000, s.finishing_sy, s.whs_channel,
           -- a price is only missing on a channel the style is sold on
           COALESCE(s.sell_000, s.whs_channel IN ('000 ONLY', 'BOTH'), true) AS sells_000,
           COALESCE(s.sell_sy, s.whs_channel IN ('SY ONLY', 'BOTH'), true) AS sells_sy,
           -- weights
           COALESCE(ss.pre_component_wt_kg, e2.pre) AS pre_wt,
           COALESCE(ss.distribution_wt_kg, e2.dist,
                    COALESCE(ss.pre_component_wt_kg, e2.pre)
                    + COALESCE(s.distribution_wt_add_kg, e1.dist_add, r.distribution_wt_add_kg)) AS dist_wt,
           -- unset, it follows the typed pre-component weight (the IM's rule,
           -- 100% of its rows) before any estimate
           COALESCE(ss.finished_wt_kg, ss.pre_component_wt_kg, e2.fin) AS fin_wt,
           ss.pricing_wt_kg AS pricing_wt,
           COALESCE(ss.pcs_per_box, s.pcs_per_box, e2.pcs)::numeric AS pcs,
           COALESCE(s.box_length_cm, e1.box_l) AS box_l,
           COALESCE(s.box_depth_cm,  e1.box_d) AS box_d,
           COALESCE(s.box_height_cm, e1.box_h) AS box_h,
           COALESCE(bt.empty_box_wt_kg, e1.empty_box) AS empty_box_wt,
           -- material
           COALESCE(m.price_idr, me.price_idr) AS material_price_idr,
           COALESCE(m.name, me.name) AS material_name,
           COALESCE(t.idr, 0) AS trims_idr,
           COALESCE(s.raw_extra_idr, 0) AS raw_extra_idr,
           -- labour
           COALESCE(CASE COALESCE(s.knit_minutes_basis, r.knit_minutes_basis)
                         WHEN 'PROD' THEN s.knit_minutes_prod ELSE s.knit_minutes_dev END,
                    e1.knit_minutes) AS knit_min,
           -- a style with no operation rows of its own takes the estimate
           -- where there is one, the standard minutes where there is not
           CASE WHEN o.has_rows OR oe.style_id IS NULL THEN COALESCE(o.min_base, 0) ELSE oe.min_base END
             AS op_min_base,
           CASE WHEN o.has_rows OR oe.style_id IS NULL THEN COALESCE(o.min_fin, 0) ELSE oe.min_fin END
             AS op_min_fin,
           COALESCE(o.idr_base, 0) AS op_idr_base,
           COALESCE(o.idr_fin, 0)  AS op_idr_fin,
           -- vendor, admin, duty, prices
           COALESCE(s.finishing_home_price_idr, e1.takehome_idr) AS takehome_idr,
           COALESCE(s.embroidery_price_idr, 0) AS embro_idr,
           COALESCE(s.vendor_extra_idr, 0) AS vendor_extra_idr,
           COALESCE(s.admin_pct, e1.admin_pct) AS admin_pct,
           COALESCE(s.duty_category, e1.duty_category::int::text) AS duty_category,
           COALESCE(s.declared_value_usd, dc.declared_value_usd) AS declared_usd,
           dc.usa_duty_rate AS duty_rate,
           COALESCE(s.whls_line_price_usd, e1.whls) AS whls,
           COALESCE(s.whls_retail_price_usd, e1.retail) AS retail,
           -- which inputs are estimates
           array_remove(ARRAY[
             CASE WHEN ss.pre_component_wt_kg IS NULL AND e2.pre IS NOT NULL THEN 'pre_wt' END,
             CASE WHEN ss.distribution_wt_kg IS NULL AND e2.dist IS NOT NULL THEN 'dist_wt' END,
             CASE WHEN ss.finished_wt_kg IS NULL
                   AND (ss.pre_component_wt_kg IS NOT NULL OR e2.fin IS NOT NULL) THEN 'fin_wt' END,
             CASE WHEN COALESCE(ss.pcs_per_box, s.pcs_per_box) IS NULL AND e2.pcs IS NOT NULL THEN 'pcs' END,
             CASE WHEN s.box_length_cm IS NULL AND e1.box_l IS NOT NULL THEN 'box' END,
             CASE WHEN m.id IS NULL AND me.id IS NOT NULL THEN 'material' END,
             CASE WHEN COALESCE(s.knit_minutes_dev, s.knit_minutes_prod) IS NULL
                   AND e1.knit_minutes IS NOT NULL THEN 'knit_min' END,
             CASE WHEN NOT o.has_rows AND oe.style_id IS NOT NULL THEN 'operations' END,
             CASE WHEN s.admin_pct IS NULL AND e1.admin_pct IS NOT NULL THEN 'admin_pct' END,
             CASE WHEN s.finishing_home_price_idr IS NULL AND e1.takehome_idr IS NOT NULL THEN 'takehome' END,
             CASE WHEN s.duty_category IS NULL AND e1.duty_category IS NOT NULL THEN 'duty_category' END,
             CASE WHEN s.whls_line_price_usd IS NULL AND e1.whls IS NOT NULL THEN 'whls' END,
             CASE WHEN s.whls_retail_price_usd IS NULL AND e1.retail IS NOT NULL THEN 'retail' END
           ]::text[], NULL) AS estimated,
           -- season
           r.exchange_rate_idr_usd AS fx,
           r.labour_rate_idr_per_hour * r.labour_multiplier AS labour_idr_hour,
           r.admin_base_idr, r.additional_admin_idr, r.labels_tag_cost_idr,
           r.packaging_fee_idr, r.box_charge_idr, r.plastic_charge_idr, r.plastic_wt_kg,
           r.pricing_wt_factor, r.volumetric_divisor, r.dhl_usd_per_kg,
           COALESCE(r.disbursement_pct, 0) AS disb, COALESCE(r.mpf_pct, 0) AS mpf,
           COALESCE(r.customs_usd, 0) AS customs_usd, COALESCE(r.outgoing_freight_usd, 0) AS outf_usd,
           r.sy_only_dhl_1pc_usd AS sy_flat_1pc, r.sy_only_dhl_2pc_usd AS sy_flat_2pc,
           r.selling_factor, r.box_pcs_share, r.extra_in_receiving, r.landed_offset_usd,
           r.sy_duty_rate, r.raw_by_pricing_wt, r.retail_markup,
           r.target_whls_margin, r.min_whls_margin, r.max_whls_margin,
           r.target_retail_margin, r.min_retail_margin, r.max_retail_margin,
           COALESCE(r.cost_recipe, '{DEFAULT_RECIPE}'::jsonb) AS recipe
      FROM styles s
      JOIN seasons se ON se.id = s.season_id
      LEFT JOIN season_rates r ON r.season_id = s.season_id
      JOIN sized sz ON sz.style_id = s.id
      JOIN sizes z ON z.id = sz.size_id
      LEFT JOIN style_sizes ss ON ss.style_id = s.id AND ss.size_id = sz.size_id
      LEFT JOIN est1 e1 ON e1.style_id = s.id
      LEFT JOIN est2 e2 ON e2.style_id = s.id AND e2.size_id = sz.size_id
      LEFT JOIN materials m ON m.id = s.material_id
      LEFT JOIN materials me ON me.id = e1.material_id::bigint
      LEFT JOIN trims t ON t.style_id = s.id
      LEFT JOIN ops o ON o.style_id = s.id
      LEFT JOIN ops_est oe ON oe.style_id = s.id
      LEFT JOIN box_types bt ON bt.length_cm = s.box_length_cm AND bt.depth_cm = s.box_depth_cm
                            AND bt.height_cm = s.box_height_cm
      LEFT JOIN duty_categories dc ON dc.season_id = s.season_id
                                  AND dc.code = COALESCE(s.duty_category, e1.duty_category::int::text)
      CROSS JOIN LATERAL (VALUES ('FAF'), ('FAH')) v(variant)
     WHERE v.variant = 'FAF'
        OR COALESCE(s.finishing_home_price_idr, e1.takehome_idr, 0) > 0
), c1 AS (
    SELECT b.*,
           CASE WHEN b.raw_by_pricing_wt THEN COALESCE(b.pricing_wt, b.dist_wt * b.pricing_wt_factor)
                ELSE b.dist_wt END
             * b.material_price_idr + b.trims_idr + b.raw_extra_idr AS raw_idr,
           b.knit_min / 60.0 * b.labour_idr_hour AS knit_idr,
           (COALESCE(b.op_min_base, 0)
            + CASE WHEN b.variant = 'FAF' THEN COALESCE(b.op_min_fin, 0) ELSE 0 END) / 60.0 * b.labour_idr_hour
           + b.op_idr_base + CASE WHEN b.variant = 'FAF' THEN b.op_idr_fin ELSE 0 END AS ops_idr,
           CASE WHEN b.variant = 'FAH' THEN COALESCE(b.takehome_idr, 0) ELSE 0 END AS takehome_used_idr,
           b.admin_pct * b.admin_base_idr + COALESCE(b.additional_admin_idr, 0) AS admin_idr,
           CASE WHEN b.pcs > 0 THEN b.pcs * b.box_pcs_share * b.box_charge_idr
                                    + b.plastic_charge_idr / b.pcs END AS extra_idr,
           b.box_l * b.box_d * b.box_h / NULLIF(b.volumetric_divisor, 0) AS vol_box_kg,
           b.pcs * b.fin_wt + b.empty_box_wt + b.pcs * COALESCE(b.plastic_wt_kg, 0) AS gross_kg
      FROM base b
), c2 AS (
    SELECT c1.*,
           (c1.raw_idr + c1.knit_idr + c1.ops_idr) / NULLIF(c1.fx, 0) AS total_usd,
           c1.raw_idr + c1.knit_idr + c1.ops_idr
             + c1.takehome_used_idr + c1.embro_idr + c1.vendor_extra_idr AS vendor_idr
      FROM c1
), c AS (
    SELECT c2.*,
           (c2.vendor_idr + c2.admin_idr + c2.labels_tag_cost_idr
            + CASE WHEN c2.extra_in_receiving THEN c2.extra_idr ELSE 0 END)
             / NULLIF(c2.fx, 0) AS recv_usd,
           (c2.vendor_idr + c2.admin_idr + c2.labels_tag_cost_idr
            + CASE WHEN c2.extra_in_receiving THEN c2.extra_idr ELSE 0 END)
             / NULLIF(c2.fx, 0) * c2.selling_factor AS recvsell_usd,
           CASE WHEN c2.extra_in_receiving THEN 0 ELSE c2.extra_idr / NULLIF(c2.fx, 0) END AS extra_usd,
           COALESCE(c2.packaging_fee_idr / NULLIF(c2.fx, 0), 0) AS pack_usd,
           c2.declared_usd * c2.duty_rate * (1 + c2.disb) + c2.declared_usd * c2.mpf AS duty_usd,
           c2.declared_usd * COALESCE(c2.sy_duty_rate, c2.duty_rate) * (1 + c2.disb)
             + c2.declared_usd * c2.mpf AS duty_sy_usd,
           CASE WHEN c2.vol_box_kg < c2.gross_kg THEN c2.fin_wt
                ELSE c2.vol_box_kg / NULLIF(c2.pcs, 0) END * c2.dhl_usd_per_kg AS frt_usd,
           c2.landed_offset_usd AS offset_usd
      FROM c2
), landed AS (
    -- computed once per row: OFFSET 0 keeps the planner from pulling the
    -- sums up into every place the outer query uses them (it did: 3 s a season)
    SELECT c.*, rs.landed_usd, rs.sy1_usd, rs.sy2_usd
      FROM c
     CROSS JOIN LATERAL (SELECT {_recipe_sum('landed')} AS landed_usd,
                                {_recipe_sum('sy1')} AS sy1_usd,
                                {_recipe_sum('sy2')} AS sy2_usd
                         OFFSET 0) rs
)
SELECT l.style_id, l.season_id, l.season, l.style_name, l.size_id, l.size, l.size_order, l.variant,
       -- does this variant decide a channel's margin? NULL / BOTH: show both
       CASE WHEN l.finishing_000 IN ('FAF', 'FAH') THEN l.finishing_000 = l.variant END AS chosen_000,
       CASE WHEN l.finishing_sy  IN ('FAF', 'FAH') THEN l.finishing_sy  = l.variant END AS chosen_sy,
       l.whs_channel, l.sells_000, l.sells_sy,
       round(l.pre_wt, 4) AS pre_wt, round(l.dist_wt, 4) AS dist_wt, round(l.fin_wt, 4) AS fin_wt,
       l.pcs AS pcs_per_box, l.box_l, l.box_d, l.box_h, l.empty_box_wt,
       round(l.gross_kg, 4) AS gross_kg, round(l.vol_box_kg, 4) AS vol_box_kg,
       l.material_name, l.material_price_idr, l.knit_min,
       COALESCE(l.op_min_base, 0) + CASE WHEN l.variant = 'FAF' THEN COALESCE(l.op_min_fin, 0) ELSE 0 END AS op_min,
       l.admin_pct, l.duty_category, l.declared_usd, l.duty_rate,
       round(l.raw_idr, 2) AS raw_idr, round(l.knit_idr, 2) AS knit_idr, round(l.ops_idr, 2) AS ops_idr,
       round(l.total_usd, 4) AS total_usd,
       round(l.takehome_used_idr, 2) AS takehome_idr, l.embro_idr, l.vendor_extra_idr,
       round(l.vendor_idr, 2) AS vendor_idr, round(l.admin_idr, 2) AS admin_idr,
       l.labels_tag_cost_idr AS labels_idr, round(l.extra_idr, 2) AS extra_idr,
       round(l.recv_usd, 4) AS recv_usd, round(l.recvsell_usd, 4) AS recvsell_usd,
       round(l.extra_usd, 4) AS extra_usd, round(l.pack_usd, 4) AS pack_usd,
       round(l.duty_usd, 4) AS duty_usd, round(l.duty_sy_usd, 4) AS duty_sy_usd,
       l.customs_usd, round(l.frt_usd, 4) AS frt_usd, l.outf_usd, l.offset_usd,
       round(l.landed_usd, 4) AS landed_usd, round(l.sy1_usd, 4) AS sy1_usd, round(l.sy2_usd, 4) AS sy2_usd,
       l.whls, l.retail,
       round(1 - l.landed_usd / NULLIF(l.whls, 0), 4) AS margin_whls,
       round(1 - l.sy1_usd / NULLIF(l.retail, 0), 4) AS margin_retail_1pc,
       round(1 - l.sy2_usd / NULLIF(l.retail, 0), 4) AS margin_retail_2pc,
       l.target_whls_margin, l.min_whls_margin, l.max_whls_margin,
       l.target_retail_margin, l.min_retail_margin, l.max_retail_margin,
       -- what the price would be at the season's target: WHLS to the next
       -- half dollar, retail as the sheet does it, ROUNDUP(WHLS x markup)
       ceil(l.landed_usd / NULLIF(1 - l.target_whls_margin, 0) * 2) / 2 AS whls_at_target,
       ceil(COALESCE(l.whls, ceil(l.landed_usd / NULLIF(1 - l.target_whls_margin, 0) * 2) / 2)
            * l.retail_markup) AS retail_at_markup,
       ceil(l.sy1_usd / NULLIF(1 - l.target_retail_margin, 0)) AS retail_at_target,
       l.estimated,
       array_remove(ARRAY[
         CASE WHEN l.fx IS NULL THEN 'season rates' END,
         CASE WHEN l.dist_wt IS NULL THEN 'weight' END,
         CASE WHEN l.fin_wt IS NULL THEN 'finished weight' END,
         CASE WHEN l.material_price_idr IS NULL THEN 'material' END,
         CASE WHEN l.knit_min IS NULL THEN 'knitting minutes' END,
         CASE WHEN l.op_min_base IS NULL THEN 'operations' END,
         CASE WHEN l.admin_pct IS NULL THEN 'admin %' END,
         CASE WHEN l.pcs IS NULL THEN 'pcs / box' END,
         CASE WHEN l.box_l IS NULL OR l.empty_box_wt IS NULL THEN 'box' END,
         CASE WHEN l.duty_rate IS NULL THEN 'duty category' END,
         CASE WHEN l.variant = 'FAF' AND COALESCE(l.takehome_idr, 0) = 0
               AND (l.finishing_000 IN ('FAH', 'BOTH') OR l.finishing_sy IN ('FAH', 'BOTH'))
              THEN 'take-home price (sold FAH)' END,
         CASE WHEN l.whls IS NULL AND l.sells_000 THEN 'WHLS price' END,
         CASE WHEN l.retail IS NULL AND l.sells_sy THEN 'retail price' END
       ]::text[], NULL) AS missing
  FROM landed l
"""

# The export's columns, as 0007 defined them, now taken from v_style_costing.
# One row per colourway and size; the variant is the finishing the style is
# sold with on 000 (FAF when that is not decided).
V_SKU_COSTING = """
CREATE VIEW v_sku_costing AS
SELECT v.style_id, v.size_id, cw.id AS colorway_id, v.season,
       concat(se.cat_code, se.season_number, cc.code, s.gauge, se.style_letter, s.style_number) AS style_code,
       v.style_name, v.size, cw.ws_tag_color AS colorway,
       v.pre_wt, v.fin_wt AS finished_wt, v.pcs_per_box,
       round(v.pre_wt * r.wt_tolerance_low, 5) AS wt_low_tolerance,
       round(v.pre_wt * r.wt_tolerance_high, 5) AS wt_high_tolerance,
       round(v.dist_wt, 5) AS distribution_wt,
       round(v.dist_wt * r.pricing_wt_factor, 5) AS wt_for_pricing,
       v.gross_kg AS gross_kg_full_box,
       round(v.gross_kg / NULLIF(v.pcs_per_box, 0) * r.kg_to_lb, 4) AS lbs_per_item,
       CASE WHEN v.vol_box_kg < v.gross_kg THEN NULL ELSE v.vol_box_kg END AS volumetric_kg_box,
       CASE WHEN v.vol_box_kg < v.gross_kg THEN NULL
            ELSE round(v.vol_box_kg / NULLIF(v.pcs_per_box, 0), 4) END AS volumetric_kg_item,
       v.raw_idr AS material_idr,
       round(v.knit_idr + v.ops_idr, 2) AS labour_idr,
       v.admin_idr,
       v.total_usd AS total_all_costs_usd,
       v.recvsell_usd AS receiving_cost_usd,
       v.extra_usd AS extra_charges_usd,
       v.pack_usd AS packaging_fee_usd,
       round(v.declared_usd * v.duty_rate, 4) AS duty_tax,
       v.duty_usd AS duty_to_usa,
       v.customs_usd,
       round(v.fin_wt * r.dhl_usd_per_kg, 4) AS dhl_air_usd,
       v.frt_usd AS dhl_volumetric_usd,
       round(r.sea_c_rate_usd * (v.box_l * v.box_d * v.box_h / NULLIF(r.container_20ft_cm3, 0))
             / NULLIF(v.pcs_per_box, 0), 4) AS sea_c_usd,
       round(r.sea_p_rate_usd * (v.box_l * v.box_d * v.box_h / NULLIF(r.container_20ft_cm3, 0))
             / NULLIF(v.pcs_per_box, 0), 4) AS sea_p_usd,
       v.landed_usd AS landed_dhl_volumetric_usd,
       v.whls AS whls_line_price_usd,
       v.retail AS whls_retail_price_usd,
       s.sy_retail_price_usd,
       round(v.whls * r.reps_commission_factor, 2) AS whls_after_commission,
       round(v.retail / NULLIF(v.whls, 0), 4) AS final_mark_up,
       v.target_retail_margin, v.min_retail_margin,
       round(v.box_l * v.box_d * v.box_h / NULLIF(r.container_20ft_cm3, 0) * r.container_20ft_cm3
             / NULLIF(r.packing_volume_divisor_cm3, 0) / NULLIF(v.pcs_per_box, 0) * 10000, 6) AS packing_volume
  FROM v_style_costing v
  JOIN styles s ON s.id = v.style_id
  JOIN seasons se ON se.id = s.season_id
  LEFT JOIN season_rates r ON r.season_id = s.season_id
  LEFT JOIN content_codes cc ON cc.id = s.content_code_id
  LEFT JOIN style_colorways cw ON cw.style_id = s.id
 WHERE v.variant = CASE WHEN s.finishing_000 = 'FAH'
                         AND COALESCE(s.finishing_home_price_idr, 0) > 0
                        THEN 'FAH' ELSE 'FAF' END
"""

RULES = [
    ("COST_OTHER_WORKBOOK", "warning", "Rate read from another workbook",
     "The row takes FX, labour or another rate from a linked file ([1]F26!...), "
     "so it is costed at that season's rates, not this one's."),
    ("COST_TYPED_OVER_FORMULA", "warning", "Number typed over the season's formula",
     "A cost cell holds a typed number where every other row has the formula."),
    ("COST_FORMULA_DIFFERS", "warning", "Formula differs from the season's",
     "e.g. the box fee not divided by four, one label cell instead of two."),
    ("COST_DUTY_RATE", "warning", "Duty rate differs from its category",
     "The row's duty rate is not the rate of its duty category this season."),
    ("COST_TEXT_IN_NUMBER", "info", "Text in a number cell",
     "e.g. '18 MIN' in the take-home price; Excel treats it as zero or #VALUE!."),
    ("COST_ERROR_VALUE", "error", "Error value in a cost or price cell",
     "#REF!, #VALUE! or #DIV/0! where a number should be."),
    ("COST_PRICE_LADDER", "info", "WHLS is a +1 ladder, not a price",
     "The cell reads =KA#+1 from the row above; the style's price is the one most rows carry."),
    ("COST_VENDOR_OTHER_COLUMN", "warning", "Vendor price adds money from an unexpected column",
     "The vendor formula adds a column that is neither take-home nor embroidery."),
    ("COST_SIZE_VARIES", "warning", "Minutes differ between sizes of one style",
     "One size knits or makes up in different minutes from the style's other sizes; "
     "the app keeps the style's usual value."),
    ("COST_NOT_COSTED", "info", "Style on the IM with no cost inputs",
     "No weight and no minutes: the costing uses estimates until they are filled in."),
    ("STYLE_NAME_HAS_SIZE", "warning", "Style name carries a size",
     "e.g. 'BLOSSOM CROPPED CARDI COTTON- M/L': a size row of another style made into a style "
     "of its own. It is left out of the estimates; merge or delete it."),
    ("STYLE_NOT_A_STYLE", "warning", "Row imported as a style is not a style",
     "A sheet heading (DESCRIPTION, REPEAT STYLES) or a stray cell (320) made into a style. "
     "It is left out of the estimates; delete it."),
]

NEW_OPERATIONS = [
    ("CROCHET_BUTTONHOLE", "Crochet lubang kancing", 20), ("SEW_BUTTON", "Pasang kancing", 21),
    ("SEW_ZIPPER", "Jahit resleting", 22), ("SOAK_PANEL", "Rendam panel", 23),
    ("RINSE", "Bilas", 24), ("DRY_HALF", "Jemur 1/2 kering", 25), ("DRYER", "Ke pengeringan", 26),
    ("EMBRO", "Embro", 27), ("FOIL", "Foil", 28),
]


def upgrade():
    op.execute("""
        ALTER TABLE season_rates
          ADD COLUMN selling_factor      numeric(8,4) NOT NULL DEFAULT 1,
          ADD COLUMN box_pcs_share       numeric(8,4) NOT NULL DEFAULT 0.25,
          ADD COLUMN extra_in_receiving  boolean NOT NULL DEFAULT false,
          ADD COLUMN landed_offset_usd   numeric(10,4) NOT NULL DEFAULT 0,
          ADD COLUMN sy_duty_rate        numeric(10,6),
          ADD COLUMN raw_by_pricing_wt   boolean NOT NULL DEFAULT false,
          ADD COLUMN knit_minutes_basis  text NOT NULL DEFAULT 'DEV'
                                         CHECK (knit_minutes_basis IN ('DEV', 'PROD')),
          ADD COLUMN cost_recipe         jsonb,
          ADD COLUMN target_whls_margin  numeric(8,4),
          ADD COLUMN min_whls_margin     numeric(8,4),
          ADD COLUMN max_whls_margin     numeric(8,4),
          ADD COLUMN max_retail_margin   numeric(8,4),
          ADD COLUMN retail_markup       numeric(8,4),
          ADD COLUMN rates_source        jsonb
    """)
    op.execute("""
        ALTER TABLE styles
          ADD COLUMN distribution_wt_add_kg numeric(8,4),
          ADD COLUMN declared_value_usd     numeric(12,4),
          ADD COLUMN vendor_extra_idr       numeric(14,2),
          ADD COLUMN raw_extra_idr          numeric(14,2),
          ADD COLUMN knit_minutes_basis     text CHECK (knit_minutes_basis IN ('DEV', 'PROD'))
    """)
    op.execute("ALTER TABLE style_sizes ADD COLUMN distribution_wt_kg numeric(10,5),"
               " ADD COLUMN pricing_wt_kg numeric(10,5)")
    op.execute("ALTER TABLE style_operations ADD COLUMN price_idr numeric(14,2)")
    op.execute("""
        CREATE TABLE style_estimates (
            id          bigserial PRIMARY KEY,
            style_id    bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            size_id     bigint REFERENCES sizes(id),
            field       text   NOT NULL,
            value       numeric NOT NULL,
            method      text   NOT NULL,
            basis       jsonb,
            confidence  numeric(5,3),
            batch_id    bigint REFERENCES import_batches(id) ON DELETE SET NULL,
            created_at  timestamptz NOT NULL DEFAULT now()
        )
    """)
    op.execute("CREATE UNIQUE INDEX style_estimates_one"
               " ON style_estimates (style_id, COALESCE(size_id, 0), field)")
    op.execute("""
        CREATE TABLE costing_checks (
            id          bigserial PRIMARY KEY,
            batch_id    bigint REFERENCES import_batches(id) ON DELETE CASCADE,
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            style_id    bigint REFERENCES styles(id) ON DELETE CASCADE,
            size_id     bigint REFERENCES sizes(id),
            variant     text,
            sheet_row   integer NOT NULL,
            description text,
            excel       jsonb  NOT NULL,
            cause       text,
            UNIQUE (batch_id, sheet_row)
        )
    """)
    op.execute("CREATE INDEX costing_checks_style ON costing_checks (style_id)")
    for code, severity, title, desc in RULES:
        op.execute(
            "INSERT INTO review_rules (code, severity, title, description) VALUES "
            f"('{code}', '{severity}', '{title.replace(chr(39), chr(39) * 2)}', "
            f"'{desc.replace(chr(39), chr(39) * 2)}') ON CONFLICT (code) DO NOTHING")
    for code, name, order in NEW_OPERATIONS:
        op.execute(
            "INSERT INTO operations (code, name, rate_basis, applies_by_default, sort_order) "
            f"SELECT '{code}', '{name}', 'standard', false, {order} "
            f"WHERE NOT EXISTS (SELECT 1 FROM operations WHERE code = '{code}')")
    op.execute("DROP VIEW IF EXISTS v_sku_costing")
    op.execute(V_STYLE_COSTING)
    op.execute(V_SKU_COSTING)


def downgrade():
    op.execute("DROP VIEW IF EXISTS v_sku_costing")
    op.execute("DROP VIEW IF EXISTS v_style_costing")
    raise RuntimeError("0039 has no automatic downgrade past the views: restore 0007's "
                       "v_sku_costing from git and drop the added columns by hand.")
