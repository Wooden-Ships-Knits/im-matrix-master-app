"""Turn IM records into the four Salesforce upload templates.

Column lists and their order follow the FALL templates in folders 1–4.
ID / PRODUCT2ID stay empty: Salesforce assigns them during upload.
"""
import math
import re

import pandas as pd

from .reader import SIZE_ORDER, clear_name_part, is_blank, text
from .validation import BERAT, PERINGATAN

STEP1_COLUMNS = [
    "ID", "NAME", "PRODUCTCODE", "DESCRIPTION", "ISACTIVE", "CREATEDDATE",
    "CREATEDBYID", "LASTMODIFIEDDATE", "LASTMODIFIEDBYID", "SYSTEMMODSTAMP",
    "FAMILY", "ISDELETED", "STYLE__C", "UPCBARCODE__C", "PRODUCT_STATUS__C",
    "SKU__C", "SHOPIFY__C", "KUGO2P__ON_PAYMENT_COMPLETED__C",
    "FINISHINGCATEGORY__C",
]
PRICEBOOK_COLUMNS = ["PRICEBOOK2ID", "PRODUCT2ID", "UnitPrice", "ISSTANDARD", "ISACTIVE", "NAME"]
BOM_SLOTS = 11       # BOM slots in the F26 template (Step 4 columns of a season without "bom_slots")
SF_BOM_SLOTS = 40    # BOM fields kugo2p__AdditionalProductDetail__c has (Bom1__c … Bom40__c; 21–40 added 19 Nov 2026)
GAUGE_FIELDS = {
    1: "LT_K1_5G__C",
    3: "LT_K3G__C", 8: "LT_K3G__C",
    7: "LT_K7G__C",
    2: "LT_K3GB__C", 9: "LT_K3GB__C",
    5: "LT_K5G__C",
    4: "LT_K6GB__C",
    6: "LT_K6GB__C",   # BERKSHIRE CABLE CREW CHUNKY (F27); user, 18 Nov 2026
    12: "LT_K12G__C",
}
# Process times: the reader already turned each IM formula into minutes.
# LINK by gauge, as the S27 flow (main.py) split it; used when the season sets "link_by_gauge".
LINK_FIELDS = {1: "LT_LK1__C", 2: "LT_LK1__C", 3: "LT_LK1__C", 8: "LT_LK1__C", 9: "LT_LK1__C",
               4: "LT_LK2__C", 5: "LT_LK2__C", 7: "LT_LK2__C",
               6: "LT_LK2__C"}   # SOP: LT_LK2 = link of 5gg, 6gg brother, 6gg, 7gg
PROCESS_LT_FIELDS = {
    "LT_CP__C": "lt_cp",
    "LT_QCLK__C": "lt_qclk",
    "LT_FIN__C": "lt_fin",
    "LT_QCFIN__C": "lt_qcfin",
    "LT_SEW__C": "lt_sew",
    "LT_ST__C": "lt_st",
    "LT_QCPRE__C": "lt_qcpre",
    "LT_EMB__C": "lt_emb",
    "LT_QCFINAL__C": "lt_qcfinal",
}
LT_COLUMNS = [
    "LT_K1_5G__C", "LT_K3G__C", "LT_K7G__C", "LT_K3GB__C", "LT_K5G__C",
    "LT_K6GB__C", "LT_K12G__C", "LT_LK12__C", "LT_CP__C", "LT_LK1__C",
    "LT_LK2__C", "LT_QCLK__C", "LT_FIN__C", "LT_QCFIN__C", "LT_SEW__C",
    "LT_ST__C", "LT_QCPRE__C", "LT_EMB__C", "LT_QCFINAL__C", "LT_HK__C",
    "LT_CROCHET__C",
]
STEP4_HEAD = [
    "ID", "NAME", "KUGO2P__PRODUCTCODE__C", "STYLE__C", "COLOR__C", "SIZE__C",
    "KUGO2P__PRODUCTFAMILY__C", "COMPOSITION__C", "COMMISSION_RATE__C",
    "CATEGORY__C", "CONSTRUCTION__C", "BOMLM__C", "BOMLMQTY__C", "BOMHT__C",
    "BOMHTQTY__C", "BOMRT__C", "BOMRTQTY__C", "PACKING_VOLUME__C",
    "ITEM_ACTUAL_WEIGHT__C", "ITEM_WEIGHT__C", "KUGO2P__UNITCOST__C",
    "KUGO2P__STANDARDPRICE__C", "DUTY_CATEGORY__C", "HARMONIZED_CODE__C",
]


