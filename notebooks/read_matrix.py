"""Read a Matrix Master workbook into JSON, with its photos.

    notebooks/run.sh read_matrix.py "<path to .xlsx>" <SEASON> [out dir]

e.g. notebooks/run.sh read_matrix.py ".../F27 MATRIX MASTER.xlsx" F27

Writes <out>/<SEASON>.json and <out>/<SEASON>-media/*.png, which
notebooks/load_matrix.py then puts in the database. Two steps because the
workbooks live on the Drive, which the backend container cannot see, and
the database lives in the container, which the host cannot reach.

----------------------------------------------------------------------
WHAT THE WORKBOOK LOOKS LIKE

One sheet per collection. Each sheet is a stack of printed PAGES, about
69 rows tall, and each page is TRANSPOSED: one column per garment,
attributes down the rows. A page goes:

    row  1   FALL 27 - ESSENTIALS COTTON - MATRIX MASTER   (title)
    rows 2-6 the legend
    row  9   1  2  3  4  5  6  7  8                        (card numbers)
    rows 10-23  the photo                                  (a drawing)
    row  24  style name
    row  25  NEW / EXACT REPEAT / UPDATE
    row  28  TAG: C1
    rows 30+ one colourway per row, as many as the style has
    rows 40+ the attributes, each with its name in the column AFTER the
             last garment: "- LEBAR/WIDTH", " - WEIGHT ", " - PLY" …

Nothing here is read by row number. The pages do not all start on the
same row, the label column moves from page to page (it sits after the
last garment, and pages hold 8 or 9), and a style with six colourways
pushes everything below it down. So the parser finds the card-number
row, then reads the labels in the right-hand column to say what each
row below it is. A label it does not know is ignored and reported, so
a workbook that grows a row says so rather than silently losing it.
----------------------------------------------------------------------
"""
import json
import re
import sys
import zipfile
from pathlib import Path

from openpyxl import load_workbook
import openpyxl.reader.excel as _excel

# S26's stylesheet will not parse: openpyxl stops on a font element Excel
# wrote and it does not accept ("could not read stylesheet… invalid
# XML"). Nothing here reads a style — the values come back through
# data_only and the photos are pulled from the zip by hand — so the
# stylesheet is skipped rather than repaired. The day this parser wants
# fill colours (the workflow chips are colour, not text) this has to be
# faced properly: see the note at the foot of the module.
_excel.apply_stylesheet = lambda archive, wb: None

# The attribute rows, by the label in the right-hand column, mapped to
# the column the app stores them in. Normalised first: the labels carry
# leading dashes, trailing spaces and at least one typo ("ENTER COTOR
# IN IM"), and those are in the file, not mistakes to correct here.
FIELDS = {
    'WEIGHT': 'weight_sm',
    'GG (MACHINE)': 'gauge_detail',
    'CONSTRUCTION': 'matrix_construction',
    'PRINTED': 'print_placement',
    'BASE BODY': 'based_body',
    'BOTTOM TYPE': 'bottom_type',
    'BOTTOM RIB': 'bottom_rib',
    'DISTRESSED': 'distressed',
    'SLEEVE CATEGORY': 'sleeve_category',
    'SLEEVE LENGTH': 'sleeve_length',
    'LENGTH CATEGORY': 'length_category',
    'SIMILAR STYLE FROM PAST SEASON': 'similar_style_past',
    'PLY': 'ply',
    'YARN': 'yarn_type',
}

# Measured in the sheet as "L: 50 cm" / "T: 56 cm". Kept apart from
# FIELDS because the value has to be dug out of the text.
MEASURES = {'LEBAR/WIDTH': 'width_cm', 'TINGGI/LENGTH': 'length_cm'}

