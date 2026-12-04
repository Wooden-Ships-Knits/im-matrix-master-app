"""Point a machine's colourways at the colour photos already in the bucket.

    docker compose -f docker-compose.yml -f docker-compose.dev.yml \\
      exec -T backend python /app/source/notebooks/link_colour_photos.py S27

Reports and writes nothing. Add --go to set the rows.

NOTHING IS UPLOADED AND NOTHING IS READ FROM THE DRIVE. One bucket
serves every machine, so once load_sy_photos.py has put a season's
photos there, every other machine is only missing the column that
says where they are. This is that column.

HOW A COLOURWAY FINDS ITS PHOTO
By the name, which load_sy_photos.py built out of the same two facts
this reads back:

    uploads/<season>/colours/<style>_<colour>.jpg

both slugged. So a machine can work out the name its own row would
have and look for it, and nothing has to be carried between the two
but this file.

Two styles of one season can share a name — S27 has MARINA CREW MERCER
twice — and their photos carry the style id to tell them apart. An id
is the one thing that is NOT the same from one database to the next,
so those are matched on the stem instead, and only when exactly one
photo and one style answer to it. Anything ambiguous is reported.
"""
import re
import sys
from collections import defaultdict

sys.path.insert(0, '/app')

from app import photos, repo                           # noqa: E402
from app.db import pool, transaction                   # noqa: E402


def slug(text: str) -> str:
    """The spelling load_sy_photos.py and rename_photos.py both use."""
    return re.sub(r'[^a-z0-9]+', '-', str(text or '').lower()).strip('-')


def colourways(season: str) -> list[tuple]:
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT s.id, btrim(s.style_name), cw.ws_tag_color, cw.photo_url"
                "  FROM style_colorways cw"
                "  JOIN styles s ON s.id = cw.style_id"
                "  JOIN seasons se ON se.id = s.season_id"
                " WHERE se.code = %s"
                " ORDER BY s.style_name, cw.sort_order", (season,))
            return cur.fetchall()


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    go = '--go' in sys.argv
    season = (args[0] if args else 'S27').upper()
    pool.open()

    if not photos.on_gcs():
        sys.exit('This machine keeps photos on a volume, not in a bucket —'
                 ' there is nothing to link to.')

    prefix = f'uploads/{season.lower()}/colours/'
    have = {x.name[len(prefix):] for x in photos._bucket().list_blobs(prefix=prefix)}
    if not have:
        sys.exit(f'No photos under {prefix} in the bucket. Run'
                 f' load_sy_photos.py on the machine that has the workbook first.')

    rows = colourways(season)
    # How many styles of this season run a given name AND colour. The
    # id-suffixed photos can only be placed when the answer is one.
    runs = defaultdict(int)
    for _id, name, colour, _url in rows:
        runs[(name.upper(), colour.upper())] += 1

    done = {'set': 0, 'agreed': 0}
    problems = defaultdict(list)
    for style_id, name, colour, had in rows:
        stem = f'{slug(name)}_{slug(colour)}'
        file = next((f for f in (f'{stem}.jpg', f'{stem}.jpeg', f'{stem}.png')
                     if f in have), None)
        if not file:
            # The photo carries a style id because two styles of this
            # season share this name. Placeable only if one of them
            # runs this colour.
            like = sorted(f for f in have
                          if re.fullmatch(re.escape(stem) + r'_\d+\.(jpg|jpeg|png)', f))
            if len(like) == 1 and runs[(name.upper(), colour.upper())] == 1:
                file = like[0]
            elif like:
                problems['two styles of one name run this colour'].append(
                    f'{name} / {colour}')
                continue
            else:
                continue                 # simply has no photo in the bucket
        path = f'/uploads/{prefix[len("uploads/"):]}{file}'
        if had == path:
            done['agreed'] += 1
            continue
        if had:
            problems['already has a different photo, left alone'].append(
                f'{name} / {colour}')
            continue
        if go:
            repo.set_colorway_photo(style_id, colour, path)
        done['set'] += 1

    print(f"{season}{'' if go else ' (dry run — add --go to write them)'}:"
          f" {len(have)} colour photos in the bucket;"
          f" {done['set']} colourways {'pointed at one' if go else 'to point at one'},"
          f" {done['agreed']} already pointing at the one this would pick")
    for why, items in sorted(problems.items(), key=lambda kv: -len(kv[1])):
        print(f'   {len(items):>4}  {why}')
        for item in sorted(set(items))[:4]:
            print(f'           e.g. {item}')


if __name__ == '__main__':
    main()
