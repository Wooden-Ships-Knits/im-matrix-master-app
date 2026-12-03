"""upload: send a build's Step 1–4 data straight to Salesforce (template files are not read).

Order; a product that is skipped or fails in one step is not sent to the steps after it:
    step1  Product2, matched by SKU__c + Family
    step2  standard price (PricebookEntry), matched by product + pricebook
    step3  collection / Wholesale prices; only for products that have a standard price
    step4  Additional Product Info, matched by kugo2p__ReferenceProduct__c

Records that already exist are updated only on fields whose value differs, and
null is sent where the IM leaves a field empty. Columns are mapped to API field
names through describe(); only fields the build fills are touched, except the BOM slots, which are always
sent so an empty slot clears an old value (19 Nov 2026). Dry-run (the
default) plans the same records, with placeholder ids for records that do not
exist yet. Every run writes upload_log.xlsx and payload_<step>.json.
"""
import json
import math
import re
from collections import Counter, defaultdict

import pandas as pd

from .hold import check_uploads_enabled
from .templates import PRICEBOOK_COLUMNS, STEP1_COLUMNS, STEP4_ALL_COLUMNS
from .validation import autofit

APD_OBJECT = "kugo2p__AdditionalProductDetail__c"
REFERENCE_FIELD = "kugo2p__ReferenceProduct__c"
CHUNK = 200  # records per sObject Collections request and ids per SOQL IN (...)
SKU_CHUNK = 100  # SKUs are long; keeps the SOQL URL short
STEPS = {
    "step1": ("1 Product2", "Product2", STEP1_COLUMNS),
    "step2": ("2 Harga standard", "PricebookEntry", PRICEBOOK_COLUMNS),
    "step3": ("3 Harga collection + Wholesale", "PricebookEntry", PRICEBOOK_COLUMNS),
    "step4": ("4 Additional Product Info", APD_OBJECT, STEP4_ALL_COLUMNS),
}
# Set from Salesforce ids during upload, never from the build.
LINK_COLUMNS = {"ID", "PRODUCT2ID", "PRICEBOOK2ID"}
BOM_COLUMN = re.compile(r"BOM\d+(QTY)?__C")
DONE = {"insert", "update", "sama", "akan insert", "akan update"}


def py(value):
    """Plain Python value: numpy scalars become int/float, NaN becomes None."""
    if value is None:
        return None
    if hasattr(value, "item"):
        value = value.item()
    if isinstance(value, float) and math.isnan(value):
        return None
    return value


def is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def same(a, b):
    if a in (None, "") and b in (None, ""):
        return True
    if is_number(a) and is_number(b):
        return math.isclose(a, b, rel_tol=0, abs_tol=1e-9)
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    return str(a).strip() == str(b).strip()


def shown(v):
    return "(kosong)" if v in (None, "") else str(v)


def soql_list(values):
    return ", ".join("'" + str(v).replace("\\", "\\\\").replace("'", "\\'") + "'" for v in values)


def query_in(sf, soql, values, chunk=CHUNK):
    """Run soql (containing {values}) for the values in chunks; records without 'attributes'."""
    values, out = list(dict.fromkeys(values)), []
    for i in range(0, len(values), chunk):
        result = sf.query_all(soql.replace("{values}", soql_list(values[i:i + chunk])))
        out += [{k: v for k, v in r.items() if k != "attributes"} for r in result["records"]]
    return out


