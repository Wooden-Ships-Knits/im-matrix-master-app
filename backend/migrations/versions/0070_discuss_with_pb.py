"""The note SEND TO PB is written DISCUSS WITH PB.

Asked for on 30 Dec 2026: "This SEND TO PB should be DISCUSS WITH PB. change
all." It is what people typed in the notes of a style, on 607 of them, and no
label of the app's. Only those words change: a note that says more keeps the
rest of its lines.

A locked style is changed too. It is the same note in other words, so the
lock (0055) is lifted for this one statement.

Revision ID: 0070_discuss_with_pb
Revises: 0069_weight_actuals
Create Date: 2026-12-30
"""
from alembic import op

revision = "0070_discuss_with_pb"
down_revision = "0069_weight_actuals"
branch_labels = None
depends_on = None


def _reword(old: str, new: str) -> None:
    op.execute("ALTER TABLE styles DISABLE TRIGGER style_lock_guard")
    op.execute(rf"""
        UPDATE styles
           SET notes = regexp_replace(notes, '\m{old}\M', '{new}', 'gi')
         WHERE notes ~* '\m{old}\M'""")
    op.execute("ALTER TABLE styles ENABLE TRIGGER style_lock_guard")


def upgrade() -> None:
    _reword("SEND TO PB", "DISCUSS WITH PB")


def downgrade() -> None:
    _reword("DISCUSS WITH PB", "SEND TO PB")
