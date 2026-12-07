"""The release plan's rules, with no I/O.

THE MARKETING CALENDAR SAYS WHICH RELEASES THERE ARE; THE SHEET SAYS WHAT
IS IN THEM. Each `release` item in the calendar is one release — its date,
name, TBD and cancelled are the calendar's. The sheet's INDEX puts styles in
tabs, and a tab joins the calendar release on its day: the three JAN 9 tabs
are one release, "V DAY RELEASE / REPEATS AMERICANA RELEASE". A tab whose
day has no calendar release stands on its own and is reported; a SALE tab
on a day the calendar has a sale is a sale, not a release, and is left out.
With no calendar set up, the tabs are the releases, as before.

Whatever cannot be placed becomes a problem the page lists, never a silent
gap.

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
    key: str                  # "cal-4675" or "tab-1701329994": stable within a season
    name: str
    date: date | None
    end_date: date | None
    tentative: bool
    sort_order: int
    cancelled: bool = False
    calendar_id: str | None = None
    gid: int | None = None
    tabs: list = field(default_factory=list)
    collections: list = field(default_factory=list)   # the calendar's: the board's zones


def releases_from_tabs(tabs, season) -> list[Release]:
    """Every tab but INDEX and CXL, in sheet order, with its dates."""
    out = []
    for order, tab in enumerate(tabs):
        name = str(tab["title"]).strip()
        if norm(name) in NOT_RELEASES:
            continue
        first, last = tab_dates(name, season)
        gid = int(tab["gid"])
        out.append(Release(key=f"tab-{gid}", gid=gid, name=name, tabs=[name],
                           date=first, end_date=last,
                           tentative=is_tentative(name) or first is None,
                           sort_order=order))
    return out


def season_window(season: str) -> tuple[date, date]:
    """January to June for a spring season, July to December for a fall one."""
    middle = season_middle(season)
    if middle.month == 4:
        return date(middle.year, 1, 1), date(middle.year, 6, 30)
    return date(middle.year, 7, 1), date(middle.year, 12, 31)


def calendar_range(tab_releases, season) -> tuple[date, date]:
    """The dates to ask the calendar for: the season, stretched to any tab
    dated outside it, at most MAX_RANGE_DAYS."""
    start, end = season_window(season)
    for r in tab_releases:
        if r.date:
            start, end = min(start, r.date), max(end, r.end_date or r.date)
    return start, min(end, start + timedelta(days=MAX_RANGE_DAYS))


class NotAReleasePlan(ValueError):
    """INDEX does not start STYLE | RELEASE 1 | RELEASE 2."""


HEADER = ["STYLE", "RELEASE 1", "RELEASE 2"]


@dataclass
class Link:
    key: str          # the release
    style_id: int
    slot: int
    sheet_row: int
    tab: str          # the sheet tab INDEX put it in
    sheet_note: str = ""   # INDEX's "TBD COLORS" cell: "TBD COLOR", "TBD SY"


@dataclass
class Plan:
    releases: list
    links: list
    problems: list


def build(snapshot, season, styles, calendar=None) -> Plan:
    """The whole plan.

    snapshot  {tabs: [{gid, title}], index: [[cell, …], …]} (sheet.read),
              or None when no sheet is set up for the season
    styles    the season's styles, [{id, name, colorways}]
    calendar  the calendar's release and sale items, or None when it is
              not set up
    """
    tabs, links, problems = [], [], []
    if snapshot is not None:
        index = snapshot.get("index") or []
        header = [norm(c) for c in (index[0] if index else [])][:3]
        if header != HEADER:
            raise NotAReleasePlan("INDEX does not look like a release plan "
                                  "(expected STYLE | RELEASE 1 | RELEASE 2)")
        tabs = releases_from_tabs(snapshot.get("tabs") or [], season)
        links = _links(index, {norm(r.name): r for r in tabs}, styles, problems)
    if calendar is None:
        return Plan(tabs, links, problems)
    return _on_calendar(tabs, links, calendar, problems)


def _links(index, by_tab, styles, problems) -> list[Link]:
    """One link per (tab, style). A name PDM has twice keeps the styles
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
            targets.append((slot, tab))
        note = " ".join(str(row[3] if len(row) > 3 else "").split())
        found = by_name.get(name, [])
        if not found:
            problems.append({"kind": "style_not_found", "row": row_no, "name": name})
            continue
        chosen = [s for s in found if s.get("colorways")] or found
        if len(chosen) > 1:
            problems.append({"kind": "style_ambiguous", "row": row_no, "name": name,
                             "style_ids": sorted(s["id"] for s in chosen)})
        for slot, tab in targets:
            for s in chosen:
                if (tab.key, s["id"]) in seen:
                    continue
                seen.add((tab.key, s["id"]))
                links.append(Link(key=tab.key, style_id=s["id"], slot=slot,
                                  sheet_row=row_no, tab=tab.name, sheet_note=note))
    return links


def _day(text) -> date | None:
    try:
        return date.fromisoformat(str(text))
    except ValueError:
        return None


def _on_calendar(tabs, links, items, problems) -> Plan:
    """The calendar's releases, with the sheet's tabs joined onto them by day."""
    releases = []
    for i in sorted((i for i in items if i.get("type") == "release" and _day(i.get("date"))),
                    key=lambda i: (i["date"], str(i["id"]))):
        releases.append(Release(
            key=f"cal-{i['id']}", calendar_id=str(i["id"]), name=i.get("name") or "",
            date=_day(i["date"]), end_date=_day(i.get("end_date")),
            tentative=bool(i.get("tentative")), cancelled=bool(i.get("cancelled")),
            collections=[str(c) for c in i.get("collections") or [] if str(c).strip()],
            sort_order=0))
    sale_days = {_day(i.get("date")) for i in items if i.get("type") == "sale"}
    styled = {k.key for k in links}

    moved, kept = {}, []
    for t in tabs:
        if not t.date:
            kept.append(t)            # "No date yet": nothing to join it to
            continue
        hits = [r for r in releases if r.date <= t.date <= (r.end_date or r.date)]
        if hits:
            if len(hits) > 1:
                problems.append({"kind": "two_calendar_releases", "release": t.name,
                                 "date": t.date.isoformat(),
                                 "calendar_ids": [r.calendar_id for r in hits]})
            hits[0].tabs.append(t.name)
            moved[t.key] = hits[0].key
            continue
        if (re.search(r"\bSALE\b", norm(t.name)) and t.date in sale_days
                and t.key not in styled):
            continue                  # a sale, and the calendar has it as one
        problems.append({"kind": "date_not_in_calendar", "release": t.name,
                         "date": t.date.isoformat()})
        kept.append(t)

    # A style in two tabs that became one release is in it once, slot 1 first.
    out_links, seen = [], set()
    for k in sorted(links, key=lambda k: (k.slot, k.sheet_row)):
        k.key = moved.get(k.key, k.key)
        if (k.key, k.style_id) not in seen:
            seen.add((k.key, k.style_id))
            out_links.append(k)
    out_links.sort(key=lambda k: (k.sheet_row, k.slot))

    ordered = sorted(releases + kept, key=lambda r: (r.date is None, r.date or date.max,
                                                     r.calendar_id is None, r.sort_order))
    for n, r in enumerate(ordered):
        r.sort_order = n
    return Plan(ordered, out_links, problems)
