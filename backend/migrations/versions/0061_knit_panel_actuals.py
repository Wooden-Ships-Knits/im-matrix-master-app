"""The minutes a knitted panel actually took, sent by the time test.

The time test's tablets time every panel and every step of a garment. A
step's minutes have a place since 0051; a panel's had none, and they do not belong in styles.knit_*_min (0058): those are what
the knitting is COSTED on, so a time written there would change a price.

One row per style and panel, in minutes for one garment. The panels are the
ten of the paper form (app/prototap.py, PANELS) and not the five boxes of
0058: the time test times a rib apart from its panel, and both sleeves as
one figure. No row means not timed. Nothing that costs reads this.

A locked style (0055) refuses these as it refuses every other change.

Revision ID: 0061_knit_panel_actuals
Revises: 0060_merge_tbd_placement
Create Date: 2026-12-29
"""
from alembic import op

revision = "0061_knit_panel_actuals"
down_revision = "0060_merge_tbd_placement"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE style_knit_actuals (
            style_id bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            panel    text NOT NULL,
            minutes  numeric(8,2) NOT NULL,
            PRIMARY KEY (style_id, panel)
        )""")
    op.execute("""
        CREATE TRIGGER style_lock_guard
          BEFORE INSERT OR UPDATE OR DELETE ON style_knit_actuals
          FOR EACH ROW EXECUTE FUNCTION style_child_lock_guard('style_id')""")


def downgrade() -> None:
    op.execute("DROP TABLE style_knit_actuals")
