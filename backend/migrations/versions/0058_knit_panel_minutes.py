"""The knitting minutes, panel by panel; the total is their sum.

Asked for on 28 Dec 2026, over "Knit minutes / pc" on Operations: five boxes
beside it (left sleeve, right sleeve, front, back, collar placket), and the
total "now cant be entered but rather a sum from these. for what is already
written there let it be".

The total stays where every reader has it, styles.knit_minutes_dev: the
costing view, the IM Sheet, the exports. A trigger keeps it equal to the
panels, because it is written from the style editor, the Costing input,
ProtoTap and the importers, and a sum worked out in one of them is a sum the
others can contradict.

  * no panel entered: the total is left exactly as it is. That is all 1,452
    styles that had one on the day this was made
  * any panel entered: the total is their sum, whatever was sent
  * the last panel emptied: the total was only their sum, so it goes too

Revision ID: 0058_knit_panel_minutes
Revises: 0057_merge_split_prototap
Create Date: 2026-12-28
"""
from alembic import op

revision = "0058_knit_panel_minutes"
down_revision = "0057_merge_split_prototap"
branch_labels = None
depends_on = None

# As repo.FLAT and frontend/src/ops.js (KNIT_PANELS) have them.
PANELS = ("knit_left_sleeve_min", "knit_right_sleeve_min", "knit_front_min",
          "knit_back_min", "knit_collar_min")


def _any(row: str) -> str:
    return "num_nonnulls(" + ", ".join(f"{row}.{p}" for p in PANELS) + ") > 0"


def upgrade() -> None:
    op.execute("ALTER TABLE styles "
               + ", ".join(f"ADD COLUMN {p} numeric(8,2)" for p in PANELS))
    total = " + ".join(f"COALESCE(NEW.{p}, 0)" for p in PANELS)
    op.execute(f"""
        CREATE FUNCTION knit_panels_total() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          IF {_any('NEW')} THEN
            NEW.knit_minutes_dev := {total};
          ELSIF TG_OP = 'UPDATE' THEN
            IF {_any('OLD')}
               AND NEW.knit_minutes_dev IS NOT DISTINCT FROM OLD.knit_minutes_dev
            THEN
              NEW.knit_minutes_dev := NULL;
            END IF;
          END IF;
          RETURN NEW;
        END $$""")
    op.execute("""
        CREATE TRIGGER knit_panels_total
          BEFORE INSERT OR UPDATE ON styles
          FOR EACH ROW EXECUTE FUNCTION knit_panels_total()""")


def downgrade() -> None:
    op.execute("DROP TRIGGER knit_panels_total ON styles")
    op.execute("DROP FUNCTION knit_panels_total()")
    op.execute("ALTER TABLE styles "
               + ", ".join(f"DROP COLUMN {p}" for p in PANELS))
