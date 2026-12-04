"""When each release on the board was last changed, and last printed.

The board replaces the team's sheet, whose release tabs carry LAST UPDATE
and PRINT DATE. Here: `updated_at`, touched whenever a style is placed on
or taken off the release, a colour box's legend or a note on it changes;
and `printed_at`, when it was last printed from the board. Before the first
change after this migration, LAST UPDATE falls back to the latest of what
the release already holds (placed_at, a mark's or a note's updated_at).

The copy of the legend from the sheet is gone (the board is the plan now),
and with it the state of that copy.

Revision ID: 0042_release_plan_release_log
Revises: 0041_release_plan_colour_marks
Create Date: 2026-12-04
"""
from alembic import op

revision = "0042_release_plan_release_log"
down_revision = "0041_release_plan_colour_marks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_release_log (
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            release_key text NOT NULL,
            updated_at  timestamptz,
            printed_at  timestamptz,
            PRIMARY KEY (season_id, release_key)
        )""")
    op.execute("ALTER TABLE release_plan_sources DROP COLUMN legend_state")


def downgrade() -> None:
    op.execute("ALTER TABLE release_plan_sources ADD COLUMN legend_state jsonb")
    op.execute("DROP TABLE release_plan_release_log")
