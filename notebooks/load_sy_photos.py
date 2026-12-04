"""Put the SY-AV workbook's per-COLOUR photos on their colourways.

Runs INSIDE the backend container, which is where the database and the
bucket credentials are:

    docker compose -f docker-compose.yml -f docker-compose.dev.yml \\
      exec -T backend python /app/source/notebooks/load_sy_photos.py S27

Reads notebooks/out/<SEASON>-colours.json and <SEASON>-colours/, written
by read_sy_av.py on the host, which is where the Drive is.

**It reports and writes nothing.** Add --go to actually store them.
Nothing here can be undone by running it again: a photo it overwrites
is gone from the row, so the dry run is the default and the writing
is the thing you ask for.

----------------------------------------------------------------------
HOW A PHOTO FINDS ITS COLOURWAY

The workbook labels each picture "<STYLE><space><COLOUR>", run
together with no separator — "MAUI V CHUNKY COTTON BLEACH DENIM". It
cannot be split on anything, because both halves contain spaces and
neither has a fixed word count.

So it is split by WHAT WE KNOW: the season's own style names, longest
first. "MAUI V CHUNKY COTTON" is a style this season has, the rest is
the colour, and that colour then has to be one this style actually
runs in. A label that splits at no style, or whose remainder is not a
colour of the style it split at, is reported rather than guessed at —
these photographs are the record, and hanging one on the wrong colour
is worse than not hanging it at all.

The collection is used only to break a tie between two styles of one
name, which S27 has a few of. It is not required to agree: the
workbook's sheets are the season's pages, and a style moved between
them after the photos were taken is still that style.
----------------------------------------------------------------------
"""
import io
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, '/app')

from PIL import Image                                  # noqa: E402

from app import photos, repo                           # noqa: E402
from app.db import pool, transaction                   # noqa: E402
from app.routers.uploads import shrink                 # noqa: E402

HERE = Path('/app/source/notebooks/out')

# Below this, on the longest edge, it is not a photograph.
#
# A cell on the SY-AV sheet is about 120 CSS px, so 200 is already
# modest. What this keeps out is the workbook's thumbnails: GAME DAY's
# personalised jerseys are pasted in at 39-51px, and blown up to fill
# a cell they are a smear — worse than the empty shirt the sheet draws
# when there is no photo at all, because that at least reads as "none
# yet" rather than as a bad photograph. shrink() only ever makes an
# image smaller, so there is no rescuing them here.
MIN_PX = 200


def norm(text: str) -> str:
    """Upper, single-spaced, and with the spaces around a slash gone.

    "RED GINGER/ PURE SNOW" and "RED GINGER/PURE SNOW" are the same
    colour written by two people; the workbook has both spellings and
    the database has one.
    """
    s = re.sub(r'\s+', ' ', str(text or '')).strip().upper()
    return re.sub(r'\s*/\s*', '/', s).strip('/')


def slug(text: str) -> str:
    """"RED PAPRIKA/KALE GREEN" -> "red-paprika-kale-green". The same
    spelling rename_photos.py gave the style photos, so one bucket
    folder is readable throughout."""
    return re.sub(r'[^a-z0-9]+', '-', str(text or '').lower()).strip('-')


def colour_in(colours: dict, want: str):
    """The stored colour this label means, or None.

    Exactly, first. Then the SAME NAMES IN THE OTHER ORDER: S27's
    BEACH V COTTON is "BREAKER WHITE/KHAKI" in the database and
    "KHAKI/BREAKER WHITE" in the workbook, and two of that style's
    three labels reverse like this — it is how the two halves of a
    two-tone get written down by two people, not a different colour.

    Only when ONE stored colour reverses to it. A style carrying both
    "A/B" and "B/A" would be two colourways this cannot tell apart,
    and a photograph on the wrong one is worse than none.
    """
    if want in colours:
        return want
    parts = want.split('/')
    if len(parts) < 2:
        return None
    same = [c for c in colours
            if sorted(c.split('/')) == sorted(parts) and c != want]
    return same[0] if len(same) == 1 else None


def season_rows(season: str) -> tuple[dict, dict]:
    """({style name: [ids]}, {style id: {colour: stored name}}) for a season."""
    with transaction() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT s.id, s.style_name, c.name"
                "  FROM styles s"
                "  JOIN seasons se ON se.id = s.season_id"
                "  LEFT JOIN collections c ON c.id = s.collection_id"
                " WHERE se.code = %s ORDER BY s.id", (season,))
            styles = cur.fetchall()
            cur.execute(
                "SELECT cw.style_id, cw.ws_tag_color, cw.photo_url"
                "  FROM style_colorways cw"
                "  JOIN styles s ON s.id = cw.style_id"
                "  JOIN seasons se ON se.id = s.season_id"
                " WHERE se.code = %s", (season,))
            colours = cur.fetchall()

    by_name: dict[str, list[tuple[int, str]]] = defaultdict(list)
    for style_id, name, collection in styles:
        by_name[norm(name)].append((style_id, norm(collection or '')))
    held: dict[int, dict[str, tuple[str, str | None]]] = defaultdict(dict)
    for style_id, colour, url in colours:
        held[style_id][norm(colour)] = (colour, url)
    return by_name, held