def step4_columns(bom_slots=BOM_SLOTS):
    return STEP4_HEAD + [f for n in range(1, bom_slots + 1) for f in (f"BOM{n}QTY__C", f"BOM{n}__C")] + LT_COLUMNS + ["SUBGROUP__C"]


STEP4_COLUMNS = step4_columns()                  # the F26 template
STEP4_ALL_COLUMNS = step4_columns(SF_BOM_SLOTS)  # every Step 4 column a season may fill (upload, edits)

WHOLESALE_STATUSES = ("000 Only", "000+Shopify")
SHOPIFY_STATUSES = ("000+Shopify", "Shopify Only")
# Reps sample products: one per S/M product marked in REPS COLOR, kept in their own group
# ("FALL SAMPLE") because they share the product's NAME. SKU gets "-S", as F26 and S27 did.
# One group per Family, so Essentials Cotton and Essentials Grassy are uploaded apart (user, 19 Nov 2026).
SAMPLE_SUFFIX = " SAMPLE"
# Swatches (season "kind": "swatch", rules still WIP): the CAT letter of the product code becomes SWATCH
# (K59Y3W999 -> SWATCH59Y3W999), one swatch per style + colour (data of the S/M row, else the first size),
# no size, DESCRIPTION SWATCH, priced like products (PPIC, 16 Nov 2026).
SWATCH_PREFIX = "SWATCH"
COTTON_LABEL_PREFIX = "XBIG60CT40AC"
PIECE_PREFIXES = ("XBP", "XZIP")   # BOM entries counted per piece: buttons and zippers (from the IM's data, 19 Nov 2026)
STAMP_PREFIX = "STAMP"
YARN_PREFIX = "Y"   # yarns: YST…, YCA… (from the IM's data)
CODE_PART_NAMES = ["CAT", "SEASON", "CONTENT", "GAUCE", "STYLE", "#"]

# Fields that must agree when the same NAME appears on more than one IM row.
COMPARE_FIELDS = [
    "collection", "family", "productcode", "sku", "status", "finishing", "price",
    "construction", "care_label", "packing_volume", "actual_weight",
    "item_weight", "unit_cost", "duty_category", "tariff", "distribution_wt",
    "lt_machine", "gauge", "lt_cp", "lt_link", "lt_qclk", "lt_fin", "lt_qcfin",
    "lt_sew", "lt_st", "lt_qcpre", "lt_emb", "lt_qcfinal",
] + [f"{k}_{n}" for n in range(1, SF_BOM_SLOTS + 1) for k in ("bom_qty", "bom_ends", "bom_color")]


def number(value):
    if is_blank(value):
        return None
    try:
        result = float(value)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(result) else result


def plain(value):
    """Numbers that are whole come out as int, like the templates."""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


def shown(value):
    """An IM cell as a validation message quotes it."""
    return "kosong" if is_blank(value) else str(plain(value))


def comparable(value):
    if is_blank(value):
        return None
    if isinstance(value, float):
        return round(value, 9)
    if isinstance(value, str):
        return value.strip()
    return value


def gauge_number(code):
    # "2J" / "4I" count as 2 / 4; the letter only survives in the product code.
    digits = "".join(ch for ch in code if ch.isdigit())
    return int(digits) if digits else None


