"""The order of a style's colour cells on a release, and notes on its
double photo header.

On the sheet the team moves a colour's cell to where it reads best; on the
board a cell is dragged to another place in its style's block, and the
block's colours keep that order (`colours`, by name — a colour not in the
list, new on SY-AV since, goes after the rest). A style's own note on a
release stays in release_plan_notes, shared with the Releases view; the
double photo over it (slot 0 or 1, as release_plan_double_picks) takes a
note of its own.

Revision ID: 0044_release_plan_cell_notes
Revises: 0043_release_plan_double_picks
Create Date: 2026-12-04
"""
from alembic import op

revision = "0044_release_plan_cell_notes"
down_revision = "0043_release_plan_double_picks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_colour_orders (
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            release_key text NOT NULL,
            style_id    bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            colours     text[] NOT NULL,
            updated_at  timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, release_key, style_id)
        )""")
    op.execute("""
        CREATE TABLE release_plan_head_notes (
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            release_key text NOT NULL,
            style_id    bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            slot        int NOT NULL,
            note        text NOT NULL,
            updated_at  timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, release_key, style_id, slot)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_head_notes")
    op.execute("DROP TABLE release_plan_colour_orders")
