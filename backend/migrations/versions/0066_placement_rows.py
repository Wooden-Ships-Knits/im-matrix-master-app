"""How many styles each row of Placement holds.

29 Dec 2026: "the first row can be 8 but the second row can be 7 and the
third row can be 6". One list per collection, first row first; a row past
the end of it holds eight, and null is a block nobody has customized.

The same day Placement stopped having an order of its own: moving a style
there moves it on the Matrix Master. styles.placement_order (0059) is left
as it was and no longer read. Nothing is copied out of it: the only block
that had been arranged stood in the Matrix Master's order already.

Revision ID: 0066_placement_rows
Revises: 0065_checklist_builds
Create Date: 2026-12-29
"""
from alembic import op

revision = "0066_placement_rows"
down_revision = "0065_checklist_builds"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE collections ADD COLUMN placement_rows smallint[]")
    op.execute("COMMENT ON COLUMN collections.placement_rows IS "
               "'How many styles each row of the Placement sheet holds, first "
               "row first, 1 to 8. A row past the end holds 8. The order is "
               "styles.matrix_order.'")


def downgrade() -> None:
    op.execute("ALTER TABLE collections DROP COLUMN placement_rows")
