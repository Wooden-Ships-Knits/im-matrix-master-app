"""im2sf_jobs: what the Salesforce upload section asked for, and how it went.

Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3. The
API only inserts a row and answers at once (202); the worker in the backend
container (app/im2sf_worker.py) takes the oldest queued row with FOR UPDATE
SKIP LOCKED, runs it with the im2sf engine and writes back status, error and
progress. The batches themselves stay files on the im2sf-data volume (§4.4);
batch_id names one of their folders.

One job per season at a time: the partial unique index refuses a second
queued or running row for a season, so two requests that race each other
cannot both get in (the API answers 409 job_running).

requested_by is the word "operator": PDM has no accounts (spec §4.5).

The statements are a list so the tests can make the same table in a scratch
schema (tests/sf_upload/conftest.py) without touching this database's own.

Revision ID: 0038_im2sf_jobs
Revises: 0037_colorway_needs_photo
Create Date: 2026-12-04
"""
from alembic import op

revision = "0038_im2sf_jobs"
down_revision = "0037_colorway_needs_photo"
branch_labels = None
depends_on = None

STATEMENTS = [
    """
    CREATE TABLE im2sf_jobs (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        season text NOT NULL,
        kind text NOT NULL
            CHECK (kind IN ('create', 'rebuild', 'retry_dry_run', 'upload')),
        part text CHECK (part IN ('main', 'selected')),
        batch_id text,
        params jsonb NOT NULL DEFAULT '{}'::jsonb,
        status text NOT NULL DEFAULT 'queued'
            CHECK (status IN ('queued', 'running', 'done', 'failed', 'interrupted')),
        requested_by text NOT NULL,
        error text,
        progress jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        finished_at timestamptz,
        CHECK ((kind = 'upload') = (part IS NOT NULL))
    )
    """,
    "CREATE UNIQUE INDEX im2sf_jobs_one_per_season ON im2sf_jobs (season)"
    " WHERE status IN ('queued', 'running')",
    "COMMENT ON TABLE im2sf_jobs IS 'What the Salesforce upload section asked"
    " the im2sf worker to do, and how it went. The batches are files on the"
    " im2sf-data volume, and batch_id names one.'",
]


def upgrade() -> None:
    for statement in STATEMENTS:
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS im2sf_jobs")
