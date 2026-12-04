"""The release plan board: styles placed on releases in PDM, by drag and drop.

The board replaces the sheet's INDEX as the answer to "which styles go out
in which release". A placement is a style on a release (its calendar key,
`cal-<id>`, or `unscheduled` for planned but not yet dated) under one of
the release's collections ('' when the release has none, or the style
fits none of them). A style is on a release once; it can be on several
releases.

`release_plans.collections` keeps the calendar's collections for each
release, which are the board's drop zones.

Revision ID: 0039_release_plan_board
Revises: 0038_release_plan_photos
Create Date: 2026-12-04
"""
from alembic import op

revision = "0039_release_plan_board"
down_revision = "0038_release_plan_photos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE release_plans ADD COLUMN collections text[] NOT NULL DEFAULT '{}'")
    op.execute("""
        CREATE TABLE release_plan_assignments (
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            release_key text NOT NULL,
            style_id    bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            collection  text NOT NULL DEFAULT '',
            sort_order  int NOT NULL DEFAULT 0,
            placed_at   timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, release_key, style_id)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_assignments")
    op.execute("ALTER TABLE release_plans DROP COLUMN collections")
