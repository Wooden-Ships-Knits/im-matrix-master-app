"""The worker (spec §4.3, §6 layer 2, §9): jobs run with the engine, against the fake org."""
import pytest

from im2sf import batch as B
from im2sf import salesforce as S

from app import im2sf_worker as W
from app import sf_jobs


def stage(store, upload):
    """The IM as the API leaves it for a create job: <season>/.uploads/<upload>/<name>."""
    folder = store.root / ".uploads" / upload
    folder.mkdir(parents=True)
    (folder / store.im.name).write_bytes(store.im.read_bytes())
    return folder


def test_a_create_job_makes_a_batch_from_the_staged_im(store):
    folder = stage(store, "u1")
    job = sf_jobs.enqueue("F27", "create", params={"upload": "u1", "im_name": store.im.name})
    done = W.run_once()
    assert (done["id"], done["status"], done["error"]) == (job["id"], "done", None)
    assert done["progress"] == {"phase": "building"}
    meta = B.read_meta(store.root / done["batch_id"])
    assert meta["status"] == B.SIAP and meta["source"] == "im" and meta["created_by"] == "operator"
    assert meta["input_file"] == "input - F27 IM.xlsx" and meta["target"] == "sandbox"
    assert not folder.exists()   # the batch keeps its own copy of the IM
    assert store.sf.writes == []
    assert W.run_once() is None   # nothing else waits


def test_a_failed_dry_run_fails_the_job_and_a_retry_job_repairs_the_batch(store, monkeypatch):
    def down(target):
        raise RuntimeError("Salesforce is down for maintenance")
    monkeypatch.setattr(S, "connect", down)
    stage(store, "u1")
    sf_jobs.enqueue("F27", "create", params={"upload": "u1", "im_name": store.im.name})
    failed = W.run_once()
    assert failed["status"] == "failed" and "down for maintenance" in failed["error"]
    d = store.root / failed["batch_id"]
    assert B.read_meta(d)["dry_run_failed"] and B.read_meta(d)["status"] == B.DITAHAN

    monkeypatch.setattr(S, "connect", store.connect)
    sf_jobs.enqueue("F27", "retry_dry_run", batch_id=d.name)
    retried = W.run_once()
    assert (retried["status"], retried["error"], retried["batch_id"]) == ("done", None, d.name)
    assert B.read_meta(d)["status"] == B.SIAP


def test_rebuild_makes_a_new_batch_from_the_im_kept_in_the_newest(store, make_batch):
    first = make_batch(0)
    sf_jobs.enqueue("F27", "rebuild", params={"upload": "u2", "from_batch": first.name, "im_name": store.im.name})
    done = W.run_once()
    assert done["status"] == "done" and done["batch_id"] != first.name
    meta = B.read_meta(store.root / done["batch_id"])
    assert meta["input_sha256"] == B.read_meta(first)["input_sha256"] and meta["source"] == "im"
    assert B.latest_batch(store.root).name == done["batch_id"]


def test_a_job_left_running_is_interrupted_and_its_batch_put_right(store, make_batch):
    d = make_batch(0)
    meta = B.read_meta(d)
    meta["status"] = B.SEDANG   # an upload whose worker died half way
    meta["upload"] = {"attempt": 1, "files": "upload_1", "by": "operator", "step": "1 Product2"}
    B.write_meta(d, meta)
    job = sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="main")
    assert sf_jobs.claim()["id"] == job["id"]
    W.recover()
    after = sf_jobs.get(job["id"])
    assert after["status"] == "interrupted" and after["error"] == W.INTERRUPTED
    meta = B.read_meta(d)
    assert meta["status"] == B.SEBAGIAN and meta["upload"]["interrupted"] is True
    assert sf_jobs.active("F27") is None   # the season is free again


def test_the_worker_refuses_an_upload_job_while_uploads_are_off(store, make_batch, monkeypatch):
    d = make_batch(0)
    monkeypatch.setattr(B, "upload_batch", lambda *a, **k: pytest.fail("the worker called the engine's upload"))
    monkeypatch.setattr(S, "connect", lambda target: pytest.fail("the worker logged in for an upload"))
    sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="main")   # as if the API had let it through
    job = W.run_once()
    assert (job["status"], job["error"]) == ("failed", "Uploads to Salesforce are switched off")
    assert B.read_meta(d)["status"] == B.SIAP and store.sf.writes == []


def test_with_uploads_on_an_upload_job_sends_the_batch(store, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)
    sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="main")
    job = W.run_once()
    assert (job["status"], job["error"], job["progress"]) == ("done", None, {"phase": "uploading"})
    meta = B.read_meta(d)
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["by"] == "operator"
    assert store.sf.writes   # the fake org, and only the fake org, got the records


def test_an_engine_refusal_fails_the_job_with_its_message(store, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    old = make_batch(0)
    make_batch(1)
    sf_jobs.enqueue("F27", "upload", batch_id=old.name, part="main")
    job = W.run_once()
    assert job["status"] == "failed" and "usang" in job["error"]
    assert store.sf.writes == []
