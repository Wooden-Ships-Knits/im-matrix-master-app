"""Read the season sheet of an IM Master workbook into one record per product row.

IM layout (F26/F27):
- One header row holding CAT and DESCRIPTION; found automatically.
- Colour rows: `STYLE - SIZE` in DESCRIPTION plus a WS TAG COLOR.
- A status row closes each block of colour rows: `STYLE - SIZE - BOTH WHS [- FAH]`,
  no colour. The warehouse status comes from each colour's WHS column (000 / BOTH / SY); seasons with
  "status_source": "whs+label" take the status row's label when that column is empty.
- Group labels have no CAT. A subgroup label sits below its products; the
  collection label sits directly below the last subgroup label.
- Reading stops at the season's stop marker (e.g. WS COLLECTION).
- Swatch IM (season "layout": "per_colour", sheet SWATCH): DESCRIPTION is the style alone, one row per
  colour, no sizes and no status rows; labels and stop marker as above.
- FINAL FINISHING CATEGORY is read per style (see finishing_per_style).
- Process times (CEK POLA, LINK, ...) are formulas `=(minutes/60)*($X$53*$X$52)`;
  the minutes are the number in front of /60, read from the formula itself.
"""
import bisect
import re
from pathlib import Path

import openpyxl
import pandas as pd

from .validation import BERAT, PERINGATAN

SIZE_ORDER = ["X/S", "S/M", "M/L", "X/L"]
STATUS_LABELS = {
    "000 ONLY": "000 Only",
    "BOTH WHS": "000+Shopify",
    "SHOPIFY ONLY": "Shopify Only",
    "SY ONLY": "Shopify Only",
}
STATUS_PATTERN = re.compile("|".join(STATUS_LABELS))
FINISHING_PATTERN = re.compile(r"\bFA[FH]\b")
# Style and size are split on the " - " in front of the size, so a style such
# as JACK-O-LANTERN or one holding " - " itself stays whole.
DESCRIPTION_PATTERN = re.compile(r"^(?P<style>.+?)\s+-\s*(?P<size>[A-Za-z]/[A-Za-z]+)(?P<rest>.*)$", re.S)

BOM_KEYS = ("bom_qty", "bom_ends", "bom_color")
MAX_BOM_SLOTS = 60   # BOM column sets looked for; F27 has 32, beyond the season's bom_slots they are only warned
REQUIRED_BOM_SLOTS = 11   # BOM column sets every IM has (the F26 template); more are read when the season sends more
SINGLE_KEYS = [
    "cat", "season", "content", "gauge", "style", "number", "description",
    "finishing", "color", "whs_mark", "price", "construction", "care_label",
    "packing_volume", "actual_weight", "item_weight", "unit_cost",
    "duty_category", "tariff", "distribution_wt", "lt_machine", "lt_cp",
    "lt_link", "lt_qclk", "lt_fin", "lt_qcfin", "lt_sew", "lt_st", "lt_qcpre",
    "lt_emb", "lt_qcfinal",
]
# Process-time columns: the IM cell shows minutes × rows 52/53 (a labour cost),
# Salesforce takes the minutes.
LT_PROCESS_KEYS = ["lt_cp", "lt_link", "lt_qclk", "lt_fin", "lt_qcfin", "lt_sew", "lt_st", "lt_qcpre", "lt_emb", "lt_qcfinal"]
# "=(16/60)*(...)", "=((2+2)/60)*(...)", "=(6+8)/60*(...)": everything before the first /60.
MINUTES_FORMULA = re.compile(r"^=\s*(?P<expr>[\d.\s+()]+?)\s*/\s*60(?![\d.])")
VALUE_KEYS = [k for k in SINGLE_KEYS if k not in ("cat", "season", "content", "gauge", "style", "number", "description", "color", "whs_mark", "finishing")]
# Per-colour warehouse mark (the WHS column after WS TAG COLOR). With season "status_source": "whs" (F27, PPIC
# 16 Nov 2026) it is the only source of the warehouse status; with "whs+label" the status row's label fills in.
WHS_MARKS = {
    "000": "000 Only", "000 ONLY": "000 Only",
    "BOTH": "000+Shopify", "BOTH WHS": "000+Shopify", "000+SHOPIFY": "000+Shopify",
    "SY": "Shopify Only", "SY ONLY": "Shopify Only", "SHOPIFY ONLY": "Shopify Only",
}


