"""Estimate what a style's costing still lacks, from the patterns costed styles follow.

    python scripts/estimate_costing.py                     # dry run: backtest, then what it would do
    python scripts/estimate_costing.py --write             # replace the estimates
    python scripts/estimate_costing.py --season S25 --show 10

Some styles on the IM MASTERs were never costed (no weight, no minutes), and
a few costed ones lack a price, a material or a box. This fills those gaps
from the patterns the costed styles follow, and nothing else. A real value
is never replaced. Every estimate is kept apart in style_estimates, with its
method, what it was based on, and how far to trust it. v_style_costing uses
an estimate only where the real value is missing, and lists each one it
used, so the Costing tab can mark it.

Each pattern is first tried on the styles whose value is known (the
backtest printed first); its hit rate becomes the estimate's confidence:

  same style      the same product in the nearest other season: weights,
                  minutes, operations, box and pcs, admin %, take-home.
  similar styles  the same body (the end of the name that several styles
                  share: CREW COTTON, 3/4 SLEEVE V COTTON, CARDI CHUNKY) and
                  gauge; failing that the body, then the yarn. Takes the
                  median, or the most common value. Prices and material
                  come from the same season.
  size grading    every sheet grades sizes the same way (S/M = M/L / 1.1,
                  X/L = M/L x 1.1), but X/S is S/M x 0.90 or x 0.92 per style:
                  the style's own when its weights show it, else the same
                  product's, else what most styles of its yarn use in that
                  half of the year (Spring 0.90, Fall 0.92 for most yarns).
                  Finished weight is the pre-component weight and the other
                  way round, so a style's own finished weight is its
                  pre-component weight when only that is known.
  yarn            duty category follows the yarn (COTTON 345, CHUNKY 446 ...).
  markup          retail = ROUNDUP(WHLS x the season's usual markup).
  DEV + offset    in a season costed on PROD minutes (S25), PROD = DEV + 5
                  to 7, as similar styles have it.

A style whose name carries a size ("BLOSSOM CROPPED CARDI COTTON- M/L") is
a size row of another style that was made into a style of its own. A style
named DESCRIPTION, REPEAT STYLES or 320 is a sheet heading or a stray cell.
Neither is estimated; both are listed for review (STYLE_NAME_HAS_SIZE,
STYLE_NOT_A_STYLE).
"""
from __future__ import annotations

import argparse
import collections
import json
import math
import re
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.db import pool, transaction  # noqa: E402

SIZES = ["X/S", "S/M", "M/L", "X/L"]
SIZE_IN_NAME = re.compile(r"\s*-\s*(X/S|S/M|M/L|X/L)\s*$", re.I)
# sheet headings and stray cells that were imported as styles
NOT_A_STYLE = re.compile(r"^\s*(DESCRIPTION|REPEAT STYLES?|STYLE NAME|STYLES?|TOTAL)?\s*$|^[^A-Za-z]*$", re.I)
YARNS = ("COTTON", "CHUNKY", "LIGHTWEIGHT", "MERCER", "POODLE")
MIN_SIMILAR = 3
SHARE_TO_INCLUDE = 0.5      # an operation most similar styles have
CATEGORICAL = {"material", "admin", "duty", "box"}


class DryRun(Exception):
    pass


# ------------------------------------------------------------------ names
def words(name):
    return re.sub(r"[^A-Z0-9/ ]", " ", SIZE_IN_NAME.sub("", name or "").upper()).split()


def yarn_of(name):
    """The yarn a name ends with; CHUNKY ... COTTON counts as a yarn of its own."""
    w = words(name)
    if not w or w[-1] not in YARNS:
        return None
    return "CHUNKY COTTON" if w[-1] == "COTTON" and "CHUNKY" in w[:-1] else w[-1]


class Bodies:
    """A style's body: the longest ending of its name that three or more styles share."""

    def __init__(self, names):
        self.share = collections.defaultdict(set)
        for n in names:
            w = words(n)
            for k in range(1, len(w)):
                self.share[" ".join(w[-k:])].add(" ".join(w))

    def __call__(self, name):
        w = words(name)
        best = w[-1:]
        for k in range(1, len(w)):
            if len(self.share[" ".join(w[-k:])]) >= MIN_SIMILAR:
                best = w[-k:]
        return " ".join(best) or None


def season_order(code):
    return int(code[1:]) * 2 + (0 if code[0] == "S" else 1)


# ------------------------------------------------------------------- data
def f(x):
    return None if x is None else float(x)


