"""The Salesforce upload's worker: the second process in the backend container.

    python -m app.im2sf_worker

Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3. It takes the oldest queued job
(sf_jobs.claim), runs it with the im2sf engine and stores the outcome, one job at a time; the engine's own file
locks (create.lock, upload.lock, batch.lock) still guard every batch. backend/start.sh starts it in a restart loop.
In development uvicorn reloads on an edit and this does not: after changing it, `docker compose restart backend`.

On start, a job left running belongs to a worker that died: it becomes interrupted, and the engine's
mark_interrupted turns a batch left in sedang_upload into sebagian_gagal. It may have written to Salesforce, so it
can be uploaded again: records are matched, and only what is missing or different is sent.

The upload hold, layer 2 (spec §6): an upload job is refused unless IM2SF_UPLOADS_ENABLED is true, whatever the
API let through. The engine (layer 3, im2sf/hold.py) refuses on its own as well.
"""
import logging
import shutil
import time
from pathlib import Path

from im2sf import batch as B
from im2sf import hold, salesforce
from im2sf.season import load_season

from . import db, sf_jobs, sf_sources
from .settings import settings

log = logging.getLogger("im2sf-worker")

POLL_SECONDS = 2
INTERRUPTED = "The worker stopped while this job ran (PDM restarted); run it again"
STORED_PREFIX = "input - "   # the engine keeps the IM in the batch as "input - <name>"
PARTS = {"main": B.UTAMA, "selected": B.PILIHAN}


def season_root(season):
    """The season's folder in the batch store: <IM2SF_DATA_DIR>/<the season file's "season">, e.g. …/F27."""
    return Path(settings.im2sf_data_dir) / load_season(season).season


def recover():
    """Jobs left running become interrupted, and the engine puts their season's batches right."""
    for job in sf_jobs.interrupt_running(INTERRUPTED):
        log.warning("job %s (%s, %s) was interrupted", job["id"], job["kind"], job["season"])
        try:
            root = season_root(job["season"])
            if job["params"].get("upload"):
                shutil.rmtree(root / ".uploads" / job["params"]["upload"], ignore_errors=True)
            if root.is_dir():
                # mark_interrupted wants upload.lock held: then no upload is running in the season
                with B.file_lock(root / B.LOCK, B.LOCK_WAIT, "upload.lock is held"):
                    B.mark_interrupted(root)
        except Exception:
            log.exception("could not put the batches of %s right", job["season"])


def run_job(job, connect):
    """Run one claimed job with the engine. Returns (status, error, batch_id)."""
    season, root = job["season"], season_root(job["season"])
    if job["kind"] == "upload":
        if not hold.uploads_enabled():   # the hold, layer 2
            return "failed", sf_jobs.UPLOADS_OFF, job["batch_id"]
        sf_jobs.set_progress(job["id"], {"phase": "uploading"})
        keys = job["params"].get("keys") if job["part"] == "selected" else None
        B.upload_batch(root / job["batch_id"], sf_jobs.OPERATOR, connect, part=PARTS[job["part"]], keys=keys)
        return "done", None, job["batch_id"]
    if job["kind"] == "retry_dry_run":
        sf_jobs.set_progress(job["id"], {"phase": "dry_run"})
        meta = B.retry_dry_run(root / job["batch_id"], connect)
        return ("failed" if meta.get("error") else "done"), meta.get("error"), job["batch_id"]
    # create, rebuild: a new batch from an IM staged in <season>/.uploads/<upload>/
    sf_jobs.set_progress(job["id"], {"phase": "building"})
    params = job["params"]
    folder = root / ".uploads" / params["upload"]
    try:
        if job["kind"] == "rebuild":
            folder.mkdir(parents=True, exist_ok=True)
            shutil.copy2(root / params["from_batch"] / (STORED_PREFIX + params["im_name"]),
                         folder / params["im_name"])
        batch_dir = B.create_batch(season, salesforce.default_target(), connect,
                                   input_path=folder / params["im_name"], output_root=settings.im2sf_data_dir,
                                   created_by=sf_jobs.OPERATOR)
    finally:
        shutil.rmtree(folder, ignore_errors=True)   # the batch keeps its own copy of the IM
    sf_sources.record_source(batch_dir, sf_sources.IM)
    meta = B.read_meta(batch_dir)
    return ("failed" if meta.get("error") else "done"), meta.get("error"), batch_dir.name


def run_once(connect=None):
    """Claim and run the oldest queued job; the job as it ended, or None when nothing waits."""
    job = sf_jobs.claim()
    if job is None:
        return None
    log.info("job %s: %s %s", job["id"], job["kind"], job["season"])
    try:
        status, error, batch_id = run_job(job, connect or salesforce.connect)
    except Exception as exc:
        log.exception("job %s failed", job["id"])
        status, error, batch_id = "failed", str(exc) or type(exc).__name__, job["batch_id"]
    sf_jobs.finish(job["id"], status, error, batch_id)
    return sf_jobs.get(job["id"])


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    db.pool.open(wait=True)
    recover()
    log.info("waiting for jobs")
    while True:
        try:
            if run_once() is None:
                time.sleep(POLL_SECONDS)
        except Exception:   # the database went away: wait, then carry on
            log.exception("worker loop")
            time.sleep(POLL_SECONDS * 5)


if __name__ == "__main__":
    main()
