"""What each font colour means, read off the workbook's own legend.

    notebooks/run.sh legend_colors.py "<path to .xlsx>" [rows]

Every printed page of a Matrix Master sheet carries its key in rows 2-6,
written in the very colours it is describing. read_matrix.py skips those
rows (and switches openpyxl's stylesheet off entirely, because S26's will
not parse) — so the one place the workbook states the rule has never been
read into anything.

Prints one line per legend cell: the sheet, the cell, its font colour and
its text. Nothing is written and nothing is imported; this is here to
settle what the pens mean.
"""
import sys
from pathlib import Path

from openpyxl import load_workbook


def rgb_of(cell) -> str:
    """The font colour as RRGGBB, or a note saying it is not a plain one."""
    font = cell.font
    colour = font.color if font else None
    if colour is None:
        return '—'
    if colour.type == 'rgb' and colour.rgb:
        return str(colour.rgb)[-6:]
    if colour.type == 'theme':
        return f'theme{colour.theme}' + (f'/tint{colour.tint:+.2f}'
                                         if colour.tint else '')
    return str(colour.type)


def main() -> None:
    path = Path(sys.argv[1])
    rows = int(sys.argv[2]) if len(sys.argv) > 2 else 8
    book = load_workbook(path, data_only=True)
    print(f'{path.name} — {len(book.sheetnames)} sheets\n')
    for name in book.sheetnames:
        sheet = book[name]
        print(f'--- {name} ---')
        for row in sheet.iter_rows(min_row=1, max_row=rows):
            for cell in row:
                text = str(cell.value or '').strip()
                if not text:
                    continue
                print(f'  {cell.coordinate:>6}  {rgb_of(cell):>14}  {text[:90]}')
        print()


if __name__ == '__main__':
    main()
