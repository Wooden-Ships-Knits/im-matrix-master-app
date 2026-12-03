"""Tests for the upload stage against a fake Salesforce (no connection)."""
import dataclasses
import re

import pytest
from openpyxl.utils.exceptions import IllegalCharacterError

from im2sf.season import load_season
from im2sf.templates import PRICEBOOK_COLUMNS, STEP1_COLUMNS, STEP4_COLUMNS, frame
from im2sf.upload import APD_OBJECT, REFERENCE_FIELD, upload

SEASON = load_season("F27")
STANDARD = SEASON.pricebooks["standard_id"]
BOOKS = {"F27 - Essentials": "01sESS", "F27 Wholesale": "01sWHL"}
NAME = "ALIANA CARDI-BLACK-X/S"
SKU = "K59C2W105-BLACK-X/S"
FAMILY = "F27 - ESSENTIALS"


def f(name, ftype="string", scale=0, createable=True):
    return {"name": name, "type": ftype, "scale": scale, "createable": createable, "updateable": createable}


DESCRIBE = {
    "Product2": [f("Id", "id", createable=False), f("Name"), f("ProductCode"), f("Description"),
                 f("IsActive", "boolean"), f("Family"), f("Style__c"), f("SKU__c"), f("Shopify__c"),
                 f("FinishingCategory__c"), f("IsDeleted", "boolean", createable=False)],
    "PricebookEntry": [f("Pricebook2Id"), f("Product2Id"), f("UnitPrice", "currency", 2),
                       f("IsActive", "boolean"), f("Name", createable=False)],
    APD_OBJECT: [f("Name"), f(REFERENCE_FIELD), f("Color__c"), f("Size__c"), f("Bom1Qty__c", "double", 9)],
}


class FakeSF:
    def __init__(self, tables=None, fail=(), describe=None):
        self.describe_map = describe or DESCRIBE
        self.tables = {obj: list(rows) for obj, rows in (tables or {}).items()}
        self.fail = set(fail)
        self.writes = []
        self.counter = 0

    def __getattr__(self, obj):
        if obj.startswith("__") or obj == "describe_map":
            raise AttributeError(obj)
        fields = self.describe_map[obj]
        return type("Obj", (), {"describe": staticmethod(lambda: {"fields": fields})})()

    def query_all(self, soql):
        obj = re.search(r"FROM (\w+)", soql).group(1)
        return {"records": [dict(r, attributes={}) for r in self.tables.get(obj, [])]}

    def restful(self, path, method, json):
        results = []
        for rec in json["records"]:
            obj = rec["attributes"]["type"]
            data = {k: v for k, v in rec.items() if k != "attributes"}
            self.writes.append((method, obj, data))
            if data.get("Name") in self.fail or data.get("UnitPrice") == -1:
                results.append({"success": False, "errors": [{"message": "ditolak"}]})
            elif method == "POST":
                self.counter += 1
                new_id = f"NEW{self.counter}"
                self.tables.setdefault(obj, []).append({"Id": new_id, **data})
                results.append({"success": True, "id": new_id})
            else:
                for row in self.tables.get(obj, []):
                    if row["Id"] == data["Id"]:
                        row.update(data)
                results.append({"success": True, "id": data["Id"]})
        return results


def templates(price=72, status="000+Shopify"):
    step1 = {"NAME": NAME, "PRODUCTCODE": "K59C2W105", "DESCRIPTION": status, "ISACTIVE": True,
             "FAMILY": FAMILY, "ISDELETED": False, "STYLE__C": "ALIANA CARDI", "SKU__C": SKU,
             "SHOPIFY__C": "Y", "FINISHINGCATEGORY__C": None}
    price_row = {"UnitPrice": price, "ISSTANDARD": False, "ISACTIVE": True, "NAME": NAME}
    step4 = {"NAME": NAME, "COLOR__C": "BLACK", "SIZE__C": "X/S", "BOM1QTY__C": 0.2650402481234}
    return {"ESSENTIALS": {
        "step1": frame([step1], STEP1_COLUMNS),
        "step2": frame([{**price_row, "PRICEBOOK2ID": STANDARD}], PRICEBOOK_COLUMNS),
        "step3": frame([{**price_row, "PRICEBOOK2ID": "F27 - Essentials"},
                        {**price_row, "PRICEBOOK2ID": "F27 Wholesale"}], PRICEBOOK_COLUMNS),
        "step4": frame([step4], STEP4_COLUMNS),
    }}


