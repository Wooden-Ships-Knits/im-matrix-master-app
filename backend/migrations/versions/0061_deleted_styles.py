"""CXL: the styles that were deleted.

Asked for on 29 Dec 2026: "when a style is dragged to trashbin and deleted,
can we have like trashbin CXL collection so we know the deleted historical".
CXL is the workbooks' own name for the tab their cancelled styles are on.

A deleted style still leaves `styles`. Some ninety queries read that table,
and a cancelled style kept in it would have to be left out of every one of
them (the costing, the release plan, the Salesforce list, the IM Sheet).
Here nothing else can come across it.

  data   every row that went with the style, by table, as it was: the style,
         its colourways and their yarns, sizes, minutes, sales. Written by
         repo._style_snapshot. Kept whole because after the delete there is
         no other copy.

style_id is what the style's id was, and is not a foreign key: there is no
such style any more.

Revision ID: 0061_deleted_styles
Revises: 0060_merge_tbd_placement
Create Date: 2026-12-29
"""
from alembic import op

revision = "0061_deleted_styles"
down_revision = "0060_merge_tbd_placement"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE deleted_styles (
          id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          style_id    bigint      NOT NULL,
          season      text        NOT NULL,
          collection  text,
          style_name  text        NOT NULL,
          photo_url   text,
          deleted_at  timestamptz NOT NULL DEFAULT now(),
          deleted_by  text,
          data        jsonb       NOT NULL
        )""")
    op.execute("CREATE INDEX deleted_styles_season_idx"
               " ON deleted_styles (season, deleted_at DESC)")


def downgrade() -> None:
    op.execute("DROP TABLE deleted_styles")