def load(cur):
    cur.execute("SELECT id, code FROM seasons")
    season_code = dict(cur.fetchall())
    cur.execute("SELECT season_id, knit_minutes_basis FROM season_rates")
    basis = dict(cur.fetchall())
    cur.execute("SELECT id, code FROM sizes")
    size_id = {c: i for i, c in cur.fetchall()}
    cur.execute("SELECT season_id, id, name FROM materials")
    materials = collections.defaultdict(dict)
    for sid, mid, name in cur.fetchall():
        materials[sid].setdefault(name, mid)
    cur.execute("SELECT length_cm, depth_cm, height_cm, empty_box_wt_kg FROM box_types")
    empty = {(f(a), f(b), f(c)): f(e) for a, b, c, e in cur.fetchall() if e is not None}

    cur.execute("""SELECT s.id, s.season_id, s.style_name, s.product_id, s.gauge, s.no_xl,
                          s.whs_channel, s.sell_000, s.sell_sy, s.finishing_000, s.finishing_sy,
                          s.knit_minutes_dev, s.knit_minutes_prod, s.knit_minutes_basis, s.admin_pct,
                          s.finishing_home_price_idr, s.box_length_cm, s.box_depth_cm, s.box_height_cm,
                          s.pcs_per_box, m.name, s.duty_category,
                          s.whls_line_price_usd, s.whls_retail_price_usd
                     FROM styles s LEFT JOIN materials m ON m.id = s.material_id""")
    styles = []
    for (sid, season_id, name, product, gauge, no_xl, channel, sell_000, sell_sy, fin_000, fin_sy,
         dev, prod, own_basis, admin, takehome, bl, bd, bh, pcs, material, duty, whls, retail) in cur.fetchall():
        code = season_code[season_id]
        finishing = {fin_000, fin_sy} - {None}
        styles.append({
            "id": sid, "season_id": season_id, "season": code, "order": season_order(code),
            "name": name, "product": product, "gauge": gauge, "no_xl": bool(no_xl),
            "sells_000": sell_000 if sell_000 is not None else (channel in ("000 ONLY", "BOTH") if channel else True),
            "sells_sy": sell_sy if sell_sy is not None else (channel in ("SY ONLY", "BOTH") if channel else True),
            # does a channel sell it FAH? None: nobody has said
            "fah": (bool(finishing & {"FAH", "BOTH"}) if finishing else None),
            "basis": own_basis or basis.get(season_id) or "DEV",
            "dev": f(dev), "prod": f(prod), "admin": f(admin),
            "takehome": f(takehome) or None,
            "box": (f(bl), f(bd), f(bh)) if bl is not None and bd is not None and bh is not None else None,
            "pcs": pcs, "material": material, "duty": duty,
            "whls": f(whls), "retail": f(retail),
            "sizes": {}, "ops": {},
            "yarn": yarn_of(name),
        })
    by_id = {s["id"]: s for s in styles}
    cur.execute("""SELECT ss.style_id, z.code, ss.pre_component_wt_kg, ss.finished_wt_kg,
                          ss.distribution_wt_kg, ss.pcs_per_box
                     FROM style_sizes ss JOIN sizes z ON z.id = ss.size_id""")
    for sid, size, pre, fin, dist, pcs in cur.fetchall():
        by_id[sid]["sizes"][size] = {"pre": f(pre), "fin": f(fin), "dist": f(dist), "pcs": pcs}
    cur.execute("""SELECT so.style_id, o.code, so.minutes
                     FROM style_operations so JOIN operations o ON o.id = so.operation_id
                    WHERE so.colorway_id IS NULL""")
    for sid, code, mins in cur.fetchall():
        by_id[sid]["ops"][code] = f(mins)
    bodies = Bodies(s["name"] for s in styles)
    for s in styles:
        s["body"] = bodies(s["name"])
        if s["box"]:
            s["empty"] = empty.get(s["box"])
    return styles, size_id, materials, empty


# -------------------------------------------------------------- accessors
def knit(s, basis=None):
    """Knitting minutes on a basis: the style's own (DEV / PROD) unless one is given."""
    return s["prod"] if (basis or s["basis"]) == "PROD" else s["dev"]


def pre(s, size):
    return (s["sizes"].get(size) or {}).get("pre")


def base_weight(s):
    return pre(s, "M/L")


XS_FACTORS = (0.9, 0.92)


def xs_factor_of(s):
    """The X/S factor (X/S = S/M x it) a style's own weights show, or None."""
    xs, sm = pre(s, "X/S"), pre(s, "S/M")
    if xs and sm:
        for x in XS_FACTORS:
            if abs(xs / sm - x) < 0.0005:
                return x
    return None


def ops_minutes(s, finishing=False):
    v = [m for c, m in s["ops"].items() if (c == "FINISHING") == finishing and m is not None]
    return sum(v) if v else None


def size_pcs(s, size):
    return (s["sizes"].get(size) or {}).get("pcs") or s["pcs"]


def vol_per_piece(s, size):
    p = size_pcs(s, size)
    return s["box"][0] * s["box"][1] * s["box"][2] / 5000 / p if s["box"] and p else None


def median(values):
    v = [x for x in values if x is not None]
    return statistics.median(v) if v else None


def most_common(values):
    v = [x for x in values if x is not None]
    if not v:
        return None, 0
    c = collections.Counter(v)
    best = max(c.values())
    return next(x for x in v if c[x] == best), best


# --------------------------------------------------------------- donors
LEVELS = [
    ("body + gauge", lambda s: (s["body"], s["gauge"])),
    ("body", lambda s: (s["body"],)),
    ("yarn + gauge", lambda s: (s["yarn"], s["gauge"])),
    ("yarn", lambda s: (s["yarn"],)),
]