def enrich(records, season, issues):
    """Derive product code, SKU, family and price per record (finishing comes from the reader)."""
    for record in records:
        parts = record["code_parts"]
        missing = [name for name, part in zip(CODE_PART_NAMES, parts) if not part]
        if missing:
            issues.add(
                BERAT, "KOLOM_WAJIB_KOSONG",
                f"Kode produk tidak lengkap, kolom kosong: {', '.join(missing)}",
                record["excel_row"], record["collection"], record["name"],
            )
        number_part = parts[5].zfill(3) if parts[5] else ""
        record["productcode"] = "".join(parts[:5]) + number_part
        record["gauge"] = parts[3]
        record["sku"] = f"{record['productcode']}-{record['color']}-{record['size']}"
        if season.kind == "swatch":
            record["productcode"] = SWATCH_PREFIX + "".join(parts[1:5]) + number_part
            record["sku"] = f"{record['productcode']}-{record['color']}"
        family = season.families.get(record["collection"], {}).get(record["subgroup"], record["collection"])
        record["family"] = f"{season.family_prefix}{family}"

        price = record["price"]
        record["price"] = number(price)
        if not is_blank(price) and record["price"] is None:
            issues.add(BERAT, "HARGA_BUKAN_ANGKA", f"Harga bukan angka: {price!r}", record["excel_row"], record["collection"], record["name"])
        elif record["price"] is not None and record["price"] <= 0:
            record["price"] = None


def fah_finishing_time(records, issues):
    """LT_FIN of a FAH row (take-home finishing) is the FAF time of the same style and colour.

    The IM leaves FINISHING empty on a FAH row (its own minutes and pay sit in WAKTU FINISHING /
    FINISHING BAWA PULANG); PPIC, 18 Nov 2026: the FAH time follows the FAF one in FINISHING.
    The FAF time comes from the colour's other rows: the FAF M/L block, else the other sizes.
    """
    def is_fah(record):
        return bool(re.search(r"\bFAH\b", record.get("chosen_finishing") or ""))

    times = {}
    for record in records:
        if not is_fah(record) and not is_blank(record.get("lt_fin")):
            times.setdefault((record["collection"], record["style"], record["color"]), set()).add(record["lt_fin"])
    for record in records:
        if not is_fah(record) or not is_blank(record.get("lt_fin")):
            continue
        found = times.get((record["collection"], record["style"], record["color"]), set())
        if len(found) == 1:
            record["lt_fin"] = next(iter(found))
        else:
            reason = (f"waktunya beda: {', '.join(str(t) for t in sorted(found))}" if found
                      else "kolom FINISHING warna ini kosong di semua ukuran")
            issues.add(PERINGATAN, "LT_FIN_FAH_KOSONG",
                       f"Blok FAH ({record['chosen_finishing']}) mengikuti waktu FAF, tapi {reason}; LT_FIN__C kosong",
                       record["excel_row"], record["collection"], record["name"])


def swatch_records(records):
    """One record per collection + style + colour: the S/M row, else the first size; no size in NAME or SKU."""
    picked = {}
    for record in records:
        key = (record["collection"], record["style"], record["color"])
        rank = 0 if record["size"] in ("S/M", None) else 1 + SIZE_ORDER.index(record["size"])   # None: swatch IM
        if key not in picked or rank < picked[key][0]:
            picked[key] = (rank, record)
    out = []
    for _, record in picked.values():
        record = {**record, "size": None}
        record["name"] = clear_name_part(f"{record['style']}-{record['color']}")
        out.append(record)
    return sorted(out, key=lambda r: r["excel_row"])


def row_list(rows, limit=8):
    return ", ".join(str(r["excel_row"]) for r in rows[:limit]) + (" …" if len(rows) > limit else "")


