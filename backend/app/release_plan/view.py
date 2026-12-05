"""How the release plan reads, to the PDM page and to the Blast Planner.

Pure, like build.py: the colour-photo rule, absolute photo links, the date
range /api/v1 accepts, and a sheet link turned into its id.
"""
import re
from datetime import date, timezone

# The same limit as the Marketing Calendar's own API (marketing-calendar.md).
MAX_RANGE_DAYS = 400

_SHEET_URL = re.compile(r"/spreadsheets/d/([A-Za-z0-9_-]+)")
_SHEET_ID = re.compile(r"[A-Za-z0-9_-]{25,}")


class InvalidRange(ValueError):
    """from/to missing, not dates, reversed, or too far apart."""


def parse_range(start, end) -> tuple[date, date]:
    if not start or not end:
        raise InvalidRange("Both from and to are required, as YYYY-MM-DD.")
    try:
        first, last = date.fromisoformat(start), date.fromisoformat(end)
    except ValueError:
        raise InvalidRange("from and to must be dates, as YYYY-MM-DD.") from None
    if last < first:
        raise InvalidRange("to is before from.")
    if (last - first).days > MAX_RANGE_DAYS:
        raise InvalidRange(f"The range is longer than {MAX_RANGE_DAYS} days.")
    return first, last


def slug(text) -> str:
    """A name as the photos in the bucket spell it:
    'BALLET 3/4 SLEEVE TOP COTTON' -> 'ballet-3-4-sleeve-top-cotton'."""
    return re.sub(r"[^a-z0-9]+", "-", str(text or "").lower()).strip("-")


def colour_files(names) -> dict:
    """{stem: name} for the photos listed under <season>/colours/.

    'marina-crew-mercer_pale-shale_743' -> 's27/colours/marina-crew-mercer_pale-shale_743.jpg'
    """
    return {str(n).rsplit("/", 1)[-1].rsplit(".", 1)[0]: n for n in names or []}


def bucket_photo(files, style_name, colour, style_id) -> str | None:
    """The colour's photo in the bucket, found by its name: style_colour,
    or style_colour_<style id> where two styles of a season share a name."""
    stem = f"{slug(style_name)}_{slug(colour)}"
    name = files.get(f"{stem}_{style_id}") or files.get(stem)
    return f"/uploads/{name}" if name else None


def main_photo_colour(style_photo, style_name) -> str | None:
    """The colour the style's main photo shows, when its file name says so.

    The imported main photos are named <style>_<sample colour>.jpg
    (docs/version.md, v1.2c): `arden-cropped-crew-cotton_soft-apricot.jpg`
    is SOFT APRICOT. Named for the style alone, or uploaded under a random
    name, it says nothing about its colour — and then it is nobody's.
    Returns the colour's slug, or None.
    """
    name = str(style_photo or "").rsplit("/", 1)[-1].rsplit(".", 1)[0]
    prefix = slug(style_name) + "_"
    if not name.startswith(prefix):
        return None
    rest = name[len(prefix):]
    # "..._<colour>_<style id>" where two styles of a season share a name.
    return re.sub(r"_\d+$", "", rest) or None


def release_photo_name(season, style_names, token, ext=".jpg") -> str:
    """Where a photo uploaded on the release plan is kept: the season's
    release-plan folder, named for the styles in it, so the bucket reads
    for itself — s27/release-plan/beach-v-cotton+heart-tee-cotton-<token>.jpg.
    Three names at most, then how many more."""
    return f"{str(season).lower()}/release-plan/{named_for(style_names)}-{token}{ext}"


def named_for(style_names) -> str:
    """Styles as a file name says them: three at most, then how many more."""
    names = [slug(n) for n in style_names if slug(n)]
    shown = "+".join(names[:3]) + (f"+{len(names) - 3}-more" if len(names) > 3 else "")
    return shown or "photo"


