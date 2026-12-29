"""Where a style sits on Placement, when somebody has placed it.

Placement is the sheet the line sheet is laid out from (Sales Rep until
28 Dec 2026): a picture and a name per reps' colour, moved around until the
page looks right. From the meeting with Paola: "what I do that I need to
still be able to do is move things around ... my placement is my plan".

The same rule as syav_order and av000_order (0036): null follows the Matrix
Master, a number was put there by a drag on that sheet, and a whole
collection is numbered at a time. A column of its own, because laying out
the line sheet must not rewrite the running order the team agreed on.

Free under the style lock, like the other orders: it is where the card sits
on a sheet, not something about the garment, and a locked style in the
middle of a block must not stop the rest moving.

Revision ID: 0059_placement_order
Revises: 0058_knit_panel_minutes
Create Date: 2026-12-28
"""
from alembic import op

revision = "0059_placement_order"
down_revision = "0058_knit_panel_minutes"
branch_labels = None
depends_on = None

MESSAGE = "% is locked. Unlock it in the style editor to change it."

# What a locked style may still change, as 0056_matrix_split left it.
FREE_0056 = ["locked_at", "locked_by", "matrix_order", "matrix_parked",
             "syav_order", "av000_order", "product_id", "updated_at", "version",
             "matrix_split"]


def _guard(free: list[str]) -> str:
    names = ", ".join(f"'{c}'" for c in free)
    return f"""
        CREATE OR REPLACE FUNCTION style_lock_guard() RETURNS trigger
        LANGUAGE plpgsql AS $$
        DECLARE
          free text[] := ARRAY[{names}];
        BEGIN
          IF OLD.locked_at IS NULL THEN
            RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
          END IF;
          IF TG_OP = 'DELETE'
             OR (to_jsonb(NEW) - free) IS DISTINCT FROM (to_jsonb(OLD) - free)
          THEN
            RAISE EXCEPTION '{MESSAGE}', OLD.style_name
              USING ERRCODE = 'SL423';
          END IF;
          RETURN NEW;
        END $$"""


def upgrade() -> None:
    op.execute("ALTER TABLE styles ADD COLUMN placement_order integer")
    op.execute("COMMENT ON COLUMN styles.placement_order IS "
               "'Where this style sits on the Placement sheet. Null means it "
               "has not been placed there and follows styles.matrix_order "
               "instead. Positions are rewritten a whole collection at a "
               "time, so the numbers are 1..n with no gaps.'")
    op.execute(_guard(FREE_0056 + ["placement_order"]))


def downgrade() -> None:
    op.execute(_guard(FREE_0056))
    op.execute("ALTER TABLE styles DROP COLUMN placement_order")
