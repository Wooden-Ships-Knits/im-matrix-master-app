"""What a finished garment actually weighed, sent by the time test.

The tablets weigh a garment when it is finished, after its last step is timed.
That does not belong in style_sizes.finished_wt_kg: the weight there is what
the style is COSTED on, so one written over it would change a price. Somebody
decides that, in the style editor or on ProtoTap (28 Dec 2026: "after we've
made seven, we get an average of the actual, and we re-update the weight").
Nor in a column beside it: a save of the editor writes the sizes anew.

One row per style and size, in kg of one garment. No row means not weighed.
Nothing that costs reads this.

A locked style (0055) refuses these as it refuses every other change.

Revision ID: 0069_weight_actuals
Revises: 0068_photo_extend
Create Date: 2026-12-30
"""
from alembic import op

revision = "0069_weight_actuals"
down_revision = "0068_photo_extend"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE style_weight_actuals (
            style_id  bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            size_id   bigint NOT NULL REFERENCES sizes(id),
            weight_kg numeric(10,5) NOT NULL,
            PRIMARY KEY (style_id, size_id)
        )""")
    op.execute("""
        CREATE TRIGGER style_lock_guard
          BEFORE INSERT OR UPDATE OR DELETE ON style_weight_actuals
          FOR EACH ROW EXECUTE FUNCTION style_child_lock_guard('style_id')""")


def downgrade() -> None:
    op.execute("DROP TABLE style_weight_actuals")
