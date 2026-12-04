"""The release-plan sheet's legend: what the colour of a style's box means.

Every release tab has the same legend across its top, and each colour of a
style on the tab sits in a box filled with one of them:

    ALREADY RELEASED  FUTURE RELEASE  SAME RELEASE DATE BUT DIFFERENT
    COLLECTION  O4 STYLES/COLORS (#PCS OF POSSIBLE)  REPEAT COLOR

and white for a new colour. The board draws the same boxes. A box's colour
on the board is the one set for it in PDM (by hand, or copied from the
sheet), else SY-AV's own word — repeat colour or new.

The boxes are shapes over the grid, not cells: the Sheets API does not see
them. They are read from the workbook as Excel exports it (read_labels):
each box's bold runs are the style, the rest its colour, its fill the
legend. Pure, apart from that file handed in.
"""
import difflib
import io
import re
import xml.etree.ElementTree as ET
import zipfile
from datetime import date

from . import build
from .view import slug

# key: (the sheet's words, its fill). In the sheet's order, then white.
LEGEND = {
    "already_released": ("ALREADY RELEASED", "1EFF00"),
    "future_release": ("FUTURE RELEASE", "FFC000"),
    "same_date": ("SAME RELEASE DATE BUT DIFFERENT COLLECTION", "B379FF"),
    "o4": ("O4 STYLES/COLORS (#PCS OF POSSIBLE)", "00FDFF"),
    "repeat": ("REPEAT COLOR", "00B0F0"),
    "new": ("NEW COLOR", "FFFFFF"),
}


def _rgb(hexcode):
    h = str(hexcode).lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def from_fill(fill) -> str | None:
    """The legend a box's fill stands for, or None for a fill that is no
    legend (the yellow TBD notes, the red CXL ones, the grey dates). Near
    enough counts: the sheet has B482DA for its purple in places."""
    fill = {"lt1": "FFFFFF", "bg1": "FFFFFF", "none": "FFFFFF"}.get(str(fill), str(fill))
    if not re.fullmatch(r"[0-9A-Fa-f]{6}", fill):
        return None
    r, g, b = _rgb(fill)
    best, dist = None, 10 ** 9
    for key, (_, hexcode) in LEGEND.items():
        r2, g2, b2 = _rgb(hexcode)
        d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2
        if d < dist:
            best, dist = key, d
    return best if dist <= 25 ** 2 * 3 else None


# ------------------------------------------------------------ the workbook
NS = {"xdr": "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing",
      "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
_A, _XDR = f"{{{NS['a']}}}", f"{{{NS['xdr']}}}"


def _join(parts):
    """Lines of a box as one: a line ending in "/" runs on into the next."""
    out = ""
    for p in parts:
        p = " ".join(p.split())
        if p:
            out += p if (not out or out.endswith("/")) else " " + p
    return out


def _xfrm(el):
    x = el.find("a:xfrm", NS) if el is not None else None
    if x is None:
        return None

    def pair(tag, a, b):
        e = x.find(tag, NS)
        return (int(e.get(a)), int(e.get(b))) if e is not None else None
    return pair("a:off", "x", "y"), pair("a:ext", "cx", "cy"), pair("a:chOff", "x", "y"), pair("a:chExt", "cx", "cy")


def _walk(el, tf, found):
    """Every shape under el, with the transform to its top group's space."""
    for ch in el:
        if ch.tag == _XDR + "grpSp":
            off, ext, choff, chext = _xfrm(ch.find("xdr:grpSpPr", NS)) or ((0, 0), (1, 1), (0, 0), (1, 1))
            sx = ext[0] / chext[0] if chext and chext[0] else 1
            sy = ext[1] / chext[1] if chext and chext[1] else 1
            co = choff or (0, 0)
            _walk(ch, (lambda f, o=off, c=co, a=sx, b=sy:
                       (lambda p: f((o[0] + (p[0] - c[0]) * a, o[1] + (p[1] - c[1]) * b))))(tf), found)
        elif ch.tag == _XDR + "sp":
            found.append((ch, tf))


def _fill(sp):
    sppr = sp.find("xdr:spPr", NS)
    sf = sppr.find("a:solidFill", NS) if sppr is not None else None
    if sf is None:
        return "none"
    c = sf.find("a:srgbClr", NS)
    if c is not None:
        return c.get("val")
    c = sf.find("a:schemeClr", NS)
    return c.get("val") if c is not None else "?"


def read_labels(xlsx: bytes) -> list[dict]:
    """Every text box on every tab: [{tab, group, fill, name, colour, cx, cy}].
    name is the box's bold text, colour the rest; cx/cy its centre in its
    group, so a box can be told which picture or note it sits by."""
    z = zipfile.ZipFile(io.BytesIO(xlsx))
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    out, group = [], 0
    for sh in wb.find("m:sheets", NS):
        tab = sh.get("name").strip()
        target = rels[sh.get(f"{{{NS['r']}}}id")].split("/")[-1]
        try:
            wr = z.read(f"xl/worksheets/_rels/{target}.rels").decode()
        except KeyError:
            continue
        for dr in re.findall(r'Target="\.\./drawings/(drawing\d+\.xml)"', wr):
            for anchor in ET.fromstring(z.read(f"xl/drawings/{dr}")):
                if anchor.find("xdr:from", NS) is None:
                    continue
                group += 1
                found = []
                _walk(anchor, lambda p: p, found)
                for sp, tf in found:
                    paras = [[(r.findtext("a:t", "", NS),
                               (r.find("a:rPr", NS) is not None and r.find("a:rPr", NS).get("b") == "1"))
                              for r in p.iter(_A + "r")] for p in sp.iter(_A + "p")]
                    text = _join(["".join(t for t, _ in p) for p in paras])
                    if not text:
                        continue
                    name = _join(["".join(t for t, b in p if b) for p in paras])
                    colour = _join(["".join(t for t, b in p if not b) for p in paras])
                    if not name:
                        lines = [l for l in ("".join(t for t, _ in p) for p in paras) if l.strip()]
                        name, colour = _join(lines[:1]), _join(lines[1:])
                    pos = _xfrm(sp.find("xdr:spPr", NS))
                    cx = cy = None
                    if pos and pos[0] and pos[1]:
                        cx, cy = tf((pos[0][0] + pos[1][0] / 2, pos[0][1] + pos[1][1] / 2))
                    out.append({"tab": tab, "group": group, "fill": _fill(sp), "name": name,
                                "colour": colour, "text": text, "cx": cx, "cy": cy})
    return out


# ------------------------------------------------------------ labels -> marks
_DATE = re.compile(r"\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\s*(\d{1,2})\b")
_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]


