"""Read each season's IM MASTER costing into an import run, for stage_import.

    /usr/bin/python3 backend/scripts/extract_im_costing.py --all
    /usr/bin/python3 backend/scripts/extract_im_costing.py --season F27 --file "/path/F27 IM MASTER.xlsx"

Writes backend/import/im_costing-<stamp>/im_costing_<SEASON>.jsonl (+ .meta.json),
the shape stage_import.py takes:

  row 0          the season: rates with their cells, the landed / SY recipe,
                 duty categories, the material price list, margin targets
  row <n>        one workbook row: its inputs, Excel's own number for every
                 step, whether the season's recipe reproduces them and, when
                 it does not, why; and the row's issues for the review queue

Then, inside the backend container:

    python scripts/stage_import.py /app/import/im_costing-<stamp> --source im_costing_F27
    python scripts/load_costing.py --season F27            # dry run: what would change
    python scripts/load_costing.py --season F27 --write

The workbook is opened read-only (zip + XML) and nothing else is touched.
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from im_costing import EMBRO, Season, check, takehome_columns  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SEASONS = ["S25", "F25", "S26", "F26", "S27", "F27"]


def issues_of(L, S, result, takehome=frozenset()):
    """The review-queue items one row raises."""
    out = []
    dev = L["dev"]
    ext = sorted(k for k, t in dev.items() if "[" in t or "!" in t)
    if ext:
        out.append(("COST_OTHER_WORKBOOK", "/".join(ext), {"formulas": {k: dev[k] for k in ext}}))
    typed = sorted(k for k, t in dev.items() if t.startswith("typed "))
    if typed:
        out.append(("COST_TYPED_OVER_FORMULA", "/".join(typed), {"values": {k: dev[k] for k in typed}}))
    other = sorted(k for k in dev if k not in ext and k not in typed)
    if other and (result and not result["ok"] or "vendor" in other or "raw" in other):
        out.append(("COST_FORMULA_DIFFERS", "/".join(other),
                    {"formulas": {k: dev[k] for k in other},
                     "season": {k: S.canon[k].text for k in other if S.canon.get(k)}}))
    if result and not result["ok"] and result["first"] == "duty" and not dev:
        cat = S.duty_rates.get((L["duty_cat"] or "").upper(), {})
        out.append(("COST_DUTY_RATE", f"{L['duty_rate']}",
                    {"category": L["duty_cat"], "category_rate": cat.get("value")}))
    for k, raw in L["text"].items():
        out.append(("COST_TEXT_IN_NUMBER", raw, {"field": k}))
    for k in L["errors"]:
        out.append(("COST_ERROR_VALUE", k, {"field": k}))
    for what in L.get("size_varies") or []:
        out.append(("COST_SIZE_VARIES", what, {"size": L["size"]}))
    if L.get("whls_ladder"):
        out.append(("COST_PRICE_LADDER", f"{L['whls']}", {}))
    for p in L["vendor_parts"]:
        if not (p["col"] in takehome or p["header"].startswith(EMBRO)) and p["idr"]:
            out.append(("COST_VENDOR_OTHER_COLUMN", f"{p['header']}: {p['idr']}", {"col": p["col"]}))
    return [{"rule": r, "raw": raw, "detail": d} for r, raw, d in out]


def ops_signature(L):
    """A row's operations, FINISHING aside (FAF and FAH differ there by design)."""
    return tuple(sorted((o["code"] or o["header"], o["min"], o["idr"]) for o in L["ops"]
                        if o["in_total"] and (o["code"] or o["header"]) != "FINISHING"))


def g(v):
    """A number as a reader would write it: 0.308516, not 0.30851600000000007."""
    return "—" if v is None else f"{round(v, 5):g}" if isinstance(v, float) else str(v)


def mark_size_variation(S):
    """Minutes that differ between the sizes of one style.

    The app keeps knitting minutes and operations per style, as the sheet's
    author means them; a size that differs from the rest (KAYA V X/L knits in
    63 minutes, its other sizes in 80.5) is far more often a slip than a
    decision, so it is flagged, and the style keeps its most common value.
    """
    by = collections.defaultdict(list)
    for L in S.lines:
        if L["costed"]:
            by[L["name"]].append(L)
    for ls in by.values():
        sizes = collections.defaultdict(list)
        for L in ls:
            sizes[L["size"]].append(L)
        for rows in sizes.values():
            for k, what in (("dist", "distribution weight"), ("fin", "finished weight")):
                usual = collections.Counter(round(L[k] or 0, 5) for L in rows).most_common(1)[0][0]
                for L in rows:
                    if round(L[k] or 0, 5) != usual:
                        L.setdefault("size_varies", []).append(
                            f"{what} {g(L[k])} differs from the size's other rows ({g(usual)})")
        box = lambda L: (L["L"], L["D"], L["Hh"], L["empty"])
        usual_box = collections.Counter(box(L) for L in ls).most_common(1)[0][0]
        for L in ls:
            if box(L) != usual_box:
                L.setdefault("size_varies", []).append(
                    "box {}x{}x{} ({} kg) differs from the style's usual {}x{}x{} ({} kg)".format(
                        *map(g, box(L)), *map(g, usual_box)))
            if L["pcs"] is not None and L["pcs"] != int(L["pcs"]):
                L.setdefault("size_varies", []).append(f"pcs / box {L['pcs']:g} is not a whole number")
        km = collections.Counter(L["knit_min"] for L in ls).most_common(1)[0][0]
        om = collections.Counter(ops_signature(L) for L in ls).most_common(1)[0][0]
        for L in ls:
            out = []
            if L["knit_min"] != km:
                out.append(f"knit minutes {L['knit_min']:g} (other sizes {km:g})"
                           if L["knit_min"] is not None and km is not None else "knit minutes missing")
            if ops_signature(L) != om:
                mine = dict((k, (m, i)) for k, m, i in ops_signature(L))
                usual = dict((k, (m, i)) for k, m, i in om)
                diff = sorted(k for k in set(mine) | set(usual) if mine.get(k) != usual.get(k))
                out.append("operations differ from the other sizes: " + ", ".join(diff))
            if out:
                L.setdefault("size_varies", []).extend(out)


