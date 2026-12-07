"""The Marketing Calendar's plan, read for its release dates.

The contract is the Blast Planner's proposal (marketing-calendar.md):
GET /api/v1/blast-plan?from=&to= with a bearer token, JSON back. PDM keeps
only the `release` items, which are the season's releases, and the `sale`
items, which say which of the sheet's SALE tabs are sales rather than
releases. With MARKETING_CALENDAR_URL unset this is never called, and the
sync uses the sheet alone.
"""
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

from ..settings import settings

TIMEOUT = 10
PATH = "/api/v1/blast-plan"


class CalendarError(Exception):
    """The calendar could not be read. The sync goes on without it."""


def configured() -> bool:
    return bool(settings.marketing_calendar_url.strip())


def endpoint() -> str:
    """MARKETING_CALENDAR_URL may be the site or the endpoint itself — the
    calendar's owners hand out the latter — and both mean the same thing."""
    url = settings.marketing_calendar_url.strip().rstrip("/")
    return url if url.endswith(PATH) else url + PATH


def release_items(start: date, end: date) -> list[dict]:
    qs = urllib.parse.urlencode({"from": start.isoformat(), "to": end.isoformat()})
    req = urllib.request.Request(
        f"{endpoint()}?{qs}",
        headers={"Authorization": f"Bearer {settings.marketing_calendar_token}",
                 "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            body = json.load(r)
    except urllib.error.HTTPError as exc:
        raise CalendarError(f"Marketing Calendar answered {exc.code}: {_code(exc)}") from exc
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        raise CalendarError(f"Marketing Calendar did not answer: {exc}") from exc
    return releases(body)


def _code(exc) -> str:
    """The contract's error code, or a placeholder when the body has none."""
    try:
        return json.load(exc)["error"]["code"]
    except Exception:  # noqa: BLE001 - any body at all may come back
        return "no error code"


KEEP = ("release", "sale")


def releases(body) -> list[dict]:
    """The release and sale items that carry a real date. Blasts, holidays
    and anything else are dropped."""
    items = body.get("items") if isinstance(body, dict) else None
    if not isinstance(items, list):
        raise CalendarError("Marketing Calendar sent something that is not a plan")
    out = []
    for i in items:
        if not isinstance(i, dict) or i.get("type") not in KEEP:
            continue
        try:
            date.fromisoformat(str(i.get("date")))
        except ValueError:
            continue
        out.append(i)
    return out
