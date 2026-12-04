"""The name a garment is sold under on the web store.

A sweater has one name in the line sheet and can be listed under another
on SY — the store writes for a shopper, the line sheet for a buyer. One
column could not hold both, so the store's name goes here and
`styles.style_name` stays what it is: the key everything else is matched
on. Sales matching, season-to-season linking, the Matrix, the printed
sheet and the SKU all read style_name and must keep reading it.

Null is "no different name", which is every row today and most rows for
ever — the two names are usually the same and saying so twice is a
second place to keep in step. The editor asks with a tick box rather
than an always-open field for that reason.

Beside styles.collection_sy (migration 0034), which does the same for
where the garment sits on the store.

Revision ID: 0035_style_name_sy
Revises: 0034_collection_sy
Create Date: 2026-12-03
"""
from alembic import op

revision = "0035_style_name_sy"
down_revision = "0034_collection_sy"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE styles ADD COLUMN style_name_sy text")
    op.execute("COMMENT ON COLUMN styles.style_name_sy IS "
               "'The name this style is sold under on the SY web store, when "
               "that differs from style_name. Null means no different name — "
               "NOT that it is blank. Nothing matches on this: style_name is "
               "still the key for sales, season links and the SKU.'")


def downgrade() -> None:
    op.execute("ALTER TABLE styles DROP COLUMN style_name_sy")
