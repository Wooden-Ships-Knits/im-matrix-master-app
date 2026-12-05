"""Fill each style's operation minutes from IM MASTER, and nothing else.

    /usr/bin/python3 backend/scripts/backfill_operations.py --all
    /usr/bin/python3 backend/scripts/backfill_operations.py --season F26
    /usr/bin/python3 backend/scripts/backfill_operations.py --all --dry-run

The minutes are the time-tested ones the IM costs with: read from each cost
cell's formula where it has one, else divided back out of the cost by the
sheet's own labour rate — the import's reader (import_season.collect), so
both arrive at the same number.

Why it exists: S25 to F26 were first imported before seed_s27 created the
operation codes, and a code the table does not know is skipped on save, so
those four seasons arrived with no minutes at all.

Writes through PUT /api/styles/<id>/operations, which touches the minutes
only. The workbook is only read. Additive, like backfill_pricing: an
operation the IM says nothing about keeps whatever the app has; one the IM
does give is set to the IM's minutes. A style the app does not have is
listed, not created.
"""
import argparse
import sys
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from import_season import ROOT, SEASONS, Sheet, call, collect  # noqa: E402


def _close(a, b):
    try:
        return abs(float(a) - float(b)) < 0.005
    except (TypeError, ValueError):
        return False


def _stored(minutes, standards):
    """What the save keeps of {code: minutes}: anything that is not simply
    the standard (repo._write_operations)."""
    out = {}
    for code, m in minutes.items():
        std = standards.get(code)
        if std is not None and _close(m, std):
            continue
        out[code] = float(m)
    return out


def backfill(season, dry_run=False):
    path = ROOT / f"{season} IM MASTER.xlsx"
    if not path.exists() or path.stat().st_size == 0:
        print(f"{season}: no workbook at {path.name} — skipped")
        return None
    styles = collect(Sheet(str(path), season), season)

    rows = call("GET", f"/api/matrix?season={quote(season)}&include_parked=true")
    ids = {r["name"].upper(): r["id"] for r in rows}

    changed = unchanged = no_minutes = 0
    missing = []
    for name, s in styles.items():
        style_id = ids.get(name.upper())
        if style_id is None:
            missing.append(name)
            continue
        im = {o["code"]: o["minutes"] for o in s["operations"]
              if o.get("minutes") is not None}
        if not im:
            no_minutes += 1        # nothing in the IM to fill from
            continue

        current = call("GET", f"/api/styles/{style_id}")["operations"]
        standards = {o["code"]: (o["default_minutes"] if o["applies_by_default"] else None)
                     for o in current}
        have = {o["code"]: o["override"] for o in current if o["override"] is not None}
        want = {**have, **{c: m for c, m in im.items() if c in standards}}

        before, after = _stored(have, standards), _stored(want, standards)
        if before.keys() == after.keys() and all(_close(before[c], after[c]) for c in after):
            unchanged += 1
            continue
        changed += 1
        if not dry_run:
            call("PUT", f"/api/styles/{style_id}/operations",
                 {"operations": [{"code": c, "minutes": m} for c, m in want.items()]})

    verb = "would update" if dry_run else "updated"
    print(f"{season}: {len(styles)} styles in IM — {verb} {changed}, "
          f"already right {unchanged}, no minutes in IM {no_minutes}")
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