def existing_tables(price=72.0, family=FAMILY):
    product = {"Id": "01tA", "Name": NAME, "ProductCode": "K59C2W105", "Description": "000+Shopify",
               "IsActive": True, "Family": family, "Style__c": "ALIANA CARDI", "SKU__c": SKU,
               "Shopify__c": "Y", "FinishingCategory__c": None}
    entries = [{"Id": f"01u{book}", "Product2Id": "01tA", "Pricebook2Id": book, "UnitPrice": price,
                "IsActive": True} for book in (STANDARD, "01sESS", "01sWHL")]
    detail = {"Id": "a0AA", REFERENCE_FIELD: "01tA", "Name": NAME, "Color__c": "BLACK", "Size__c": "X/S",
              "Bom1Qty__c": 0.265040248}
    return {"Product2": [product], "PricebookEntry": entries, APD_OBJECT: [detail]}


def actions(log):
    return [(r["STEP"][0], r["AKSI"]) for r in log.rows]


def test_dry_run_plans_every_step_and_writes_nothing():
    sf = FakeSF()
    log = upload(sf, SEASON, templates(), BOOKS, apply=False)
    assert sf.writes == []
    assert actions(log) == [("1", "akan insert"), ("2", "akan insert"), ("3", "akan insert"),
                            ("3", "akan insert"), ("4", "akan insert")]
    price = log.payloads["step2"]["insert"][0]["record"]
    assert price["Product2Id"] == f"<baru: {SKU} | {FAMILY}>" and price["Pricebook2Id"] == STANDARD


def test_apply_inserts_in_order_with_ids_from_earlier_steps():
    sf = FakeSF()
    log = upload(sf, SEASON, templates(), BOOKS, apply=True)
    objs = [obj for _, obj, _ in sf.writes]
    assert objs == ["Product2", "PricebookEntry", "PricebookEntry", "PricebookEntry", APD_OBJECT]
    product = sf.writes[0][2]
    assert "IsDeleted" not in product and "FinishingCategory__c" not in product  # system field, empty column
    assert {w[2]["Pricebook2Id"] for w in sf.writes[1:4]} == {STANDARD, "01sESS", "01sWHL"}
    assert all(w[2]["Product2Id"] == "NEW1" for w in sf.writes[1:4])
    assert sf.writes[4][2][REFERENCE_FIELD] == "NEW1"
    assert log.failed == 0


def test_second_run_without_changes_writes_nothing():
    sf = FakeSF(existing_tables())
    log = upload(sf, SEASON, templates(), BOOKS, apply=True)
    assert sf.writes == []
    assert {a for _, a in actions(log)} == {"sama"}


def test_one_price_change_is_one_update_per_pricebook():
    sf = FakeSF(existing_tables(price=70.0))
    log = upload(sf, SEASON, templates(price=72), BOOKS, apply=True)
    assert [(m, o, d) for m, o, d in sf.writes] == [
        ("PATCH", "PricebookEntry", {"Id": f"01u{book}", "UnitPrice": 72}) for book in (STANDARD, "01sESS", "01sWHL")]
    assert "UnitPrice: 70.0 → 72" in next(r["PERUBAHAN"] for r in log.rows if r["AKSI"] == "update")


def test_existing_detail_record_is_updated_not_duplicated():
    tables = existing_tables()
    tables[APD_OBJECT][0]["Color__c"] = "OLD"
    sf = FakeSF(tables)
    upload(sf, SEASON, templates(), BOOKS, apply=True)
    assert sf.writes == [("PATCH", APD_OBJECT, {"Id": "a0AA", "Color__c": "BLACK"})]


def test_photoshoot_product_is_skipped_unless_adopted():
    not_adopting = dataclasses.replace(SEASON, adopt_families=[])
    sf = FakeSF(existing_tables(family="F27"))
    log = upload(sf, not_adopting, templates(), BOOKS, apply=True)
    assert sf.writes == []
    assert log.rows[0]["AKSI"].startswith("dilewati (SKU sudah ada di Family lain: F27")
    assert all(r["AKSI"].startswith("dilewati") for r in log.rows)

    # Released style: the photoshoot record (same id, barcode) becomes the collection product.
    adopting = dataclasses.replace(SEASON, adopt_families=["F27"])
    tables = existing_tables(family="F27")
    tables["Product2"].append({"Id": "01tC", "SKU__c": "K59NOTRELEASED-S/M", "Family": "F27",
                               "Description": "SAMPLE PHOTOSHOOT"})
    sf = FakeSF(tables)
    upload(sf, adopting, templates(), BOOKS, apply=True)
    assert sf.writes == [("PATCH", "Product2", {"Id": "01tA", "Family": FAMILY})]  # 01tC untouched


