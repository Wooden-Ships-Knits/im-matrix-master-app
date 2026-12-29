"""Delete rows from a Matrix Master workbook, by the label at their end.

    notebooks/run.sh delete_matrix_rows.py "<path to .xlsx>" [...]          # look
    notebooks/run.sh delete_matrix_rows.py "<path to .xlsx>" [...] --apply  # do it

Asked for on 21 Dec 2026, for S27 and F27: delete the rows that say IM,
IM PRICE, YARN %, ENTER COLOR IN IM, CONSTRUCTION, PRINTED, BOTTOM TYPE,
BOTTOM RIB, DISTRESSED, SLEEVE LENGTH, LENGTH CATEGORY, PLY and YARN; then,
the same day, WEIGHT, GG (MACHINE) and SIMILAR STYLE FROM PAST SEASON too.

----------------------------------------------------------------------
WHY EXCEL DOES THE DELETING

A master is 130-150MB, nearly all of it photographs, and openpyxl drops
every picture, shape and comment when it saves. So openpyxl only READS
here (which rows, and afterwards whether the result is right), and the
rows are deleted by Microsoft Excel itself, driven by AppleScript — the
same as a person selecting the rows and choosing Delete. Excel moves the
photos, the merged cells and the formulas up with the rows below.

WHICH ROWS

A page's attribute rows carry their name in the column after the last
garment (see read_matrix.py). A row is deleted when the LAST text in it,
normalised the way read_matrix.norm does, is one of LABELS, and that text
stands in the sheet's label column. Not when any cell says it: "IM" is
also the chip text inside every card of the IM row, and S27's HOLD sheet
has an "IM" in its BASE BODY row, which stays.

The label column is found by the labels that STAY (KEPT: BASE BODY,
SLEEVE CATEGORY, POLA …): a column holding one of them on the sheet is a
label column. It moves from page to page, so there may be several.

That is what leaves S27's CXL sheet alone. It is cancelled cards pasted
side by side with no label column, so the "IM" at the end of its row 42
is the last card's chip, not a label; and one card there sits two rows
lower than the rest, so deleting a whole row would cut through it.

WHAT --apply DOES, in this order, stopping at the first thing wrong

  1. copies the workbook beside itself as "<name> BACK UP <date> <time>"
     and checks the copy is byte for byte the original
  2. copies it again into Excel's own folder (Excel is sandboxed, and
     asks before opening a file on the Drive), and has Excel delete the
     rows there, bottom-up, and save
  3. reads the result back and checks it: none of the labels is left;
     every other row with text in it is the same row, moved up by the
     number of rows deleted above it; the sheets are the same; there are
     as many pictures as before
  4. checks the original on the Drive has not changed since step 1 —
     somebody saving it meanwhile would be overwritten — and only then
     puts the result in its place

The backup is the undo: copy it back over the master.
----------------------------------------------------------------------
"""
import hashlib
import re
import shutil
import subprocess
import sys
import zipfile
from datetime import datetime
from pathlib import Path

from openpyxl import load_workbook
import openpyxl.reader.excel as _excel

# The values are all that is read; see read_matrix.py on why the
# stylesheet is skipped.
_excel.apply_stylesheet = lambda archive, wb: None

LABELS = {
    'IM', 'IM PRICE', 'YARN %',
    # The workbooks spell it "COTOR"; both are the same row.
    'ENTER COLOR IN IM', 'ENTER COTOR IN IM',
    'CONSTRUCTION', 'PRINTED', 'BOTTOM TYPE', 'BOTTOM RIB', 'DISTRESSED',
    'SLEEVE LENGTH', 'LENGTH CATEGORY', 'PLY', 'YARN',
    # Asked for later the same day.
    'WEIGHT', 'GG (MACHINE)', 'SIMILAR STYLE FROM PAST SEASON',
}
# The labels that stay, which say where a sheet's label column is
# (read_matrix.FIELDS, MEASURES, STEPS and NOTES, less LABELS).
KEPT = {
    'BASE BODY', 'SLEEVE CATEGORY', 'LEBAR/WIDTH', 'TINGGI/LENGTH',
    'POLA', 'SPEC', 'PB HAVE CHOSEN THE COLOR', 'HANGING SWATCH SPEC',
    'HANGING SWATCH KNIT', 'NOTE FOR WAYAN', 'PB NOTE',
}

WORK = Path.home() / 'Library/Containers/com.microsoft.Excel/Data/matrix-row-delete'


def norm(text) -> str:
    """A label as read_matrix spells it: no dashes, no double spaces, upper."""
    s = str(text or '').replace('\xa0', ' ').strip()
    s = s.lstrip('-').strip()
    return re.sub(r'\s+', ' ', s).upper()


def read_rows(path: Path) -> dict:
    """Every row with text in it, per sheet:
    {sheet: {row: ((texts...), column of the last text)}}."""
    wb = load_workbook(path, read_only=True, data_only=True)
    out = {}
    for ws in wb.worksheets:
        rows = {}
        for row in ws.iter_rows():
            cells = [c for c in row
                     if isinstance(getattr(c, 'value', None), str) and norm(c.value)]
            if cells:
                # A blank cell read this way has no address; a cell with
                # text in it always has one.
                rows[cells[0].row] = (tuple(norm(c.value) for c in cells),
                                      cells[-1].column)
        out[ws.title] = rows
    wb.close()
    return out