def merge_duplicates(records, issues):
    """One product per collection and NAME.

    Identical repeats merge (subgroups joined with '/', as in the F26
    template). The F27 IM costs M/L twice (a FAF block and a FAH block); the block
    chosen in FINAL FINISHING CATEGORY is kept, the 000 one when both are chosen
    (PPIC rule, 14 Nov 2026). Other repeats whose values differ are an error; the
    first row is kept. A product listed in two collections goes into both, like F26 did.
    """
    def differing(rows):
        return [f for f in COMPARE_FIELDS if f != "collection" and len({comparable(r.get(f)) for r in rows}) > 1]

    def fields(names):
        return ", ".join(names[:6]) + (" …" if len(names) > 6 else "")

    groups = {}
    for record in records:
        groups.setdefault(record["name"], {}).setdefault(record["collection"], []).append(record)

    products = []
    for name, by_collection in groups.items():
        firsts = []
        for collection, rows in by_collection.items():
            first = rows[0]
            chosen = [r for r in rows if r.get("chosen_finishing")]
            if len(rows) > 1 and chosen:
                first = next((r for r in chosen if re.search(r"\b000\b", r["chosen_finishing"])), chosen[0])
                # The finishing time differs by design (factory vs. take-home finishing).
                diff = [f for f in differing(chosen) if f not in ("lt_fin", "lt_qcfin")]
                if diff:
                    issues.add(
                        PERINGATAN, "FINISHING_DUA_BLOK_BEDA",
                        f"Kedua blok finishing dipilih ({', '.join(r['chosen_finishing'] for r in chosen)}) tapi nilainya "
                        f"beda di: {fields(diff)}; baris Excel {row_list(chosen)}. Dipakai blok {first['chosen_finishing']}",
                        first["excel_row"], collection, name,
                    )
            elif len(rows) > 1:
                diff = differing(rows)
                if diff:
                    issues.add(
                        BERAT, "PRODUK_GANDA_BEDA_NILAI",
                        f"NAME sama muncul {len(rows)}x dengan nilai berbeda di: {fields(diff)}; "
                        f"baris Excel {row_list(rows)}. Template memakai baris pertama",
                        first["excel_row"], collection, name,
                    )
                else:
                    issues.add(
                        PERINGATAN, "PRODUK_GANDA_DIGABUNG",
                        f"NAME sama muncul {len(rows)}x dengan nilai sama; digabung; baris Excel {row_list(rows)}",
                        first["excel_row"], collection, name,
                    )
            product = dict(first)
            product["subgroup"] = "/".join(dict.fromkeys(r["subgroup"] for r in rows if r["subgroup"])) or None
            product["reps"] = any(r.get("reps") for r in rows)
            # The sample list decides which row is the sample (its yarns), not the row order.
            reps = [r for r in rows if r.get("reps")]
            if reps and not differing(reps):
                # The product's status, so the sample's SHOPIFY__C follows the product (S27 flow).
                product["sample_record"] = {**reps[0], "subgroup": product["subgroup"], "status": product["status"]}
                if len(rows) > 1 and differing(rows):
                    others = [r for r in rows if not r.get("reps")]
                    issues.add(
                        PERINGATAN, "SAMPLE_DARI_BARIS_DAFTAR",
                        f"Reps sample diambil dari baris Excel {row_list(reps)} (warna di daftar sample); "
                        f"baris {row_list(others)} tidak dipakai untuk sample",
                        reps[0]["excel_row"], collection, name,
                    )
            products.append(product)
            firsts.append(first)

        if len(firsts) > 1:
            diff = differing(firsts)
            issues.add(
                PERINGATAN, "PRODUK_DI_DUA_COLLECTION",
                f"Produk ada di {len(firsts)} collection ({', '.join(by_collection)}); masuk template tiap collection, "
                f"jadi di Salesforce terbuat {len(firsts)} produk dengan SKU sama, satu per FAMILY"
                + (f"; nilai beda antar collection: {fields(diff)}" if diff else "")
                + f"; baris Excel {row_list(firsts)}",
                firsts[0]["excel_row"], firsts[0]["collection"], name,
            )

    by_sku = {}
    for product in products:
        by_sku.setdefault(product["sku"], set()).add(product["name"])
    for sku, names in by_sku.items():
        if len(names) > 1:
            first = next(p for p in products if p["sku"] == sku)
            issues.add(
                BERAT, "SKU_GANDA",
                f"SKU {sku} dipakai {len(names)} NAME berbeda: {', '.join(sorted(names))}",
                first["excel_row"], first["collection"], first["name"],
            )
    return products


