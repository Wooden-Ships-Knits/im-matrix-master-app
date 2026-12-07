"""The worker (spec §4.3, §6 layer 2, §9): jobs run with the engine, against the fake org."""
import threading

import pytest
from test_im2sf_build import season_file

from im2sf import batch as B
from im2sf import salesforce as S

from app import im2sf_worker as W
from app import sf_jobs, sf_samples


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


def test_a_sample_list_job_stores_the_list_and_makes_the_newest_batch_again(store, make_batch, samples):
    first = make_batch(0)
    assert B.read_meta(first)["samples_file"] is None   # no list yet: no reps samples
    listed = samples()   # written where the API stages it, then moved
    folder = store.root / ".uploads" / "s1"
    folder.mkdir(parents=True)
    listed.rename(folder / "daftar_sample.json")
    sf_jobs.enqueue("F27", "sample_list", params={"upload": "s1", "name": "raw-F27.json"})
    done = W.run_once()
    assert (done["status"], done["error"], done["progress"]) == ("done", None, {"phase": "building"})
    assert done["batch_id"] != first.name and B.latest_batch(store.root).name == done["batch_id"]
    meta = B.read_meta(store.root / done["batch_id"])
    assert meta["samples_file"] == "daftar_sample.json" and meta["dry_run_sample"]["insert"] == 1
    assert meta["input_sha256"] == B.read_meta(first)["input_sha256"]   # the same IM, made again
    info = sf_samples.info(store.root)
    assert (info["name"], info["by"], info["colours"], info["styles"]) == ("raw-F27.json", "operator", 1, 1)
    assert not folder.exists() and store.sf.writes == []


def test_a_sample_list_without_a_batch_is_kept_for_the_next_im(store, samples):
    folder = store.root / ".uploads" / "s1"
    folder.mkdir(parents=True)
    samples().rename(folder / "daftar_sample.json")
    sf_jobs.enqueue("F27", "sample_list", params={"upload": "s1", "name": "raw.json"})
    done = W.run_once()
    assert (done["status"], done["batch_id"], done["progress"]) == ("done", None, {"phase": "sample_list"})
    assert sf_samples.info(store.root)["colours"] == 1 and B.latest_batch(store.root) is None


def test_a_broken_sample_list_fails_the_job_and_changes_nothing(store, make_batch):
    d = make_batch(0)
    folder = store.root / ".uploads" / "s1"
    folder.mkdir(parents=True)
    (folder / "daftar_sample.json").write_text('{"styles": "no"}')
    sf_jobs.enqueue("F27", "sample_list", params={"upload": "s1", "name": "bad.json"})
    failed = W.run_once()
    assert failed["status"] == "failed" and "tidak berisi 'styles'" in failed["error"]
    assert sf_samples.info(store.root) is None and B.latest_batch(store.root) == d and not folder.exists()


def test_jobs_of_two_seasons_run_side_by_side(store, monkeypatch):
    """Product and swatch jobs may run at the same time (Release 2): one job per season, PARALLEL at once."""
    other = store.tmp / "other"
    other.mkdir()
    season_file(other, season="F28").rename(store.tmp / "seasons" / "F28.json")
    stage(store, "u1")
    staged = store.tmp / "data" / "F28" / ".uploads" / "u2"
    staged.mkdir(parents=True)
    (staged / store.im.name).write_bytes(store.im.read_bytes())
    both = threading.Barrier(2, timeout=30)

    def connect(target):   # each dry-run waits here for the other: only two jobs running together get past
        both.wait()
        return store.connect(target)
    monkeypatch.setattr(S, "connect", connect)
    a = sf_jobs.enqueue("F27", "create", params={"upload": "u1", "im_name": store.im.name})
    b = sf_jobs.enqueue("F28", "create", params={"upload": "u2", "im_name": store.im.name})
    threads = W.start_more([])
    assert len(threads) == W.PARALLEL == 2
    for t in threads:
        t.join(60)
    assert [(sf_jobs.get(j["id"])["status"], sf_jobs.get(j["id"])["error"]) for j in (a, b)] == [
        ("done", None), ("done", None)]
    assert W.start_more([]) == []   # nothing else waits
