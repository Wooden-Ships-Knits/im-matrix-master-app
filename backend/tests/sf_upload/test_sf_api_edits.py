"""/api/sf: edits on the newest batch only, the edit log, and downloads that never serve the IM (spec §5, §11)."""
from im2sf import batch as B


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def first_key(operator, d):
    return operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 1}).json()["items"][0]["_key"]


def test_an_edit_shows_on_every_linked_cell_is_made_by_operator_and_can_be_reverted(store, operator, make_batch):
    d = make_batch(0)
    key = first_key(operator, d)
    r = operator.put(f"{url(d)}/edits", json={"step": "step2", "column": "UnitPrice", "key": key, "value": 65})
    assert r.status_code == 200 and r.json()["edit"]["by"] == "operator"
    edit_id = r.json()["edit"]["id"]
    step3 = operator.get(f"{url(d)}/rows", params={"step": "step3", "edited": True}).json()["items"]
    assert step3 and all(row["UnitPrice"] == 65 and "UnitPrice" in row["_edits"] for row in step3)
    bad = operator.put(f"{url(d)}/edits", json={"step": "step1", "column": "SKU__C", "key": key, "value": "X"})
    assert bad.status_code == 422 and bad.json()["error"]
    assert operator.get(f"{url(d)}/edits").json()["edits"][0]["id"] == edit_id
    assert operator.delete(f"{url(d)}/edits/{edit_id}").status_code == 200
    assert operator.get(f"{url(d)}/edits").json()["edits"] == []
    log = operator.get("/api/sf/F27/edit-log").json()["items"]
    assert [(e["action"], e["by"]) for e in log] == [("batal", "operator"), ("simpan", "operator")]
    assert operator.get("/api/sf/F27/edit-log", params={"sku": key.split(" | ")[0]}).json()["total"] == 2


def test_only_the_newest_batch_can_be_edited(store, operator, make_batch):
    old, new = make_batch(0), make_batch(1)
    body = {"step": "step1", "column": "NAME", "key": first_key(operator, old), "value": "A NEW NAME"}
    r = operator.put(f"{url(old)}/edits", json=body)
    assert r.status_code == 409 and "terbaru" in r.json()["error"]
    assert operator.put(f"{url(new)}/edits", json=body).status_code == 200


def test_downloads_serve_the_batch_files_and_never_the_stored_im(store, operator, make_batch):
    d = make_batch(0)
    report = operator.get(f"{url(d)}/files/laporan_validasi.xlsx")
    assert report.status_code == 200 and report.content[:4] == b"PK\x03\x04"
    step1 = next((d / "Step_1").glob("*.xlsx")).name
    assert operator.get(f"{url(d)}/files/Step_1/{step1}").status_code == 200
    assert operator.get(f"{url(d)}/edits.xlsx").content[:4] == b"PK\x03\x04"
    stored = B.read_meta(d)["input_file"]
    assert (d / stored).is_file()                                          # the IM is kept in the batch …
    assert operator.get(f"{url(d)}/files/{stored}").status_code == 404     # … and never served
    assert operator.get(f"{url(d)}/files/batch.json").status_code == 404
    assert operator.get(f"{url(d)}/files/missing.xlsx").status_code == 404
