"""The release plan: the Marketing Calendar's releases, with the styles each
season's release-plan Google Sheet puts in them.

Three tables. `release_plan_sources` is one row per season: which sheet (from
RELEASE_PLAN_SHEETS, if any), when it was last synced, what that sync could
not place, and the colour photos it found. `release_plans` is one row per
release, keyed `cal-<calendar id>` when the calendar has it — the id the
Blast Planner joins on — or `tab-<sheet gid>` for a tab the calendar does
not. `release_plan_styles` says which styles go out in which release, and
from which tab. Colours are not stored: a style shows its SY-AV colours,
each with the photo the bucket has under its name
(docs/superpowers/specs/2026-12-03-release-plan-design.md, D1, D6, D7).

A sync replaces a season's releases in one transaction.

Revision ID: 0034_release_plan
Revises: 0033_colorway_photo
Create Date: 2026-12-03
"""
from alembic import op

revision = "0034_release_plan"
down_revision = "0033_colorway_photo"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_sources (
            season_id      bigint PRIMARY KEY REFERENCES seasons(id) ON DELETE CASCADE,
            spreadsheet_id text,
            synced_at      timestamptz,
            problems       jsonb NOT NULL DEFAULT '[]'::jsonb,
            -- The photo names under <season>/colours/ at the last sync:
            -- colour photos are found by name, not linked (view.py).
            colour_photos  jsonb NOT NULL DEFAULT '[]'::jsonb,
            last_error     text,
            last_error_at  timestamptz
        )""")
    op.execute("""
        CREATE TABLE release_plans (
            id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            season_id      bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            key            text NOT NULL,
            calendar_id    text,
            sheet_gid      bigint,
            name           text NOT NULL,
            tabs           text[] NOT NULL DEFAULT '{}',
            date           date,
            end_date       date,
            tentative      boolean NOT NULL,
            cancelled      boolean NOT NULL DEFAULT false,
            sort_order     int NOT NULL,
            UNIQUE (season_id, key)
        )""")
    op.execute("CREATE INDEX release_plans_date ON release_plans (date)")
    op.execute("""
        CREATE TABLE release_plan_styles (
            release_plan_id bigint NOT NULL REFERENCES release_plans(id) ON DELETE CASCADE,
            style_id        bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            slot            smallint NOT NULL CHECK (slot IN (1, 2)),
            sheet_row       int NOT NULL,
            tab             text NOT NULL,
            PRIMARY KEY (release_plan_id, style_id)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_styles")
    op.execute("DROP TABLE release_plans")
    op.execute("DROP TABLE release_plan_sources")
