"""Edits made in the review dashboard, applied to a batch's templates just before upload.

The IM file is never changed. An edit names a product (key "SKU | Family"), a field and a
new value. Three fields are linked so the data stays consistent:
    price   Step 2 UnitPrice, every Step 3 UnitPrice of the product, Step 4 KUGO2P__STANDARDPRICE__C
    status  Step 1 DESCRIPTION, SHOPIFY__C and the product's price rows: Wholesale (Step 3) and, in a
            season that prices only some statuses (F27: not Shopify Only), Step 2 and Step 3 altogether
    name    NAME in every step
Any other editable column is a plain field "stepN.COLUMN"; a Step 3 one also names its
pricebook row.
"""
import math

import pandas as pd

from .templates import (SF_BOM_SLOTS, LT_COLUMNS, PRICEBOOK_COLUMNS, SHOPIFY_STATUSES, STEP1_COLUMNS,
                        STEP4_ALL_COLUMNS, WHOLESALE_STATUSES, gets_price, step3_pricebooks)
from .upload import py

STEP_COLUMNS = {"step1": STEP1_COLUMNS, "step2": PRICEBOOK_COLUMNS, "step3": PRICEBOOK_COLUMNS, "step4": STEP4_ALL_COLUMNS}
STATUSES = tuple(dict.fromkeys(WHOLESALE_STATUSES + SHOPIFY_STATUSES))
LINKED = {
    ("step2", "UnitPrice"): "price", ("step3", "UnitPrice"): "price", ("step4", "KUGO2P__STANDARDPRICE__C"): "price",
    ("step1", "DESCRIPTION"): "status",
    ("step1", "NAME"): "name", ("step2", "NAME"): "name", ("step3", "NAME"): "name", ("step4", "NAME"): "name",
}
CANONICAL = {"price": ("step2", "UnitPrice"), "status": ("step1", "DESCRIPTION"), "name": ("step1", "NAME")}
LABELS = {"price": "Harga", "status": "Status gudang", "name": "Nama"}
# Match keys, ids set by the upload, system columns and SHOPIFY__C (follows the status).
NOT_EDITABLE = {
    "ID", "SKU__C", "FAMILY", "PRODUCTCODE", "KUGO2P__PRODUCTCODE__C", "KUGO2P__PRODUCTFAMILY__C",
    "PRODUCT2ID", "PRICEBOOK2ID", "ISSTANDARD", "ISDELETED", "CREATEDDATE", "CREATEDBYID",
    "LASTMODIFIEDDATE", "LASTMODIFIEDBYID", "SYSTEMMODSTAMP", "UPCBARCODE__C", "SHOPIFY__C",
}
NUMBER_COLUMNS = {
    "UnitPrice", "KUGO2P__STANDARDPRICE__C", "COMMISSION_RATE__C", "BOMLMQTY__C", "BOMHTQTY__C",
    "BOMRTQTY__C", "PACKING_VOLUME__C", "ITEM_ACTUAL_WEIGHT__C", "ITEM_WEIGHT__C", "KUGO2P__UNITCOST__C",
    *(f"BOM{n}QTY__C" for n in range(1, SF_BOM_SLOTS + 1)), *LT_COLUMNS,
}
BOOLEAN_COLUMNS = {"ISACTIVE"}
# Salesforce field lengths (describe, 12 Nov 2026) for the text columns that reach them.
# A name edit changes Step 1 and Step 4, so the shorter Step 4 limit applies.
TEXT_LIMITS = {"name": 80, "step1.STYLE__C": 50, "step4.BOMLM__C": 20}


class EditError(ValueError):
    pass


def resolve(step, column, pricebook=None):
    """(field, pricebook) for a cell the user edited; raises EditError if it may not be edited."""
    if column not in STEP_COLUMNS.get(step, ()):
        raise EditError(f"Kolom {column} tidak ada di {step}")
    if column in NOT_EDITABLE:
        raise EditError(f"Kolom {column} tidak bisa diedit")
    if (step, column) in LINKED:
        return LINKED[(step, column)], None
    if step == "step3":
        if not pricebook:
            raise EditError("Pilih baris pricebook yang diedit")
        return f"{step}.{column}", pricebook
    return f"{step}.{column}", None


def field_column(field):
    """(step, column) a field reads from."""
    return CANONICAL.get(field) or tuple(field.split(".", 1))


