"""The release plan, synced from each season's release-plan Google Sheet.

Three tables. `release_plan_sources` is one row per season: which sheet, when
it was last read, and what that read could not place. `release_plans` is one
row per release tab, keyed by the tab's gid — Google keeps a gid when a tab
is renamed, so it is also the id the Blast Planner holds. `release_plan_styles`
says which styles go out in which release. Colours are not stored: a style
shows its SY-AV colours, because the sheet does not say which, and each
colour's photo is found in the bucket by its name
(docs/superpowers/specs/2026-12-03-release-plan-design.md, D1 and D6).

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
            spreadsheet_id text NOT NULL,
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
            sheet_gid      bigint NOT NULL,
            name           text NOT NULL,
            date           date,
            end_date       date,
            tentative      boolean NOT NULL,
            cancelled      boolean NOT NULL DEFAULT false,
            calendar_ids   text[] NOT NULL DEFAULT '{}',
            calendar_names text[] NOT NULL DEFAULT '{}',
            sort_order     int NOT NULL,
            UNIQUE (season_id, sheet_gid)
        )""")
    op.execute("CREATE INDEX release_plans_date ON release_plans (date)")
    op.execute("""
        CREATE TABLE release_plan_styles (
            release_plan_id bigint NOT NULL REFERENCES release_plans(id) ON DELETE CASCADE,
            style_id        bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            slot            smallint NOT NULL CHECK (slot IN (1, 2)),
            sheet_row       int NOT NULL,
            PRIMARY KEY (release_plan_id, style_id)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_styles")
    op.execute("DROP TABLE release_plans")
    op.execute("DROP TABLE release_plan_sources")
