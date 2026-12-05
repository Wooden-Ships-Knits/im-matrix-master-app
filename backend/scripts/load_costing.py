"""Load a staged IM costing batch into the app: blanks filled, differences listed.

    python scripts/load_costing.py --season F27                 # dry run (default)
    python scripts/load_costing.py --season F27 --write
    python scripts/load_costing.py --season F25 --write --overwrite whls_line_price_usd

Runs inside the backend container, on the newest batch staged from
extract_im_costing.py for the season (source im_costing_<SEASON>).

What it writes, and how:

  season rates, recipe     the workbook's — written, old value reported. The
                           sheet is where the season's rates are set.
  duty categories          rate and declared value per category, likewise.
  material price list      likewise; one material per price-list row.
  box types                dimensions -> empty box weight, added when new.
  styles, sizes, ops       FILLED WHERE EMPTY ONLY. Where the app already has a
                           different value, the difference is listed and the
                           app's value stays — unless the column is named in
                           --overwrite, which is how F25's wholesale price
                           moves to the "+ $2 surcharge" column its margin uses.
  costing_checks           Excel's own number for each step of each costed row,
                           replaced per season, so the view can be held
                           against the sheet (check_costing.py).
  review queue             the sheet's own slips, one item per style and rule.

A style the IM has and the app does not is listed, not created.
"""
from __future__ import annotations

import argparse
import collections
import json
import re
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from app.db import pool, transaction  # noqa: E402
from im_costing import EMBRO, OP_CODES, takehome_columns  # noqa: E402

SIZE_ORDER = ["M/L", "S/M", "X/L", "X/S"]      # the size a style is typed at first


def norm(name):
    return " ".join(str(name or "").upper().replace("’", "'").split())


def mode(values):
    vals = [v for v in values if v is not None]
    if not vals:
        return None
    c = collections.Counter(vals)
    best = max(c.values())
    return next(v for v in vals if c[v] == best)


def num_equal(a, b, tol=1e-6):
    if a is None or b is None:
        return a is None and b is None
    try:
        return abs(float(a) - float(b)) <= tol * max(1.0, abs(float(b)))
    except (TypeError, ValueError):
        return str(a) == str(b)


class Plan:
    """Every change the load would make, collected before anything is written."""

    def __init__(self, overwrite, prefer_im=False):
        self.overwrite = set(overwrite)
        self.prefer_im = prefer_im
        self.stats = collections.Counter()
        self.diffs = collections.defaultdict(list)
        self.sql = []           # (statement, params)

    def field(self, table, key, column, old, new, update_sql, params, always=False, tol=1e-6):
        """Fill when empty; overwrite when told to (or `always`); else list it."""
        if new is None:
            return
        if old is None or (isinstance(old, str) and not old.strip()):
            self.stats[(table, column, "fill")] += 1
            self.sql.append((update_sql, params))
        elif num_equal(old, new, tol):
            self.stats[(table, column, "same")] += 1
        elif always or column in self.overwrite or (
                self.prefer_im and table in ("styles", "style_sizes", "style_operations")):
            self.stats[(table, column, "overwrite")] += 1
            self.diffs[(table, column)].append((key, old, new))
            self.sql.append((update_sql, params))
        else:
            self.stats[(table, column, "differs")] += 1
            self.diffs[(table, column)].append((key, old, new))

    def insert(self, table, sql, params):
        self.stats[(table, "row", "insert")] += 1
        self.sql.append((sql, params))


# ------------------------------------------------------------------ read
def load_batch(cur, season, batch_id=None):
    source = f"im_costing_{season}"
    if batch_id:
        cur.execute("SELECT id, file_name, status FROM import_batches WHERE id = %s", (batch_id,))
    else:
        cur.execute("""SELECT id, file_name, status FROM import_batches
                        WHERE source_code = %s AND status IN ('staged', 'loaded')
                        ORDER BY id DESC LIMIT 1""", (source,))
    b = cur.fetchone()
    if not b:
        raise SystemExit(f"{season}: nothing staged for {source}. Run extract_im_costing.py "
                         f"and stage_import.py --source {source} first.")
    cur.execute("SELECT row_no, data FROM import_rows WHERE batch_id = %s ORDER BY row_no", (b[0],))
    rows = cur.fetchall()
    head = next(d for r, d in rows if r == 0)
    lines = [d for r, d in rows if r != 0]
    return {"id": b[0], "file": b[1], "status": b[2]}, head, lines