# The workflow chips. Their TEXT is the same on every card — what says
# whether a step is done is the fill colour, which is not read here.
# Listed so they are recognised as known rows rather than reported as
# a label nobody mapped.
STEPS = {
    'IM', 'IM PRICE', 'YARN %', 'POLA', 'SPEC',
    'PB HAVE CHOSEN THE COLOR', 'ENTER COTOR IN IM', 'ENTER COLOR IN IM',
    'HANGING SWATCH SPEC', 'HANGING SWATCH KNIT',
}

# Notes, which are per style and free text.
NOTES = {'NOTE FOR WAYAN', 'PB NOTE'}

# The first attribute row of a page, and so the end of the colourways.
FIRST_ATTR = set(MEASURES) | set(FIELDS) | STEPS | NOTES

# The order the attribute rows come in, bottom-up.
#
# Some sheets have no label column at all — F26's YR pages are 14 cards
# wide and simply end, so there is nothing to read the rows by. The
# order is the same on every page of every workbook, and YARN is always
# the last row of the block, so the rows can be counted back from it.
# Checked against a labelled page before it is used.
FROM_BOTTOM = [
    'yarn_type', 'ply', 'length_category', 'sleeve_length',
    'sleeve_category', 'distressed', 'similar_style_past', 'bottom_rib',
    'bottom_type', 'based_body', 'print_placement', 'matrix_construction',
    'gauge_detail', 'weight_sm',
]

# What the measurement rows look like when there is no label to go by.
MEASURE_RE = {'width_cm': re.compile(r'^\s*L\s*:'),
              'length_cm': re.compile(r'^\s*T\s*:')}

# The workflow chips, as they are written in the cards.
CHIP_TEXT = {'IM', 'IM-P', 'Y%', 'P', 'S', 'C', 'C-PB', 'C-IM',
             'SW - S', 'SW - R', 'SW-S', 'SW-R', 'SEND TO PB'}


def norm(text) -> str:
    """A label as the map spells it: no dashes, no double spaces, upper."""
    s = str(text or '').replace('\xa0', ' ').strip()
    s = s.lstrip('-').strip()
    return re.sub(r'\s+', ' ', s).upper()


def cm(text):
    """50.0 out of "L: 50 cm". None when there is no number in it."""
    m = re.search(r'(\d+(?:[.,]\d+)?)', str(text or ''))
    return float(m.group(1).replace(',', '.')) if m else None


# What a card number looks like. "1" and "9A" on most sheets; S27's
# GAME DAY page numbers its nine cards "S1 - A", "S1 -B", "S1 - C",
# "S2 - A" … — a shape that matched nothing, so that page read as no
# page and its nine garments were dropped without a word.
CARD_NO = re.compile(r'^([A-Z]{0,2})\s*(\d{1,3})\s*-?\s*([A-Z])?$')


def is_colour(text: str) -> bool:
    """Is this cell a colour name, or a number that drifted in?

    Under the colour list some pages carry a row of counts — "3 5 3 1
    3" under a label out in column 22 saying UNIQUE COLOR:000 — and
    they are on the colour side of every anchor the parser has. A
    colour has letters in it; a count does not.
    """
    t = str(text or '').strip()
    return len(t) >= 3 and bool(re.search(r'[A-Za-z]', t))