def is_blank(value):
    if value is None:
        return True
    if isinstance(value, float) and value != value:
        return True
    if isinstance(value, str) and not value.strip():
        return True
    return False


def text(value):
    return "" if is_blank(value) else str(value).strip()


def code_part(value):
    # Excel hands numeric codes over as floats (57.0); codes carrying a
    # letter ("2J") stay as written, minus stray spaces ("C C" → "CC").
    if is_blank(value):
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return re.sub(r"\s+", "", str(value))


def clear_name_part(value):
    value = re.sub(r"\s*-\s*", "-", value)
    value = re.sub(r"\s*/\s*", "/", value)
    return re.sub(r"\s+", " ", value).strip()


def normalize(value):
    return re.sub(r"\s+", " ", str(value)).strip().upper()


def normalize_label(value):
    # F26 wrote collection labels as "ESSENTIALS -"; F27 as "ESSENTIALS".
    return re.sub(r"\s*-\s*$", "", normalize(value))


def header_matches(header, pattern):
    h, p = normalize(header), normalize(pattern)
    if p.endswith("*"):
        return h.startswith(p[:-1].strip())
    return h == p


def matching_columns(headers, name, start=0):
    return [i for i in range(start, len(headers)) if not is_blank(headers[i]) and header_matches(headers[i], name)]


def find_column(headers, names, found=None):
    """Index of the first header matching any of names, else None.

    A name may be a dict picking one of several equal headers:
    {"name": ..., "after": key} takes the first match to the right of the column
    already found for key (e.g. the second WHS); {"name": ..., "nth": 2} takes
    the second match from the left.
    """
    for name in names:
        start = 0
        if isinstance(name, dict):
            if "after" in name:
                after = (found or {}).get(name["after"])
                if after is None:
                    continue
                start = after + 1
            matches = matching_columns(headers, name["name"], start)
            nth = name.get("nth", 1)
            if len(matches) >= nth:
                return matches[nth - 1]
            continue
        matches = matching_columns(headers, name)
        if matches:
            return matches[0]
    return None


def duplicate_columns(headers, names):
    """Columns sharing the header that a plain (non-dict) name matched, if more than one."""
    for name in names:
        if isinstance(name, dict):
            return []
        matches = matching_columns(headers, name)
        if matches:
            return matches if len(matches) > 1 else []
    return []


def describe(names):
    def one(n):
        if not isinstance(n, dict):
            return n
        if "after" in n:
            return f"{n['name']} (setelah {n['after']})"
        return f"{n['name']} (ke-{n.get('nth', 1)})"
    return ", ".join(one(n) for n in names)


def column_letter(index):
    return openpyxl.utils.get_column_letter(index + 1)


def find_header_row(raw, season, issues, scan=200):
    markers = [season.columns["cat"], season.columns["description"]]
    for index in range(min(scan, len(raw))):
        headers = raw.iloc[index].tolist()
        if all(find_column(headers, names) is not None for names in markers):
            return index
    issues.fatal(
        "HEADER_TIDAK_ADA",
        f"Baris header (berisi {markers[0][0]} dan {markers[1][0]}) tidak ditemukan "
        f"di {scan} baris pertama sheet '{season.sheet}'",
    )


def resolve_columns(headers, season, issues, bom_slots):
    columns, missing = {}, []
    for key in SINGLE_KEYS:
        index = find_column(headers, season.columns[key], columns)
        if index is None:
            missing.append(f"{key} (dicoba: {describe(season.columns[key])})")
        columns[key] = index

    for n in range(1, MAX_BOM_SLOTS + 1):
        for key in BOM_KEYS:
            names = [name.replace("{n}", str(n)) for name in season.columns[key]]
            index = find_column(headers, names)
            if index is None and n <= min(bom_slots, REQUIRED_BOM_SLOTS):
                missing.append(f"{key} {n} (dicoba: {', '.join(names)})")
            if index is not None:
                columns[f"{key}_{n}"] = index

    if missing:
        issues.fatal("KOLOM_TIDAK_ADA", "Kolom wajib tidak ditemukan di IM: " + "; ".join(missing))

    for key in SINGLE_KEYS:
        dupes = duplicate_columns(headers, season.columns[key])
        if dupes:
            # The build would silently take the first one; make someone choose.
            letters = ", ".join(column_letter(i) for i in dupes)
            issues.add(
                BERAT, "KOLOM_GANDA",
                f"Kolom '{text(headers[dupes[0]])}' ({key}) ada di {len(dupes)} tempat: {letters}. "
                f"Sementara dipakai {column_letter(dupes[0])}. Pilih yang benar di pengaturan season, "
                f'mis. {{"name": "{text(headers[dupes[0]])}", "nth": 2}} untuk kolom {column_letter(dupes[1])}',
            )
    return columns