# ------------------------------------------------------------------ plan
def plan_season(cur, P, season, head, lines):
    cur.execute("SELECT id FROM seasons WHERE code = %s", (season,))
    row = cur.fetchone()
    if not row:
        raise SystemExit(f"no season {season} in the app")
    season_id = row[0]
    rates = {k: v.get("value") for k, v in head["rates"].items()}
    st = head["structure"]
    costed = [L for L in lines if L["costed"]]

    # ---- season rates: the workbook's
    targets = dict(head.get("targets") or {})
    targets_from = None
    if "whls" not in targets:
        cur.execute("""SELECT se.code, r.target_whls_margin, r.min_whls_margin, r.max_whls_margin,
                              r.target_retail_margin, r.min_retail_margin, r.max_retail_margin
                         FROM season_rates r JOIN seasons se ON se.id = r.season_id
                        WHERE r.target_whls_margin IS NOT NULL AND se.id <> %s
                        ORDER BY se.year_yy DESC, se.season_number DESC LIMIT 1""", (season_id,))
        t = cur.fetchone()
        if t:
            targets_from = t[0]
            targets["whls"] = {"target": t[1], "min": t[2], "max": t[3]}
            targets.setdefault("retail_1pc", {"target": t[4], "min": t[5], "max": t[6]})
    recipe = {k: [{kk: vv for kk, vv in p.items() if kk in ("role", "sign", "rate")} for p in v]
              for k, v in head["recipe"].items()}
    tw, tr = targets.get("whls") or {}, targets.get("retail_1pc") or {}
    want = {
        "exchange_rate_idr_usd": rates.get("fx"),
        "labour_rate_idr_per_hour": rates.get("labour_rate"),
        "labour_multiplier": rates.get("labour_mult"),
        "admin_base_idr": rates.get("admin_base"),
        "additional_admin_idr": rates.get("admin_add"),
        "labels_tag_cost_idr": rates.get("labels"),
        # No packaging formula (F27): the fee is typed per row, in USD, and
        # mostly empty; kept in IDR here so the view's / FX gives it back.
        "packaging_fee_idr": rates.get("pack_fee") if st.get("pack_formula")
        else round((mode(L.get("pack_typed") for L in costed) or 0) * (rates.get("fx") or 0), 2),
        "box_charge_idr": rates.get("box_fee"),
        "plastic_charge_idr": rates.get("plastic"),
        "plastic_wt_kg": mode(L.get("plastic_wt") for L in costed),
        "pricing_wt_factor": mode(round(L["pricing_factor"], 6) for L in costed if L.get("pricing_factor")),
        "distribution_wt_add_kg": mode(round(L["dist_add"], 6) for L in costed if L.get("dist_add")),
        "volumetric_divisor": st.get("vol_divisor"),
        "dhl_usd_per_kg": rates.get("dhl"),
        "disbursement_pct": rates.get("disb"),
        "mpf_pct": rates.get("mpf"),
        "customs_usd": rates.get("customs") if rates.get("customs") is not None
        else mode(L.get("customs") for L in costed),
        "outgoing_freight_usd": mode(L.get("outf") for L in costed) or 0,
        "sy_only_dhl_1pc_usd": rates.get("sy_flat_1pc"),
        "sy_only_dhl_2pc_usd": rates.get("sy_flat_2pc"),
        "selling_factor": rates.get("factor") or 1,
        "box_pcs_share": st.get("box_per") or 0.25,
        "extra_in_receiving": bool(st.get("extra_in_recv")),
        "landed_offset_usd": rates.get("offset") or 0,
        "sy_duty_rate": rates.get("sy_duty_rate"),
        "raw_by_pricing_wt": st.get("raw_by") == "pricing weight",
        "knit_minutes_basis": "PROD" if "PROD LINE" in (st.get("knit_min_source") or "") else "DEV",
        "target_whls_margin": tw.get("target"), "min_whls_margin": tw.get("min"),
        "max_whls_margin": tw.get("max"),
        "target_retail_margin": tr.get("target"), "min_retail_margin": tr.get("min"),
        "max_retail_margin": tr.get("max"),
        "retail_markup": rates.get("retail_markup"),
    }
    source = {"file": head["file"], "sha256": head["sha256"], "read_at": head["read_at"],
              "cells": {k: v.get("cell") for k, v in head["rates"].items()},
              "targets_from": targets_from, "notes": head.get("notes")}
    cur.execute("SELECT * FROM season_rates WHERE season_id = %s", (season_id,))
    have = cur.fetchone()
    cols = [d.name for d in cur.description]
    if have is None:
        names = list(want) + ["cost_recipe", "rates_source"]
        P.insert("season_rates",
                 f"INSERT INTO season_rates (season_id, {', '.join(names)}) "
                 f"VALUES (%s, {', '.join(['%s'] * len(names))})",
                 [season_id] + list(want.values()) + [json.dumps(recipe), json.dumps(source)])
    else:
        old = dict(zip(cols, have))
        # Compare at the column's own decimals: the sheet's 28.14555 is stored
        # as 28.1456, and is the same rate on the next load, not a change.
        cur.execute("SELECT column_name, numeric_scale FROM information_schema.columns "
                    "WHERE table_name = 'season_rates' AND numeric_scale IS NOT NULL")
        scale = dict(cur.fetchall())
        for col, new in want.items():
            stored = new
            if isinstance(new, float) and col in scale:
                stored = float(Decimal(repr(new)).quantize(Decimal(1).scaleb(-scale[col]), ROUND_HALF_UP))
            P.field("season_rates", season, col, old.get(col), stored,
                    f"UPDATE season_rates SET {col} = %s WHERE season_id = %s",
                    (new, season_id), always=True)
        P.sql.append(("UPDATE season_rates SET cost_recipe = %s, rates_source = %s WHERE season_id = %s",
                      (json.dumps(recipe), json.dumps(source), season_id)))
        P.stats[("season_rates", "cost_recipe", "overwrite" if old.get("cost_recipe") else "fill")] += 1

    # ---- duty categories
    declared = collections.defaultdict(list)
    for L in costed:
        declared[(L.get("duty_cat") or "").upper()].append(L.get("declared"))
    cur.execute("SELECT code, usa_duty_rate, declared_value_usd FROM duty_categories WHERE season_id = %s",
                (season_id,))
    have_dc = {r[0]: r for r in cur.fetchall()}
    cat_declared = {}
    for code, d in head["duty_rates"].items():
        if not code:
            continue
        dv = mode(declared.get(code, []))
        cat_declared[code] = dv
        if code in have_dc:
            P.field("duty_categories", f"{season} {code}", "usa_duty_rate", have_dc[code][1], d["value"],
                    "UPDATE duty_categories SET usa_duty_rate = %s WHERE season_id = %s AND code = %s",
                    (d["value"], season_id, code), always=True)
            P.field("duty_categories", f"{season} {code}", "declared_value_usd", have_dc[code][2], dv,
                    "UPDATE duty_categories SET declared_value_usd = %s WHERE season_id = %s AND code = %s",
                    (dv, season_id, code), always=True)
        else:
            P.insert("duty_categories",
                     "INSERT INTO duty_categories (season_id, code, usa_duty_rate, declared_value_usd, description)"
                     " VALUES (%s, %s, %s, %s, %s)",
                     (season_id, code, d["value"], dv, f"from {head['file']} {d['cell']}"))

    # ---- material price list: one material per row of the list
    cur.execute("SELECT id, name, code, price_idr FROM materials WHERE season_id = %s", (season_id,))
    have_m = {r[1]: r for r in cur.fetchall()}
    names = collections.Counter(norm(m["name"] or m["code"] or m["cell"]) for m in head["materials"])
    mat_name = {}
    for m in head["materials"]:
        base = norm(m["name"] or m["code"] or m["cell"])
        name = base if names[base] == 1 else f"{base} [{m['cell']}]"
        mat_name[m["row"]] = name
        if name in have_m:
            P.field("materials", f"{season} {name}", "price_idr", have_m[name][3], m["price_idr"],
                    "UPDATE materials SET price_idr = %s, code = COALESCE(code, %s)"
                    " WHERE season_id = %s AND name = %s",
                    (m["price_idr"], m["code"], season_id, name), always=True)
        else:
            P.insert("materials",
                     "INSERT INTO materials (season_id, code, name, kind, unit, price_idr)"
                     " VALUES (%s, %s, %s, 'yarn', 'kg', %s)",
                     (season_id, m["code"], name, m["price_idr"]))

    # ---- box types
    boxes = collections.defaultdict(list)
    for L in costed:
        if L.get("L") and L.get("D") and L.get("Hh"):
            boxes[(L["L"], L["D"], L["Hh"])].append(L.get("empty"))
    cur.execute("SELECT code, length_cm, depth_cm, height_cm, empty_box_wt_kg FROM box_types")
    have_b = {(float(r[1] or 0), float(r[2] or 0), float(r[3] or 0)): r for r in cur.fetchall()}
    for dims, empties in boxes.items():
        empty = mode(empties)
        code = "x".join(f"{d:g}" for d in dims)
        if dims in have_b:
            P.field("box_types", code, "empty_box_wt_kg", have_b[dims][4], empty,
                    "UPDATE box_types SET empty_box_wt_kg = %s WHERE code = %s", (empty, have_b[dims][0]))
        else:
            P.insert("box_types",
                     "INSERT INTO box_types (code, length_cm, depth_cm, height_cm, empty_box_wt_kg)"
                     " VALUES (%s, %s, %s, %s, %s) ON CONFLICT (code) DO NOTHING",
                     (code, dims[0], dims[1], dims[2], empty))

    # ---- styles
    cur.execute("""SELECT id, style_name, style_name_sy, material_id, admin_pct, knit_minutes_dev,
                          knit_minutes_prod, finishing_home_price_idr, embroidery_price_idr,
                          whls_line_price_usd, whls_retail_price_usd, final_sale_price_usd,
                          final_sample_price_usd, duty_category, box_length_cm, box_depth_cm,
                          box_height_cm, pcs_per_box, distribution_wt_add_kg, declared_value_usd,
                          vendor_extra_idr, raw_extra_idr, knit_minutes_basis, xs_weight_factor,
                          (SELECT name FROM materials m WHERE m.id = styles.material_id) AS material_name
                     FROM styles WHERE season_id = %s ORDER BY id""", (season_id,))
    cols = [d.name for d in cur.description]
    app = [dict(zip(cols, r)) for r in cur.fetchall()]
    # A season can list one garment under several collections (FALL and SALE,
    # ESSENTIALS and LUXE), one style row each: the VM's MATRIX MASTER load
    # does, with one product behind them. The IM has one row for it, so every
    # row of that name gets it. The style's own name is matched first; its SY
    # name only when no style has that name, so an SY name never pulls in a
    # different garment.
    by_name, by_sy = collections.defaultdict(list), collections.defaultdict(list)
    for s in app:
        by_name[norm(s["style_name"])].append(s)
        if s.get("style_name_sy"):
            by_sy[norm(s["style_name_sy"])].append(s)
    cur.execute("SELECT id, code FROM sizes")
    size_id = {c: i for i, c in cur.fetchall()}
    cur.execute("SELECT id, code, applies_by_default FROM operations")
    op_rows = cur.fetchall()
    op_id = {c: i for i, c, _ in op_rows}
    # an operation the app adds at its standard minutes unless the style says
    # otherwise: a style the IM costs without it gets an explicit 0
    op_id["__standard__"] = {c for _, c, std in op_rows if std}
    cur.execute("""SELECT ss.style_id, ss.size_id, ss.pre_component_wt_kg, ss.distribution_wt_kg,
                          ss.finished_wt_kg, ss.pcs_per_box, ss.pricing_wt_kg
                     FROM style_sizes ss JOIN styles s ON s.id = ss.style_id WHERE s.season_id = %s""",
                (season_id,))
    have_sz = {(r[0], r[1]): r for r in cur.fetchall()}
    cur.execute("""SELECT so.style_id, o.code, so.minutes, so.price_idr
                     FROM style_operations so JOIN operations o ON o.id = so.operation_id
                     JOIN styles s ON s.id = so.style_id
                    WHERE s.season_id = %s AND so.colorway_id IS NULL""", (season_id,))
    have_ops = collections.defaultdict(dict)
    for sid, code, mins, idr in cur.fetchall():
        have_ops[sid][code] = (mins, idr)
    cur.execute("""SELECT st.style_id FROM style_trims st JOIN styles s ON s.id = st.style_id
                    WHERE s.season_id = %s""", (season_id,))
    has_trims = {r[0] for r in cur.fetchall()}

    # the take-home column: FINISHING BAWA PULANG, or S25's mis-headed one
    th_cols = set(head.get("takehome_cols") or []) or takehome_columns(lines)
    groups = collections.defaultdict(list)
    for L in lines:
        groups[norm(L["name"])].append(L)
    matched, missing, uncosted = {}, [], []
    for key, ls in sorted(groups.items()):
        same = by_name.get(key) or by_sy.get(key)
        if not same:
            missing.append(ls[0]["name"])
            continue
        # Excel's checks are kept against the first row; the others carry the
        # same inputs, so they cost the same.
        matched[same[0]["id"]] = ls
        cl = [L for L in ls if L["costed"]]
        if not cl:
            uncosted.append(ls[0]["name"])
            continue
        for s in same:
            plan_style(P, season, s, cl, cat_declared, mat_name, size_id, op_id, have_sz,
                       have_ops.get(s["id"], {}), s["id"] in has_trims, want["knit_minutes_basis"],
                       th_cols)
    return season_id, matched, missing, uncosted


