# Release Plan in PDM

Date: 2026-12-03. Status: built on feat/release-plan. D6 and D7 were decided during the build and supersede the sections below where they differ (calendar matching in §4.2, the source link in §6.1 and §7).

## 1. Why

The season's release plan lives in a Google Sheet, "S27 RELEASE PLAN"
(`19p31inHf4FXH5ycHN_OhxXFVd2MJ7a3x2dijmeU9bjQ`). Its INDEX tab says which release each style goes out in. There
is one tab per release date, and on those tabs the team pastes in pictures of the garments. The Marketing Calendar,
which is still being built, will own the dates. PDM already holds the styles, their colourways and their photos.

This feature shows the release plan **inside PDM, with PDM's own photos**, and serves it to the Blast Planner
through a read-only API.

## 2. Decisions (user, 2026-12-03)

| # | Decision |
|---|---|
| D1 | **Colours: the style's SY-AV colours, from PDM** (changed the same day from "every colourway"; see D6). The sheet records only style → release. Which colours go out in which release exists only in the pasted pictures, which the API cannot read. |
| D2 | **Dates: from the sheet now, then the calendar.** Each release tab's title names its day and month (`JAN 16&17`), and the year comes from the season. When the Marketing Calendar API is live, the release items on the same date supply the name, `tentative` and `cancelled`. |
| D3 | **Synced into PDM's database.** An operator presses Sync; the page and the API read PDM's tables. If Google or the calendar is down, the last sync stays in place. |
| D4 | **Consumer: the Blast Planner**, the project whose API proposal is `marketing-calendar.md`. It reads PDM with the existing `READ_TOKENS` (`blast-planner:<secret>`). |
| D6 | **Photos from the bucket, by name** (user, 2026-12-03, during the build). Colour photos are in `gs://ptif-pdm-photos` under `uploads/<season>/colours/<style>_<colour>.jpg` (179 for S27, uploaded 3 Dec, none of them linked in the database), named from the style and colour as SY-AV shows them. The colours are SY-AV's: `_colour_filter('sy')` in repo.py, the same rule as the sheet (SY ONLY or BOTH). On 3 Dec, 176 of the 179 matched `slug(style)_slug(colour)`; the other 3 add `_<style id>` because two S27 styles share the name (MARINA CREW MERCER). |
| D7 | **The Marketing Calendar is the source of the releases; the sheet only fills them** (user, 2026-12-03). Each calendar `release` item is a release: its date, name, TBD and cancelled. INDEX still says which styles; a tab joins the calendar release on its day (the three JAN 9 tabs are one release), a tab with no calendar release stands alone and is reported, a SALE tab on a calendar sale day is left out. The calendar is asked for the whole season (Jan–Jun / Jul–Dec). The sheet is named per season in `RELEASE_PLAN_SHEETS` on the server — the page has no link field. A calendar that cannot be read stops the sync and keeps the last plan. Releases are keyed `cal-<calendar id>`, so /api/v1 carries `calendar_id` for the Blast Planner to join on. |
| D8 | **Sync runs by itself every 5 minutes** (`RELEASE_PLAN_SYNC_MINUTES`; user, 2026-12-03: "syncnya percepat"), as a thread in the backend; the Sync button stays. An advisory lock per season keeps the timer and the button from syncing one season at once. One sync reads the sheet, the calendar and the bucket at the same time and keeps the Google sign-in between syncs: 0.5–0.9 s, from 1.5–3.5 s. |
| D9 | **The board decides which styles go in which release** (user, 2026-12-04). The Marketing Calendar gives every release, TBD ones and their collections included (`EARLY BIRD` …); the season's SY-AV styles are a library on the left, each with its photo, colours, repeat style and new / repeat colour; a style is dragged, with all its SY colours, onto a release and one of its collections. INDEX fills the board once (`Fill once from the sheet's INDEX`), and after that the board is the plan (`release_plan_assignments`, migration 0039). |
| D10 | **Double photos from Dropbox** (user, 2026-12-04). A picture of two styles or more has a "D" before its frame number (`… CAPRICE PINK D M0117 - CC.jpg`) and a copy in each style's folder of the shoot (`/Web Admin/Photos/27SPRING`, read by namespace id, read only). One double is one content hash; its styles are its folders (`S27-<STYLE>`, matched by slug), its colours what its file names spell. A repeat style's photos were taken the season it was new, and the team does not move them to the new season's folder, so the shoot folders of every earlier season a repeat ran in are read too (S27: 27SPRING, 26FALL, 26SPRING, 25FALL, …), and a repeat is matched under every name it ran under (same product); the last season it ran is not always the one it was shot in (FLAG V TEE COTTON ran F26 on S26's photos). Frames are kept apart per shoot. The same reading fills a repeat colour that has no photo in PDM from its single photo in an earlier shoot (latest shoot, best copy; `release_plan_repeat_photos`, copied to `<season>/repeats/`), after the team's own colour photos in the colour rule. Only a season being planned is read (a sheet, or styles on its board). Each sync asks Dropbox what changed in each folder since the last (a cursor; the first read lists it all: 30 s for 27SPRING, 3–4 min for 26SPRING or 26FALL), and copies up to `RELEASE_PLAN_DOUBLES_PER_SYNC` (60) new doubles, those of styles on the board first — Dropbox's large thumbnail, shrunk to 1200 px — into `<season>/doubles/` in the bucket. A style keeps the best copy of a frame (colour-corrected, edited, reviewed); working folders of other seasons' or old pictures (`…RECOLOR…`, `PAST SEASON…`, `OLD DESIGN`, `CANCEL…`, `HOLD FROM…`) are left out. On S26's folder (89,000 files) this finds 3,686 doubles for 105 styles; for S27 (4 Dec) 2,411 doubles for 44 styles, all from 26SPRING and 26FALL — 27SPRING has none yet. Shown with a D in the library, on the release cards, and in /api/v1 as `double_photos` (migration 0040). |
| D11 | **The sheet's legend on every colour box** (user, 2026-12-04). The release tabs fill each colour box with a legend colour: ALREADY RELEASED #1EFF00, FUTURE RELEASE #FFC000, SAME RELEASE DATE BUT DIFFERENT COLLECTION #B379FF, O4 STYLES/COLORS (#PCS OF POSSIBLE) #00FDFF, REPEAT COLOR #00B0F0, white for new. The board shows the six, and each box in its legend colour: set by clicking it, else SY-AV's repeat / new. S27's sheet boxes were copied in once on 4 Dec 2026 (179: 88 REPEAT COLOR, 91 new, read from the workbook's shapes); the copy itself was then taken out, because the board replaces the sheet (user, same day). `release_plan_colour_marks`, migration 0041. |
| D12 | **LAST UPDATE and PRINT DATE per release** (user, 2026-12-04), as the sheet's tabs had them. LAST UPDATE: the last time a style was placed on or taken off the release, or a colour box's legend or a note on it changed (before the first logged change, the latest of what the release holds). PRINT DATE: the last time it was printed from the board's Print button, which prints the release whole — title, legend, both dates, every collection — on A4 landscape. A release changed since it was printed says so. `release_plan_release_log`, migration 0042. |
| D13 | **Colour cells move, and notes on a style and its double photo** (user, 2026-12-04). Style blocks stand apart with a gap; each has a bar on top (its name, ×) by which the style is dragged to another release or collection. A colour's cell is dragged onto another cell of its own style, or moved with Alt + an arrow key, to take that place; it stays in the release — moving one colour to another release was not asked for (user's choice: position only). The order is kept per style per release, by colour name; a colour new on SY-AV since goes after the rest (`release_plan_colour_orders`). A style's note sits under its block and is the same note the Releases view shows (`release_plan_notes`, now also on No date yet); each double photo slot over it takes its own note (`release_plan_head_notes`). Both print when they say something, and both count for LAST UPDATE. Migration 0044. |
| D14 | **Style cards are moved within a collection** (user, 2026-12-04). A card dragged by its bar onto another card of the collection stands before or after it (the half the pointer is on; Alt + an arrow key on the bar moves it one place). Styles with a double photo still come first: a card lands among its own group only, and dropped on a card of the other group it goes to the collection as before. A style from the library or another release dropped on a card lands there too. Kept in `release_plan_assignments.sort_order` (`place` takes the collection's order after the drop); no migration. |
| D5 | The sheet is read as **PDM's own service account**, `pdm-photos@ppic-tools.iam.gserviceaccount.com`, whose key is already in `credentials/` for the photos. There is no new key to fetch. (First proposed: `dialy-report-bot@dialy-report-automation…`; changed the same day because that key is not here.) |

## 3. The sheet as found (2026-12-03)

- **36 tabs**: `INDEX`, 34 release tabs (`JAN 2-NH REPEATS` … `JUN 12&13`), and `CXL`.
- **INDEX**: row 1 is the header `STYLE | RELEASE 1 | RELEASE 2 | TBD COLORS | PB`, followed by 114 styles. A style can
  be in one release or two.
- **A release tab**: row 1 holds the title and the colour legend, row 2 `LAST UPDATE`, row 3 `PRINT DATE`, and row 4
  the day(s) shown as `2-Jan`. Everything below row 4 is images over the grid.
- **The year in row 4 cannot be trusted.** Of the 31 date cells, 23 hold 2026 (`JAN 23&24` is 2026-01-23) and
  `FEB 20&21-SALE` holds 2020-02-20 and 2021-02-21. The tabs were copied from older plans, and the `2-Jan` format hides
  the year. Day and month always agree with the tab title, and two tabs with a date in the title have an empty row 4
  (`TBD JAN 9-VAL NEW`, `TBD FEB 6 - BL`). **So the date is read from the title, and row 4 is not read at all.**
- **No date**: `TBD-ESS NEW` names no day. `CXL` (cancelled styles) has no date and INDEX does not point to it.
- **Names drift** between INDEX and the tab titles: INDEX says `TBD FEB 6-BL` where the tab is `TBD FEB 6 - BL`, and
  INDEX says `JAN 9-VAL&AM REPEAT` where the tab title ends in a space.
- **Not a tab**: `PERFECT TEE COTTON → DARKEST INDIGO`, a colour typed into the RELEASE 1 column.
- **Against PDM's S27 styles**: 110 of the 114 names match exactly. The four that do not:
  `ANNA TEE CHUNKY TOP COTTON` (PDM has `ANNA TEE TOP CHUNKY COTTON`), `LEOPARD BUTTON CARDI LIGHTWEIGHT`,
  `OH CRAB! SHIRT TAIL CREW COTTON`, `SUNRISE ZIP HOODIE COTTON`.
  One name has two PDM styles: `MARINA CREW MERCER` (ESSENTIALS with 6 colourways, SPRING TWO with none).
- **Photos (local database)**: every S27 style has a style photo. No S27 colourway has its own photo yet.

## 4. Architecture

```
 operator ── Sync ──► POST /api/release-plan/sync {season}
                         │
        ┌────────────────┼──────────────────────────┐
        ▼                ▼                          ▼
  release_plan/     release_plan/              styles + colourways
  sheet.py          calendar.py                (PDM database)
  Google Sheets     Marketing Calendar
  (pdm-photos       GET /api/v1/blast-plan
   SA, read only)   (skipped while unset)
        └────────────────┼──────────────────────────┘
                         ▼
                 release_plan/build.py  (pure: no I/O)
                         ▼
                 release_plan/store.py  (one transaction)
                         ▼
     release_plan_sources · release_plans · release_plan_styles
                │                                   │
   GET /api/release-plan?season=        GET /api/v1/release-plan?from=&to=
   (the PDM page)                       (the Blast Planner, READ_TOKENS)
