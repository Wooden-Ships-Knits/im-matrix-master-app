"""Double photos from the shoot's Dropbox, for the release plan.

A double is one picture of two styles or more (release_plan/doubles.py).
PDM keeps:

- release_plan_dropbox: per season, the Dropbox folder read, the cursor that
  asks Dropbox for what changed since, and how the last read went;
- release_plan_dropbox_files: the season's double photos as Dropbox lists
  them — their files only, a few thousand rows, never the photos;
- release_plan_doubles: each double copied into PDM's photos (s27/doubles/…),
  one row per picture (its content hash);
- release_plan_double_styles: the styles in it, with their colours on it.
  Worked out again on every read, from the files and the season's styles.

Revision ID: 0040_release_plan_doubles
Revises: 0039_release_plan_board
Create Date: 2026-12-04
"""
from alembic import op

revision = "0040_release_plan_doubles"
down_revision = "0039_release_plan_board"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_dropbox (
            season_id     bigint PRIMARY KEY REFERENCES seasons(id) ON DELETE CASCADE,
            folder        text NOT NULL,
            cursor        text,
            listed_at     timestamptz,
            pending       int NOT NULL DEFAULT 0,
            unknown       jsonb NOT NULL DEFAULT '[]',
            last_error    text,
            last_error_at timestamptz
        )""")
    op.execute("""
        CREATE TABLE release_plan_dropbox_files (
            season_id    bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            path_lower   text NOT NULL,
            path_display text NOT NULL,
            name         text NOT NULL,
            content_hash text NOT NULL,
            size         bigint,
            PRIMARY KEY (season_id, path_lower)
        )""")
    op.execute("""
        CREATE TABLE release_plan_doubles (
            id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            season_id    bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            content_hash text NOT NULL,
            shot         text NOT NULL,
            path         text NOT NULL,
            imported_at  timestamptz NOT NULL DEFAULT now(),
            UNIQUE (season_id, content_hash)
        )""")
    op.execute("""
        CREATE TABLE release_plan_double_styles (
            double_id bigint NOT NULL REFERENCES release_plan_doubles(id) ON DELETE CASCADE,
            style_id  bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            colours   text[] NOT NULL DEFAULT '{}',
            PRIMARY KEY (double_id, style_id)
        )""")
    op.execute("CREATE INDEX ON release_plan_double_styles (style_id)")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_double_styles")
    op.execute("DROP TABLE release_plan_doubles")
    op.execute("DROP TABLE release_plan_dropbox_files")
    op.execute("DROP TABLE release_plan_dropbox")