def plan_style(P, season, s, cl, cat_declared, mat_name, size_id, op_id, have_sz, ops_have, has_trims,
               season_basis, th_cols):
    sid, label = s["id"], f"{season} {s['style_name']}"
    faf = [L for L in cl if L.get("variant") != "FAH"] or cl
    fah = [L for L in cl if L.get("variant") == "FAH"]

    def upd(col, new, tol=1e-6):
        P.field("styles", label, col, s.get(col), new,
                f"UPDATE styles SET {col} = %s WHERE id = %s", (new, sid), tol=tol)

    # raw material: the main yarn costs per kg of weight; the rest are trims
    mains, trims, consts = [], collections.defaultdict(list), []
    for L in faf:
        terms = L.get("raw_terms") or []
        if any(t["kind"] not in ("material", "constant") for t in terms):
            continue
        main = [t for t in terms if t["kind"] == "material" and t.get("weight_col")]
        mains.append(main[0]["row"] if main else None)
        consts.append(round(sum(t["idr"] for t in terms if t["kind"] == "constant"), 2))
        for t in terms:
            if t["kind"] == "material" and not t.get("weight_col"):
                trims[t["row"]].append(round(t["kg"], 6))
    main_row = mode(mains)
    if main_row is not None and main_row in mat_name:
        P.field("styles", label, "material_id", s.get("material_name"), mat_name[main_row],
                "UPDATE styles SET material_id = (SELECT id FROM materials WHERE season_id ="
                " (SELECT season_id FROM styles WHERE id = %s) AND name = %s) WHERE id = %s",
                (sid, mat_name[main_row], sid))
    rc = mode(consts)
    if rc:
        upd("raw_extra_idr", rc)
    if trims and not has_trims:
        for row, kgs in trims.items():
            if row in mat_name:
                P.insert("style_trims",
                         "INSERT INTO style_trims (style_id, material_id, qty_per_piece)"
                         " SELECT %s, id, %s FROM materials WHERE season_id ="
                         " (SELECT season_id FROM styles WHERE id = %s) AND name = %s"
                         " ON CONFLICT (style_id, material_id) DO NOTHING",
                         (sid, mode(kgs), sid, mat_name[row]))

    upd("admin_pct", mode(L.get("admin_pct") for L in cl))
    upd("distribution_wt_add_kg", mode(round(L["dist_add"], 6) for L in cl if L.get("dist_add")))
    upd("duty_category", mode((L.get("duty_cat") or None) for L in cl))
    dv = mode(L.get("declared") for L in cl)
    if dv is not None and not num_equal(dv, cat_declared.get((mode(L.get("duty_cat") for L in cl) or "").upper())):
        upd("declared_value_usd", dv)
    for col, k in (("box_length_cm", "L"), ("box_depth_cm", "D"), ("box_height_cm", "Hh")):
        upd(col, mode(L.get(k) for L in cl))
    upd("pcs_per_box", mode(int(L["pcs"]) for L in cl if L.get("pcs")))
    basis = mode("PROD" if "PROD LINE" in (L.get("knit_min_source") or "") else "DEV" for L in faf)
    knit = mode(L.get("knit_min") for L in faf)
    upd("knit_minutes_prod" if basis == "PROD" else "knit_minutes_dev", knit)
    if basis and basis != season_basis:
        upd("knit_minutes_basis", basis)

    # vendor: take-home (FAH), embroidery, anything else the formula adds
    th = mode(p["idr"] for L in (fah or cl) for p in L["vendor_parts"]
              if p["col"] in th_cols and p["idr"])
    upd("finishing_home_price_idr", th)
    upd("embroidery_price_idr", mode(p["idr"] for L in cl for p in L["vendor_parts"]
                                     if p["header"].startswith(EMBRO) and p["idr"]))
    other = mode(round(sum(p["idr"] or 0 for p in L["vendor_parts"]
                           if not (p["col"] in th_cols or p["header"].startswith(EMBRO))), 2)
                 for L in faf)
    if other:
        upd("vendor_extra_idr", other)

    # prices: a +1 ladder row is not a price
    upd("whls_line_price_usd", mode(L.get("whls") for L in cl if not L.get("whls_ladder")), tol=1e-4)
    upd("whls_retail_price_usd", mode(L.get("retail") for L in cl), tol=1e-4)
    upd("final_sale_price_usd", mode(L.get("sale") for L in cl), tol=1e-4)
    upd("final_sample_price_usd", mode(L.get("sample") for L in cl), tol=1e-4)

    # sizes
    per_size = collections.defaultdict(list)
    for L in cl:
        if L.get("size") in size_id:
            per_size[L["size"]].append(L)

    # X/S grading: the sheet types X/S as S/M x 0.90 or x 0.92, per style, so
    # the style keeps the one its own weights show (a hand-adjusted pair that
    # matches neither leaves the setting alone)
    def ratio(k):
        xs = mode(L.get(k) for L in per_size.get("X/S", []))
        sm = mode(L.get(k) for L in per_size.get("S/M", []))
        if xs and sm:
            for f in (0.9, 0.92):
                if abs(xs / sm - f) < 0.0005:
                    return f
        return None
    xs_factor = ratio("pre") or ratio("fin")
    if xs_factor is not None:
        upd("xs_weight_factor", xs_factor, tol=1e-4)
    for size, ls in per_size.items():
        zid = size_id[size]
        vals = {"pre_component_wt_kg": mode(L.get("pre") for L in ls),
                "distribution_wt_kg": mode(round(L["dist"], 6) for L in ls if L.get("dist")),
                "finished_wt_kg": mode(L.get("fin") for L in ls),
                "pricing_wt_kg": mode(round(L["pricing_wt"], 6) for L in ls if L.get("pricing_wt")),
                "pcs_per_box": mode(int(L["pcs"]) for L in ls if L.get("pcs"))}
        have = have_sz.get((sid, zid))
        if have is None:
            if any(v is not None for v in vals.values()):
                P.insert("style_sizes",
                         "INSERT INTO style_sizes (style_id, size_id, pre_component_wt_kg,"
                         " distribution_wt_kg, finished_wt_kg, pricing_wt_kg, pcs_per_box)"
                         " VALUES (%s, %s, %s, %s, %s, %s, %s)"
                         " ON CONFLICT (style_id, size_id) DO NOTHING",
                         (sid, zid, *vals.values()))
            continue
        old = dict(zip(("pre_component_wt_kg", "distribution_wt_kg", "finished_wt_kg", "pcs_per_box",
                        "pricing_wt_kg"), have[2:]))
        for col, new in vals.items():
            P.field("style_sizes", f"{label} {size}", col, old[col], new,
                    f"UPDATE style_sizes SET {col} = %s WHERE style_id = %s AND size_id = %s",
                    (new, sid, zid), tol=1e-4)

    # operations: from a FAF row (it has every operation), the size typed first
    sig = lambda L: tuple(sorted((o.get("code") or o["header"], o["min"], o["idr"])
                                 for o in L["ops"] if o["in_total"]))
    common = collections.Counter(sig(L) for L in faf).most_common(1)
    rows = [L for L in faf if common and sig(L) == common[0][0]]
    ops = {}
    for o in rows[0]["ops"] if rows else []:
        if not o["in_total"]:
            continue
        code = o.get("code") or OP_CODES.get(o["header"])
        if code is None or code not in op_id:
            P.stats[("style_operations", o["header"], "unknown operation")] += 1
            continue
        ops[code] = (o["min"], None if o["min"] is not None else o["idr"])
    if ops:
        for code in op_id["__standard__"]:
            if ops.get(code, (None, None)) == (None, None):
                ops[code] = (0.0, None)        # not used on this style
    for code, (mins, idr) in ops.items():
        if code not in ops_have:
            P.insert("style_operations",
                     "INSERT INTO style_operations (style_id, operation_id, minutes, price_idr)"
                     " VALUES (%s, %s, %s, %s)", (sid, op_id[code], mins, idr))
            continue
        old_min, old_idr = ops_have[code]
        P.field("style_operations", f"{label} {code}", "minutes", old_min, mins,
                "UPDATE style_operations SET minutes = %s WHERE style_id = %s AND operation_id = %s"
                " AND colorway_id IS NULL", (mins, sid, op_id[code]), tol=1e-4)
        P.field("style_operations", f"{label} {code}", "price_idr", old_idr, idr,
                "UPDATE style_operations SET price_idr = %s WHERE style_id = %s AND operation_id = %s"
                " AND colorway_id IS NULL", (idr, sid, op_id[code]), tol=1e-4)
    for code in ops_have:
        if ops and code not in ops:
            if P.prefer_im:
                P.stats[("style_operations", code, "deleted: app has, IM does not")] += 1
                P.sql.append(("DELETE FROM style_operations WHERE style_id = %s AND operation_id = %s"
                              " AND colorway_id IS NULL", (sid, op_id[code])))
            else:
                P.stats[("style_operations", code, "app has, IM does not")] += 1
            P.diffs[("style_operations", "app has, IM does not")].append((label, code, None))


