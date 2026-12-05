"""Hold v_style_costing against Excel's own numbers, row by row.

    python scripts/check_costing.py                 # every season with checks
    python scripts/check_costing.py --season F27 --show 20

costing_checks keeps, for every costed IM row, Excel's cached figure for each
step of the chain (load_costing.py). This joins each to the app's row for the
same style, size and finishing, and reports where they part and at which step.
The comparison itself is app/costing.py's, the one the Data checks page shows.

A row Excel itself costs off its season's recipe (a rate from another
workbook, a number typed over a formula) carries that cause from the
extract: the app follows the season's recipe there on purpose, so those are
expected to differ and are counted apart. So is a row where the app fills a
gap the sheet leaves (a take-home price on a style sold FAH) with an
estimate.

An untagged row (no FAF / FAH on its summary) is compared with whichever of
the style's variants it is nearer — the sheet does not say which it is.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.costing import excel_check  # noqa: E402
from app.db import pool  # noqa: E402

LABEL = {"same": "same as Excel", "excel": "differs — Excel off its own recipe",
         "estimate": "differs — the app fills a gap with an estimate",
         "differs": "differs, no cause found", "no_app_row": "no app row",
         "cannot_cost": "app cannot cost it yet"}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season")
    ap.add_argument("--show", type=int, default=6, help="examples to print per reason")
    args = ap.parse_args()
    pool.open()
    for s in excel_check(args.season, examples=args.show):
        same = s["kinds"].get("same", 0)
        print(f"\n=== {s['season']}: {s['rows']} costed IM rows; app = Excel on {same}/{s['comparable']} "
              f"comparable ({100 * same / max(1, s['comparable']):.1f}%)")
        for kind, n in sorted(s["kinds"].items(), key=lambda kv: -kv[1]):
            print(f"    {n:5}  {LABEL[kind]}")
        for r in s["reasons"]:
            if r["kind"] == "same":
                continue
            print(f"    {r['rows']:5}  {r['reason']}  ({r['styles']} styles)")
            if r["kind"] == "differs":
                for e in r["examples"]:
                    print(f"             r{e['row']} {e['description'][:60]} [{e['variant']}] "
                          f"{e['step']} {e['delta']:+.4f}")


if __name__ == "__main__":
    main()
