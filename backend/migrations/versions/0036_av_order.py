"""Where a style sits on SY-AV and on 000-AV, when somebody has placed it.

The two availability sheets used to be read-only arrangements: they drew
the styles in `matrix_order` and numbered them 1, 2, 3 down the page.
That is the right DEFAULT — the Matrix Master is the running order the
team agreed on, and a sheet that opened in some other order would be a
second answer to the same question — but it is not always the right
final order. The AV sheets are shot and checked colour by colour, and
the person doing that wants the ones they are working on together.

So: null means "follow the Matrix Master", which is every row today and
most rows for ever. A number means somebody dragged a card on THAT
sheet, and when one card is placed the whole collection is renumbered
with it (see repo.set_av_order), so a block is either wholly placed or
wholly inherited — never a few numbered cards floating among unnumbered
ones.

Two columns rather than one, because the two sheets show different
subsets of the same season: a style selling on SY only is not on 000-AV
at all, and an order written on one sheet would leave holes in the
other. Shoot is deliberately not here — it keeps the Matrix Master
numbering, because its numbers are what the photographer calls out.

Revision ID: 0036_av_order
Revises: 0035_style_name_sy
Create Date: 2026-12-03
"""
from alembic import op

revision = "0036_av_order"
down_revision = "0035_style_name_sy"
branch_labels = None
depends_on = None

_WHY = (
    "Where this style sits on the {sheet} sheet. Null means it has not been "
    "placed there and follows styles.matrix_order instead — that is the "
    "default and the usual state. Positions are rewritten a whole collection "
    "at a time, so the numbers are 1..n with no gaps."
)


def upgrade() -> None:
    op.execute("ALTER TABLE styles ADD COLUMN syav_order integer")
    op.execute("ALTER TABLE styles ADD COLUMN av000_order integer")
    op.execute("COMMENT ON COLUMN styles.syav_order IS %s"
               % _lit(_WHY.format(sheet="SY-AV")))
    op.execute("COMMENT ON COLUMN styles.av000_order IS %s"
               % _lit(_WHY.format(sheet="000-AV")))


def downgrade() -> None:
    op.execute("ALTER TABLE styles DROP COLUMN av000_order")
    op.execute("ALTER TABLE styles DROP COLUMN syav_order")


def _lit(text: str) -> str:
    """A SQL string literal. The text is written above, not passed in, but
    quoting it properly costs one line and means a future edit containing an
    apostrophe cannot break the migration."""
    return "'" + text.replace("'", "''") + "'"
