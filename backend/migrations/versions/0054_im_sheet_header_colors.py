"""A colour on each heading of the IM Sheet, per season.

Asked for on 18 Dec 2026: "in IM, the header can be clicked and each time
changes the color. color list: Green, Yellow, Grey, Red, Blue, Pink, Red,
Black". The workbook's headings are coloured by hand to mark columns for
the team, so a colour is the season's and everybody sees it — not a
preference kept in one browser.

Green is the heading's own colour and is never stored: a heading with no
row here is green, and clicking one back round to green deletes its row.
`column_key` is the sheet's own key for the column (frontend imsheet.js);
the database does not know the list, which grows with the season's
operations and yarn slots.

Revision ID: 0054_im_sheet_header_colors
Revises: 0053_xs_factor_default
Create Date: 2026-12-18
"""
from alembic import op

revision = "0054_im_sheet_header_colors"
down_revision = "0053_xs_factor_default"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE im_sheet_header_colors (
            season_id  integer NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            column_key text    NOT NULL CHECK (length(column_key) BETWEEN 1 AND 80),
            color      text    NOT NULL CHECK (color IN
                ('yellow', 'grey', 'red', 'blue', 'pink', 'black')),
            updated_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (season_id, column_key)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE im_sheet_header_colors")