class Fields:
    """Template columns of one step → API field names of its object, from describe().

    A column the build leaves empty in every row is not touched, unless it is in ``always``: those are sent even
    when empty, so an old value in Salesforce is cleared (Step 4 BOM slots, user 19 Nov 2026)."""

    def __init__(self, sf, obj, columns, rows, always=()):
        meta = {f["name"].lower(): f for f in getattr(sf, obj).describe()["fields"]}
        has_value = {c for c in columns if any(py(r.get(c)) is not None for _, r in rows)}
        filled = [c for c in columns if c not in LINK_COLUMNS and (c in has_value or c in always)]
        self.columns, self.meta, self.unknown = [], {}, []
        self.truncated = defaultdict(set)
        for col in filled:
            f = meta.get(col.lower())
            if f is None:
                if col in has_value:   # an always-sent column the org lacks is only noted when it holds data
                    self.unknown.append(col)
            elif f["createable"] or f["updateable"]:
                self.columns.append((col, f["name"]))
                self.meta[f["name"]] = f

    @property
    def api(self):
        return [api for _, api in self.columns]

    def data(self, row):
        """{api: value} for one build row, stored the way Salesforce keeps it: numbers rounded
        to the field's scale, text cut to the field's length (earlier uploads were cut the same way)."""
        out = {}
        for col, api in self.columns:
            v, f = py(row[col]), self.meta[api]
            if isinstance(v, str) and f["type"] in ("picklist", "multipicklist") and f.get("picklistValues"):
                # sent as Salesforce spells the value ('MACHINE KNIT' -> 'Machine Knit'): Salesforce stores its
                # own spelling, so the IM's never compared equal and every re-run updated it (spec §10)
                spelled = {p["value"].lower(): p["value"] for p in f["picklistValues"] if p.get("active", True)}
                v = ";".join(spelled.get(part.strip().lower(), part.strip()) for part in v.split(";")) \
                    if f["type"] == "multipicklist" else spelled.get(v.strip().lower(), v)
            if is_number(v) and f["type"] in ("double", "currency", "percent"):
                v = round(v, f["scale"])
            elif isinstance(v, str) and f.get("length") and len(v) > f["length"]:
                self.truncated[api].add(v)
                v = v[:f["length"]]
            out[api] = v
        return out

    def too_big(self, row):
        """'Api=value (max n digits before the point)' for each number that cannot fit its field: precision minus
        scale digits before the decimal point, or digits for an integer field. Such a record fails at upload, so it
        is skipped and reported, in the dry-run too (spec §10). A describe without precision is not checked."""
        out = []
        for col, api in self.columns:
            v, f = py(row[col]), self.meta[api]
            if not is_number(v):
                continue
            if f["type"] in ("double", "currency", "percent") and f.get("precision"):
                room = f["precision"] - (f.get("scale") or 0)
            elif f["type"] == "int" and f.get("digits"):
                room = f["digits"]
            else:
                continue
            if abs(round(v, f.get("scale") or 0)) >= 10 ** room:
                out.append(f"{api}={v} (max {room} digits before the point)")
        return out

    def notes(self, step):
        return [f"{step}: {api} dipotong ke {self.meta[api]['length']} karakter untuk {len(values)} nilai, "
                f"mis. '{sorted(values)[0]}'" for api, values in self.truncated.items()]


def diff(data, existing):
    changes = {api: v for api, v in data.items() if not same(v, existing.get(api))}
    text = "; ".join(f"{api}: {shown(existing.get(api))} → {shown(v)}" for api, v in changes.items())
    return changes, text


class UploadLog:
    def __init__(self, apply):
        self.apply = apply
        self.rows = []
        self.payloads = {}
        self.notes = []

    def add(self, step, collection, key, action, sf_id="", changes="", error=""):
        self.rows.append({"STEP": STEPS[step][0], "COLLECTION": collection, "KUNCI": key, "AKSI": action,
                          "ID SALESFORCE": sf_id, "PERUBAHAN": changes, "ERROR": error})

    def add_payload(self, step, obj, op, items, payload):
        entry = self.payloads.setdefault(step, {"step": STEPS[step][0], "object": obj,
                                                "mode": "apply" if self.apply else "dry-run",
                                                "insert": [], "update": []})
        entry[op] += [{"key": key, "record": rec} for (_, key, _, _), rec in zip(items, payload)]

    @property
    def failed(self):
        return sum(r["AKSI"] == "gagal" for r in self.rows)

    def counts(self):
        df = pd.DataFrame(self.rows, columns=["STEP", "AKSI"])
        if df.empty:
            return pd.DataFrame(columns=["STEP", "AKSI", "JUMLAH"])
        df["AKSI"] = df["AKSI"].str.replace(r" \(.*", "", regex=True)
        return df.groupby(["STEP", "AKSI"]).size().reset_index(name="JUMLAH")

    def save(self, run_dir, prefix=""):
        # Payloads first: the xlsx can still fail (openpyxl rejects control characters, which a Salesforce
        # error text may contain) and the payload record must not be lost with it.
        for step, entry in self.payloads.items():
            with open(run_dir / f"{prefix}payload_{step}.json", "w", encoding="utf-8") as fh:
                json.dump(entry, fh, ensure_ascii=False, indent=2, default=str)
        path = run_dir / f"{prefix}upload_log.xlsx"
        with pd.ExcelWriter(path, engine="openpyxl") as writer:
            self.counts().to_excel(writer, sheet_name="Ringkasan", index=False)
            pd.DataFrame(self.rows).to_excel(writer, sheet_name="Log", index=False)
            if self.notes:
                pd.DataFrame({"CATATAN": self.notes}).to_excel(writer, sheet_name="Catatan", index=False)
            for sheet in writer.sheets.values():
                autofit(sheet)
        return path