def plan_checks(P, season_id, batch, season, lines, matched):
    style_of = {L["row"]: sid for sid, ls in matched.items() for L in ls}
    P.sql.append(("DELETE FROM costing_checks WHERE season_id = %s", (season_id,)))
    for L in lines:
        if not L["costed"]:
            continue
        chk = L.get("check") or {}
        P.sql.append((
            "INSERT INTO costing_checks (batch_id, season_id, style_id, size_id, variant, sheet_row,"
            " description, excel, cause) VALUES (%s, %s, %s, (SELECT id FROM sizes WHERE code = %s),"
            " %s, %s, %s, %s, %s)",
            (batch["id"], season_id, style_of.get(L["row"]), L.get("size"), L.get("variant"),
             L["row"], L["desc"], json.dumps(L["xl"]), chk.get("cause"))))
        P.stats[("costing_checks", "row", "insert")] += 1


LOADER_RULES = ("COST_OTHER_WORKBOOK", "COST_TYPED_OVER_FORMULA", "COST_FORMULA_DIFFERS", "COST_DUTY_RATE",
                "COST_TEXT_IN_NUMBER", "COST_ERROR_VALUE", "COST_SIZE_VARIES", "COST_PRICE_LADDER",
                "COST_VENDOR_OTHER_COLUMN")


