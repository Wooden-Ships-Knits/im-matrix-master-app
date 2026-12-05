"""The double photo chosen to head a style on a release.

On the sheet the team picks which picture of two models sits over a
style's colours; on the board, a style's block has one or two photo slots
across its top, filled by itself (two people in two of its colours first)
until someone picks one (`photo_url`, one of the style's double photos).

Revision ID: 0043_release_plan_double_picks
Revises: 0042_release_plan_release_log
Create Date: 2026-12-04
"""
from alembic import op

revision = "0043_release_plan_double_picks"
down_revision = "0042_release_plan_release_log"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_double_picks (
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            release_key text NOT NULL,
            style_id    bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            slot        int NOT NULL,
            photo_url   text NOT NULL,
            picked_at   timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, release_key, style_id, slot)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_double_picks")