def send(sf, obj, op, items, step, log):
    """items: (collection, key, record, change text). Returns {key: id} for records that went through."""
    if not items:
        return {}
    payload = [{"attributes": {"type": obj}, **rec} for _, _, rec, _ in items]
    log.add_payload(step, obj, op, items, payload)
    ids = {}
    if not log.apply:
        for collection, key, rec, changes in items:
            ids[key] = rec.get("Id") or f"<baru: {key}>"
            log.add(step, collection, key, f"akan {op}", rec.get("Id", ""), changes)
        return ids
    check_uploads_enabled()   # the hold: nothing below writes unless uploads are switched on
    method = "POST" if op == "insert" else "PATCH"
    for i in range(0, len(payload), CHUNK):
        results = sf.restful("composite/sobjects", method=method,
                             json={"allOrNone": False, "records": payload[i:i + CHUNK]})
        for (collection, key, rec, changes), res in zip(items[i:i + CHUNK], results):
            if res.get("success"):
                ids[key] = res["id"]
                log.add(step, collection, key, op, res["id"], changes)
            else:
                errors = "; ".join(e.get("message", "") for e in res.get("errors", [])) or str(res)
                log.add(step, collection, key, "gagal", rec.get("Id", ""), changes, errors)
    return ids


def step_rows(templates, step):
    return [(collection, row) for collection, steps in templates.items()
            for row in steps[step].to_dict("records")]


def upsert(sf, step, obj, planned, log):
    """planned: (collection, key, data, existing or None, extra fields for insert). Returns {key: id}."""
    inserts, updates, ids = [], [], {}
    for collection, key, data, existing, extra in planned:
        if existing is None:
            inserts.append((collection, key, {**extra, **{k: v for k, v in data.items() if v is not None}}, ""))
            continue
        changes, text = diff(data, existing)
        if changes:
            updates.append((collection, key, {"Id": existing["Id"], **changes}, text))
        else:
            ids[key] = existing["Id"]
            log.add(step, collection, key, "sama", existing["Id"])
    ids.update(send(sf, obj, "insert", inserts, step, log))
    ids.update(send(sf, obj, "update", updates, step, log))
    return ids


def upload_products(sf, season, templates, log):
    """Step 1. Returns ({(collection, NAME): product key}, {product key: Product2 id})."""
    rows = step_rows(templates, "step1")
    fields = Fields(sf, "Product2", STEP1_COLUMNS, rows)
    log.notes += [f"Step 1: kolom {c} tidak ada di Product2, tidak dikirim" for c in fields.unknown]
    families = {row["FAMILY"] for _, row in rows}
    adopt = {f.lower() for f in season.adopt_families}

    keys = [f"{row['SKU__C']} | {row['FAMILY']}" for _, row in rows]
    build_dupes = {k for k, n in Counter(keys).items() if n > 1}
    by_sku = defaultdict(list)
    select = ", ".join(sorted(set(fields.api) | {"Id", "SKU__c", "Family"}))
    for r in query_in(sf, f"SELECT {select} FROM Product2 WHERE SKU__c IN ({{values}})",
                      [row["SKU__C"] for _, row in rows], SKU_CHUNK):
        by_sku[r["SKU__c"]].append(r)

    names, planned, adopted_by = {}, [], {}
    for (collection, row), key in zip(rows, keys):
        names[(collection, row["NAME"])] = key
        if key in build_dupes:
            log.add("step1", collection, key, "dilewati (SKU + Family dobel di IM)")
            continue
        matches = by_sku.get(row["SKU__C"], [])
        exact = [r for r in matches if r["Family"] == row["FAMILY"]]
        adoptable = [r for r in matches if (r["Family"] or "").lower() in adopt]
        foreign = [r for r in matches if r["Family"] not in families and (r["Family"] or "").lower() not in adopt]
        target = None
        if len(exact) > 1 or (not exact and len(adoptable) > 1):
            ids = ", ".join(r["Id"] for r in (exact if len(exact) > 1 else adoptable))
            log.add("step1", collection, key, "dilewati (dobel di Salesforce)", ids)
            continue
        if exact:
            target = exact[0]
        elif adoptable:
            target = adoptable[0]
            if target["Id"] in adopted_by:
                log.add("step1", collection, key, f"dilewati (sudah diambil alih oleh {adopted_by[target['Id']]})",
                        target["Id"])
                continue
            adopted_by[target["Id"]] = key
        elif foreign:
            others = ", ".join(f"{r['Family']} ({r['Id']})" for r in foreign)
            log.add("step1", collection, key, f"dilewati (SKU sudah ada di Family lain: {others})")
            continue
        if bad := fields.too_big(row):
            log.add("step1", collection, key, f"dilewati (angka di luar batas field: {'; '.join(bad)})")
            continue
        planned.append((collection, key, fields.data(row), target, {}))
    log.notes += fields.notes("Step 1")
    return names, upsert(sf, "step1", "Product2", planned, log)


