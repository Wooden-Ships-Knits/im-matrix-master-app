"""Notes on the styles of the release plan.

Two kinds. `release_plan_styles.sheet_note` is what the sheet's INDEX says in
its "TBD COLORS" column ("TBD COLOR", "TBD STYLE & COLOR"), rewritten with
every sync like the rest of that table. `release_plan_notes` is what the team
writes in PDM, one note per style per release — the same style can carry a
different note in its second release. It is keyed by the release's key
(`cal-<calendar id>` or `tab-<gid>`), not by a release_plans row, because a
sync replaces those rows and a note must outlive it.

Numbered 0037 so that, carried onto feat/dev-environment (whose 0034 and 0035
are its own, with the release plan at 0036), it keeps its place; here it
follows 0034_release_plan.

Revision ID: 0037_release_plan_notes
Revises: 0034_release_plan
Create Date: 2026-12-03
"""
from alembic import op

revision = "0037_release_plan_notes"
down_revision = "0034_release_plan"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE release_plan_styles ADD COLUMN sheet_note text")
    op.execute("""
        CREATE TABLE release_plan_notes (
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            release_key text NOT NULL,
            style_id    bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            note        text NOT NULL,
            updated_at  timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, release_key, style_id)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_notes")
    op.execute("ALTER TABLE release_plan_styles DROP COLUMN sheet_note")