def number_row(values) -> dict | None:
    """The card numbers that start a page, as {column: label}.

    It is the one row that says WHICH COLUMNS are garments on this page.

    Three numbering schemes live in these sheets and a page can hold
    two of them at once:

        1 2 3 …            the ordinary cards
        9A 9B              a card too wide for one column, split in two
        S1 S2 S3           the web-store-only cards, which carry their
                           own sequence (numberCards in SheetCard.jsx
                           does the same thing at the other end)
        S1 - A  S1 -B      S27's GAME DAY, which does both

    So the rule is per scheme: within one prefix the numbers never go
    backwards and sit close together, and three or more cells have to
    look like a card number at all. S26's ESSENTIALS pages run
    "27 28 … 36 S1 S2 … S6" on one row, and insisting on a single
    scheme cost that sheet half its garments.
    """
    found = {}
    last: dict[str, int] = {}
    for col, v in enumerate(values, 1):
        if v is None or isinstance(v, bool):
            continue
        if isinstance(v, float) and v != int(v):
            continue
        text = str(int(v) if isinstance(v, (int, float)) else v).strip().upper()
        m = CARD_NO.match(text)
        if not m:
            continue
        prefix, n = m.group(1), int(m.group(2))
        if prefix in last and n < last[prefix]:
            return None
        last[prefix] = n
        found[col] = text
    if len(found) < 3:
        return None
    # A row of years, quantities or colour codes is not a row of card
    # numbers: within a scheme they sit next to each other.
    for prefix in last:
        nums = [int(CARD_NO.match(t).group(2)) for t in found.values()
                if CARD_NO.match(t).group(1) == prefix]
        if nums[-1] - nums[0] > len(nums) + 2:
            return None
    return found


