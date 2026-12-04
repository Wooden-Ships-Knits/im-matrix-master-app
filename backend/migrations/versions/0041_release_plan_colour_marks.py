"""The legend on the release plan board: what each colour box means.

The team's release-plan sheet fills every colour box of a style with one of
its legend's colours — ALREADY RELEASED, FUTURE RELEASE, SAME RELEASE DATE
BUT DIFFERENT COLLECTION, O4, REPEAT COLOR, or white for new
(release_plan/legend.py). A mark is that, for one colour of one style on
one release: copied from the sheet (`source` 'sheet') or set on the board
('manual'). A copy from the sheet replaces the sheet's marks and leaves the
board's alone. Without a mark the board goes by SY-AV: repeat or new.

`legend_state` on the season's source says how the last copy from the
sheet went (it runs in the background: the sheet comes as a 100 MB file).

Revision ID: 0041_release_plan_colour_marks
Revises: 0040_release_plan_doubles
Create Date: 2026-12-04
"""
from alembic import op

revision = "0041_release_plan_colour_marks"
down_revision = "0040_release_plan_doubles"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_colour_marks (
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            release_key text NOT NULL,
            style_id    bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            colour      text NOT NULL,
            legend      text NOT NULL,
            source      text NOT NULL DEFAULT 'manual',
            updated_at  timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, release_key, style_id, colour)
        )""")
    op.execute("ALTER TABLE release_plan_sources ADD COLUMN legend_state jsonb")


def downgrade() -> None:
    op.execute("ALTER TABLE release_plan_sources DROP COLUMN legend_state")
    op.execute("DROP TABLE release_plan_colour_marks")
