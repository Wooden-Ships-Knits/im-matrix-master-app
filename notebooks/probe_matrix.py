"""Look at a Matrix Master workbook without loading anything.

    notebooks/run.sh probe_matrix.py "<path to .xlsx>" [sheet] [rows] [cols]

Read-only and values-only: the file is 130–230MB of embedded photos and
under 1MB of data, and openpyxl in read_only mode never unzips the
pictures.

Prints the sheet list, then a grid of the top-left corner of one sheet,
which is what the loader has to be written against — the layout is
transposed (one COLUMN per style, attributes down the rows), so the
first column is the row labels and everything after it is a garment.
"""
import sys

from openpyxl import load_workbook


def main() -> None:
    path = sys.argv[1]
    want = sys.argv[2] if len(sys.argv) > 2 else None
    rows = int(sys.argv[3]) if len(sys.argv) > 3 else 45
    cols = int(sys.argv[4]) if len(sys.argv) > 4 else 8

    wb = load_workbook(path, read_only=True, data_only=True)
    print(f'sheets ({len(wb.sheetnames)}): {wb.sheetnames}')

    name = want or wb.sheetnames[0]
    ws = wb[name]
    print(f'\n--- {name} --- {ws.max_row} rows x {ws.max_column} cols')
    for r, row in enumerate(ws.iter_rows(min_row=1, max_row=rows,
                                         max_col=cols, values_only=True), 1):
        cells = []
        for c, v in enumerate(row, 1):
            if v is None:
                continue
            text = str(v).replace('\n', ' ⏎ ')
            cells.append(f'{c}:{text[:42]}')
        if cells:
            print(f'{r:>3} | ' + ' | '.join(cells))
    wb.close()


if __name__ == '__main__':
    main()