def read_sheet(ws, unknown: set) -> list[dict]:
    """Every garment on one collection's sheet."""
    rows = [list(r) for r in ws.iter_rows(values_only=True)]
    cards = []

    # Where each page starts and ends.
    #
    # A page is a TITLE ("SPRING 26 - BEACH - MATRIX MASTER (PAGE 1 OF
    # 4)") followed within a dozen rows by the row of card numbers. Both
    # halves are needed: on its own, "a row of numbers" also matches a
    # line of colour codes like "BJ 035" further down the page, and
    # every one of those false pages cut a real page in half and lost
    # the cards after it — fifty of S26's when the card-number rule was
    # widened for S27's "S1 - A".
    titles = [i for i, r in enumerate(rows)
              if r and isinstance(r[0], str) and 'MATRIX MASTER' in r[0].upper()]
    numbered = [i for i, r in enumerate(rows) if number_row(r)]

    pages = []
    if titles:
        for t, title in enumerate(titles):
            stop = titles[t + 1] if t + 1 < len(titles) else len(rows)
            start = next((n for n in numbered if title < n <= title + 12), None)
            if start is not None:
                pages.append((start, stop))
    else:
        # A sheet with no titles at all: fall back to the numbers alone.
        for i, start in enumerate(numbered):
            pages.append((start, numbered[i + 1] if i + 1 < len(numbered)
                          else len(rows)))

    for page, (start, end) in enumerate(pages, 1):
        cols = number_row(rows[start])
        block = rows[start + 1:end]

        # The style name is the first row under the numbers with text in
        # the garment columns; the repeat status is the row after it.
        name_at = None
        for i, r in enumerate(block):
            if any(isinstance(r[c - 1] if c - 1 < len(r) else None, str)
                   and str(r[c - 1]).strip() for c in cols):
                name_at = i
                break
        if name_at is None:
            continue

        names = {c: str(block[name_at][c - 1]).strip() for c in cols
                 if c - 1 < len(block[name_at]) and block[name_at][c - 1]}
        # A page, or a row of numbers that only looked like one? Garment
        # names are words: two or more cells of six characters with
        # letters in them, and not a measurement. Without this the
        # looser card-number rule above turned legend rows into pages
        # and "L: 54 cm" into a style.
        real = [n for n in names.values()
                if len(n) >= 6 and re.search(r'[A-Za-z]{3}', n)
                and not re.match(r'^[LT]\s*:', n)]
        if len(real) < 2:
            continue
        names = {c: n for c, n in names.items() if n in real}
        repeats = {}
        if name_at + 1 < len(block):
            repeats = {c: str(block[name_at + 1][c - 1]).strip()
                       for c in cols
                       if c - 1 < len(block[name_at + 1])
                       and block[name_at + 1][c - 1]}

        # Walk the rest of the page. Everything between the TAG row and
        # the first labelled attribute is a colourway.
        tags, colours, fields, measures, notes = {}, {}, {}, {}, {}
        in_colours = False
        last_card = max(cols)
        labelled = False
        for r in block[name_at + 2:]:
            cells = [(i + 1, v) for i, v in enumerate(r)
                     if v is not None and str(v).strip() != '']
            if not cells:
                continue
            # The label lives to the RIGHT of the last garment — but it
            # is not always the last cell on the row: the FALL sheet has
            # a stray "21" out in column 22, which read as the label and
            # cost that page every one of its colourways. So the cells
            # past the last card are searched for a label we know.
            label = ''
            label_col = last_card + 1
            for c, v in cells:
                if c > last_card and norm(v) in FIRST_ATTR:
                    label, label_col = norm(v), c
                    break
            if not label:
                label = norm(cells[-1][1])

            # Likewise the TAG row is recognised by what is IN the cards,
            # not by what trails them.
            if any(str(r[c - 1] or '').strip().upper().startswith('TAG')
                   for c in cols if c - 1 < len(r)):
                for c in cols:
                    v = r[c - 1] if c - 1 < len(r) else None
                    if v:
                        tags[c] = str(v).strip()
                in_colours = True
                continue

            if label in FIELDS or label in MEASURES or label in STEPS or label in NOTES:
                in_colours = False
                labelled = True
                values = {c: str(r[c - 1]).strip() for c in cols
                          if c < label_col and c - 1 < len(r)
                          and r[c - 1] is not None and str(r[c - 1]).strip()}
                if label in FIELDS:
                    for c, v in values.items():
                        fields.setdefault(c, {})[FIELDS[label]] = v
                elif label in MEASURES:
                    for c, v in values.items():
                        measures.setdefault(c, {})[MEASURES[label]] = cm(v)
                elif label in NOTES:
                    for c, v in values.items():
                        notes[c] = f'{notes[c]}\n{v}' if c in notes else v
                continue

            if in_colours:
                # A colourway cell can hold two colours on two lines —
                # "YCA KHAKI - 749/⏎YCA ALMOND BUTTER - 872" is one
                # colourway of a two-colour garment, so it is kept whole.
                for c in cols:
                    v = r[c - 1] if c - 1 < len(r) else None
                    if v is None or str(v).strip() == '':
                        continue
                    # Two colours on two lines is ONE colourway of a
                    # two-colour garment, so the lines are joined rather
                    # than split. The first line usually ends in the "/"
                    # already, which is why the separator is collapsed
                    # instead of inserted blind.
                    one = re.sub(r'\s*\n\s*', ' / ', str(v).strip())
                    one = re.sub(r'\s*/\s*(/\s*)+', ' / ', one).strip(' /')
                    if is_colour(one):
                        colours.setdefault(c, []).append(one)
            elif label and not label.startswith('MAX STYLES'):
                unknown.add(label)

        # A page with no label column: read the rows by position.
        if not fields and not measures:
            body = block[name_at + 2:]
            # Where the cards' own rows end — the last row with anything
            # in a card column is YARN, and the attributes count back
            # from it.
            last = None
            for i, r in enumerate(body):
                if any(c - 1 < len(r) and r[c - 1] not in (None, '')
                       for c in cols):
                    last = i
            if last is not None:
                for back, key in enumerate(FROM_BOTTOM):
                    i = last - back
                    if i < 0:
                        break
                    r = body[i]
                    for c in cols:
                        v = r[c - 1] if c - 1 < len(r) else None
                        if v is None or str(v).strip() == '':
                            continue
                        fields.setdefault(c, {})[key] = str(v).strip()
            # And the two measurements, which say what they are.
            for r in body:
                for key, pattern in MEASURE_RE.items():
                    for c in cols:
                        v = r[c - 1] if c - 1 < len(r) else None
                        if v and pattern.match(str(v)):
                            measures.setdefault(c, {})[key] = cm(v)
            # Everything between the names and the first measurement or
            # chip row is a colourway. The sheet echoes its own name and
            # the season in the first column there; those are not colours.
            echo = {norm(ws.title), 'FALL', 'SPRING', 'SUMMER', 'WINTER'}
            for r in body:
                vals = {c: str(r[c - 1]).strip() for c in cols
                        if c - 1 < len(r) and r[c - 1] not in (None, '')
                        and str(r[c - 1]).strip()}
                if not vals:
                    continue
                if any(MEASURE_RE['width_cm'].match(v)
                       or MEASURE_RE['length_cm'].match(v)
                       or v.upper() in CHIP_TEXT for v in vals.values()):
                    break
                if all(v.upper().startswith('TAG') for v in vals.values()):
                    for c, v in vals.items():
                        tags[c] = v
                    continue
                if len(vals) == 1 and norm(next(iter(vals.values()))) in echo:
                    continue
                for c, v in vals.items():
                    one = re.sub(r'\s*\n\s*', ' / ', v)
                    one = re.sub(r'\s*/\s*(/\s*)+', ' / ', one).strip(' /')
                    if is_colour(one):
                        colours.setdefault(c, []).append(one)

        for c, name in names.items():
            cards.append({
                'page': page,
                'column': c,
                'number': cols[c],
                'name': name,
                'repeat': repeats.get(c, ''),
                'colorway_tag': tags.get(c, '').replace('TAG:', '').strip(),
                'template': 'labelled' if labelled else 'positional',
                'colorways': colours.get(c, []),
                'notes': notes.get(c, ''),
                'row_from': start + 1,          # 0-based, for the photos
                'row_to': start + 1 + name_at,
                **{k: v for k, v in (fields.get(c) or {}).items()},
                **{k: v for k, v in (measures.get(c) or {}).items()},
            })
    return cards


