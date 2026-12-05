"""Photos uploaded on the release plan, each tagged with the styles in it.

One photo can show several styles — a model in two sweaters, a flat lay of
three — so a photo is a row of its own and its styles are tags, at least
one. A tag may name the colour the style is in on that photo. The file is
in the season's release-plan folder (s27/release-plan/…, view.py), and the
styles' own photos are left alone: a group shot is not a product photo.

Revision ID: 0038_release_plan_photos
Revises: 0037_release_plan_notes
Create Date: 2026-12-03
"""
from alembic import op

revision = "0038_release_plan_photos"
down_revision = "0037_release_plan_notes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_photos (
            id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            season_id   bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            path        text NOT NULL,
            uploaded_at timestamptz NOT NULL DEFAULT now()
        )""")
    op.execute("""
        CREATE TABLE release_plan_photo_styles (
            photo_id bigint NOT NULL REFERENCES release_plan_photos(id) ON DELETE CASCADE,
            style_id bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            colour   text,
            PRIMARY KEY (photo_id, style_id)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_photo_styles")
    op.execute("DROP TABLE release_plan_photos")