```

### 4.1 Modules (`backend/app/release_plan/`)

| Module | Does | Depends on |
|---|---|---|
| `sheet.py` | Reads one spreadsheet: the tab list (gid, title), `INDEX!A:E`, in two requests. Returns a plain snapshot dict `{title, tabs: [{gid, title}], index: [[…]]}`. | `google-auth` (`service_account.Credentials`, `AuthorizedSession`), scope `spreadsheets.readonly`. It is already installed with `google-cloud-storage`, so there is **no new dependency**. |
| `calendar.py` | `release_items(from, to)` calls the calendar contract and returns only `type == "release"`. Raises `CalendarError` on any non-200 or timeout (10 s). | `urllib`, the same as `sales/shopify.py` |
| `build.py` | `build(snapshot, styles, calendar_items | None, previous) → Plan`. Pure: tab rules, name normalisation, date reading, style matching, calendar merge, problems. | nothing |
| `store.py` | Loads the season's styles and colourways for matching, writes a `Plan` in one transaction, and reads it back for the page and the API. | `db.pool` |

Routes live in `backend/app/routers/release_plan.py`.

### 4.2 Rules in `build.py`

- **Which tabs are releases**: every tab except `INDEX` and `CXL`.
- **Normalising a tab name** (applied to both sides before matching): uppercase, trim, collapse runs of whitespace,
  and drop spaces around `-` and `&`. That makes `TBD FEB 6 - BL` equal to `TBD FEB 6-BL`.
- **Dates, from the title**: the first `<MON> <day>` in the normalised title, followed by any `&<day>` or
  `&<MON> <day>` (`JAN 16&17`, `MAY 29&30&31`, `JAN 9&10-TBD`). The first is `date`; the last is `end_date` when it
  differs, otherwise null. A title with no month and day has no date.
- **The year** is the one of season year −1, 0 or +1 that puts the date closest to the season's middle (Spring YY:
  1 April 20YY; Fall YY: 1 October 20YY). For S27, every tab lands in Jan–Jun 2027, and a January tab in a fall plan
  lands in the following year.
- **Tentative, from the sheet**: true when the title starts with `TBD` or when there is no date.
- **INDEX rows**: column A is the style name, and columns B and C give slots 1 and 2. A blank cell is skipped. A value
  that names no tab is recorded as a problem.
- **Style matching**: exact match on the uppercased, trimmed `style_name` within the sheet's season. When several
  styles match, keep the ones that have colourways (all of them if none has). If that still leaves more than one,
  link them all and record a problem.
- **Calendar range**: the calendar is asked for the span from the earliest `date` to the latest `end_date` or `date`
  in the sheet. With no dated tab, it is not asked at all.
- **Calendar merge**, when the calendar was read: a release item belongs to a tab when its `date` falls within the
  tab's `date`…`end_date`. Its `id`s and `name`s are stored on the tab. When at least one item matches, the calendar
  wins: `tentative` is true if any live item is tentative, and `cancelled` is true only if every matched item is
  cancelled. When nothing matches, the sheet's values stand.
- **Calendar unreadable**: each tab keeps the calendar fields from the previous sync (matched by gid), and the sync
  records a `calendar_unreachable` problem.

### 4.3 Problems

Each sync stores a list of problems, shown under "Needs checking" on the page:

| `kind` | Detail |
|---|---|
| `style_not_found` | INDEX row, name |
| `release_not_a_tab` | INDEX row, style, value (`DARKEST INDIGO`) |
| `style_ambiguous` | name, the style ids linked |
| `date_not_in_calendar` | tab, date (only when the calendar was read) |
| `calendar_release_without_tab` | calendar id, name, date, within the range of the sheet's dates |
| `calendar_unreachable` | the error message |
| `photos_unreachable` | the error message (the colour photo list could not be read; the last one is kept) |

### 4.4 Settings (`backend/app/settings.py`, `.env.example`)

| Variable | Meaning |
|---|---|
| `RELEASE_PLAN_CREDENTIALS` | Path to a service account key JSON. **Empty = `GCS_CREDENTIALS`**. Neither is set on this Mac today (photos are on the volume), so set it to `/app/credentials/pdm-photos.json`. A different key can be named here later without a code change. `credentials/` is gitignored and already mounted read-only into the backend. |
| `MARKETING_CALENDAR_URL` | Base URL, e.g. `https://marketing-calendar.pt-infashion.com`. While it is empty, the calendar step is skipped. |
| `MARKETING_CALENDAR_TOKEN` | PDM's own token for the calendar, not the Blast Planner's. |
| `PUBLIC_URL` | PDM's public base URL, used to make photo URLs absolute in `/api/v1`. While it is empty, the stored path (`/uploads/…`) is returned as it is. |

