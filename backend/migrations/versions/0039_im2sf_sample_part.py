"""im2sf_jobs: reps sample uploads and the sample list job (Release 2).

Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §3, §4.3 (Release 2, 2026-12-05). Two kinds of
row that 0038's CHECKs refused:
- part 'sample': an upload of the reps samples (the "<COLLECTION> SAMPLE" groups), apart from the main products;
- kind 'sample_list': a new reps sample list is made the season's list, then the newest batch is processed again
  with it (the UPLOADS FALL dashboard's save_sample_list + rebuild, as one job).

0038 is applied as it is and stays as it is; this widens its two CHECKs. They were written inline, so Postgres named
them im2sf_jobs_kind_check and im2sf_jobs_part_check. The rule that only an upload has a part (im2sf_jobs_check) and
one job per season (im2sf_jobs_one_per_season) do not change.

The statements are a list so the tests can make the same table in a scratch schema, after 0038's
(tests/sf_upload/conftest.py).

Revision ID: 0039_im2sf_sample_part
Revises: 0038_im2sf_jobs
Create Date: 2026-12-05
"""
from alembic import op

revision = "0039_im2sf_sample_part"
down_revision = "0038_im2sf_jobs"
branch_labels = None
depends_on = None

STATEMENTS = [
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_kind_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_kind_check"
    " CHECK (kind IN ('create', 'rebuild', 'retry_dry_run', 'upload', 'sample_list'))",
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_part_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_part_check CHECK (part IN ('main', 'selected', 'sample'))",
]

# Back to 0038's CHECKs: the rows they refuse go first (the batches keep their own record of every upload).
DOWNGRADE = [
    "DELETE FROM im2sf_jobs WHERE kind = 'sample_list' OR part = 'sample'",
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_kind_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_kind_check"
    " CHECK (kind IN ('create', 'rebuild', 'retry_dry_run', 'upload'))",
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_part_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_part_check CHECK (part IN ('main', 'selected'))",
]


def upgrade() -> None:
    for statement in STATEMENTS:
        op.execute(statement)


def downgrade() -> None:
    for statement in DOWNGRADE:
        op.execute(statement)
