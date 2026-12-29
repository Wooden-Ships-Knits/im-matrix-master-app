"""The minutes an operation actually took, beside the minutes it was given.

Asked for on 11 Dec 2026, on the Operations section: "make two columns on
each parts. name it Actual and Target. the flow is the team set the actual
target first then later in time testing they will input it."

Target is the figure that was already there: `style_operations.minutes`, or
the season's standard where the style has no row of its own. Nothing about it
moves, and the costing goes on reading it.

Actual is new, and it is kept in a table of its own rather than in a column
beside the target. `style_operations` is not just a list of figures — the
costing view reads the EXISTENCE of a row there (`has_rows`, migration 0039)
as "this style has minutes of its own, do not use the estimate". A row made
only to hold an actual would flip that for every style that is costed from
an estimate today, and its price would change the moment somebody timed one
operation. Here a figure can be typed, corrected and taken away without the
costing ever seeing it.

One figure per style and operation: the time test is of the garment, not of
a colour of it. No row means not timed yet. 0 is a figure like any other.

Revision ID: 0051_operation_actuals
Revises: 0050_field_marks
Create Date: 2026-12-11
"""
from alembic import op

revision = "0051_operation_actuals"
down_revision = "0050_field_marks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE style_operation_actuals (
            style_id     bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            operation_id bigint NOT NULL REFERENCES operations(id),
            minutes      numeric(8,2) NOT NULL,
            PRIMARY KEY (style_id, operation_id)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE style_operation_actuals")
