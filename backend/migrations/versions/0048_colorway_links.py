"""Which colour of an earlier season a colour is the same colour as.

The styles of one garment are already held together by `product_id`, and the
editor shows them as Linked seasons. Their COLOURS were held together by
nothing: BLACK on F27 was taken to be BLACK on F26 because the two strings
match, which is right nearly always and silently wrong the rest of the time —
a colour renamed with no rename recorded, or two colours that happen to share
a name and are not the same yarn.

So the name match stays as the default answer and this table holds only what
somebody said by hand:

    linked = true   these two colours are the same colour, whatever they are
                    called
    linked = false  these two are NOT the same colour, whatever they are
                    called

A colour nobody has ruled on has no row here at all, which is almost all of
them. The table is an override list, not a copy of the answer.

Keyed by NAME, not by a style_colorways id. write_style clears a style's
colourway rows and writes them again on every save, so the ids do not survive
one — a link keyed on them would break the first time somebody pressed Save.
Names are unique per style, which is what makes them usable as the key.

A rename moves the rows with it (_record_rename), so a link made by hand
outlives the name it was made under.

Revision ID: 0048_colorway_links
Revises: 0047_mark_notes
Create Date: 2026-12-08
"""
from alembic import op

revision = "0048_colorway_links"
down_revision = "0047_mark_notes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE colorway_links (
            style_id       bigint  NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            colorway       text    NOT NULL,
            other_style_id bigint  NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            other_colorway text    NOT NULL,
            linked         boolean NOT NULL,
            updated_at     timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (style_id, colorway, other_style_id, other_colorway),
            CONSTRAINT colorway_links_not_itself CHECK (style_id <> other_style_id)
        )""")
    # Read from the other end when a style is opened: "what has been said
    # about MY colours" is the primary key's own order, but a style being
    # deleted or merged has to find the rows pointing AT it.
    op.execute("""
        CREATE INDEX colorway_links_other_idx
            ON colorway_links (other_style_id, other_colorway)""")


def downgrade() -> None:
    op.execute("DROP TABLE colorway_links")
