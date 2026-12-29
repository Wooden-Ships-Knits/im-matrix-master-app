"""Edit history, and repeats that wait for approval.

Both from the 29 Dec 2026 meeting checklist.

style_changes: "keep edit-history audit log". Until now only a rename was
kept (name_history). One row per save that changed something: who, when, and
each field with what it said before and after (app/changes.py). style_id is
not a foreign key, so the history of a deleted style is still there.

styles.repeat_pending: a style brought in from a past season is yellow until
somebody approves it. Styles that exist already are not asked about: nobody
said they were waiting.

Revision ID: 0065_checklist_builds
Revises: 0064_merge_numbered_yarn
Create Date: 2026-12-29
"""
from alembic import op

revision = "0065_checklist_builds"
down_revision = "0064_merge_numbered_yarn"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE style_changes (
          id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
          style_id   bigint      NOT NULL,
          style_name text        NOT NULL,
          season     text,
          at         timestamptz NOT NULL DEFAULT now(),
          by         text,
          place      text        NOT NULL,
          changes    jsonb       NOT NULL
        )""")
    op.execute("CREATE INDEX style_changes_style_idx ON style_changes (style_id, at DESC)")
    op.execute("""
        ALTER TABLE styles
          ADD COLUMN repeat_pending     boolean NOT NULL DEFAULT false,
          ADD COLUMN repeat_approved_by text,
          ADD COLUMN repeat_approved_at timestamptz""")


def downgrade() -> None:
    op.execute("""
        ALTER TABLE styles
          DROP COLUMN repeat_approved_at,
          DROP COLUMN repeat_approved_by,
          DROP COLUMN repeat_pending""")
    op.execute("DROP TABLE style_changes")
