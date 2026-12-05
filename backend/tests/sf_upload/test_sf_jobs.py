"""The jobs table and its repository (spec §4.3)."""
import psycopg
import pytest

from app import sf_jobs


def test_a_new_job_is_queued_and_made_by_operator():
    job = sf_jobs.enqueue("F27", "create", params={"im_name": "F27 IM.xlsx"})
    assert (job["status"], job["requested_by"], job["params"]) == ("queued", "operator", {"im_name": "F27 IM.xlsx"})
    assert job["started_at"] is None and job["progress"] == {}
    assert sf_jobs.get(job["id"]) == job


def test_one_job_per_season_at_a_time():
    first = sf_jobs.enqueue("F27", "create")
    with pytest.raises(sf_jobs.JobRunning):
        sf_jobs.enqueue("F27", "rebuild")
    other = sf_jobs.enqueue("F27-SWATCH", "create")   # another season is not held up
    assert other["status"] == "queued"
    sf_jobs.finish(first["id"], "done")
    again = sf_jobs.enqueue("F27", "rebuild")          # free again once the first is over
    assert sf_jobs.active("F27")["id"] == again["id"]


def test_claim_takes_the_oldest_queued_job_and_passes_over_a_locked_one(jobs_pool):
    a = sf_jobs.enqueue("F27", "create")
    b = sf_jobs.enqueue("F27-SWATCH", "create")
    with jobs_pool.connection() as conn:   # another worker is taking job a at this moment
        conn.execute("SELECT id FROM im2sf_jobs WHERE id = %s FOR UPDATE", (a["id"],))
        taken = sf_jobs.claim()
        assert taken["id"] == b["id"] and taken["status"] == "running" and taken["started_at"] is not None
    assert sf_jobs.claim()["id"] == a["id"]
    assert sf_jobs.claim() is None


def test_progress_and_the_outcome_are_kept():
    job = sf_jobs.enqueue("F27", "retry_dry_run", batch_id="2026-01-02_100000")
    sf_jobs.claim()
    sf_jobs.set_progress(job["id"], {"phase": "dry_run"})
    sf_jobs.finish(job["id"], "failed", "Dry-run gagal: timeout")
    done = sf_jobs.get(job["id"])
    assert (done["status"], done["error"], done["progress"]) == ("failed", "Dry-run gagal: timeout", {"phase": "dry_run"})
    assert done["batch_id"] == "2026-01-02_100000" and done["finished_at"] >= done["started_at"]
    assert [j["id"] for j in sf_jobs.for_season("F27")] == [job["id"]] and sf_jobs.active("F27") is None


def test_only_running_jobs_are_interrupted():
    running = sf_jobs.enqueue("F27", "upload", batch_id="2026-01-02_100000", part="main")
    sf_jobs.claim()
    queued = sf_jobs.enqueue("F27-SWATCH", "create")
    assert [j["id"] for j in sf_jobs.interrupt_running("stopped")] == [running["id"]]
    assert (sf_jobs.get(running["id"])["status"], sf_jobs.get(running["id"])["error"]) == ("interrupted", "stopped")
    assert sf_jobs.get(queued["id"])["status"] == "queued"


def test_the_table_refuses_what_is_not_a_job():
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "upload")                      # an upload names its part
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "create", part="main")         # and only an upload has one
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "delete_everything")


def test_a_sample_upload_and_a_sample_list_are_jobs_too():
    upload = sf_jobs.enqueue("F27", "upload", batch_id="2026-01-02_100000", part="sample",
                             params={"collections": ["FALL SAMPLE"]})
    assert (upload["part"], upload["params"]) == ("sample", {"collections": ["FALL SAMPLE"]})
    sf_jobs.finish(upload["id"], "done")
    stored = sf_jobs.enqueue("F27", "sample_list", params={"upload": "u1", "name": "raw.json"})
    assert (stored["kind"], stored["part"]) == ("sample_list", None)
    sf_jobs.finish(stored["id"], "done")
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "sample_list", part="sample")    # only an upload has a part
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "upload", part="swatch")
