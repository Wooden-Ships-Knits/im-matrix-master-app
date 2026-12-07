# Release Plan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the season's release plan (Google Sheet + Marketing Calendar) inside PDM with PDM's photos, and serve it read-only to the Blast Planner at `GET /api/v1/release-plan`.

**Architecture:** An operator's Sync reads the sheet's tab list and INDEX (Google Sheets API, PDM's service account) and, when configured, the Marketing Calendar's release items. A pure `build.py` turns that into releases, style links and problems. `store.py` writes them to three tables in one transaction. The PDM page and the v1 API both read those tables.

**Tech Stack:** Python 3.11, FastAPI, psycopg 3, Alembic, google-auth (already installed with google-cloud-storage), pytest + httpx (dev only), React 18 + Vite, plain `node --test` for the frontend helpers.

**Spec:** `docs/superpowers/specs/2026-12-03-release-plan-design.md`.

---

## Where everything runs

- Work in the worktree **`/Users/webadmin/Dzawil/im-matrix-master-app-release-plan`** (branch `feat/release-plan`). Every command below runs from that directory.
- The main checkout (`../im-matrix-master-app`, branch `feat/sf-upload`) has its own stack on :8085/:5174. **Do not touch it.** This worktree gets its own stack on **:8095 (API) and :5184 (web)**, with its own database copied from the main one.
- Backend tests run inside this worktree's backend container: `docker compose exec -T backend python -m pytest …`. `/app` there is this worktree's `backend/` (dev overlay bind mount).

## File map

| File | Responsibility |
|---|---|
| `backend/app/release_plan/__init__.py` | Package marker, one docstring line |
| `backend/app/release_plan/build.py` | Pure rules: tab names, dates from titles, INDEX → links, style matching, calendar merge, problems |
| `backend/app/release_plan/view.py` | Pure presentation: colour-photo rule, absolute URLs, date range, sheet id, API body |
| `backend/app/release_plan/sheet.py` | Google Sheets read (tab list + INDEX) with the service account; error wording |
| `backend/app/release_plan/calendar.py` | Marketing Calendar client per `marketing-calendar.md` |
| `backend/app/release_plan/store.py` | SQL: source row, save a plan, read releases for page and API |
| `backend/app/release_plan/sync.py` | One sync: sheet (+ calendar) → build → store |
| `backend/app/routers/release_plan.py` | `/api/release-plan*` for the page, `/api/v1/release-plan` for the Blast Planner |
| `backend/app/main.py` | Include the router; `/api/v1/` refusals in `{"error": {"code", "message"}}` |
| `backend/app/settings.py`, `.env.example` | 4 new settings |
| `backend/migrations/versions/0034_release_plan.py` | 3 tables |
| `backend/requirements-dev.txt`, `backend/pytest.ini` | Test tooling |
| `backend/tests/release_plan/…` | Tests; `fixtures/s27_sheet.json` is already committed (the S27 sheet's tabs and INDEX as read 2026-12-03) |
| `frontend/src/releasePlan.js` | Pure helpers: date wording, problem sentences, split by date |
| `frontend/test/releasePlan.test.mjs` | `node --test` for those helpers |
| `frontend/src/pages/ReleasePlan.jsx` | The page |
| `frontend/src/api.js`, `App.jsx`, `boards.js`, `pages/Home.jsx`, `styles.css` | Wiring, route, Home card, CSS |
| `docs/release-plan-api.md` | The v1 contract for the Blast Planner team |

---

### Task 0: This worktree's own dev stack

No code, no commit. It gives the branch a database and photos without touching the main checkout's stack.

- [ ] **Step 1: Environment and key**

```bash
cd /Users/webadmin/Dzawil/im-matrix-master-app-release-plan
cp ../im-matrix-master-app/.env .env
sed -i '' '/^IM_MASTER_API_PORT=/d;/^IM_MASTER_WEB_PORT=/d;/^IM_MASTER_DEV_PORT=/d;/^READ_TOKENS=/d;/^RELEASE_PLAN_CREDENTIALS=/d' .env
printf '\n# feat/release-plan worktree: its own ports\nIM_MASTER_API_PORT=8095\nIM_MASTER_WEB_PORT=8096\nIM_MASTER_DEV_PORT=5184\nRELEASE_PLAN_CREDENTIALS=/app/credentials/pdm-photos.json\nREAD_TOKENS=dev-check:%s\n' "$(openssl rand -hex 24)" >> .env
mkdir -p credentials && cp ../im-matrix-master-app/credentials/pdm-photos.json credentials/
git status --short   # expect nothing: .env and credentials/ are gitignored
```

- [ ] **Step 2: Database, copied from the main stack**

```bash
docker compose up -d db
until docker compose exec -T db pg_isready -U im_master -d im_master; do sleep 2; done
docker exec im-matrix-master-app-db-1 pg_dump -U im_master -Fc im_master \
  | docker exec -i im-matrix-master-app-release-plan-db-1 pg_restore -U im_master -d im_master --no-owner
docker compose exec -T db psql -U im_master -d im_master -Atc "select version_num from alembic_version"
```
Expected: `0033_colorway_photo`.

- [ ] **Step 3: The rest of the stack, then the photos**

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
docker run --rm -v im-matrix-master-app_uploads:/from:ro -v im-matrix-master-app-release-plan_uploads:/to alpine sh -c 'cp -a /from/. /to/'
until curl -sf localhost:8095/api/health; do sleep 2; done; echo
```
Expected: `{"status":"ok","dev":true,"database":"ok",…}`.

---

### Task 1: Test tooling and settings

**Files:**
- Create: `backend/requirements-dev.txt`, `backend/pytest.ini`, `backend/app/release_plan/__init__.py`
- Modify: `backend/app/settings.py` (after `gcs_credentials`), `.env.example` (after `READ_TOKENS=`)

- [ ] **Step 1: Tooling files**

`backend/requirements-dev.txt`:
```
-r requirements.txt
pytest==8.4.2
# FastAPI's TestClient
httpx==0.28.1
```

`backend/pytest.ini`:
```ini
[pytest]
testpaths = tests
```

`backend/app/release_plan/__init__.py`:
```python
"""The season's release plan: its Google Sheet, synced into PDM (docs/superpowers/specs/2026-12-03-release-plan-design.md)."""
```

- [ ] **Step 2: Settings.** In `backend/app/settings.py`, directly after the line `gcs_credentials: str = ""`, add:

```python

    # The release plan (app/release_plan). The sheet is read as a service
    # account: this key, or the photos' GCS_CREDENTIALS when it is empty —
    # the same pdm-photos account, so there is no second key to look after.
    # The Marketing Calendar is optional: with no URL the sync uses the
    # sheet's dates alone. PUBLIC_URL makes /api/v1's photo links absolute
    # for the Blast Planner; empty, they stay /uploads/… paths.
    release_plan_credentials: str = ""
    marketing_calendar_url: str = ""
    marketing_calendar_token: str = ""
    public_url: str = ""
```

- [ ] **Step 3: `.env.example`.** Directly after the line `READ_TOKENS=`, add:

```

# --- Release plan (app/release_plan) ---------------------------------------
# The service account key that reads the season's release-plan Google Sheet.
# Empty = GCS_CREDENTIALS. The sheet must be shared (Viewer) with that
# account's client_email, and the Google Sheets API enabled in its project.
RELEASE_PLAN_CREDENTIALS=/app/credentials/pdm-photos.json
# The Marketing Calendar (marketing-calendar.md). Empty = not used: the
# release dates come from the sheet's tab titles alone. The token is PDM's
# own, not the Blast Planner's.
MARKETING_CALENDAR_URL=
MARKETING_CALENDAR_TOKEN=
# This site's public address, for the photo links /api/v1 hands out,
# e.g. https://pdm.pt-infashion.com — no trailing slash needed.
PUBLIC_URL=
```

- [ ] **Step 4: Install and check**

```bash
docker compose exec -T backend pip install -q -r requirements-dev.txt
docker compose exec -T backend python -c "from app.settings import settings; print(settings.release_plan_credentials)"
docker compose exec -T backend python -m pytest -q
```
Expected: `/app/credentials/pdm-photos.json`, then `no tests ran` (exit code 5 is fine here; the fixture folder has no tests yet).

- [ ] **Step 5: Commit**

```bash
git add backend/requirements-dev.txt backend/pytest.ini backend/app/release_plan/__init__.py backend/app/settings.py .env.example backend/tests/release_plan/fixtures/s27_sheet.json
git commit -m "feat(release-plan): settings, test tooling and the S27 sheet fixture"
```

---

### Task 2: `build.py`: tab names and dates

**Files:**
- Create: `backend/app/release_plan/build.py`
- Test: `backend/tests/release_plan/test_build.py`

- [ ] **Step 1: Write the failing tests**

`backend/tests/release_plan/test_build.py`:
```python
"""The release plan's rules, against the S27 sheet as it was on 2026-12-03."""
import json
from datetime import date
from pathlib import Path

import pytest

from app.release_plan import build

SNAP = json.loads((Path(__file__).parent / "fixtures" / "s27_sheet.json").read_text())
# Every style INDEX names, as if PDM had all of them.
ALL = [{"id": i, "name": row[0], "colorways": 2}
       for i, row in enumerate(SNAP["index"][1:], start=1)]
IDS = {s["name"]: s["id"] for s in ALL}


def by_name(releases):
    return {r.name: r for r in releases}


# ------------------------------------------------------------------ names
@pytest.mark.parametrize("a,b", [
    ("TBD FEB 6 - BL", "TBD FEB 6-BL"),
    ("JAN 9-VAL&AM REPEAT ", "JAN 9-VAL&AM REPEAT"),
    ("TBD MAR 27 - BC NEW", "tbd mar 27-bc  new"),
    ("MAR 27 & 28", "MAR 27&28"),
])
def test_tab_names_that_mean_the_same_tab(a, b):
    assert build.norm(a) == build.norm(b)


# ------------------------------------------------------------------ dates
@pytest.mark.parametrize("title,first,last", [
    ("JAN 2-NH REPEATS", date(2027, 1, 2), None),
    ("JAN 16&17", date(2027, 1, 16), date(2027, 1, 17)),
    ("MAY 29&30&31", date(2027, 5, 29), date(2027, 5, 31)),
    ("JAN 9&10-TBD", date(2027, 1, 9), date(2027, 1, 10)),
    ("TBD FEB 6 - BL", date(2027, 2, 6), None),
    # Its row 4 holds 2020-02-20 and 2021-02-21. The title is what counts.
    ("FEB 20&21-SALE", date(2027, 2, 20), date(2027, 2, 21)),
    ("JUN 12&13", date(2027, 6, 12), date(2027, 6, 13)),
    ("TBD-ESS NEW", None, None),
])
def test_dates_come_from_the_title_and_the_season(title, first, last):
    assert build.tab_dates(title, "S27") == (first, last)


def test_a_january_tab_in_a_fall_plan_is_the_next_january():
    assert build.tab_dates("JAN 8", "F27") == (date(2028, 1, 8), None)
    assert build.tab_dates("DEC 31&JAN 1", "F27") == (date(2027, 12, 31), date(2028, 1, 1))


def test_a_day_that_does_not_exist_is_no_date():
    assert build.tab_dates("FEB 30", "S27") == (None, None)


def test_tentative_is_tbd_anywhere_in_the_title_or_no_date():
    rel = by_name(build.releases_from_tabs(SNAP["tabs"], "S27"))
    assert rel["TBD FEB 6 - BL"].tentative
    assert rel["JAN 9&10-TBD"].tentative
    assert rel["TBD-ESS NEW"].tentative and rel["TBD-ESS NEW"].date is None
    assert not rel["JAN 16&17"].tentative


def test_index_and_cxl_are_not_releases():
    rel = build.releases_from_tabs(SNAP["tabs"], "S27")
    assert len(rel) == 34
    assert {"INDEX", "CXL"}.isdisjoint(r.name for r in rel)
    assert sum(1 for r in rel if r.date is None) == 1
    # Titles trimmed, gids as Google gave them, order as in the sheet.
    assert rel[0].name == "TBD-ESS NEW" and rel[0].gid == 910823523
    assert by_name(rel)["JAN 9-VAL&AM REPEAT"].gid == 429862976


def test_calendar_range_spans_the_dated_tabs():
    rel = build.releases_from_tabs(SNAP["tabs"], "S27")
    assert build.calendar_range(rel) == (date(2027, 1, 2), date(2027, 6, 13))
    assert build.calendar_range([]) is None
```

- [ ] **Step 2: Run them to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_build.py -q`
Expected: collection error, `cannot import name 'build'`.

- [ ] **Step 3: Implement**

`backend/app/release_plan/build.py`:
```python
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
```

- [ ] **Step 4: Run them to see them pass**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_build.py -q`
Expected: all pass (17 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/app/release_plan/build.py backend/tests/release_plan/test_build.py
git commit -m "feat(release-plan): release tabs and their dates, from the title and the season"
```

---

### Task 3: `build.py`: INDEX → style links and problems

**Files:**
- Modify: `backend/app/release_plan/build.py` (append)
- Test: `backend/tests/release_plan/test_build.py` (append)

- [ ] **Step 1: Write the failing tests** (append to `test_build.py`)

```python
# ------------------------------------------------------------------ INDEX
def test_every_index_cell_that_names_a_tab_becomes_a_link():
    plan = build.build(SNAP, "S27", ALL)
    # 114 RELEASE 1 cells, one of which is a colour, and 11 RELEASE 2 cells.
    assert len(plan.links) == 113 + 11
    rel = by_name(plan.releases)
    crop = sorted((k.slot, k.gid) for k in plan.links
                  if k.style_id == IDS["CROP BOYFRIEND CREW COTTON"])
    assert crop == [(1, rel["JAN 2-NH REPEATS"].gid), (2, rel["TBD-ESS NEW"].gid)]


def test_a_value_that_is_not_a_tab_is_a_problem():
    plan = build.build(SNAP, "S27", ALL)
    assert {"kind": "release_not_a_tab", "row": 85, "style": "PERFECT TEE COTTON",
            "value": "DARKEST INDIGO"} in plan.problems


def test_index_names_that_drift_from_the_tab_still_match():
    plan = build.build(SNAP, "S27", ALL)
    rel = by_name(plan.releases)
    bumble = [k.gid for k in plan.links if k.style_id == IDS["BUMBLE BEE CREW CHUNKY COTTON"]]
    assert bumble == [rel["TBD FEB 6 - BL"].gid]


def test_styles_pdm_does_not_have_are_problems_not_links():
    styles = [s for s in ALL if s["name"] != "SUNRISE ZIP HOODIE COTTON"]
    plan = build.build(SNAP, "S27", styles)
    assert {"kind": "style_not_found", "row": 108,
            "name": "SUNRISE ZIP HOODIE COTTON"} in plan.problems
    assert len(plan.links) == 124 - 1


def test_style_names_match_ignoring_case_and_spacing():
    styles = [{"id": 1, "name": "  marina crew   mercer ", "colorways": 3}]
    plan = build.build(SNAP, "S27", styles)
    assert [k.style_id for k in plan.links] == [1]


def test_two_styles_of_one_name_keep_the_one_with_colourways():
    styles = [{"id": 1, "name": "MARINA CREW MERCER", "colorways": 6},
              {"id": 2, "name": "MARINA CREW MERCER", "colorways": 0}]
    plan = build.build(SNAP, "S27", styles)
    assert [k.style_id for k in plan.links] == [1]
    assert not [p for p in plan.problems if p["kind"] == "style_ambiguous"]


def test_two_styles_both_with_colourways_are_both_linked_and_reported():
    styles = [{"id": 1, "name": "MARINA CREW MERCER", "colorways": 6},
              {"id": 2, "name": "MARINA CREW MERCER", "colorways": 1}]
    plan = build.build(SNAP, "S27", styles)
    assert sorted(k.style_id for k in plan.links) == [1, 2]
    assert {"kind": "style_ambiguous", "row": 69, "name": "MARINA CREW MERCER",
            "style_ids": [1, 2]} in plan.problems


def test_an_index_that_is_not_a_release_plan_is_refused():
    with pytest.raises(build.NotAReleasePlan):
        build.build({"tabs": SNAP["tabs"], "index": [["NAME", "DATE"]]}, "S27", ALL)
    with pytest.raises(build.NotAReleasePlan):
        build.build({"tabs": SNAP["tabs"], "index": []}, "S27", ALL)
```

- [ ] **Step 2: Run to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_build.py -q`
Expected: the 8 new tests fail with `AttributeError: module 'app.release_plan.build' has no attribute 'build'`.

- [ ] **Step 3: Implement** (append to `build.py`)

```python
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
    """Placeholder until Task 4: the calendar is not merged yet."""
    return []


def _keep_previous(releases, previous) -> None:
    """Placeholder until Task 4."""
```

- [ ] **Step 4: Run to see them pass**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_build.py -q`
Expected: all pass (25 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/app/release_plan/build.py backend/tests/release_plan/test_build.py
git commit -m "feat(release-plan): INDEX rows to style links, and what cannot be placed"
```

---

### Task 4: `build.py`: the calendar merge

**Files:**
- Modify: `backend/app/release_plan/build.py` (replace the two placeholders)
- Test: `backend/tests/release_plan/test_build.py` (append)

- [ ] **Step 1: Write the failing tests** (append)

```python
# ------------------------------------------------------------------ calendar
def item(id, day, name="X", tentative=False, cancelled=False):
    return {"id": id, "type": "release", "unit": "retail", "channel": None,
            "date": day, "end_date": None, "name": name, "collections": [],
            "tentative": tentative, "cancelled": cancelled,
            "updated_at": "2026-12-01T00:00:00Z"}


def test_without_a_calendar_the_sheet_decides():
    plan = build.build(SNAP, "S27", ALL, calendar=None)
    assert by_name(plan.releases)["JAN 9-VAL&AM REPEAT"].calendar_names == []
    assert not [p for p in plan.problems if "calendar" in p["kind"]]


def test_calendar_items_on_the_tab_dates_name_and_confirm_it():
    cal = [item("18339", "2027-01-09", "V DAY RELEASE / REPEATS AMERICANA RELEASE")]
    rel = by_name(build.build(SNAP, "S27", ALL, calendar=cal).releases)
    r = rel["JAN 9-VAL&AM REPEAT"]
    assert r.calendar_ids == ["18339"]
    assert r.calendar_names == ["V DAY RELEASE / REPEATS AMERICANA RELEASE"]
    assert not r.tentative and not r.cancelled
    # Every tab on that day takes it, and the calendar's word beats "TBD".
    assert rel["TBD JAN 9-VAL NEW"].calendar_ids == ["18339"]
    assert not rel["TBD JAN 9-VAL NEW"].tentative
    assert rel["JAN 9&10-TBD"].calendar_ids == ["18339"]


def test_a_tab_whose_items_are_all_cancelled_is_cancelled():
    cal = [item("1", "2027-01-02", cancelled=True)]
    r = by_name(build.build(SNAP, "S27", ALL, calendar=cal).releases)["JAN 2-NH REPEATS"]
    assert r.cancelled and not r.tentative


def test_several_items_on_one_date():
    cal = [item("1", "2027-01-02", "A", tentative=True), item("2", "2027-01-02", "B")]
    r = by_name(build.build(SNAP, "S27", ALL, calendar=cal).releases)["JAN 2-NH REPEATS"]
    assert r.calendar_names == ["A", "B"] and r.tentative and not r.cancelled


def test_dates_and_items_that_do_not_meet_are_problems():
    cal = [item("9", "2027-01-03", "ORPHAN"), item("10", "2027-01-04", "GONE", cancelled=True)]
    problems = build.build(SNAP, "S27", ALL, calendar=cal).problems
    assert {"kind": "date_not_in_calendar", "release": "JAN 2-NH REPEATS",
            "date": "2027-01-02"} in problems
    assert {"kind": "calendar_release_without_tab", "calendar_id": "9",
            "name": "ORPHAN", "date": "2027-01-03"} in problems
    # A cancelled item with no tab is not worth anyone's attention.
    assert not [p for p in problems if p.get("calendar_id") == "10"]


def test_an_unreadable_calendar_keeps_what_the_last_sync_had():
    gid = 1701329994  # JAN 2-NH REPEATS
    previous = {gid: {"calendar_ids": ["1"], "calendar_names": ["NH"],
                      "tentative": True, "cancelled": False}}
    message = "Marketing Calendar answered 503: no error code"
    plan = build.build(SNAP, "S27", ALL, calendar_error=message, previous=previous)
    r = by_name(plan.releases)["JAN 2-NH REPEATS"]
    assert r.calendar_names == ["NH"] and r.tentative
    assert {"kind": "calendar_unreachable", "message": message} in plan.problems
```

- [ ] **Step 2: Run to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_build.py -q`
Expected: 5 of the 6 new tests fail (`test_without_a_calendar_the_sheet_decides` already passes).

- [ ] **Step 3: Implement.** In `build.py`, replace both placeholder functions (`_merge_calendar` and `_keep_previous`) with:

```python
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
```

- [ ] **Step 4: Run to see them pass**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_build.py -q`
Expected: all pass (31 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/app/release_plan/build.py backend/tests/release_plan/test_build.py
git commit -m "feat(release-plan): the Marketing Calendar names and confirms the sheet's dates"
```

---

### Task 5: `view.py`

**Files:**
- Create: `backend/app/release_plan/view.py`
- Test: `backend/tests/release_plan/test_view.py`

- [ ] **Step 1: Write the failing tests**

`backend/tests/release_plan/test_view.py`:
```python
"""How the release plan reads: photos, links, the date range, the API body."""
from datetime import date, datetime, timezone

import pytest

from app.release_plan import view

SID = "19p31inHf4FXH5ycHN_OhxXFVd2MJ7a3x2dijmeU9bjQ"

ROW = {  # one release as store.releases() returns it
    "id": 7, "sheet_gid": 429862976, "name": "JAN 9-VAL&AM REPEAT",
    "date": date(2027, 1, 9), "end_date": None, "tentative": False, "cancelled": False,
    "calendar_ids": ["18339"], "calendar_names": ["V DAY RELEASE / REPEATS AMERICANA RELEASE"],
    "season": "S27", "season_id": 3,
    "styles": [{"slot": 1, "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                "collection": "AMERICANA", "photo_url": "/uploads/s27/a.jpg",
                "colors": [{"name": "NAVY", "photo_url": "/uploads/s27/a.jpg"},
                           {"name": "BREAKER WHITE", "photo_url": None}]}],
}


def test_colour_photos_follow_photo_js():
    colors = [{"name": "NAVY", "photo_url": None},
              {"name": "RED", "photo_url": "/uploads/r.jpg"},
              {"name": "WHITE", "photo_url": None}]
    assert view.colour_photos("/uploads/main.jpg", colors) == [
        {"name": "NAVY", "photo_url": "/uploads/main.jpg"},
        {"name": "RED", "photo_url": "/uploads/r.jpg"},
        {"name": "WHITE", "photo_url": None}]
    assert view.colour_photos(None, colors)[0]["photo_url"] is None


def test_absolute():
    assert view.absolute("/uploads/s27/a.jpg", "https://pdm.example.com/") \
        == "https://pdm.example.com/uploads/s27/a.jpg"
    assert view.absolute("/uploads/a.jpg", "") == "/uploads/a.jpg"
    assert view.absolute(None, "https://pdm.example.com") is None
    assert view.absolute("https://cdn.example.com/x.jpg", "https://pdm.example.com") \
        == "https://cdn.example.com/x.jpg"


@pytest.mark.parametrize("frm,to", [
    (None, "2027-01-01"), ("2027-01-01", None), ("2027-01-01", "nope"),
    ("2027-02-01", "2027-01-01"), ("2027-01-01", "2028-02-06"),
])
def test_bad_ranges(frm, to):
    with pytest.raises(view.InvalidRange):
        view.parse_range(frm, to)


def test_good_range_and_the_400_day_edge():
    assert view.parse_range("2027-01-01", "2027-06-30") == (date(2027, 1, 1), date(2027, 6, 30))
    assert view.parse_range("2027-01-01", "2028-02-05")[1] == date(2028, 2, 5)


def test_sheet_id_from_a_link_or_bare():
    assert view.sheet_id(f"https://docs.google.com/spreadsheets/d/{SID}/edit?gid=910823523#gid=910823523") == SID
    assert view.sheet_id(f"  {SID} ") == SID
    assert view.sheet_id("https://example.com/not-a-sheet") is None
    assert view.sheet_id("") is None
    assert view.sheet_url(SID) == f"https://docs.google.com/spreadsheets/d/{SID}/edit"


def test_api_body():
    body = view.api_body([ROW], datetime(2026, 12, 3, 1, 50, 12, tzinfo=timezone.utc),
                         "https://pdm.example.com",
                         datetime(2026, 12, 3, 2, 15, tzinfo=timezone.utc))
    assert body == {
        "generated_at": "2026-12-03T02:15:00Z",
        "synced_at": "2026-12-03T01:50:12Z",
        "date_time_zone": "America/New_York",
        "releases": [{
            "id": "S27:429862976", "season": "S27", "name": "JAN 9-VAL&AM REPEAT",
            "calendar_names": ["V DAY RELEASE / REPEATS AMERICANA RELEASE"],
            "date": "2027-01-09", "end_date": None, "tentative": False, "cancelled": False,
            "styles": [{
                "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                "collection": "AMERICANA", "slot": 1,
                "photo_url": "https://pdm.example.com/uploads/s27/a.jpg",
                "colors": [
                    {"name": "NAVY", "photo_url": "https://pdm.example.com/uploads/s27/a.jpg"},
                    {"name": "BREAKER WHITE", "photo_url": None}],
            }],
        }],
    }
    assert view.api_body([], None, "", datetime(2026, 12, 3, tzinfo=timezone.utc))["synced_at"] is None
```

- [ ] **Step 2: Run to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_view.py -q`
Expected: `cannot import name 'view'`.

- [ ] **Step 3: Implement**

`backend/app/release_plan/view.py`:
```python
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
```

- [ ] **Step 4: Run to see them pass**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_view.py -q`
Expected: all pass (10 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/app/release_plan/view.py backend/tests/release_plan/test_view.py
git commit -m "feat(release-plan): photo rule, links and the v1 body"
```

---

### Task 6: `sheet.py`

**Files:**
- Create: `backend/app/release_plan/sheet.py`
- Test: `backend/tests/release_plan/test_sheet.py`

- [ ] **Step 1: Write the failing tests**

`backend/tests/release_plan/test_sheet.py`:
```python
"""Reading the sheet, without the network: Google's answers are recorded."""
import pytest

from app.release_plan import sheet
from app.settings import settings

EMAIL, PROJECT = "pdm-photos@ppic-tools.iam.gserviceaccount.com", "ppic-tools"


def test_a_disabled_api_says_where_to_enable_it():
    body = {"error": {"code": 403, "status": "PERMISSION_DENIED",
                      "message": "Google Sheets API has not been used in project 123 before or it is disabled.",
                      "details": [{"reason": "SERVICE_DISABLED"}]}}
    assert sheet.explain(403, body, EMAIL, PROJECT) == "Enable the Google Sheets API in project ppic-tools"


def test_a_refusal_says_who_to_share_with():
    body = {"error": {"code": 403, "message": "The caller does not have permission",
                      "status": "PERMISSION_DENIED"}}
    assert sheet.explain(403, body, EMAIL, PROJECT) == f"The sheet is not shared with {EMAIL}"
    assert sheet.explain(404, {}, EMAIL, PROJECT) == f"The sheet is not shared with {EMAIL}"


def test_anything_else_is_passed_on():
    assert sheet.explain(500, {"error": {"message": "Internal error"}}, EMAIL, PROJECT) \
        == "Google Sheets answered 500: Internal error"


def test_the_key_falls_back_to_the_photos_key(monkeypatch):
    monkeypatch.setattr(settings, "release_plan_credentials", "")
    monkeypatch.setattr(settings, "gcs_credentials", "/app/credentials/pdm-photos.json")
    assert sheet.key_path() == "/app/credentials/pdm-photos.json"
    monkeypatch.setattr(settings, "release_plan_credentials", "/app/credentials/other.json")
    assert sheet.key_path() == "/app/credentials/other.json"


def test_no_key_is_503(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "release_plan_credentials", str(tmp_path / "missing.json"))
    with pytest.raises(sheet.SheetError) as err:
        sheet.read("abc")
    assert err.value.status == 503
    assert str(err.value) == "Release plan credentials are not set up"


class Resp:
    def __init__(self, status, body):
        self.status_code, self._body = status, body

    def json(self):
        return self._body


class Session:
    def __init__(self, *answers):
        self.answers, self.urls = list(answers), []

    def get(self, url, params=None, timeout=None):
        self.urls.append(url)
        return self.answers.pop(0)


def test_read_returns_a_snapshot(monkeypatch):
    meta = {"properties": {"title": "S27 RELEASE PLAN"},
            "sheets": [{"properties": {"sheetId": 1683751118, "title": "INDEX"}},
                       {"properties": {"sheetId": 910823523, "title": "TBD-ESS NEW"}}]}
    index = {"range": "INDEX!A1:E1000", "majorDimension": "ROWS",
             "values": [["STYLE", "RELEASE 1"], ["ALI SLOUCHY TOP COTTON", "TBD-ESS NEW"]]}
    s = Session(Resp(200, meta), Resp(200, index))
    monkeypatch.setattr(sheet, "_account", lambda: (s, EMAIL, PROJECT))
    assert sheet.read("abc") == {
        "title": "S27 RELEASE PLAN",
        "tabs": [{"gid": 1683751118, "title": "INDEX"}, {"gid": 910823523, "title": "TBD-ESS NEW"}],
        "index": index["values"]}
    assert s.urls[1].endswith("/abc/values/INDEX%21A1%3AE")


def test_read_explains_a_refusal(monkeypatch):
    s = Session(Resp(403, {"error": {"message": "The caller does not have permission"}}))
    monkeypatch.setattr(sheet, "_account", lambda: (s, EMAIL, PROJECT))
    with pytest.raises(sheet.SheetError) as err:
        sheet.read("abc")
    assert err.value.status == 502
    assert str(err.value) == f"The sheet is not shared with {EMAIL}"
```

- [ ] **Step 2: Run to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_sheet.py -q`
Expected: `cannot import name 'sheet'`.

- [ ] **Step 3: Implement**

`backend/app/release_plan/sheet.py`:
```python
"""Reading a release-plan spreadsheet from Google Sheets.

Two requests: the tab list, and INDEX. Nothing below row 4 of a release tab
is data — it is pictures over the grid — and row 4's year is stale
(build.py), so nothing else is read.

Signed in as a service account: RELEASE_PLAN_CREDENTIALS, or the photos'
GCS_CREDENTIALS when that is empty, which is the pdm-photos account. The sheet
has to be shared with it and the Sheets API enabled in its project; when
either is missing, the message says exactly which.

google-auth is imported inside the functions, as photos.py does with the
storage client: it comes with google-cloud-storage, but a module that needs
it only for a sync should not stop the app starting without it.
"""
import json
from pathlib import Path
from urllib.parse import quote

from ..settings import settings

SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly"
API = "https://sheets.googleapis.com/v4/spreadsheets"
TIMEOUT = 20


class SheetError(Exception):
    """A read that failed, with the HTTP status the sync answers with."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def key_path() -> str:
    return settings.release_plan_credentials or settings.gcs_credentials


def _account():
    """(session, client_email, project_id) for the service account."""
    path = key_path()
    if not path or not Path(path).is_file():
        raise SheetError(503, "Release plan credentials are not set up")
    info = json.loads(Path(path).read_text())
    from google.auth.transport.requests import AuthorizedSession  # noqa: PLC0415
    from google.oauth2 import service_account  # noqa: PLC0415

    creds = service_account.Credentials.from_service_account_info(info, scopes=[SCOPE])
    return (AuthorizedSession(creds), info.get("client_email", "the service account"),
            info.get("project_id", "?"))


def explain(status, body, email, project) -> str:
    """Google's refusal, as what somebody has to do about it."""
    err = (body or {}).get("error") or {}
    message = err.get("message") or ""
    reasons = {d.get("reason") for d in err.get("details") or [] if isinstance(d, dict)}
    if status == 403 and ("SERVICE_DISABLED" in reasons
                          or "has not been used in project" in message):
        return f"Enable the Google Sheets API in project {project}"
    if status in (403, 404):
        return f"The sheet is not shared with {email}"
    return f"Google Sheets answered {status}: {message or 'no message'}"


def _get(session, url, params, email, project) -> dict:
    import requests  # noqa: PLC0415
    from google.auth.exceptions import GoogleAuthError  # noqa: PLC0415

    try:
        r = session.get(url, params=params, timeout=TIMEOUT)
    except GoogleAuthError as exc:
        raise SheetError(502, f"The service account key was refused: {exc}") from exc
    except requests.RequestException as exc:
        raise SheetError(502, f"Google Sheets did not answer: {exc}") from exc
    try:
        body = r.json()
    except ValueError:
        body = {}
    if r.status_code != 200:
        raise SheetError(502, explain(r.status_code, body, email, project))
    return body


def read(spreadsheet_id) -> dict:
    """{title, tabs: [{gid, title}], index: [[cell, …], …]}"""
    session, email, project = _account()
    meta = _get(session, f"{API}/{spreadsheet_id}",
                {"fields": "properties.title,sheets.properties(sheetId,title)"},
                email, project)
    index = _get(session, f"{API}/{spreadsheet_id}/values/{quote('INDEX!A1:E', safe='')}",
                 {}, email, project)
    return {"title": (meta.get("properties") or {}).get("title", ""),
            "tabs": [{"gid": s["properties"]["sheetId"], "title": s["properties"]["title"]}
                     for s in meta.get("sheets") or []],
            "index": index.get("values") or []}
```

- [ ] **Step 4: Run to see them pass**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_sheet.py -q`
Expected: all pass (7 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/app/release_plan/sheet.py backend/tests/release_plan/test_sheet.py
git commit -m "feat(release-plan): read the sheet's tabs and INDEX as the pdm-photos account"
```

---

### Task 7: `calendar.py`

**Files:**
- Create: `backend/app/release_plan/calendar.py`
- Test: `backend/tests/release_plan/test_calendar.py`

- [ ] **Step 1: Write the failing tests**

`backend/tests/release_plan/test_calendar.py`:
```python
"""The Marketing Calendar client, against answers shaped like marketing-calendar.md."""
import io
import json
import urllib.error
from datetime import date

import pytest

from app.release_plan import calendar
from app.settings import settings

BODY = {"generated_at": "2026-12-03T02:15:00Z", "date_time_zone": "America/New_York",
        "items": [
            {"id": "18342", "type": "blast", "unit": "retail", "channel": "email",
             "date": "2027-01-09", "end_date": None, "name": "V DAY BLAST", "collections": ["VDAY"],
             "tentative": True, "cancelled": False, "updated_at": "2026-11-30T08:41:12Z"},
            {"id": "18339", "type": "release", "unit": "retail", "channel": None,
             "date": "2027-01-09", "end_date": None,
             "name": "V DAY RELEASE / REPEATS AMERICANA RELEASE",
             "collections": ["VDAY", "AMERICANA"], "tentative": False, "cancelled": False,
             "updated_at": "2026-11-25T11:06:14Z"},
            {"id": "x", "type": "release", "date": "not a date"}]}


class Answer(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def test_only_release_items_with_a_date():
    assert [i["id"] for i in calendar.releases(BODY)] == ["18339"]


def test_a_body_that_is_not_a_plan():
    with pytest.raises(calendar.CalendarError):
        calendar.releases({"error": {"code": "unauthorized"}})


def test_unset_url_is_not_configured(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "")
    assert not calendar.configured()
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com")
    assert calendar.configured()


def test_release_items_sends_the_token_and_range(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com/")
    monkeypatch.setattr(settings, "marketing_calendar_token", "tok")
    seen = {}

    def fake(req, timeout):
        seen["url"], seen["auth"] = req.full_url, req.get_header("Authorization")
        return Answer(json.dumps(BODY).encode())

    monkeypatch.setattr(calendar.urllib.request, "urlopen", fake)
    items = calendar.release_items(date(2027, 1, 2), date(2027, 6, 13))
    assert [i["id"] for i in items] == ["18339"]
    assert seen["url"] == "https://cal.example.com/api/v1/blast-plan?from=2027-01-02&to=2027-06-13"
    assert seen["auth"] == "Bearer tok"


def test_an_error_answer_becomes_a_calendar_error(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com")

    def fake(req, timeout):
        raise urllib.error.HTTPError(
            req.full_url, 401, "Unauthorized", {},
            io.BytesIO(b'{"error": {"code": "unauthorized", "message": "A valid token is required."}}'))

    monkeypatch.setattr(calendar.urllib.request, "urlopen", fake)
    with pytest.raises(calendar.CalendarError, match="answered 401: unauthorized"):
        calendar.release_items(date(2027, 1, 2), date(2027, 6, 13))


def test_no_answer_becomes_a_calendar_error(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com")

    def fake(req, timeout):
        raise urllib.error.URLError("timed out")

    monkeypatch.setattr(calendar.urllib.request, "urlopen", fake)
    with pytest.raises(calendar.CalendarError, match="did not answer"):
        calendar.release_items(date(2027, 1, 2), date(2027, 6, 13))
```

- [ ] **Step 2: Run to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_calendar.py -q`
Expected: `cannot import name 'calendar'`.

- [ ] **Step 3: Implement**

`backend/app/release_plan/calendar.py`:
```python
"""The Marketing Calendar's plan, read for its release dates.

The contract is the Blast Planner's proposal (marketing-calendar.md):
GET /api/v1/blast-plan?from=&to= with a bearer token, JSON back. PDM keeps
only the `release` items, to name and confirm the dates the sheet already
has. With MARKETING_CALENDAR_URL unset this is never called, and the sync
uses the sheet alone.
"""
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

from ..settings import settings

TIMEOUT = 10


class CalendarError(Exception):
    """The calendar could not be read. The sync goes on without it."""


def configured() -> bool:
    return bool(settings.marketing_calendar_url.strip())


def release_items(start: date, end: date) -> list[dict]:
    qs = urllib.parse.urlencode({"from": start.isoformat(), "to": end.isoformat()})
    req = urllib.request.Request(
        f"{settings.marketing_calendar_url.strip().rstrip('/')}/api/v1/blast-plan?{qs}",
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


def releases(body) -> list[dict]:
    """The release items that carry a real date. Anything else is dropped."""
    items = body.get("items") if isinstance(body, dict) else None
    if not isinstance(items, list):
        raise CalendarError("Marketing Calendar sent something that is not a plan")
    out = []
    for i in items:
        if not isinstance(i, dict) or i.get("type") != "release":
            continue
        try:
            date.fromisoformat(str(i.get("date")))
        except ValueError:
            continue
        out.append(i)
    return out
```

- [ ] **Step 4: Run to see them pass**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_calendar.py -q`
Expected: all pass (6 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/app/release_plan/calendar.py backend/tests/release_plan/test_calendar.py
git commit -m "feat(release-plan): Marketing Calendar client, release items only"
```

---

### Task 8: Migration and `store.py`

**Files:**
- Create: `backend/migrations/versions/0034_release_plan.py`, `backend/app/release_plan/store.py`
- Test: `backend/tests/release_plan/test_store_db.py`

- [ ] **Step 1: Migration**

`backend/migrations/versions/0034_release_plan.py`:
```python
"""The release plan, synced from each season's release-plan Google Sheet.

Three tables. `release_plan_sources` is one row per season: which sheet, when
it was last read, and what that read could not place. `release_plans` is one
row per release tab, keyed by the tab's gid — Google keeps a gid when a tab
is renamed, so it is also the id the Blast Planner holds. `release_plan_styles`
says which styles go out in which release. Colours are not stored: every
colourway of a style is shown, because the sheet does not say which
(docs/superpowers/specs/2026-12-03-release-plan-design.md, D1).

A sync replaces a season's releases in one transaction.

Revision ID: 0034_release_plan
Revises: 0033_colorway_photo
Create Date: 2026-12-03
"""
from alembic import op

revision = "0034_release_plan"
down_revision = "0033_colorway_photo"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE release_plan_sources (
            season_id      bigint PRIMARY KEY REFERENCES seasons(id) ON DELETE CASCADE,
            spreadsheet_id text NOT NULL,
            synced_at      timestamptz,
            problems       jsonb NOT NULL DEFAULT '[]'::jsonb,
            last_error     text,
            last_error_at  timestamptz
        )""")
    op.execute("""
        CREATE TABLE release_plans (
            id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            season_id      bigint NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
            sheet_gid      bigint NOT NULL,
            name           text NOT NULL,
            date           date,
            end_date       date,
            tentative      boolean NOT NULL,
            cancelled      boolean NOT NULL DEFAULT false,
            calendar_ids   text[] NOT NULL DEFAULT '{}',
            calendar_names text[] NOT NULL DEFAULT '{}',
            sort_order     int NOT NULL,
            UNIQUE (season_id, sheet_gid)
        )""")
    op.execute("CREATE INDEX release_plans_date ON release_plans (date)")
    op.execute("""
        CREATE TABLE release_plan_styles (
            release_plan_id bigint NOT NULL REFERENCES release_plans(id) ON DELETE CASCADE,
            style_id        bigint NOT NULL REFERENCES styles(id) ON DELETE CASCADE,
            slot            smallint NOT NULL CHECK (slot IN (1, 2)),
            sheet_row       int NOT NULL,
            PRIMARY KEY (release_plan_id, style_id)
        )""")


def downgrade() -> None:
    op.execute("DROP TABLE release_plan_styles")
    op.execute("DROP TABLE release_plans")
    op.execute("DROP TABLE release_plan_sources")
```

- [ ] **Step 2: Apply it**

```bash
docker compose exec -T backend alembic upgrade head
docker compose exec -T db psql -U im_master -d im_master -At -c "select version_num from alembic_version" -c "\dt release_plan*"
```
Expected: `0034_release_plan` and the three tables.

- [ ] **Step 3: Write the failing database test**

`backend/tests/release_plan/test_store_db.py`:
```python
"""store.py against a real database. Writes a season S99 and removes it.

    docker compose exec -T -e RELEASE_PLAN_DB_TESTS=1 backend \\
        python -m pytest tests/release_plan/test_store_db.py -q

Off by default: it writes, to whichever database this container points at.
"""
import os
from datetime import date

import pytest

from app.db import pool, transaction
from app.release_plan import build, store

pytestmark = pytest.mark.skipif(os.environ.get("RELEASE_PLAN_DB_TESTS") != "1",
                                reason="set RELEASE_PLAN_DB_TESTS=1 to run against the database")


@pytest.fixture
def s99():
    pool.open(wait=True)
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM seasons WHERE code = 'S99'")
        cur.execute("INSERT INTO seasons (season_type, year_yy) VALUES ('SPRING', 99) RETURNING id")
        sid = cur.fetchone()[0]
        # Two real styles with a photo and at least two colourways, to link to.
        cur.execute("""SELECT s.id FROM styles s JOIN style_colorways cw ON cw.style_id = s.id
                       WHERE s.photo_url IS NOT NULL
                       GROUP BY s.id HAVING count(*) >= 2 ORDER BY s.id LIMIT 2""")
        ids = [r[0] for r in cur.fetchall()]
    assert len(ids) == 2, "needs a database with styles in it"
    yield sid, ids
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM seasons WHERE id = %s", (sid,))


SNAP = {"tabs": [{"gid": 1, "title": "INDEX"}, {"gid": 11, "title": "JAN 2-NH REPEATS"},
                 {"gid": 12, "title": "TBD-ESS NEW"}],
        "index": [["STYLE", "RELEASE 1", "RELEASE 2"],
                  ["A", "JAN 2-NH REPEATS", "TBD-ESS NEW"],
                  ["B", "JAN 2-NH REPEATS"],
                  ["NOPE", "JAN 2-NH REPEATS"]]}


def test_round_trip(s99):
    sid, (a, b) = s99
    store.set_source(sid, "abc123")
    plan = build.build(SNAP, "S99", [{"id": a, "name": "A", "colorways": 2},
                                     {"id": b, "name": "B", "colorways": 2}])
    store.save_plan(sid, plan)

    page = store.page("S99")
    assert page["source"]["spreadsheet_id"] == "abc123" and page["source"]["synced_at"]
    assert [r["name"] for r in page["releases"]] == ["JAN 2-NH REPEATS", "TBD-ESS NEW"]
    jan2 = page["releases"][0]
    assert jan2["id"] == "S99:11" and jan2["date"] == "2099-01-02"
    assert [s["style_id"] for s in jan2["styles"]] == [a, b]
    assert jan2["styles"][0]["colors"][0]["photo_url"]  # first colour: the style photo
    assert page["problems"] == [{"kind": "style_not_found", "row": 4, "name": "NOPE"}]

    rows = store.releases(start=date(2099, 1, 1), end=date(2099, 1, 31))
    assert [r["name"] for r in rows] == ["JAN 2-NH REPEATS"]
    assert store.synced_at(["S99"]) is not None
    assert store.previous_calendar(sid)[11]["calendar_ids"] == []

    store.save_error(sid, "boom")
    assert store.page("S99")["source"]["last_error"] == "boom"
    # A second sync replaces the first; it does not add to it.
    store.save_plan(sid, plan)
    again = store.page("S99")
    assert len(again["releases"]) == 2 and again["source"]["last_error"] is None


def test_unknown_season_and_no_source(s99):
    assert store.page("S98") is None
    page = store.page("S99")
    assert page == {"season": "S99", "source": None, "problems": [], "releases": []}
```

- [ ] **Step 4: Run to see it fail**

Run: `docker compose exec -T -e RELEASE_PLAN_DB_TESTS=1 backend python -m pytest tests/release_plan/test_store_db.py -q`
Expected: `cannot import name 'store'`.

- [ ] **Step 5: Implement**

`backend/app/release_plan/store.py`:
```python
"""The release plan in PDM's database: what a sync writes, and what the page
and /api/v1 read. SQL only; the rules are in build.py and view.py."""
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from ..db import pool, transaction
from . import view


def season(code) -> dict | None:
    """{id, code} for a season code, or None. Never creates one."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id, code FROM seasons WHERE code = %s",
                    (str(code or "").strip().upper(),))
        return cur.fetchone()


def source(season_id) -> dict | None:
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT spreadsheet_id, synced_at, problems, last_error, last_error_at
                       FROM release_plan_sources WHERE season_id = %s""", (season_id,))
        return cur.fetchone()


def set_source(season_id, spreadsheet_id) -> None:
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("""INSERT INTO release_plan_sources (season_id, spreadsheet_id)
                       VALUES (%s, %s)
                       ON CONFLICT (season_id)
                       DO UPDATE SET spreadsheet_id = EXCLUDED.spreadsheet_id""",
                    (season_id, spreadsheet_id))


def season_styles(season_id) -> list[dict]:
    """[{id, name, colorways}] — what build.py matches INDEX names against."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT s.id, s.style_name AS name, count(cw.id) AS colorways
                       FROM styles s LEFT JOIN style_colorways cw ON cw.style_id = s.id
                       WHERE s.season_id = %s GROUP BY s.id, s.style_name""", (season_id,))
        return cur.fetchall()


def previous_calendar(season_id) -> dict:
    """{gid: {calendar_ids, calendar_names, tentative, cancelled}} from the last sync."""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("""SELECT sheet_gid, calendar_ids, calendar_names, tentative, cancelled
                       FROM release_plans WHERE season_id = %s""", (season_id,))
        return {r["sheet_gid"]: r for r in cur.fetchall()}


def save_plan(season_id, plan) -> None:
    """Replace the season's releases with this plan, all or nothing."""
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM release_plans WHERE season_id = %s", (season_id,))
        ids = {}
        for r in plan.releases:
            cur.execute("""INSERT INTO release_plans
                               (season_id, sheet_gid, name, date, end_date, tentative,
                                cancelled, calendar_ids, calendar_names, sort_order)
                           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                           RETURNING id""",
                        (season_id, r.gid, r.name, r.date, r.end_date, r.tentative,
                         r.cancelled, r.calendar_ids, r.calendar_names, r.sort_order))
            ids[r.gid] = cur.fetchone()[0]
        cur.executemany("""INSERT INTO release_plan_styles
                               (release_plan_id, style_id, slot, sheet_row)
                           VALUES (%s, %s, %s, %s)""",
                        [(ids[k.gid], k.style_id, k.slot, k.sheet_row) for k in plan.links])
        cur.execute("""UPDATE release_plan_sources
                       SET synced_at = now(), problems = %s,
                           last_error = NULL, last_error_at = NULL
                       WHERE season_id = %s""", (Jsonb(plan.problems), season_id))


def save_error(season_id, message) -> None:
    """A sync that failed: say so, and leave the last good plan alone."""
    with transaction() as conn, conn.cursor() as cur:
        cur.execute("""UPDATE release_plan_sources
                       SET last_error = %s, last_error_at = now()
                       WHERE season_id = %s""", (message, season_id))


def releases(season_id=None, start=None, end=None) -> list[dict]:
    """Releases with their styles and colours.

    By season (the page; undated last) or by a date range (/api/v1; a
    release counts when its date…end_date overlaps the range, and undated
    ones never do).
    """
    where, args = [], []
    if season_id is not None:
        where.append("rp.season_id = %s")
        args.append(season_id)
    if start is not None:
        where.append("rp.date IS NOT NULL AND rp.date <= %s"
                     " AND coalesce(rp.end_date, rp.date) >= %s")
        args += [end, start]
    sql = f"""
        SELECT rp.id, rp.sheet_gid, rp.name, rp.date, rp.end_date, rp.tentative,
               rp.cancelled, rp.calendar_ids, rp.calendar_names,
               se.code AS season, rp.season_id
        FROM release_plans rp JOIN seasons se ON se.id = rp.season_id
        {('WHERE ' + ' AND '.join(where)) if where else ''}
        ORDER BY rp.date NULLS LAST, se.code, rp.sort_order"""
    with pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(sql, args)
        rows = cur.fetchall()
        for r in rows:
            r["styles"] = []
        if not rows:
            return rows
        cur.execute("""
            SELECT rps.release_plan_id, rps.slot, s.id AS style_id,
                   s.style_name AS name, c.name AS collection, s.photo_url,
                   coalesce((SELECT jsonb_agg(jsonb_build_object(
                                        'name', cw.ws_tag_color, 'photo_url', cw.photo_url)
                                    ORDER BY cw.sort_order NULLS LAST, cw.id)
                             FROM style_colorways cw WHERE cw.style_id = s.id),
                            '[]'::jsonb) AS colors
            FROM release_plan_styles rps
            JOIN styles s ON s.id = rps.style_id
            LEFT JOIN collections c ON c.id = s.collection_id
            WHERE rps.release_plan_id = ANY(%s)
            ORDER BY rps.sheet_row, s.id""", ([r["id"] for r in rows],))
        by_id = {r["id"]: r for r in rows}
        for s in cur.fetchall():
            s["colors"] = view.colour_photos(s["photo_url"], s["colors"])
            by_id[s.pop("release_plan_id")]["styles"].append(s)
    return rows


def synced_at(season_codes):
    """The oldest last-sync among these seasons: how stale the answer may be."""
    with pool.connection() as conn, conn.cursor() as cur:
        cur.execute("""SELECT min(src.synced_at)
                       FROM release_plan_sources src JOIN seasons se ON se.id = src.season_id
                       WHERE se.code = ANY(%s)""", (list(season_codes),))
        return cur.fetchone()[0]


def page(code) -> dict | None:
    """Everything the Release Plan page shows for one season. None: no such season."""
    se = season(code)
    if not se:
        return None
    src = source(se["id"])
    return {
        "season": se["code"],
        "source": None if not src else {
            "spreadsheet_id": src["spreadsheet_id"],
            "sheet_url": view.sheet_url(src["spreadsheet_id"]),
            "synced_at": view.utc(src["synced_at"]),
            "last_error": src["last_error"],
            "last_error_at": view.utc(src["last_error_at"]),
        },
        "problems": src["problems"] if src else [],
        "releases": [view.api_release(r, None) for r in releases(season_id=se["id"])],
    }
```

- [ ] **Step 6: Run to see it pass**

Run: `docker compose exec -T -e RELEASE_PLAN_DB_TESTS=1 backend python -m pytest tests/release_plan/test_store_db.py -q`
Expected: 2 passed. Then `docker compose exec -T backend python -m pytest tests/release_plan -q` → everything passes, with the 2 database tests skipped.

- [ ] **Step 7: Commit**

```bash
git add backend/migrations/versions/0034_release_plan.py backend/app/release_plan/store.py backend/tests/release_plan/test_store_db.py
git commit -m "feat(release-plan): three tables, and the SQL that writes and reads them"
```

---

### Task 9: `sync.py`

**Files:**
- Create: `backend/app/release_plan/sync.py`
- Test: `backend/tests/release_plan/test_sync.py`

- [ ] **Step 1: Write the failing tests**

`backend/tests/release_plan/test_sync.py`:
```python
"""One sync, with the sheet, the calendar and the database stubbed."""
import pytest

from app.release_plan import calendar, sheet, store, sync

SE = {"id": 3, "code": "S27"}
SNAP = {"tabs": [{"gid": 1, "title": "INDEX"}, {"gid": 2, "title": "JAN 2-NH REPEATS"}],
        "index": [["STYLE", "RELEASE 1", "RELEASE 2"],
                  ["ALI SLOUCHY TOP COTTON", "JAN 2-NH REPEATS"]]}


@pytest.fixture
def db(monkeypatch):
    saved = {}
    monkeypatch.setattr(store, "season", lambda code: SE if code == "S27" else None)
    monkeypatch.setattr(store, "source", lambda sid: {"spreadsheet_id": "abc"})
    monkeypatch.setattr(store, "season_styles",
                        lambda sid: [{"id": 1, "name": "ALI SLOUCHY TOP COTTON", "colorways": 7}])
    monkeypatch.setattr(store, "previous_calendar", lambda sid: {})
    monkeypatch.setattr(store, "save_plan", lambda sid, plan: saved.update(plan=plan))
    monkeypatch.setattr(store, "save_error", lambda sid, msg: saved.update(error=msg))
    monkeypatch.setattr(store, "page", lambda code: {"season": code})
    monkeypatch.setattr(calendar, "configured", lambda: False)
    return saved


def test_a_sync_saves_the_plan(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    assert sync.run("S27") == {"season": "S27"}
    assert [(k.gid, k.style_id) for k in db["plan"].links] == [(2, 1)]


def test_a_sheet_failure_keeps_the_old_plan(db, monkeypatch):
    def refuse(sid):
        raise sheet.SheetError(502, "The sheet is not shared with x@y")
    monkeypatch.setattr(sheet, "read", refuse)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 502
    assert db == {"error": "The sheet is not shared with x@y"}


def test_a_calendar_failure_does_not_stop_the_sync(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: SNAP)
    monkeypatch.setattr(calendar, "configured", lambda: True)

    def down(start, end):
        raise calendar.CalendarError("Marketing Calendar did not answer: timed out")
    monkeypatch.setattr(calendar, "release_items", down)
    sync.run("S27")
    assert {"kind": "calendar_unreachable",
            "message": "Marketing Calendar did not answer: timed out"} in db["plan"].problems


def test_an_index_that_is_not_a_plan_is_422(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: {"tabs": [], "index": [["X"]]})
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 422 and "plan" not in db and "error" in db


def test_no_sheet_linked_is_400_and_no_season_is_404(db, monkeypatch):
    with pytest.raises(sync.SyncError) as err:
        sync.run("S99")
    assert err.value.status == 404
    monkeypatch.setattr(store, "source", lambda sid: None)
    with pytest.raises(sync.SyncError) as err:
        sync.run("S27")
    assert err.value.status == 400


def test_a_saved_snapshot_skips_google(db, monkeypatch):
    monkeypatch.setattr(sheet, "read", lambda sid: pytest.fail("must not read Google"))
    sync.run("S27", snapshot=SNAP)
    assert db["plan"].links
```

- [ ] **Step 2: Run to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_sync.py -q`
Expected: `cannot import name 'sync'`.

- [ ] **Step 3: Implement**

`backend/app/release_plan/sync.py`:
```python
"""One sync: read the sheet (and the calendar, when there is one), build the
plan, store it. A failure before the store leaves the last good plan where it
was and records why; a calendar failure does not stop the sync at all."""
from . import build, calendar, sheet, store


class SyncError(Exception):
    """A sync that did not happen, with the HTTP status to answer with."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


def run(code: str, snapshot: dict | None = None) -> dict:
    """Sync one season and return its page.

    `snapshot` stands in for reading Google — a saved read, for scripts and
    tests. The routes never pass it.
    """
    se = store.season(code)
    if not se:
        raise SyncError(404, f"No season {code}")
    src = store.source(se["id"])
    if not src:
        raise SyncError(400, f"No release-plan sheet is linked to {se['code']} yet")
    if snapshot is None:
        try:
            snapshot = sheet.read(src["spreadsheet_id"])
        except sheet.SheetError as exc:
            store.save_error(se["id"], str(exc))
            raise SyncError(exc.status, str(exc)) from exc

    span = build.calendar_range(build.releases_from_tabs(snapshot.get("tabs") or [], se["code"]))
    items = error = None
    if calendar.configured() and span:
        try:
            items = calendar.release_items(*span)
        except calendar.CalendarError as exc:
            error = str(exc)

    try:
        plan = build.build(snapshot, se["code"], store.season_styles(se["id"]),
                           calendar=items, calendar_error=error,
                           previous=store.previous_calendar(se["id"]))
    except build.NotAReleasePlan as exc:
        store.save_error(se["id"], str(exc))
        raise SyncError(422, str(exc)) from exc
    store.save_plan(se["id"], plan)
    return store.page(se["code"])
```

- [ ] **Step 4: Run to see them pass**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_sync.py -q`
Expected: all pass (6 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/app/release_plan/sync.py backend/tests/release_plan/test_sync.py
git commit -m "feat(release-plan): one sync — sheet, calendar, build, store"
```

---

### Task 10: Routes, and `/api/v1` refusals

**Files:**
- Create: `backend/app/routers/release_plan.py`
- Modify: `backend/app/main.py` (router import + include; `guard_api`)
- Test: `backend/tests/release_plan/test_api.py`

- [ ] **Step 1: Write the failing tests**

`backend/tests/release_plan/test_api.py`:
```python
"""The routes, with store stubbed: auth, the range, and the v1 shape."""
from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.release_plan import store
from app.settings import settings

TOKEN = "blast-planner:s3cret"
AUTH = {"Authorization": f"Bearer {TOKEN}"}
RANGE = "from=2027-01-01&to=2027-06-30"
ROW = {"id": 7, "sheet_gid": 429862976, "name": "JAN 9-VAL&AM REPEAT",
       "date": date(2027, 1, 9), "end_date": None, "tentative": False, "cancelled": False,
       "calendar_ids": [], "calendar_names": [], "season": "S27", "season_id": 3,
       "styles": [{"slot": 1, "style_id": 4812, "name": "AMERICAN DREAM CREW CHUNKY COTTON",
                   "collection": "AMERICANA", "photo_url": "/uploads/s27/a.jpg",
                   "colors": [{"name": "NAVY", "photo_url": "/uploads/s27/a.jpg"}]}]}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(settings, "read_tokens", TOKEN)
    monkeypatch.setattr(settings, "public_url", "https://pdm.example.com")
    return TestClient(app)


def test_no_token_is_401_in_the_v1_shape(client):
    r = client.get(f"/api/v1/release-plan?{RANGE}")
    assert r.status_code == 401
    assert r.json() == {"error": {"code": "unauthorized", "message": "A valid token is required."}}


def test_the_rest_of_the_api_keeps_its_401(client):
    r = client.get("/api/release-plan?season=S27")
    assert r.status_code == 401 and r.json() == {"error": "Sign in to read this"}


@pytest.mark.parametrize("qs", ["", "from=2027-01-01", "from=2027-01-01&to=nope",
                                "from=2027-02-01&to=2027-01-01", "from=2027-01-01&to=2028-03-01"])
def test_a_bad_range_is_422(client, monkeypatch, qs):
    monkeypatch.setattr(store, "releases", lambda **kw: pytest.fail("must not query"))
    r = client.get(f"/api/v1/release-plan?{qs}", headers=AUTH)
    assert r.status_code == 422 and r.json()["error"]["code"] == "invalid_range"


def test_nothing_planned_is_200(client, monkeypatch):
    monkeypatch.setattr(store, "releases", lambda **kw: [])
    r = client.get(f"/api/v1/release-plan?{RANGE}", headers=AUTH)
    assert r.status_code == 200
    body = r.json()
    assert body["releases"] == [] and body["synced_at"] is None
    assert body["date_time_zone"] == "America/New_York"


def test_the_v1_shape(client, monkeypatch):
    seen = {}

    def fake(**kw):
        seen.update(kw)
        return [ROW]
    monkeypatch.setattr(store, "releases", fake)
    monkeypatch.setattr(store, "synced_at",
                        lambda codes: datetime(2026, 12, 3, 1, 50, 12, tzinfo=timezone.utc))
    r = client.get(f"/api/v1/release-plan?{RANGE}", headers=AUTH)
    assert r.status_code == 200
    assert seen == {"start": date(2027, 1, 1), "end": date(2027, 6, 30)}
    body = r.json()
    assert body["synced_at"] == "2026-12-03T01:50:12Z"
    rel = body["releases"][0]
    assert rel["id"] == "S27:429862976"
    assert rel["styles"][0]["photo_url"] == "https://pdm.example.com/uploads/s27/a.jpg"


def test_an_unknown_v1_path_is_404(client):
    r = client.get("/api/v1/nothing", headers=AUTH)
    assert r.status_code == 404 and r.json()["error"]["code"] == "not_found"


def test_a_read_token_cannot_sync(client):
    r = client.post("/api/release-plan/sync", json={"season": "S27"}, headers=AUTH)
    assert r.status_code == 403
```

- [ ] **Step 2: Run to see them fail**

Run: `docker compose exec -T backend python -m pytest tests/release_plan/test_api.py -q`
Expected: failures. The v1 calls answer 404 `{"detail": "Not Found"}` and the 401 test gets `{"error": "Sign in to read this"}`.

- [ ] **Step 3: The router**

`backend/app/routers/release_plan.py`:
```python
"""The release plan: three routes for the PDM page, and /api/v1 for the
Blast Planner.

/api/v1 speaks the shape the Blast Planner's own proposal uses for the
Marketing Calendar (marketing-calendar.md): errors as {"error": {"code",
"message"}}, a from/to range of at most 400 days, and 200 with an empty list
when nothing is planned. docs/release-plan-api.md is that contract written
out for them. A read-only token (READ_TOKENS) gets in; nothing here writes.
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Body, HTTPException, Query

from ..release_plan import store, sync, view
from ..settings import settings

router = APIRouter(tags=["release-plan"])


@router.get("/api/release-plan")
def page(season: str = Query(...)):
    """The page for one season: the sheet, the last sync, releases, problems."""
    body = store.page(season)
    if body is None:
        raise HTTPException(404, f"No season {season}")
    return body


@router.put("/api/release-plan/source")
def set_source(payload: dict = Body(...)):
    """{season, sheet}: link a season to its sheet, by URL or bare id."""
    se = store.season(payload.get("season"))
    if not se:
        raise HTTPException(404, f"No season {payload.get('season')}")
    sid = view.sheet_id(payload.get("sheet"))
    if not sid:
        raise HTTPException(400, "That is not a Google Sheets link")
    store.set_source(se["id"], sid)
    return store.page(se["code"])


@router.post("/api/release-plan/sync")
def run_sync(payload: dict = Body(...)):
    """{season}: read the sheet (and the calendar) now."""
    try:
        return sync.run(payload.get("season") or "")
    except sync.SyncError as exc:
        raise HTTPException(exc.status, str(exc)) from exc


@router.get("/api/v1/release-plan")
def v1_release_plan(start: str | None = Query(None, alias="from"),
                    end: str | None = Query(None, alias="to")):
    """Every dated release overlapping from…to, all seasons, no paging."""
    try:
        first, last = view.parse_range(start, end)
    except view.InvalidRange as exc:
        raise HTTPException(422, {"code": "invalid_range", "message": str(exc)}) from exc
    rows = store.releases(start=first, end=last)
    seasons = sorted({r["season"] for r in rows})
    return view.api_body(rows, store.synced_at(seasons) if seasons else None,
                         settings.public_url, datetime.now(timezone.utc))


@router.api_route("/api/v1/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                  include_in_schema=False)
def v1_not_found(rest: str):
    raise HTTPException(404, {"code": "not_found", "message": "No such endpoint."})
```

- [ ] **Step 4: `main.py`.** Make these three edits.

(a) Change the router import line:
```python
from .routers import checklist, colors, matrix, meta, reports, sales, styles, uploads
```
to:
```python
from .routers import (checklist, colors, matrix, meta, release_plan, reports, sales, styles,
                      uploads)
```

(b) After `app.include_router(uploads.router)`, add:
```python
app.include_router(release_plan.router)
```

(c) In `guard_api`, replace this block:
```python
        if role is None:
            # A standing token reads, and does not write however it asks.
            if reader(token) is None:
                return JSONResponse(
                    {"error": "Sign in to make changes" if writing
                              else "Sign in to read this"},
                    status_code=401)
            if writing:
                return JSONResponse(
                    {"error": "This token may only read"}, status_code=403)
```
with:
```python
        if role is None:
            # A standing token reads, and does not write however it asks.
            # /api/v1 is for other systems, and answers in the shape they
            # were promised (docs/release-plan-api.md); the rest of /api
            # keeps the plain one the React client reads.
            v1 = path.startswith("/api/v1/")
            if reader(token) is None:
                if v1:
                    return JSONResponse({"error": {"code": "unauthorized",
                                                   "message": "A valid token is required."}},
                                        status_code=401)
                return JSONResponse(
                    {"error": "Sign in to make changes" if writing
                              else "Sign in to read this"},
                    status_code=401)
            if writing:
                if v1:
                    return JSONResponse({"error": {"code": "forbidden",
                                                   "message": "This token may only read."}},
                                        status_code=403)
                return JSONResponse(
                    {"error": "This token may only read"}, status_code=403)
```

- [ ] **Step 5: Run the whole suite**

Run: `docker compose exec -T backend python -m pytest tests/release_plan -q`
Expected: all pass, 2 skipped (the database tests).

- [ ] **Step 6: Commit**

```bash
git add backend/app/routers/release_plan.py backend/app/main.py backend/tests/release_plan/test_api.py
git commit -m "feat(release-plan): page routes, and GET /api/v1/release-plan for the Blast Planner"
```

---

### Task 11: Frontend helpers and API calls

**Files:**
- Create: `frontend/src/releasePlan.js`, `frontend/test/releasePlan.test.mjs`
- Modify: `frontend/src/api.js` (before `uploadImage`)

- [ ] **Step 1: Write the failing test**

`frontend/test/releasePlan.test.mjs`:
```js
/**
 * The release plan page's words and dates.
 *
 *   node --test frontend/test/releasePlan.test.mjs     (from the project root)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmtDay, fmtRelease, problemText, splitByDate } from '../src/releasePlan.js';

test('a day reads the same in every time zone', () => {
  assert.equal(fmtDay('2027-01-09'), 'Sat 9 Jan 2027');
});

test('releases of one or more days', () => {
  assert.equal(fmtRelease('2027-01-02', null), 'Sat 2 Jan 2027');
  assert.equal(fmtRelease('2027-01-16', '2027-01-17'), 'Sat 16 – Sun 17 Jan 2027');
  assert.equal(fmtRelease('2027-05-29', '2027-05-31'), 'Sat 29 – Mon 31 May 2027');
  assert.equal(fmtRelease('2027-01-31', '2027-02-01'), 'Sun 31 Jan – Mon 1 Feb 2027');
  assert.equal(fmtRelease(null, null), 'No date yet');
});

test('problems read as sentences', () => {
  assert.equal(
    problemText({ kind: 'release_not_a_tab', row: 85, style: 'PERFECT TEE COTTON', value: 'DARKEST INDIGO' }),
    'INDEX row 85: “DARKEST INDIGO” (for PERFECT TEE COTTON) is not a tab in the sheet');
  assert.equal(
    problemText({ kind: 'style_not_found', row: 108, name: 'SUNRISE ZIP HOODIE COTTON' }),
    'INDEX row 108: no style called “SUNRISE ZIP HOODIE COTTON” in this season');
  assert.equal(
    problemText({ kind: 'date_not_in_calendar', release: 'JAN 2-NH REPEATS', date: '2027-01-02' }),
    'JAN 2-NH REPEATS: the Marketing Calendar has no release on Sat 2 Jan 2027');
});

test('undated releases are split off', () => {
  const { dated, undated } = splitByDate([{ date: '2027-01-02' }, { date: null }]);
  assert.equal(dated.length, 1);
  assert.equal(undated.length, 1);
  assert.deepEqual(splitByDate(undefined), { dated: [], undated: [] });
});
```

- [ ] **Step 2: Run to see it fail**

Run: `node --test frontend/test/releasePlan.test.mjs`
Expected: `Cannot find module '…/frontend/src/releasePlan.js'`.

- [ ] **Step 3: Implement**

`frontend/src/releasePlan.js`:
```js
/**
 * The Release Plan page's words and dates, kept out of the JSX so
 * frontend/test/releasePlan.test.mjs can run them with plain node.
 */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// '2027-01-09' is a calendar day, not a moment. Read in UTC so no time zone
// can move it to the 8th or the 10th.
const day = (iso) => new Date(`${iso}T00:00:00Z`);

// "Sat 9 Jan 2027"
export const fmtDay = (iso) => {
  const d = day(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

// "Sat 16 – Sun 17 Jan 2027"; across a month, "Sun 31 Jan – Mon 1 Feb 2027".
export const fmtRelease = (date, endDate) => {
  if (!date) return 'No date yet';
  if (!endDate) return fmtDay(date);
  const a = day(date);
  const b = day(endDate);
  const sameMonth = a.getUTCMonth() === b.getUTCMonth()
    && a.getUTCFullYear() === b.getUTCFullYear();
  const left = sameMonth
    ? `${DAYS[a.getUTCDay()]} ${a.getUTCDate()}`
    : fmtDay(date).replace(/ \d{4}$/, '');
  return `${left} – ${fmtDay(endDate)}`;
};

// When it was last synced, in the reader's own clock: "3 Dec 10:12".
export const fmtSynced = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${hh}:${mm}`;
};

// One problem from the last sync (release_plan/build.py), as a sentence.
export const problemText = (p) => {
  switch (p?.kind) {
    case 'style_not_found':
      return `INDEX row ${p.row}: no style called “${p.name}” in this season`;
    case 'release_not_a_tab':
      return `INDEX row ${p.row}: “${p.value}” (for ${p.style}) is not a tab in the sheet`;
    case 'style_ambiguous':
      return `INDEX row ${p.row}: ${p.style_ids.length} styles are called “${p.name}”; all are shown`;
    case 'date_not_in_calendar':
      return `${p.release}: the Marketing Calendar has no release on ${fmtDay(p.date)}`;
    case 'calendar_release_without_tab':
      return `Marketing Calendar: “${p.name}” on ${fmtDay(p.date)} has no tab in the sheet`;
    case 'calendar_unreachable':
      return `The Marketing Calendar could not be read: ${p.message}`;
    default:
      return JSON.stringify(p);
  }
};

// The API sends dated releases first, in date order, and undated ones last.
export const splitByDate = (releases = []) => ({
  dated: (releases || []).filter((r) => r.date),
  undated: (releases || []).filter((r) => !r.date),
});
```

- [ ] **Step 4: Run to see it pass**

Run: `node --test frontend/test/releasePlan.test.mjs`
Expected: `# pass 4`, `# fail 0`.

- [ ] **Step 5: API calls.** In `frontend/src/api.js`, directly before the line `  uploadImage: (id, file) => {`, add:

```js
  // The season's release plan, synced from its Google Sheet
  // (routers/release_plan.py). The link and the sync are operator-only.
  releasePlan: (season) =>
    request(`/api/release-plan?season=${encodeURIComponent(season)}`),
  setReleasePlanSheet: (season, sheet) =>
    request('/api/release-plan/source', {
      method: 'PUT', body: JSON.stringify({ season, sheet }),
    }),
  syncReleasePlan: (season) =>
    request('/api/release-plan/sync', {
      method: 'POST', body: JSON.stringify({ season }),
    }),

```

- [ ] **Step 6: Commit**

```bash
git add frontend/src/releasePlan.js frontend/test/releasePlan.test.mjs frontend/src/api.js
git commit -m "feat(release-plan): page helpers and API calls"
```

---

### Task 12: The page, its route and the Home card

**Files:**
- Create: `frontend/src/pages/ReleasePlan.jsx`
- Modify: `frontend/src/App.jsx`, `frontend/src/boards.js`, `frontend/src/pages/Home.jsx`, `frontend/src/styles.css` (append)

- [ ] **Step 1: The page**

`frontend/src/pages/ReleasePlan.jsx`:
```jsx
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ruler, TextSearch, RefreshCw, ExternalLink, TriangleAlert, ChevronDown } from 'lucide-react';
import { api } from '../api.js';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import { useToast } from '../components/ui.jsx';
import { useSeason } from '../season.js';
import { fmtRelease, fmtSynced, problemText, splitByDate } from '../releasePlan.js';

/**
 * The season's release plan: which styles go out on which date, in PDM's
 * own photos.
 *
 * The plan itself is the team's Google Sheet — INDEX says which release
 * each style is in, one tab per release date — pulled into PDM by Sync.
 * Every colourway of a style is shown: the sheet names styles, not colours
 * (docs/superpowers/specs/2026-12-03-release-plan-design.md, D1).
 */
export default function ReleasePlan() {
  const toast = useToast();
  const season = useSeason();
  const [plan, setPlan] = useState(null);
  const [sheet, setSheet] = useState('');
  const [busy, setBusy] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const load = (s) => api.releasePlan(s).then((p) => {
    setPlan(p);
    setSheet(p.source?.sheet_url || '');
  });

  useEffect(() => {
    if (!season) { setPlan(null); return undefined; }
    let live = true;
    setPlan(null);
    api.releasePlan(season)
      .then((p) => { if (live) { setPlan(p); setSheet(p.source?.sheet_url || ''); } })
      .catch((err) => {
        if (!live) return;
        setPlan({ releases: [], problems: [], source: null });
        toast?.(err.message || 'Could not load the release plan', 'error');
      });
    return () => { live = false; };
  }, [season]);

  const saveSheet = async () => {
    setBusy(true);
    try {
      const p = await api.setReleasePlanSheet(season, sheet.trim());
      setPlan(p);
      setSheet(p.source?.sheet_url || '');
      toast?.('Sheet linked — press Sync to read it');
    } catch (err) {
      toast?.(err.message || 'Could not save that link', 'error');
    } finally {
      setBusy(false);
    }
  };

  const sync = async () => {
    setBusy(true);
    try {
      const p = await api.syncReleasePlan(season);
      setPlan(p);
      toast?.('Release plan synced');
    } catch (err) {
      toast?.(err.message || 'Sync failed', 'error');
      // The failure is recorded on the source; show it under the bar.
      load(season).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const src = plan?.source;
  const problems = plan?.problems || [];
  const { dated, undated } = splitByDate(plan?.releases);
  const linked = src?.sheet_url || '';

  return (
    <>
      <header className="band">
        <div className="band-row">
          <Wordmark />
          <SeasonTag />
          <Link to="/matrix" className="band-link"><Ruler size={18} /> Matrix</Link>
          <Link to="/browse" className="band-link"><TextSearch size={18} /> Browse</Link>
        </div>
      </header>

      <main className="page">
        <section className="card card-pad">
          <h2 className="card-title">Release Plan</h2>
          {!season && <p className="result-count">Choose a season on the main menu.</p>}
          {season && (
            <div className="rp-source">
              <input className="input rp-sheet" value={sheet} aria-label="Release-plan sheet"
                placeholder="Link to this season's release-plan Google Sheet"
                onChange={(e) => setSheet(e.target.value)} />
              <button type="button" className="btn btn-ghost"
                disabled={busy || !sheet.trim() || sheet.trim() === linked}
                onClick={saveSheet}>Save link</button>
              {linked && (
                <a className="btn btn-ghost" href={linked} target="_blank" rel="noreferrer">
                  <ExternalLink size={15} /> Open
                </a>
              )}
              <button type="button" className="btn btn-save" disabled={busy || !src}
                onClick={sync}>
                <RefreshCw size={15} className={busy ? 'rp-spin' : undefined} />
                {busy ? ' Syncing…' : ' Sync'}
              </button>
            </div>
          )}
          {src && (
            <p className="rp-status">
              {src.synced_at ? `Last synced ${fmtSynced(src.synced_at)}` : 'Not synced yet'}
              {problems.length > 0 && ` · ${problems.length} need${problems.length === 1 ? 's' : ''} checking`}
              {src.last_error && (
                <span className="rp-error"> · Last sync failed: {src.last_error}</span>
              )}
            </p>
          )}
        </section>

        {season && plan === null && <p className="result-count">Loading…</p>}

        {dated.map((r) => <ReleaseBlock key={r.id} release={r} />)}

        {undated.length > 0 && (
          <>
            <h2 className="rp-group">No date yet</h2>
            {undated.map((r) => <ReleaseBlock key={r.id} release={r} />)}
          </>
        )}

        {problems.length > 0 && (
          <section className="card card-pad rp-problems">
            <button type="button" className="rp-problems-toggle" aria-expanded={showProblems}
              onClick={() => setShowProblems((v) => !v)}>
              <TriangleAlert size={16} /> Needs checking ({problems.length})
              <ChevronDown size={16} className={showProblems ? 'rp-open' : undefined} />
            </button>
            {showProblems && (
              <ul className="rp-problem-list">
                {problems.map((p, i) => <li key={i}>{problemText(p)}</li>)}
              </ul>
            )}
          </section>
        )}
      </main>
    </>
  );
}

function ReleaseBlock({ release: r }) {
  return (
    <section className={`card card-pad rp-release${r.cancelled ? ' is-cancelled' : ''}`}>
      <header className="rp-head">
        <h3 className="rp-date">{fmtRelease(r.date, r.end_date)}</h3>
        <span className="rp-tab">{r.name}</span>
        {r.tentative && <span className="rp-badge">TBD</span>}
        {r.cancelled && <span className="rp-badge rp-badge-cancel">Cancelled</span>}
        {r.calendar_names?.length > 0 && (
          <span className="rp-cal">{r.calendar_names.join(' · ')}</span>
        )}
        <span className="rp-count">
          {r.styles.length} style{r.styles.length === 1 ? '' : 's'}
        </span>
      </header>
      {r.styles.length === 0 ? (
        <p className="result-count">INDEX puts no style in this release.</p>
      ) : (
        <div className="rp-grid">
          {r.styles.map((s) => <StyleCard key={s.style_id} s={s} />)}
        </div>
      )}
    </section>
  );
}

function StyleCard({ s }) {
  return (
    <Link to={`/edit/${s.style_id}`} className="rp-card">
      <div className="rp-photo">
        {s.photo_url
          ? <img src={s.photo_url} alt={s.name} loading="lazy" />
          : <span>No photo</span>}
      </div>
      <div className="rp-name">{s.name}</div>
      <div className="rp-meta">
        <span>{s.collection || '—'}</span>
        {s.slot === 2 && <span className="rp-slot">Release 2</span>}
      </div>
      <ul className="rp-colors">
        {s.colors.map((c, i) => (
          <li key={`${i}-${c.name}`} className="rp-color" title={c.name}>
            {c.photo_url ? <img src={c.photo_url} alt="" loading="lazy" /> : <i aria-hidden="true" />}
            <span>{c.name}</span>
          </li>
        ))}
      </ul>
    </Link>
  );
}
```

- [ ] **Step 2: CSS.** Append to the end of `frontend/src/styles.css`:

```css

/* ================= Release Plan (pages/ReleasePlan.jsx) ================= */
.rp-source { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-top: 14px; }
.rp-sheet { flex: 1 1 320px; min-width: 0; }
.rp-status { margin: 12px 0 0; color: var(--muted); font-size: 0.92rem; }
.rp-error { color: var(--danger); }
.rp-spin { animation: rp-spin 0.9s linear infinite; }
@keyframes rp-spin { to { transform: rotate(360deg); } }
.rp-group { font-family: var(--display); font-weight: 500; font-size: 1.15rem; margin: 30px 4px 0; color: var(--muted); }
.rp-release { margin-top: 18px; }
.rp-release.is-cancelled { opacity: 0.6; }
.rp-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 14px; margin-bottom: 14px; }
.rp-date { font-family: var(--display); font-size: 1.3rem; font-weight: 500; margin: 0; }
.rp-tab { color: var(--muted); font-size: 0.9rem; }
.rp-cal { color: var(--green-deep); font-size: 0.9rem; }
.rp-count { margin-left: auto; color: var(--muted); font-size: 0.85rem; }
.rp-badge { font-size: 0.72rem; font-weight: 600; letter-spacing: 0.04em; padding: 2px 8px; border-radius: 999px; background: var(--inset); color: var(--muted); border: 1px solid var(--border); }
.rp-badge-cancel { background: var(--danger-soft); color: var(--danger); border-color: transparent; }
.rp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr)); gap: 14px; }
.rp-card { display: flex; flex-direction: column; gap: 6px; padding: 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--card); color: inherit; text-decoration: none; transition: border-color 0.15s var(--ease), box-shadow 0.15s var(--ease); }
.rp-card:hover { border-color: var(--border-strong); box-shadow: var(--shadow); }
.rp-card:focus-visible { outline: 0; box-shadow: var(--focus); }
.rp-photo { aspect-ratio: 3 / 4; border-radius: 8px; background: var(--inset); display: grid; place-items: center; overflow: hidden; color: var(--muted); font-size: 0.8rem; }
.rp-photo img { width: 100%; height: 100%; object-fit: cover; }
.rp-name { font-family: var(--display); font-size: 0.95rem; line-height: 1.25; }
.rp-meta { display: flex; justify-content: space-between; gap: 6px; color: var(--muted); font-size: 0.8rem; }
.rp-slot { color: var(--tan); font-weight: 600; }
.rp-colors { list-style: none; margin: 2px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 4px; }
.rp-color { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px 2px 2px; border-radius: 999px; background: var(--inset); font-size: 0.72rem; max-width: 100%; }
.rp-color img, .rp-color i { width: 18px; height: 18px; border-radius: 50%; object-fit: cover; flex: none; background: var(--tile); }
.rp-color span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rp-problems { margin-top: 24px; }
.rp-problems-toggle { display: flex; align-items: center; gap: 8px; background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: var(--danger); cursor: pointer; }
.rp-problems-toggle .rp-open { transform: rotate(180deg); }
.rp-problem-list { margin: 12px 0 0; padding-left: 20px; color: var(--text); font-size: 0.9rem; line-height: 1.6; }
```

- [ ] **Step 3: Route.** In `frontend/src/App.jsx`:
  - After `const PrintSheet = lazyPage(() => import('./pages/PrintSheet.jsx'));` add `const ReleasePlan = lazyPage(() => import('./pages/ReleasePlan.jsx'));`
  - After `<Route path="/print" element={<PrintSheet />} />` add `<Route path="/release-plan" element={<ReleasePlan />} />`

- [ ] **Step 4: Home card.** In `frontend/src/boards.js`, replace:
```js
export const INDEXES = [
  { page: '/browse', label: 'Browse',
    find: 'browse edit look up lookup list index styles numbers name' },
];
```
with:
```js
export const INDEXES = [
  { page: '/browse', label: 'Browse',
    find: 'browse edit look up lookup list index styles numbers name' },
  { page: '/release-plan', label: 'Release Plan',
    find: 'release plan dates launch drop calendar blast schedule when' },
];
```

In `frontend/src/pages/Home.jsx`:
  - In the `lucide-react` import, add `CalendarDays` to the list.
  - After the imports, add:
```jsx
// The indexes are look-ups and share the magnifier, except the release
// plan, which is a calendar.
const INDEX_ICON = { 'Release Plan': CalendarDays };
```
  - Replace:
```jsx
              {indexes.map(({ page, label }) => (
                <Link key={label} {...dragFor('indexes', label)} to={page}>
                  <span className="icon-frame"><TextSearch size={46} strokeWidth={1.6} /></span>
                  <span className="label">{label}</span>
                </Link>
              ))}
```
  with:
```jsx
              {indexes.map(({ page, label }) => {
                const Icon = INDEX_ICON[label] || TextSearch;
                return (
                  <Link key={label} {...dragFor('indexes', label)} to={page}>
                    <span className="icon-frame"><Icon size={46} strokeWidth={1.6} /></span>
                    <span className="label">{label}</span>
                  </Link>
                );
              })}
```

- [ ] **Step 5: It builds**

Run: `docker compose exec -T web npx vite build --outDir /tmp/rp-build 2>&1 | tail -5`
Expected: `✓ built in …` with a `ReleasePlan-*.js` chunk, and no errors. Then `node --test frontend/test/releasePlan.test.mjs` passes again.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/pages/ReleasePlan.jsx frontend/src/styles.css frontend/src/App.jsx frontend/src/boards.js frontend/src/pages/Home.jsx
git commit -m "feat(release-plan): the Release Plan page, its route and its Home card"
```

---

### Task 13: The contract for the Blast Planner

**Files:**
- Create: `docs/release-plan-api.md`

- [ ] **Step 1: Write it**

`docs/release-plan-api.md`:
````markdown
# PDM → Blast Planner: the release plan API

**Status: built on `feat/release-plan` (2026-12-03), not yet deployed.** It follows the conventions of the Blast
Planner's own proposal for the Marketing Calendar (`marketing-calendar.md`), so the two read alike.

The Blast Planner backend reads which styles go out on which release date, with their colours and photos. Server to
server: the token never reaches a browser. The Blast Planner never writes to PDM.

## Request

```
GET https://<PDM>/api/v1/release-plan?from=2027-01-01&to=2027-06-30
Authorization: Bearer blast-planner:<secret>
Accept: application/json
```

| Parameter | Required | Meaning |
|---|---|---|
| `from`, `to` | yes | Dates, inclusive, at most 400 days apart. Returns every release whose `date`–`end_date` overlaps the range |

- Every season in the range is included, in one response, without paging.
- Releases without a date yet (a "TBD" tab with no day in its title) are left out.

## Response: 200

```json
{
  "generated_at": "2026-12-03T02:15:00Z",
  "synced_at": "2026-12-03T01:50:12Z",
  "date_time_zone": "America/New_York",
  "releases": [
    {
      "id": "S27:429862976",
      "season": "S27",
      "name": "JAN 9-VAL&AM REPEAT",
      "calendar_names": ["V DAY RELEASE / REPEATS AMERICANA RELEASE"],
      "date": "2027-01-09",
      "end_date": null,
      "tentative": false,
      "cancelled": false,
      "styles": [
        {
          "style_id": 4812,
          "name": "AMERICAN DREAM CREW CHUNKY COTTON",
          "collection": "AMERICANA",
          "slot": 1,
          "photo_url": "https://<PDM>/uploads/s27/american-dream-crew_navy.jpg",
          "colors": [
            { "name": "NAVY", "photo_url": "https://<PDM>/uploads/s27/american-dream-crew_navy.jpg" },
            { "name": "BREAKER WHITE", "photo_url": null }
          ]
        }
      ]
    }
  ]
}
```

(Ids and photo names are made up.)

### Envelope

| Field | Type | Meaning |
|---|---|---|
| `generated_at` | string, UTC timestamp | When the response was made |
| `synced_at` | string, UTC timestamp, or null | The oldest last-sync among the seasons in the response. PDM copies the plan from the team's sheet when someone presses Sync, so this says how fresh it is. Null when `releases` is empty |
| `date_time_zone` | string | Always `America/New_York`, the zone of the dates |
| `releases` | array | Ordered by `date`. Empty when nothing is planned |

### Release

| Field | Type | Meaning |
|---|---|---|
| `id` | string | `<season>:<sheet tab id>`. Stable when the tab is renamed or its date moves |
| `season` | string | `S27`, `F27` … |
| `name` | string | The release tab's title, as the team wrote it |
| `calendar_names` | array of strings | The Marketing Calendar's release items on this date. Empty until PDM reads the calendar |
| `date`, `end_date` | `YYYY-MM-DD`; `end_date` may be null | The day(s) of the release. `end_date` is null for one day |
| `tentative` | boolean | Not confirmed: "TBD" in the tab title, or the calendar says so |
| `cancelled` | boolean | Every calendar item on this date is cancelled |
| `styles` | array | In the order of the team's INDEX |

### Style

| Field | Type | Meaning |
|---|---|---|
| `style_id` | number | PDM's style id |
| `name` | string | The style name |
| `collection` | string or null | PDM's collection |
| `slot` | 1 or 2 | Which release this is for the style: its first, or its second |
| `photo_url` | string or null | The style's photo |
| `colors` | array of `{name, photo_url}` | **Every** colourway of the style. The release plan names styles, not colours. A colour's `photo_url` is its own photo; the first colour uses the style photo, because that is the colour it was shot in; otherwise null |

## Photos

- `photo_url` values are absolute links to PDM's `/uploads/…`, and **need no token**, so a browser can show them in
  `<img src>`.
- When PDM keeps photos in Cloud Storage, the link answers with a redirect to a signed URL that lasts an hour. Store
  and use PDM's link, never the URL it redirects to.

## Auth

- A standing read-only token, sent as `Authorization: Bearer blast-planner:<secret>`. The whole entry, label
  included, is the token.
- It does not expire. It is revoked by removing it from PDM's `READ_TOKENS` and restarting PDM's backend.
- **It can read every `GET` under PDM's `/api/`, not only this endpoint.** Writing is refused.
- HTTPS only. Keep it in the Blast Planner's `backend/.env`, never in a URL or a log.

## Errors

JSON, never an HTML page and never a redirect:

```json
{ "error": { "code": "unauthorized", "message": "A valid token is required." } }
```

| Status | `code` | When |
|---|---|---|
| 401 | `unauthorized` | Token missing, wrong or revoked |
| 403 | `forbidden` | A write was attempted with the read-only token |
| 404 | `not_found` | Unknown path under `/api/v1/` |
| 422 | `invalid_range` | `from` or `to` missing or not a date, `to` before `from`, or more than 400 days |
| 5xx, timeout | – | Keep the last plan and try again later |

**Nothing planned is not an error:** 200 with `"releases": []`.
````

- [ ] **Step 2: Commit**

```bash
git add docs/release-plan-api.md
git commit -m "docs: the release plan API, for the Blast Planner team"
```

---

### Task 14: End to end on this worktree's stack

No new code. The sync runs from the committed S27 fixture, so the page fills with real styles and photos without
Google access, which needs the user's setup first (spec §10).

- [ ] **Step 1: Link S27 and load the fixture**

```bash
docker compose exec -T backend python - <<'EOF'
import json
from app.db import pool
from app.release_plan import store, sync
pool.open(wait=True)
se = store.season("S27")
store.set_source(se["id"], "19p31inHf4FXH5ycHN_OhxXFVd2MJ7a3x2dijmeU9bjQ")
snap = json.load(open("tests/release_plan/fixtures/s27_sheet.json"))
page = sync.run("S27", snapshot=snap)
print(len(page["releases"]), "releases;", sum(len(r["styles"]) for r in page["releases"]), "style links")
for p in page["problems"]:
    print(p)
EOF
```
Expected: `34 releases; 120 style links` (the fixture's 124 links, minus one each for the 4 styles PDM does not
have; MARINA CREW MERCER links once, to the ESSENTIALS copy with colourways). Problems: 4 × `style_not_found` (ANNA TEE CHUNKY TOP, LEOPARD BUTTON CARDI LIGHTWEIGHT, OH CRAB! SHIRT TAIL
CREW, SUNRISE ZIP HOODIE) and 1 × `release_not_a_tab` (DARKEST INDIGO). Write down the actual numbers. If they
differ, explain why before going on.

- [ ] **Step 2: The v1 API with the dev read token**

```bash
TOKEN=$(grep '^READ_TOKENS=' .env | cut -d= -f2-)
curl -s -o /dev/null -w '%{http_code}\n' "localhost:8095/api/v1/release-plan?from=2027-01-01&to=2027-06-30"
curl -s -H "Authorization: Bearer $TOKEN" "localhost:8095/api/v1/release-plan?from=2027-01-01&to=2027-01-10" \
  | python3 -c "import json,sys; b=json.load(sys.stdin); print(b['synced_at'], [(r['date'], r['name'], len(r['styles'])) for r in b['releases']])"
curl -s -H "Authorization: Bearer $TOKEN" "localhost:8095/api/v1/release-plan?from=2027-01-01"
```
Expected: `401`; then the JAN 2, JAN 9 (×3) releases with their style counts; then the `invalid_range` error.

- [ ] **Step 3: The page** (a person in a browser; an agent reports this step to the user). Open http://localhost:5184, sign in, pick S27, open Release Plan. Check:
  - releases in date order, `No date yet` at the end
  - photos on the cards, and colour chips
  - `TBD` badges on the TBD tabs
  - `Needs checking (5)`
  - phone width (DevTools, 390 px): no sideways scroll

- [ ] **Step 4: A real sync's failure message.** Press **Sync** on the page. Until the sheet is shared with
  `pdm-photos@ppic-tools.iam.gserviceaccount.com` and the Sheets API is on in `ppic-tools`, expect a red
  "Last sync failed: …" naming exactly one of those. The fixture's plan must still be on screen under it.

- [ ] **Step 5: Full test run, then stop**

```bash
docker compose exec -T backend python -m pytest tests/release_plan -q
docker compose exec -T -e RELEASE_PLAN_DB_TESTS=1 backend python -m pytest tests/release_plan/test_store_db.py -q
node --test frontend/test/releasePlan.test.mjs
git status --short
```
Expected: all pass; working tree clean.
````
