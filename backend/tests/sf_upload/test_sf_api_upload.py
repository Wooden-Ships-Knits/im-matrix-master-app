"""/api/sf: the upload (spec §5) and the hold's API layer (spec §6 layer 1, §11)."""
from im2sf import batch as B
from test_im2sf_build import product, sample_rows, status, write_im

from app import im2sf_worker as W
from app import sf_jobs

OFF = {"error": "Uploads to Salesforce are switched off", "code": "uploads_off"}


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def test_uploads_off_the_api_refuses_before_anything_else(store, operator, make_batch):
    d = make_batch(0)
    r = operator.post(f"{url(d)}/upload", json={"part": "main", "confirm": True})
    assert (r.status_code, r.json()) == (403, OFF)
    assert operator.post(f"{url(d)}/upload", json={"part": "selected", "keys": ["x"], "confirm": True}).json() == OFF
    assert operator.post(f"{url(d)}/upload").json() == OFF   # no body
    assert operator.post("/api/sf/S28/batches/2026-01-02_100000/upload", json={}).json() == OFF
    assert sf_jobs.for_season("F27") == [] and store.sf.writes == []
    assert B.read_meta(d)["status"] == B.SIAP


def test_with_uploads_on_upload_all_is_checked_queued_and_run(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)
    u = f"{url(d)}/upload"
    assert operator.post(u, json={"part": "main"}).status_code == 422   # not confirmed
    assert operator.post(u, json={"part": "all", "confirm": True}).status_code == 422
    assert operator.post(u, json={"part": "main", "keys": ["x"], "confirm": True}).status_code == 422
    r = operator.post(u, json={"part": "main", "confirm": True})
    assert r.status_code == 202 and (r.json()["job"]["kind"], r.json()["job"]["part"]) == ("upload", "main")
    assert operator.post(u, json={"part": "main", "confirm": True}).json()["code"] == "job_running"
    assert W.run_once()["status"] == "done"
    meta = B.read_meta(d)
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["by"] == "operator" and store.sf.writes
    again = operator.post(u, json={"part": "main", "confirm": True})
    assert again.status_code == 409 and "diupload" in again.json()["error"]


def test_selected_products_are_previewed_and_uploaded_without_the_held_ones(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "X/S", "BLACK", number=105, price=99),
                status("ALIANA CARDI COTTON", "X/S", "BOTH WHS", number=105)]
    im = store.tmp / "held IM.xlsx"
    write_im(im, rows)
    d = make_batch(0, im=im)
    card = operator.get(url(d)).json()
    assert card["status"] == B.DITAHAN and not card["can_upload"] and card["can_upload_selected"]
    keys = operator.get(f"{url(d)}/keys", params={"q": "aliana"}).json()["keys"][:2]
    held = [r["_key"] for r in operator.get(f"{url(d)}/rows", params={"size": 500}).json()["items"] if r["_held"]]
    preview = operator.post(f"{url(d)}/selected-preview", json={"keys": keys + held}).json()
    assert preview == {"total": 3, "unknown": 0, "held": 1, "insert": 3, "update": 0, "uploaded": 0, "edits": 0}

    body = {"part": "selected", "keys": keys + held, "confirm": True}
    r = operator.post(f"{url(d)}/upload", json=body)
    assert r.status_code == 409 and "bermasalah berat" in r.json()["error"]
    r = operator.post(f"{url(d)}/upload", json={**body, "keys": keys})
    assert r.status_code == 202 and r.json()["job"]["params"] == {"keys": 2}
    assert W.run_once()["status"] == "done"
    flt = '{"UPLOAD": {"rules": [], "join": "and", "included": ["sudah"]}}'
    done = operator.get(f"{url(d)}/rows", params={"filters": flt}).json()["items"]
    assert sorted(r["_key"] for r in done) == sorted(keys) and all(r["_upload"]["by"] == "operator" for r in done)
    assert operator.post(f"{url(d)}/selected-preview", json={"keys": keys}).json()["uploaded"] == 2
    assert operator.get(url(d)).json()["status"] == B.DITAHAN   # choosing products does not change the batch
