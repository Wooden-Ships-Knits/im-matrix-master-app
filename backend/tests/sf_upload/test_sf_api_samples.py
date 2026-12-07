"""/api/sf, Release 2: the reps sample list, the tables by part, the sample preview and Upload samples (spec §3)."""
import json

from im2sf import batch as B
from test_im2sf_build import product, sample_rows, season_file, set_yarns, status, write_im

from app import im2sf_worker as W
from app import sf_jobs

BOO = ("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"])
ALIANA = ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])
BOO_SAMPLE = "K59Y2JW012-BLACK-S/M-S"
OFF = {"error": "Uploads to Salesforce are switched off", "code": "uploads_off"}


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def post_list(operator, name, data):
    return operator.post("/api/sf/F27/samples", files={"file": (name, data, "application/json")})


def list_json(colours):
    styles = {}
    for sheet, style, colorway, yarns in colours:
        item = styles.setdefault((sheet, style), {"style": style, "sheet": sheet, "color_above_black_line": []})
        item["color_above_black_line"].append({"colorway": colorway, "yarns": yarns})
    return json.dumps({"source": "F27 MATRIX MASTER", "styles": list(styles.values())}).encode()


def inserts(steps, step="1 Product2"):
    """New records of one step in a batch card's dry-run counts."""
    return sum(r["JUMLAH"] for r in steps if r["STEP"] == step and r["AKSI"] == "akan insert")


def two_groups(store, make_batch, samples, held=False):
    """A batch with a sample in FALL SAMPLE (BOO) and one in ESSENTIALS SAMPLE (ALIANA); ``held``: ALIANA's S/M
    product has a blocking finding (two prices for one NAME), which holds its sample and its group only."""
    samples([BOO, ALIANA])
    rows = sample_rows()
    if held:
        rows[:0] = [product("ALIANA CARDI COTTON", "S/M", "BLACK", number=105, price=99, whs="BOTH"),
                    status("ALIANA CARDI COTTON", "S/M", "BOTH WHS", number=105)]
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])
    im = store.tmp / "two.xlsx"
    write_im(im, rows)
    return make_batch(0, im=im)


def test_the_tables_keys_values_and_skipped_by_part(store, operator, make_batch, samples):
    samples()
    d = make_batch(0)
    both = operator.get(f"{url(d)}/rows", params={"size": 500}).json()
    main = operator.get(f"{url(d)}/rows", params={"size": 500, "part": "main"}).json()
    sample = operator.get(f"{url(d)}/rows", params={"size": 500, "part": "sample"}).json()
    assert (both["total"], main["total"], sample["total"]) == (17, 16, 1)
    assert [r["SKU__C"] for r in sample["items"]] == [BOO_SAMPLE]
    assert not any(r["_collection"].endswith(" SAMPLE") for r in main["items"])
    step3 = operator.get(f"{url(d)}/rows", params={"step": "step3", "part": "sample"}).json()
    assert step3["total"] == 2 and {r["_collection"] for r in step3["items"]} == {"FALL SAMPLE"}
    values = operator.get(f"{url(d)}/values", params={"column": "_collection", "part": "main"}).json()
    assert values["universe"] == ["ESSENTIALS", "FALL"]
    keys = operator.get(f"{url(d)}/keys", params={"part": "main"}).json()["keys"]
    assert len(keys) == 16 and sample["items"][0]["_key"] not in keys
    assert operator.get(f"{url(d)}/keys", params={"part": "sample"}).json()["keys"] == [sample["items"][0]["_key"]]
    assert operator.get(f"{url(d)}/skipped", params={"part": "sample"}).json()["total"] == 0
    for route in ("rows", "values?column=NAME&", "keys", "skipped"):
        path = f"{url(d)}/{route}" + ("" if "?" in route else "?")
        assert operator.get(f"{path}part=selected").status_code == 422, route


