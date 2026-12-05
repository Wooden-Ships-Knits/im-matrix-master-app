"""The Salesforce upload's worker: the second process in the backend container.

    python -m app.im2sf_worker

Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3. It takes the oldest queued job
(sf_jobs.claim), runs it with the im2sf engine and stores the outcome. Up to PARALLEL jobs run at once, each in its
own thread; the jobs table never holds two of one season, so they are of different seasons (F27 and F27-SWATCH:
product and swatch uploads may run side by side, as in UPLOADS FALL; Release 2, 2026-12-05). The engine's own file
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
import threading
import time
from pathlib import Path

from im2sf import batch as B
from im2sf import hold, salesforce
from im2sf.season import load_season

from . import db, sf_jobs, sf_samples, sf_sources
from .settings import settings

log = logging.getLogger("im2sf-worker")

POLL_SECONDS = 2
PARALLEL = 2   # jobs at once, never two of one season (the jobs table's index)
INTERRUPTED = "The worker stopped while this job ran (PDM restarted); run it again"
STORED_PREFIX = "input - "   # the engine keeps the IM in the batch as "input - <name>"
PARTS = {"main": B.UTAMA, "selected": B.PILIHAN, "sample": B.SAMPLE}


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
    params = job["params"]
    if job["kind"] == "upload":
        if not hold.uploads_enabled():   # the hold, layer 2
            return "failed", sf_jobs.UPLOADS_OFF, job["batch_id"]
        sf_jobs.set_progress(job["id"], {"phase": "uploading"})
        B.upload_batch(root / job["batch_id"], sf_jobs.OPERATOR, connect, part=PARTS[job["part"]],
                       keys=params.get("keys") if job["part"] == "selected" else None,
                       collections=params.get("collections") if job["part"] == "sample" else None)
        return "done", None, job["batch_id"]
    if job["kind"] == "retry_dry_run":
        sf_jobs.set_progress(job["id"], {"phase": "dry_run"})
        meta = B.retry_dry_run(root / job["batch_id"], connect)
        return ("failed" if meta.get("error") else "done"), meta.get("error"), job["batch_id"]
    # create, rebuild, sample_list: a new batch from an IM staged in <season>/.uploads/<upload>/
    folder = root / ".uploads" / params["upload"]
    try:
        if job["kind"] == "sample_list":
            # the staged list becomes the season's list, then the newest batch is made again with it
            sf_jobs.set_progress(job["id"], {"phase": "sample_list"})
            sf_samples.store(folder / sf_samples.STAGED, root, params["name"], sf_jobs.OPERATOR)
            newest = B.latest_batch(root)
            stored = B.read_meta(newest).get("input_file") if newest else None
            if not stored or not (newest / stored).is_file():
                return "done", None, None   # no batch to process again: the next IM is built with the list
            params = {**params, "from_batch": newest.name, "im_name": stored.removeprefix(STORED_PREFIX)}
        sf_jobs.set_progress(job["id"], {"phase": "building"})
        if job["kind"] != "create":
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


def run_claimed(job, connect=None):
    """Run a claimed job and store how it ended; the job as it ended."""
    log.info("job %s: %s %s", job["id"], job["kind"], job["season"])
    try:
        status, error, batch_id = run_job(job, connect or salesforce.connect)
    except Exception as exc:
        log.exception("job %s failed", job["id"])
        status, error, batch_id = "failed", str(exc) or type(exc).__name__, job["batch_id"]
    sf_jobs.finish(job["id"], status, error, batch_id)
    return sf_jobs.get(job["id"])


def run_once(connect=None):
    """Claim and run the oldest queued job; the job as it ended, or None when nothing waits."""
    job = sf_jobs.claim()
    return None if job is None else run_claimed(job, connect)


def start_more(running):
    """Claim queued jobs, each into a thread of its own, while fewer than PARALLEL run. Returns the threads still
    running."""
    running = [t for t in running if t.is_alive()]
    while len(running) < PARALLEL:
        job = sf_jobs.claim()
        if job is None:
            break
        thread = threading.Thread(target=run_claimed, args=(job,), name=f"im2sf-job-{job['id']}", daemon=True)
        thread.start()
        running.append(thread)
    return running


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    db.pool.open(wait=True)
    recover()
    log.info("waiting for jobs")
    running = []
    while True:
        try:
            running = start_more(running)
        except Exception:   # the database went away: wait, then carry on
            log.exception("worker loop")
            time.sleep(POLL_SECONDS * 5)
            continue
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