def photos(path: str, sheet_order: list[str]) -> dict[str, list[dict]]:
    """Every picture in the workbook, by sheet, with where it is anchored.

    openpyxl does not hand these over in read_only mode, and a 230MB
    workbook cannot be opened any other way, so the file is read as the
    zip it is: the drawing XML gives each picture's top-left cell and
    the relationship id of its bytes.
    """
    out: dict[str, list[dict]] = {}
    with zipfile.ZipFile(path) as z:
        book = z.read('xl/workbook.xml').decode('utf8', 'replace')
        rels = z.read('xl/_rels/workbook.xml.rels').decode('utf8', 'replace')
        target = dict(re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]+)"', rels))
        sheets = re.findall(r'<sheet name="([^"]+)"[^>]*r:id="(rId\d+)"', book)

        for name, rid in sheets:
            if name not in sheet_order:
                continue
            part = 'xl/' + target[rid].lstrip('/')
            srels = part.replace('worksheets/', 'worksheets/_rels/') + '.rels'
            if srels not in z.namelist():
                continue
            text = z.read(srels).decode('utf8', 'replace')
            drawing = re.search(
                r'Target="([^"]*drawings/drawing\d+\.xml)"', text)
            if not drawing:
                continue
            dpart = 'xl/' + drawing.group(1).replace('../', '')
            dxml = z.read(dpart).decode('utf8', 'replace')
            drels = z.read(dpart.replace('drawings/', 'drawings/_rels/')
                           + '.rels').decode('utf8', 'replace')
            media = dict(re.findall(
                r'Id="(rId\d+)"[^>]*Target="([^"]+)"', drels))

            found = []
            for anchor in re.findall(
                    r'<xdr:(?:two|one)CellAnchor[\s\S]*?</xdr:(?:two|one)CellAnchor>',
                    dxml):
                at = re.search(
                    r'<xdr:from><xdr:col>(\d+)</xdr:col>[\s\S]*?'
                    r'<xdr:row>(\d+)</xdr:row>', anchor)
                rid_img = re.search(r'r:embed="(rId\d+)"', anchor)
                if not at or not rid_img:
                    continue
                src = media.get(rid_img.group(1), '')
                found.append({
                    'col': int(at.group(1)) + 1,     # 0-based in the XML
                    'row': int(at.group(2)),         # 0-based, as read_sheet
                    'file': 'xl/' + src.replace('../', ''),
                })
            out[name] = found
    return out


