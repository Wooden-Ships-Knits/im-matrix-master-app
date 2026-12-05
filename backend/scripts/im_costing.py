"""IM MASTER costing, read the way each season's sheet computes it.

Standard library only, like sheet.py: the scripts that read workbooks run on
the host with /usr/bin/python3 (README). Python 3.9 — no `X | None` at
runtime, no match statements.

What comes out of one workbook:

  * the RECIPE — which columns landed cost adds up, and with which sign. It
    is read from the landed formula itself (`=IW#+JF#+JK#-JU#` in F27,
    `=FZ#+GB#+GC#+GJ#+GP#+GR#+GY#` in S25), so a season that changes the
    chain is noticed instead of silently mis-costed (season-drift.md);
  * the RATES — every constant the chain multiplies by, found through the
    absolute references in the formulas ($FZ$54, $HQ$2 …) and read from
    those cells, each with its address;
  * one LINE per costed workbook row: the typed inputs, the raw-material
    formula taken apart into material x weight + trims + constants, the
    minutes of every operation, and Excel's own cached number for every
    step, so the app's figures can be held against the sheet's;
  * ISSUES — what the sheet does that it should not: a price typed one
    column over, a box fee not divided by four, a rate read from another
    workbook, text in a number cell.

Nothing here writes anywhere. The workbook is opened read-only.
"""
from __future__ import annotations

import ast
import collections
import re
from pathlib import Path

from sheet import (ERRORS, Ambiguous, Sheet, channel_of, finishing_of,
                   minutes_from, split_description)

# Operation columns by header -> app operation code. The first fifteen are the
# codes import_season.OPS already uses; the rest arrived with F27 (FOIL with
# S27) and have no code in the app yet — the loader adds them.
OP_CODES = {
    "CEK POLA": "CEK_POLA", "LINK": "LINK", "QC LINK": "QC_LINK",
    "FINISHING": "FINISHING", "QC FINISHING": "QC_FINISHING",
    "LABEL SEWING: LOGO & CONTENT": "LABEL_SEWING", "STEAM": "STEAM",
    "QC PRE": "QC_PRE", "QC FINAL": "QC_FINAL", "SOSOK": "SOSOK",
    "CLEANING YARN": "CLEANING_YARN", "SERVICE INTARSIA": "SERVICE_INTARSIA",
    "EMBRO/STAMP": "EMBRO_STAMP", "STAMP": "EMBRO_STAMP",
    "CUCI SCREEN": "CUCI_SCREEN", "JEMUR": "JEMUR",
    "CROCHET LUBANG KANCING": "CROCHET_BUTTONHOLE",
    "PASANG KANCING": "SEW_BUTTON", "JAHIT RESLETING": "SEW_ZIPPER",
    "RENDAM PANEL": "SOAK_PANEL", "BILAS": "RINSE",
    "JEMUR 1/2 KERING": "DRY_HALF", "KE PENGERINGAN": "DRYER",
    "EMBRO": "EMBRO", "FOIL": "FOIL",
}

# A cell reference inside a formula. External ones ([1]…, [2]F26!…) point at
# another workbook; a sheet prefix may name this sheet ('S27'!) or another.
_REF = re.compile(
    r"(?<![A-Za-z0-9_.])(?P<ext>\[\d+\])?(?P<sheet>'[^']+'!|[A-Za-z][A-Za-z0-9_ ]*!)?"
    r"(?P<cabs>\$?)(?P<col>[A-Z]{1,3})(?P<rabs>\$?)(?P<row>\d+)(?![\d(])")
_SUM_RANGE = re.compile(r"SUM\(\s*\$?([A-Z]{1,3})\$?(\d+)\s*:\s*\$?([A-Z]{1,3})\$?(\d+)\s*\)")


def col_index(letter):
    n = 0
    for ch in letter:
        n = n * 26 + (ord(ch) - 64)
    return n


def col_letters(n):
    out = ""
    while n:
        n, r = divmod(n - 1, 26)
        out = chr(65 + r) + out
    return out


def num(v):
    """A sheet value as a float, or None. Error cells and text are None."""
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip()
    if not s or s in ERRORS:
        return None
    try:
        return float(s.replace(",", ""))
    except ValueError:
        return None


def mode(values):
    """The most common non-None value; ties go to the first seen."""
    vals = [v for v in values if v is not None]
    if not vals:
        return None
    counts = collections.Counter(vals)
    best = max(counts.values())
    return next(v for v in vals if counts[v] == best)


TAKEHOME = "FINISHING BAWA PULANG"
EMBRO = "HARGA EMBROIDERY"


def takehome_columns(lines):
    """The vendor-price columns that hold the take-home finishing money.

    F25 onwards head it FINISHING BAWA PULANG. S25 has no such heading: its
    FAH rows add WAKTU BERSIHKAN BENANG (MENIT), a minutes heading over a
    rupiah amount (5,500). Where no column carries the heading, the take-home
    column is the one (embroidery aside) that most FAH rows add money from,
    if at least half of them do.
    """
    heads = {p["col"]: p["header"] for L in lines for p in L.get("vendor_parts") or []}
    named = {c for c, h in heads.items() if h.startswith(TAKEHOME)}
    if named:
        return named
    fah = [L for L in lines if L.get("costed") and L.get("variant") == "FAH"]
    used = collections.Counter(p["col"] for L in fah for p in L.get("vendor_parts") or []
                               if p.get("idr") and not heads[p["col"]].startswith(EMBRO))
    if used:
        col, n = used.most_common(1)[0]
        if n >= 0.5 * len(fah):
            return {col}
    return set()