def test_the_sample_preview_and_the_card(store, operator, make_batch, samples, monkeypatch):
    d = two_groups(store, make_batch, samples, held=True)
    preview = operator.get(f"{url(d)}/sample-preview").json()
    assert (preview["total"], preview["held"]) == (2, 1)
    assert preview["held_list"] == [{"COLLECTION": "ESSENTIALS SAMPLE", "NAME": "ALIANA CARDI COTTON-BLACK-S/M",
                                     "KESALAHAN": "PRODUK_GANDA_BEDA_NILAI"}]
    assert [(g["collection"], g["total"], g["held"], g["insert"], g["status"]) for g in preview["collections"]] == [
        ("ESSENTIALS SAMPLE", 1, 1, 1, "belum"), ("FALL SAMPLE", 1, 0, 1, "belum")]
    card = operator.get(url(d)).json()
    assert card["status"] == B.DITAHAN and card["has_samples"]
    assert (card["sample"]["status"], card["sample"]["held"]) == ("belum", 1)   # FALL can still go
    assert not card["can_upload_sample"]   # uploads are off
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    card = operator.get(url(d)).json()
    assert card["can_upload_sample"] and not card["can_upload"]   # the samples go while the main products wait
    assert operator.get("/api/sf/F27/batches/2026-01-02_235959/sample-preview").status_code == 404


def test_a_sample_list_is_checked_then_a_job_stores_it_and_makes_the_batch_again(store, operator, make_batch):
    first = make_batch(0)
    card = operator.get(url(first)).json()
    assert (card["has_samples"], card["sample"]["status"], card["can_upload_sample"]) == (False, "belum", False)
    assert operator.get("/api/sf/F27/samples").json() == {"list": None}   # nothing is seeded
    assert post_list(operator, "raw.txt", list_json([BOO])).status_code == 422
    r = post_list(operator, "raw.json", b"{not json")
    assert r.status_code == 422 and r.json()["error"].startswith("Daftar sample tidak bisa dibaca")
    r = post_list(operator, "raw.json", list_json([]))
    assert (r.status_code, r.json()) == (422, {"error": "The sample list has no colours above the black line"})
    assert sf_jobs.for_season("F27") == [] and not any((store.root / ".uploads").iterdir())

    r = post_list(operator, "raw-23-Nov.json", list_json([BOO]))
    assert r.status_code == 202
    job, found = r.json()["job"], r.json()["list"]
    assert (job["kind"], job["part"], job["params"]["name"]) == ("sample_list", None, "raw-23-Nov.json")
    assert found == {"name": "raw-23-Nov.json", "colours": 1, "styles": 1}
    assert operator.get("/api/sf/F27/samples").json() == {"list": None}   # stored by the job, not yet
    again = post_list(operator, "raw.json", list_json([BOO]))
    assert again.status_code == 409 and again.json()["code"] == "job_running"
    assert operator.post("/api/sf/F27/rebuild").json()["code"] == "job_running"

    done = W.run_once()
    assert (done["status"], done["error"]) == ("done", None) and done["batch_id"] != first.name
    used = operator.get("/api/sf/F27/samples").json()["list"]
    assert (used["name"], used["by"], used["colours"], used["styles"]) == ("raw-23-Nov.json", "operator", 1, 1)
    card = operator.get("/api/sf/F27/batches/latest").json()
    assert (card["id"], card["has_samples"], card["dry_run_sample"]["insert"]) == (done["batch_id"], True, 1)
    assert (card["products"], card["dry_run"]["insert"]) == (17, 16)
    # each part's confirm counts its own rows: Upload all sends no sample
    assert (inserts(card["dry_run_steps"]), inserts(card["dry_run_steps_sample"])) == (16, 1)
    assert not any((store.root / ".uploads").iterdir()) and store.sf.writes == []


def test_swatches_have_no_sample_list(store, operator):
    folder = store.tmp / "swatch"
    folder.mkdir()
    season_file(folder, season="F27 SWATCH", kind="swatch").rename(store.tmp / "seasons" / "F27-SWATCH.json")
    r = operator.post("/api/sf/F27-SWATCH/samples", files={"file": ("raw.json", list_json([BOO]), "application/json")})
    assert (r.status_code, r.json()) == (409, {"error": "F27 SWATCH has no reps samples"})
    assert operator.get("/api/sf/F27-SWATCH/samples").json() == {"list": None}
    assert sf_jobs.for_season("F27-SWATCH") == []


def test_uploads_off_upload_samples_is_refused_first(store, operator, make_batch, samples):
    samples()
    d = make_batch(0)
    r = operator.post(f"{url(d)}/upload", json={"part": "sample", "collections": ["FALL"], "confirm": True})
    assert (r.status_code, r.json()) == (403, OFF)
    assert sf_jobs.for_season("F27") == [] and store.sf.writes == []