def read_formulas(path, sheet, columns, first_row):
    """{(excel_row, column index): formula text} for the given columns."""
    workbook = openpyxl.load_workbook(path, read_only=True, data_only=False)
    try:
        lo, hi = min(columns), max(columns)
        formulas = {}
        rows = workbook[sheet].iter_rows(min_row=first_row, min_col=lo + 1, max_col=hi + 1, values_only=True)
        for excel_row, row in enumerate(rows, start=first_row):
            for index in columns:
                value = row[index - lo] if index - lo < len(row) else None
                if isinstance(value, str) and value.startswith("="):
                    formulas[(excel_row, index)] = value
        return formulas
    finally:
        workbook.close()


def minutes_from_formula(formula):
    """16 from "=(16/60)*(...)", 4 from "=((2+2)/60)*(...)"; None if the formula has another shape."""
    match = MINUTES_FORMULA.match(formula.strip())
    if not match:
        return None
    terms = match["expr"].replace("(", "").replace(")", "").replace(" ", "").split("+")
    try:
        total = sum(float(t) for t in terms)
    except ValueError:
        return None
    return int(total) if total.is_integer() else total


RATIO_FORMULA = re.compile(r"^=\s*(?P<x>\d+(?:\.\d+)?)\s*/\s*\d+(?:\.\d+)?\s*$")
SHARE_FORMULA = re.compile(r"^=\s*\$?[A-Z]+\$?\d+\s*\*\s*(?P<pct>\d+(?:\.\d+)?)\s*%\s*$")


def swatch_weight(formula, value, distribution_wt):
    """The swatch's weight: the cell's value, else its "=<DISTRIBUTION WT cell>*5%" worked out with this row's
    DISTRIBUTION WT (the swatch IM is saved without formula results; SWATCH WEIGHT = 5% × DISTRIBUTION WT, user)."""
    shown = cell_number(value)
    if shown is not None:
        return shown
    match = SHARE_FORMULA.match(formula or "")
    weight = cell_number(distribution_wt)
    return weight * float(match["pct"]) / 100 if match and weight is not None else None


def swatch_bom_kg(formula, value, weight):
    """The kg of one yarn in a swatch (user, 17 Nov 2026, swatch IM sheet MAPPING SALESFORCE): x of
    "CnY% = x/SWATCH WEIGHT", else the share typed in the cell × the swatch weight. A 0 stays 0 here, so the build can
    tell it from a cell that cannot be read (None); the 0 itself is not sent (templates.bom_quantity)."""
    match = RATIO_FORMULA.match(formula or "")
    if match:
        return float(match["x"])
    share = cell_number(value)
    if share == 0:
        return 0.0
    return share * weight if share is not None and weight is not None else None


def cell_number(value):
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return None if result != result else result


def process_minutes(formula, value, scale, issues, excel_row, key, values_expected=False):
    """Minutes for one process-time cell.

    From the formula when it has the usual shape. Otherwise (a typed number or
    another formula) the shown value is divided back by rows 52 × 53 of the
    same column / 60, so no season constant is needed.
    """
    if formula:
        minutes = minutes_from_formula(formula)
        if minutes is not None:
            return minutes
    if is_blank(value):
        return None
    shown = cell_number(value)
    if shown is None or not scale:
        issues.add(
            PERINGATAN, "LT_TIDAK_TERBACA",
            f"Menit {key} tidak bisa dibaca dari {formula or value!r}; dikosongkan", excel_row,
        )
        return None
    minutes = round(shown * 60 / scale, 2)
    if values_expected:   # the sheet holds values by design (swatch IM, season lt_scale)
        return int(minutes) if float(minutes).is_integer() else minutes
    issues.add(
        PERINGATAN, "LT_DARI_NILAI",
        f"{key}: sel tidak berisi rumus '(menit/60)*...' ({formula or value!r}); menit dihitung balik dari nilai = {minutes}",
        excel_row,
    )
    return int(minutes) if float(minutes).is_integer() else minutes


