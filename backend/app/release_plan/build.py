"""The release plan's rules, with no I/O.

The sheet says which styles go out in which release. This decides what that
means in PDM: which tabs are releases, what date each one names, which PDM
style each INDEX row is, and — once the Marketing Calendar is live — what the
calendar says about each date. Whatever it cannot place becomes a problem
the page lists, never a silent gap.

DATES COME FROM THE TAB TITLE. Row 4 of each tab shows the day ("2-Jan"),
but the year stored behind it is whatever year the cell was first typed in:
on 3 Dec 2026, 23 of the 31 date cells in the S27 plan said 2026 and
FEB 20&21-SALE said 2020 and 2021. Day and month always agree with the
title, so the title is read and the year comes from the season.
"""
import re
from dataclasses import dataclass, field
from datetime import date, timedelta

# Tabs that are never releases: the index itself, and the cancelled styles.
NOT_RELEASES = {"INDEX", "CXL"}

_MONS = "JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC"
MONTHS = {m: i for i, m in enumerate(_MONS.split("|"), start=1)}
# "JAN 16", then any "&17" or "&FEB 1". Matched against norm(title).
_FIRST = re.compile(rf"({_MONS})[A-Z]* ?(\d{{1,2}})((?:&(?:(?:{_MONS})[A-Z]* ?)?\d{{1,2}})*)")
_MORE = re.compile(rf"&(?:({_MONS})[A-Z]* ?)?(\d{{1,2}})")

# The calendar contract refuses a wider range than this.
MAX_RANGE_DAYS = 400


def norm(text) -> str:
    """'TBD FEB 6 - BL ' and 'tbd feb 6-bl' are the same tab: upper case,
    whitespace collapsed, no spaces around '-' or '&'."""
    s = " ".join(str(text or "").upper().split())
    return re.sub(r" ?([-&]) ?", r"\1", s)


def style_key(name) -> str:
    """A style name as INDEX and PDM are compared: upper case, single spaces."""
    return " ".join(str(name or "").upper().split())


def season_middle(season: str) -> date:
    """1 April for a spring season, 1 October for a fall one."""
    code = str(season).strip().upper()
    year = 2000 + int(code[1:])
    return date(year, 4, 1) if code[0] == "S" else date(year, 10, 1)


def _in_season(month: int, day: int, middle: date) -> date | None:
    """The year either side of the season's that puts this day nearest its middle."""
    best = None
    for year in (middle.year - 1, middle.year, middle.year + 1):
        try:
            d = date(year, month, day)
        except ValueError:
            continue
        if best is None or abs((d - middle).days) < abs((best - middle).days):
            best = d
    return best


def tab_dates(title, season) -> tuple[date | None, date | None]:
    """The days a tab title names: 'JAN 16&17' -> (16 Jan, 17 Jan).

    The second value is None for a single day, and both are None for a
    title that names no day ('TBD-ESS NEW').
    """
    m = _FIRST.search(norm(title))
    if not m:
        return None, None
    middle = season_middle(season)
    month = MONTHS[m.group(1)]
    days = [(month, int(m.group(2)))]
    for mon, day in _MORE.findall(m.group(3) or ""):
        if mon:
            month = MONTHS[mon]
        days.append((month, int(day)))
    dates = [d for d in (_in_season(mo, dy, middle) for mo, dy in days) if d]
    if not dates:
        return None, None
    first, last = dates[0], dates[-1]
    return first, (last if last != first else None)


def is_tentative(title) -> bool:
    """'TBD' as a word anywhere: 'TBD FEB 6 - BL', 'JAN 9&10-TBD'."""
    return re.search(r"\bTBD\b", norm(title)) is not None


@dataclass
class Release:
    gid: int
    name: str
    date: date | None
    end_date: date | None
    tentative: bool
    sort_order: int
    cancelled: bool = False
    calendar_ids: list = field(default_factory=list)
    calendar_names: list = field(default_factory=list)


def releases_from_tabs(tabs, season) -> list[Release]:
    """Every tab but INDEX and CXL, in sheet order, with its dates."""
    out = []
    for order, tab in enumerate(tabs):
        name = str(tab["title"]).strip()
        if norm(name) in NOT_RELEASES:
            continue
        first, last = tab_dates(name, season)
        out.append(Release(gid=int(tab["gid"]), name=name, date=first, end_date=last,
                           tentative=is_tentative(name) or first is None,
                           sort_order=order))
    return out


def calendar_range(releases) -> tuple[date, date] | None:
    """The dates to ask the calendar for: first to last dated tab, at most
    MAX_RANGE_DAYS. None when no tab has a date."""
    dated = [r for r in releases if r.date]
    if not dated:
        return None
    start = min(r.date for r in dated)
    end = max(r.end_date or r.date for r in dated)
    return start, min(end, start + timedelta(days=MAX_RANGE_DAYS))