def plan_review(P, batch, season, lines):
    """One review item per style and rule: the rows are in its detail."""
    items = collections.defaultdict(list)
    for L in lines:
        for i in L.get("issues") or []:
            items[(i["rule"], L["name"])].append({"row": L["row"], "desc": L["desc"], "raw": i["raw"],
                                                 "detail": i["detail"]})
    for (rule, name), rows in items.items():
        raw = f"{season} · {name}"
        detail = {"season": season, "style": name, "rows": rows[:40], "row_count": len(rows),
                  "file": batch["file"]}
        P.sql.append((
            "INSERT INTO review_items (rule_code, entity, batch_id, locator, raw_value, detail)"
            " VALUES (%s, 'costing', %s, %s, %s, %s)"
            " ON CONFLICT (rule_code, raw_value) DO UPDATE SET batch_id = EXCLUDED.batch_id,"
            " locator = EXCLUDED.locator, detail = EXCLUDED.detail, seen_at = now()",
            (rule, batch["id"], f"{season}!{rows[0]['row']}", raw, json.dumps(detail, default=str))))
        P.stats[("review_items", rule, "upsert")] += 1
    # an item an earlier load raised that this sheet no longer does is closed
    kept = sorted(f"{rule}|{season} · {name}" for rule, name in items)
    P.sql.append((
        "UPDATE review_items SET status = 'dismissed', closed_at = now(), closed_by = 'load_costing'"
        " WHERE entity = 'costing' AND status = 'open' AND rule_code = ANY(%s)"
        " AND split_part(raw_value, ' · ', 1) = %s AND NOT (rule_code || '|' || raw_value = ANY(%s))",
        (list(LOADER_RULES), season, kept)))


