"""Costing, read only: the chain per style, the margin board, the Excel check.

Every figure comes from v_style_costing (migration 0039), which costs each
style the way its season's IM MASTER does. Nothing here computes a cost or
writes anything; it reads the view, the estimates behind it, and what the
IM loader and the estimator recorded about where each number came from.
"""
from __future__ import annotations

import collections
import contextlib
import re

from psycopg.rows import dict_row

from .db import pool


@contextlib.contextmanager
def _reading():
    """A cursor for reading the costing view, with JIT off.

    v_style_costing is one wide query. For a season with many estimates its
    cost estimate crosses Postgres's JIT threshold, and compiling it then
    costs several times what running it does (S25 on 4 Dec: 630 ms with JIT,
    160 ms without). SET LOCAL ends with the transaction, so nothing else on
    the pooled connection is affected.
    """
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SET LOCAL jit = off")
        yield cur

# ------------------------------------------------------------------ season
SEASON_RATES = """
SELECT se.code AS season, se.name, r.exchange_rate_idr_usd AS fx,
       r.labour_rate_idr_per_hour, r.labour_multiplier, r.admin_base_idr, r.additional_admin_idr,
       r.labels_tag_cost_idr, r.packaging_fee_idr, r.box_charge_idr, r.box_pcs_share,
       r.plastic_charge_idr, r.plastic_wt_kg, r.distribution_wt_add_kg, r.pricing_wt_factor,
       r.volumetric_divisor, r.dhl_usd_per_kg, r.disbursement_pct, r.mpf_pct, r.customs_usd,
       r.outgoing_freight_usd, r.sy_only_dhl_1pc_usd, r.sy_only_dhl_2pc_usd, r.selling_factor,
       r.extra_in_receiving, r.landed_offset_usd, r.sy_duty_rate, r.raw_by_pricing_wt,
       r.knit_minutes_basis, r.retail_markup,
       r.target_whls_margin, r.min_whls_margin, r.max_whls_margin,
       r.target_retail_margin, r.min_retail_margin, r.max_retail_margin,
       r.cost_recipe, r.rates_source,
       (SELECT json_agg(json_build_object('code', d.code, 'rate', d.usa_duty_rate,
                                          'declared_usd', d.declared_value_usd) ORDER BY d.code)
          FROM duty_categories d WHERE d.season_id = se.id) AS duty_categories
  FROM seasons se LEFT JOIN season_rates r ON r.season_id = se.id
"""


def seasons() -> list[dict]:
    """Every season's rates, recipe and targets, with where they were read from."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(SEASON_RATES + " ORDER BY se.year_yy, se.season_type DESC")
        return [dict(r) for r in cur.fetchall()]


def season(code: str) -> dict | None:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(SEASON_RATES + " WHERE se.code = %s", (code,))
        r = cur.fetchone()
        return dict(r) if r else None


# ------------------------------------------------------------------- style
def style(style_id: int) -> dict | None:
    """One style's costing: every size x finishing, the estimates it leans on,
    Excel's own figure for the same rows, and the review items it raised."""
    with _reading() as cur:
        return _style(cur, style_id)


def preview(style_id: int, payload: dict) -> dict | None:
    """The costing as it would be if the editor's form were saved now.

    Not a second copy of the arithmetic: the form is written by the same
    code a save runs (repo.write_style) and read back through the same
    view, inside a transaction that is always rolled back. Nothing it does
    is kept, and what it shows cannot drift from what Save would store.
    """
    from . import repo  # noqa: PLC0415 — repo imports nothing from here

    with pool.connection() as conn:
        try:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute("SET LOCAL jit = off")
                cur.execute("SELECT 1 FROM styles WHERE id = %s", (style_id,))
                if not cur.fetchone():
                    return None
                repo.write_style(cur, payload, style_id)
                out = _style(cur, style_id)
        finally:
            conn.rollback()
    if out:
        out["preview"] = True
    return out


