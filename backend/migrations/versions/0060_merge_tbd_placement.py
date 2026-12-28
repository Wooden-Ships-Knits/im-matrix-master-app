"""Join the two migrations numbered 0059 into one line again.

0059_photo_tbd (TBD on a Matrix photo) and 0059_placement_order (dragging the
boxes on Placement) were written at the same time, both straight after 0058.
That leaves Alembic with two heads, and `alembic upgrade head`, which the
backend runs every time it starts, refuses to choose: the backend restarts
for ever and every page says "Request failed (500)". As 0057 did for the two
0056 files, this changes nothing in the database: it only says both come
before it.

Neither 0059 file is edited, so a database that already ran either one, or
both, upgrades cleanly from where it is.

Revision ID: 0060_merge_tbd_placement
Revises: 0059_photo_tbd, 0059_placement_order
Create Date: 2026-12-28
"""

revision = "0060_merge_tbd_placement"
down_revision = ("0059_photo_tbd", "0059_placement_order")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