class Donors:
    """Where an estimate comes from: the same product elsewhere, or similar styles."""

    def __init__(self, styles):
        self.product = collections.defaultdict(list)
        self.index = collections.defaultdict(list)
        for s in styles:
            if s["product"] is not None:
                self.product[s["product"]].append(s)
            for level, key in LEVELS:
                k = key(s)
                if None not in k:
                    self.index[(level,) + k].append(s)
                    self.index[(level, s["season"]) + k].append(s)

    def same_style(self, s, value):
        """The same product in the nearest other season (the later one on a tie)."""
        if s["product"] is None:
            return None
        c = [o for o in self.product[s["product"]] if o["id"] != s["id"] and value(o) is not None]
        if not c:
            return None
        return min(c, key=lambda o: (abs(o["order"] - s["order"]), -o["order"]))

    def similar(self, s, value, same_season=False, min_n=MIN_SIMILAR):
        """The first level at which min_n other products have a value."""
        for level, key in LEVELS:
            k = key(s)
            if None in k:
                continue
            k = ((level, s["season"]) if same_season else (level,)) + k
            got = [o for o in self.index.get(k, ())
                   if o["id"] != s["id"] and (s["product"] is None or o["product"] != s["product"])
                   and value(o) is not None]
            if len(got) >= min_n:
                return level, got
        return None, []


def group_basis(level, donors, s, same_season):
    names = sorted({o["name"] for o in donors})
    return {"level": level, "group": " / ".join(str(x) for x in (s["body"] if "body" in level else s["yarn"],
                                                                 s["gauge"] if "gauge" in level else None) if x),
            "season": s["season"] if same_season else "all", "n": len(donors), "examples": names[:5]}


def from_style(o):
    return {"from": f"{o['season']} {o['name']}", "style_id": o["id"]}


# --------------------------------------------------------------- model
class Model:
    """What the costed styles say: size grading, offsets, markups, duty by yarn."""

    def __init__(self, styles):
        ratio = collections.defaultdict(list)
        for s in styles:
            b = base_weight(s)
            if b:
                for z in SIZES:
                    if pre(s, z):
                        ratio[z].append(pre(s, z) / b)
        self.grade = {z: statistics.median(v) for z, v in ratio.items() if v}
        xs = collections.defaultdict(list)       # (S|F, yarn or None) -> factors
        for s in styles:
            x = xs_factor_of(s)
            if x:
                xs[(s["season"][0], s["yarn"])].append(x)
                xs[(s["season"][0], None)].append(x)
        self.xs = {k: most_common(v)[0] for k, v in xs.items()}
        self.markup = {}
        by = collections.defaultdict(list)
        for s in styles:
            if s["whls"] and s["retail"]:
                by[s["season"]].append(s["retail"] / s["whls"])
        self.markup = {k: statistics.median(v) for k, v in by.items()}
        duty = collections.defaultdict(list)
        for s in styles:
            if s["duty"] and s["yarn"]:
                duty[s["yarn"]].append(s["duty"])
        self.duty = {y: most_common(v) for y, v in duty.items()}
        admin = collections.defaultdict(list)
        for s in styles:
            admin[s["season"]].append(s["admin"])
        self.admin = {k: most_common(v)[0] for k, v in admin.items()}

    def xs_factor(self, s, D, own=True):
        """X/S = S/M x this: the style's own, the same product's, or its yarn's that half of the year."""
        x = xs_factor_of(s) if own else None
        if x is None:
            o = D.same_style(s, xs_factor_of)
            x = xs_factor_of(o) if o else None
        half = s["season"][0]
        return x or self.xs.get((half, s["yarn"])) or self.xs.get((half, None))

    def _grade(self, size, xs):
        return self.grade["S/M"] * xs if size == "X/S" and xs and "S/M" in self.grade else self.grade[size]

    def graded(self, value, from_size, to_size, xs=None):
        return value * self._grade(to_size, xs) / self._grade(from_size, xs)


# ------------------------------------------------------------ estimating
def ops_from_similar(donors):
    """Operations most similar styles have, each at its median minutes."""
    have = collections.defaultdict(list)
    for o in donors:
        for c, m in o["ops"].items():
            if m is not None:
                have[c].append(m)
    return {c: statistics.median(v) for c, v in have.items() if len(v) >= SHARE_TO_INCLUDE * len(donors)}


def box_from_similar(donors, sizes):
    box, _ = most_common(o["box"] for o in donors)
    same = [o for o in donors if o["box"] == box] or donors
    pcs = {}
    for z in sizes:
        v = [size_pcs(o, z) for o in same if size_pcs(o, z)]
        if v:
            pcs[z] = int(round(statistics.median(v)))
    return box, next((o.get("empty") for o in same if o.get("empty") is not None), None), pcs


def retail_peers(s, D, whls):
    """Same-season styles of the same body at the same wholesale price: their retail."""
    if whls is None:
        return None, []
    level, donors = D.similar(s, lambda o: o["retail"] if o["whls"] == whls else None, same_season=True)
    return level, donors


