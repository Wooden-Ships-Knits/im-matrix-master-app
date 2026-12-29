"""TBD on a style's picture, beside NEED NEW PHOTO.

Asked for on 28 Dec 2026, over the camera on a Matrix card: "it will asking us
a status checkboxes. the checkboxes is TBD and Need New Photo". Two boxes and
not one of three states, because both can be true of one picture.

Nothing to do with styles.matrix_parked, the tray that is also called TBD, or
with a colour named TBD: this one is only the yellow word on the photo.

Revision ID: 0059_photo_tbd
Revises: 0058_knit_panel_minutes
Create Date: 2026-12-28
"""
from alembic import op

revision = "0059_photo_tbd"
down_revision = "0058_knit_panel_minutes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE styles ADD COLUMN photo_tbd boolean NOT NULL DEFAULT false")


def downgrade() -> None:
    op.execute("ALTER TABLE styles DROP COLUMN IF EXISTS photo_tbd")
