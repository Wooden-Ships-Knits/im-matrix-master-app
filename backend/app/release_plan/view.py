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


def colour_photos(style_photo, colors) -> list[dict]:
    """Each colour's picture, by the rule in frontend/src/photo.js: its own;
    or, for the FIRST colour only, the style's photo, which is of that
    colour; otherwise none. Never another colour's picture."""
    return [{"name": c["name"],
             "photo_url": c.get("photo_url") or (style_photo if i == 0 else None) or None}
            for i, c in enumerate(colors)]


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
        "id": f"{r['season']}:{r['sheet_gid']}",
        "season": r["season"],
        "name": r["name"],
        "calendar_names": list(r["calendar_names"] or []),
        "date": r["date"].isoformat() if r["date"] else None,
        "end_date": r["end_date"].isoformat() if r["end_date"] else None,
        "tentative": r["tentative"],
        "cancelled": r["cancelled"],
        "styles": [{
            "style_id": s["style_id"],
            "name": s["name"],
            "collection": s["collection"],
            "slot": s["slot"],
            "photo_url": absolute(s["photo_url"], base),
            "colors": [{"name": c["name"], "photo_url": absolute(c["photo_url"], base)}
                       for c in s["colors"]],
        } for s in r["styles"]],
    }


def api_body(releases, synced_at, base, now) -> dict:
    return {"generated_at": utc(now),
            "synced_at": utc(synced_at),
            "date_time_zone": "America/New_York",
            "releases": [api_release(r, base) for r in releases]}
