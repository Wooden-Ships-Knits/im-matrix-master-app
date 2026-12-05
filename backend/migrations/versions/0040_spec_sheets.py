"""Spec & pola sheets: the paper spec and the pola, drawn in the app.

One sheet per style, or a loose one started from scratch that belongs to no
style. A sheet holds:

  * the garment's parts;
  * the measurements drawn on it, with their per-sheet letters;
  * notes, marks and pen lines;
  * the pola pieces.

It is kept whole as one JSON document because it is edited and read whole.
Nothing queries one measurement out of it, and its shape will keep changing
while the dev and pola teams try it. What a list needs (how many
measurements, the last revision) is read out of the document in SQL.

`version` counts saves. A save names the version it started from, so two
people with the same sheet open cannot silently overwrite each other.

Deleting a style leaves its sheet behind as a loose one (SET NULL). A spec
is hours of somebody's drawing; the style row is not.

Revision ID: 0040_spec_sheets
Revises: 0039_costing
Create Date: 2026-12-04
"""
from alembic import op

revision = "0040_spec_sheets"
down_revision = "0039_costing"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        CREATE TABLE spec_sheets (
            id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            style_id    bigint REFERENCES styles(id) ON DELETE SET NULL,
            title       text NOT NULL DEFAULT '',
            doc         jsonb NOT NULL,
            version     integer NOT NULL DEFAULT 1,
            created_at  timestamptz NOT NULL DEFAULT now(),
            updated_at  timestamptz NOT NULL DEFAULT now(),
            CONSTRAINT spec_sheets_doc_shape CHECK (
                jsonb_typeof(doc) = 'object'
                AND jsonb_typeof(doc -> 'items') = 'array')
        );
        CREATE UNIQUE INDEX spec_sheets_one_per_style
            ON spec_sheets (style_id) WHERE style_id IS NOT NULL;
    """)


def downgrade():
    op.execute("DROP TABLE spec_sheets")