def check_products(products, season, issues):
    for p in products:
        where = (p["excel_row"], p["collection"], p["name"])
        # An unknown WHS value is already a BERAT WHS_TIDAK_DIKENAL when the WHS column is the only source.
        if not p["status"] and not (season.status_source == "whs" and text(p["whs_mark"])):
            issues.add(BERAT, "STATUS_KOSONG", "Kolom WHS (setelah WS TAG COLOR) kosong; status gudang tidak bisa ditentukan", *where)
        if not p["finishing"]:
            issues.add(PERINGATAN, "FINISHING_KOSONG", "FINAL FINISHING CATEGORY style ini belum diisi; FINISHINGCATEGORY__C kosong", *where)
        if p["price"] is None:
            issues.add(PERINGATAN, "PRODUK_TANPA_HARGA", "Tanpa harga; tidak masuk Step 2 dan 3", *where)
        if gauge_number(p["gauge"]) not in GAUGE_FIELDS:
            issues.add(PERINGATAN, "GAUGE_TIDAK_DIKENAL", f"Gauge '{p['gauge']}' tidak punya kolom LT_K*; dikosongkan", *where)
        if season.link_by_gauge and gauge_number(p["gauge"]) not in LINK_FIELDS and number(p["lt_link"]) is not None:
            issues.add(PERINGATAN, "LINK_TANPA_KOLOM",
                       f"Gauge '{p['gauge']}' tidak punya kolom LINK (aturan S27: LT_LK1 untuk gauge 1/2/3/8/9, "
                       f"LT_LK2 untuk 4/5/7); menit LINK {plain(number(p['lt_link']))} dikosongkan", *where)
        if p["extra_bom"]:
            issues.add(PERINGATAN, "BOM_LEBIH_DARI_BATAS", f"BOM {', '.join(map(str, p['extra_bom']))} berisi nilai, "
                       f"tapi yang dikirim hanya sampai BOM{season.bom_slots}", *where)
        wrong = [f"BOM{n} {text(p[f'bom_color_{n}'])} (Y% = {shown(p[f'bom_qty_{n}'])}, ENDS = {shown(p[f'bom_ends_{n}'])})"
                 for n in range(1, season.bom_slots + 1)
                 if bom_kind(p[f"bom_color_{n}"]) == "piece" and piece_count(p, n) is None and season.kind != "swatch"]
        if season.kind == "swatch":
            missing = [f"BOM{n} {text(p[f'bom_color_{n}'])} (Y% = {shown(p[f'bom_qty_{n}'])})"
                       for n in range(1, season.bom_slots + 1)
                       if not is_blank(p[f"bom_color_{n}"]) and bom_kind(p[f"bom_color_{n}"]) != "piece"
                       and bom_quantity(p, n, swatch=True) is None and p.get(f"bom_kg_{n}") != 0]   # a Y% of 0 is left empty without a warning (user, 19 Nov 2026)
            if missing:
                issues.add(PERINGATAN, "BOM_SWATCH_TANPA_QTY",
                           "Qty BOM swatch tidak terbaca (Y% harus '=kg/SWATCH WEIGHT' atau angka); qty dikosongkan: "
                           + "; ".join(missing), *where)
        slots = range(1, season.bom_slots + 1)
        lost = [f"BOM{n} {text(p[f'bom_color_{n}'])} (ENDS = {shown(p[f'bom_ends_{n}'])})"
                for n in slots if yarn_without_weight(p, n, slots)]
        if lost:
            issues.add(PERINGATAN, "BENANG_X_TANPA_PERSEN",
                       "Benang dengan Y% = X dikirim qty 0 (benang ulang: beratnya ada di slot lain warna yang sama), "
                       f"tapi warna ini tidak punya % di slot lain, jadi beratnya tidak terhitung: {'; '.join(lost)}", *where)
        if wrong:
            issues.add(PERINGATAN, "KANCING_RESLETING_ENDS_SALAH",
                       "Kancing/resleting dihitung dari kolom ENDS, yang harus angka bulat (jumlah buah); "
                       f"qty dikosongkan: {'; '.join(wrong)}", *where)


