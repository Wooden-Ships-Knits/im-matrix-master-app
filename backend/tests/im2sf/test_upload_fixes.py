"""Spec §10: picklist values in another case, and numbers that do not fit their field."""
from im2sf.upload import APD_OBJECT, upload
from test_upload import BOOKS, DESCRIBE, SEASON, FakeSF, existing_tables, f, templates


def picklist(name, values):
    return dict(f(name, "picklist"), picklistValues=[{"value": v, "active": True} for v in values])


def with_apd(*fields):
    return {**DESCRIBE, APD_OBJECT: DESCRIBE[APD_OBJECT] + list(fields)}


def step4_actions(log):
    return [r["AKSI"] for r in log.rows if r["STEP"].startswith("4")]


def test_a_picklist_value_in_another_case_is_not_an_update():
    # Salesforce keeps 'Machine Knit'; the IM writes 'MACHINE KNIT'. Every re-run PATCHed ~3,000 APD records.
    t = templates()
    t["ESSENTIALS"]["step4"]["CONSTRUCTION__C"] = "MACHINE KNIT"
    tables = existing_tables()
    tables[APD_OBJECT][0]["Construction__c"] = "Machine Knit"
    sf = FakeSF(tables, describe=with_apd(picklist("Construction__c", ["Machine Knit", "Hand Knit"])))
    log = upload(sf, SEASON, t, BOOKS, apply=False)
    assert step4_actions(log) == ["sama"]


def test_a_new_record_gets_the_picklist_spelling():
    t = templates()
    t["ESSENTIALS"]["step4"]["CONSTRUCTION__C"] = "MACHINE KNIT"
    sf = FakeSF(describe=with_apd(picklist("Construction__c", ["Machine Knit"])))
    upload(sf, SEASON, t, BOOKS, apply=True)
    assert [w[2]["Construction__c"] for w in sf.writes if w[1] == APD_OBJECT] == ["Machine Knit"]


def test_a_value_the_picklist_does_not_have_is_sent_as_written():
    t = templates()
    t["ESSENTIALS"]["step4"]["CONSTRUCTION__C"] = "LOOM"
    sf = FakeSF(describe=with_apd(picklist("Construction__c", ["Machine Knit"])))
    upload(sf, SEASON, t, BOOKS, apply=True)
    assert [w[2]["Construction__c"] for w in sf.writes if w[1] == APD_OBJECT] == ["LOOM"]


def test_a_number_too_big_for_its_field_is_skipped_in_the_dry_run():
    # The sandbox trial lost 24 APD rows: Packing Volume 1.34855248686517E10 did not fit its field.
    t = templates()
    t["ESSENTIALS"]["step4"]["PACKING_VOLUME__C"] = 1.34855248686517e10
    sf = FakeSF(describe=with_apd(dict(f("Packing_Volume__c", "double", 2), precision=12)))
    log = upload(sf, SEASON, t, BOOKS, apply=False)
    [action] = step4_actions(log)
    assert action.startswith("dilewati (angka di luar batas field") and "Packing_Volume__c" in action
    assert [r["AKSI"] for r in log.rows if r["STEP"].startswith("1")] == ["akan insert"]   # the product still goes


def test_a_number_that_fits_is_sent():
    t = templates()
    t["ESSENTIALS"]["step4"]["PACKING_VOLUME__C"] = 1.34855248686517e8
    sf = FakeSF(describe=with_apd(dict(f("Packing_Volume__c", "double", 2), precision=12)))
    log = upload(sf, SEASON, t, BOOKS, apply=False)
    assert step4_actions(log) == ["akan insert"]


def test_a_price_too_big_for_its_field_is_skipped():
    describe = {**DESCRIBE, "PricebookEntry": [dict(x, precision=8) if x["name"] == "UnitPrice" else x
                                               for x in DESCRIBE["PricebookEntry"]]}
    log = upload(FakeSF(describe=describe), SEASON, templates(price=12345678), BOOKS, apply=False)
    prices = [r["AKSI"] for r in log.rows if r["STEP"][0] in "23"]
    assert prices[0].startswith("dilewati (angka di luar batas field: UnitPrice=")