def estimate(s, D, M, materials, empty_of):
    """Every estimate one style needs: list of dicts (field, size, value, method, family, basis)."""
    out = []

    def add(field, value, method, family, basis, size=None):
        if value is not None:
            out.append({"field": field, "size": size, "value": value, "method": method,
                        "family": family, "basis": basis})

    # ---- sizes and weights
    sizes = list(s["sizes"])
    if not sizes:
        o = D.same_style(s, lambda o: o["sizes"] or None)
        sizes = [z for z in SIZES if z in o["sizes"]] if o else [z for z in SIZES if not (z == "X/L" and s["no_xl"])]
    weight_src = None
    xs = M.xs_factor(s, D)
    fin_of = lambda z: (s["sizes"].get(z) or {}).get("fin")
    own = {z: pre(s, z) or fin_of(z) for z in SIZES}
    known = [z for z in ("M/L", "S/M", "X/L", "X/S") if own[z]]
    for z in sizes:
        if pre(s, z) is not None:
            continue
        if fin_of(z):
            add("pre_component_wt_kg", fin_of(z), "pre-component = finished", "finished",
                {"finished_kg": fin_of(z)}, z)
            continue
        if known:
            k = known[0]
            add("pre_component_wt_kg", round(M.graded(own[k], k, z, xs), 5), "size grading", "grading",
                {"from_size": k, "from_kg": own[k], "ratio": round(M.graded(1, k, z, xs), 4)}, z)
            continue
        if weight_src is None:
            o = D.same_style(s, base_weight)
            if o:
                weight_src = ("same style", from_style(o), {x: pre(o, x) or M.graded(base_weight(o), "M/L", x, xs)
                                                            for x in SIZES})
            else:
                level, donors = D.similar(s, base_weight)
                if donors:
                    b = statistics.median(base_weight(o) for o in donors)
                    weight_src = ("similar styles", dict(group_basis(level, donors, s, False), m_l_kg=round(b, 5)),
                                  {x: M.graded(b, "M/L", x, xs) for x in SIZES})
                else:
                    weight_src = (None, None, {})
        method, basis, per_size = weight_src
        if method:
            add("pre_component_wt_kg", round(per_size[z], 5), method, "weight", basis, z)
    est_pre = {e["size"]: e["value"] for e in out if e["field"] == "pre_component_wt_kg"}
    for z in sizes:
        cur = s["sizes"].get(z) or {}
        if cur.get("fin") is None:
            p = cur.get("pre") or est_pre.get(z)
            if p is not None:
                add("finished_wt_kg", p, "finished = pre-component", "finished",
                    {"pre_kg": p, "estimated_pre": cur.get("pre") is None}, z)

    # ---- box and pieces per box
    need_pcs = [z for z in sizes if not size_pcs(s, z)]
    if s["box"] is None or need_pcs:
        o = D.same_style(s, lambda o: o["box"] if all(size_pcs(o, z) for z in sizes if z in o["sizes"]) else None)
        if o:
            box, emp, pcs, method, basis = o["box"], o.get("empty"), {z: size_pcs(o, z) for z in sizes}, \
                "same style", from_style(o)
        else:
            level, donors = D.similar(s, lambda o: o["box"])
            if s["box"] is not None:      # box known, pieces not: styles packed in the same box
                donors = [o for o in donors if o["box"] == s["box"]] or donors
            box, emp, pcs = box_from_similar(donors, sizes) if donors else (None, None, {})
            method, basis = "similar styles", group_basis(level, donors, s, False) if donors else None
        if s["box"] is None and box:
            for field, v in zip(("box_length_cm", "box_depth_cm", "box_height_cm"), box):
                add(field, v, method, "box", basis)
            add("empty_box_wt_kg", empty_of.get(box, emp), method, "box", basis)
        for z in need_pcs:
            if pcs.get(z):
                add("pcs_per_box", pcs[z], method, "box", basis, z)

    # ---- knitting minutes, on the season's basis
    if knit(s) is None:
        if s["basis"] == "PROD" and s["dev"] is not None:
            level, donors = D.similar(s, lambda o: (o["prod"] - o["dev"]) if o["prod"] is not None
                                      and o["dev"] is not None else None)
            off = most_common(o["prod"] - o["dev"] for o in donors)[0] if donors else None
            if off is not None:
                add("knit_minutes", s["dev"] + off, "DEV + offset", "offset",
                    dict(group_basis(level, donors, s, False), dev=s["dev"], offset=off))
        else:
            o = D.same_style(s, lambda o: knit(o, s["basis"]))
            if o:
                add("knit_minutes", knit(o, s["basis"]), "same style", "knit", from_style(o))
            else:
                level, donors = D.similar(s, lambda o: knit(o, s["basis"]))
                if donors:
                    add("knit_minutes", round(statistics.median(knit(o, s["basis"]) for o in donors), 2),
                        "similar styles", "knit", dict(group_basis(level, donors, s, False), basis=s["basis"]))

    # ---- operations (only when the style has none at all)
    if not s["ops"]:
        o = D.same_style(s, lambda o: o["ops"] or None)
        if o:
            for c, m in o["ops"].items():
                if m is not None:
                    add("op:" + c, m, "same style", "ops", from_style(o))
        else:
            level, donors = D.similar(s, lambda o: o["ops"] or None)
            for c, m in ops_from_similar(donors).items():
                add("op:" + c, round(m, 2), "similar styles", "ops", group_basis(level, donors, s, False))

    # ---- material: this season's price list
    if s["material"] is None:
        mats = materials.get(s["season_id"], {})
        o = D.same_style(s, lambda o: o["material"] if o["material"] in mats else None)
        if o:
            add("material_id", mats[o["material"]], "same style", "material", dict(from_style(o), material=o["material"]))
        else:
            level, donors = D.similar(s, lambda o: o["material"], same_season=True)
            name = most_common(o["material"] for o in donors)[0]
            if name in mats:
                add("material_id", mats[name], "similar styles", "material",
                    dict(group_basis(level, donors, s, True), material=name))

    # ---- admin %
    if s["admin"] is None:
        o = D.same_style(s, lambda o: o["admin"])
        if o:
            add("admin_pct", o["admin"], "same style", "admin", from_style(o))
        else:
            level, donors = D.similar(s, lambda o: o["admin"])
            if donors:
                add("admin_pct", most_common(o["admin"] for o in donors)[0], "similar styles", "admin",
                    group_basis(level, donors, s, False))
            elif M.admin.get(s["season"]) is not None:
                add("admin_pct", M.admin[s["season"]], "season usual", "admin", {"season": s["season"]})

    # ---- take-home finishing: only for a style sold FAH, or one whose
    #      kind mostly is when nobody has said
    if s["takehome"] is None and s["fah"] is not False:
        o = D.same_style(s, lambda o: o["takehome"])
        level, donors = D.similar(s, lambda o: o["takehome"] or 0.0, same_season=True)
        share = sum(1 for d in donors if d["takehome"]) / len(donors) if donors else 0
        if s["fah"] or o or share >= 0.5:
            if o:
                add("finishing_home_price_idr", o["takehome"], "same style", "takehome", from_style(o))
            else:
                with_th = [d for d in donors if d["takehome"]]
                if not with_th:
                    level, with_th = D.similar(s, lambda o: o["takehome"])
                if with_th:
                    add("finishing_home_price_idr", statistics.median(d["takehome"] for d in with_th),
                        "similar styles", "takehome", group_basis(level, with_th, s, True))

    # ---- duty category follows the yarn
    if s["duty"] is None and s["yarn"] in M.duty:
        code, n = M.duty[s["yarn"]]
        add("duty_category", int(code), "yarn rule", "duty", {"yarn": s["yarn"], "styles": n})

    # ---- prices, on the channels the style sells on
    whls = s["whls"]
    if whls is None and s["sells_000"]:
        level, donors = D.similar(s, lambda o: o["whls"], same_season=True)
        if donors:
            whls = statistics.median(o["whls"] for o in donors)
            add("whls_line_price_usd", whls, "similar styles", "whls", group_basis(level, donors, s, True))
        else:
            o = D.same_style(s, lambda o: o["whls"])
            if o:
                whls = o["whls"]
                add("whls_line_price_usd", whls, "same style", "whls", from_style(o))
    if s["retail"] is None and s["sells_sy"]:
        level, donors = retail_peers(s, D, whls)
        if donors:
            add("whls_retail_price_usd", most_common(o["retail"] for o in donors)[0], "same WHLS, similar styles",
                "retail", dict(group_basis(level, donors, s, True), whls=whls))
        else:
            level, donors = D.similar(s, lambda o: o["retail"], same_season=True)
            o = D.same_style(s, lambda o: o["retail"])
            if donors:
                add("whls_retail_price_usd", statistics.median(o["retail"] for o in donors), "similar styles",
                    "retail", group_basis(level, donors, s, True))
            elif o:
                add("whls_retail_price_usd", o["retail"], "same style", "retail", from_style(o))
            elif whls is not None and s["season"] in M.markup:
                add("whls_retail_price_usd", math.ceil(whls * M.markup[s["season"]] - 1e-9), "markup rule",
                    "retail", {"whls": whls, "markup": round(M.markup[s["season"]], 3)})
    return out


