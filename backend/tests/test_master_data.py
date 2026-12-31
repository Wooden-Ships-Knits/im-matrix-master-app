"""Master Data: the spreadsheet's tab as rows, and each row's style."""
import pytest

from app import master_data as md
from app.release_plan.sheet import SheetError


def paint(hexed=None):
    if not hexed:
        return {}
    r, g, b = (int(hexed[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return {"effectiveFormat": {"backgroundColor": {"red": r, "green": g, "blue": b}}}


HEADS = ["``", "CODE", "DESCRIPTION", "COLOR", "RF DATE ", "", "PIC", "ACTUAL COMPLETE DATE", "PIC", "WIDTH CM\n", "DFS"]
TOP = ["", "FROM IM", "FROM IM", "FROM IM", "", "", "COLOR CORRECT", "", "SALE", "S/M - (6-8)", ""]
SHOWN = [TOP, HEADS,
         ["", "K57Y2W009", "ALPINE CREW CHUNKY", "RED", "Tue, Sep 1", "", "Ada", "TBD", "Bo", "54", "#REF!"],
         ["", "", "", "", "", "", "", "", "", "", "#REF!"],
         ["", "K57Y2W010", "BEACH V", "BLUE"]]
RAW = [TOP, HEADS, ["", "K57Y2W009", "ALPINE CREW CHUNKY", "RED", 46266, "", "Ada", "TBD", "Bo", 54, "#REF!"], [],
       ["", "K57Y2W010", "BEACH V", "BLUE"]]
GRID = {"rowData": [{}, {"values": [paint(), paint("#980000")]},
                    {"values": [paint(), paint("#ffff00"), paint("#ffffff")]}],
        "columnMetadata": [{"pixelSize": 21}, {"pixelSize": 90, "hiddenByUser": True}]}
MERGES = [{"endRowIndex": 1, "startColumnIndex": 6, "endColumnIndex": 8}]


def test_a_tab_is_read_with_its_headings_dates_and_colours():
    columns, rows, palette = md.parse(SHOWN, RAW, GRID, MERGES)
    at = {c["field"]: i for i, c in enumerate(columns) if c["field"]}
    assert at == {"code": 1, "name": 2, "colour": 3, "rf": 4, "cc_pic": 6, "cc_actual": 7,
                  "sale_pic": 8, "width_sm": 9}
    assert [i for i, c in enumerate(columns) if c["rule"]] == [0, 5]
    assert columns[1]["color"] == "#980000" and columns[1]["hidden"] and columns[1]["width"] == 90
    assert columns[10]["hidden"]                       # nothing but broken formulas
    assert [r["n"] for r in rows] == [3, 5]            # a row with no style is no row
    assert rows[0]["c"][4] == "2026-09-01" and rows[0]["c"][9] == "54"
    assert palette[rows[0]["b"][1]] == "#ffff00" and rows[0]["b"][2] == "."
    assert all(len(r["c"]) == len(r["b"]) == len(columns) for r in rows)


def test_a_column_keeps_its_key_when_it_is_moved():
    columns, _, _ = md.parse(SHOWN, RAW, GRID, MERGES)
    keys = [c["key"] for c in columns]
    assert len(set(keys)) == len(keys)
    assert keys[6] == "cc_pic" and keys[10] == "/DFS"


def test_the_old_layout_is_not_guessed_at():
    assert md.parse([["", "w"], [], ["x"]], [], {}, []) is None


@pytest.mark.parametrize("shown,raw,want", [
    ("Fri, Jan 1", 46388, "2027-01-01"), ("46388", 46388, None), ("$149", 149, None), ("TBD", "TBD", None)])
def test_only_a_date_is_a_date(shown, raw, want):
    assert md.as_date(shown, raw) == want


def test_a_row_finds_its_style_and_the_right_photo():
    fields = {"code": 0, "name": 1, "colour": 2}
    app = {"styles": [
        {"id": 1, "name": "ALPINE CREW CHUNKY", "name_sy": None, "photo": "/a.jpg", "code": "K57Y2W9"},
        {"id": 2, "name": "BEACH V", "name_sy": "SHORE V", "photo": None, "code": "K57C2W10"},
        {"id": 3, "name": "BEACH V", "name_sy": None, "photo": "/c.jpg", "code": "K57C2W11"}],
        "colours": [{"style_id": 1, "colour": "RED/BLUE", "photo": "/red.jpg"},
                    {"style_id": 3, "colour": "TAN", "photo": None}]}
    rows = [{"c": c} for c in (["", "Alpine Chunky Crew", "RED / BLUE"], ["", "BEACH V", "TAN"],
                               ["", "SHORE V", "X"], ["K57Y2W009", "RENAMED", "GREY"], ["", "NOBODY", ""])]
    assert md.link(rows, fields, app) == 4
    assert [r.get("style_id") for r in rows] == [1, 3, 2, 1, None]
    assert rows[0]["photo"] == "/red.jpg" and "style_photo" not in rows[0]
    assert rows[1]["photo"] == "/c.jpg" and rows[1]["style_photo"]
    assert "photo" not in rows[2]


def test_a_sheet_that_cannot_be_read_keeps_the_last_copy(monkeypatch):
    monkeypatch.setattr(md, "_kept", {})
    monkeypatch.setattr(md, "_read_tab", lambda s: {"columns": None, "of": s})
    first, problem = md._tab("F26", False)
    assert first["of"] == "F26" and problem is None

    def refuse(_season):
        raise SheetError(502, "Google Sheets did not answer")
    monkeypatch.setattr(md, "_read_tab", refuse)
    assert md._tab("F26", False) == (first, None)      # still the kept one
    assert md._tab("F26", True) == (first, "Google Sheets did not answer")
    with pytest.raises(SheetError):
        md._tab("S27", False)
