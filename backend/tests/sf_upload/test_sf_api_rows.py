"""/api/sf: the Step 1–4 tables, their filters, findings and skipped rows (spec §5)."""
import json

import pandas as pd
from test_im2sf_build import product, sample_rows, status, write_im


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def held_batch(store, make_batch):
    """The synthetic IM plus one bad product (ALIANA CARDI COTTON BLACK X/S twice, two prices): a held batch."""
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "X/S", "BLACK", number=105, price=99),
                status("ALIANA CARDI COTTON", "X/S", "BOTH WHS", number=105)]
    im = store.tmp / "held IM.xlsx"
    write_im(im, rows)
    return make_batch(0, im=im)


def test_rows_paging_search_and_editable_columns(store, operator, make_batch):
    d = make_batch(0)
    page = operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 5}).json()
    assert (page["total"], page["size"], len(page["items"])) == (16, 5, 5)
    assert page["columns"][0] == "UPLOAD" and {r["UPLOAD"] for r in page["items"]} == {"belum"}
    assert "SKU__C" not in page["editable"] and "NAME" in page["editable"] and "UPLOAD" not in page["editable"]
    found = operator.get(f"{url(d)}/rows", params={"step": "step1", "q": "aliana"}).json()
    assert found["total"] and all("ALIANA" in r["NAME"] for r in found["items"])
    assert operator.get(f"{url(d)}/rows", params={"size": 5000}).json()["size"] == 500
    assert operator.get(f"{url(d)}/rows", params={"step": "step9"}).status_code == 422


def test_column_filters_sort_and_value_lists(store, operator, make_batch):
    d = make_batch(0)
    everything = operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 500}).json()
    flt = {"NAME": {"rules": [{"condition": "contains", "term": "aliana"}], "join": "and", "included": None}}
    some = operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 500, "filters": json.dumps(flt)}).json()
    assert 0 < some["total"] < everything["total"] and all("ALIANA" in r["NAME"] for r in some["items"])
    one = some["items"][0]["NAME"]
    ticked = {"NAME": {"rules": [], "join": "and", "included": [one]}}
    assert operator.get(f"{url(d)}/rows", params={"filters": json.dumps(ticked)}).json()["total"] == 1
    prices = operator.get(f"{url(d)}/rows", params={"step": "step2", "size": 500, "sort": "UnitPrice:desc"}).json()
    assert prices["kinds"]["UnitPrice"] == "number"
    assert [r["UnitPrice"] for r in prices["items"]] == sorted((r["UnitPrice"] for r in prices["items"]), reverse=True)
    own = operator.get(f"{url(d)}/values", params={"column": "NAME", "filters": json.dumps(flt)}).json()
    assert one in own["values"] and own["values"] == own["universe"]   # a tick list ignores its own filter
    other = operator.get(f"{url(d)}/values", params={"column": "_collection", "filters": json.dumps(flt)}).json()
    assert (other["values"], other["universe"]) == (["ESSENTIALS"], ["ESSENTIALS", "FALL"])


def test_held_products_are_marked_and_left_out_of_select_all(store, operator, make_batch):
    d = held_batch(store, make_batch)
    page = operator.get(f"{url(d)}/rows", params={"size": 500}).json()
    assert {r["NAME"] for r in page["items"] if r["_held"]} == {"ALIANA CARDI COTTON-BLACK-X/S"}
    found = operator.get(f"{url(d)}/keys", params={"q": "aliana"}).json()
    names = {r["_key"]: r["NAME"] for r in
             operator.get(f"{url(d)}/rows", params={"q": "aliana", "size": 500}).json()["items"]}
    assert found["held"] == 1
    assert set(found["keys"]) == {k for k, n in names.items() if n != "ALIANA CARDI COTTON-BLACK-X/S"}
    step3 = operator.get(f"{url(d)}/keys", params={"step": "step3", "q": "aliana"}).json()
    assert sorted(step3["keys"]) == sorted(found["keys"])   # a product is listed once, whatever its rows


def test_findings_link_to_their_product_and_narrow_to_one_code(store, operator, make_batch):
    d = held_batch(store, make_batch)
    everything = operator.get(f"{url(d)}/issues", params={"size": 500}).json()
    blocking = [i for i in everything["items"] if i["JENIS"] == "BERAT" and i["NAME"]]
    assert blocking and blocking[0]["_key"]
    code = blocking[0]["KODE"]
    some = operator.get(f"{url(d)}/issues", params={"size": 500, "code": code}).json()
    assert {i["KODE"] for i in some["items"]} == {code} and some["counts"] == everything["counts"]
    flt = {"_key": {"rules": [], "join": "and", "included": [blocking[0]["_key"]]}}
    rows = operator.get(f"{url(d)}/rows", params={"filters": json.dumps(flt)}).json()["items"]
    assert [r["NAME"] for r in rows] == [blocking[0]["NAME"]]


def test_skipped_rows_of_the_dry_run(store, operator, make_batch):
    d = make_batch(0)
    log = pd.DataFrame([{"STEP": "1 Product2", "COLLECTION": "FALL", "KUNCI": "A | F", "AKSI": "dilewati (sama)"},
                        {"STEP": "1 Product2", "COLLECTION": "FALL", "KUNCI": "C | F", "AKSI": "akan insert"}])
    with pd.ExcelWriter(d / "dryrun_upload_log.xlsx") as writer:
        log.to_excel(writer, sheet_name="Log", index=False)
    skipped = operator.get(f"{url(d)}/skipped").json()
    assert skipped["total"] == 1 and skipped["items"][0]["KUNCI"] == "A | F"