# ------------------------------------------------------------------ report
def report(P, season, batch, missing, uncosted, lines):
    costed = [L for L in lines if L["costed"]]
    ok = sum(1 for L in costed if (L.get("check") or {}).get("ok"))
    print(f"\n=== {season}  batch {batch['id']} ({batch['file']}, {batch['status']})")
    print(f"    IM rows {len(lines)}, costed {len(costed)}; season recipe reproduces Excel on "
          f"{ok}/{len(costed)} ({100 * ok / max(1, len(costed)):.1f}%)")
    if missing:
        print(f"    {len(missing)} IM styles not in the app (not created): {', '.join(missing[:8])}"
              + (" …" if len(missing) > 8 else ""))
    if uncosted:
        print(f"    {len(uncosted)} styles on the IM with no costing yet (estimate_costing.py fills them)")
    tables = collections.defaultdict(collections.Counter)
    for (table, col, action), n in P.stats.items():
        tables[(table, col)][action] += n
    print(f"    {'table.column':52} {'fill':>6} {'same':>6} {'differs':>8} {'overwrite':>9} {'insert':>7}")
    for (table, col), c in sorted(tables.items()):
        extra = {k: v for k, v in c.items() if k not in ("fill", "same", "differs", "overwrite", "insert")}
        print(f"    {table + '.' + str(col):52} {c['fill'] or '':>6} {c['same'] or '':>6} "
              f"{c['differs'] or '':>8} {c['overwrite'] or '':>9} {c['insert'] or '':>7}"
              + (f"  {extra}" if extra else ""))
    for (table, col), d in sorted(P.diffs.items()):
        if table in ("season_rates", "duty_categories"):
            for key, old, new in d:
                print(f"      {table}.{col}: {old} -> {new}")
    shown = 0
    for (table, col), d in sorted(P.diffs.items(), key=lambda kv: -len(kv[1])):
        if table in ("season_rates", "duty_categories") or shown >= 8:
            continue
        shown += 1
        eg = "; ".join(f"{k}: app {o} / IM {n}" for k, o, n in d[:3])
        print(f"      differs {table}.{col} ×{len(d)} e.g. {eg}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", action="append", required=True)
    ap.add_argument("--batch", type=int, help="a batch id (default: newest for the season)")
    ap.add_argument("--write", action="store_true", help="apply; without it nothing is written")
    ap.add_argument("--overwrite", default="", help="comma-separated columns to replace where they differ")
    ap.add_argument("--prefer-im", action="store_true",
                    help="the IM's value wins wherever it differs from the app's (styles, sizes, "
                         "operations), and operations the IM's total leaves out are removed")
    args = ap.parse_args()
    pool.open()
    for season in args.season:
        P = Plan([c.strip() for c in args.overwrite.split(",") if c.strip()], args.prefer_im)
        with pool.connection() as conn, conn.cursor() as cur:
            batch, head, lines = load_batch(cur, season, args.batch)
            season_id, matched, missing, uncosted = plan_season(cur, P, season, head, lines)
        plan_checks(P, season_id, batch, season, lines, matched)
        plan_review(P, batch, season, lines)
        report(P, season, batch, missing, uncosted, lines)
        if not args.write:
            print("    dry run: nothing written. Add --write to apply.")
            continue
        with transaction() as conn, conn.cursor() as cur:
            for sql, params in P.sql:
                cur.execute(sql, params)
            cur.execute("UPDATE import_batches SET status = 'loaded', loaded_at = now() WHERE id = %s",
                        (batch["id"],))
        print(f"    written: {len(P.sql)} statements; batch {batch['id']} marked loaded.")


if __name__ == "__main__":
    main()
