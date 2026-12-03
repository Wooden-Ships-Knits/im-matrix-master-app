"""Give every style photo a name you can read.

Runs INSIDE the backend container, on whichever machine's database and
uploads volume it finds:

    docker compose … exec -T backend python \\
      /app/source/notebooks/rename_photos.py [--dry]

    <season>/<style-name>_<sample-colour>.jpg
    f27/voyage-vintage-crew-chunky_red-paprika-kale-green-marled.jpg

They arrived as `<style_id>-<random>.jpg`, which is right for a photo
somebody uploads — it can never collide and never leaks a filename —
and wrong for 1,666 of them imported at once, where the only way to
find a garment's picture in a bucket is to know its id.

THE COLOUR is the one the sample was knitted in: the Salesforce SKU
ending "-S", which is already in this database as the colourway in the
`sample` band. 663 styles have no such SKU and are named for the style
alone.

THE SEASON is a folder because the names are not unique without it —
`crop-boyfriend-crew-cotton` has run in nine seasons, and 277 of the
1,666 photos would otherwise overwrite each other. Two styles sharing
a name INSIDE one season (48 of them) keep the style id on the end,
which is the only thing that tells them apart.

Re-runnable: a photo already at its new name is left alone.
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, '/app')

from app.db import pool, transaction                    # noqa: E402
from app.settings import settings                       # noqa: E402


def slug(text: str) -> str:
    """"RED PAPRIKA/KALE GREEN MARL" -> "red-paprika-kale-green-marl"."""
    return re.sub(r'[^a-z0-9]+', '-', str(text or '').lower()).strip('-')


def wanted() -> list[tuple[int, str, str]]:
    """[(style_id, old file name, new path)] for every style with a photo."""
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT s.id, s.photo_url, lower(se.code), s.style_name,
                       (SELECT cw.ws_tag_color FROM style_colorways cw
                         WHERE cw.style_id = s.id AND cw.zone = 'sample'
                         ORDER BY cw.sort_order, cw.ws_tag_color LIMIT 1)
                  FROM styles s JOIN seasons se ON se.id = s.season_id
                 WHERE s.photo_url IS NOT NULL
                 ORDER BY s.id
            """)
            rows = cur.fetchall()

    # Count the names first: the id only goes on the ones that need it,
    # so a style that is alone keeps the name a person would guess.
    names = defaultdict(list)
    for style_id, url, season, name, colour in rows:
        stem = slug(name) + (f'_{slug(colour)}' if colour else '')
        names[(season, stem)].append(style_id)

    out = []
    for style_id, url, season, name, colour in rows:
        stem = slug(name) + (f'_{slug(colour)}' if colour else '')
        if len(names[(season, stem)]) > 1:
            stem = f'{stem}_{style_id}'
        old = url.rsplit('/', 1)[-1]
        ext = Path(old).suffix.lower() or '.jpg'
        out.append((style_id, old, f'{season}/{stem}{ext}'))
    return out


def main() -> None:
    dry = '--dry' in sys.argv
    pool.open()
    folder = Path(settings.upload_dir)
    plan = wanted()

    moved = already = missing = 0
    for style_id, old, new in plan:
        here, there = folder / old, folder / new
        if there.exists() and not here.exists():
            already += 1
            continue
        if not here.exists():
            missing += 1
            print(f'   ! no file for style {style_id}: {old}')
            continue
        if dry:
            moved += 1
            continue
        there.parent.mkdir(parents=True, exist_ok=True)
        here.rename(there)
        moved += 1

    if not dry:
        with transaction() as conn:
            with conn.cursor() as cur:
                for style_id, _old, new in plan:
                    cur.execute(
                        'UPDATE styles SET photo_url = %s WHERE id = %s',
                        (f'/uploads/{new}', style_id))

    print(f"{'would move' if dry else 'moved'} {moved},"
          f" already named {already}, missing {missing},"
          f" of {len(plan)} photos")
    if plan:
        print(f'   e.g. {plan[0][1]}  ->  {plan[0][2]}')


if __name__ == '__main__':
    main()
