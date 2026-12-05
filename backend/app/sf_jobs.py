"""The Salesforce upload's jobs (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3).

The API only inserts a row (enqueue) and answers at once; the worker (app/im2sf_worker.py) takes the oldest queued
row (claim), runs it with the im2sf engine and writes back progress and the outcome (finish). One job per season at
a time: the table's partial unique index refuses a second queued or running row for a season (JobRunning).

Kinds: create, rebuild, retry_dry_run, upload and (Release 2) sample_list, a new reps sample list stored and the
newest batch processed again with it. An upload names its part: main (every main product), selected (the products
in params "keys") or (Release 2) sample (the reps sample groups in params "collections").

PDM has no accounts, so every job is requested by the word "operator" (spec §4.5).
"""
from psycopg import errors
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import db

OPERATOR = "operator"
PARTS = ("main", "selected", "sample")
UPLOADS_OFF = "Uploads to Salesforce are switched off"
JOB_RUNNING = "Another job is running"
COLUMNS = ("id, season, kind, part, batch_id, params, status, requested_by, error, progress,"
           " created_at, started_at, finished_at")


class JobRunning(Exception):
    """The season already has a queued or running job."""


def enqueue(season, kind, batch_id=None, part=None, params=None, requested_by=OPERATOR):
    """A new queued job. Raises JobRunning while the season has one queued or running."""
    try:
        with db.transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(f"INSERT INTO im2sf_jobs (season, kind, part, batch_id, params, requested_by)"
                        f" VALUES (%s, %s, %s, %s, %s, %s) RETURNING {COLUMNS}",
                        (season, kind, part, batch_id, Jsonb(params or {}), requested_by))
            return cur.fetchone()
    except errors.UniqueViolation:
        raise JobRunning(season) from None


def get(job_id):
    with db.pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"SELECT {COLUMNS} FROM im2sf_jobs WHERE id = %s", (job_id,))
        return cur.fetchone()


def for_season(season, limit=50):
    """The season's jobs, newest first."""
    with db.pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"SELECT {COLUMNS} FROM im2sf_jobs WHERE season = %s ORDER BY id DESC LIMIT %s",
                    (season, limit))
        return cur.fetchall()


def active(season):
    """The season's queued or running job, or None."""
    with db.pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"SELECT {COLUMNS} FROM im2sf_jobs WHERE season = %s AND status IN ('queued', 'running')",
                    (season,))
        return cur.fetchone()


def claim():
    """The oldest queued job, now running; None when nothing waits.

    FOR UPDATE SKIP LOCKED: a row another worker is taking at this moment is passed over, not waited for."""
    with db.transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id FROM im2sf_jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED")
        row = cur.fetchone()
        if row is None:
            return None
        cur.execute(f"UPDATE im2sf_jobs SET status = 'running', started_at = now() WHERE id = %s"
                    f" RETURNING {COLUMNS}", (row["id"],))
        return cur.fetchone()


def set_progress(job_id, progress):
    with db.transaction() as conn:
        conn.execute("UPDATE im2sf_jobs SET progress = %s WHERE id = %s", (Jsonb(progress), job_id))


def finish(job_id, status, error=None, batch_id=None):
    """The outcome: done, failed or interrupted, with the error to show and the batch it concerns."""
    with db.transaction() as conn:
        conn.execute("UPDATE im2sf_jobs SET status = %s, error = %s, batch_id = coalesce(%s, batch_id),"
                     " finished_at = now() WHERE id = %s", (status, error, batch_id, job_id))


def interrupt_running(error):
    """Every running job becomes interrupted (its worker died with it). Returns those jobs."""
    with db.transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"UPDATE im2sf_jobs SET status = 'interrupted', error = %s, finished_at = now()"
                    f" WHERE status = 'running' RETURNING {COLUMNS}", (error,))
        return cur.fetchall()
