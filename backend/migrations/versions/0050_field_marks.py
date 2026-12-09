"""Which figures somebody has checked, and which still want checking.

A field in the style editor is in one of three states, and only the last of
them is a fact worth storing:

    empty      nothing typed. Derived from the style itself.
    entered    typed, nobody has checked it. Derived: no row here.
    confirmed  a checking account looked at it and said yes. A row.

So this is an override list, not a copy of the answer — the same shape as
`colorway_links`. Almost every field has no row, and nothing has to be
written when a style is first filled in.

`value` is the heart of it. What is stored is the text that was confirmed,
not merely that a confirmation happened, so a figure edited afterwards stops
being confirmed WITHOUT anything having to notice the edit. The check is
"does the field still say what was approved" — one comparison, no hooks on
the save path, and no way for an edit to slip past.

Keyed by (style, section, field) rather than by a column name alone: the same
name can appear in two sections, and the section is what the screen asks for.

`confirmed_by` is a real account (migration 0049). It is the first thing in
this app that can say who did something — `done_by` on the checklist is typed
in by hand, which is what a confirmation must never be.

Revision ID: 0050_field_marks
Revises: 0049_users
Create Date: 2026-12-08
"""
from alembic import op

revision = "0050_field_marks"
down_revision = "0049_users"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE field_marks (
            style_id     bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            section      text   NOT NULL,
            field        text   NOT NULL,
            value        text   NOT NULL,
            confirmed_by text   NOT NULL REFERENCES users(username),
            confirmed_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (style_id, section, field)
        )""")
    # "What has this person confirmed", and "what has been confirmed lately",
    # which is the report a checker is going to want before this is over.
    op.execute("""
        CREATE INDEX field_marks_by_idx
            ON field_marks (confirmed_by, confirmed_at DESC)""")


def downgrade() -> None:
    op.execute("DROP TABLE field_marks")