# ---------------------------------------------------------------- backtest
def backtest(styles, D, M):
    """Each method tried on styles whose value is known. -> {(family, method): stats}"""
    res = collections.defaultdict(list)       # (family, method) -> [(predicted, actual)]

    def put(family, method, p, a):
        if p is not None and a is not None:
            res[(family, method)].append((p, a))

    for s in styles:
        b = base_weight(s)
        if b:
            o = D.same_style(s, base_weight)
            put("weight", "same style", o and base_weight(o), b)
            level, donors = D.similar(s, base_weight)
            put("weight", "similar styles", median(base_weight(d) for d in donors), b)
            xs = M.xs_factor(s, D, own=False)
            for z in SIZES:
                if z != "M/L" and pre(s, z):
                    put("grading", "size grading", M.graded(b, "M/L", z, xs), pre(s, z))
        for z in SIZES:
            cur = s["sizes"].get(z) or {}
            if cur.get("pre") and cur.get("fin"):
                put("finished", "finished = pre-component", cur["pre"], cur["fin"])
                put("finished", "pre-component = finished", cur["fin"], cur["pre"])
        k = knit(s)
        if k:
            o = D.same_style(s, lambda o: knit(o, s["basis"]))
            put("knit", "same style", o and knit(o, s["basis"]), k)
            level, donors = D.similar(s, lambda o: knit(o, s["basis"]))
            put("knit", "similar styles", median(knit(d, s["basis"]) for d in donors), k)
            if s["prod"] is not None and s["dev"] is not None:
                level, donors = D.similar(s, lambda o: (o["prod"] - o["dev"]) if o["prod"] is not None
                                          and o["dev"] is not None else None)
                if donors:
                    put("offset", "DEV + offset", s["dev"] + most_common(d["prod"] - d["dev"] for d in donors)[0],
                        s["prod"])
        om = ops_minutes(s)
        if om:
            o = D.same_style(s, lambda o: o["ops"] or None)
            put("ops", "same style", o and ops_minutes(o), om)
            level, donors = D.similar(s, lambda o: o["ops"] or None)
            if donors:
                put("ops", "similar styles",
                    sum(m for c, m in ops_from_similar(donors).items() if c != "FINISHING") or None, om)
        if s["material"]:
            o = D.same_style(s, lambda o: o["material"])
            put("material", "same style", o and o["material"], s["material"])
            level, donors = D.similar(s, lambda o: o["material"], same_season=True)
            put("material", "similar styles", most_common(d["material"] for d in donors)[0], s["material"])
        if s["admin"] is not None:
            o = D.same_style(s, lambda o: o["admin"])
            put("admin", "same style", o and o["admin"], s["admin"])
            level, donors = D.similar(s, lambda o: o["admin"])
            put("admin", "similar styles", most_common(d["admin"] for d in donors)[0], s["admin"])
        if s["box"] and s["sizes"]:
            sizes = list(s["sizes"])
            o = D.same_style(s, lambda o: o["box"] if all(size_pcs(o, z) for z in sizes if z in o["sizes"]) else None)
            level, donors = D.similar(s, lambda o: o["box"])
            box, _, pcs = box_from_similar(donors, sizes) if donors else (None, None, {})
            for z in sizes:
                a = vol_per_piece(s, z)
                if o:
                    put("box", "same style", vol_per_piece(o, z), a)
                if box and pcs.get(z):
                    put("box", "similar styles", box[0] * box[1] * box[2] / 5000 / pcs[z], a)
        if s["takehome"]:
            o = D.same_style(s, lambda o: o["takehome"])
            put("takehome", "same style", o and o["takehome"], s["takehome"])
            level, donors = D.similar(s, lambda o: o["takehome"], same_season=True)
            put("takehome", "similar styles", median(d["takehome"] for d in donors), s["takehome"])
        if s["duty"] and s["yarn"] in M.duty:
            put("duty", "yarn rule", M.duty[s["yarn"]][0], s["duty"])
        if s["whls"]:
            level, donors = D.similar(s, lambda o: o["whls"], same_season=True)
            put("whls", "similar styles", median(d["whls"] for d in donors), s["whls"])
            o = D.same_style(s, lambda o: o["whls"])
            put("whls", "same style", o and o["whls"], s["whls"])
        if s["retail"]:
            level, donors = retail_peers(s, D, s["whls"])
            put("retail", "same WHLS, similar styles", most_common(d["retail"] for d in donors)[0], s["retail"])
            level, donors = D.similar(s, lambda o: o["retail"], same_season=True)
            put("retail", "similar styles", median(d["retail"] for d in donors), s["retail"])
            o = D.same_style(s, lambda o: o["retail"])
            put("retail", "same style", o and o["retail"], s["retail"])
            if s["whls"] and s["season"] in M.markup:
                put("retail", "markup rule", math.ceil(s["whls"] * M.markup[s["season"]] - 1e-9), s["retail"])

    stats = {}
    for key, pairs in res.items():
        if key[0] in CATEGORICAL and key[0] != "box":
            hit = sum(1 for p, a in pairs if p == a)
            stats[key] = {"n": len(pairs), "exact": hit / len(pairs), "confidence": hit / len(pairs)}
        else:
            err = sorted(abs(p - a) / abs(a) for p, a in pairs if a)
            w5 = sum(e <= 0.05 for e in err) / len(err)
            w10 = sum(e <= 0.10 for e in err) / len(err)
            stats[key] = {"n": len(err), "median_err": statistics.median(err), "within5": w5,
                          "within10": w10, "confidence": w10}
    return stats


