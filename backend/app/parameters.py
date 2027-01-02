"""The Parameter page: a season's constants, read and changed.

Asked for on 14 Dec 2026: "in the MiSC. let's add a widget button called
Parameter. that bring us to the settings. this settings is setting a
parameter that change the constant that affect the formula."

The constants are the numbers the IM MASTER keeps above its header row — the
exchange rate, the labour rate, the box charge, the duty rates — one of each
for the season. They have lived in `season_rates` and `duty_categories`
since the costing was built, filled by load_costing.py from each workbook,
and the costing views (migration 0039) read them live. So nothing is worked
out or copied here: changing one changes every figure that hangs off it, on
every screen, the next time it is read.

NOT here, on purpose: which parts make up the landed cost (cost_recipe), and
the yes/no switches beside it. Those are the shape of a season's formula,
not a constant in it.
"""
from __future__ import annotations

from decimal import Decimal, InvalidOperation

from psycopg import errors, sql
from psycopg.rows import dict_row

from .db import pool, transaction

# (column, label, unit, what it does, options)
#
#   pct    stored as a fraction, shown and typed as a percentage
#   zero   0 is an answer. Without it the figure has to be above 0: it is
#          divided by, or a 0 would wipe out everything it multiplies.
#   signed may be below 0
#   empty  may be left blank: the costing reads a blank as "not charged"
#          or leaves one column of the sheet blank, and nothing else breaks
#   role   only drawn for a season whose landed cost has that part
GROUPS = (
    ("labour", "Minutes into money", (
        ("labour_rate_idr_per_hour", "Labour rate", "IDR / hour",
         "In the IM MASTER: monthly wage ÷ 173 hours × 1.6", {}),
        ("labour_multiplier", "Labour multiplier", "×",
         "Every operation and the knitting are multiplied by this", {}),
        ("exchange_rate_idr_usd", "Exchange rate", "IDR / USD",
         "Turns every rupiah cost into dollars", {}),
    )),
    ("weight", "Weight", (
        ("distribution_wt_add_kg", "Distribution weight", "+ kg",
         "Added to the pre-component weight", {"zero": True}),
        ("pricing_wt_factor", "Weight for pricing", "×",
         "Distribution weight times this", {}),
        ("wt_tolerance_low", "Low tolerance", "×", "0.96 in the IM MASTER", {"empty": True}),
        ("wt_tolerance_high", "High tolerance", "×", "1.04 in the IM MASTER", {"empty": True}),
        ("kg_to_lb", "Kilograms to pounds", "×", "2.2046 in the IM MASTER", {"empty": True}),
    )),
    ("bali", "Admin, labels and packing", (
        ("admin_base_idr", "Admin", "IDR", "Times the style's admin %", {"zero": True}),
        ("additional_admin_idr", "Additional admin", "IDR", "Added to every piece",
         {"zero": True, "empty": True}),
        ("labels_tag_cost_idr", "Labels and tag", "IDR", "Per piece", {"zero": True}),
        ("packaging_fee_idr", "Packaging fee", "IDR", "Per piece", {"zero": True, "empty": True}),
        ("box_charge_idr", "Box charge", "IDR", "The EXTRA CHARGES – BOXES column", {"zero": True}),
        ("box_pcs_share", "Box charge share", "×",
         "Pieces per box × this × the box charge (0.25 is the sheet's ÷ 4)", {"zero": True}),
        ("plastic_charge_idr", "Plastic charge", "IDR", "Per box, shared by its pieces", {"zero": True}),
        ("plastic_wt_kg", "Plastic weight", "kg", "Per piece, in the gross weight",
         {"zero": True, "empty": True}),
    )),
    ("freight", "Freight", (
        ("dhl_usd_per_kg", "DHL air", "USD / kg", "", {"zero": True}),
        ("volumetric_divisor", "Volumetric divisor", "cm³ / kg",
         "Box length × depth × height ÷ this", {}),
        ("outgoing_freight_usd", "Outgoing freight", "USD", "Per piece", {"zero": True, "empty": True}),
        ("sy_only_dhl_1pc_usd", "SY shipping, 1 piece", "USD", "In the SY landed cost", {"zero": True}),
        ("sy_only_dhl_2pc_usd", "SY shipping, 2 pieces", "USD", "Per piece, when two go together",
         {"zero": True}),
        ("container_20ft_cm3", "20' container", "cm³", "For the sea freight columns", {"empty": True}),
        ("sea_c_rate_usd", "Sea freight, SEA-C", "USD / container", "",
         {"zero": True, "empty": True}),
        ("sea_p_rate_usd", "Sea freight, SEA-P", "USD / container", "",
         {"zero": True, "empty": True}),
        ("packing_volume_divisor_cm3", "Packing volume divisor", "cm³",
         "For the packing volume entered in Salesforce", {"empty": True}),
    )),
    ("duty", "Duty and customs", (
        ("disbursement_pct", "Disbursement fee", "% of the duty", "", {"pct": True, "zero": True, "empty": True}),
        ("mpf_pct", "Merchandise processing fee", "% of the value", "",
         {"pct": True, "zero": True, "empty": True}),
        ("customs_usd", "Customs", "USD", "Per piece", {"zero": True, "empty": True}),
        ("sy_duty_rate", "SY duty rate", "%", "In place of the category's rate on SY",
         {"pct": True, "zero": True, "empty": True, "role": "duty_sy"}),
    )),
    ("price", "Prices", (
        ("selling_factor", "Receiving cost to selling price", "×", "", {}),
        ("landed_offset_usd", "Landed cost adjustment", "USD", "As this season's IM MASTER has it",
         {"zero": True, "signed": True, "role": "offset"}),
        ("reps_commission_factor", "WHLS for reps", "×", "0.88 in the S27 IM MASTER", {"empty": True}),
        ("retail_markup", "Retail markup", "×", "WHLS price × this", {"empty": True}),
    )),
    # The lowest is the threshold: under it the IM Sheet turns the margin
    # red (im_sheet.SEASON sends it, frontend/src/imsheet.js compares).
    ("margin", "Margin threshold", (
        ("min_whls_margin", "WHLS margin, lowest", "%", "Below this, the margin turns red on the IM Sheet",
         {"pct": True, "empty": True}),
        ("target_whls_margin", "WHLS margin, target", "%", "", {"pct": True, "empty": True}),
        ("max_whls_margin", "WHLS margin, highest", "%", "", {"pct": True, "empty": True}),
        ("min_retail_margin", "Retail margin, lowest", "%", "Below this, the margin turns red on the IM Sheet",
         {"pct": True, "empty": True}),
        ("target_retail_margin", "Retail margin, target", "%", "", {"pct": True, "empty": True}),
        ("max_retail_margin", "Retail margin, highest", "%", "", {"pct": True, "empty": True}),
    )),
)

