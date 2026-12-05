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
