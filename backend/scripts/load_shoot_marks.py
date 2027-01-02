"""Bring the workbook's shoot marks onto the Shoot Matrix.

shoot_marks.json was read on 2 Jan 2027 out of "F27 SHOOT MATRIX.xlsx" and
"S27 - ALL SHOOT - MATRIX.xlsx": the circles, model letters, CC, AI, check
marks, stars, NEED NEW PHOTO and notes drawn on each picture, by season, collection,
style and colour.

    python -m scripts.load_shoot_marks           what it would do
    python -m scripts.load_shoot_marks --apply   do it

Run it from /app. A colour that has a plan already keeps it, so doing it
twice does nothing the second time. Locked styles are left as they are.
"""
import json
import sys
from pathlib import Path

from psycopg import Rollback
from psycopg.types.json import Jsonb

from app import repo
from app.db import pool, transaction

FILE = Path(__file__).with_name("shoot_marks.json")


def main(apply: bool) -> None:
    pool.open()
    done, kept, missing, locked = {}, 0, [], set()
    with transaction() as conn, conn.cursor() as cur:
        for m in json.loads(FILE.read_text(encoding="utf-8")):
            plan = repo.shoot_plan(m["shoot"])
            cur.execute("""
                SELECT cw.id, cw.shoot, s.locked_at IS NOT NULL, s.id,
                       cw.id = (SELECT f.id FROM style_colorways f WHERE f.style_id = s.id
                                 ORDER BY f.sort_order, f.ws_tag_color LIMIT 1)
                  FROM style_colorways cw
                  JOIN styles s ON s.id = cw.style_id
                  JOIN seasons se ON se.id = s.season_id
                  LEFT JOIN collections c ON c.id = s.collection_id
                 WHERE se.code = %s AND c.name IS NOT DISTINCT FROM %s
                   AND s.style_name = %s AND cw.ws_tag_color = %s
            """, (m["season"], m["collection"], m["style"], m["colour"]))
            found = cur.fetchall()
            if not found:
                missing.append(f"{m['season']} {m['style']} · {m['colour']}")
            for cw_id, was, is_locked, style_id, first in found:
                if was:
                    kept += 1
                elif is_locked:
                    locked.add(f"{m['season']} {m['style']}")
                else:
                    cur.execute("UPDATE style_colorways SET shoot = %s WHERE id = %s",
                                (Jsonb(plan), cw_id))
                    done[m["season"]] = done.get(m["season"], 0) + 1
                    # The first colour's picture is the style's own, and so
                    # is its flag (repo.set_colorway_needs_photo).
                    if m.get("need_new_photo") and first:
                        cur.execute("UPDATE styles SET needs_photo = true WHERE id = %s", (style_id,))
                    elif m.get("need_new_photo"):
                        cur.execute("UPDATE style_colorways SET needs_photo = true WHERE id = %s", (cw_id,))
        for season, n in sorted(done.items()):
            print(f"{season}: {n} colours marked")
        print(f"{kept} colours had a plan already and keep it")
        for title, names in (("Not in the app", missing), ("Locked", sorted(locked))):
            if names:
                print(f"{title}: {len(names)}")
                print("\n".join(f"  {n}" for n in names))
        if not apply:
            print("Nothing was changed. Add --apply to do it.")
            raise Rollback()


if __name__ == "__main__":
    main("--apply" in sys.argv[1:])