def _colour(text, colours):
    k = slug(text)
    for c in colours:
        if slug(c) == k:
            return c
    close = difflib.get_close_matches(k, [slug(c) for c in colours], n=1, cutoff=0.85)
    return next(c for c in colours if slug(c) == close[0]) if close else None


def marks(labels, season, tab_release, releases_by_date, styles) -> tuple[list[tuple], int]:
    """The sheet's boxes as marks — [(release key, style id, colour, legend)]
    — and how many style boxes could not be placed.

    A box is on the release its tab is (`tab_release`, {normalised tab title:
    release key}); a grey date box over it ("JAN 2", on the TBD tabs) moves
    it to the release on that date. `styles` are [{id, name, colours}] with
    the repeats' earlier names too (store.double_styles)."""
    by_slug: dict = {}
    for s in styles:
        by_slug.setdefault(slug(s["name"]), []).append(s)
    boxes, notes = [], []
    for b in labels:
        cands = by_slug.get(slug(b["name"]))
        if cands is None:
            close = difflib.get_close_matches(slug(b["name"]), list(by_slug), n=1, cutoff=0.92)
            cands = by_slug[close[0]] if close else None
        if cands and b["colour"]:
            s = next((c for c in cands if _colour(b["colour"], c["colours"])), cands[0])
            boxes.append({**b, "style_id": s["id"], "colour_pdm": _colour(b["colour"], s["colours"]),
                          "dates": []})
        else:
            notes.append(b)
    by_group: dict = {}
    for b in boxes:
        by_group.setdefault(b["group"], []).append(b)
    for n in notes:
        m = _DATE.search(str(n["text"]).upper())
        near = [b for b in by_group.get(n["group"], []) if b["cx"] is not None and n["cx"] is not None]
        if m and near:
            target = min(near, key=lambda b: (b["cx"] - n["cx"]) ** 2 + (b["cy"] - n["cy"]) ** 2)
            target["dates"].append((_MONTHS.index(m.group(1)) + 1, int(m.group(2))))
    year = 2000 + int(str(season)[1:])
    out, missed = {}, 0
    for b in boxes:
        legend = from_fill(b["fill"])
        key = tab_release.get(build.norm(b["tab"]))
        for month, day in b["dates"]:
            try:
                key = releases_by_date.get(date(year, month, day).isoformat(), key)
            except ValueError:
                pass
        if not (legend and key and b["colour_pdm"]):
            missed += 1
            continue
        out[(key, b["style_id"], b["colour_pdm"])] = legend
    return [(k, s, c, legend) for (k, s, c), legend in out.items()], missed