FAMILY_LABEL = {
    "weight": "M/L weight", "grading": "other sizes from one size", "finished": "finished weight",
    "knit": "knitting minutes", "offset": "PROD minutes from DEV", "ops": "operation minutes",
    "material": "material", "admin": "admin %", "box": "box + pcs (freight per piece)",
    "takehome": "take-home price", "duty": "duty category", "whls": "WHLS price", "retail": "retail price",
}


def print_backtest(stats):
    print("\nBACKTEST: each method tried on the styles whose value is known (style itself held out;")
    print("          'similar styles' never uses the same product)")
    print(f"  {'what':32} {'method':28} {'tried':>6}  {'median err':>10}  {'within 5%':>9}  {'within 10%':>10}")
    for fam in FAMILY_LABEL:
        for (f_, method), st in sorted(stats.items(), key=lambda kv: -kv[1]["confidence"]):
            if f_ != fam:
                continue
            if "exact" in st:
                print(f"  {FAMILY_LABEL[fam]:32} {method:28} {st['n']:6}  {'':>10}  {'exact':>9}  "
                      f"{100 * st['exact']:9.0f}%")
            else:
                print(f"  {FAMILY_LABEL[fam]:32} {method:28} {st['n']:6}  {100 * st['median_err']:9.1f}%  "
                      f"{100 * st['within5']:8.0f}%  {100 * st['within10']:9.0f}%")