def colour_photos(style_photo, colors, files=None, style_name="", style_id=None,
                  tagged=None, repeats=None) -> list[dict]:
    """Each colour's picture: a release-plan photo tagged with this style and
    colour (`tagged`, colour -> url) first, then its own (uploaded on the SY-AV sheet), else the
    one in the bucket named for the style and colour, else — for a repeat —
    its photo from an earlier shoot (`repeats`, colour -> url), else the
    style's main photo if — and only if — the main photo's name says it is
    this colour.

    Not "the first colour gets the main photo" (frontend/src/photo.js): the
    main photo is of the sample colour, which is often not the first.
    CYNTHIA HALF SLEEVE TOP's is pink, PINK TOFFEE, and its first colour is
    CORNISH BLUE — which showed a pink sweater until 3 Dec 2026.
    Never another colour's picture.
    """
    files, tagged, repeats = files or {}, tagged or {}, repeats or {}
    main = main_photo_colour(style_photo, style_name)
    out = []
    for c in colors:
        own = (tagged.get(c["name"]) or c.get("photo_url")
               or bucket_photo(files, style_name, c["name"], style_id)
               or repeats.get(c["name"]))
        if not own and main and slug(c["name"]) == main:
            own = style_photo
        out.append({"name": c["name"], "photo_url": own or None})
    return out


def absolute(path, base) -> str | None:
    """'/uploads/x.jpg' on PUBLIC_URL. Unchanged with no base, or if already absolute."""
    if not path:
        return None
    if not base or re.match(r"https?://", path):
        return path
    return base.rstrip("/") + "/" + path.lstrip("/")


def sheet_id(text) -> str | None:
    """The spreadsheet id from a pasted link, or a bare id. None if neither."""
    s = str(text or "").strip()
    m = _SHEET_URL.search(s)
    if m:
        return m.group(1)
    return s if _SHEET_ID.fullmatch(s) else None


def sheet_url(spreadsheet_id) -> str:
    return f"https://docs.google.com/spreadsheets/d/{spreadsheet_id}/edit"


def utc(ts) -> str | None:
    """A timestamp as the API writes it: UTC, whole seconds, with Z."""
    if ts is None:
        return None
    return ts.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def api_release(r, base) -> dict:
    """One release row (store.releases) as /api/v1 and the page give it."""
    return {
        "id": f"{r['season']}:{r['key']}",
        "season": r["season"],
        "name": r["name"],
        "calendar_id": r["calendar_id"],
        "collections": list(r.get("collections") or []),
        "date": r["date"].isoformat() if r["date"] else None,
        "end_date": r["end_date"].isoformat() if r["end_date"] else None,
        "tentative": r["tentative"],
        "cancelled": r["cancelled"],
        "styles": [{
            "style_id": s["style_id"],
            "name": s["name"],
            "collection": s["collection"],
            "slot": s["slot"],
            "release_collection": s.get("release_collection") or "",
            "photo_url": absolute(s["photo_url"], base),
            "release_photo": absolute(s.get("release_photo"), base),
            "colors": [{"name": c["name"], "photo_url": absolute(c["photo_url"], base)}
                       for c in s["colors"]],
            "double_photos": [{"photo_url": absolute(d["photo_url"], base),
                               "shoot": d.get("shoot") or None,
                               "colours": d["colours"],
                               "with": [{"style_id": o["style_id"], "name": o["name"],
                                         "colours": o["colours"]} for o in d["with"]]}
                              for d in s.get("double_photos") or []],
        } for s in r["styles"]],
    }


def api_body(releases, synced_at, base, now) -> dict:
    return {"generated_at": utc(now),
            "synced_at": utc(synced_at),
            "date_time_zone": "America/New_York",
            "releases": [api_release(r, base) for r in releases]}


def pick_collection(style_collection, release_collections) -> str:
    """Which of a release's collections a style belongs under, for the
    board's first fill from the sheet: the one whose name contains the
    style's (PDM's BEACH under the calendar's BEACH + LAKE); the only one,
    when the release has one; otherwise none ('')."""
    words = set(re.findall(r"[A-Z0-9]+", str(style_collection or "").upper()))
    if words:
        for c in release_collections:
            if words <= set(re.findall(r"[A-Z0-9]+", c.upper())):
                return c
    return release_collections[0] if len(release_collections) == 1 else ""
