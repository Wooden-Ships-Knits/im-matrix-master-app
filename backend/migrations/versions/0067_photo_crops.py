"""Which photos are crops, and of what.

29 Dec 2026: "add a button here to save the picture crop ... adjust the zoom
level or position that we want to show". A crop is a file of its own, and the
style points at it like at any photo, so every sheet shows it. This says
which photo it was cut from and where, so it can be adjusted again from the
whole picture, or put back.

box is {x, y, w, h} as fractions of the original, from its top left. It may
reach past the edges: that part is white.

Revision ID: 0067_photo_crops
Revises: 0066_placement_rows
Create Date: 2026-12-29
"""
from alembic import op

revision = "0067_photo_crops"
down_revision = "0066_placement_rows"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE photo_crops (
          path     text PRIMARY KEY,
          original text        NOT NULL,
          box      jsonb       NOT NULL,
          by       text,
          at       timestamptz NOT NULL DEFAULT now()
        )""")


def downgrade() -> None:
    # The cropped files stay in use; only the way back to the originals goes.
    op.execute("DROP TABLE photo_crops")
