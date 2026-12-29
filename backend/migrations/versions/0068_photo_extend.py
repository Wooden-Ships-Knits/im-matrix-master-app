"""A Matrix card twice as wide, for a photo of the front and the back.

29 Dec 2026: "add an option Checkbox Extend in here ... increase the size of
frame so it can match 2 sweaters front and back". Ticked behind the camera on
the card, and saved so everyone sees the same sheet and it prints the same.

It says something about the photo, so it goes with the photo into a repeat,
unlike TBD and Need New Photo.

Revision ID: 0068_photo_extend
Revises: 0067_photo_crops
Create Date: 2026-12-29
"""
from alembic import op

revision = "0068_photo_extend"
down_revision = "0067_photo_crops"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE styles"
               " ADD COLUMN photo_extend boolean NOT NULL DEFAULT false")


def downgrade() -> None:
    op.execute("ALTER TABLE styles DROP COLUMN photo_extend")
