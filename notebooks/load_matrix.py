"""Put a parsed Matrix Master season into the database.

Runs INSIDE the backend container, which is where the database is:

    docker compose -f docker-compose.yml -f docker-compose.dev.yml \\
      exec -T backend python /app/source/notebooks/load_matrix.py S26 F26 F27

Reads notebooks/out/<SEASON>.json (and <SEASON>-media/) written by
read_matrix.py on the host, which is where the Drive is.

Everything goes through the app's own functions — `save_style`,
`update_matrix_fields`, `add_colorway`, `set_photo` — so an imported
style is exactly what the app would have made if somebody had typed it
in: the same product link, the same colourway ordering, the same photo
sizes. Four columns the Matrix screen shows but does not let you edit
(bottom type, bottom rib, distressed, similar style) have no key in
update_matrix_fields and are written straight.

Seasons are loaded oldest first. A style is linked to a product by its
name, so S26's BEACH V COTTON and F26's are one garment and the sheet
can say EXACT REPEAT — which only works if the earlier season is there
when the later one arrives.

Run it twice and you get the styles twice: it adds, it does not sync.
"""
import json
import re
import secrets
import sys
from pathlib import Path

sys.path.insert(0, '/app')

from app import repo                                    # noqa: E402
from app.db import pool                                 # noqa: E402
from app.routers.uploads import shrink                  # noqa: E402
from app.settings import settings                       # noqa: E402

HERE = Path('/app/source/notebooks/out')

# What update_matrix_fields will take. The rest of what the sheet holds
# either has no column (the width and length in cm) or no key (below).
FIELDS = [
    'gauge_detail', 'matrix_construction', 'print_placement', 'based_body',
    'sleeve_category', 'sleeve_length', 'length_category', 'ply',
    'yarn_type', 'colorway_tag', 'notes',
]

# Columns the Matrix screen draws but does not let you EDIT, so they
# have no key in update_matrix_fields. They are ordinary columns on
# styles and save_style takes them by name, so they go in with it.
WITH_STYLE = ['bottom_type', 'bottom_rib', 'distressed', 'similar_style_past']


def plies(text):
    """1 out of "1 Ply". The column is a number; the sheet writes a phrase."""
    m = re.search(r'(\d+)', str(text or ''))
    return int(m.group(1)) if m else None


def weight(text):
    """0.23 out of "0,230" — the sheet writes a decimal comma."""
    if text in (None, ''):
        return None
    try:
        return float(str(text).replace(',', '.').strip())
    except ValueError:
        return None


def load(season: str, plain: bool = False) -> dict:
    # `plain` is the style, its collection, its place in the sheet and
    # its photo, and nothing else. S25 and F25 came in that way: they
    # are there for the garment history — so a 27 style can say EXACT
    # REPEAT and a sale can find its style — and their colourways are
    # coming from Salesforce, where they are the record.
    data = json.loads((HERE / f'{season}.json').read_text())
    media = HERE / f'{season}-media'
    styles = data['styles']

    repo.add_meta('season', season)
    done = {'styles': 0, 'colorways': 0, 'photos': 0, 'skipped': []}

    for card in styles:
        name = card['name'].strip()
        if not name:
            continue
        try:
            style_id = repo.save_style({
                'season': season,
                'collection': card['collection'],
                # 'name', not 'style_name': save_style reads the client's
                # spelling of each column (ALIAS/UNALIAS in repo.py), and
                # style_name is the one it calls `name`. Sent the other
                # way it looks like a style with no name at all.
                'name': name,
                # Not a draft: a draft is hidden from Browse and the
                # design sheets, and these are the season's real range.
                'status': 'active',
                **({} if plain
                   else {k: card[k] for k in WITH_STYLE if card.get(k)}),
            })
        except Exception as exc:                        # noqa: BLE001
            done['skipped'].append(f'{name}: {exc}')
            continue
        done['styles'] += 1

        fields = {} if plain else {k: card[k] for k in FIELDS if card.get(k)}
        # The sheet says "1 Ply"; the column is a number.
        if 'ply' in fields:
            count = plies(fields.pop('ply'))
            if count is not None:
                fields['ply'] = count
        kg = None if plain else weight(card.get('weight_sm'))
        if kg is not None:
            fields['weight_sm'] = kg
        if fields:
            try:
                repo.update_matrix_fields(style_id, fields)
            except Exception as exc:                    # noqa: BLE001
                done['skipped'].append(f'{name} fields: {exc}')

        seen = set()
        for colour in ([] if plain else card['colorways']):
            colour = re.sub(r'\s+', ' ', str(colour)).strip()
            # The sheet repeats a colour on a card now and then; the
            # table will not have it twice, and nor should the card.
            if not colour or colour.upper() in seen:
                continue
            seen.add(colour.upper())
            try:
                repo.add_colorway(style_id, colour)
                done['colorways'] += 1
            except Exception as exc:                    # noqa: BLE001
                done['skipped'].append(f'{name} / {colour}: {exc}')

        shot = card.get('photo')
        if shot and (media / shot).exists():
            try:
                stored, ext = shrink((media / shot).read_bytes())
                folder = Path(settings.upload_dir)
                folder.mkdir(parents=True, exist_ok=True)
                # The same shape of name the upload route gives them:
                # the style, then six random bytes, so a re-import never
                # overwrites a photo somebody is looking at.
                out = f'{style_id}-{secrets.token_hex(6)}{ext}'
                (folder / out).write_bytes(stored)
                repo.set_photo(style_id, f'/uploads/{out}')
                done['photos'] += 1
            except Exception as exc:                    # noqa: BLE001
                done['skipped'].append(f'{name} photo: {exc}')

    return done


def main() -> None:
    # The app opens the pool on startup (main.py's lifespan); a script
    # that imports the same module has to open it itself.
    pool.open()
    # --names: the style, its collection, its order and its photo, and
    # nothing else.
    plain = '--names' in sys.argv
    for season in [a for a in sys.argv[1:] if not a.startswith('--')]:
        season = season.upper()
        done = load(season, plain)
        print(f"{season}{' (names and photos only)' if plain else ''}:"
              f" {done['styles']} styles, {done['colorways']}"
              f" colourways, {done['photos']} photos")
        for line in done['skipped'][:20]:
            print(f'   ! {line[:120]}')
        if len(done['skipped']) > 20:
            print(f"   ! … and {len(done['skipped']) - 20} more")


if __name__ == '__main__':
    main()
