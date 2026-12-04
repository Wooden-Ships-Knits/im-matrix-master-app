"""NEED NEW PHOTO, per colour.

`styles.needs_photo` (migration 0019) is one flag for the whole garment,
raised on the Matrix Master sheet and read by the photographer. That sheet
shows one picture per style, so one flag was the whole question.

The SY-AV sheet shows one picture per COLOUR (migration 0033 gave the
colourway its own photo_url), and there the question is per colour: the
garment has been shot, PISTACHIO CREAM has not, and saying "this style
needs a photo" tells the photographer nothing about which one.

The two do not overlap. The FIRST colourway's photo IS `styles.photo_url` —
the editor's photo pane and the upload route already treat it that way —
so the first colour's flag is `styles.needs_photo` and this column holds
every other colour's. One flag per picture, never two for one.

Carried across a save by hand: save_style deletes and re-inserts the
colourway rows, and anything the editor does not send back is restored
from the `kept` map. This column is in it.

Revision ID: 0037_colorway_needs_photo
Revises: 0036_av_order
Create Date: 2026-12-04
"""
from alembic import op

revision = "0037_colorway_needs_photo"
down_revision = "0036_av_order"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE style_colorways ADD COLUMN needs_photo boolean"
               " NOT NULL DEFAULT false")
    op.execute("COMMENT ON COLUMN style_colorways.needs_photo IS "
               "'This colour''s picture has to be shot or reshot. The FIRST "
               "colourway is the garment''s own photo, so its flag is "
               "styles.needs_photo and this one stays false on it.'")


def downgrade() -> None:
    op.execute("ALTER TABLE style_colorways DROP COLUMN IF EXISTS needs_photo")