# --------------------------------------------------------------- formulas
class Formula:
    """One cell formula, with its references sorted by kind.

    `own` is the sheet's own name, so `'S27'!FZ58` reads as FZ58.
    """

    def __init__(self, text, row, own):
        text = (text or "").strip()
        self.text = text if text.startswith("=") else "=" + text
        self.row = row
        self.own = own
        self.external = False
        self.same_row = []      # relative columns on this row, in order
        self.absolute = []      # (col, row) of anchored cells ($A$1, A$1, $A1)
        self.other_rows = []    # (col, row) relative refs to another row
        body = self.text.lstrip("=")
        for m in _REF.finditer(body):
            if m.group("ext"):
                self.external = True
                continue
            sheet = (m.group("sheet") or "").strip("'!")
            if sheet and sheet.upper() != own.upper():
                self.external = True
                continue
            col, r = m.group("col"), int(m.group("row"))
            if m.group("cabs") or m.group("rabs"):
                self.absolute.append((col, r))
            elif r == row:
                self.same_row.append(col)
            else:
                self.other_rows.append((col, r))
        # SUM(A1:C1) on this row names every column between, inclusive.
        for m in _SUM_RANGE.finditer(body.upper()):
            a, ra, b, rb = m.group(1), int(m.group(2)), m.group(3), int(m.group(4))
            if ra == rb == row:
                self.range = (a, b)
                break
        else:
            self.range = None

    def upper(self):
        return self.text.upper()

    def key(self):
        """The formula with this row generalised: what filled-down rows share."""
        def k(m):
            if m.group("ext") or (m.group("sheet") and
                                  m.group("sheet").strip("'!").upper() != self.own.upper()):
                return m.group(0)
            col, r = m.group("col"), int(m.group("row"))
            if m.group("cabs") or m.group("rabs"):
                return f"{m.group('cabs')}{col}{m.group('rabs')}{r}"
            return f"{col}#" if r == self.row else f"{col}@{r - self.row}"
        return _REF.sub(k, self.text.replace(" ", ""))

    def cols(self):
        """Same-row columns this formula reads, a SUM(A#:F#) range expanded."""
        out = list(self.same_row)
        if self.range:
            a, b = col_index(self.range[0]), col_index(self.range[1])
            out += [col_letters(i) for i in range(a, b + 1)]
        seen = set()
        return [c for c in out if not (c in seen or seen.add(c))]

    def python(self):
        """The formula as a Python expression over named cells, or None.

        R_<COL> is a relative cell on this row, A_<COL>_<ROW> an anchored one
        and O_<COL>_<ROW> a relative cell on another row. Only arithmetic
        survives: a function call, a comparison or an external reference
        returns None, so nothing is evaluated that was not understood.
        """
        if self.external or not self.text.startswith("="):
            return None
        body = self.text[1:]
        out, pos = [], 0
        for m in _REF.finditer(body):
            out.append(body[pos:m.start()])
            col, r = m.group("col"), int(m.group("row"))
            if m.group("cabs") or m.group("rabs"):
                out.append(f"A_{col}_{r}")
            elif r == self.row:
                out.append(f"R_{col}")
            else:
                out.append(f"O_{col}_{r}")
            pos = m.end()
        out.append(body[pos:])
        expr = "".join(out).replace("^", "**").replace("$", "")
        if re.search(r"[A-Za-z_]\w*\s*\(", expr) or re.search(r"[<>&\"!:]", expr):
            return None
        return expr