def open_sheet(path, season, issues):
    path = Path(path)
    if not path.exists():
        issues.fatal("INPUT_TIDAK_ADA", f"File IM tidak ditemukan: {path}")
    if path.suffix.lower() != ".xlsx":
        issues.fatal("BUKAN_XLSX", f"File IM harus .xlsx: {path.name}")
    try:
        workbook = pd.ExcelFile(path, engine="openpyxl")
    except Exception as exc:
        issues.fatal("INPUT_RUSAK", f"File IM tidak bisa dibuka ({path.name}): {exc}")
    if season.sheet not in workbook.sheet_names:
        issues.fatal(
            "SHEET_TIDAK_ADA",
            f"Sheet '{season.sheet}' tidak ada di {path.name}. Sheet yang ada: {', '.join(workbook.sheet_names)}",
        )
    return pd.read_excel(workbook, sheet_name=season.sheet, header=None, dtype=object)


def finishing_per_style(records, cells, breaks, issues):
    """FINISHINGCATEGORY__C per style from FINAL FINISHING CATEGORY (PPIC rule, 14 Nov 2026).

    The style's own filled cells decide for every size; in the F27 IM these sit on the status
    rows of its two M/L blocks (the FAF block and the FAH block). One value is used as is;
    different values ("FAF-000", "FAH-SY") are joined with " & ", the 000 part first. A cell
    without FAF/FAH is reported and left out. A style without any cell is not filled in yet
    by the IM team and stays empty (FINISHING_KOSONG); nothing is taken from another style.
    Each record also gets `chosen_finishing`: the value on its own block's status row, which
    tells the merge which of the two M/L blocks was chosen.
    """
    found = {}
    by_row = {}
    for row, style, value in cells:
        if not value:
            continue
        if not FINISHING_PATTERN.search(value):
            issues.add(PERINGATAN, "FINISHING_TIDAK_DIKENAL",
                       f"FINAL FINISHING CATEGORY berisi '{value}' (baris {row}), bukan FAF/FAH; tidak dipakai", row)
            continue
        by_row[row] = value
        values = found.setdefault((bisect.bisect_left(breaks, row), style), [])
        if value not in values:
            values.append(value)
    for record in records:
        record["chosen_finishing"] = by_row.get(record["status_row"]) or by_row.get(record["excel_row"])
        values = found.get((bisect.bisect_left(breaks, record["excel_row"]), record["style"]), [])
        record["finishing"] = " & ".join(sorted(values, key=lambda v: 0 if re.search(r"\b000\b", v) else 1)) or None


