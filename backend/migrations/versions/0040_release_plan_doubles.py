"""Double photos from the shoot's Dropbox, for the release plan.

A double is one picture of two styles or more (release_plan/doubles.py).
They are read from the season's own shoot folder (27SPRING) and from the
folders of the seasons its repeat styles come from (26FALL, 26SPRING): a
repeat's double photos were taken the season it was new. PDM keeps:

- release_plan_dropbox: per season, how the last read went;
- release_plan_dropbox_folders: per season and folder, the cursor that asks
  Dropbox for what changed since;
- release_plan_dropbox_files: the double photos' files as Dropbox lists them
  — names and hashes, never the photos;
- release_plan_doubles: each double copied into PDM's photos (s27/doubles/…),
  one row per picture (its content hash), and the shoot it is from;
- release_plan_double_styles: the styles in it, with their colours on it.
  Worked out again on every read, from the files and the season's styles;
- release_plan_repeat_photos: a repeat colour's single photo from an earlier
  shoot, copied (s27/repeats/…) for a colour PDM has no photo of.

The files kept are the doubles, and the single photos in the folders of the
season's repeat styles (`kind`); `wanted` on a folder says for which names,
so a change in the season's repeats lists the folder again.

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
            listed_at     timestamptz,
            pending       int NOT NULL DEFAULT 0,
            unknown       jsonb NOT NULL DEFAULT '[]',
            last_error    text,
            last_error_at timestamptz
        )""")
    op.execute("""
        CREATE TABLE release_plan_dropbox_folders (
            season_id bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            folder    text NOT NULL,
            cursor    text,
            wanted    text,
            listed_at timestamptz,
            PRIMARY KEY (season_id, folder)
        )""")
    op.execute("""
        CREATE TABLE release_plan_dropbox_files (
            season_id    bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            folder       text NOT NULL,
            kind         text NOT NULL DEFAULT 'double',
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
            shoot        text NOT NULL DEFAULT '',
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
    op.execute("""
        CREATE TABLE release_plan_repeat_photos (
            season_id    bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            style_id     bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            colour       text NOT NULL,
            content_hash text NOT NULL,
            shoot        text NOT NULL,
            path         text NOT NULL,
            imported_at  timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, style_id, colour)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_repeat_photos")
    op.execute("DROP TABLE release_plan_double_styles")
    op.execute("DROP TABLE release_plan_doubles")
    op.execute("DROP TABLE release_plan_dropbox_files")
    op.execute("DROP TABLE release_plan_dropbox_folders")
    op.execute("DROP TABLE release_plan_dropbox")