def to_delete(rows: dict) -> dict:
    """{sheet: [(row, why)]}: the rows to go, top-down."""
    out = {}
    for sheet, by_row in rows.items():
        label_cols = {col for texts, col in by_row.values() if texts[-1] in KEPT}
        gone = [(r, by_row[r][0][-1]) for r in sorted(by_row)
                if by_row[r][0][-1] in LABELS and by_row[r][1] in label_cols]
        if gone:
            out[sheet] = gone
    return out


def pictures(path: Path) -> int:
    """How many pictures the drawings place, across every sheet."""
    with zipfile.ZipFile(path) as z:
        return sum(z.read(n).count(b'<xdr:pic>') for n in z.namelist()
                   if n.startswith('xl/drawings/drawing') and n.endswith('.xml'))


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def runs(rows: list) -> list:
    """[42, 43, 44, 48] -> ["42:44", "48:48"], bottom-up."""
    out = []
    for r in sorted(rows):
        if out and out[-1][1] == r - 1:
            out[-1][1] = r
        else:
            out.append([r, r])
    return [f'{a}:{b}' for a, b in reversed(out)]


def applescript(path: Path, plan: dict) -> str:
    q = lambda s: s.replace('\\', '\\\\').replace('"', '\\"')
    lines = [f'set f to (POSIX file "{q(str(path))}") as text',
             'with timeout of 3600 seconds',
             'tell application "Microsoft Excel"',
             '  set wb to open workbook workbook file name f update links do not update links',
             '  set display alerts to false']
    for sheet, gone in plan.items():
        lines.append(f'  set ws to worksheet "{q(sheet)}" of wb')
        for rng in runs([r for r, _ in gone]):
            lines.append(f'  delete range (range "{rng}" of ws) shift shift up')
    lines += ['  save wb', '  close wb saving no', '  set display alerts to true',
              'end tell', 'end timeout']
    return '\n'.join(lines)


def check(before: dict, after: dict, plan: dict) -> list:
    """What is wrong with `after`, as sentences. Empty when it is right."""
    wrong = []
    if list(before) != list(after):
        wrong.append(f'the sheets changed: {list(before)} -> {list(after)}')
        return wrong
    for sheet, rows in before.items():
        gone = sorted(r for r, _ in plan.get(sheet, []))
        left = to_delete({sheet: after[sheet]}).get(sheet, [])
        if left:
            wrong.append(f'{sheet}: still has {[(r, why) for r, why in left][:5]}')
        expect = {}
        for r, texts in rows.items():
            if r in gone:
                continue
            expect[r - sum(1 for g in gone if g < r)] = texts
        if expect != after[sheet]:
            moved = [r for r in expect if after[sheet].get(r) != expect[r]]
            extra = [r for r in after[sheet] if r not in expect]
            wrong.append(f'{sheet}: {len(moved)} rows not where they should be'
                         f' (first {moved[:5]}), {len(extra)} unexpected (first {extra[:5]})')
    return wrong


def main(paths: list, apply: bool) -> int:
    failed = 0
    for path in paths:
        path = Path(path)
        print(f'\n=== {path.name}')
        before = read_rows(path)
        plan = to_delete(before)
        total = sum(len(g) for g in plan.values())
        for sheet, gone in plan.items():
            print(f'  {sheet}: {len(gone)} rows')
            for r, why in gone:
                print(f'      row {r:5}  {why}')
        print(f'  {total} rows in all')
        if not apply or not total:
            continue

        stamp = datetime.now().strftime('%d-%m-%Y %H%M')
        backup = path.with_name(f'{path.stem} BACK UP {stamp}{path.suffix}')
        if backup.exists():
            print(f'  STOP: {backup.name} exists already'); failed += 1; continue
        original = sha256(path)
        shutil.copy2(path, backup)
        if sha256(backup) != original:
            print('  STOP: the backup is not the same as the original'); failed += 1; continue
        print(f'  backed up to {backup.name}')

        WORK.mkdir(parents=True, exist_ok=True)
        work = WORK / path.name
        shutil.copy2(path, work)
        pics = pictures(work)
        script = applescript(work, plan)
        done = subprocess.run(['osascript', '-'], input=script, text=True,
                              capture_output=True)
        if done.returncode:
            print(f'  STOP: Excel said {done.stderr.strip()}'); failed += 1; continue

        after = read_rows(work)
        wrong = check(before, after, plan)
        pics_after = pictures(work)
        if pics_after != pics:
            wrong.append(f'{pics} pictures before, {pics_after} after')
        if wrong:
            print('  STOP: the result is not right, and the master is untouched:')
            for w in wrong:
                print('     ', w)
            failed += 1; continue
        print(f'  checked: {total} rows gone, every other row moved up with them,'
              f' {pics_after} pictures as before')

        if sha256(path) != original:
            print('  STOP: the master changed on the Drive while this ran;'
                  f' the result is left at {work}'); failed += 1; continue
        shutil.copyfile(work, path)
        work.unlink()
        print(f'  saved over {path.name}')
    return 1 if failed else 0


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--apply']
    if not args:
        print(__doc__); sys.exit(2)
    sys.exit(main(args, '--apply' in sys.argv[1:]))