# ------------------------------------------------------------------ writing
COVERAGE = """
SELECT se.code,
       count(DISTINCT s.id) AS styles,
       count(DISTINCT v.style_id) FILTER (WHERE v.landed_usd IS NOT NULL) AS costed,
       count(DISTINCT v.style_id) FILTER (WHERE cardinality(v.missing) = 0) AS complete,
       count(DISTINCT v.style_id) FILTER (WHERE cardinality(v.estimated) > 0) AS with_estimates
  FROM styles s JOIN seasons se ON se.id = s.season_id
  LEFT JOIN v_style_costing v ON v.style_id = s.id AND v.variant = 'FAF'
 WHERE se.code = ANY(%s)
 GROUP BY se.code ORDER BY se.code
"""


STILL_MISSING = """
SELECT v.season, m, count(DISTINCT v.style_id), (array_agg(DISTINCT v.style_name))[1:3]
  FROM v_style_costing v, unnest(v.missing) m
 WHERE v.variant = 'FAF' AND v.season = ANY(%s)
 GROUP BY 1, 2 ORDER BY 1, 3 DESC
"""


def coverage(cur, seasons):
    cur.execute(COVERAGE, (seasons,))
    return {r[0]: r[1:] for r in cur.fetchall()}


def clear(cur, seasons):
    cur.execute("""DELETE FROM style_estimates WHERE style_id IN
                     (SELECT s.id FROM styles s JOIN seasons se ON se.id = s.season_id WHERE se.code = ANY(%s))""",
                (seasons,))