def test_failed_product_stops_its_later_steps():
    sf = FakeSF(fail={NAME})
    log = upload(sf, SEASON, templates(), BOOKS, apply=True)
    assert [obj for _, obj, _ in sf.writes] == ["Product2"]
    assert actions(log)[0] == ("1", "gagal")
    assert all(a.startswith("dilewati") for _, a in actions(log)[1:])


def test_failed_standard_price_stops_other_prices():
    sf = FakeSF()
    log = upload(sf, SEASON, templates(price=-1), BOOKS, apply=True)
    steps = actions(log)
    assert ("2", "gagal") in steps
    assert [a for s, a in steps if s == "3"] == ["dilewati (harga standard tidak ada)"] * 2
    assert ("4", "insert") in steps  # Additional Product Info only needs the product



def test_text_longer_than_the_field_is_cut_like_earlier_uploads():
    describe = dict(DESCRIBE, Product2=[dict(x, length=10) if x["name"] == "Style__c" else x
                                        for x in DESCRIBE["Product2"]])
    sf = FakeSF(describe=describe)
    log = upload(sf, SEASON, templates(), BOOKS, apply=True)
    assert sf.writes[0][2]["Style__c"] == "ALIANA CAR"
    assert any("Style__c dipotong ke 10 karakter" in n for n in log.notes)


def test_log_save_prefix_keeps_dry_run_and_upload_files_apart(tmp_path):
    log = upload(FakeSF(), SEASON, templates(), BOOKS, apply=False)
    path = log.save(tmp_path, prefix="dryrun_")
    assert path.name == "dryrun_upload_log.xlsx"
    assert (tmp_path / "dryrun_payload_step1.json").exists()
    assert not (tmp_path / "upload_log.xlsx").exists()


def test_payloads_are_saved_even_when_the_xlsx_cannot_be_written(tmp_path):
    log = upload(FakeSF(), SEASON, templates(), BOOKS, apply=False)
    log.add("step1", "Fall", "X | F27", "gagal", error="Salesforce said \x01 (control character)")
    with pytest.raises(IllegalCharacterError):
        log.save(tmp_path)
    assert (tmp_path / "payload_step1.json").exists()   # the record of what was planned survives


def test_upload_reports_each_step_to_the_callback():
    seen = []
    upload(FakeSF(), SEASON, templates(), BOOKS, apply=False, on_step=seen.append)
    assert seen == ["1 Product2", "2+3 Harga", "4 Additional Product Info"]


def test_sample_with_the_same_name_gets_its_own_product_and_prices():
    # Build keeps samples in their own group ("ESSENTIALS SAMPLE") because they share the product's NAME.
    t = templates()
    sample = {step: df.copy() for step, df in t["ESSENTIALS"].items()}
    sample["step1"].loc[0, "SKU__C"] = SKU + "-S"
    sample["step1"].loc[0, "DESCRIPTION"] = "SAMPLE"
    t["ESSENTIALS SAMPLE"] = sample
    sf = FakeSF()
    log = upload(sf, SEASON, t, BOOKS, apply=True)
    assert [w[2]["SKU__c"] for w in sf.writes if w[1] == "Product2"] == [SKU, SKU + "-S"]
    prices = [w[2]["Product2Id"] for w in sf.writes if w[1] == "PricebookEntry"]
    assert sorted(prices) == ["NEW1"] * 3 + ["NEW2"] * 3
    assert sorted(w[2][REFERENCE_FIELD] for w in sf.writes if w[1] == APD_OBJECT) == ["NEW1", "NEW2"]
    assert log.failed == 0


def test_a_bom_column_empty_in_every_row_still_clears_salesforce():
    # 19 Nov 2026: a BOM slot empty in every row of the batch was not sent at all, so an old 0 stayed in
    # Salesforce (swatches, BOM20–32). BOM names and quantities are now always sent; other empty columns are not.
    describe = {**DESCRIBE, APD_OBJECT: DESCRIBE[APD_OBJECT] + [f("Bom2__c"), f("Bom2Qty__c", "double", 6),
                                                                f("LT_HK__c", "double", 2)]}
    tables = existing_tables()
    tables[APD_OBJECT][0].update({"Bom2__c": "XBP 729", "Bom2Qty__c": 0.0, "LT_HK__c": 5.0})
    sf = FakeSF(tables, describe=describe)
    upload(sf, SEASON, templates(), BOOKS, apply=True)
    apd = [w[2] for w in sf.writes if w[1] == APD_OBJECT]
    assert len(apd) == 1 and apd[0]["Bom2Qty__c"] is None and apd[0]["Bom2__c"] is None
    assert "LT_HK__c" not in apd[0]   # a column the build leaves empty everywhere is still not touched
