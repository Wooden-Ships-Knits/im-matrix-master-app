"""Read a SY-AV MATRIX workbook's per-COLOUR photos into files + JSON.

    notebooks/run.sh read_sy_av.py "<path to .xlsx>" <SEASON> [out dir]

e.g. notebooks/run.sh read_sy_av.py ".../S27 SY AV MATRIX.xlsx" S27

COPY THE WORKBOOK OFF THE DRIVE FIRST. Google Drive streams a file
it has not fully materialised, and a 150MB read comes back with a
"Bad CRC-32" partway through — which looks exactly like a corrupt
workbook and is not one. `cp` it somewhere local and point this at
the copy.

Writes <out>/<SEASON>-colours.json and <out>/<SEASON>-colours/*, which
notebooks/load_sy_photos.py then matches to colourways and puts in the
bucket. Two steps for the same reason read_matrix.py has two: the
workbooks live on the Drive, which the backend container cannot see,
and the database and the bucket credentials live in the container,
which the host cannot reach.

----------------------------------------------------------------------
WHAT THIS WORKBOOK LOOKS LIKE, AND WHY IT IS NOT READ LIKE THE MASTER

The Matrix Master draws one picture per GARMENT and the parser hangs
each on the card it sits over, by column and row. This workbook draws
one picture per COLOUR, and they cannot be placed that way: the
pictures are not anchored to cells at all. They are stacked inside
nested GROUPS — a column of colours is one group, a page is a group of
those — and a group has a single anchor with everything inside it
positioned in the group's own coordinate space.

It does not matter, because this workbook says what each picture IS.
Every picture is grouped with a text box naming it:

    <xdr:grpSp>
      <xdr:pic>  …the photograph…
      <xdr:sp>   "MAUI V CHUNKY COTTON BLEACH DENIM"

Style, then colour, run together with no separator. So the geometry is
ignored entirely and the label is read instead — which is also the only
thing that survives somebody dragging a picture to tidy a page up.

Splitting the label into a style and a colour needs the season's own
names, which are in the database. That is the next script's job; this
one writes the labels down as they are.
----------------------------------------------------------------------
"""
import json
import re
import sys
import zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

XDR = '{http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing}'
A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'


def sheet_drawings(z: zipfile.ZipFile) -> list[tuple[str, str]]:
    """[(sheet name, drawing part)] in workbook order."""
    book = z.read('xl/workbook.xml').decode('utf8', 'replace')
    rels = dict(re.findall(
        r'Id="(rId\d+)"[^>]*Target="([^"]+)"',
        z.read('xl/_rels/workbook.xml.rels').decode('utf8', 'replace')))
    out = []
    for name, rid in re.findall(r'<sheet name="([^"]+)"[^>]*r:id="(rId\d+)"', book):
        part = 'xl/' + rels[rid].lstrip('/')
        srels = part.replace('worksheets/', 'worksheets/_rels/') + '.rels'
        if srels not in z.namelist():
            continue
        hit = re.search(r'Target="([^"]*drawings/drawing\d+\.xml)"',
                        z.read(srels).decode('utf8', 'replace'))
        if hit:
            out.append((name, 'xl/' + hit.group(1).replace('../', '')))
    return out


def label_of(el) -> str:
    """The text in a shape, with its runs joined and its spaces tidied."""
    return re.sub(r'\s+', ' ',
                  ' '.join(t.text or '' for t in el.iter(f'{A}t'))).strip()


def pictures(group, rels: dict, found: list, said: list) -> None:
    """Every picture under this element, with the text beside it.

    `said` is the labels of the groups ABOVE this one, nearest last. A
    picture's own group usually holds its label; a few sheets put it on
    the group above, and one of them ("CHUNKY", the fabric) is on the
    group above that and is not a label at all. So the nearest text
    wins and the rest is kept as context rather than guessed between.
    """
    here = [label_of(sp) for sp in group.findall(f'{XDR}sp')]
    here = [t for t in here if t]
    for pic in group.findall(f'{XDR}pic'):
        blip = pic.find(f'.//{A}blip')
        rid = blip.get(f'{R}embed') if blip is not None else None
        if not rid or rid not in rels:
            continue
        names = [*said, *here]
        found.append({
            'file': 'xl/' + rels[rid].replace('../', ''),
            # The nearest text to the picture, which is the one naming
            # it. Longest of them when a group holds more than one:
            # "MAUI V CHUNKY COTTON BLEACH DENIM" beside a stray "1".
            'label': max(here, key=len) if here else '',
            'around': names,
        })
    for kid in group.findall(f'{XDR}grpSp'):
        pictures(kid, rels, found, [*said, *here])


def read(path: str) -> list[dict]:
    out = []
    with zipfile.ZipFile(path) as z:
        for sheet, dpart in sheet_drawings(z):
            rels = dict(re.findall(
                r'Id="(rId\d+)"[^>]*Target="([^"]+)"',
                z.read(dpart.replace('drawings/', 'drawings/_rels/') + '.rels')
                 .decode('utf8', 'replace')))
            root = ET.fromstring(z.read(dpart))
            for anchor in root:
                if not anchor.tag.endswith('CellAnchor'):
                    continue
                fr = anchor.find(f'{XDR}from')
                at = {'col': int(fr.find(f'{XDR}col').text),
                      'row': int(fr.find(f'{XDR}row').text)} if fr is not None else {}
                found = []
                pictures(anchor, rels, found, [])
                for pic in found:
                    pic['collection'] = sheet.strip().upper()
                    pic['anchor'] = at
                out.extend(found)
    return out


def main() -> None:
    path, season = sys.argv[1], sys.argv[2].upper()
    out = Path(sys.argv[3] if len(sys.argv) > 3
               else Path(__file__).parent / 'out')
    out.mkdir(parents=True, exist_ok=True)
    media = out / f'{season}-colours'
    media.mkdir(exist_ok=True)

    found = read(path)
    # One file per picture, named for where it came from so a wrong
    # match can be traced back to a page rather than to a hash.
    with zipfile.ZipFile(path) as z:
        for i, pic in enumerate(found):
            ext = Path(pic['file']).suffix.lower() or '.png'
            stem = re.sub(r'[^A-Za-z0-9]+', '-',
                          f"{pic['collection']}-{pic['label'] or 'unnamed'}").strip('-')
            name = f'{i:04d}-{stem[:90]}{ext}'
            (media / name).write_bytes(z.read(pic['file']))
            pic['photo'] = name
            del pic['file']

    (out / f'{season}-colours.json').write_text(
        json.dumps({'season': season, 'source': path, 'photos': found}, indent=1))

    named = sum(1 for p in found if p['label'])
    by_sheet: dict[str, int] = {}
    for p in found:
        by_sheet[p['collection']] = by_sheet.get(p['collection'], 0) + 1
    for sheet, n in by_sheet.items():
        print(f'{sheet:<14} {n:>4} photos')
    print(f'\n{len(found)} photos, {named} with a label'
          f' -> {out / f"{season}-colours.json"}')


if __name__ == '__main__':
    main()
