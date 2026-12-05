"""Double photos: two people, two styles or more (or one style in two
colours), one picture.

The shoot marks them with a "D" before the frame number —
`S26 KATE STRIPED V CT CAPRICE PINK D M0117 - CC.jpg` — and files a copy in
the Dropbox folder of every style in the picture (`S26-KATE STRIPED V
COTTON/`, `S26-MINI DAISY V COTTON/`), byte for byte the same. So a double is
one content hash, and its styles are the folders it is in; the colour is the
one of the style's colours its file name spells out there.

A repeat style's doubles were taken the season it was new, so they are read
from that season's folder too (S26-FLAG V TEE COTTON/ for S27's FLAG V TEE
COTTON): a style folder of any season counts, and the styles handed in carry
their earlier names (store.double_styles).

The same earlier shoots hold a repeat's single photos, one colour each
(`S26 FLAG V TEE CT FLAG M0042.jpg`): a repeat colour that has no photo in
PDM takes one from there (repeat_photos).

Pure, like build.py: what a double is, whose it is, and which copy of a
frame a style keeps. Dropbox is read in sync.py, the result kept in store.py.
"""
import re
from collections import Counter
from dataclasses import dataclass, field

from .view import named_for, slug

IMAGES = (".jpg", ".jpeg", ".png")

# "<style, shortened> <colour> [T|S] D [(S)] <frame>[ - CC| (2)|…]"
_MARK = re.compile(r"^(?P<before>.*?) D (?:\(S\) )?(?P<shot>[A-Z]?\d{3,})\b")

# The team's working folders inside a style's folder that hold pictures of
# something other than this season's product: an earlier season's photos,
# old ones that might be recoloured, an old design, a cancelled or held
# style. A double there is not a photo of what is released.
NOT_THIS_SHOOT = re.compile(r"/[^/]*(RECOLOR|PAST SEASON|OLD DESIGN|CANCEL|HOLD FROM)[^/]*/")


_FOLDER = re.compile(r"^([SF]\d{2})-(.+)$", re.I)


@dataclass
class Double:
    content_hash: str
    path: str                   # one of its files, to fetch it from
    size: int | None
    shot: str                   # the frame number, M0117
    styles: dict = field(default_factory=dict)      # style id -> its colours on it
    shoot: str = ""             # the season it was taken, S26


def parse(name) -> tuple[str, str] | None:
    """(the name before the D, the frame) for a double photo's file name;
    None for anything else — a single photo, a raw file, a macOS '._' shadow."""
    name = str(name or "")
    if name.startswith("._") or not name.lower().endswith(IMAGES):
        return None
    m = _MARK.match(name.rsplit(".", 1)[0])
    return (m["before"], m["shot"]) if m else None


def style_folder(path) -> tuple[str, str] | None:
    """(season, style) a file is filed under: its nearest folder called
    '<season>-<STYLE NAME>' — S26-KATE STRIPED V COTTON — less the ' (S)'
    some of them carry."""
    for part in reversed(str(path).split("/")[:-1]):
        m = _FOLDER.match(part.strip())
        if m:
            name = re.sub(r"\s*\(S\)\s*$", "", m.group(2)).strip()
            if name:
                return m.group(1).upper(), name
    return None


def colour_in(before, colours) -> str | None:
    """Which of the style's colours a file name spells out before the D: the
    last one in it (a colour word in the style's own name comes earlier),
    the longest of those that end there. By slug, because a file name
    cannot hold the '/' of DARKEST INDIGO/WHITE/RED."""
    text = f"-{slug(before)}-"
    best, at = None, (-1, -1)
    for c in colours or []:
        s = slug(c)
        i = text.rfind(f"-{s}-") if s else -1
        if i >= 0 and (i + len(s), len(s)) > at:
            best, at = c, (i + len(s), len(s))
    return best


def _rank(path) -> tuple:
    """Which copy of a frame is best: corrected ('- CC' in its name, or in a
    "… CC" or "… EDITED …" folder), then not waiting in NEED EDITING, then
    in a REVIEWED folder."""
    p = str(path).upper()
    folders, name = p.rsplit("/", 1)
    corrected = ("- CC" in name or bool(re.search(r"/[^/]* CC(/|$)", folders))
                 or bool(re.search(r"/[^/]*\bEDITED\b[^/]*(/|$)", folders)))
    return (corrected, "/NEED EDITING/" not in p, "REVIEWED" in p)