# What a duty category holds, as `duty:345:rate`.
DUTY = {
    "rate": ("usa_duty_rate", "duty rate", "%", {"pct": True, "zero": True, "empty": True}),
    "value": ("declared_value_usd", "declared value", "USD", {"zero": True, "empty": True}),
}

COLUMNS = {name: (label, opts) for _, _, fields in GROUPS
           for name, label, _, _, opts in fields}


class Stale(Exception):
    """Somebody else changed the figure since this page read it."""


def _plain(v) -> str | None:
    """A stored number as it would be typed: 16500, not 16500.00. A string,
    so no figure is bent by a trip through a float on the way."""
    if v is None:
        return None
    return format(Decimal(v).normalize(), "f")


def _number(raw) -> Decimal | None:
    if raw is None or str(raw).strip() == "":
        return None
    try:
        n = Decimal(str(raw).strip())
    except InvalidOperation:
        n = None
    if n is None or not n.is_finite():
        raise ValueError(f"{raw!r} is not a number")
    return n


def _field(key: str) -> tuple[str, dict]:
    """(how the figure is named to a person, its rules) for a key."""
    if key in COLUMNS:
        return COLUMNS[key]
    part = key.split(":")
    if len(part) == 3 and part[0] == "duty" and part[1].isalnum() and part[2] in DUTY:
        _, label, _, opts = DUTY[part[2]]
        return f"{part[1]} {label}", opts
    raise ValueError(f"{key!r} is not a parameter")


def _checked(key: str, raw) -> Decimal | None:
    label, opts = _field(key)
    try:
        n = _number(raw)
    except ValueError as exc:
        raise ValueError(f"{label}: {exc}") from None
    if n is None:
        if opts.get("empty"):
            return None
        raise ValueError(f"{label} cannot be empty: the costing needs it")
    if n < 0 and not opts.get("signed"):
        raise ValueError(f"{label} cannot be below 0")
    if n == 0 and not opts.get("zero"):
        raise ValueError(f"{label} has to be above 0")
    if opts.get("pct") and n >= 1:
        raise ValueError(f"{label} has to be below 100%")
    return n


def _season(cur, code: str, lock: bool = False) -> dict | None:
    cur.execute("SELECT id, code FROM seasons WHERE code = %s"
                + (" FOR UPDATE" if lock else ""), ((code or "").strip().upper(),))
    return cur.fetchone()


