"""The collection a style sits in on the web store.

A garment is filed under one collection for the wholesale line and can be
filed under another on SY — the same sweater is BEACH in the line sheet and
sits somewhere else on the store. One column could not hold both, so the
store's name goes here and `styles.collection_id` stays what it is: where
the garment sits in the season, which is what the Matrix groups by and what
the printed sheet prints.

TEXT, NOT A SECOND LINK TO `collections`. That table is the season's own
pages — the Matrix reads it, the pickers offer it, save_style creates a row
for a name typed into it. A store collection that does not exist as a
season page would appear in all three the moment somebody typed it, which
is a collection nobody made.

Null is "nobody has said", which is every row today. It is not the same as
"the same as the line collection": the screen leaves it empty rather than
guessing, and it is locked shut on a style that is not sold on SY at all.

Revision ID: 0034_collection_sy
Revises: 0033_colorway_photo
Create Date: 2026-12-03
"""
from alembic import op

revision = "0034_collection_sy"
down_revision = "0033_colorway_photo"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE styles ADD COLUMN collection_sy text")
    op.execute("COMMENT ON COLUMN styles.collection_sy IS "
               "'The collection this style sits in on the SY web store, when "
               "that differs from the season collection in collection_id. "
               "Free text on purpose: the collections table is the season''s "
               "own pages and a store name does not belong in it. Null means "
               "nobody has said, not ''the same''.'")


def downgrade() -> None:
    op.execute("ALTER TABLE styles DROP COLUMN collection_sy")
