"""Reading a spreadsheet the team sends back: a CSV, or an Excel .xlsx.

For the IM Sheet's Import (22 Dec 2026). The page exports a CSV. Opened in
Excel and saved, it may come back as a CSV or as an .xlsx, so both are read.
The answer is only a grid of text, row by row. Which column is which, which
row is which style, and what changed are the page's to work out
(frontend/src/imsheet.js, planImport), because the page holds the column
list and the values on screen.

No library: an .xlsx is a zip of XML, and the first sheet's cells and the
shared strings are all that are needed. So nothing is added to the image.
"""
from __future__ import annotations

import csv
import io
import re
import zipfile
from xml.etree import ElementTree as ET

MAX_BYTES = 15 * 1024 * 1024
MAX_ROWS = 60000

_NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def read(name: str, data: bytes) -> list[list[str]]:
    """The file's first sheet as rows of text. ValueError when it cannot be
    read, with a sentence the page can show."""
    if not data:
        raise ValueError("The file is empty")
    if len(data) > MAX_BYTES:
        raise ValueError("The file is larger than 15 MB")
    lower = (name or "").lower()
    if data[:2] == b"PK" or lower.endswith((".xlsx", ".xlsm")):
        rows = _xlsx(data)
    elif lower.endswith(".xls"):
        raise ValueError("That is the old Excel format (.xls). Save it as"
                         " .xlsx or .csv and import that")
    else:
        rows = _csv(data)
    # Trailing empty rows and cells are what a spreadsheet leaves behind.
    while rows and not any(c.strip() for c in rows[-1]):
        rows.pop()
    if len(rows) > MAX_ROWS:
        raise ValueError(f"The file has more than {MAX_ROWS:,} rows")
    return rows


def _csv(data: bytes) -> list[list[str]]:
    for enc in ("utf-8-sig", "cp1252"):
        try:
            text = data.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:                                               # pragma: no cover
        raise ValueError("The file could not be read as text")
    # Excel set to a European locale saves with semicolons.
    head = text.split("\n", 1)[0]
    delim = ";" if head.count(";") > head.count(",") else ","
    return [list(r) for r in csv.reader(io.StringIO(text), delimiter=delim)]


def _col(ref: str) -> int:
    """"C12" -> 2."""
    n = 0
    for ch in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + (ord(ch) - 64)
    return n - 1


def _number(text: str) -> str:
    """A number as Excel stores it, written the short way: 63, not 63.0;
    0.228, not 0.22800000000000001."""
    try:
        f = float(text)
    except ValueError:
        return text
    if f == int(f) and abs(f) < 1e15:
        return str(int(f))
    return repr(f)


def _xlsx(data: bytes) -> list[list[str]]:
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        raise ValueError("The file is not a spreadsheet Excel can save") from None
    names = set(z.namelist())

    shared: list[str] = []
    if "xl/sharedStrings.xml" in names:
        root = ET.fromstring(z.read("xl/sharedStrings.xml"))
        for si in root.findall("m:si", _NS):
            shared.append("".join(t.text or "" for t in si.iter(f"{{{_NS['m']}}}t")))

    # The first sheet in the workbook's own order, not the first file.
    path = "xl/worksheets/sheet1.xml"
    try:
        wb = ET.fromstring(z.read("xl/workbook.xml"))
        first = wb.find("m:sheets/m:sheet", _NS)
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        for rel in rels:
            if first is not None and rel.get("Id") == first.get(_REL):
                target = rel.get("Target").lstrip("/")
                path = target if target.startswith("xl/") else f"xl/{target}"
    except (KeyError, ET.ParseError):
        pass
    if path not in names:
        raise ValueError("The spreadsheet has no sheet in it")

    rows: list[list[str]] = []
    sheet = ET.fromstring(z.read(path))
    for row in sheet.iter(f"{{{_NS['m']}}}row"):
        at = int(row.get("r") or len(rows) + 1) - 1
        while len(rows) < at:
            rows.append([])
        cells: list[str] = []
        for c in row.findall("m:c", _NS):
            ref = c.get("r")
            i = _col(ref) if ref else len(cells)
            kind = c.get("t")
            v = c.find("m:v", _NS)
            if kind == "s" and v is not None:
                text = shared[int(v.text)]
            elif kind == "inlineStr":
                text = "".join(t.text or "" for t in c.iter(f"{{{_NS['m']}}}t"))
            elif kind == "b" and v is not None:
                text = "TRUE" if v.text == "1" else ""
            elif v is not None and v.text is not None:
                text = v.text if kind in ("str", "e") else _number(v.text)
            else:
                text = ""
            while len(cells) < i:
                cells.append("")
            cells.append(text)
        rows.append(cells)
        if len(rows) > MAX_ROWS:
            break
    return rows