def split(label: str, by_name: dict, collection: str):
    """A label -> (style id, stored colour name), or a reason it is not.

    Longest style name first: "MAUI V CHUNKY COTTON" has to win over
    "MAUI V", or every colour of the first would be read as a colour
    of the second with "CHUNKY COTTON …" for a name.
    """
    text = norm(label)
    for name in sorted(by_name, key=len, reverse=True):
        if not name or not text.startswith(name + ' '):
            continue
        rest = text[len(name) + 1:].strip()
        if not rest:
            return None, 'names a style and no colour'
        found = by_name[name]
        # Two styles of one name: the sheet it was drawn on decides.
        if len(found) > 1:
            same = [s for s in found if s[1] == collection]
            found = same or found
        return (found[0][0], name, rest), None
    return None, 'no style of this season begins it'


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    go = '--go' in sys.argv
    # The workbook's CXL page. Its photographs still land on live
    # colourways — a photo only attaches when the database says that
    # style runs in that colour, and the colourways come from
    # Salesforce, so a truly cancelled one is not there to match. The
    # switch is here for the day somebody wants the page left alone.
    skip_cxl = '--no-cxl' in sys.argv
    season = (args[0] if args else 'S27').upper()

    book = json.loads((HERE / f'{season}-colours.json').read_text())
    media = HERE / f'{season}-colours'
    pool.open()
    by_name, held = season_rows(season)

    done = {'put': 0, 'already': 0, 'same': 0}
    per: dict[str, int] = defaultdict(int)
    problems: dict[str, list[str]] = defaultdict(list)
    # One colourway, one photo. The workbook repeats a picture when a
    # page is copied, and the last one written would silently win.
    seen: set[tuple[int, str]] = set()

    for pic in book['photos']:
        if skip_cxl and pic['collection'] == 'CXL':
            continue
        label = pic.get('label') or ''
        if not label:
            problems['no label on the picture'].append(pic['photo'])
            continue
        hit, why = split(label, by_name, norm(pic['collection']))
        if not hit:
            problems[why].append(label)
            continue
        style_id, name, colour = hit
        found = colour_in(held.get(style_id, {}), colour)
        if not found:
            problems[f'{name}: no such colour on it'].append(colour)
            continue
        colour = found
        stored_colour, had = held[style_id][colour]
        key = (style_id, colour)
        if key in seen:
            done['same'] += 1
            continue
        seen.add(key)
        if had:
            done['already'] += 1
            continue

        # Measured before the dry run reports it, or the dry run
        # promises photos the real one then skips — which is the one
        # thing a dry run must not do.
        raw = (media / pic['photo']).read_bytes()
        try:
            edge = max(Image.open(io.BytesIO(raw)).size)
        except Exception:                               # noqa: BLE001
            edge = 0
        if edge < MIN_PX:
            problems[f'a thumbnail, not a photograph (under {MIN_PX}px)'].append(
                f'{name} / {stored_colour} — {edge}px')
            continue

        per[pic['collection']] += 1
        if not go:
            done['put'] += 1
            continue
        try:
            data, ext = shrink(raw)
        except ValueError as exc:
            problems[f'unreadable image: {exc}'].append(pic['photo'])
            continue
        # Named, not numbered. The upload route gives a photo somebody
        # adds by hand "<id>-<random>.jpg", which is right for one file
        # that must never collide; rename_photos.py then renamed all
        # 1,666 imported ones, because the only way to find a garment
        # in a bucket of those is to know its id. These are imported,
        # so they are named the same way from the start.
        #
        # Their own folder under the season: a style photo is already
        # "<style>_<sample colour>.jpg", and a colour photo of that
        # same sample colour would be the identical name.
        stem = f'{slug(name)}_{slug(stored_colour)}'
        if len(by_name[name]) > 1:
            stem = f'{stem}_{style_id}'      # two styles of one name
        out = f'{season.lower()}/colours/{stem}{ext}'
        photos.put(out, data,
                   'image/jpeg' if ext == '.jpg' else 'application/octet-stream')
        if repo.set_colorway_photo(style_id, stored_colour, f'/uploads/{out}'):
            done['put'] += 1
        else:
            problems['the row went away between reading and writing'].append(
                f'{name} / {stored_colour}')

    where = 'the bucket' if photos.on_gcs() else 'the uploads volume'
    print(f"{season}{'' if go else ' (dry run — add --go to store them)'}:"
          f" {done['put']} photos {'stored in ' + where if go else 'to store'},"
          f" {done['already']} colourways already have one,"
          f" {done['same']} repeats of a picture already taken")
    for sheet in sorted(per, key=lambda k: -per[k]):
        print(f'   {sheet:<14} {per[sheet]:>4}')
    if problems:
        print()
        for why, items in sorted(problems.items(), key=lambda kv: -len(kv[1])):
            print(f"   {len(items):>4}  {why}")
            for item in sorted(set(items))[:4]:
                print(f'           e.g. {item[:88]}')


if __name__ == '__main__':
    main()