def write(cur, seasons, rows, size_id, review):
    clear(cur, seasons)
    for r in rows:
        cur.execute("""INSERT INTO style_estimates (style_id, size_id, field, value, method, basis, confidence)
                       VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                    (r["style_id"], size_id.get(r["size"]) if r["size"] else None, r["field"], r["value"],
                     r["method"], json.dumps(r["basis"], default=str), r["confidence"]))
    # the review queue: one item per style; stale ones of these seasons are closed
    keep = collections.defaultdict(set)
    for rule, raw, locator, detail in review:
        keep[rule].add(raw)
        cur.execute("""INSERT INTO review_items (rule_code, entity, locator, raw_value, detail)
                       VALUES (%s, 'costing', %s, %s, %s)
                       ON CONFLICT (rule_code, raw_value) DO UPDATE SET locator = EXCLUDED.locator,
                           detail = EXCLUDED.detail, seen_at = now()""",
                    (rule, locator, raw, json.dumps(detail, default=str)))
    for rule in ("COST_NOT_COSTED", "STYLE_NAME_HAS_SIZE", "STYLE_NOT_A_STYLE"):
        cur.execute("""UPDATE review_items SET status = 'dismissed', closed_at = now(), closed_by = 'estimate_costing'
                        WHERE rule_code = %s AND status = 'open' AND split_part(raw_value, ' · ', 1) = ANY(%s)
                          AND NOT (raw_value = ANY(%s))""", (rule, seasons, sorted(keep[rule])))


# --------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--season", action="append", help="season code(s); default all")
    ap.add_argument("--write", action="store_true", help="replace the estimates (default: dry run)")
    ap.add_argument("--show", type=int, default=5, help="styles to show per season")
    args = ap.parse_args()

    pool.open()
    with pool.connection() as conn, conn.cursor() as cur:
        styles, size_id, materials, empty_of = load(cur)
    seasons = sorted({s["season"] for s in styles} if not args.season else set(args.season), key=season_order)

    D = Donors(styles)
    M = Model(styles)
    stats = backtest(styles, D, M)
    print_backtest(stats)
    print("\nsize grading read from the sheets: " +
          ", ".join(f"{z} x{M.grade[z]:.3f}" for z in SIZES if z in M.grade) + " of M/L")
    xs_rules = sorted(M.xs.items(), key=lambda kv: (kv[0][0], kv[0][1] or ""))
    held = [M.xs_factor(s, D, own=False) == xs_factor_of(s) for s in styles if xs_factor_of(s)]
    print("X/S = S/M x, most styles: " + ", ".join(
        f"{'Spring' if h == 'S' else 'Fall'} {x:.2f}" for (h, y), x in xs_rules if y is None)
          + "; by yarn: " + ", ".join(f"{h}{y} {x:.2f}" for (h, y), x in xs_rules if y is not None)
          + f"; held out, right for {sum(held)}/{len(held)} styles ({100 * sum(held) / max(len(held), 1):.0f}%)")
    print("retail / WHLS per season: " + ", ".join(f"{k} {v:.3f}" for k, v in
                                                  sorted(M.markup.items(), key=lambda kv: season_order(kv[0]))))

    names = collections.defaultdict(set)
    for s in styles:
        if s["sizes"]:
            names[s["season"]].add(" ".join(words(s["name"])))
    rows, review = [], []
    per_season = collections.defaultdict(collections.Counter)
    shown = collections.Counter()
    for s in sorted(styles, key=lambda s: (s["order"], s["name"])):
        if s["season"] not in seasons:
            continue
        label = f"{s['season']} · {s['name']}"
        if NOT_A_STYLE.match(s["name"] or "") and not s["sizes"]:
            review.append(("STYLE_NOT_A_STYLE", label, f"style:{s['id']}", {"style_id": s["id"]}))
            per_season[s["season"]]["not a style (a heading or a stray cell): skipped, for review"] += 1
            continue
        if SIZE_IN_NAME.search(s["name"] or "") and " ".join(words(s["name"])) in names[s["season"]]:
            review.append(("STYLE_NAME_HAS_SIZE", label, f"style:{s['id']}",
                           {"style_id": s["id"], "same_as": SIZE_IN_NAME.sub("", s["name"]).strip()}))
            per_season[s["season"]]["name carries a size: skipped, for review"] += 1
            continue
        est = estimate(s, D, M, materials, empty_of)
        if not est:
            continue
        for e in est:
            e["style_id"] = s["id"]
            e["confidence"] = round(stats.get((e["family"], e["method"]), {}).get("confidence", 0.5), 3)
            rows.append(e)
            per_season[s["season"]][f"{e['field'] if not e['field'].startswith('op:') else 'operations'}"
                                    f" <- {e['method']}"] += 1
        fields = sorted({e["field"] if not e["field"].startswith("op:") else "operations" for e in est})
        if not s["sizes"] or knit(s) is None and any(e["field"] == "knit_minutes" for e in est):
            review.append(("COST_NOT_COSTED", label, f"style:{s['id']}",
                           {"style_id": s["id"], "estimated": fields,
                            "methods": sorted({e["method"] for e in est})}))
        if shown[s["season"]] < args.show:
            shown[s["season"]] += 1
            brief = collections.OrderedDict()
            for e in est:
                k = "operations (min)" if e["field"].startswith("op:") else e["field"]
                if k not in brief:
                    brief[k] = (e["value"], e["method"], e["size"])
                elif k == "operations (min)":
                    brief[k] = (round(brief[k][0] + e["value"], 2), e["method"], None)
            print(f"\n  {label}")
            for k, (v, m, z) in brief.items():
                print(f"      {k:26} {v!s:>10}{(' (' + z + ')') if z else '':8}  {m}")

    season_of = {s["id"]: s["season"] for s in styles}
    print("\nWHAT IT WOULD ESTIMATE")
    for season in seasons:
        c = per_season.get(season)
        if not c:
            continue
        n = len({r["style_id"] for r in rows if season_of[r["style_id"]] == season})
        print(f"\n  {season}: {n} styles")
        for k, v in sorted(c.items(), key=lambda kv: (kv[0].split(' <- ')[0], -kv[1])):
            print(f"      {v:5}  {k}")

    try:
        with transaction() as conn, conn.cursor() as cur:
            # "before" is the sheets alone, without any estimate (an earlier
            # run's included), so the figures read the same on every run
            clear(cur, seasons)
            before = coverage(cur, seasons)
            write(cur, seasons, rows, size_id, review)
            after = coverage(cur, seasons)
            print("\nCOSTING COVERAGE (FAF):  styles  costed before -> after  complete before -> after"
                  "  using estimates")
            for k in seasons:
                b, a = before.get(k), after.get(k)
                if b and a:
                    print(f"  {k:24} {a[0]:6}  {b[1]:6} -> {a[1]:<6}  {b[2]:8} -> {a[2]:<6}   {a[3]:6}")
            cur.execute(STILL_MISSING, (seasons,))
            left = cur.fetchall()
            if left:
                print("\nSTILL MISSING after the estimates (no pattern to go on):")
                for season, what, n, eg in left:
                    print(f"  {season}  {what:18} {n:4} styles, e.g. {', '.join(eg)}")
            if not args.write:
                raise DryRun
        print(f"\nwritten: {len(rows)} estimates, {len(review)} review items.")
    except DryRun:
        print(f"\ndry run: nothing written ({len(rows)} estimates, {len(review)} review items). "
              "Add --write to apply.")


if __name__ == "__main__":
    main()
