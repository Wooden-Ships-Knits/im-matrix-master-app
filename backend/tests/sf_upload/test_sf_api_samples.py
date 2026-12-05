"""/api/sf, Release 2: the reps sample list, the tables by part, the sample preview and Upload samples (spec §3)."""
import json

from im2sf import batch as B
from test_build import product, sample_rows, season_file, set_yarns, status, write_im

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