def clean_value(field, value):
    """The value as it will be sent, or EditError with a message for the user."""
    _, column = field_column(field)
    label = LABELS.get(field, column)
    if value is None or (isinstance(value, str) and not value.strip()):
        if column in BOOLEAN_COLUMNS:
            raise EditError(f"{label} harus TRUE atau FALSE")
        if field in CANONICAL:
            raise EditError(f"{label} tidak boleh kosong")
        return None
    if field == "status":
        text = str(value).strip()
        if text not in STATUSES:
            raise EditError(f"{label} harus salah satu dari: " + ", ".join(STATUSES))
        return text
    if column in NUMBER_COLUMNS:
        try:
            number = float(str(value).replace(",", "."))
        except ValueError:
            raise EditError(f"{label} harus berupa angka") from None
        if not math.isfinite(number):
            raise EditError(f"{label} harus berupa angka")
        if number < 0:
            raise EditError(f"{label} tidak boleh negatif")
        if field == "price" and number <= 0:
            raise EditError(f"{label} harus lebih dari 0")
        return int(number) if number.is_integer() else number
    if column in BOOLEAN_COLUMNS:
        if isinstance(value, bool):
            return value
        text = str(value).strip().upper()
        if text in ("TRUE", "YA", "1"):
            return True
        if text in ("FALSE", "TIDAK", "0"):
            return False
        raise EditError(f"{label} harus TRUE atau FALSE")
    text = str(value).strip()
    limit = TEXT_LIMITS.get(field)
    if limit and len(text) > limit:
        raise EditError(f"{label} maksimal {limit} karakter ({len(text)} diisi)")
    return text


# Linked edits run before plain row edits: a status edit adds or removes Step 3 rows that a plain
# edit may name. Among the linked edits the order does not matter.
ORDER = {"price": 0, "status": 1, "name": 2}


def index_products(templates):
    """{key: {"collection", "step1": label, "step2": [labels], "step3": [(label, pricebook)], "step4": [labels]}}.

    Row labels are DataFrame index labels; Step 2-4 rows are found through (collection, NAME)
    the way the upload links them.
    """
    index = {}
    for collection, steps in templates.items():
        by_name = {}
        step1 = steps["step1"]
        for label, sku, family, name in zip(step1.index, step1["SKU__C"], step1["FAMILY"], step1["NAME"]):
            key = f"{sku} | {family}"
            index[key] = {"collection": collection, "step1": label, "step2": [], "step3": [], "step4": []}
            by_name[name] = key
        for step in ("step2", "step3", "step4"):
            df = steps[step]
            books = df["PRICEBOOK2ID"] if step == "step3" else df["NAME"]
            for label, name, book in zip(df.index, df["NAME"], books):
                key = by_name.get(name)
                if key:
                    index[key][step].append((label, book) if step == "step3" else label)
    return index


def find_product(index, key):
    if key not in index:
        raise EditError(f"Produk {key} tidak ada di batch ini")
    return index[key]


def plain_rows(product, step, pricebook=None):
    if step == "step1":
        return [product["step1"]]
    if step == "step3":
        return [label for label, book in product["step3"] if book == pricebook]
    return list(product[step])


def current_value(templates, index, edit):
    """The batch's value (from the IM) for an edit's field, or None when the product has none."""
    product = find_product(index, edit["key"])
    steps = templates[product["collection"]]
    step, column = field_column(edit["field"])
    found = plain_rows(product, step, edit.get("pricebook"))
    return py(steps[step].at[found[0], column]) if found else None


def append_row(steps, step, row):
    df = steps[step]
    label = len(df.index) and int(max(df.index)) + 1
    steps[step] = pd.concat([df, pd.DataFrame([row], index=[label], columns=df.columns)]).astype(object)
    return label


def price_row(pricebook, price, name):
    return {"PRICEBOOK2ID": pricebook, "PRODUCT2ID": None, "UnitPrice": price, "ISSTANDARD": False,
            "ISACTIVE": True, "NAME": name}


def add_price_rows(steps, product, season, status, price, name):
    """Standard price plus the Step 3 prices a product with this status gets."""
    product["step2"].append(append_row(steps, "step2", price_row(season.pricebooks["standard_id"], price, name)))
    for book in step3_pricebooks(season, product["collection"], status):
        product["step3"].append((append_row(steps, "step3", price_row(book, price, name)), book))