def sort_products(products):
    """IM order per product (style + colour), sizes X/S, S/M, M/L, X/L."""
    first_seen = {}
    for p in products:
        first_seen.setdefault((p["collection"], p["style"], p["color"]), len(first_seen))
    return sorted(products, key=lambda p: (first_seen[(p["collection"], p["style"], p["color"])],
                                           SIZE_ORDER.index(p["size"]) if p["size"] in SIZE_ORDER else 0))


def step1_row(p):
    return {
        "NAME": p["name"],
        "PRODUCTCODE": p["productcode"],
        "DESCRIPTION": p["status"],
        "ISACTIVE": True,
        "FAMILY": p["family"],
        "ISDELETED": False,
        "STYLE__C": p["style"],
        "SKU__C": p["sku"],
        "SHOPIFY__C": "Y" if p["status"] in SHOPIFY_STATUSES else None,
        "FINISHINGCATEGORY__C": p["finishing"],
    }


def sample_step1_row(p):
    # SHOPIFY__C stays the product's, as the S27 flow copied it (user, 17 Nov 2026).
    return {**step1_row(p), "SKU__C": f"{p['sku']}-S", "DESCRIPTION": "SAMPLE"}


def sample_group(collection, family, family_prefix):
    """The reps sample group of a sample: its Family without the season prefix, e.g. "ESSENTIALS COTTON SAMPLE".
    The name always starts with the collection, so sample_collection finds the collection back."""
    short = str(family or "").removeprefix(family_prefix).strip() or collection
    if short != collection and not short.startswith(f"{collection} "):
        short = f"{collection} {short}"
    return f"{short}{SAMPLE_SUFFIX}"


def sample_collection(group, collections):
    """The collection of a sample group (see sample_group): the longest of ``collections`` its name starts with,
    else the name without " SAMPLE"."""
    base = str(group).removesuffix(SAMPLE_SUFFIX)
    found = [c for c in collections if base == c or base.startswith(f"{c} ")]
    return max(found, key=len) if found else base


def swatch_step1_row(p):
    return {**step1_row(p), "DESCRIPTION": "SWATCH", "SHOPIFY__C": None}


def gets_price(season, status):
    """Whether a product with this status gets prices (Step 2 standard, then Step 3).

    pricebooks.priced_statuses in the season file limits it (F27: none for Shopify Only);
    without it every status is priced, as in F26.
    """
    statuses = season.pricebooks.get("priced_statuses")
    return statuses is None or status in statuses


def step3_pricebooks(season, collection, status):
    """Step 3 pricebooks of a priced product: its collection pricebook (if the season has one) and Wholesale."""
    books = [season.pricebooks["collections"].get(collection)]
    if status in WHOLESALE_STATUSES:
        books.append(season.pricebooks["wholesale"])
    return [b for b in books if b]


def pricebook_row(pricebook, p):
    return {
        "PRICEBOOK2ID": pricebook,
        "UnitPrice": plain(p["price"]),
        "ISSTANDARD": False,
        "ISACTIVE": True,
        "NAME": p["name"],
    }


def bom_kind(color):
    """'piece' for a button (XBP…) or zipper (XZIP…), 'stamp' for STAMP…, 'yarn' for Y…, None for anything else."""
    name = text(color).upper()
    if name.startswith(PIECE_PREFIXES):
        return "piece"
    if name.startswith(STAMP_PREFIX):
        return "stamp"
    return "yarn" if name.startswith(YARN_PREFIX) else None


