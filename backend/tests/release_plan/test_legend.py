"""The sheet's legend: fills to legends, and the sheet's boxes to marks."""
import io
import zipfile

from app.release_plan import legend


def test_a_fill_is_the_legend_nearest_it_and_notes_are_none():
    assert legend.from_fill("00B0F0") == "repeat"
    assert legend.from_fill("FFFFFF") == legend.from_fill("lt1") == "new"
    assert legend.from_fill("1EFF00") == "already_released"
    assert legend.from_fill("FFC000") == "future_release"
    assert legend.from_fill("B482DA") == "same_date"          # the sheet's other purple
    assert legend.from_fill("00FFFF") == "o4"
    # Yellow TBD notes, red CXL notes, grey dates: not a legend.
    assert legend.from_fill("FFFF00") is None
    assert legend.from_fill("FF0000") is None
    assert legend.from_fill("BFBFBF") is None


KATE = {"id": 11, "name": "KATE STRIPED V COTTON", "colours": ["CAPRICE PINK", "WHITE/BLACK/KHAKI"]}


def box(tab, group, fill, name, colour, cx=0, cy=0):
    return {"tab": tab, "group": group, "fill": fill, "name": name, "colour": colour,
            "text": f"{name} {colour}".strip(), "cx": cx, "cy": cy}


def test_boxes_become_marks_on_their_tabs_release():
    got, missed = legend.marks(
        [box("JAN 2-NH REPEATS", 1, "00B0F0", "KATE STRIPED V COTTON", "WHITE/BLACK/KHAKI"),
         box("JAN 2-NH REPEATS", 1, "FFFFFF", "KATE STRIPED V COTTON", "CAPRICE PINK"),
         box("JAN 2-NH REPEATS", 2, "00B0F0", "NOBODY CREW", "RED"),          # no such style
         box("CXL", 3, "00B0F0", "KATE STRIPED V COTTON", "CAPRICE PINK")],   # no release
        "S27", {"JAN 2-NH REPEATS": "cal-1"}, {}, [KATE])
    assert sorted(got) == [("cal-1", 11, "CAPRICE PINK", "new"), ("cal-1", 11, "WHITE/BLACK/KHAKI", "repeat")]
    assert missed == 1                     # the CXL box; NOBODY CREW is no style box at all


def test_a_grey_date_over_a_box_moves_it_to_that_release():
    got, _ = legend.marks(
        [box("TBD-ESS NEW", 5, "00B0F0", "KATE STRIPED V COTTON", "CAPRICE PINK", cx=10, cy=100),
         box("TBD-ESS NEW", 5, "BFBFBF", "JAN 2", "", cx=12, cy=80),
         box("TBD-ESS NEW", 5, "FFFFFF", "KATE STRIPED V COTTON", "WHITE/BLACK/KHAKI", cx=10, cy=400)],
        "S27", {"TBD-ESS NEW": "unscheduled"}, {"2027-01-02": "cal-1"}, [KATE])
    assert sorted(got) == [("cal-1", 11, "CAPRICE PINK", "repeat"),
                           ("unscheduled", 11, "WHITE/BLACK/KHAKI", "new")]


def test_the_boxes_are_read_from_the_workbook():
    drawing = """<?xml version="1.0" encoding="UTF-8"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"
          xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
 <xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:row>5</xdr:row></xdr:from>
  <xdr:sp><xdr:spPr><a:xfrm><a:off x="10" y="20"/><a:ext cx="100" cy="50"/></a:xfrm>
    <a:solidFill><a:srgbClr val="00B0F0"/></a:solidFill></xdr:spPr>
   <xdr:txBody><a:p><a:r><a:rPr b="1"/><a:t>KATE STRIPED V COTTON</a:t></a:r></a:p>
    <a:p><a:r><a:t>WHITE/</a:t></a:r></a:p><a:p><a:r><a:t>BLACK/KHAKI</a:t></a:r></a:p></xdr:txBody></xdr:sp>
 </xdr:oneCellAnchor></xdr:wsDr>"""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("xl/workbook.xml", """<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
            xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>
            <sheet name="JAN 2-NH REPEATS" sheetId="1" r:id="rId1"/></sheets></workbook>""")
        z.writestr("xl/_rels/workbook.xml.rels", """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
            <Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>""")
        z.writestr("xl/worksheets/_rels/sheet1.xml.rels", """<Relationships xmlns="x">
            <Relationship Id="d1" Target="../drawings/drawing1.xml"/></Relationships>""")
        z.writestr("xl/drawings/drawing1.xml", drawing)
    got = legend.read_labels(buf.getvalue())
    assert [(b["tab"], b["fill"], b["name"], b["colour"]) for b in got] == \
        [("JAN 2-NH REPEATS", "00B0F0", "KATE STRIPED V COTTON", "WHITE/BLACK/KHAKI")]
    assert (got[0]["cx"], got[0]["cy"]) == (60, 45)