def polynomial(expr, invert=False):
    """Expand an arithmetic expression into {monomial: coefficient}.

    A monomial is a sorted tuple of names; () is the constant. Division by a
    constant divides; with `invert`, division by a single named term turns it
    into a `1/name` factor, which is what the EXTRA CHARGES formula needs
    (plastic / pcs). Enough for every raw-material formula of six seasons,
    including the two-yarn split (EX#-0.101)*$HQ$2+(0.101*$HQ$7).
    """
    def walk(node):
        if isinstance(node, ast.Expression):
            return walk(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return {(): float(node.value)}
        if isinstance(node, ast.Name):
            return {(node.id,): 1.0}
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            p = walk(node.operand)
            return {k: (-v if isinstance(node.op, ast.USub) else v) for k, v in p.items()}
        if isinstance(node, ast.BinOp):
            a, b = walk(node.left), walk(node.right)
            if isinstance(node.op, (ast.Add, ast.Sub)):
                sign = 1.0 if isinstance(node.op, ast.Add) else -1.0
                out = dict(a)
                for k, v in b.items():
                    out[k] = out.get(k, 0.0) + sign * v
                return out
            if isinstance(node.op, ast.Mult):
                out = {}
                for ka, va in a.items():
                    for kb, vb in b.items():
                        k = tuple(sorted(ka + kb))
                        out[k] = out.get(k, 0.0) + va * vb
                return out
            if isinstance(node.op, ast.Div):
                if set(b) == {()} and b[()] != 0:
                    return {k: v / b[()] for k, v in a.items()}
                if invert and len(b) == 1:
                    (kb, vb), = b.items()
                    inv = tuple("1/" + n for n in kb)
                    return {tuple(sorted(k + inv)): v / vb for k, v in a.items()}
                raise ValueError("division by a non-constant")
        raise ValueError("unsupported formula")

    try:
        p = walk(ast.parse(expr, mode="eval"))
    except (SyntaxError, ValueError, RecursionError, TypeError):
        return None
    return {k: v for k, v in p.items() if abs(v) > 1e-12}


def evaluate(expr, values):
    """Evaluate a python() expression; missing names count as 0."""
    names = set(re.findall(r"\b[ARO]_[A-Z]+(?:_\d+)?\b", expr))
    env = {n: (values.get(n) if values.get(n) is not None else 0.0) for n in names}
    try:
        return float(eval(expr, {"__builtins__": {}}, env))
    except Exception:
        return None


# ------------------------------------------------------------ the workbook
class Workbook:
    """One season's IM MASTER, with every column the cost chain touches."""

    def __init__(self, path, season):
        self.path = Path(path)
        self.season = season
        self.sh = Sheet(str(path), season)
        self.H = self.sh.header
        self.letters = sorted(self.H, key=col_index)
        self._find_columns()
        lo, hi = col_index(self.C["pre"]) - 2, col_index(self.last_col)
        self.sh.load_formulas({c for c in self.letters if lo <= col_index(c) <= hi})
        self.F = self.sh.formulas
        self.V = self.sh.rows

    def _find_columns(self):
        H = self.H
        by = collections.defaultdict(list)
        for c in self.letters:
            by[" ".join(H[c].upper().split())].append(c)

        def first(*names):
            return next((by[n][0] for n in names if by.get(n)), None)

        def starts(prefix):
            return [c for c in self.letters
                    if " ".join(H[c].upper().split()).startswith(prefix)]

        C = {
            "desc": first("DESCRIPTION"), "color": first("WS TAG COLOR"),
            "content": first("CONTENT"), "number": first("#"),
            "pre": first("PRE COMPONENT WT (PC WT)"), "dist": first("DISTRIBUTION WT"),
            "pricing_wt": (starts("WT FOR PRICING") or [None])[0],
            "fin": first("FINISHED KGS / ITEM"),
            "L": first("BOX LENGTH"), "D": first("BOX DEPTH"), "Hh": first("BOX HEIGHT"),
            "pcs": first("PCS / BOX"), "empty": first("EMPTY BOX WT"),
            "gross": first("GROSS KG / FULL BOX"), "vol_item": first("VOLUMETRIC KG / ITEM"),
            "takehome": first("FINISHING BAWA PULANG"), "embro": first("HARGA EMBROIDERY"),
            "factory": first("WS - FACTORY"), "vendor": first("VENDOR PRICE"),
            "total": first("TOTAL ALL COSTS"), "adminpct": first("ADMIN %"),
            "admin": first("ADMIN."), "labels": first("LABELS & TAG COST"),
            "recv": first("RECEIVING COST IN BALI"),
            "recvsell": first("RECEIVING COST IN BALI - TO DETERMIND SELLING PRICE"),
            "declared": first("RECEIVING COST IN BALI TO UPDATE IN SF"),
            "extra": (starts("EXTRA CHARGES") or [None])[0],
            "pack": first("PACKAGING FEE"), "dutycat": first("DUTY CATEG"),
            "customs": first("CUSTOMS"), "outf": first("OUTGOING FREIGHT"),
            "sale": first("FINAL SALE PRICE"), "sample": first("FINAL SAMPLE PRICE"),
            "knit": first("KNITTING PRICE"),
            "raw": (starts("RAW MATERIALS BY WT") or [None])[0],
            "rawp": (starts("RAW MATERIAL FOR CALCULATE") or [None])[0],
            "retail": first("FINAL RETAIL PRICE"),
        }
        try:
            C["final_fin"] = self.sh.col("FINAL FINISHING CATEGORY")
        except Ambiguous:
            C["final_fin"] = self.sh.leftmost("FINAL FINISHING CATEGORY")
        landed = [c for c in starts("DHL LANDED VOLUMETRIC AIR COST")
                  if "SY ONLY" not in H[c].upper()]
        sy = [c for c in starts("DHL LANDED VOLUMETRIC AIR COST") if "SY ONLY" in H[c].upper()]
        C["landed"] = landed[0] if landed else None
        C["sy1"] = sy[0] if sy else None
        C["sy2"] = sy[1] if len(sy) > 1 else None
        self.C = C
        missing = [k for k in ("desc", "pre", "fin", "pcs", "vendor", "total", "landed")
                   if not C.get(k)]
        if missing:
            raise SystemExit(f"{self.season}: columns not found: {missing}")
        # Everything right of the last margin column is somebody's scratch
        # area (F27's second WHLS block); the formula pass stops there.
        margins = [c for c in self.letters if "MARGIN" in H[c].upper()]
        self.margin_cols = margins
        self.last_col = max(margins + [C["sy2"] or C["landed"]], key=col_index)

    # -- cells --------------------------------------------------------------
    def f(self, ri, col):
        text = self.F.get(ri, {}).get(col) if col else None
        return Formula(text, ri, self.season) if text else None

    def val(self, ri, col):
        return self.V.get(ri, {}).get(col) if col else None

    def n(self, ri, col):
        return num(self.val(ri, col))

    def cell(self, col, row):
        return num(self.V.get(row, {}).get(col))

    def header(self, col):
        return " ".join((self.H.get(col) or "").upper().split())

    def is_summary(self, ri):
        for k in ("vendor", "recvsell", "total", "pre", "recv"):
            c = self.C.get(k)
            if c and "SUBTOTAL" in (self.F.get(ri, {}).get(c) or "").upper():
                return True
        return False

    def subtotal_rows(self, ri):
        """The rows a summary row averages, from its SUBTOTAL(1,X10:X20)."""
        for k in ("vendor", "recvsell", "pre", "total", "recv"):
            text = (self.F.get(ri, {}).get(self.C.get(k)) or "").upper()
            m = re.search(r"SUBTOTAL\(\s*1\s*,\s*\$?[A-Z]+\$?(\d+)\s*:\s*\$?[A-Z]+\$?(\d+)", text)
            if m:
                return range(int(m.group(1)), int(m.group(2)) + 1)
        return range(0)


# --------------------------------------------------------------- one season
TEXT_CHECKED = ("pre", "fin", "pcs", "L", "D", "Hh", "takehome", "embro",
                "adminpct", "declared", "customs", "outf")
# What each column a landed / SY formula adds up is, by its header.
COMPONENT = [
    ("RECEIVING COST IN BALI - TO DETERMIND", "recv"), ("EXTRA CHARGES", "extra"),
    ("PACKAGING FEE", "pack"), ("DUTY TO USA", "duty"), ("CUSTOMS", "customs"),
    ("DHL VOLUMETRIC AIR FRT", "frt"), ("OUTGOING FREIGHT", "outf"),
    ("SHIPPING COST OFFSET", "offset"),
]
JUNK_NAMES = {"DESCRIPTION", "REPEAT STYLES", "NEW STYLES", "TOTAL"}
# Columns whose formula carries the season's rates; a row that reads them
# from somewhere else (another workbook, another cell) is costed differently.
RATE_ROLES = ("total", "factory", "knit", "admin", "labels", "recv", "recvsell",
              "extra", "pack", "customs", "frt", "landed", "sy1", "sy2")


def parse_target(header):
    """'... 50% (47.5 - 53%)', '... TARGET 69% MIN 65%' -> fractions."""
    n = r"(\d+(?:\.\d+)?)"
    first = re.search(n + r"\s*%", header)
    if not first:
        return None
    out = {"target": float(first.group(1)) / 100}
    rng = re.search(r"\(\s*" + n + r"\s*%?\s*-\s*" + n + r"\s*%", header)
    if rng:
        out["min"], out["max"] = float(rng.group(1)) / 100, float(rng.group(2)) / 100
    low = re.search(r"MIN:?\s*" + n + r"\s*%", header)
    if low and "min" not in out:
        out["min"] = float(low.group(1)) / 100
    return out


def component_of(header):
    h = " ".join((header or "").upper().split())
    return next((role for prefix, role in COMPONENT if h.startswith(prefix)), None)


class Season:
    """One workbook, read: rates, recipe, and every style row's inputs."""

    def __init__(self, path, season):
        self.wb = wb = Workbook(path, season)
        self.season = season
        C = wb.C
        self.rows, self.summaries = {}, {}
        for ri, cells in wb.sh.data_rows():
            name, _ = split_description(cells.get(C["desc"]) or "")
            if not name or name.upper() in JUNK_NAMES or not re.search(r"[A-Za-z]{2}", name):
                continue
            (self.summaries if wb.is_summary(ri) else self.rows)[ri] = cells
        self.costed = [ri for ri in self.rows if (wb.n(ri, C["total"]) or 0) > 0]
        # The FAF / FAH tag sits on the summary row's DESCRIPTION only; its
        # SUBTOTAL range names the detail rows it belongs to.
        self.group_tag = {}
        for ri, cells in self.summaries.items():
            tag = finishing_of(cells.get(C["desc"]) or "")
            if tag:
                for r in wb.subtotal_rows(ri):
                    self.group_tag[r] = tag
        self.notes = []
        self.rates = {}
        self.canon = {}
        self._structure()
        self._find_price_columns()
        self.lines = [self._line(ri, cells) for ri, cells in sorted(self.rows.items())]
        self.materials = self._materials()

    # -- the shape most rows share --------------------------------------
    def common(self, col, rows=None):
        if not col:
            return None
        rows = rows if rows is not None else self.costed
        counts, first = collections.Counter(), {}
        for ri in rows:
            fm = self.wb.f(ri, col)
            if fm is None:
                continue
            k = fm.key()
            counts[k] += 1
            first.setdefault(k, fm)
        if not counts:
            return None
        k, n = counts.most_common(1)[0]
        fm = first[k]
        fm.share = n / max(1, len(rows))
        return fm

    def _rate(self, name, ref, note=None):
        col, row = ref
        self.rates[name] = {"cell": f"{col}{row}", "value": self.wb.cell(col, row),
                            "label": note or self.wb.header(col)}
        return self.rates[name]["value"]

    # -- structure: which columns, which rates, which recipe ---------------
    def _structure(self):
        wb, C = self.wb, self.wb.C
        canon = self.canon
        for k in RATE_ROLES:
            canon[k] = self.common(C.get(k))
        tf, ff = canon["total"], canon["factory"]
        if tf is None or ff is None:
            raise SystemExit(f"{self.season}: no TOTAL ALL COSTS / WS - FACTORY formulas")
        # FX: TOTAL = (raw + knit + ops) / FX and FACTORY = TOTAL x FX
        self._rate("fx", (ff.absolute or tf.absolute)[0], "FX (IDR per USD)")
        if tf.absolute and tf.absolute[0] != ff.absolute[0]:
            self.notes.append(f"TOTAL divides by {tf.absolute[0]}, FACTORY multiplies by {ff.absolute[0]}")
        cols = tf.cols()
        self.raw_col = C["rawp"] if C["rawp"] in cols else C["raw"]
        self.raw_by = "pricing weight" if self.raw_col == C["rawp"] else "distribution weight"
        self.op_cols = [c for c in cols if c not in (C["raw"], C["rawp"], C["knit"])]
        # Ops some rows add and the common TOTAL leaves out (S25: SOSOK,
        # CLEANING YARN, SERVICE INTARSIA) are still operations.
        lo, hi = col_index(C["knit"]), col_index(C["total"])
        self.all_op_cols = [c for c in wb.letters if lo < col_index(c) < hi
                            and wb.header(c) and not wb.header(c).startswith("RAW MATERIAL")]
        kf = canon["knit"]
        self.knit_min_col = kf.same_row[0] if kf and kf.same_row else None
        if kf and len(kf.absolute) >= 2:
            self._rate("labour_rate", kf.absolute[0], "labour rate per hour (1/173 x wage x 1.6)")
            self._rate("labour_mult", kf.absolute[1], "labour multiplier")
        af = canon["admin"]
        self.admin_add_col = None
        if af:
            self._rate("admin_base", af.absolute[0], "admin base (IDR)")
            adds = [c for c in af.same_row if c != C["adminpct"]]
            self.admin_add_col = adds[0] if adds else None
            add = self.common(self.admin_add_col)
            if add and add.absolute:
                self._rate("admin_add", add.absolute[0], "additional admin (IDR)")
        lf = canon["labels"]
        if lf and lf.absolute:
            for i, ref in enumerate(lf.absolute):
                self._rate(f"labels_{i + 1}", ref, "labels & tags (IDR)")
            self.rates["labels"] = {"cell": "+".join(f"{c}{r}" for c, r in lf.absolute),
                                    "value": sum(wb.cell(c, r) or 0 for c, r in lf.absolute),
                                    "label": "labels & tags (IDR)"}
        rf = canon["recv"]
        self.recv_parts = rf.same_row if rf else []
        if rf and rf.absolute:
            self._rate("recv_fx", rf.absolute[0], "FX receiving cost divides by")
        self.extra_in_recv = bool(C["extra"] and C["extra"] in self.recv_parts)
        sf = canon["recvsell"]
        if sf and sf.absolute:
            self._rate("factor", sf.absolute[0], "selling factor")
        # EXTRA = (pcs/4 x box + plastic / pcs) [/ FX]
        ef = canon["extra"]
        self.extra_usd = False
        self.box_per = None
        if ef and ef.python():
            poly = polynomial(ef.python(), invert=True) or {}
            pcs = f"R_{C['pcs']}"
            for names, coef in poly.items():
                cells = [n for n in names if n.startswith("A_")]
                if any(n.startswith("1/A_") for n in names):
                    self.extra_usd = True
                if pcs in names and cells:
                    _, col, row = cells[0].split("_")
                    self._rate("box_fee", (col, int(row)), "box fee (IDR per box)")
                    self.box_per = coef
                elif "1/" + pcs in names and cells:
                    _, col, row = cells[0].split("_")
                    self._rate("plastic", (col, int(row)), "plastic (IDR per box)")
        pf = canon["pack"]
        self.pack_usd = False
        if pf and pf.absolute:
            self._rate("pack_fee", pf.absolute[0], "packaging fee (IDR)")
            self.pack_usd = len(pf.absolute) > 1
        cf = canon["customs"]
        if cf and cf.absolute:
            self._rate("customs", cf.absolute[0], "customs (USD)")
        # Landed and SY recipes, read off their formulas
        self.recipe = {}
        for k in ("landed", "sy1", "sy2"):
            fm = canon[k]
            poly = polynomial(fm.python()) if fm and fm.python() else None
            if not poly:
                continue
            parts = []
            for names, coef in poly.items():
                (name,) = names
                if name.startswith("A_"):
                    _, col, row = name.split("_")
                    flat = {"landed": "landed_flat", "sy1": "sy_flat_1pc", "sy2": "sy_flat_2pc"}[k]
                    self._rate(flat, (col, int(row)), wb.header(col)[:60])
                    parts.append({"role": "flat", "rate": flat, "sign": coef})
                else:
                    col = name[2:]
                    role = component_of(wb.header(col)) or "other"
                    if role == "other":
                        self.notes.append(f"{k} adds a column the recipe does not know: {col} {wb.header(col)}")
                    parts.append({"role": role, "col": col, "sign": coef})
            self.recipe[k] = parts
        self.comp_col = {}
        for k, parts in self.recipe.items():
            for p in parts:
                if p.get("col"):
                    role = p["role"]
                    if role == "duty" and k != "landed" and p["col"] != self.comp_col.get("duty"):
                        role = "duty_sy"
                        p["role"] = role
                    self.comp_col.setdefault(role, p["col"])
        self._duty()
        self._freight()
        off = self.comp_col.get("offset")
        of = self.common(off) if off else None
        if of and of.absolute:
            self._rate("offset", of.absolute[0], wb.header(off)[:60])

    def _duty(self):
        """DUTY = declared x rate x (1 + disbursement) + declared x MPF."""
        wb, C = self.wb, self.wb.C
        self.duty_parts = {}
        for role, prefix in (("duty", ""), ("duty_sy", "sy_")):
            col = self.comp_col.get(role)
            fm = self.common(col) if col else None
            if not fm:
                continue
            parts = {"col": col}
            for p in fm.cols():
                pf = self.common(p)
                if not pf:
                    continue
                same = [c for c in pf.same_row if c != p]
                if C["declared"] in same and len(same) == 2:
                    parts["tax"] = p
                    parts["rate_col"] = next(c for c in same if c != C["declared"])
                elif pf.absolute and same == [C["declared"]]:
                    parts["mpf"] = p
                    self._rate(prefix + "mpf", pf.absolute[0], "merchandise processing fee")
                elif pf.absolute and same and same[0] == parts.get("tax"):
                    parts["disb"] = p
                    self._rate(prefix + "disb", pf.absolute[0], "disbursement fee")
            rate_col = parts.get("rate_col")
            if rate_col:
                cat = [c for c in wb.letters if col_index(c) < col_index(rate_col)
                       and wb.header(c).startswith("DUTY CATEG")]
                parts["cat_col"] = cat[-1] if cat else None
            self.duty_parts[role] = parts
        # Category -> rate, as the rows reference it
        self.duty_rates = {}
        parts = self.duty_parts.get("duty", {})
        rate_col, cat_col = parts.get("rate_col"), parts.get("cat_col")
        seen = collections.defaultdict(collections.Counter)
        for ri in self.costed:
            fm = wb.f(ri, rate_col)
            cat = wb.val(ri, cat_col) if cat_col else None
            if fm and fm.absolute and not fm.external:
                c, r = fm.absolute[0]
                seen[(cat or "").upper()][(f"{c}{r}", wb.cell(c, r))] += 1
        for cat, cnt in seen.items():
            (cell, value), n = cnt.most_common(1)[0]
            self.duty_rates[cat] = {"cell": cell, "value": value, "rows": n}
        sy = self.duty_parts.get("duty_sy", {}).get("rate_col")
        sf = self.common(sy) if sy else None
        if sf and sf.absolute:
            self._rate("sy_duty_rate", sf.absolute[0], "duty rate used for SY landed")

    def _freight(self):
        """FRT = (volumetric kg / item, or finished kg when the box is dense) x DHL."""
        wb, C = self.wb, self.wb.C
        self.vol_divisor = 5000.0
        col = self.comp_col.get("frt")
        fm = self.common(col) if col else None
        if fm and fm.absolute:
            self._rate("dhl", fm.absolute[0], "DHL rate (USD per kg)")
        vi = self.common(C["vol_item"])
        box_col = vi.same_row[0] if vi and vi.same_row else None
        vb = self.common(box_col) if box_col else None
        m = re.search(r"/\s*(\d+(?:\.\d+)?)", vb.text) if vb else None
        if m:
            self.vol_divisor = float(m.group(1))

    # -- price columns, through the margin formulas -------------------------
    def _find_price_columns(self):
        """WHLS is what the landed-cost margin divides by; retail likewise.

        F25 keeps four WHLS columns and its margin divides by "WHLS LINE
        PRICE - USA + $2 surcharge fee", not the plain one the earlier
        importer took; the margin formula settles it the way the sheet does.
        The targets live in the margin headers: "VOL AIR MARGIN LINE PRICE
        48% (46.5% - 53%)", "RETAIL PRICE - 1 PCS 62% (58% ...".
        """
        wb, C = self.wb, self.wb.C
        self.margin_defs = []
        rows = self.costed[:600]
        for col in wb.margin_cols:
            seen = collections.Counter()
            for ri in rows:
                fm = wb.f(ri, col)
                if fm is None or fm.external or not fm.python():
                    continue
                poly = polynomial(fm.python(), invert=True)
                if not poly or poly.get(()) != 1.0:
                    continue
                dens = {n for names in poly for n in names if n.startswith("1/R_")}
                if len(dens) != 1:
                    continue
                nums = tuple(sorted(n[2:] for names in poly for n in names if n.startswith("R_")))
                seen[(nums, dens.pop()[4:])] += 1
            if not seen:
                continue
            (nums, price), _ = seen.most_common(1)[0]
            role = ("whls" if C["landed"] in nums else
                    "retail_1pc" if C["sy1"] in nums else
                    "retail_2pc" if C["sy2"] and C["sy2"] in nums else None)
            self.margin_defs.append({"col": col, "header": wb.header(col), "cost": list(nums),
                                     "price": price, "role": role})
        whls = [c for c in wb.letters if wb.header(c).startswith("WHLS LINE PRICE")
                and "CANADA" not in wb.header(c) and "AFTER" not in wb.header(c)
                and col_index(c) <= col_index(wb.last_col)]
        used = collections.Counter(d["price"] for d in self.margin_defs
                                   if d["role"] == "whls" and d["price"] in whls)
        self.whls_col = (min(used, key=lambda c: (-used[c], col_index(c))) if used
                         else (whls[0] if whls else None))
        retail = [d["price"] for d in self.margin_defs if d["role"] == "retail_1pc"]
        self.retail_col = C["retail"] or (retail[0] if retail else None)
        rf = self.common(self.retail_col)
        self.retail_round = None
        if rf and rf.absolute and "ROUND" in rf.upper():
            self._rate("retail_markup", rf.absolute[0], "retail markup on WHLS")
            self.retail_round = "ROUNDUP" if "ROUNDUP" in rf.upper() else "ROUND"
        # Targets, from the headers of the margins on the chosen prices
        self.targets = {}
        pct = r"(\d+(?:\.\d+)?)\s*%"
        for d in self.margin_defs:
            h = d["header"]
            if d["role"] == "whls" and d["price"] == self.whls_col and "SEA" not in h:
                key = "whls"
            elif d["role"] == "retail_1pc" and d["price"] == self.retail_col:
                key = "retail_1pc"
            elif d["role"] == "retail_2pc" and d["price"] == self.retail_col:
                key = "retail_2pc"
            else:
                continue
            self.targets.setdefault(key + "_col", d["col"])
            if key in self.targets or "DUTY" in h:
                continue
            t = parse_target(h)
            if t:
                self.targets[key] = dict(t, header=h, col=d["col"])

    # -- one row ------------------------------------------------------------
    def _line(self, ri, cells):
        wb, C = self.wb, self.wb.C
        g = lambda col: wb.n(ri, col) if col else None
        desc = cells.get(C["desc"]) or ""
        name, size = split_description(desc)
        L = {"row": ri, "name": name, "size": size, "desc": desc,
             "color": cells.get(C["color"]) if C["color"] else None,
             "channel": channel_of(desc), "variant": finishing_of(desc) or self.group_tag.get(ri),
             "content": cells.get(C["content"]) if C["content"] else None,
             "final_finishing": cells.get(C["final_fin"]) if C["final_fin"] else None,
             "costed": (g(C["total"]) or 0) > 0, "text": {}, "errors": [], "dev": {}}
        for k in ("pre", "dist", "pricing_wt", "fin", "L", "D", "Hh", "pcs", "empty",
                  "gross", "vol_item"):
            L[k] = g(C[k])
        for k in TEXT_CHECKED + ("whls", "retail"):
            col = {"whls": self.whls_col, "retail": self.retail_col}.get(k, C.get(k))
            raw = cells.get(col) if col else None
            if raw is None or num(raw) is not None or raw.upper() in ("N/A", "X", "-"):
                continue
            (L["errors"] if raw in ERRORS else None) is not None and L["errors"].append(k)
            if raw not in ERRORS:
                L["text"][k] = raw
        fd = wb.f(ri, C["dist"])
        p = polynomial(fd.python()) if fd and fd.python() else None
        L["dist_add"] = p.get((), 0.0) if p and (f"R_{C['pre']}",) in p else None
        fpw = wb.f(ri, C["pricing_wt"])
        p = polynomial(fpw.python()) if fpw and fpw.python() else None
        L["pricing_factor"] = p.get((f"R_{C['dist']}",)) if p else None
        fg = wb.f(ri, C["gross"])
        L["plastic_wt"] = next((g(c) for c in (fg.same_row if fg else [])
                                if c not in (C["pcs"], C["fin"], C["empty"])), None)
        # raw material: the formula taken apart
        L["raw_idr"] = g(self.raw_col)
        L["raw_terms"] = self._raw_terms(ri)
        # The yarn is costed on the season's weight (distribution, or the
        # pricing weight in S25); a row on another weight column, or whose
        # stored figure no longer equals price-list price x weight, is noted.
        want_w = C["pricing_wt"] if self.raw_col == C["rawp"] else C["dist"]
        terms = L["raw_terms"]
        if terms and all(t["kind"] in ("material", "constant") for t in terms):
            wcols = {t["weight_col"] for t in terms if t["kind"] == "material" and t.get("weight_col")}
            if wcols and wcols != {want_w}:
                L["dev"]["raw"] = ("costs yarn on " + ", ".join(wb.header(c) for c in sorted(wcols))
                                   + " instead of " + wb.header(want_w))
            else:
                calc = 0.0
                for t in terms:
                    if t["kind"] == "constant":
                        calc += t["idr"]
                    else:
                        col, row = re.match(r"([A-Z]+)(\d+)", t["cell"]).groups()
                        price = wb.cell(col, int(row)) or 0.0
                        calc += t["kg"] * price * (g(t["weight_col"]) or 0.0 if t.get("weight_col") else 1.0)
                if L["raw_idr"] is not None and abs(calc - L["raw_idr"]) > 1.0:
                    L["dev"]["raw"] = (f"stored yarn cost {L['raw_idr']:.0f} is not price list x weight "
                                       f"({calc:.0f}): the sheet was not recalculated after a price change")
        # knitting and operations: minutes from the formula, else money
        kf = wb.f(ri, C["knit"])
        if kf is not None and kf.same_row:
            L["knit_min"], L["knit_min_col"] = g(kf.same_row[0]), kf.same_row[0]
        else:
            L["knit_min"], L["knit_min_col"] = g(self.knit_min_col), self.knit_min_col
        L["knit_min_source"] = wb.header(L["knit_min_col"]) if L["knit_min_col"] else None
        L["knit_idr_typed"] = g(C["knit"]) if kf is None else None
        tf = wb.f(ri, C["total"])
        used = set(tf.cols()) if tf else set(self.op_cols)
        L["ops"] = []
        for c in self.all_op_cols:
            text = wb.F.get(ri, {}).get(c)
            money = g(c)
            if text is None and not money:
                continue
            mins = minutes_from(text) if text else None
            fm = wb.f(ri, c)
            L["ops"].append({"col": c, "header": wb.header(c),
                             "code": OP_CODES.get(wb.header(c)),
                             "min": mins, "idr": money, "in_total": c in used,
                             "external": bool(fm and fm.external)})
        # vendor = factory + whatever the row's formula adds to it
        vf = wb.f(ri, C["vendor"])
        L["vendor_parts"] = []
        for c in (vf.same_row if vf else []):
            if c == C["factory"]:
                continue
            raw = cells.get(c)
            L["vendor_parts"].append({"col": c, "header": wb.header(c), "idr": num(raw),
                                      "text": raw if raw is not None and num(raw) is None else None})
        used = set(vf.same_row) if vf else set()
        for col, what, needed in ((C.get("embro"), "embroidery", True),
                                  (C.get("takehome"), "take-home", L["variant"] == "FAH")):
            v = g(col)
            if vf is not None and needed and col and v and col not in used:
                L["dev"]["vendor"] = f"leaves out {what} {v:g}"
        L["admin_pct"] = g(C["adminpct"])
        L["admin_add"] = g(self.admin_add_col)
        L["labels_idr"] = g(C["labels"])
        L["declared"] = g(C["declared"])
        parts = self.duty_parts.get("duty", {})
        L["duty_cat"] = wb.val(ri, parts.get("cat_col"))
        L["duty_rate"] = g(parts.get("rate_col"))
        L["customs"] = g(C["customs"])
        L["outf"] = g(C["outf"])
        L["pack_typed"] = g(C["pack"]) if not (self.canon["pack"] and self.canon["pack"].absolute) else None
        L["offset"] = g(self.comp_col.get("offset"))
        # prices
        L["whls"] = g(self.whls_col)
        fw = wb.f(ri, self.whls_col)
        L["whls_ladder"] = bool(fw and fw.other_rows)
        L["retail"] = g(self.retail_col)
        fr = wb.f(ri, self.retail_col)
        L["retail_formula"] = bool(fr)
        L["sale"], L["sample"] = g(C["sale"]), g(C["sample"])
        # Excel's own numbers, for the check
        L["xl"] = {k: g(C.get(k)) for k in ("total", "factory", "vendor", "admin", "recv",
                                             "recvsell", "extra", "pack", "customs", "outf",
                                             "landed", "sy1", "sy2")}
        L["xl"]["duty"] = g(self.comp_col.get("duty"))
        L["xl"]["frt"] = g(self.comp_col.get("frt"))
        L["xl"]["knit"] = g(C["knit"])
        L["xl"]["margins"] = {d["col"]: g(d["col"]) for d in self.margin_defs if d["role"]}
        # rows that read their rates from somewhere else
        for k in RATE_ROLES:
            fm, cf = wb.f(ri, C.get(k)), self.canon.get(k)
            if fm is None or cf is None:
                continue
            if k == "total":
                if fm.external or fm.absolute != cf.absolute:
                    L["dev"][k] = fm.text
            elif fm.key() != cf.key():
                L["dev"][k] = fm.text
        for k in RATE_ROLES + ("knit",):
            col = C.get(k)
            if self.canon.get(k) is not None and wb.f(ri, col) is None and g(col) not in (None, 0.0):
                L["dev"][k] = f"typed {g(col)}"
        for c in (C["knit"],) + tuple(self.op_cols):
            fm = wb.f(ri, c)
            if fm and fm.external:
                L["dev"].setdefault("labour", fm.text)
        return L

    def _raw_terms(self, ri):
        """=(CE#*$EX$6)+1500 -> [{material EX6 x weight CE}, {constant 1500}].

        Two yarns read (EX#-0.101)*$HQ$2+(0.101*$HQ$7): the second yarn gets
        a fixed 0.101 kg and the first the rest, so the terms keep the sign.
        """
        wb = self.wb
        fm = wb.f(ri, self.raw_col)
        if fm is None:
            v = wb.n(ri, self.raw_col)
            return [{"kind": "typed", "idr": v}] if v else []
        if fm.external:
            return [{"kind": "external", "formula": fm.text}]
        poly = polynomial(fm.python()) if fm.python() else None
        if poly is None:
            return [{"kind": "formula", "formula": fm.text}]
        terms = []
        for names, coef in poly.items():
            cells = [n for n in names if n.startswith("A_")]
            rows = [n for n in names if n.startswith("R_")]
            if not names:
                terms.append({"kind": "constant", "idr": coef})
            elif len(cells) == 1 and len(rows) <= 1 and len(names) == len(cells) + len(rows):
                _, col, row = cells[0].split("_")
                terms.append({"kind": "material", "cell": f"{col}{row}", "row": int(row),
                              "weight_col": rows[0][2:] if rows else None, "kg": coef})
            else:
                return [{"kind": "formula", "formula": fm.text}]
        return terms

    def _materials(self):
        try:
            from materials_from_sheet import price_list
        except ImportError:
            return {}
        rows, _cols = price_list(self.wb.sh)
        return rows


# --------------------------------------------------------------- the chain
STEPS = (("total", 0.005), ("vendor", 1.0), ("recvsell", 0.005), ("duty", 0.005),
         ("frt", 0.005), ("landed", 0.005), ("sy1", 0.005))


def rate_values(season):
    return {k: v["value"] for k, v in season.rates.items()}


def compute(L, S, r=None):
    """One row's landed cost, the season's way, from its inputs alone.

    Season rates come from `r` (default: the workbook's own), so the same
    function answers both "does this reproduce Excel?" and "what would this
    style cost at today's rates?".
    """
    r = r or rate_values(S)
    v = lambda k, d=0.0: r.get(k) if r.get(k) is not None else d
    fx = v("fx", 1.0)
    lab = v("labour_rate") * v("labour_mult", 1.0)
    out = {}
    raw = L["raw_idr"] or 0.0
    knit = (L["knit_idr_typed"] if L.get("knit_idr_typed") is not None
            else (L["knit_min"] or 0.0) / 60 * lab)
    ops = 0.0
    for o in L["ops"]:
        if o["in_total"]:
            ops += o["min"] / 60 * lab if o["min"] is not None else (o["idr"] or 0.0)
    out["total"] = (raw + knit + ops) / fx
    out["factory"] = out["total"] * fx
    out["vendor"] = out["factory"] + sum(p["idr"] or 0.0 for p in L["vendor_parts"])
    add = L["admin_add"] if L["admin_add"] is not None else v("admin_add")
    out["admin"] = (L["admin_pct"] or 0.0) * v("admin_base") + add
    pcs = L["pcs"] or 0.0
    extra_idr = (pcs * (S.box_per or 0.25) * v("box_fee") + v("plastic") / pcs) if pcs else 0.0
    recv = out["vendor"] + out["admin"] + v("labels") + (extra_idr if S.extra_in_recv else 0.0)
    out["recv"] = recv / v("recv_fx", fx)
    out["recvsell"] = out["recv"] * v("factor", 1.0)
    out["extra"] = 0.0 if S.extra_in_recv else (extra_idr / fx if S.extra_usd else extra_idr)
    if "pack_fee" in r and S.canon["pack"] is not None:
        out["pack"] = v("pack_fee") / fx if S.pack_usd else v("pack_fee")
    else:
        out["pack"] = L["pack_typed"] or 0.0
    decl, rate = L["declared"] or 0.0, L["duty_rate"] or 0.0
    out["duty"] = decl * rate * (1 + v("disb")) + decl * v("mpf")
    sy_rate = v("sy_duty_rate", rate)
    out["duty_sy"] = decl * sy_rate * (1 + v("sy_disb", v("disb"))) + decl * v("sy_mpf", v("mpf"))
    fin = L["fin"] or 0.0
    vol = (L["L"] or 0.0) * (L["D"] or 0.0) * (L["Hh"] or 0.0) / S.vol_divisor
    gross = L["gross"] if L["gross"] is not None else pcs * fin + (L["empty"] or 0) + pcs * (L["plastic_wt"] or 0)
    out["frt"] = (fin if vol < gross or not pcs else vol / pcs) * v("dhl")
    out["customs"] = r["customs"] if r.get("customs") is not None else (L["customs"] or 0.0)
    out["outf"] = L["outf"] or 0.0
    out["offset"] = r["offset"] if r.get("offset") is not None else (L["offset"] or 0.0)
    comp = dict(out, recv=out["recvsell"])
    for k in ("landed", "sy1", "sy2"):
        if k not in S.recipe:
            continue
        total = 0.0
        for p in S.recipe[k]:
            total += p["sign"] * (v(p["rate"]) if p["role"] == "flat" else comp.get(p["role"], 0.0))
        out[k] = total
    if L["whls"]:
        out["margin_whls"] = 1 - out["landed"] / L["whls"]
    if L["retail"] and "sy1" in out:
        out["margin_retail"] = 1 - out["sy1"] / L["retail"]
    return out


def check(S):
    """Hold every costed row against Excel; say why the ones that differ do."""
    rows = []
    for L in S.lines:
        if not L["costed"]:
            continue
        got = compute(L, S)
        bad = []
        for k, tol in STEPS:
            xl = L["xl"].get(k)
            if xl is not None and abs(got[k] - xl) > tol:
                bad.append((k, round(got[k] - xl, 4)))
        if not bad:
            rows.append({"line": L, "ok": True})
            continue
        rows.append({"line": L, "ok": False, "first": bad[0][0], "delta": bad[0][1],
                     "steps": bad, "cause": cause(L, S, bad)})
    return rows


def cause(L, S, bad):
    first = bad[0][0]
    dev = L["dev"]
    ext = [k for k, t in dev.items() if "[" in t or "!" in t]
    if ext:
        return "reads " + "/".join(sorted(ext)) + " from another workbook"
    if L["errors"]:
        return "error value in " + ", ".join(L["errors"])
    if first == "vendor" and any(p["text"] for p in L["vendor_parts"]):
        return "text in a vendor column"
    typed = sorted(k for k, t in dev.items() if t.startswith("typed "))
    if typed:
        return "typed over the formula: " + ", ".join(typed)
    if dev:
        return "formula differs from the season's: " + ", ".join(sorted(dev))
    if first == "total" and any(o["external"] for o in L["ops"]):
        return "labour rate from another workbook"
    if first == "duty":
        return "duty rate differs from its category"
    return "unexplained"