def _style(cur, style_id: int) -> dict | None:
    """The chain, read on the cursor given: committed rows, or a preview's
    uncommitted ones."""
    cur.execute("""SELECT s.id, s.style_name, se.code AS season, s.finishing_000, s.finishing_sy,
                          s.whs_channel, s.sell_000, s.sell_sy, s.knit_minutes_basis
                     FROM styles s JOIN seasons se ON se.id = s.season_id WHERE s.id = %s""", (style_id,))
    head = cur.fetchone()
    if not head:
        return None
    cur.execute("""SELECT * FROM v_style_costing WHERE style_id = %s
                    ORDER BY size_order, variant""", (style_id,))
    rows = [dict(r) for r in cur.fetchall()]
    cur.execute("""SELECT e.field, z.code AS size, e.value, e.method, e.basis, e.confidence, e.created_at
                     FROM style_estimates e LEFT JOIN sizes z ON z.id = e.size_id
                    WHERE e.style_id = %s ORDER BY e.field, z.sort_order""", (style_id,))
    estimates = [dict(r) for r in cur.fetchall()]
    # Excel's figure per size and finishing: the rows of the sheet agree
    # with each other almost always; where they do not, the spread shows.
    cur.execute("""SELECT z.code AS size, k.variant,
                          count(*) AS rows, min(k.sheet_row) AS first_row,
                          min((k.excel->>'landed')::numeric) AS landed_min,
                          max((k.excel->>'landed')::numeric) AS landed_max,
                          min((k.excel->>'sy1')::numeric) AS sy1_min,
                          max((k.excel->>'sy1')::numeric) AS sy1_max,
                          (array_agg(DISTINCT k.cause) FILTER (WHERE k.cause IS NOT NULL))[1:3] AS causes
                     FROM costing_checks k LEFT JOIN sizes z ON z.id = k.size_id
                    WHERE k.style_id = %s
                    GROUP BY z.code, z.sort_order, k.variant ORDER BY z.sort_order, k.variant""", (style_id,))
    excel = [dict(r) for r in cur.fetchall()]
    cur.execute("""SELECT i.rule_code AS rule, r.title, r.severity, i.raw_value, i.locator, i.detail, i.status
                     FROM review_items i JOIN review_rules r ON r.code = i.rule_code
                    WHERE i.raw_value = %s OR i.detail->>'style_id' = %s
                    ORDER BY r.severity, i.rule_code""",
                (f"{head['season']} · {head['style_name']}", str(style_id)))
    review = [dict(r) for r in cur.fetchall()]
    return {"style": dict(head), "rows": rows, "estimates": estimates, "excel": excel,
            "review": review, "season": season(head["season"])}


# ------------------------------------------------------------------- board
BOARD = """
WITH v AS (
    SELECT v.*,
           row_number() OVER (PARTITION BY v.style_id, v.variant
                              ORDER BY (v.size = 'M/L') DESC, abs(v.size_order - 3), v.size_order) AS pick,
           min(v.margin_whls) OVER w AS margin_whls_low, max(v.margin_whls) OVER w AS margin_whls_high,
           min(v.margin_retail_1pc) OVER w AS margin_retail_low,
           max(v.margin_retail_1pc) OVER w AS margin_retail_high
      FROM v_style_costing v
     WHERE v.season = %(season)s
    WINDOW w AS (PARTITION BY v.style_id, v.variant)
)
SELECT v.style_id, v.style_name, s.style_number, c.name AS collection, v.variant, v.size,
       v.chosen_000, v.chosen_sy, v.sells_000, v.sells_sy, v.whs_channel,
       v.landed_usd, v.sy1_usd, v.sy2_usd, v.whls, v.retail,
       v.margin_whls, v.margin_retail_1pc, v.margin_retail_2pc,
       v.margin_whls_low, v.margin_whls_high, v.margin_retail_low, v.margin_retail_high,
       v.whls_at_target, v.retail_at_markup, v.retail_at_target,
       v.estimated, v.missing
  FROM v JOIN styles s ON s.id = v.style_id
  LEFT JOIN collections c ON c.id = s.collection_id
 WHERE v.pick = 1
 ORDER BY v.style_name, v.variant
"""


