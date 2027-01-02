"""Join the two migrations numbered 0061 into one line again.

0061_deleted_styles (the CXL copies of deleted styles) and
0061_knit_panel_actuals (the minutes the time test timed) were written at the
same time, both straight after 0060. That leaves Alembic with two heads, and
`alembic upgrade head`, which the backend runs every time it starts, refuses
to choose: the backend restarts for ever and every page says "Request failed
(500)". As 0060 did for the two 0059 files, this changes nothing in the
database: it only says both come before it.

Neither 0061 file is edited, so a database that already ran either one, or
both, upgrades cleanly from where it is.

Revision ID: 0062_merge_deleted_knit
Revises: 0061_deleted_styles, 0061_knit_panel_actuals
Create Date: 2026-12-29
"""

revision = "0062_merge_deleted_knit"
down_revision = ("0061_deleted_styles", "0061_knit_panel_actuals")
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