The compose file passes `.env` to the backend already (`env_file`), so it needs no change.

## 5. Data model (migration `0036_release_plan`)

```
release_plan_sources
  season_id       bigint PK → seasons(id) ON DELETE CASCADE
  spreadsheet_id  text NOT NULL
  synced_at       timestamptz            -- last successful sync
  problems        jsonb NOT NULL DEFAULT '[]'
  last_error      text                   -- last failed sync, cleared on success
  last_error_at   timestamptz

release_plans
  id              bigint identity PK
  season_id       bigint NOT NULL → seasons(id) ON DELETE CASCADE
  sheet_gid       bigint NOT NULL
  name            text NOT NULL          -- the tab title, trimmed
  date            date
  end_date        date
  tentative       boolean NOT NULL
  cancelled       boolean NOT NULL DEFAULT false
  calendar_ids    text[] NOT NULL DEFAULT '{}'
  calendar_names  text[] NOT NULL DEFAULT '{}'
  sort_order      int NOT NULL           -- tab order in the sheet
  UNIQUE (season_id, sheet_gid)

release_plan_styles
  release_plan_id bigint → release_plans(id) ON DELETE CASCADE
  style_id        bigint → styles(id) ON DELETE CASCADE
  slot            smallint NOT NULL CHECK (slot IN (1, 2))
  sheet_row       int NOT NULL           -- INDEX row, for ordering and problems
  PRIMARY KEY (release_plan_id, style_id)
```