def read_im(path, season, issues, bom_slots):
    """Return (records, info). Each record is one colour row of the IM."""
    raw = open_sheet(path, season, issues)
    header_row = find_header_row(raw, season, issues)
    headers = raw.iloc[header_row].tolist()
    col = resolve_columns(headers, season, issues, bom_slots)
    extra_bom = sorted({int(k.rsplit("_", 1)[1]) for k in col if k.startswith("bom_qty_")} - set(range(1, bom_slots + 1)))

    lt_columns = {key: col[key] for key in LT_PROCESS_KEYS}
    # Swatches: the BOM qty comes from the CnY% formulas (see swatch_bom_kg), so those are read too.
    swatch = season.kind == "swatch"
    weight_col = find_column(headers, season.columns["swatch_weight"]) if swatch and "swatch_weight" in season.columns else None
    qty_cols = [col[f"bom_qty_{n}"] for n in range(1, bom_slots + 1) if f"bom_qty_{n}" in col] if swatch else []
    formula_cols = list(lt_columns.values()) + qty_cols + ([weight_col] if weight_col is not None else [])
    formulas = read_formulas(path, season.sheet, formula_cols, header_row + 2)
    # Rows 52 and 53 of each process column: the multiplier behind the shown value.
    # Without those rows (swatch IM) the season's lt_scale is used, and values are expected there.
    scales, values_expected = {}, {}
    for key, index in lt_columns.items():
        factors = [cell_number(raw.iat[header_row - k, index]) if header_row >= k else None for k in (1, 2)]
        scales[key] = factors[0] * factors[1] if all(factors) else season.lt_scale
        values_expected[key] = not all(factors) and season.lt_scale is not None

    collections = {normalize_label(c): c for c in season.collections}
    owners = {}
    for collection, subgroups in season.collections.items():
        for subgroup in subgroups:
            owners.setdefault(normalize_label(subgroup), (subgroup, []))[1].append(collection)
    stop = normalize_label(season.stop_marker)
    per_colour = season.layout == "per_colour"

    records = []
    block = []            # colour rows waiting for their status row
    segment = []          # colour rows since the last group label
    since_collection = [] # (subgroup, rows) since the last collection label
    finishing_cells = []  # (excel_row, style, FINAL FINISHING CATEGORY) of product and status rows
    collection_rows = []  # excel rows of collection labels
    previous = None       # kind of the last non-blank row
    stopped_at = None
    found_collections = []

    values = raw.to_numpy(dtype=object)
    for index in range(header_row + 1, len(values)):
        row = values[index]
        excel_row = index + 1
        cat, description = text(row[col["cat"]]), text(row[col["description"]])
        if not cat and not description:
            continue

        if not cat:
            label = normalize_label(description)
            if label == stop:
                stopped_at = excel_row
                break
            block = []
            if label in collections and (previous == "label" or label not in owners):
                collection = collections[label]
                if segment:
                    # Products directly above the collection label, without a subgroup label.
                    issues.add(
                        PERINGATAN, "PRODUK_TANPA_SUBGROUP",
                        f"{len(segment)} baris produk langsung di atas label collection '{description}' "
                        f"(baris {excel_row}) tanpa label subgroup; SUBGROUP__C kosong",
                    )
                    since_collection.append((None, segment))
                    segment = []
                for subgroup, rows in since_collection:
                    if subgroup is not None and collection not in owners[normalize_label(subgroup)][1]:
                        issues.fatal(
                            "SUBGROUP_SALAH_COLLECTION",
                            f"Subgroup '{subgroup}' ada di bawah collection '{collection}' (baris {excel_row}), "
                            f"tapi di pengaturan season masuk {', '.join(owners[normalize_label(subgroup)][1])}",
                        )
                    for record in rows:
                        record["collection"] = collection
                since_collection = []
                found_collections.append(collection)
                collection_rows.append(excel_row)
            elif label in owners:
                subgroup = owners[label][0]
                for record in segment:
                    record["subgroup"] = subgroup
                since_collection.append((subgroup, segment))
                segment = []
            else:
                issues.fatal(
                    "HEADER_TIDAK_DIKENAL",
                    f"Header grup '{description}' di baris {excel_row} tidak ada di pengaturan season "
                    f"({season.path.name}); tambahkan sebagai collection atau subgroup",
                )
            previous = "label"
            continue

        previous = "item"
        finishing_cells.append((excel_row, clear_name_part(description.split(" - ")[0]),
                                " ".join(text(row[col["finishing"]]).split())))
        if per_colour:
            style, size, status = clear_name_part(description), None, None
        else:
            match = DESCRIPTION_PATTERN.match(description)
            if not match:
                issues.add(BERAT, "NAMA_RUSAK", f"DESCRIPTION tidak berformat 'STYLE - SIZE': {description!r}", excel_row)
                continue
            style = clear_name_part(match["style"])
            size = match["size"].upper()
            status = STATUS_PATTERN.search(normalize(match["rest"]))
        color = clear_name_part(text(row[col["color"]]))

        if not color:
            if not status:
                issues.add(BERAT, "KOLOM_WAJIB_KOSONG", f"WS TAG COLOR kosong (dan bukan baris status): {description!r}", excel_row)
                continue
            # Status row: it closes the block of colour rows above it (the M/L blocks, finishing in column O).
            # The warehouse status comes from the per-colour WHS column (season status_source).
            for record in block:
                if (record["style"], record["size"]) != (style, size):
                    issues.add(
                        BERAT, "STATUS_BEDA_PRODUK",
                        f"Baris status '{description}' (baris {excel_row}) menutup produk lain",
                        record["excel_row"], name=record["name"],
                    )
                    continue
                record["status_row"] = excel_row
                if record["status"] is None and season.status_source == "whs+label":
                    record["status"] = STATUS_LABELS[status.group()]
            block = []
            continue

        if not per_colour and size not in SIZE_ORDER:
            issues.add(BERAT, "UKURAN_TIDAK_DIKENAL", f"Ukuran '{size}' tidak dikenal (harus {', '.join(SIZE_ORDER)}): {description!r}", excel_row)
            continue

        record = {
            "excel_row": excel_row,
            "collection": None,
            "subgroup": None,
            "style": style,
            "size": size,
            "color": color,
            "name": clear_name_part(f"{style}-{color}" if per_colour else f"{style}-{color}-{size}"),
            "code_parts": [code_part(row[col[k]]) for k in ("cat", "season", "content", "gauge", "style", "number")],
            "whs_mark": row[col["whs_mark"]],
            "reps": False,   # set from the sample list (samples.mark_samples)
            "status": None,
            "status_row": None,
        }
        mark = normalize(text(record["whs_mark"]))
        record["status"] = WHS_MARKS.get(mark)
        if mark and record["status"] is None:
            if season.status_source == "whs":
                issues.add(BERAT, "WHS_TIDAK_DIKENAL",
                           f"Kolom WHS berisi '{mark}' (dikenal: 000, BOTH, SY); status gudang tidak bisa ditentukan",
                           excel_row, name=record["name"])
            else:
                issues.add(PERINGATAN, "WHS_TIDAK_DIKENAL",
                           f"Kolom WHS berisi '{mark}' (dikenal: 000, BOTH, SY); dipakai status baris", excel_row,
                           name=record["name"])
        for key in VALUE_KEYS:
            record[key] = row[col[key]]
        for key, index in lt_columns.items():
            record[key] = process_minutes(formulas.get((excel_row, index)), row[index], scales[key], issues, excel_row, key,
                                          values_expected[key])
        for n in range(1, bom_slots + 1):
            for key in BOM_KEYS:
                record[f"{key}_{n}"] = row[col[f"{key}_{n}"]] if f"{key}_{n}" in col else None
        if swatch:
            weight = swatch_weight(formulas.get((excel_row, weight_col)),
                                   row[weight_col] if weight_col is not None else None, record["distribution_wt"])
            for n in range(1, bom_slots + 1):
                index = col.get(f"bom_qty_{n}")
                record[f"bom_kg_{n}"] = swatch_bom_kg(formulas.get((excel_row, index)), record[f"bom_qty_{n}"], weight)
        record["extra_bom"] = [
            n for n in extra_bom
            if any(f"{key}_{n}" in col and not is_blank(row[col[f"{key}_{n}"]]) for key in ("bom_qty", "bom_color"))
        ]
        records.append(record)
        block.append(record)
        segment.append(record)

    leftover = [r for r in segment] + [r for _, rows in since_collection for r in rows]
    if leftover:
        rows = sorted(r["excel_row"] for r in leftover)
        issues.add(
            BERAT, "TANPA_COLLECTION",
            f"{len(leftover)} baris produk tidak punya label collection di bawahnya "
            f"(baris {rows[0]}–{rows[-1]}); tidak diproses",
        )
        records = [r for r in records if r["collection"] is not None]
    if stopped_at is None:
        issues.add(PERINGATAN, "PENANDA_AKHIR_TIDAK_ADA", f"Penanda akhir '{season.stop_marker}' tidak ditemukan; seluruh sheet dibaca")
    for collection in season.collections:
        if collection not in found_collections:
            issues.add(BERAT, "COLLECTION_TIDAK_ADA", f"Collection '{collection}' dari pengaturan tidak ditemukan di IM")

    finishing_per_style(records, finishing_cells, collection_rows, issues)

    info = {
        "Sheet": season.sheet,
        "Baris header (Excel)": header_row + 1,
        "Penanda akhir (baris Excel)": stopped_at,
        "Collection ditemukan": ", ".join(found_collections),
    }
    return records, info