def same_yarn(a, b):
    return " ".join(text(a).upper().split()) == " ".join(text(b).upper().split())


def yarn_without_weight(p, n, slots):
    """A yarn written Y% = X whose colour has no % in any other slot of the row: its weight is counted nowhere."""
    return (bom_kind(p[f"bom_color_{n}"]) == "yarn" and text(p[f"bom_qty_{n}"]).lower() == "x"
            and not any(m != n and same_yarn(p[f"bom_color_{m}"], p[f"bom_color_{n}"]) and number(p[f"bom_qty_{m}"]) is not None
                        for m in slots))


def piece_count(p, n):
    """A button's or zipper's count: its ENDS when that is a whole number, else None."""
    ends = number(p[f"bom_ends_{n}"])
    return int(ends) if ends is not None and ends.is_integer() else None


def bom_quantity(p, n, swatch=False):
    qty = p[f"bom_qty_{n}"]
    # User 19 Nov 2026: buttons and zippers are counted by ENDS whatever Y% holds; a stamp written
    # Y% = X and ENDS = X is sent as 0, like the F26 template and S26–S27 in production.
    kind = bom_kind(p[f"bom_color_{n}"])
    if kind == "piece":
        return piece_count(p, n)
    # User, 20 Nov 2026: a yarn written again with Y% = X holds its ply in ENDS, not an amount; its weight is in the
    # slot where the same yarn has its %, so it is sent as 0.
    if kind == "yarn" and text(qty).lower() == "x":
        return 0
    if kind == "stamp" and text(qty).lower() == "x" and text(p[f"bom_ends_{n}"]).lower() == "x":
        return 0
    if text(qty).lower() == "x":
        return plain(number(p[f"bom_ends_{n}"]))
    if swatch:   # the kg read from the swatch IM (reader.swatch_bom_kg); an empty slot and a 0 get nothing (user, 19 Nov 2026)
        return None if is_blank(p[f"bom_color_{n}"]) else p.get(f"bom_kg_{n}") or None
    if is_blank(qty):
        return None
    qty, weight = number(qty), number(p["distribution_wt"])
    return None if qty is None or weight is None else qty * weight


def step4_row(p, season):
    care_label = text(p["care_label"])
    row = {
        "NAME": p["name"],
        "KUGO2P__PRODUCTCODE__C": p["productcode"],
        "STYLE__C": p["style"],
        "COLOR__C": p["color"],
        "SIZE__C": p["size"],
        "KUGO2P__PRODUCTFAMILY__C": p["family"],
        "COMPOSITION__C": (None if not care_label   # no care label (e.g. not in the swatch IM yet): unknown
                           else "60%Cotton40%Acrylic" if care_label.startswith(COTTON_LABEL_PREFIX) else "76%Acrylic12%Wool12%Mohair"),
        "COMMISSION_RATE__C": 12,
        "CATEGORY__C": "Sweater",
        "CONSTRUCTION__C": p["construction"],
        "BOMLM__C": care_label or None,
        "BOMLMQTY__C": 1,
        "BOMHT__C": season.bom_hang_tag,
        "BOMHTQTY__C": 1,
        "BOMRT__C": "XSMALL WHITE TAG",
        "BOMRTQTY__C": 1,
        "PACKING_VOLUME__C": p["packing_volume"],
        "ITEM_ACTUAL_WEIGHT__C": p["actual_weight"],
        "ITEM_WEIGHT__C": p["item_weight"],
        "KUGO2P__UNITCOST__C": p["unit_cost"],
        "KUGO2P__STANDARDPRICE__C": plain(p["price"]),
        "DUTY_CATEGORY__C": p["duty_category"],
        "HARMONIZED_CODE__C": p["tariff"],
        "SUBGROUP__C": p["subgroup"],
    }
    swatch = season.kind == "swatch"
    for n in range(1, season.bom_slots + 1):
        if swatch and bom_kind(p[f"bom_color_{n}"]) == "piece":   # a swatch has no buttons or zippers (user, 19 Nov 2026)
            row[f"BOM{n}QTY__C"], row[f"BOM{n}__C"] = None, None
            continue
        row[f"BOM{n}QTY__C"] = bom_quantity(p, n, swatch)
        row[f"BOM{n}__C"] = p[f"bom_color_{n}"]

    gauge_field = GAUGE_FIELDS.get(gauge_number(p["gauge"]))
    if gauge_field:
        row[gauge_field] = plain(number(p["lt_machine"]))
    for field, key in PROCESS_LT_FIELDS.items():
        row[field] = plain(number(p[key]))
    link_field = LINK_FIELDS.get(gauge_number(p["gauge"])) if season.link_by_gauge else "LT_LK1__C"
    if link_field:
        row[link_field] = plain(number(p["lt_link"]))
    return row