class NotAReleasePlan(ValueError):
    """INDEX does not start STYLE | RELEASE 1 | RELEASE 2."""


HEADER = ["STYLE", "RELEASE 1", "RELEASE 2"]


@dataclass
class Link:
    gid: int
    style_id: int
    slot: int
    sheet_row: int


@dataclass
class Plan:
    releases: list
    links: list
    problems: list


def build(snapshot, season, styles, calendar=None, calendar_error=None,
          previous=None) -> Plan:
    """The whole plan from one read of the sheet.

    snapshot        {tabs: [{gid, title}], index: [[cell, …], …]} (sheet.read)
    styles          the season's styles, [{id, name, colorways}]
    calendar        the calendar's release items, or None when it is not set up
    calendar_error  why the calendar could not be read, when it could not
    previous        {gid: {calendar_ids, calendar_names, tentative, cancelled}}
                    from the last sync, kept when the calendar is unreachable
    """
    index = snapshot.get("index") or []
    header = [norm(c) for c in (index[0] if index else [])][:3]
    if header != HEADER:
        raise NotAReleasePlan("INDEX does not look like a release plan "
                              "(expected STYLE | RELEASE 1 | RELEASE 2)")
    releases = releases_from_tabs(snapshot.get("tabs") or [], season)
    by_tab = {norm(r.name): r for r in releases}
    problems: list[dict] = []
    links = _links(index, by_tab, styles, problems)
    if calendar_error:
        _keep_previous(releases, previous or {})
        problems.append({"kind": "calendar_unreachable", "message": calendar_error})
    elif calendar is not None:
        problems += _merge_calendar(releases, calendar)
    return Plan(releases, links, problems)


def _links(index, by_tab, styles, problems) -> list[Link]:
    """One link per (release, style). A name PDM has twice keeps the styles
    that have colourways — an empty copy of a style is not what is released."""
    by_name: dict[str, list] = {}
    for s in styles:
        by_name.setdefault(style_key(s["name"]), []).append(s)
    links, seen = [], set()
    for row_no, row in enumerate(index[1:], start=2):
        name = style_key(row[0] if row else "")
        if not name:
            continue
        targets = []
        for slot in (1, 2):
            value = " ".join(str(row[slot] if len(row) > slot else "").split())
            if not value:
                continue
            tab = by_tab.get(norm(value))
            if tab is None:
                problems.append({"kind": "release_not_a_tab", "row": row_no,
                                 "style": name, "value": value})
                continue
            targets.append((slot, tab.gid))
        found = by_name.get(name, [])
        if not found:
            problems.append({"kind": "style_not_found", "row": row_no, "name": name})
            continue
        chosen = [s for s in found if s.get("colorways")] or found
        if len(chosen) > 1:
            problems.append({"kind": "style_ambiguous", "row": row_no, "name": name,
                             "style_ids": sorted(s["id"] for s in chosen)})
        for slot, gid in targets:
            for s in chosen:
                if (gid, s["id"]) in seen:
                    continue
                seen.add((gid, s["id"]))
                links.append(Link(gid=gid, style_id=s["id"], slot=slot, sheet_row=row_no))
    return links


def _merge_calendar(releases, items) -> list[dict]:
    """The calendar's release items onto the tabs whose days they fall on.

    Where any item matches, the calendar decides: tentative if a live item is,
    cancelled only if every item is. Problems both ways: a dated tab the
    calendar has nothing for, and a live calendar release with no tab.
    """
    problems, used = [], set()
    for r in releases:
        if not r.date:
            continue
        end = r.end_date or r.date
        hits = [i for i in items if r.date <= date.fromisoformat(i["date"]) <= end]
        if not hits:
            problems.append({"kind": "date_not_in_calendar", "release": r.name,
                             "date": r.date.isoformat()})
            continue
        used.update(str(i["id"]) for i in hits)
        r.calendar_ids = [str(i["id"]) for i in hits]
        r.calendar_names = [i.get("name") or "" for i in hits]
        r.cancelled = all(i.get("cancelled") for i in hits)
        r.tentative = any(i.get("tentative") and not i.get("cancelled") for i in hits)
    for i in items:
        if str(i["id"]) not in used and not i.get("cancelled"):
            problems.append({"kind": "calendar_release_without_tab",
                             "calendar_id": str(i["id"]), "name": i.get("name") or "",
                             "date": i["date"]})
    return problems


def _keep_previous(releases, previous) -> None:
    """The calendar is down: each tab keeps what the last sync learned from
    it, rather than falling back to the sheet's TBD and losing a cancellation."""
    for r in releases:
        old = previous.get(r.gid)
        if not old or not old.get("calendar_ids"):
            continue
        r.calendar_ids = list(old["calendar_ids"])
        r.calendar_names = list(old["calendar_names"])
        r.tentative = bool(old["tentative"])
        r.cancelled = bool(old["cancelled"])
