"""The collection inside a collection: HALLOWEEN in FALL, SKI & SNOW in LUXE.

30 Dec 2026, on the season summary: "just follow what is in the spreadsheet".
The SUMMARY MASTER workbook counts these apart, and nothing here said which
style is in which. `collection_part` is that for warehouse 000. For the store
it is `collection_sy`, which has been there since 0034 and was never filled.
Both hold more than one name with a comma between, because a style can stand
on two pages of the workbook.

What is filled in comes from the team's own matrix workbooks, F25 to S27: the
page, or the heading on the page, that a style stands under. It is matched on
season and style name and never writes over a name somebody has typed. The
styles in SALE and YR are left alone: the summary does not count those two.

A locked style is filled too, as in 0070: it says where the style already was.

Revision ID: 0071_collection_part
Revises: 0070_discuss_with_pb
Create Date: 2026-12-30
"""
import json
from pathlib import Path

import sqlalchemy as sa
from alembic import op

revision = "0071_collection_part"
down_revision = "0070_discuss_with_pb"
branch_labels = None
depends_on = None

_BOOK = Path(__file__).resolve().parent.parent / "0071_collections.json"


def _run(statement: str) -> None:
    rows = [{"season": season, "name": name, "part": part, "sy": sy}
            for season, styles in json.loads(_BOOK.read_text(encoding="utf-8")).items()
            for name, (part, sy) in styles.items()]
    op.execute("ALTER TABLE styles DISABLE TRIGGER style_lock_guard")
    op.get_bind().execute(sa.text(f"""
        WITH book AS (
            SELECT * FROM json_to_recordset(CAST(:rows AS json))
                AS b(season text, name text, part text, sy text))
        {statement}"""), {"rows": json.dumps(rows)})
    op.execute("ALTER TABLE styles ENABLE TRIGGER style_lock_guard")


def upgrade() -> None:
    op.execute("ALTER TABLE styles ADD COLUMN collection_part text")
    _run("""
        UPDATE styles s
           SET collection_part = b.part,
               collection_sy = COALESCE(NULLIF(s.collection_sy, ''), b.sy)
          FROM book b JOIN seasons se ON se.code = b.season
         WHERE s.season_id = se.id AND s.style_name = b.name
           AND NOT EXISTS (SELECT 1 FROM collections c
                            WHERE c.id = s.collection_id AND c.name IN ('SALE', 'YR'))""")


def downgrade() -> None:
    # Only what the upgrade wrote: a name typed since stays.
    _run("""
        UPDATE styles s SET collection_sy = NULL
          FROM book b JOIN seasons se ON se.code = b.season
         WHERE s.season_id = se.id AND s.style_name = b.name
           AND s.collection_sy = b.sy""")
    op.execute("ALTER TABLE styles DROP COLUMN collection_part")