def plan(files, season, styles) -> tuple[list[Double], list[str]]:
    """The double photos among `files` (Dropbox listing rows: name,
    path_display, path_lower, content_hash, size) that show any of the
    season's `styles` ([{id, name, colours}], a style once per name it has
    gone by), and the season's own style folders with doubles in them that
    are no style of the season — an earlier season's folders are full of
    styles that did not come back, and are not reported.

    The shoot keeps several copies of a frame — as shot, colour-corrected,
    reviewed — each its own file. A style shows one of them, the best
    (_rank); a copy that is no style's best is left out. So is anything in a
    working folder of other seasons' or old pictures (NOT_THIS_SHOOT).
    """
    by_slug: dict = {}
    for s in styles:
        by_slug.setdefault(slug(s["name"]), []).append(s)
    groups: dict = {}
    unknown = set()
    for f in files:
        parsed = parse(f["name"])
        if not parsed or NOT_THIS_SHOOT.search(str(f["path_display"]).upper()):
            continue
        found_in = style_folder(f["path_display"])
        if not found_in:
            continue
        shoot, folder = found_in
        candidates = by_slug.get(slug(folder))
        if not candidates:
            if shoot == str(season).upper():
                unknown.add(folder)
            continue
        before, shot = parsed
        colour_of = {s["id"]: colour_in(before, s["colours"]) for s in candidates}
        # Two styles of one name: the one whose colour the file spells.
        named = [s for s in candidates if colour_of[s["id"]]] or candidates
        g = groups.setdefault(f["content_hash"], {"files": [], "shots": Counter(), "styles": {},
                                                  "shoot": shoot})
        g["files"].append(f)
        g["shots"][shot] += 1
        for s in named:
            colours = g["styles"].setdefault(s["id"], set())
            if colour_of[s["id"]]:
                colours.add(colour_of[s["id"]])

    found = []
    for h, g in groups.items():
        first = min(g["files"], key=lambda x: x["path_lower"])
        found.append((max(_rank(x["path_display"]) for x in g["files"]),
                      Double(h, first["path_lower"], first.get("size"),
                             g["shots"].most_common(1)[0][0],
                             {sid: sorted(c) for sid, c in g["styles"].items()}, g["shoot"])))
    # Each style keeps its best copy of each frame — of each shoot: frame
    # numbers start again every season.
    best: dict = {}
    for rank, d in found:
        for sid in d.styles:
            key = (sid, d.shoot, d.shot)
            if key not in best or (rank, d.content_hash) > best[key][0]:
                best[key] = ((rank, d.content_hash), d)
    for _, d in found:
        d.styles = {sid: c for sid, c in d.styles.items() if best[(sid, d.shoot, d.shot)][1] is d}
    kept = sorted((d for _, d in found if d.styles), key=lambda d: (d.shoot, d.shot, d.content_hash))
    return kept, sorted(unknown)


@dataclass
class RepeatPhoto:
    style_id: int
    colour: str
    content_hash: str
    path: str
    size: int | None
    shoot: str


def is_single(name) -> bool:
    """A photo of one style — a picture file that is not a double."""
    name = str(name or "")
    return (not name.startswith("._") and name.lower().endswith(IMAGES) and parse(name) is None)


def shoot_order(code) -> tuple:
    """S26 < F26 < S27: the year, then spring before fall."""
    code = str(code or "").upper()
    return (int(code[1:]) if code[1:].isdigit() else 0, 1 if code.startswith("F") else 0)


def repeat_photos(files, season, styles, wanted) -> list[RepeatPhoto]:
    """For each repeat colour in `wanted` ({(style id, colour)}: the ones with
    no photo in PDM), one single photo of it from an earlier shoot: a file in
    the style's folder there whose name spells that colour. The latest shoot
    first, then the best copy (_rank) — a style that ran S26 and F26 without
    a new shoot in F26 is found in 26SPRING all the same. Never the season's
    own shoot (its photos are the team's to upload), never a working folder
    of other pictures (NOT_THIS_SHOOT)."""
    by_slug: dict = {}
    for s in styles:
        by_slug.setdefault(slug(s["name"]), []).append(s)
    best: dict = {}
    for f in files:
        if not is_single(f["name"]) or NOT_THIS_SHOOT.search(str(f["path_display"]).upper()):
            continue
        found_in = style_folder(f["path_display"])
        if not found_in or found_in[0] == str(season).upper():
            continue
        shoot, folder = found_in
        stem = f["name"].rsplit(".", 1)[0]
        for s in by_slug.get(slug(folder), []):
            colour = colour_in(stem, s["colours"])
            if not colour or (s["id"], colour) not in wanted:
                continue
            key = (shoot_order(shoot), _rank(f["path_display"]), f["path_lower"])
            if (s["id"], colour) not in best or key > best[(s["id"], colour)][0]:
                best[(s["id"], colour)] = (key, RepeatPhoto(s["id"], colour, f["content_hash"],
                                                             f["path_lower"], f.get("size"), shoot))
    return sorted((p for _, p in best.values()), key=lambda p: (p.style_id, p.colour))


def repeat_photo_name(season, style_name, colour, content_hash, ext=".jpg") -> str:
    """s27/repeats/flag-v-tee-cotton_flag-0123456789.jpg: a repeat colour's
    photo from an earlier shoot, apart from the team's own colour photos."""
    return f"{str(season).lower()}/repeats/{slug(style_name)}_{slug(colour)}-{content_hash[:10]}{ext}"


def photo_name(season, style_names, shot, content_hash, ext=".jpg") -> str:
    """Where a double's copy is kept in PDM's photos: the season's doubles
    folder, named for its styles and frame, and the start of its hash so two
    frames of one number stay apart — s27/doubles/kate-…+mini-…-m0117-0123456789.jpg."""
    return (f"{str(season).lower()}/doubles/{named_for(style_names)}-{slug(shot)}-"
            f"{content_hash[:10]}{ext}")