def board(code: str) -> dict | None:
    """The season's margins: one line per style and finishing, at M/L (the
    size each sheet types first), with the spread across sizes beside it."""
    head = season(code)
    if head is None:
        return None
    with _reading() as cur:
        cur.execute(BOARD, {"season": code})
        rows = [dict(r) for r in cur.fetchall()]
        # styles the view has no line for: no size, nothing to estimate from
        cur.execute("""SELECT s.id AS style_id, s.style_name,
                              (SELECT i.rule_code FROM review_items i
                                WHERE i.raw_value = se.code || ' · ' || s.style_name
                                  AND i.rule_code IN ('STYLE_NAME_HAS_SIZE', 'STYLE_NOT_A_STYLE')
                                LIMIT 1) AS flagged
                         FROM styles s JOIN seasons se ON se.id = s.season_id
                        WHERE se.code = %s
                          AND NOT EXISTS (SELECT 1 FROM v_style_costing v WHERE v.style_id = s.id)
                        ORDER BY s.style_name""", (code,))
        uncosted = [dict(r) for r in cur.fetchall()]
    return {"season": head, "rows": rows, "uncosted": uncosted}


# ------------------------------------------------------------ excel check
CHECK_STEPS = [("total", "total_usd", 0.005), ("vendor", "vendor_idr", 1.0),
               ("recvsell", "recvsell_usd", 0.005), ("duty", "duty_usd", 0.005),
               ("frt", "frt_usd", 0.005), ("landed", "landed_usd", 0.01), ("sy1", "sy1_usd", 0.01)]

CHECK_SQL = """
WITH pairs AS (
    SELECT k.id, se.code AS season, k.style_id, k.sheet_row, k.description, k.variant AS xl_variant,
           k.cause, k.excel, v.variant, v.style_name, v.size,
           v.total_usd, v.vendor_idr, v.recvsell_usd, v.duty_usd, v.frt_usd, v.landed_usd, v.sy1_usd,
           v.missing, v.estimated,
           row_number() OVER (PARTITION BY k.id ORDER BY
               CASE WHEN k.variant = v.variant THEN 0 ELSE 1 END,
               abs(COALESCE(v.landed_usd, 1e9) - COALESCE((k.excel->>'landed')::numeric, 0))) AS pick
      FROM costing_checks k
      JOIN seasons se ON se.id = k.season_id
      LEFT JOIN v_style_costing v ON v.style_id = k.style_id AND v.size_id = k.size_id
                                 AND (k.variant IS NULL OR v.variant = k.variant)
                                 -- lets the view cost one season, not all of them
                                 AND (%(season)s::text IS NULL OR v.season = %(season)s)
     WHERE (%(season)s::text IS NULL OR se.code = %(season)s)
)
SELECT * FROM pairs WHERE pick = 1 ORDER BY season, sheet_row
"""

PRICE_FIELDS = ("whls", "retail")      # estimated prices cost nothing


def classify(r) -> tuple[str, str, tuple | None]:
    """One IM row against the app's row for it -> (kind, reason, (step, delta)).

    kind: same | excel | estimate | differs | no_app_row | cannot_cost
    """
    if r["variant"] is None:
        return "no_app_row", "style or size not in the app", None
    if r["landed_usd"] is None:
        return "cannot_cost", "missing: " + ", ".join(r["missing"] or ["?"]), None
    xl = r["excel"] or {}
    for step, col, tol in CHECK_STEPS:
        x, a = xl.get(step), r[col]
        if x is not None and a is not None and abs(float(a) - float(x)) > tol:
            first = (step, float(a) - float(x))
            break
    else:
        return "same", "same as Excel", None
    est = [e for e in r["estimated"] or [] if e not in PRICE_FIELDS]
    if est:
        return "estimate", "the app fills a gap with an estimate: " + ", ".join(est), first
    if r["cause"]:
        return "excel", r["cause"], first
    return "differs", f"differs at {first[0]}", first


