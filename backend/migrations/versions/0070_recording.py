"""What the first sample of a style took and weighed, apart from its time test.

"It's not really a time test, it's just time recording. We're just recording
whatever amount of time it took to make that first one" (28 Dec 2026). The
tablets send both. The time test, seven garments against a target, is the
Actual of the style (0061, 0069). The recording is one garment and has no
target, so it is not an Actual: standing there, it was measured against the
target like one. ProtoTap shows it.

One row per figure: minutes of a panel or an operation, or kg of a size, by
the names app/time_test.py checks. No row means not recorded. Nothing that
costs reads this.

A locked style (0055) refuses these as it refuses every other change.

Revision ID: 0070_recording
Revises: 0069_weight_actuals
Create Date: 2026-12-30
"""
from alembic import op

revision = "0070_recording"
down_revision = "0069_weight_actuals"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE style_recordings (
            style_id  bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            part      text NOT NULL CHECK (part IN ('panels', 'operations', 'weights')),
            name      text NOT NULL,
            figure    numeric(10,5) NOT NULL,
            PRIMARY KEY (style_id, part, name)
        )""")
    op.execute("""
        CREATE TRIGGER style_lock_guard
          BEFORE INSERT OR UPDATE OR DELETE ON style_recordings
          FOR EACH ROW EXECUTE FUNCTION style_child_lock_guard('style_id')""")


def downgrade() -> None:
    op.execute("DROP TABLE style_recordings")
