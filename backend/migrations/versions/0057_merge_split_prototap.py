"""Join the two migrations numbered 0056 into one line again.

0056_matrix_split (the Split button on the Matrix) and 0056_prototap
(ProtoTap) were written at the same time, both straight after 0055. That
leaves Alembic with two heads, and `alembic upgrade head`, which the backend
runs every time it starts, refuses to choose. This migration changes nothing
in the database: it only says both come before it.

Neither 0056 file is edited, so a database that already ran either one,
or both, upgrades cleanly from where it is.

Revision ID: 0057_merge_split_prototap
Revises: 0056_matrix_split, 0056_prototap
Create Date: 2026-12-25
"""

revision = "0057_merge_split_prototap"
down_revision = ("0056_matrix_split", "0056_prototap")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
