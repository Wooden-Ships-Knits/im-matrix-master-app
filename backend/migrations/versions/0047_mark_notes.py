"""What the hand-applied marks on a Matrix card mean, in the team's words.

The band bar, the star on it and the highlighter have no fixed meaning: they
mark whatever the collection is being worked through for this week, so only
whoever applied them knows why. LegendKey.jsx has carried five commented-out
rows waiting for those words since the key was written, and a legend with
blank lines explains nothing.

Per season, because the meaning changes with the season — "purple = sent to
PB" in one is not what it meant in the last. Keyed by the mark rather than by
a colour so the star, which is not a colour, sits in the same table.

A note is the team's own sentence. Nothing derives it and nothing validates
it beyond the mark it hangs on.

Revision ID: 0047_mark_notes
Revises: 0046_bom_40_slots
Create Date: 2026-12-07
"""
from alembic import op

revision = "0047_mark_notes"
down_revision = "0046_bom_40_slots"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE mark_notes (
            season_id  bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            mark       text NOT NULL,
            note       text NOT NULL,
            updated_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, mark)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE mark_notes")
