"""Take the YR and SALE collections out of the app.

30 Dec 2026: "it is in the matrix but it is not meant to be created. it just
for doodling by the team". The styles go the way the trash bin sends them, so
each one is in its season's CXL with everything it had.

A style whose real card is in another collection of the same season first
gives that card its sales, colour by colour, when the card has none.

    python -m scripts.remove_yr_sale           what it would do
    python -m scripts.remove_yr_sale --apply   do it

Run it from /app. Doing it twice does nothing the second time.
"""
import sys

from psycopg import Rollback
from psycopg.rows import dict_row

from app import repo
from app.db import pool, transaction

NAMES = ["YR", "SALE"]

_STYLES = """
    SELECT s.id, s.style_name AS name, se.code AS season, c.name AS collection
      FROM styles s
      JOIN seasons se ON se.id = s.season_id
      JOIN collections c ON c.id = s.collection_id
     WHERE c.name = ANY(%s) ORDER BY se.code, c.name, s.style_name"""

_MOVE = """
    UPDATE style_sales x
       SET style_id = t.id, colorway_id = tc.id
      FROM styles g
      JOIN styles t ON t.season_id = g.season_id AND t.product_id = g.product_id
                   AND t.id <> ALL(%(ids)s)
      JOIN style_colorways gc ON gc.style_id = g.id
      JOIN style_colorways tc ON tc.style_id = t.id AND tc.ws_tag_color = gc.ws_tag_color
     WHERE g.id = ANY(%(ids)s) AND x.style_id = g.id AND x.colorway_id = gc.id
       AND NOT EXISTS (SELECT 1 FROM style_sales y WHERE y.style_id = t.id)
 RETURNING t.style_name AS name, x.quantity"""


def main(apply: bool) -> None:
    pool.open()
    with transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(_STYLES, (NAMES,))
        styles = cur.fetchall()
        by = {}
        for s in styles:
            by.setdefault(f"{s['season']} {s['collection']}", []).append(s["name"])
        for block, names in by.items():
            print(f"{block}: {len(names)} styles")
        ids = [s["id"] for s in styles]
        if ids:
            repo.refuse_if_locked(*ids)
            cur.execute(_MOVE, {"ids": ids})
            moved = cur.fetchall()
            print(f"sales given to the real card: {sum(m['quantity'] for m in moved)} pieces,"
                  f" {sorted({m['name'] for m in moved})}")
            for sid in ids:
                repo._delete_into_cxl(cur, sid, "YR and SALE clean-up")
        cur.execute("DELETE FROM collections WHERE name = ANY(%s)", (NAMES,))
        print(f"{len(ids)} styles to CXL, {cur.rowcount} collections removed")
        if not apply:
            print("Nothing was changed. Add --apply to do it.")
            raise Rollback()


if __name__ == "__main__":
    main("--apply" in sys.argv[1:])
