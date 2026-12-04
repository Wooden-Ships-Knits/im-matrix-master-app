"""/api/sf: IM upload, Process again, Retry dry-run as jobs; one job per season (spec §4.3, §5, §9)."""
from im2sf import batch as B
from im2sf import salesforce as S

from app import im2sf_worker as W
from app import sf_jobs
from app.settings import settings


def post_im(operator, name, data):
    return operator.post("/api/sf/F27/im", files={"file": (name, data, "application/octet-stream")})


def test_an_uploaded_im_becomes_a_job_and_the_worker_makes_the_batch(store, operator):
    r = post_im(operator, "F27 IM MASTER.xlsx", store.im.read_bytes())
    assert r.status_code == 202
    job = r.json()["job"]
    assert (job["kind"], job["status"], job["requested_by"]) == ("create", "queued", "operator")
    assert operator.get(f"/api/sf/jobs/{job['id']}").json()["status"] == "queued"
    assert operator.get("/api/sf/F27/jobs").json()["active"]["id"] == job["id"]
    done = W.run_once()
    seen = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert (seen["status"], seen["batch_id"]) == ("done", done["batch_id"])
    card = operator.get("/api/sf/F27/batches/latest").json()
    assert (card["id"], card["im_name"], card["source"], card["created_by"]) == (
        done["batch_id"], "F27 IM MASTER.xlsx", "im", "operator")
    assert not any((store.root / ".uploads").iterdir())
    listed = operator.get("/api/sf/F27/jobs").json()
    assert [j["id"] for j in listed["jobs"]] == [job["id"]] and listed["active"] is None


def test_the_im_is_checked_before_anything_is_stored(store, operator, monkeypatch):
    assert post_im(operator, "IM.xls", b"PK\x03\x04data").status_code == 422
    r = post_im(operator, "IM.xlsx", b"not a workbook")
    assert r.status_code == 422 and r.json() == {"error": "This file is not an Excel workbook (.xlsx)"}
    assert post_im(operator, "IM.xlsx", b"").status_code == 422
    monkeypatch.setattr(settings, "im2sf_max_im_mb", 1)
    r = post_im(operator, "IM.xlsx", b"PK\x03\x04" + b"x" * (1024 * 1024))
    assert r.status_code == 422 and r.json() == {"error": "The IM is larger than 1 MB"}
    assert sf_jobs.for_season("F27") == [] and not any((store.root / ".uploads").iterdir())


def test_one_job_per_season_409_while_one_waits(store, operator, make_batch):
    make_batch(0)
    assert operator.post("/api/sf/F27/rebuild").status_code == 202
    for r in (operator.post("/api/sf/F27/rebuild"), post_im(operator, "IM.xlsx", store.im.read_bytes())):
        assert r.status_code == 409 and r.json() == {"error": "Another job is running", "code": "job_running"}
    assert not (store.root / ".uploads").exists()   # the refused IM was not kept
    assert W.run_once()["status"] == "done"
    assert operator.post("/api/sf/F27/rebuild").status_code == 202   # free again


def test_rebuild_without_an_im_asks_for_one(store, operator):
    r = operator.post("/api/sf/F27/rebuild")
    assert r.status_code == 409 and "upload one" in r.json()["error"]


def test_a_job_runs_then_fails_with_the_batch_message_and_retry_dry_run_repairs_it(store, operator, monkeypatch):
    def down(target):
        raise RuntimeError("Salesforce is down for maintenance")
    monkeypatch.setattr(S, "connect", down)
    job = post_im(operator, "F27 IM.xlsx", store.im.read_bytes()).json()["job"]
    seen, real = {}, B.create_batch

    def watched(*a, **k):
        seen["status"] = operator.get(f"/api/sf/jobs/{job['id']}").json()["status"]
        return real(*a, **k)
    monkeypatch.setattr(B, "create_batch", watched)
    W.run_once()
    assert seen["status"] == "running"
    failed = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert failed["status"] == "failed" and "down for maintenance" in failed["error"]
    batch_id = failed["batch_id"]
    card = operator.get(f"/api/sf/F27/batches/{batch_id}").json()
    assert card["dry_run_failed"] and "down for maintenance" in card["error"]

    monkeypatch.setattr(S, "connect", store.connect)
    r = operator.post(f"/api/sf/F27/batches/{batch_id}/retry-dry-run")
    assert r.status_code == 202 and r.json()["job"]["kind"] == "retry_dry_run"
    assert W.run_once()["status"] == "done"
    assert operator.get(f"/api/sf/F27/batches/{batch_id}").json()["status"] == B.SIAP
    again = operator.post(f"/api/sf/F27/batches/{batch_id}/retry-dry-run")
    assert again.status_code == 409   # nothing to retry any more


def test_a_job_whose_worker_died_is_interrupted_and_the_season_freed(store, operator, make_batch):
    make_batch(0)
    job = operator.post("/api/sf/F27/rebuild").json()["job"]
    sf_jobs.claim()   # the worker took it, and then PDM restarted
    W.recover()
    seen = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert (seen["status"], seen["error"]) == ("interrupted", W.INTERRUPTED)
    assert operator.post("/api/sf/F27/rebuild").status_code == 202


def test_unknown_job(store, operator):
    assert operator.get("/api/sf/jobs/999").status_code == 404
