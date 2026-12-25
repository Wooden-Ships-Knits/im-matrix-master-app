"""A Matrix Master card split in two, one per reps' colour.

Asked for on 23 Dec 2026: a style with two colours above the thin black rule
(the reps' colours, two allowed since the same day) can be split, so the
sheet shows it as two cards side by side, "20-A" and "20-B". 20-A keeps the
first reps' colour and everything below the rule; 20-B shows the second
reps' colour, on that colour's own photo when it has one.

One style, one row: the split is how the card is DRAWN, not a second style.
It is stored so everyone sees the same sheet and it prints the same way.
A split style that no longer has two reps' colours is drawn as one card;
the flag waits for the second colour to come back.

Free under the style lock, like matrix_order: it is where the card sits on
the sheet, not something about the garment.

Revision ID: 0056_matrix_split
Revises: 0055_style_lock
Create Date: 2026-12-23
"""
from alembic import op

revision = "0056_matrix_split"
down_revision = "0055_style_lock"
branch_labels = None
depends_on = None

MESSAGE = "% is locked. Unlock it in the style editor to change it."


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


FREE_0055 = ["locked_at", "locked_by", "matrix_order", "matrix_parked",
             "syav_order", "av000_order", "product_id", "updated_at", "version"]


def upgrade() -> None:
    op.execute("ALTER TABLE styles"
               " ADD COLUMN matrix_split boolean NOT NULL DEFAULT false")
    op.execute(_guard(FREE_0055 + ["matrix_split"]))


def downgrade() -> None:
    op.execute(_guard(FREE_0055))
    op.execute("ALTER TABLE styles DROP COLUMN matrix_split")