def _values(cur, season_id: int) -> tuple[dict, dict]:
    """Every parameter of the season as {key: Decimal | None}, and the row."""
    cur.execute("SELECT * FROM season_rates WHERE season_id = %s", (season_id,))
    row = cur.fetchone() or {}
    values = {name: row.get(name) for name in COLUMNS}
    cur.execute("SELECT code, usa_duty_rate, declared_value_usd FROM duty_categories"
                " WHERE season_id = %s ORDER BY code", (season_id,))
    for d in cur.fetchall():
        for part, (column, *_rest) in DUTY.items():
            values[f"duty:{d['code']}:{part}"] = d[column]
    return values, row


def _read(cur, season: dict) -> dict:
    values, row = _values(cur, season["id"])
    recipe = row.get("cost_recipe") or {}
    roles = {p.get("role") for parts in recipe.values() for p in parts}
    cur.execute("SELECT count(*) AS n FROM styles WHERE season_id = %s", (season["id"],))
    styles = cur.fetchone()["n"]
    # The duty categories are the same two codes every season. A season that
    # has none yet is offered them with nothing in, or there would be
    # nowhere to type its duty rates.
    codes = sorted({k.split(":")[1] for k in values if k.startswith("duty:")})
    if not codes:
        cur.execute("SELECT DISTINCT code FROM duty_categories ORDER BY code")
        codes = [r["code"] for r in cur.fetchall()]

    groups = []
    for key, title, fields in GROUPS:
        out = [{"key": name, "label": label, "unit": unit, "hint": hint,
                "pct": bool(opts.get("pct")), "optional": bool(opts.get("empty"))}
               for name, label, unit, hint, opts in fields
               if not opts.get("role") or opts["role"] in roles]
        if key == "duty":
            out = [{"key": f"duty:{code}:{part}", "label": f"{code} {label}", "unit": unit,
                    "hint": "Duty category " + code,
                    "pct": bool(opts.get("pct")), "optional": True}
                   for code in codes
                   for part, (_, label, unit, opts) in DUTY.items()] + out
        groups.append({"key": key, "title": title, "fields": out})

    return {
        "season": season["code"],
        "styles": styles,
        "has_rates": bool(row),
        "groups": groups,
        "values": {f["key"]: _plain(values.get(f["key"])) for g in groups for f in g["fields"]},
    }


def read(code: str) -> dict | None:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        season = _season(cur, code)
        return _read(cur, season) if season else None


def write(code: str, changes: dict, was: dict) -> dict | None:
    """Store the figures that changed, and answer with the season read again.

    Only the ones sent are touched. `was` is what the page read for each of
    them: if another person has changed one since, nothing is stored and the
    page is told, because a constant moves the cost of every style in the
    season and the last one to press Save should not win by accident.
    """
    if not isinstance(changes, dict) or not changes:
        raise ValueError("Nothing to save")
    was = was if isinstance(was, dict) else {}
    new = {key: _checked(key, raw) for key, raw in changes.items()}
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        season = _season(cur, code, lock=True)
        if not season:
            return None
        now, row = _values(cur, season["id"])
        for key in new:
            if _number(was.get(key)) != now.get(key):
                stored = _plain(now.get(key))
                raise Stale(f"{_field(key)[0]} was changed by somebody else"
                            f" (it is now {stored if stored is not None else 'empty'})."
                            " Reload the page to see it.")
        try:
            rates = {k: v for k, v in new.items() if k in COLUMNS}
            if not row:
                cur.execute("INSERT INTO season_rates (season_id) VALUES (%s)", (season["id"],))
            if rates:
                cur.execute(
                    sql.SQL("UPDATE season_rates SET {} WHERE season_id = %s").format(
                        sql.SQL(", ").join(sql.SQL("{} = %s").format(sql.Identifier(k))
                                           for k in rates)),
                    [*rates.values(), season["id"]])
            for key, value in new.items():
                if key in COLUMNS:
                    continue
                _, duty, part = key.split(":")
                column = sql.Identifier(DUTY[part][0])
                cur.execute(
                    sql.SQL("INSERT INTO duty_categories (season_id, code, {c}) VALUES (%s, %s, %s)"
                            " ON CONFLICT (season_id, code) DO UPDATE SET {c} = EXCLUDED.{c}")
                    .format(c=column), (season["id"], duty, value))
        except errors.NumericValueOutOfRange:
            raise ValueError("One of the figures is too large to be right") from None
        # The columns keep two to six decimals, so 0.001 of an exchange rate
        # is stored as 0.00 — and divided by, on every style in the season.
        # Raising here takes the whole save back.
        kept, _ = _values(cur, season["id"])
        for key, value in new.items():
            if value and not kept.get(key):
                raise ValueError(f"{_field(key)[0]} is too small to be stored")
        return _read(cur, season)