def season_record(S, path, sha):
    wb = S.wb
    return {
        "kind": "season", "season": S.season, "file": Path(path).name, "sha256": sha,
        "read_at": dt.datetime.now().astimezone().isoformat(timespec="seconds"),
        "header_row": wb.sh.header_row, "rates": S.rates, "recipe": S.recipe,
        "duty_rates": S.duty_rates, "targets": S.targets, "notes": S.notes,
        "structure": {
            "raw_col": S.raw_col, "raw_by": S.raw_by, "knit_min_col": S.knit_min_col,
            "knit_min_source": wb.header(S.knit_min_col) if S.knit_min_col else None,
            "extra_in_recv": S.extra_in_recv, "extra_usd": S.extra_usd, "box_per": S.box_per,
            "pack_usd": S.pack_usd, "pack_formula": bool(S.canon.get("pack")),
            "vol_divisor": S.vol_divisor, "whls_col": S.whls_col,
            "whls_header": wb.header(S.whls_col) if S.whls_col else None,
            "retail_col": S.retail_col, "retail_round": S.retail_round,
            "margins": S.margin_defs, "op_cols": S.op_cols,
        },
        "materials": [dict(v, row=k, cell=f"{S.raw_col}{k}") for k, v in sorted(S.materials.items())],
        "takehome_cols": sorted(takehome_columns(S.lines)),
    }


def extract(season, path, out_dir):
    raw = Path(path).read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    S = Season(path, season)
    results = {r["line"]["row"]: r for r in check(S)}
    mark_size_variation(S)
    takehome = takehome_columns(S.lines)
    source = f"im_costing_{season}"
    rows = [{"sheet": season, "row_no": 0, "data": season_record(S, path, sha)}]
    counts = collections.Counter()
    for L in S.lines:
        res = results.get(L["row"])
        data = dict(L, kind="line")
        # Why the app, which follows the season's recipe and keeps one value
        # per style, will not show Excel's figure for this row.
        cause = res.get("cause") if res and not res["ok"] else None
        if cause is None and L["dev"].get("vendor"):
            cause = "vendor " + L["dev"]["vendor"]
        if cause is None and L["dev"].get("raw"):
            cause = "yarn: " + L["dev"]["raw"]
        if cause is None and L.get("size_varies"):
            cause = "; ".join(L["size_varies"])
        data["check"] = None if res is None else {
            "ok": res["ok"], "first": res.get("first"), "delta": res.get("delta"), "cause": cause}
        data["issues"] = issues_of(L, S, res, takehome)
        rows.append({"sheet": season, "row_no": L["row"], "data": data})
        counts["costed" if L["costed"] else "not costed"] += 1
        if res is not None:
            counts["match" if res["ok"] else "differs"] += 1
        for i in data["issues"]:
            counts["issue " + i["rule"]] += 1
    (out_dir / f"{source}.jsonl").write_text(
        "".join(json.dumps(r, default=str) + "\n" for r in rows), encoding="utf-8")
    stat = Path(path).stat()
    meta = {"source": source, "files": [{
        "path": str(path), "sha256": sha,
        "modified": dt.datetime.fromtimestamp(stat.st_mtime).astimezone().isoformat(timespec="seconds")}],
        "notes": S.notes + [f"{k}: {v}" for k, v in sorted(counts.items())]}
    (out_dir / f"{source}.meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    ok, n = counts["match"], counts["match"] + counts["differs"]
    print(f"{season}: {len(S.lines)} rows, {counts['costed']} costed, recipe reproduces Excel on "
          f"{ok}/{n} ({100 * ok / max(n, 1):.1f}%) -> {source}.jsonl")
    for k, v in sorted(counts.items()):
        if k.startswith("issue "):
            print(f"    {v:5}  {k[6:]}")
    return source


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", action="append", choices=SEASONS)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--file", help="workbook for a single --season (default: '<SEASON> IM MASTER.xlsx' in the repo root)")
    ap.add_argument("--out", help="run folder (default backend/import/im_costing-<stamp>)")
    args = ap.parse_args()
    seasons = SEASONS if args.all else (args.season or [])
    if not seasons:
        ap.error("give --season or --all")
    if args.file and len(seasons) != 1:
        ap.error("--file goes with exactly one --season")
    stamp = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    out_dir = (Path(args.out) if args.out else ROOT / "backend" / "import" / f"im_costing-{stamp}").resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    done = []
    for season in seasons:
        path = Path(args.file) if args.file else ROOT / f"{season} IM MASTER.xlsx"
        if not path.exists() or path.stat().st_size == 0:
            print(f"{season}: no workbook at {path} — skipped")
            continue
        done.append(extract(season, path, out_dir))
    print(f"\nrun folder: {out_dir}")
    imports = (ROOT / "backend" / "import").resolve()
    where = (f"/app/import/{out_dir.relative_to(imports)}" if out_dir.is_relative_to(imports)
             else str(out_dir))
    for source in done:
        print(f"  python scripts/stage_import.py {where} --source {source}")


if __name__ == "__main__":
    main()