def apply_edits(templates, edits, season):
    """Copies of the templates with the edits applied; the input is left unchanged."""
    out = {c: {s: df.copy() for s, df in steps.items()} for c, steps in templates.items()}
    index = index_products(out)
    drops = []  # (collection, step, label): dropped at the end so labels stay valid meanwhile
    removed = set()  # (key, step, pricebook) of Step 2/3 rows a status edit dropped
    renamed = {}  # key: collection, for the products a name edit touched
    for edit in sorted(edits, key=lambda e: ORDER.get(e["field"], 3)):
        product = find_product(index, edit["key"])
        collection, steps, value = product["collection"], out[product["collection"]], edit["value"]
        s1 = steps["step1"]
        name, status = s1.at[product["step1"], "NAME"], s1.at[product["step1"], "DESCRIPTION"]
        if edit["field"] == "price":
            for label in product["step2"]:
                steps["step2"].at[label, "UnitPrice"] = value
            for label, _ in product["step3"]:
                steps["step3"].at[label, "UnitPrice"] = value
            for label in product["step4"]:
                steps["step4"].at[label, "KUGO2P__STANDARDPRICE__C"] = value
            if not product["step2"] and gets_price(season, status):
                add_price_rows(steps, product, season, status, value, name)
        elif edit["field"] == "status":
            s1.at[product["step1"], "DESCRIPTION"] = value
            s1.at[product["step1"], "SHOPIFY__C"] = "Y" if value in SHOPIFY_STATUSES else None
            if not gets_price(season, value):
                keep = []  # e.g. Shopify Only in F27: no standard price, so no price row at all
                drops += [(collection, "step2", label) for label in product["step2"]]
                removed |= {(edit["key"], "step2", None)} if product["step2"] else set()
                product["step2"] = []
            elif product["step2"]:
                keep = step3_pricebooks(season, collection, value)
                price = steps["step2"].at[product["step2"][0], "UnitPrice"]
                have = {book for _, book in product["step3"]}
                for book in keep:
                    if book not in have:
                        product["step3"].append((append_row(steps, "step3", price_row(book, price, name)), book))
            else:
                # Not priced until now (a status without prices): the price comes from Step 4, if the IM had one.
                keep = step3_pricebooks(season, collection, value)
                price = py(steps["step4"].at[product["step4"][0], "KUGO2P__STANDARDPRICE__C"]) if product["step4"] else None
                if price is not None:
                    add_price_rows(steps, product, season, value, price, name)
            gone = [(label, book) for label, book in product["step3"] if book not in keep]
            drops += [(collection, "step3", label) for label, _ in gone]
            removed |= {(edit["key"], "step3", book) for _, book in gone}
            product["step3"] = [p for p in product["step3"] if p not in gone]
        elif edit["field"] == "name":
            s1.at[product["step1"], "NAME"] = value
            renamed[edit["key"]] = collection
            for step in ("step2", "step4"):
                for label in product[step]:
                    steps[step].at[label, "NAME"] = value
            for label, _ in product["step3"]:
                steps["step3"].at[label, "NAME"] = value
        else:
            step, _, column = edit["field"].partition(".")
            if column not in STEP_COLUMNS.get(step, ()):
                raise EditError(f"Kolom {edit['field']} tidak ada")
            found = plain_rows(product, step, edit.get("pricebook"))
            if not found:
                # A status edit already removed this price row, so there is nothing left to change.
                if (edit["key"], step, edit.get("pricebook")) in removed:
                    continue
                raise EditError(f"Baris {step} {edit.get('pricebook') or ''} untuk {edit['key']} tidak ada")
            for label in found:
                steps[step].at[label, column] = value
    for key, collection in renamed.items():  # final names, so swapping two names in one call works
        step1, label = out[collection]["step1"], index[key]["step1"]
        name = step1.at[label, "NAME"]
        if (step1["NAME"].drop(index=label) == name).any():
            raise EditError(f"Nama {name} sudah dipakai produk lain di collection {collection}")
    for collection, step, label in drops:
        out[collection][step] = out[collection][step].drop(index=label)
    for steps in out.values():
        for step in steps:
            steps[step] = steps[step].reset_index(drop=True)
    return out
