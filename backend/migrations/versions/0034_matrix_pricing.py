"""The Pricing Matrix's own rows: finishing per channel, and NO X/L.

Under each style, F27 MATRIX PRICING prints two FAF / FAH rows and PB marks
a side on each. Row 1, above the WHLS, is the 000 channel; row 2, above the
retail, is SY (price-matrix DEFINITIONS §7 rule 5, BR-21). When she marks
the same side twice the IM writes a plain `FAF` or `FAH` into FINAL
FINISHING CATEGORY; when the sides differ it writes one per channel —
`FAH-000`, `FAF-SY`, or both in one cell. One column per row of the sheet,
so the card can show what she marked where.

`finishing_location` stays what it is: read from the `- FAF` / `- FAH`
suffix of DESCRIPTION, it says which way the style was COSTED, and before
PB decides an F27 style is costed both ways. These two say what was decided.

BOTH here is an IM that names both sides with no channel ("FAF & FAH" in
S25 and F25), not a guess.

`no_xl` is the note printed under some columns of the sheet, "NO X/L": the
style is not offered in X/L. The IM carries it in the DO NOT SELL IN SY
column of the style's rows ("NO X/L", "NO XL - HEAVY").

Revision ID: 0034_matrix_pricing
Revises: 0033_colorway_photo
Create Date: 2026-12-01
"""
from alembic import op

revision = "0034_matrix_pricing"
down_revision = "0033_colorway_photo"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE styles
            ADD COLUMN finishing_000 text,
            ADD COLUMN finishing_sy  text,
            ADD COLUMN no_xl boolean NOT NULL DEFAULT false
    """)
    op.execute("""
        ALTER TABLE styles
            ADD CONSTRAINT styles_finishing_000_ck
                CHECK (finishing_000 IN ('FAF', 'FAH', 'BOTH')),
            ADD CONSTRAINT styles_finishing_sy_ck
                CHECK (finishing_sy IN ('FAF', 'FAH', 'BOTH'))
    """)
    op.execute("COMMENT ON COLUMN styles.finishing_000 IS "
               "'Finishing PB decided for the 000 channel: row 1 of the "
               "Matrix Pricing sheet. From IM FINAL FINISHING CATEGORY.'")
    op.execute("COMMENT ON COLUMN styles.finishing_sy IS "
               "'Finishing PB decided for the SY channel: row 2 of the "
               "Matrix Pricing sheet. From IM FINAL FINISHING CATEGORY.'")
    op.execute("COMMENT ON COLUMN styles.no_xl IS "
               "'Not offered in X/L — the NO X/L note on the Matrix Pricing "
               "sheet, from the IM DO NOT SELL IN SY column.'")


def downgrade() -> None:
    op.execute("""
        ALTER TABLE styles
            DROP COLUMN no_xl,
            DROP COLUMN finishing_sy,
            DROP COLUMN finishing_000
    """)
