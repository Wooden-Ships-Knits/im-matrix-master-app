"""The release-plan sheet's legend: what the colour of a style's box means.

Every release tab has the same legend across its top, and each colour of a
style on the tab sits in a box filled with one of them:

    ALREADY RELEASED  FUTURE RELEASE  SAME RELEASE DATE BUT DIFFERENT
    COLLECTION  O4 STYLES/COLORS (#PCS OF POSSIBLE)  REPEAT COLOR

and white for a new colour. The board draws the same boxes and replaces the
sheet: a box's colour is the one set for it on the board, else SY-AV's own
word — repeat colour or new. (S27's sheet boxes were copied in once, on
4 Dec 2026, read from the workbook's shapes; they are marks like any other.)
"""
import re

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