A sync replaces the season's `release_plans` (and, by cascade, their styles) and updates its
`release_plan_sources` row, all in one transaction. A failed sync writes only `last_error` and `last_error_at`.

## 6. API

### 6.1 For the PDM page (`/api/release-plan`)

| | Endpoint | Who | Does |
|---|---|---|---|
| `GET` | `/api/release-plan?season=S27` | any token | The source (sheet link, `synced_at`, `last_error`), the releases in date order with undated ones last, each release's styles with their colourways and photos, and the problems |
| `PUT` | `/api/release-plan/source` | operator | `{season, sheet}`: accepts a full sheet URL or a bare id, and stores the id |
| `POST` | `/api/release-plan/sync` | operator | `{season}`: runs the sync and returns the same body as the GET |

Operator-only writes come from the existing middleware: a `POST` or `PUT` needs an operator token, so nothing new is
needed there.

### 6.2 For the Blast Planner (`/api/v1/release-plan`)

```
GET /api/v1/release-plan?from=2027-01-01&to=2027-06-30
Authorization: Bearer blast-planner:<secret>
```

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
          "photo_url": "https://<PUBLIC_URL>/uploads/s27/american-dream-crew_navy.jpg",
          "colors": [
            { "name": "NAVY", "photo_url": "https://<PUBLIC_URL>/uploads/s27/american-dream-crew_navy.jpg" },
            { "name": "BREAKER WHITE", "photo_url": null }
          ]
        }
      ]
    }
  ]
}
```

- **`from` and `to` are both required**, at most 400 days apart. A release is returned when its
  `date`…`end_date` overlaps the range. Every season is included, without paging. Undated releases are left out.
- **`id`** is `<season>:<tab gid>`. It stays the same when the tab is renamed or its date moves.
- **`synced_at`** is the oldest `synced_at` among the seasons in the response, so the consumer can see how stale it is.
- **Order**: releases by `date` and then sheet order; styles in INDEX order; colours in `style_colorways.sort_order`.
- **Colour photos**, in this order: the colour's own photo in the database (uploaded on the SY-AV sheet); the bucket
  file named `slug(style)_slug(colour)` (or with `_<style id>`) under `<season>/colours/`, listed at each sync into
  `release_plan_sources.colour_photos`; the style's photo if the colour is FIRST in the style's own list
  (`frontend/src/photo.js`); otherwise null. A bucket that cannot be listed keeps the last list and records
  `photos_unreachable`.
- **Photos are not behind the token.** `/uploads/` is outside `/api/`. When photos are on GCS the URL redirects to a
  signed link that lasts an hour, so the consumer stores PDM's URL and never the redirect target.
- **Errors** use the calendar contract's shape, `{"error": {"code", "message"}}`:
  - **401 `unauthorized`**: the middleware answers in this shape for paths under `/api/v1/`, and keeps its present
    answer everywhere else.
  - **422 `invalid_range`**: `from` and `to` are validated by hand rather than by FastAPI, so a missing parameter
    gives this code too.
  - **404 `not_found`**: a catch-all `/api/v1/{rest:path}`.
  - **An empty result is not an error**: 200 with `"releases": []`.
- **For the Blast Planner team**: `docs/release-plan-api.md` sets out this contract in the same format as
  `marketing-calendar.md`.

## 7. UI (`frontend/src/pages/ReleasePlan.jsx`)

- **Entry**: a "Release Plan" card on Home, in the Indexes section beside Browse. The route is `/release-plan`
  (`App.jsx`). The season comes from `season.js`, like every other page. Guest sessions still get only Browse
  (`App.jsx`), so this page is for signed-in operators.
- **Top bar**: the sheet link (editable), a **Sync** button, and a line such as "Last synced 3 Dec 10:12 · 4 need
  checking", or the last error in red.
- **Body**: one block per release, in date order.
  - Each block has a header with the date ("Sat 9 Jan 2027", or a range), the tab name, the calendar names when
    there are any, and **TBD** / **Cancelled** badges.
  - Under the header is a grid of style cards. Each card shows the style photo, name and collection, and one chip per
    SY-AV colour with its name and photo; pointing at a chip shows that colour's photo in the frame, and a style with
    no SY colour says "Not on SY". A card is marked "Release 2" when the style is in slot
    2, and clicking it opens `/edit/:id`.
- **After the dated releases**: "No date yet" (for example `TBD-ESS NEW`), then "Needs checking" (collapsed), which
  lists the problems.
- **Language**: screens in English, like the rest of PDM.

## 8. Errors

| When | What happens |
|---|---|
| Neither `RELEASE_PLAN_CREDENTIALS` nor `GCS_CREDENTIALS` is set, or the file is missing | Sync answers 503 "Release plan credentials are not set up"; the old data is kept |
| Sheet not shared with the service account (Google 403/404) | Sync answers 502 "The sheet is not shared with <client_email from the key>"; `last_error` is set and the old data kept |
| Sheets API not enabled in the key's project (Google 403 `SERVICE_DISABLED`) | 502 "Enable the Google Sheets API in project <project_id>"; the old data is kept |
| Google times out or answers 5xx | 502 with Google's message; `last_error` is set and the old data kept |
| INDEX header is not `STYLE, RELEASE 1, RELEASE 2, …` | 422 "INDEX does not look like a release plan"; nothing is written |
| The calendar fails | The sync still succeeds, with a `calendar_unreachable` problem and the previous calendar fields kept |
| No source for the season | The GET returns `source: null` and the page asks for the sheet link |

## 9. Tests (`backend/tests/release_plan/`)

- **`build.py`**, against a fixture JSON copied from the real S27 sheet (the tab list and the INDEX rows):
  - name normalisation, including the `TBD FEB 6 - BL` and trailing-space cases
  - dates from titles: `JAN 16&17`, `MAY 29&30&31`, `FEB 20&21-SALE` (2027, not the 2020 in its row 4), and the year rule for a fall season
  - undated tabs, and `CXL` ignored
  - the 4 unmatched styles, `DARKEST INDIGO`, and `MARINA CREW MERCER`
  - calendar merge: a match, no match, several items on one date, and the calendar unreachable
- **`sheet.py` / `calendar.py`**: response parsing from recorded JSON. No network in tests.
- **`/api/v1/release-plan`**, with `store` stubbed: 401 shape, 422 on a missing, bad, reversed or too-wide range,
  the overlap rule, the absolute photo URLs, and the empty 200.

## 10. Setup the user does

1. Set `RELEASE_PLAN_CREDENTIALS=/app/credentials/pdm-photos.json` in `.env`, and enable the **Google Sheets API** in the `ppic-tools` project if it is not on already.
2. Share each season's release-plan sheet with `pdm-photos@ppic-tools.iam.gserviceaccount.com` (Viewer is enough).
3. Set `READ_TOKENS=blast-planner:<secret>` and give the whole entry to the Blast Planner team. Set `PUBLIC_URL`.
4. When the calendar is live:
   - Ask its owners for a second token, labelled `pdm`. Their proposal limits a token to one consumer.
   - Make sure the oauth2-proxy skip route covers PDM's calls as well.
   - Set `MARKETING_CALENDAR_URL` and `MARKETING_CALENDAR_TOKEN`.

## 11. Not in scope

- Choosing colours per release (D1). If the team wants it later, it is a `release_plan_colors` table and a picker.
- Reading the pictures on the release tabs.
- Writing to the sheet or the calendar.
- Scheduled sync. Sync is manual; `synced_at` tells the consumer how fresh the plan is.
- Fuzzy name matching. The four mismatches are corrected in the sheet or in PDM.
- Following a date moved only in the calendar. That shows up as `date_not_in_calendar` until the sheet is updated.
- `/uploads/` answering without a token. This already happens today and the API relies on it. It is noted here and
  not changed.

## 12. Working arrangement

- **Branch**: built on `feat/release-plan`, cut from `c6d808b`, the last app commit before the im2sf work, so it
  does not depend on `feat/sf-upload`. It is a worktree at `../im-matrix-master-app-release-plan`.
- **Remote**: pushed as `feat/release-plan-dev`, the same commits on top of `feat/dev-environment` (2026-12-03).
- **Migration number**: `0036`, after dev-environment's `0034_collection_sy` and `0035_style_name_sy`. It was
  `0034` on `feat/release-plan`.
- **Branch**: `feat/release-plan`, cut from `c6d808b`, the last app commit before the im2sf work, so it does not
  depend on `feat/sf-upload`. It is a worktree at `../im-matrix-master-app-release-plan`.
- **Remote**: local only; no push or PR until asked.
- **Migration number**: `0034`. If `feat/sf-upload` also adds a `0034`, the branch merged second renumbers its
  migration.
- **Dev stack**: the worktree's stack uses the same ports as the main checkout, so only one of the two runs at a
  time.