def upload_prices(sf, season, templates, names, product_ids, pricebook_ids, log):
    """Steps 2 and 3. Prices go to a product only after its standard price is in place."""
    rows2, rows3 = step_rows(templates, "step2"), step_rows(templates, "step3")
    fields = Fields(sf, "PricebookEntry", PRICEBOOK_COLUMNS, rows2 + rows3)
    real = [i for i in product_ids.values() if not i.startswith("<")]
    existing = defaultdict(list)
    select = ", ".join(sorted(set(fields.api) | {"Id", "Product2Id", "Pricebook2Id"}))
    for r in query_in(sf, f"SELECT {select} FROM PricebookEntry WHERE Product2Id IN ({{values}})", real):
        existing[(r["Product2Id"], r["Pricebook2Id"])].append(r)

    standard_id = season.pricebooks["standard_id"]
    with_standard = set()
    for step, rows in (("step2", rows2), ("step3", rows3)):
        planned, product_of = [], {}
        standard = step == "step2"   # set before the rows: a step may have no rows
        for collection, row in rows:
            pkey = names.get((collection, row["NAME"]))
            book = "Standard" if standard else row["PRICEBOOK2ID"]
            key = f"{pkey or row['NAME']} | {book}"
            book_id = standard_id if standard else pricebook_ids.get(book)
            prod_id = product_ids.get(pkey)
            if prod_id is None:
                log.add(step, collection, key, "dilewati (produk tidak ada di Step 1)")
            elif not standard and pkey not in with_standard:
                log.add(step, collection, key, "dilewati (harga standard tidak ada)")
            elif book_id is None:
                log.add(step, collection, key, f"dilewati (pricebook {book} tidak ada)")
            elif len(existing.get((prod_id, book_id), [])) > 1:
                log.add(step, collection, key, "dilewati (harga dobel di Salesforce)")
            elif bad := fields.too_big(row):
                log.add(step, collection, key, f"dilewati (angka di luar batas field: {'; '.join(bad)})")
            else:
                found = existing.get((prod_id, book_id), [None])[0]
                product_of[key] = pkey
                planned.append((collection, key, fields.data(row), found,
                                {"Pricebook2Id": book_id, "Product2Id": prod_id}))
        done = upsert(sf, step, "PricebookEntry", planned, log)
        if standard:
            with_standard = {product_of[k] for k in done}


def upload_details(sf, templates, names, product_ids, log):
    """Step 4: update the Additional Product Info linked to each product, or create it."""
    rows = step_rows(templates, "step4")
    # The BOM slots the build has are its own: an empty one means none, so it is sent to clear an old value.
    present = {c for _, row in rows for c in row}
    bom = [c for c in STEP4_ALL_COLUMNS if c in present and BOM_COLUMN.fullmatch(c)]
    fields = Fields(sf, APD_OBJECT, STEP4_ALL_COLUMNS, rows, always=bom)
    log.notes += [f"Step 4: kolom {c} tidak ada di {APD_OBJECT}, tidak dikirim" for c in fields.unknown]
    real = [i for i in product_ids.values() if not i.startswith("<")]
    existing = defaultdict(list)
    select = ", ".join(sorted(set(fields.api) | {"Id", REFERENCE_FIELD}))
    for r in query_in(sf, f"SELECT {select} FROM {APD_OBJECT} WHERE {REFERENCE_FIELD} IN ({{values}})", real):
        existing[r[REFERENCE_FIELD]].append(r)

    planned = []
    for collection, row in rows:
        pkey = names.get((collection, row["NAME"]))
        prod_id = product_ids.get(pkey)
        key = pkey or row["NAME"]
        if prod_id is None:
            log.add("step4", collection, key, "dilewati (produk tidak ada di Step 1)")
        elif len(existing.get(prod_id, [])) > 1:
            log.add("step4", collection, key, "dilewati (Additional Product Info dobel di Salesforce)")
        elif bad := fields.too_big(row):
            log.add("step4", collection, key, f"dilewati (angka di luar batas field: {'; '.join(bad)})")
        else:
            planned.append((collection, key, fields.data(row), existing.get(prod_id, [None])[0],
                            {REFERENCE_FIELD: prod_id}))
    log.notes += fields.notes("Step 4")
    upsert(sf, "step4", APD_OBJECT, planned, log)


def upload(sf, season, templates, pricebook_ids, apply=False, on_step=None, log=None):
    """on_step(label) is called before each stage so a caller (the dashboard) can show progress.

    ``log`` (an UploadLog) lets the caller hold on to the log: it keeps what was sent so far even when this raises."""
    if apply:
        check_uploads_enabled()   # the hold, before a single query: an apply run must not even start
    report = on_step or (lambda label: None)
    log = UploadLog(apply) if log is None else log
    report("1 Product2")
    names, product_ids = upload_products(sf, season, templates, log)
    report("2+3 Harga")
    upload_prices(sf, season, templates, names, product_ids, pricebook_ids, log)
    report("4 Additional Product Info")
    upload_details(sf, templates, names, product_ids, log)
    return log