def main() -> None:
    path, season = sys.argv[1], sys.argv[2].upper()
    out = Path(sys.argv[3] if len(sys.argv) > 3
               else Path(__file__).parent / 'out')
    media_dir = out / f'{season}-media'
    out.mkdir(parents=True, exist_ok=True)
    media_dir.mkdir(exist_ok=True)

    wb = load_workbook(path, read_only=True, data_only=True)
    unknown: set[str] = set()
    styles = []
    for name in wb.sheetnames:
        # "CUSTOM ORDER with qty" is the CUSTOM ORDER sheet again with a
        # quantity column — the same seven garments, not seven more.
        if name.strip().upper().endswith('WITH QTY'):
            print(f'{name:<24} skipped — a second view of the sheet above')
            continue
        cards = read_sheet(wb[name], unknown)
        for card in cards:
            card['collection'] = name.strip().upper()
        styles.extend(cards)
        print(f'{name:<24} {len(cards):>4} styles')
    wb.close()

    # Hang each picture on the card it sits over: same column, anchored
    # between that page's number row and its name row, which is the
    # band the photo occupies.
    pics = photos(path, list({c['collection']: 1 for c in styles}))
    by_sheet: dict[str, list[dict]] = {}
    for card in styles:
        by_sheet.setdefault(card['collection'], []).append(card)

    kept = 0
    with zipfile.ZipFile(path) as z:
        for sheet, found in pics.items():
            cards = by_sheet.get(sheet.strip().upper(), [])
            for pic in found:
                for card in cards:
                    if (card['column'] == pic['col']
                            and card['row_from'] <= pic['row'] <= card['row_to']):
                        ext = Path(pic['file']).suffix or '.png'
                        stem = f"{sheet}-{card['page']}-{card['number']}"
                        stem = re.sub(r'[^A-Za-z0-9_-]+', '_', stem)
                        dest = media_dir / f'{stem}{ext}'
                        dest.write_bytes(z.read(pic['file']))
                        card['photo'] = dest.name
                        kept += 1
                        break

    # One garment, one entry.
    #
    # A style with more colourways than fit in a column is given a
    # second column beside it, numbered 15A and 15B; and a card is
    # sometimes repeated where a page breaks. Both come out of the
    # parse as two entries with one name, which would be two styles in
    # the app. Merged here, in page order: the colourways are joined
    # (an exact repeat of one dropped), and the first entry to carry an
    # attribute keeps it.
    merged: dict[tuple, dict] = {}
    for card in sorted(styles, key=lambda s: (s['collection'], s['page'],
                                              str(s['number']))):
        key = (card['collection'], card['name'].strip().upper())
        if key not in merged:
            merged[key] = card
            continue
        into = merged[key]
        for colour in card['colorways']:
            if colour not in into['colorways']:
                into['colorways'].append(colour)
        for field, value in card.items():
            if field in ('colorways', 'page', 'number', 'column'):
                continue
            if value and not into.get(field):
                into[field] = value
    dropped = len(styles) - len(merged)
    styles = list(merged.values())

    data = {'season': season, 'source': path, 'styles': styles}
    (out / f'{season}.json').write_text(json.dumps(data, indent=1))
    print(f'\n{len(styles)} styles, {kept} photos'
          f'{f", {dropped} second columns merged in" if dropped else ""}'
          f' -> {out}/{season}.json')
    if unknown:
        print(f'rows nobody has mapped ({len(unknown)}):')
        for label in sorted(unknown):
            print(f'  {label[:70]}')


if __name__ == '__main__':
    main()