# a figure, not the digits of a code such as F26 (x is a box dimension's separator: 58x34x47)
NUMBER = re.compile(r"(?<![A-WYZa-wyz_\d.])-?\d+(?:\.\d+)?")


def shape(reason: str) -> str:
    """A reason without its figures, so one kind of slip is one line, not one per number:
    'knit minutes 75 (other sizes 79)' and '... 48 (other sizes 51)' are both
    'knit minutes … (other sizes …)'. Each example keeps its own figures."""
    return NUMBER.sub("…", reason)


def excel_check(season_code: str | None = None, examples: int = 5) -> list[dict]:
    """How v_style_costing compares with Excel's own figure, row by row, per season."""
    with _reading() as cur:
        cur.execute(CHECK_SQL, {"season": season_code})
        rows = cur.fetchall()
    out = collections.OrderedDict()
    for r in rows:
        s = out.setdefault(r["season"], {
            "season": r["season"], "rows": 0, "kinds": collections.Counter(),
            "reasons": collections.defaultdict(lambda: {"rows": 0, "kind": None, "styles": set(),
                                                         "examples": []})})
        kind, reason, first = classify(r)
        s["rows"] += 1
        s["kinds"][kind] += 1
        g = s["reasons"][shape(reason)]
        g["rows"] += 1
        g["kind"] = kind
        g["styles"].add(r["style_name"] or r["description"])
        if len(g["examples"]) < examples and kind != "same":
            g["examples"].append({"row": r["sheet_row"], "description": r["description"],
                                  "style_id": r["style_id"], "variant": r["variant"] or r["xl_variant"],
                                  "step": first and first[0], "delta": first and round(first[1], 4),
                                  "reason": reason})
    result = []
    for s in out.values():
        comparable = sum(v for k, v in s["kinds"].items() if k not in ("no_app_row", "cannot_cost"))
        reasons = [{"reason": k, "kind": g["kind"], "rows": g["rows"], "styles": len(g["styles"]),
                    "examples": g["examples"]}
                   for k, g in sorted(s["reasons"].items(), key=lambda kv: -kv[1]["rows"])]
        result.append({"season": s["season"], "rows": s["rows"], "comparable": comparable,
                       "kinds": dict(s["kinds"]), "reasons": reasons})
    return result


def review(season_code: str | None = None) -> list[dict]:
    """The costing review queue, by rule: the sheet's slips and the app's own flags."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""
            SELECT r.code AS rule, r.title, r.severity, r.description,
                   json_agg(json_build_object(
                       'raw_value', i.raw_value, 'locator', i.locator, 'detail', i.detail,
                       'status', i.status, 'style_id', COALESCE((i.detail->>'style_id')::bigint, s.id))
                       ORDER BY i.raw_value) AS items
              FROM review_items i
              JOIN review_rules r ON r.code = i.rule_code
              LEFT JOIN seasons se ON se.code = split_part(i.raw_value, ' · ', 1)
              LEFT JOIN styles s ON s.season_id = se.id
                                AND s.style_name = substr(i.raw_value, length(se.code) + 4)
             WHERE i.entity = 'costing' AND i.status = 'open'
               AND (%(season)s::text IS NULL OR split_part(i.raw_value, ' · ', 1) = %(season)s)
             GROUP BY r.code, r.title, r.severity, r.description
             ORDER BY CASE r.severity WHEN 'error' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END, r.code
        """, {"season": season_code})
        return [dict(r) for r in cur.fetchall()]