def test_upload_samples_per_group_as_a_job(store, operator, make_batch, samples, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = two_groups(store, make_batch, samples, held=True)
    u = f"{url(d)}/upload"
    assert operator.post(u, json={"part": "main", "collections": ["FALL"], "confirm": True}).status_code == 422
    assert operator.post(u, json={"part": "sample", "keys": ["x"], "confirm": True}).status_code == 422
    held = operator.post(u, json={"part": "sample", "confirm": True})   # every group: ESSENTIALS is held
    assert held.status_code == 409 and held.json()["error"].startswith("Reps sample ditahan: 1 sample")
    r = operator.post(u, json={"part": "sample", "collections": ["ESSENTIALS"], "confirm": True})
    assert r.status_code == 409 and "ESSENTIALS SAMPLE" in r.json()["error"]
    r = operator.post(u, json={"part": "sample", "collections": ["fall"], "confirm": True})
    assert r.status_code == 202
    job = r.json()["job"]
    assert (job["kind"], job["part"], job["params"]) == ("upload", "sample", {"collections": ["FALL SAMPLE"]})
    done = W.run_once()
    assert (done["status"], done["error"], done["progress"]) == ("done", None, {"phase": "uploading"})
    meta = B.read_meta(d)
    assert meta["status"] == B.DITAHAN and meta["sample"]["collections"]["FALL SAMPLE"]["status"] == B.DIUPLOAD
    skus = [w[2].get("SKU__c") for w in store.sf.writes if w[1] == "Product2" and w[0] == "POST"]
    assert skus == [BOO_SAMPLE]   # the sample of FALL, and nothing else
    attempt = operator.get(url(d)).json()["attempts"][-1]
    assert (attempt["part"], attempt["files"], attempt["collections"], attempt["by"]) == (
        "sample", "upload_sample_1", ["FALL SAMPLE"], "operator")
    preview = operator.get(f"{url(d)}/sample-preview").json()
    assert [g["status"] for g in preview["collections"]] == ["belum", "diupload"]
    flt = '{"UPLOAD": {"rules": [], "join": "and", "included": ["sudah"]}}'
    sent = operator.get(f"{url(d)}/rows", params={"part": "sample", "filters": flt}).json()["items"]
    assert [r["SKU__C"] for r in sent] == [BOO_SAMPLE]


def test_a_running_sample_upload_shows_its_step(store, operator, make_batch, samples):
    samples()
    d = make_batch(0)
    meta = B.read_meta(d)
    meta["sample"] = {**meta["sample"], "status": B.SEDANG, "upload": {"attempt": 1, "step": "2 Harga standard"}}
    B.write_meta(d, meta)
    job = sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="sample", params={"collections": ["FALL SAMPLE"]})
    sf_jobs.claim()
    seen = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert (seen["status"], seen["step"], seen["params"]) == ("running", "2 Harga standard",
                                                              {"collections": ["FALL SAMPLE"]})


def test_upload_selected_takes_main_products_only(store, operator, make_batch, samples, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    samples()
    d = make_batch(0)
    sample_key = operator.get(f"{url(d)}/rows", params={"part": "sample"}).json()["items"][0]["_key"]
    main_key = operator.get(f"{url(d)}/rows", params={"part": "main"}).json()["items"][0]["_key"]
    r = operator.post(f"{url(d)}/upload", json={"part": "selected", "keys": [main_key, sample_key], "confirm": True})
    assert (r.status_code, r.json()) == (422, {"error": "Reps samples go with Upload samples, not Upload selected"})
    assert operator.post(f"{url(d)}/upload", json={"part": "selected", "keys": [main_key],
                                                   "confirm": True}).status_code == 202
    assert sf_jobs.for_season("F27")[0]["params"] == {"keys": [main_key]}


def test_a_batch_without_samples_has_none_to_upload(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)   # no sample list
    card = operator.get(url(d)).json()
    assert (card["has_samples"], card["can_upload_sample"], card["can_upload"]) == (False, False, True)
    assert operator.get(f"{url(d)}/sample-preview").json()["total"] == 0
    r = operator.post(f"{url(d)}/upload", json={"part": "sample", "confirm": True})
    assert (r.status_code, r.json()) == (409, {"error": "This batch has no reps samples"})
    assert sf_jobs.for_season("F27") == []
