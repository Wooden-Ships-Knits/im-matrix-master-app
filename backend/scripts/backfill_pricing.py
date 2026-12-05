"""Fill the Pricing Matrix from IM MASTER: the prices and FAF / FAH, nothing else.

    /usr/bin/python3 backend/scripts/backfill_pricing.py --all
    /usr/bin/python3 backend/scripts/backfill_pricing.py --season F27
    /usr/bin/python3 backend/scripts/backfill_pricing.py --all --dry-run

Reads each workbook with the same reader the import uses (import_season.collect),
so a price is found the same way in both, and writes only the columns the
Pricing Matrix card shows, through PATCH /api/matrix/<id> — the call the card
itself makes. A style's sizes, colourways and BOM are not touched.

Additive: a column the IM leaves empty is skipped, not blanked, so a price
somebody typed on the sheet survives a backfill from a workbook that does not
have it yet. Where the IM has a figure and the app holds a different one, the
IM's is written — it is the record the sheet is filled from.

Except the four prices, which this only fills where the app has none. Their
owner is load_costing.py, whose reader takes the column the season's margin
uses (F25's "+ $2 surcharge" one) and the price most of a style's rows carry,
leaving out +1 ladders. This reader takes the plain WHLS column and whichever
row it meets, so on 2026-12-05 it disagreed on 209 F25 prices and 8 others —
the IM's own two prices for one style (docs/go-live-costing.md). Writing them
here would undo the costing load every time this ran after it.

A style the IM has and the app does not is listed, not created. Bring the
season in with import_season.py first.
"""
import argparse
import sys
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from import_season import ROOT, SEASONS, Sheet, call, collect  # noqa: E402

# collect()'s key -> the styles column the card reads and PATCH takes.
PRICING = {
    "wholesale_price": "whls_line_price_usd",
    "retail_price": "whls_retail_price_usd",
    "sy_sale_price": "final_sale_price_usd",
    "sample_price": "final_sample_price_usd",
    "finishing_000": "finishing_000",
    "finishing_sy": "finishing_sy",
    "no_xl": "no_xl",
}


# Filled where empty only: load_costing.py owns them (see the docstring).
FILL_ONLY = {"whls_line_price_usd", "whls_retail_price_usd", "final_sale_price_usd",
             "final_sample_price_usd"}


def _same(column, ours, theirs):
    if ours is None:
        return False
    if column == "no_xl":
        return bool(ours) == bool(theirs)
    if column.endswith("_usd"):
        try:
            return abs(float(ours) - float(theirs)) < 0.005
        except (TypeError, ValueError):
            return False
    return str(ours).upper() == str(theirs).upper()


def backfill(season, dry_run=False):
    path = ROOT / f"{season} IM MASTER.xlsx"
    if not path.exists() or path.stat().st_size == 0:
        print(f"{season}: no workbook at {path.name} — skipped")
        return None
    styles = collect(Sheet(str(path), season), season)

    rows = call("GET", f"/api/matrix?season={quote(season)}&include_parked=true")
    # One garment can be listed under several collections, one row each (the
    # VM's MATRIX MASTER load does): the IM's one row prices all of them.
    app = {}
    for r in rows:
        app.setdefault(r["name"].upper(), []).append(r)

    changed = unchanged = 0
    filled = {c: 0 for c in PRICING.values()}
    missing = []
    for name, s in styles.items():
        same = app.get(name.upper())
        if not same:
            missing.append(name)
            continue
        wanted = {}
        for key, column in PRICING.items():
            value = s.get(key)
            if value in (None, "") or (column == "no_xl" and not value):
                continue
            filled[column] += 1
            wanted[column] = value
        for row in same:
            patch = {c: v for c, v in wanted.items()
                     if not _same(c, row.get(c), v)
                     and not (c in FILL_ONLY and row.get(c) is not None)}
            if not patch:
                unchanged += 1
                continue
            changed += 1
            if not dry_run:
                call("PATCH", f"/api/matrix/{row['id']}", patch)

    verb = "would update" if dry_run else "updated"
    print(f"{season}: {len(styles)} styles in IM, {len(rows)} rows in the app "
          f"({len(app)} names) — {verb} {changed} rows, already right {unchanged}")
    print("    from IM: " + ", ".join(f"{c} {n}" for c, n in filled.items()))
    if missing:
        shown = ", ".join(missing[:8]) + (" …" if len(missing) > 8 else "")
        print(f"    not in the app ({len(missing)}): {shown}")
    return changed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", choices=SEASONS)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    if not args.season and not args.all:
        ap.error("pass --season or --all")
    for season in (SEASONS if args.all else [args.season]):
        backfill(season, args.dry_run)


if __name__ == "__main__":
    main()