def frame(rows, columns):
    df = pd.DataFrame(rows).reindex(columns=columns).astype(object)
    return df.where(df.notna(), None)


def build_templates(records, season, issues):
    """Return {collection: {"step1".."step4": DataFrame}}."""
    swatch = season.kind == "swatch"
    fah_finishing_time(records, issues)
    if swatch:
        records = swatch_records(records)
    enrich(records, season, issues)
    products = sort_products(merge_duplicates(records, issues))
    check_products(products, season, issues)

    standard_id = season.pricebooks["standard_id"]
    wholesale = season.pricebooks["wholesale"]
    result = {}
    for collection in season.collections:
        items = [p for p in products if p["collection"] == collection]
        priced = [p for p in items if p["price"] is not None and gets_price(season, p["status"])]
        collection_pricebook = season.pricebooks["collections"].get(collection)
        step3 = [pricebook_row(collection_pricebook, p) for p in priced] if collection_pricebook else []
        step3 += [pricebook_row(wholesale, p) for p in priced if p["status"] in WHOLESALE_STATUSES]
        result[collection] = {
            "step1": frame([swatch_step1_row(p) if swatch else step1_row(p) for p in items], STEP1_COLUMNS),
            "step2": frame([pricebook_row(standard_id, p) for p in priced], PRICEBOOK_COLUMNS),
            "step3": frame(step3, PRICEBOOK_COLUMNS),
            "step4": frame([step4_row(p, season) for p in items], step4_columns(season.bom_slots)),
        }
        if swatch:   # swatches have no reps samples
            continue
        samples = [p.get("sample_record", p) for p in items if p.get("reps") and p["size"] == "S/M"]
        for p in samples:
            if p["status"] == "Shopify Only":
                issues.add(PERINGATAN, "REPS_SHOPIFY_ONLY",
                           "Produk Shopify Only ada di daftar sample; sample tetap dibuat dan diberi harga IM seperti produk 000 (Standard + Wholesale)",
                           p["excel_row"], collection, p["name"])
        groups = {}
        for p in samples:
            groups.setdefault(sample_group(collection, p["family"], season.family_prefix), []).append(p)
        # Samples get the IM price as a 000 product does, whatever the product's status (user, 18 Nov 2026):
        # standard, the collection pricebook (if any) and Wholesale.
        books = [b for b in (collection_pricebook, wholesale) if b]
        for group, members in groups.items():
            priced = [p for p in members if p["price"] is not None]
            result[group] = {
                "step1": frame([sample_step1_row(p) for p in members], STEP1_COLUMNS),
                "step2": frame([pricebook_row(standard_id, p) for p in priced], PRICEBOOK_COLUMNS),
                "step3": frame([pricebook_row(b, p) for p in priced for b in books], PRICEBOOK_COLUMNS),
                "step4": frame([step4_row(p, season) for p in members], step4_columns(season.bom_slots)),
            }
    return result
