# Salesforce upload in PDM — Plan C2: the `/api/sf` API

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PDM answers the Salesforce upload's API under `/api/sf`, for operators only: seasons, batches and their
card, the Step 1–4 tables with server-side filters, findings, downloads (never the stored IM), edits and the edit
log, and the jobs (IM upload, Process again, Retry dry-run, upload). An upload answers 403 `uploads_off` while
uploads are switched off.

**Architecture:** Spec `docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` §4.5, §5, §6 (layer 1), §8,
§9, §11. One router, `backend/app/routers/sf_upload.py`, with `require_operator` as a router dependency (so every
route has it), ported from the UPLOADS FALL dashboard (`dashboard/api/app.py`); its column filters
(`dashboard/api/filters.py`) move unchanged to `backend/app/sf_filters.py`. Reads go to the batch store through
`im2sf.batch`; writes are edits (through the engine) or jobs (`app/sf_jobs.py`, run by the worker of Plan C1).
**Requires Plan C1** (settings, error codes, `im2sf_jobs`, `sf_jobs`, `sf_sources`, the worker, the test fixtures); the decisions where the spec is open are listed there.

**Tech Stack:** FastAPI 0.115 (sync routes in the threadpool), pydantic 2.10, the im2sf engine, pytest 8.4 +
httpx 0.28.1 (TestClient), Docker Compose (dev).

**Rules for every task**
- Local only: branch `feat/sf-upload`, commits stay local, **no push**. Plain commit messages, **no Co-Authored-By
  lines**.
- **No Salesforce writes.** The upload route refuses first of all unless `IM2SF_UPLOADS_ENABLED` is true; tests that
  switch it on upload to the engine tests' fake org only, and a real login fails the test (conftest of Plan C1).
- Every `/api/sf/*` route needs an operator, reads included; a guest gets 403, no token 401. Who did something is
  recorded as `operator`.
- Engine messages and status words (Indonesian) pass through as they are; their English is the page's (Plan D).
- Do not modify anything under `/Users/webadmin/Dzawil/UPLOADS FALL` or `backend/im2sf/`.
- Commands run from `/Users/webadmin/Dzawil/im-matrix-master-app`. Tests:
  `docker compose exec -T backend python -m pytest tests -q`. The TestClient tests may print one
  `DeprecationWarning` from starlette's testclient (anyio's `BlockingPortal` alias); it is not ours.

## The old dashboard's routes, mapped (spec §5)

| UPLOADS FALL (`dashboard/api/app.py`) | PDM | Notes |
|---|---|---|
| `GET /api/me` | `GET /api/sf/me` | uploads on/off and the seasons with settings, instead of email/role |
| `GET /api/batches` | `GET /api/sf/{season}/batches` | + `source`, `im_name`, every upload attempt |
| `GET /api/batches/latest`, `GET /api/batches/{id}` | `GET /api/sf/{season}/batches/latest`, `/{id}` | `can_upload`, `can_upload_selected` (false while uploads are off), `source`, `im_name`, `products`, `dry_run_steps` |
| `GET …/rows`, `GET …/values`, `GET …/keys` | the same under `/api/sf/{season}/batches/{id}/` | no `part` (reps samples are Release 2) |
| `GET …/issues`, `GET …/skipped` | the same | `skipped` without `part` |
| `GET …/files/{name}` | the same | never `input - *` (the stored IM) |
| `GET …/edits`, `GET …/edits.xlsx`, `PUT …/edits`, `DELETE …/edits/{edit_id}` | the same | user is `operator` |
| `GET /api/edit-log` | `GET /api/sf/{season}/edit-log` | no user filter (everyone is `operator`) |
| `POST …/pilihan-preview` | `POST …/selected-preview` | without the samples/main split |
| `POST …/upload` `{part: utama\|pilihan\|sample, trial, collections, keys, confirm}` | `POST …/upload` `{part: main\|selected, keys, confirm}` → upload **job** | 403 `uploads_off` first; no `sample`, `collections`, `trial` (Release 2, H5) |
| `GET …/progress` | `GET /api/sf/jobs/{id}` | status, progress, error; a running upload adds the engine's `step` |
| `POST /api/batches/upload-im` | `POST /api/sf/{season}/im` → create **job** | ≤ `IM2SF_MAX_IM_MB`, 422 before anything is kept |
| `POST /api/batches/rebuild` | `POST /api/sf/{season}/rebuild` → rebuild **job** | |
| `GET /api/rebuild` | `GET /api/sf/{season}/jobs` | the season's jobs and the active one |
| — (CLI `python -m im2sf batch`) | `POST /api/sf/{season}/batches/{id}/retry-dry-run` → **job** | newest batch whose dry-run failed |
| `GET …/trial` | — | no sandbox trial in Release 1 (H5) |
| `GET …/sample-preview`, `GET /api/samples`, `POST /api/samples` | — | Release 2 (reps samples) |
| `/swatch/api/…` mount | `{season}` = `F27-SWATCH` | any season with `seasons/<season>.json`; swatch screens are Release 2 |

`{season}` is the season file's name (`F27`, `F27-SWATCH`); its batch folder is the file's `season` (`F27`,
`F27 SWATCH`).

## Files

| File | Responsibility |
|---|---|
| `backend/app/sf_filters.py` (create) | column filters and sort, ported unchanged from UPLOADS FALL |
| `backend/app/routers/sf_upload.py` (create) | the `/api/sf` router |
| `backend/app/main.py` (modify) | include the router |
| `backend/tests/sf_upload/conftest.py` (modify) | `operator` and `guest` test clients |
| `backend/tests/sf_upload/test_sf_filters.py` (create) | filters |
| `backend/tests/sf_upload/test_sf_api_batches.py` (create) | access for every route; seasons; batch list and card |
| `backend/tests/sf_upload/test_sf_api_rows.py` (create) | tables, filters, held products, findings, skipped |
| `backend/tests/sf_upload/test_sf_api_edits.py` (create) | edits (newest batch only), edit log, downloads |
| `backend/tests/sf_upload/test_sf_api_jobs.py` (create) | IM upload, rebuild, retry, job lifecycle, 409 job_running |
| `backend/tests/sf_upload/test_sf_api_upload.py` (create) | the hold's API layer, upload all, upload selected |

`sf_upload.py` is written in sections: Task 2 creates it (imports, helpers, the first routes) and Tasks 3–6 each
**append** a section to the end of the file.

---

### Task 0: Plan C1 is in

- [ ] **Step 1:** `docker compose exec -T backend python -m pytest tests -q` → `302 passed, 3 skipped`
- [ ] **Step 2:** `docker compose logs backend 2>&1 | grep "waiting for jobs"` → at least one line (the worker runs).

### Task 1: Column filters

**Files:** Create `backend/app/sf_filters.py`, `backend/tests/sf_upload/test_sf_filters.py`.

- [ ] **Step 1: Failing tests** — `backend/tests/sf_upload/test_sf_filters.py`:
```python
"""The column filters of the upload tables (ported from UPLOADS FALL dashboard/api/filters.py)."""
from app import sf_filters as F

ROWS = [{"NAME": "ALIANA", "P": 70}, {"NAME": "BOO", "P": 99.0}, {"NAME": None, "P": None}]


def test_rules_join_and_ticked_values():
    contains = {"NAME": {"rules": [{"condition": "contains", "term": "ali"}], "join": "and", "included": None}}
    assert F.apply(ROWS, contains) == [ROWS[0]]
    gt = {"P": {"rules": [{"condition": "gt", "term": "80"}, {"condition": "lt", "term": ""}], "join": "and"}}
    assert F.apply(ROWS, gt) == [ROWS[1]]   # the rule with an empty term is off
    either = {"NAME": {"rules": [{"condition": "equals", "term": "boo"}, {"condition": "starts", "term": "al"}],
                       "join": "or"}}
    assert F.apply(ROWS, either) == ROWS[:2]
    ticked = {"P": {"rules": [], "included": ["99"]}}
    assert F.apply(ROWS, ticked) == [ROWS[1]]   # 99.0 is ticked as 99
    assert F.apply(ROWS, ticked, skip="P") == ROWS   # a column's own tick list ignores its own filter


def test_parse_drops_what_is_not_a_filter():
    assert F.parse("") == {} and F.parse("not json") == {} and F.parse("[1]") == {}
    assert F.parse('{"A": {"rules": []}, "B": 3}') == {"A": {"rules": []}}


def test_sort_keeps_blanks_last():
    rows = [{"P": 5}, {"P": None}, {"P": 70}, {"P": 12}]
    assert [r["P"] for r in F.sort(rows, "P:desc", lambda c: "number")] == [70, 12, 5, None]
    assert [r["P"] for r in F.sort(rows, "P:asc", lambda c: "text")] == [12, 5, 70, None]   # as text
    assert F.sort(rows, "", lambda c: "text") == rows
    assert F.column_kind([1, 2.5, None, ""]) == "number" and F.column_kind([1, "a"]) == "text"
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_filters.py -q`
  → `1 error` (`ImportError: cannot import name 'sf_filters' from 'app'`).
- [ ] **Step 3: Implement** — `backend/app/sf_filters.py` (below the docstring, byte-identical to
  `UPLOADS FALL/IM_to_Salesforce/dashboard/api/filters.py`):
```python
"""Column filters for the Salesforce upload's tables (Sheets/Excel style).

Ported unchanged from UPLOADS FALL (dashboard/api/filters.py), so a filter means here what it meant there.
A filter per column: two conditions joined by and/or (a rule with an empty term is off), plus an
optional list of ticked values (`included`, None = everything). Applied on the server because the
tables are paged there.
"""
import json
import math

TEXT_CONDITIONS = ("contains", "not-contains", "starts", "ends", "equals")
NUMBER_CONDITIONS = ("gt", "gte", "lt", "lte", "eq", "neq")


def to_text(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def to_number(value):
    if isinstance(value, bool) or value is None:
        return math.nan
    if isinstance(value, (int, float)):
        return float(value) if math.isfinite(value) else math.nan
    cleaned = "".join(ch for ch in str(value) if ch in "0123456789.+-")
    try:
        return float(cleaned) if cleaned else math.nan
    except ValueError:
        return math.nan


def column_kind(values):
    """'number' when every filled cell is a number, else 'text'."""
    filled = [v for v in values if v is not None and v != ""]
    if filled and all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in filled):
        return "number"
    return "text"


def rule_matches(value, rule):
    condition, term = rule.get("condition", "contains"), str(rule.get("term", "")).strip()
    if condition in NUMBER_CONDITIONS:
        cell, number = to_number(value), to_number(term)
        if math.isnan(cell) or math.isnan(number):
            return False
        return {"gt": cell > number, "gte": cell >= number, "lt": cell < number, "lte": cell <= number,
                "eq": cell == number, "neq": cell != number}[condition]
    text, term = to_text(value).lower(), term.lower()
    return {"contains": term in text, "not-contains": term not in text, "starts": text.startswith(term),
            "ends": text.endswith(term), "equals": text == term}.get(condition, True)


def matches(value, flt):
    rules = [r for r in flt.get("rules", []) if str(r.get("term", "")).strip()]
    if rules:
        results = [rule_matches(value, r) for r in rules]
        if not (any(results) if flt.get("join") == "or" else all(results)):
            return False
    included = flt.get("included")
    return included is None or to_text(value) in set(included)


def parse(text):
    """The `filters` query parameter: JSON {column: filter}; bad input means no filter."""
    if not text:
        return {}
    try:
        data = json.loads(text)
    except ValueError:
        return {}
    return {k: v for k, v in data.items() if isinstance(v, dict)} if isinstance(data, dict) else {}


def apply(items, filters, skip=None):
    """Rows that pass every column filter (except `skip`, used to list one column's own values)."""
    active = {c: f for c, f in filters.items() if c != skip}
    return [row for row in items if all(matches(row.get(c), f) for c, f in active.items())]


def sort(items, spec, kind_of):
    """spec "COLUMN:asc|desc"; blanks stay at the end either way, like a spreadsheet."""
    if not spec or ":" not in spec:
        return items
    column, direction = spec.rsplit(":", 1)
    kind = kind_of(column)
    filled = [r for r in items if r.get(column) not in (None, "")]
    blank = [r for r in items if r.get(column) in (None, "")]
    if kind == "number":
        key = lambda r: to_number(r.get(column)) if not math.isnan(to_number(r.get(column))) else math.inf  # noqa: E731
    else:
        key = lambda r: to_text(r.get(column)).lower()  # noqa: E731
    return sorted(filled, key=key, reverse=direction == "desc") + blank
```
  Check it: `diff <(tail -n +8 backend/app/sf_filters.py) <(tail -n +7 "/Users/webadmin/Dzawil/UPLOADS FALL/IM_to_Salesforce/dashboard/api/filters.py")` → no output.
- [ ] **Step 4:** the same pytest command → `3 passed`
- [ ] **Step 5:** `git add backend/app/sf_filters.py backend/tests/sf_upload/test_sf_filters.py && git commit -m "feat(sf-upload): the upload tables' column filters, ported from UPLOADS FALL"`

### Task 2: The router — access, seasons, batches, the batch card

**Files:** Create `backend/app/routers/sf_upload.py`, `backend/tests/sf_upload/test_sf_api_batches.py`; Modify
`backend/app/main.py`, `backend/tests/sf_upload/conftest.py`.

- [ ] **Step 1: Test clients** — append to `backend/tests/sf_upload/conftest.py`:
```python


def bearer(role):
    from app import auth
    return {"Authorization": f"Bearer {auth.issue(role)['token']}"}


@pytest.fixture
def operator():
    """PDM's API as an operator. No lifespan: the pool is the scratch one, already open."""
    from fastapi.testclient import TestClient

    from app import auth
    from app.main import app
    return TestClient(app, headers=bearer(auth.OPERATOR))


@pytest.fixture
def guest():
    from fastapi.testclient import TestClient

    from app import auth
    from app.main import app
    return TestClient(app, headers=bearer(auth.GUEST))
```
- [ ] **Step 2: Failing tests** — `backend/tests/sf_upload/test_sf_api_batches.py`. The access test walks every
  route of the router, so it grows with each later task and proves each new route is operator-only:
```python
"""/api/sf: who may use it (spec §4.5, §8), the seasons, the batch list and the batch card (§5)."""
import pytest
from fastapi.testclient import TestClient

from im2sf import batch as B

from app.auth import require_operator
from app.main import app
from app.routers import sf_upload

FILL = {"season": "F27", "batch_id": "2026-01-02_100000", "job_id": "1", "edit_id": "e1",
        "name": "laporan_validasi.xlsx"}


def every_route():
    for route in sf_upload.router.routes:
        path = route.path
        for key, value in FILL.items():
            path = path.replace("{" + key + ":path}", value).replace("{" + key + "}", value)
        for method in sorted(route.methods):
            yield method, path


def test_every_route_depends_on_require_operator():
    assert len(sf_upload.router.routes) > 0
    for route in sf_upload.router.routes:
        assert any(d.dependency is require_operator for d in route.dependencies), route.path


@pytest.mark.parametrize("method,path", sorted(every_route()))
def test_without_a_token_401_and_for_a_guest_403(method, path, guest):
    assert TestClient(app).request(method, path).status_code == 401
    r = guest.request(method, path)
    assert r.status_code == 403 and "error" in r.json()


def test_me_says_uploads_are_off_and_which_seasons_have_settings(store, operator, monkeypatch):
    assert operator.get("/api/sf/me").json() == {
        "uploads_enabled": False, "seasons": [{"season": "F27", "name": "F27", "kind": "product", "wip": False}]}
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    assert operator.get("/api/sf/me").json()["uploads_enabled"] is True


def test_a_season_without_settings(store, operator):
    r = operator.get("/api/sf/S28/batches")
    assert r.status_code == 404 and r.json() == {"error": "No upload settings for S28 yet"}


def test_no_batch_yet(store, operator):
    assert operator.get("/api/sf/F27/batches").json() == {"batches": [], "upload_running": False}
    assert operator.get("/api/sf/F27/batches/latest").status_code == 404


def test_batches_newest_first_and_an_older_open_one_is_outdated(store, operator, make_batch):
    old, new = make_batch(0), make_batch(1)
    listed = operator.get("/api/sf/F27/batches").json()
    assert [(b["id"], b["status"]) for b in listed["batches"]] == [(new.name, B.SIAP), (old.name, B.USANG)]
    first = listed["batches"][0]
    assert (first["created_by"], first["source"], first["im_name"]) == ("operator", "im", "F27 IM.xlsx")
    assert first["attempts"] == [] and listed["upload_running"] is False


def test_the_batch_card(store, operator, make_batch):
    old, new = make_batch(0), make_batch(1)
    card = operator.get("/api/sf/F27/batches/latest").json()
    assert (card["id"], card["status"], card["is_latest"]) == (new.name, B.SIAP, True)
    assert (card["source"], card["im_name"], card["products"], card["edits"]) == ("im", "F27 IM.xlsx", 16, 0)
    assert card["dry_run"]["insert"] == 16 and card["dry_run_steps"]
    assert card["can_edit"] and not card["can_upload"] and not card["can_upload_selected"]   # uploads are off
    older = operator.get(f"/api/sf/F27/batches/{old.name}").json()
    assert older["status"] == B.USANG and not older["can_edit"]
    assert operator.get("/api/sf/F27/batches/2026-01-02_235959").status_code == 404
    assert operator.get("/api/sf/F27/batches/nope").status_code == 404


def test_with_uploads_on_the_newest_ready_batch_can_be_uploaded(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)
    card = operator.get(f"/api/sf/F27/batches/{d.name}").json()
    assert card["can_upload"] and card["can_upload_selected"] and card["uploads_enabled"]
```
- [ ] **Step 3:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_batches.py -q`
  → `1 error` (`ImportError: cannot import name 'sf_upload' from 'app.routers'`).
- [ ] **Step 4: Implement** — create `backend/app/routers/sf_upload.py` (Tasks 3–6 append to its end):
```python
"""The Salesforce upload, per season (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §5).

The UPLOADS FALL dashboard's API (dashboard/api/app.py) rewritten as a PDM router. It reads the batch store
(<IM2SF_DATA_DIR>/<season>/, the engine's files), saves edits through the engine, and queues jobs. It never builds,
dry-runs or uploads itself: those are jobs (app/sf_jobs.py), answered at once with 202 and run by the worker
(app/im2sf_worker.py).

Every route needs an operator, reads included (prices and costs): a guest gets 403, not 401, so PDM's client does
not sign them out (it clears the session on any 401). PDM has no accounts, so the engine's user fields get the
word "operator".

The upload hold, layer 1 (spec §6): POST …/upload answers 403 uploads_off unless IM2SF_UPLOADS_ENABLED is true,
read on every call (im2sf.hold), before anything else. The worker (layer 2) and the engine (layer 3) refuse on
their own.

Engine messages (BatchError, EditError) and status words pass through as the engine wrote them; their English is
the page's (spec §7, Plan D). Routes are plain `def`: the engine blocks on file locks, so they run in FastAPI's
threadpool.
"""
import io
import re
import shutil
import threading
import uuid
from collections import OrderedDict
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel

from im2sf import batch as B
from im2sf import hold
from im2sf.edits import NOT_EDITABLE, EditError, apply_edits, field_column, index_products
from im2sf.season import SeasonError, load_season, seasons_dir
from im2sf.upload import py

from .. import sf_filters as F
from .. import sf_jobs, sf_sources
from ..auth import require_operator
from ..settings import settings

router = APIRouter(prefix="/api/sf", tags=["salesforce upload"], dependencies=[Depends(require_operator)])

STEPS = ("step1", "step2", "step3", "step4")
STORED_PREFIX = "input - "   # the engine keeps the IM in the batch as "input - <name>"
SEASON_NAME = re.compile(r"[A-Z0-9][A-Z0-9-]*")
BATCH_NAME = re.compile(r"\d{4}-\d{2}-\d{2}_\d{6}")
LINKED_CELLS = {
    "price": [("step2", "UnitPrice"), ("step3", "UnitPrice"), ("step4", "KUGO2P__STANDARDPRICE__C")],
    "status": [("step1", "DESCRIPTION"), ("step1", "SHOPIFY__C")],
    "name": [(s, "NAME") for s in STEPS],
}
# The UPLOAD column of the tables: the last upload of each product (status_produk.json).
UPLOAD_COLUMN = "UPLOAD"
UPLOAD_LABEL = {"diupload": "sudah", "gagal": "gagal", "dilewati": "dilewati", "terputus": "terputus"}
UPLOADS_OFF = {"error": sf_jobs.UPLOADS_OFF, "code": "uploads_off"}
JOB_RUNNING = {"error": sf_jobs.JOB_RUNNING, "code": "job_running"}
CACHE_SIZE = 32

_cache = OrderedDict()   # (batch folder, kind) -> (stamp, value)
_cache_lock = threading.Lock()


def season_of(season):
    """The season's upload settings (seasons/<season>.json), or 404."""
    if not SEASON_NAME.fullmatch(season) or not (seasons_dir() / f"{season}.json").is_file():
        raise HTTPException(404, f"No upload settings for {season} yet")
    try:
        return load_season(season)
    except SeasonError as exc:
        raise HTTPException(422, str(exc)) from None


def root_of(season):
    """The season's folder in the batch store, e.g. /app/data/im2sf/F27."""
    return Path(settings.im2sf_data_dir) / season_of(season).season


def batch_dir(season, batch_id):
    d = root_of(season) / batch_id
    if not BATCH_NAME.fullmatch(batch_id) or not (d / "batch.json").is_file():
        raise HTTPException(404, f"No batch {batch_id}")
    return d


def cached(d, kind, stamp_files, compute):
    """compute(), kept until one of stamp_files changes; the least recently used entries go first."""
    stamp = tuple(f.stat().st_mtime_ns if f.exists() else 0 for f in stamp_files)
    key = (str(d), kind)
    with _cache_lock:
        hit = _cache.get(key)
        if hit and hit[0] == stamp:
            _cache.move_to_end(key)
            return hit[1]
    value = compute()
    with _cache_lock:
        _cache[key] = (stamp, value)
        _cache.move_to_end(key)
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return value


def clean(value):
    value = py(value)
    return value.isoformat() if hasattr(value, "isoformat") else value


def page_of(items, page, size):
    size = max(1, min(int(size), 500))
    page = max(1, int(page))
    return {"total": len(items), "page": page, "size": size, "items": items[(page - 1) * size: page * size]}


def im_name(meta):
    """The name of the IM a batch was built from, as it was uploaded."""
    return (meta.get("input_file") or "").removeprefix(STORED_PREFIX) or None


def attempts(meta):
    """Every upload attempt of a batch, oldest first: all products (upload_<n>/), selected (upload_pilihan_<n>/)."""
    chosen = B.pilihan_record(meta)
    records = (("main", [*(meta.get("upload_history") or []), meta.get("upload") or {}]),
               ("selected", [*(chosen.get("history") or []), chosen.get("upload") or {}]))
    out = [{"part": part, **{k: a.get(k) for k in ("attempt", "files", "by", "started_at", "finished_at", "step",
                                                   "failed", "error", "sent")}}
           for part, found in records for a in found if a]
    return sorted(out, key=lambda a: a["started_at"] or "")


def dry_run_steps(d):
    """The dry-run's counts per step and action (its log's Ringkasan sheet)."""
    path = d / "dryrun_upload_log.xlsx"

    def compute():
        if not path.exists():
            return []
        df = pd.read_excel(path, sheet_name="Ringkasan")
        return [{k: clean(v) for k, v in r.items()} for r in df.to_dict("records")]
    return cached(d, "dry-run-steps", [path], compute)


def products_of(d):
    """The batch's collections and how many products it has."""
    def compute():
        templates = B.load_templates(d)
        return {"collections": list(templates), "products": B.count_products(templates)}
    return cached(d, "products", [d / "templates.pkl"], compute)


# ---- who, which seasons -----------------------------------------------------------------------------------------

@router.get("/me")
def me():
    """Whether uploads are on (spec §6), and the seasons that have upload settings (seasons/<season>.json)."""
    seasons = []
    for path in sorted(seasons_dir().glob("*.json")):
        try:
            s = load_season(path)
        except SeasonError as exc:
            seasons.append({"season": path.stem, "error": str(exc)})
            continue
        seasons.append({"season": path.stem, "name": s.season, "kind": s.kind, "wip": s.wip})
    return {"uploads_enabled": hold.uploads_enabled(), "seasons": seasons}


# ---- batches ----------------------------------------------------------------------------------------------------

@router.get("/{season}/batches")
def batches(season: str):
    """The season's batches, newest first; an open batch that is not the newest is usang (Outdated)."""
    root = root_of(season)
    out = []
    for b in B.list_batches(root):
        out.append({"id": b["id"], "status": b["status"], "created_at": b.get("created_at"),
                    "created_by": b.get("created_by"), "target": b.get("target"),
                    "source": b.get("source", sf_sources.IM), "im_name": im_name(b), "dry_run": b.get("dry_run"),
                    "blocking": b.get("blocking"), "error": b.get("error"), "attempts": attempts(b)})
    return {"batches": out, "upload_running": B.upload_running(root)}


@router.get("/{season}/batches/latest")
def latest(season: str):
    d = B.latest_batch(root_of(season))
    if d is None:
        raise HTTPException(404, "No batch yet: upload an IM")
    return detail(season, d.name)


@router.get("/{season}/batches/{batch_id}")
def detail(season: str, batch_id: str):
    """The batch card: the engine's batch.json, plus what the page decides on."""
    s = season_of(season)
    d = batch_dir(season, batch_id)
    meta = B.read_meta(d)
    is_latest = B.is_latest(d)
    status = B.effective_status(d, meta, B.latest_batch(d.parent))
    dry_run_clean = (not meta.get("error") and not meta.get("dry_run_failed")
                     and "PRICEBOOK" not in (meta.get("blocking") or []))
    on = hold.uploads_enabled()
    return {**meta, **products_of(d), "id": d.name, "status": status, "is_latest": is_latest,
            "source": meta.get("source", sf_sources.IM), "im_name": im_name(meta), "kind": s.kind, "wip": s.wip,
            "edits": len(B.load_edits(d)), "dry_run_steps": dry_run_steps(d), "attempts": attempts(meta),
            "uploads_enabled": on,
            "can_edit": is_latest and status in B.EDITABLE,
            "can_upload": on and is_latest and status in B.UPLOADABLE and not s.wip,
            "can_upload_selected": on and is_latest and not s.wip and B.running_part(meta) is None and dry_run_clean,
            "upload_running": B.upload_running(d.parent),
            "not_in_im": B.edits_not_in_im(d.parent) if is_latest else []}
```
  and in `backend/app/main.py` the router import and its registration:
```python
from .routers import checklist, colors, matrix, meta, reports, sales, sf_upload, styles, uploads
```
```python
app.include_router(uploads.router)
app.include_router(sf_upload.router)
```
  (Imports such as `io`, `shutil`, `uuid`, `File`, `UploadFile`, `FileResponse`, `StreamingResponse`, `BaseModel`,
  `Any`, `NOT_EDITABLE`, `EditError`, `apply_edits`, `field_column`, `index_products`, `F` are used by the sections
  Tasks 3–6 append.)
- [ ] **Step 5:** the same pytest command → `11 passed` (the access test covers the 4 routes there are so far).
- [ ] **Step 6:** `git add backend/app/routers/sf_upload.py backend/app/main.py backend/tests/sf_upload/conftest.py backend/tests/sf_upload/test_sf_api_batches.py && git commit -m "feat(sf-upload): /api/sf for operators only: seasons, batches, the batch card"`

### Task 3: The Step 1–4 tables, findings, skipped rows

**Files:** Modify `backend/app/routers/sf_upload.py` (append); Test `backend/tests/sf_upload/test_sf_api_rows.py`.

- [ ] **Step 1: Failing tests** — `backend/tests/sf_upload/test_sf_api_rows.py`:
```python
"""/api/sf: the Step 1–4 tables, their filters, findings and skipped rows (spec §5)."""
import json

import pandas as pd
from test_build import product, sample_rows, status, write_im


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def held_batch(store, make_batch):
    """The synthetic IM plus one bad product (ALIANA CARDI COTTON BLACK X/S twice, two prices): a held batch."""
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "X/S", "BLACK", number=105, price=99),
                status("ALIANA CARDI COTTON", "X/S", "BOTH WHS", number=105)]
    im = store.tmp / "held IM.xlsx"
    write_im(im, rows)
    return make_batch(0, im=im)


def test_rows_paging_search_and_editable_columns(store, operator, make_batch):
    d = make_batch(0)
    page = operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 5}).json()
    assert (page["total"], page["size"], len(page["items"])) == (16, 5, 5)
    assert page["columns"][0] == "UPLOAD" and {r["UPLOAD"] for r in page["items"]} == {"belum"}
    assert "SKU__C" not in page["editable"] and "NAME" in page["editable"] and "UPLOAD" not in page["editable"]
    found = operator.get(f"{url(d)}/rows", params={"step": "step1", "q": "aliana"}).json()
    assert found["total"] and all("ALIANA" in r["NAME"] for r in found["items"])
    assert operator.get(f"{url(d)}/rows", params={"size": 5000}).json()["size"] == 500
    assert operator.get(f"{url(d)}/rows", params={"step": "step9"}).status_code == 422


def test_column_filters_sort_and_value_lists(store, operator, make_batch):
    d = make_batch(0)
    everything = operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 500}).json()
    flt = {"NAME": {"rules": [{"condition": "contains", "term": "aliana"}], "join": "and", "included": None}}
    some = operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 500, "filters": json.dumps(flt)}).json()
    assert 0 < some["total"] < everything["total"] and all("ALIANA" in r["NAME"] for r in some["items"])
    one = some["items"][0]["NAME"]
    ticked = {"NAME": {"rules": [], "join": "and", "included": [one]}}
    assert operator.get(f"{url(d)}/rows", params={"filters": json.dumps(ticked)}).json()["total"] == 1
    prices = operator.get(f"{url(d)}/rows", params={"step": "step2", "size": 500, "sort": "UnitPrice:desc"}).json()
    assert prices["kinds"]["UnitPrice"] == "number"
    assert [r["UnitPrice"] for r in prices["items"]] == sorted((r["UnitPrice"] for r in prices["items"]), reverse=True)
    own = operator.get(f"{url(d)}/values", params={"column": "NAME", "filters": json.dumps(flt)}).json()
    assert one in own["values"] and own["values"] == own["universe"]   # a tick list ignores its own filter
    other = operator.get(f"{url(d)}/values", params={"column": "_collection", "filters": json.dumps(flt)}).json()
    assert (other["values"], other["universe"]) == (["ESSENTIALS"], ["ESSENTIALS", "FALL"])


def test_held_products_are_marked_and_left_out_of_select_all(store, operator, make_batch):
    d = held_batch(store, make_batch)
    page = operator.get(f"{url(d)}/rows", params={"size": 500}).json()
    assert {r["NAME"] for r in page["items"] if r["_held"]} == {"ALIANA CARDI COTTON-BLACK-X/S"}
    found = operator.get(f"{url(d)}/keys", params={"q": "aliana"}).json()
    names = {r["_key"]: r["NAME"] for r in
             operator.get(f"{url(d)}/rows", params={"q": "aliana", "size": 500}).json()["items"]}
    assert found["held"] == 1
    assert set(found["keys"]) == {k for k, n in names.items() if n != "ALIANA CARDI COTTON-BLACK-X/S"}
    step3 = operator.get(f"{url(d)}/keys", params={"step": "step3", "q": "aliana"}).json()
    assert sorted(step3["keys"]) == sorted(found["keys"])   # a product is listed once, whatever its rows


def test_findings_link_to_their_product_and_narrow_to_one_code(store, operator, make_batch):
    d = held_batch(store, make_batch)
    everything = operator.get(f"{url(d)}/issues", params={"size": 500}).json()
    blocking = [i for i in everything["items"] if i["JENIS"] == "BERAT" and i["NAME"]]
    assert blocking and blocking[0]["_key"]
    code = blocking[0]["KODE"]
    some = operator.get(f"{url(d)}/issues", params={"size": 500, "code": code}).json()
    assert {i["KODE"] for i in some["items"]} == {code} and some["counts"] == everything["counts"]
    flt = {"_key": {"rules": [], "join": "and", "included": [blocking[0]["_key"]]}}
    rows = operator.get(f"{url(d)}/rows", params={"filters": json.dumps(flt)}).json()["items"]
    assert [r["NAME"] for r in rows] == [blocking[0]["NAME"]]


def test_skipped_rows_of_the_dry_run(store, operator, make_batch):
    d = make_batch(0)
    log = pd.DataFrame([{"STEP": "1 Product2", "COLLECTION": "FALL", "KUNCI": "A | F", "AKSI": "dilewati (sama)"},
                        {"STEP": "1 Product2", "COLLECTION": "FALL", "KUNCI": "C | F", "AKSI": "akan insert"}])
    with pd.ExcelWriter(d / "dryrun_upload_log.xlsx") as writer:
        log.to_excel(writer, sheet_name="Log", index=False)
    skipped = operator.get(f"{url(d)}/skipped").json()
    assert skipped["total"] == 1 and skipped["items"][0]["KUNCI"] == "A | F"
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_rows.py -q` → `5 failed`
  (the routes answer 404).
- [ ] **Step 3: Implement** — append to `backend/app/routers/sf_upload.py`:
```python


# ---- the Step 1–4 tables ----------------------------------------------------------------------------------------

def check_step(step):
    if step not in STEPS:
        raise HTTPException(422, "step must be step1, step2, step3 or step4")


def view(d):
    """The batch's templates with its edits applied, the product key of every row, and the edited cells."""
    def compute():
        meta = B.read_meta(d)
        edits = B.load_edits(d)
        templates = B.load_templates(d)
        if edits:
            templates = apply_edits(templates, edits, B.batch_season(d, meta))
        keys = {}   # (collection, step, row label) -> key
        for key, p in index_products(templates).items():
            c = p["collection"]
            keys[(c, "step1", p["step1"])] = key
            for s in ("step2", "step4"):
                for label in p[s]:
                    keys[(c, s, label)] = key
            for label, _ in p["step3"]:
                keys[(c, "step3", label)] = key
        marks = {}   # (key, step, column, pricebook or None) -> edit
        for e in edits:
            for step, column in LINKED_CELLS.get(e["field"]) or [field_column(e["field"])]:
                book = e["pricebook"] if step == "step3" and e["field"] not in LINKED_CELLS else None
                marks[(e["key"], step, column, book)] = e
        return templates, keys, marks
    return cached(d, "view", [d / "templates.pkl", d / "edits.json"], compute)


def step_rows(d, step):
    """Every row of one step (edits applied), with its product key and edited cells."""
    def compute():
        templates, keys, marks = view(d)
        columns, items = [], []
        for c, steps in templates.items():
            df = steps[step]
            columns = list(df.columns)
            for label, rec in zip(df.index, df.to_dict("records")):
                key = keys.get((c, step, label))
                book = rec.get("PRICEBOOK2ID") if step == "step3" else None
                cell_edits = {}
                if key:
                    for col in columns:
                        e = marks.get((key, step, col, None)) or marks.get((key, step, col, book))
                        if e:
                            cell_edits[col] = e
                items.append({"_collection": c, "_key": key, "_pricebook": book, "_edits": cell_edits,
                              **{k: clean(v) for k, v in rec.items()}})
        kinds = {col: F.column_kind([r.get(col) for r in items]) for col in ["_collection", *columns]}
        return columns, items, kinds
    return cached(d, f"rows-{step}", [d / "templates.pkl", d / "edits.json"], compute)


def held_of(d):
    """Keys of the products with a blocking (BERAT) finding; None: all of them (a finding not tied to a product)."""
    def compute():
        try:
            return B.held_keys(d)
        except ValueError:
            return None
    return cached(d, "held", [d / "templates.pkl", d / "laporan_validasi.xlsx"], compute)


def upload_statuses(d):
    return cached(d, "upload-statuses", [d / B.PRODUCT_STATUS_FILE], lambda: B.product_statuses(d))


def selected_rows(d, step, q, edited, filters, skip=None):
    """The rows a search and the column filters leave, each with UPLOAD (the last upload of its product),
    ``_upload`` (that upload's record) and ``_held`` (its product has a blocking finding)."""
    columns, items, kinds = step_rows(d, step)
    held, statuses = held_of(d), upload_statuses(d)
    items = [{**r, UPLOAD_COLUMN: UPLOAD_LABEL.get((statuses.get(r["_key"]) or {}).get("status"), "belum"),
              "_upload": statuses.get(r["_key"]), "_held": held is None or r["_key"] in held} for r in items]
    columns, kinds = [UPLOAD_COLUMN, *columns], {**kinds, UPLOAD_COLUMN: "text"}
    if edited:
        items = [r for r in items if r["_edits"]]
    needle = q.strip().lower()
    if needle:
        items = [r for r in items if any(needle in str(v).lower() for k, v in r.items()
                                         if not k.startswith("_") or k == "_collection")]
    return columns, F.apply(items, filters, skip=skip), kinds


@router.get("/{season}/batches/{batch_id}/rows")
def rows(season: str, batch_id: str, step: str = "step1", q: str = "", edited: bool = False, filters: str = "",
         sort: str = "", page: int = 1, size: int = 50):
    check_step(step)
    d = batch_dir(season, batch_id)
    columns, items, kinds = selected_rows(d, step, q, edited, F.parse(filters))
    items = F.sort(items, sort, lambda col: kinds.get(col, "text"))
    editable = [col for col in columns if col not in NOT_EDITABLE and col != UPLOAD_COLUMN]
    return {"columns": columns, "editable": editable, "kinds": kinds, **page_of(items, page, size)}


@router.get("/{season}/batches/{batch_id}/values")
def values(season: str, batch_id: str, column: str, step: str = "step1", q: str = "", edited: bool = False,
           filters: str = ""):
    """A column's values for its filter's tick list: under the other filters, and all of them."""
    check_step(step)
    d = batch_dir(season, batch_id)
    _, all_items, kinds = selected_rows(d, step, "", False, {})
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters), skip=column)
    kind = kinds.get(column, "text")

    def distinct(found):
        seen = {F.to_text(r.get(column)): r.get(column) for r in found}
        order = sorted(seen, key=(lambda t: (F.to_number(seen[t]) if seen[t] not in (None, "") else float("inf")))
                       if kind == "number" else (lambda t: (t == "", t.lower())))
        return order[:2000]
    return {"values": distinct(items), "universe": distinct(all_items), "kind": kind}


@router.get("/{season}/batches/{batch_id}/keys")
def keys(season: str, batch_id: str, step: str = "step1", q: str = "", edited: bool = False, filters: str = ""):
    """The products of the rows a search and the filters show ("Select all filtered"): their keys, the held ones
    left out and counted."""
    check_step(step)
    d = batch_dir(season, batch_id)
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters))
    found = {r["_key"]: r["_held"] for r in items if r["_key"]}
    return {"keys": [k for k, held in found.items() if not held], "held": sum(found.values())}


@router.get("/{season}/batches/{batch_id}/issues")
def issues(season: str, batch_id: str, level: str = "", code: str = "", q: str = "", page: int = 1,
           size: int = 50):
    """The build's findings (laporan_validasi.xlsx), each with its product's key, and counts per level and code
    (always of every finding)."""
    d = batch_dir(season, batch_id)
    path = d / "laporan_validasi.xlsx"
    df = cached(d, "issues", [path],
                lambda: pd.read_excel(path, sheet_name="Masalah") if path.exists() else pd.DataFrame())
    product_keys = cached(d, "issue-keys", [d / "templates.pkl"], lambda: {
        (c, name): f"{sku} | {family}"
        for c, steps in B.load_templates(d).items()
        for sku, family, name in zip(steps["step1"]["SKU__C"], steps["step1"]["FAMILY"], steps["step1"]["NAME"])})
    items = [{k: clean(v) for k, v in r.items()} for r in df.to_dict("records")]
    for r in items:
        r["_key"] = product_keys.get((r.get("COLLECTION"), r.get("NAME")))
    if level:
        items = [r for r in items if r.get("JENIS") == level]
    if code:
        items = [r for r in items if r.get("KODE") == code]
    if q:
        items = [r for r in items if q.lower() in " ".join(str(v) for v in r.values()).lower()]
    counts = {}
    for r in df.to_dict("records"):
        counts.setdefault(r["JENIS"], {}).setdefault(r["KODE"], 0)
        counts[r["JENIS"]][r["KODE"]] += 1
    return {**page_of(items, page, size), "counts": counts}


@router.get("/{season}/batches/{batch_id}/skipped")
def skipped(season: str, batch_id: str, q: str = "", page: int = 1, size: int = 50):
    """The dry-run's skipped rows (dilewati …)."""
    d = batch_dir(season, batch_id)
    path = d / "dryrun_upload_log.xlsx"
    log = cached(d, "skipped", [path],
                 lambda: pd.read_excel(path, sheet_name="Log") if path.exists() else pd.DataFrame())
    if log.empty:
        return page_of([], page, size)
    found = log[log["AKSI"].astype(str).str.startswith("dilewati")]
    items = [{k: clean(v) for k, v in r.items()} for r in found.to_dict("records")]
    if q:
        items = [r for r in items if q.lower() in str(r.get("KUNCI", "")).lower()]
    return page_of(items, page, size)
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_batches.py tests/sf_upload/test_sf_api_rows.py -q`
  → `21 passed` (16 + 5; the access test now covers 9 routes).
- [ ] **Step 5:** `git add backend/app/routers/sf_upload.py backend/tests/sf_upload/test_sf_api_rows.py && git commit -m "feat(sf-upload): Step 1-4 tables with server-side filters, findings, skipped rows"`

### Task 4: Downloads, edits, the edit log

**Files:** Modify `backend/app/routers/sf_upload.py` (append); Test `backend/tests/sf_upload/test_sf_api_edits.py`.

- [ ] **Step 1: Failing tests** — `backend/tests/sf_upload/test_sf_api_edits.py`:
```python
"""/api/sf: edits on the newest batch only, the edit log, and downloads that never serve the IM (spec §5, §11)."""
from im2sf import batch as B


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def first_key(operator, d):
    return operator.get(f"{url(d)}/rows", params={"step": "step1", "size": 1}).json()["items"][0]["_key"]


def test_an_edit_shows_on_every_linked_cell_is_made_by_operator_and_can_be_reverted(store, operator, make_batch):
    d = make_batch(0)
    key = first_key(operator, d)
    r = operator.put(f"{url(d)}/edits", json={"step": "step2", "column": "UnitPrice", "key": key, "value": 65})
    assert r.status_code == 200 and r.json()["edit"]["by"] == "operator"
    edit_id = r.json()["edit"]["id"]
    step3 = operator.get(f"{url(d)}/rows", params={"step": "step3", "edited": True}).json()["items"]
    assert step3 and all(row["UnitPrice"] == 65 and "UnitPrice" in row["_edits"] for row in step3)
    bad = operator.put(f"{url(d)}/edits", json={"step": "step1", "column": "SKU__C", "key": key, "value": "X"})
    assert bad.status_code == 422 and bad.json()["error"]
    assert operator.get(f"{url(d)}/edits").json()["edits"][0]["id"] == edit_id
    assert operator.delete(f"{url(d)}/edits/{edit_id}").status_code == 200
    assert operator.get(f"{url(d)}/edits").json()["edits"] == []
    log = operator.get("/api/sf/F27/edit-log").json()["items"]
    assert [(e["action"], e["by"]) for e in log] == [("batal", "operator"), ("simpan", "operator")]
    assert operator.get("/api/sf/F27/edit-log", params={"sku": key.split(" | ")[0]}).json()["total"] == 2


def test_only_the_newest_batch_can_be_edited(store, operator, make_batch):
    old, new = make_batch(0), make_batch(1)
    body = {"step": "step1", "column": "NAME", "key": first_key(operator, old), "value": "A NEW NAME"}
    r = operator.put(f"{url(old)}/edits", json=body)
    assert r.status_code == 409 and "terbaru" in r.json()["error"]
    assert operator.put(f"{url(new)}/edits", json=body).status_code == 200


def test_downloads_serve_the_batch_files_and_never_the_stored_im(store, operator, make_batch):
    d = make_batch(0)
    report = operator.get(f"{url(d)}/files/laporan_validasi.xlsx")
    assert report.status_code == 200 and report.content[:4] == b"PK\x03\x04"
    step1 = next((d / "Step_1").glob("*.xlsx")).name
    assert operator.get(f"{url(d)}/files/Step_1/{step1}").status_code == 200
    assert operator.get(f"{url(d)}/edits.xlsx").content[:4] == b"PK\x03\x04"
    stored = B.read_meta(d)["input_file"]
    assert (d / stored).is_file()                                          # the IM is kept in the batch …
    assert operator.get(f"{url(d)}/files/{stored}").status_code == 404     # … and never served
    assert operator.get(f"{url(d)}/files/batch.json").status_code == 404
    assert operator.get(f"{url(d)}/files/missing.xlsx").status_code == 404
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_edits.py -q` → `3 failed`
- [ ] **Step 3: Implement** — append to `backend/app/routers/sf_upload.py`:
```python


# ---- downloads and edits ----------------------------------------------------------------------------------------

class EditIn(BaseModel):
    step: str
    column: str
    key: str
    value: Any = None
    pricebook: str | None = None


def engine_error(exc):
    """A refusal of the engine: 409 for the state of the batch, 422 for the value sent."""
    return HTTPException(409 if isinstance(exc, B.BatchError) else 422, str(exc))


@router.get("/{season}/batches/{batch_id}/files/{name:path}")
def files(season: str, batch_id: str, name: str):
    """An xlsx of the batch: the validation report, a Step file, a dry-run or upload log. Never the stored IM."""
    d = batch_dir(season, batch_id)
    path = (d / name).resolve()
    if (not path.is_relative_to(d.resolve()) or path.suffix.lower() != ".xlsx" or not path.is_file()
            or path.name.lower().startswith(STORED_PREFIX)):
        raise HTTPException(404, "No such file")
    return FileResponse(path, filename=f"{batch_id} {path.name}")


@router.get("/{season}/batches/{batch_id}/edits")
def edits(season: str, batch_id: str):
    d = batch_dir(season, batch_id)
    return {"edits": B.load_edits(d), "log": B.read_edit_log(d.parent, batch=batch_id)}


@router.get("/{season}/batches/{batch_id}/edits.xlsx")
def edits_xlsx(season: str, batch_id: str):
    """The batch's edits (sheet Edit) and their log (sheet Log)."""
    d = batch_dir(season, batch_id)
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        pd.DataFrame(B.load_edits(d), columns=["id", "key", "field", "pricebook", "im_value", "value", "by", "at"]) \
            .to_excel(writer, sheet_name="Edit", index=False)
        pd.DataFrame(B.read_edit_log(d.parent, batch=batch_id)).to_excel(writer, sheet_name="Log", index=False)
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition": f'attachment; filename="{batch_id} edits.xlsx"'})


@router.put("/{season}/batches/{batch_id}/edits")
def put_edit(season: str, batch_id: str, body: EditIn):
    """Save one edit to this batch's upload (not the IM, not PDM's tables). The engine allows the newest batch
    only, while it is not uploading or fully uploaded."""
    d = batch_dir(season, batch_id)
    try:
        saved = B.save_edit(d, sf_jobs.OPERATOR, body.step, body.column, body.key, body.value, body.pricebook)
    except (B.BatchError, EditError) as exc:
        raise engine_error(exc) from None
    return {"edit": saved}


@router.delete("/{season}/batches/{batch_id}/edits/{edit_id}")
def delete_edit(season: str, batch_id: str, edit_id: str):
    """Revert to IM: cancel one edit."""
    d = batch_dir(season, batch_id)
    try:
        B.cancel_edit(d, sf_jobs.OPERATOR, edit_id)
    except (B.BatchError, EditError) as exc:
        raise engine_error(exc) from None
    return {"ok": True}


@router.get("/{season}/edit-log")
def edit_log(season: str, batch: str = "", sku: str = "", field: str = "", page: int = 1, size: int = 50):
    """Every edit of the season, newest first."""
    entries = B.read_edit_log(root_of(season), batch=batch or None, field=field or None)
    if sku:
        entries = [e for e in entries if sku.lower() in str(e.get("key", "")).lower()]
    return page_of(entries, page, size)
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_batches.py tests/sf_upload/test_sf_api_edits.py -q`
  → `25 passed` (22 + 3; the access test now covers 15 routes).
- [ ] **Step 5:** `git add backend/app/routers/sf_upload.py backend/tests/sf_upload/test_sf_api_edits.py && git commit -m "feat(sf-upload): downloads without the stored IM, edits on the newest batch, the edit log"`

### Task 5: Jobs — Upload IM, Process again, Retry dry-run

**Files:** Modify `backend/app/routers/sf_upload.py` (append); Test `backend/tests/sf_upload/test_sf_api_jobs.py`.

- [ ] **Step 1: Failing tests** — `backend/tests/sf_upload/test_sf_api_jobs.py`:
```python
"""/api/sf: IM upload, Process again, Retry dry-run as jobs; one job per season (spec §4.3, §5, §9)."""
from im2sf import batch as B
from im2sf import salesforce as S

from app import im2sf_worker as W
from app import sf_jobs
from app.settings import settings


def post_im(operator, name, data):
    return operator.post("/api/sf/F27/im", files={"file": (name, data, "application/octet-stream")})


def test_an_uploaded_im_becomes_a_job_and_the_worker_makes_the_batch(store, operator):
    r = post_im(operator, "F27 IM MASTER.xlsx", store.im.read_bytes())
    assert r.status_code == 202
    job = r.json()["job"]
    assert (job["kind"], job["status"], job["requested_by"]) == ("create", "queued", "operator")
    assert operator.get(f"/api/sf/jobs/{job['id']}").json()["status"] == "queued"
    assert operator.get("/api/sf/F27/jobs").json()["active"]["id"] == job["id"]
    done = W.run_once()
    seen = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert (seen["status"], seen["batch_id"]) == ("done", done["batch_id"])
    card = operator.get("/api/sf/F27/batches/latest").json()
    assert (card["id"], card["im_name"], card["source"], card["created_by"]) == (
        done["batch_id"], "F27 IM MASTER.xlsx", "im", "operator")
    assert not any((store.root / ".uploads").iterdir())
    listed = operator.get("/api/sf/F27/jobs").json()
    assert [j["id"] for j in listed["jobs"]] == [job["id"]] and listed["active"] is None


def test_the_im_is_checked_before_anything_is_stored(store, operator, monkeypatch):
    assert post_im(operator, "IM.xls", b"PK\x03\x04data").status_code == 422
    r = post_im(operator, "IM.xlsx", b"not a workbook")
    assert r.status_code == 422 and r.json() == {"error": "This file is not an Excel workbook (.xlsx)"}
    assert post_im(operator, "IM.xlsx", b"").status_code == 422
    monkeypatch.setattr(settings, "im2sf_max_im_mb", 1)
    r = post_im(operator, "IM.xlsx", b"PK\x03\x04" + b"x" * (1024 * 1024))
    assert r.status_code == 422 and r.json() == {"error": "The IM is larger than 1 MB"}
    assert sf_jobs.for_season("F27") == [] and not any((store.root / ".uploads").iterdir())


def test_one_job_per_season_409_while_one_waits(store, operator, make_batch):
    make_batch(0)
    assert operator.post("/api/sf/F27/rebuild").status_code == 202
    for r in (operator.post("/api/sf/F27/rebuild"), post_im(operator, "IM.xlsx", store.im.read_bytes())):
        assert r.status_code == 409 and r.json() == {"error": "Another job is running", "code": "job_running"}
    assert not (store.root / ".uploads").exists()   # the refused IM was not kept
    assert W.run_once()["status"] == "done"
    assert operator.post("/api/sf/F27/rebuild").status_code == 202   # free again


def test_rebuild_without_an_im_asks_for_one(store, operator):
    r = operator.post("/api/sf/F27/rebuild")
    assert r.status_code == 409 and "upload one" in r.json()["error"]


def test_a_job_runs_then_fails_with_the_batch_message_and_retry_dry_run_repairs_it(store, operator, monkeypatch):
    def down(target):
        raise RuntimeError("Salesforce is down for maintenance")
    monkeypatch.setattr(S, "connect", down)
    job = post_im(operator, "F27 IM.xlsx", store.im.read_bytes()).json()["job"]
    seen, real = {}, B.create_batch

    def watched(*a, **k):
        seen["status"] = operator.get(f"/api/sf/jobs/{job['id']}").json()["status"]
        return real(*a, **k)
    monkeypatch.setattr(B, "create_batch", watched)
    W.run_once()
    assert seen["status"] == "running"
    failed = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert failed["status"] == "failed" and "down for maintenance" in failed["error"]
    batch_id = failed["batch_id"]
    card = operator.get(f"/api/sf/F27/batches/{batch_id}").json()
    assert card["dry_run_failed"] and "down for maintenance" in card["error"]

    monkeypatch.setattr(S, "connect", store.connect)
    r = operator.post(f"/api/sf/F27/batches/{batch_id}/retry-dry-run")
    assert r.status_code == 202 and r.json()["job"]["kind"] == "retry_dry_run"
    assert W.run_once()["status"] == "done"
    assert operator.get(f"/api/sf/F27/batches/{batch_id}").json()["status"] == B.SIAP
    again = operator.post(f"/api/sf/F27/batches/{batch_id}/retry-dry-run")
    assert again.status_code == 409   # nothing to retry any more


def test_a_job_whose_worker_died_is_interrupted_and_the_season_freed(store, operator, make_batch):
    make_batch(0)
    job = operator.post("/api/sf/F27/rebuild").json()["job"]
    sf_jobs.claim()   # the worker took it, and then PDM restarted
    W.recover()
    seen = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert (seen["status"], seen["error"]) == ("interrupted", W.INTERRUPTED)
    assert operator.post("/api/sf/F27/rebuild").status_code == 202


def test_unknown_job(store, operator):
    assert operator.get("/api/sf/jobs/999").status_code == 404
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_jobs.py -q`
  → `6 failed, 1 passed` (`test_unknown_job` already passes: there is no route yet, so 404).
- [ ] **Step 3: Implement** — append to `backend/app/routers/sf_upload.py`:
```python


# ---- jobs -------------------------------------------------------------------------------------------------------

def save_im(source, name, folder, max_mb):
    """Copy an uploaded IM into ``folder`` under its own name and return the path. Raises ValueError, leaving
    nothing behind, for a name that is not .xlsx, an empty or too big file, or a file that is not a workbook (an
    .xlsx is a zip)."""
    name = Path(name or "").name.strip()
    if not name.lower().endswith(".xlsx"):
        raise ValueError("The IM must be an .xlsx file")
    limit = max_mb * 1024 * 1024
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / name
    size = 0
    try:
        with path.open("wb") as out:
            while chunk := source.read(1024 * 1024):
                if size == 0 and not chunk.startswith(b"PK\x03\x04"):
                    raise ValueError("This file is not an Excel workbook (.xlsx)")
                size += len(chunk)
                if size > limit:
                    raise ValueError(f"The IM is larger than {max_mb} MB")
                out.write(chunk)
        if size == 0:
            raise ValueError("The IM file is empty")
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return path


def job_out(job):
    """A job as the page sees it: the chosen keys counted, not listed; a running upload with the engine's step."""
    params = dict(job["params"] or {})
    if "keys" in params:
        params["keys"] = len(params["keys"] or [])
    out = {**job, "params": params}
    if job["kind"] == "upload" and job["status"] == "running" and job["batch_id"]:
        try:
            meta = B.read_meta(root_of(job["season"]) / job["batch_id"])
            record = B.pilihan_record(meta)["upload"] if job["part"] == "selected" else meta.get("upload") or {}
            out["step"] = record.get("step")
        except (OSError, ValueError, HTTPException):
            out["step"] = None
    return out


def enqueue(season, kind, cleanup=None, **fields):
    """Queue a job, or 409 job_running while the season has one (``cleanup``: a staged folder to remove then)."""
    try:
        return job_out(sf_jobs.enqueue(season, kind, **fields))
    except sf_jobs.JobRunning:
        if cleanup is not None:
            shutil.rmtree(cleanup, ignore_errors=True)
        raise HTTPException(409, JOB_RUNNING) from None


@router.post("/{season}/im", status_code=202)
def upload_im(season: str, file: UploadFile = File(...)):
    """Upload IM: the workbook is checked and staged, and a create job makes the batch from it."""
    root = root_of(season)
    if sf_jobs.active(season):
        raise HTTPException(409, JOB_RUNNING)
    staged = uuid.uuid4().hex
    folder = root / ".uploads" / staged
    try:
        path = save_im(file.file, file.filename, folder, settings.im2sf_max_im_mb)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    return {"job": enqueue(season, "create", cleanup=folder, params={"upload": staged, "im_name": path.name})}


@router.post("/{season}/rebuild", status_code=202)
def rebuild(season: str):
    """Process again: a new batch from the IM kept in the newest batch."""
    newest = B.latest_batch(root_of(season))
    stored = B.read_meta(newest).get("input_file") if newest else None
    if not stored or not (newest / stored).is_file():
        raise HTTPException(409, "There is no IM yet: upload one first")
    return {"job": enqueue(season, "rebuild", params={"upload": uuid.uuid4().hex, "from_batch": newest.name,
                                                      "im_name": stored.removeprefix(STORED_PREFIX)})}


@router.post("/{season}/batches/{batch_id}/retry-dry-run", status_code=202)
def retry_dry_run(season: str, batch_id: str):
    d = batch_dir(season, batch_id)
    if not B.is_latest(d) or not B.read_meta(d).get("dry_run_failed"):
        raise HTTPException(409, "Only the newest batch, after its dry-run failed, can retry it")
    return {"job": enqueue(season, "retry_dry_run", batch_id=batch_id)}


@router.get("/jobs/{job_id}")
def job(job_id: int):
    found = sf_jobs.get(job_id)
    if found is None:
        raise HTTPException(404, f"No job {job_id}")
    return job_out(found)


@router.get("/{season}/jobs")
def jobs(season: str):
    """The season's jobs, newest first, and the one queued or running (None when the season is free)."""
    season_of(season)
    running = sf_jobs.active(season)
    return {"jobs": [job_out(j) for j in sf_jobs.for_season(season)], "active": job_out(running) if running else None}
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_batches.py tests/sf_upload/test_sf_api_jobs.py -q`
  → `34 passed` (27 + 7; the access test now covers 20 routes).
- [ ] **Step 5:** `git add backend/app/routers/sf_upload.py backend/tests/sf_upload/test_sf_api_jobs.py && git commit -m "feat(sf-upload): IM upload, process again and retry dry-run as jobs, one per season"`

### Task 6: The upload — the hold's API layer, upload all, upload selected

**Files:** Modify `backend/app/routers/sf_upload.py` (append); Test `backend/tests/sf_upload/test_sf_api_upload.py`.

- [ ] **Step 1: Failing tests** — `backend/tests/sf_upload/test_sf_api_upload.py`:
```python
"""/api/sf: the upload (spec §5) and the hold's API layer (spec §6 layer 1, §11)."""
from im2sf import batch as B
from test_build import product, sample_rows, status, write_im

from app import im2sf_worker as W
from app import sf_jobs

OFF = {"error": "Uploads to Salesforce are switched off", "code": "uploads_off"}


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def test_uploads_off_the_api_refuses_before_anything_else(store, operator, make_batch):
    d = make_batch(0)
    r = operator.post(f"{url(d)}/upload", json={"part": "main", "confirm": True})
    assert (r.status_code, r.json()) == (403, OFF)
    assert operator.post(f"{url(d)}/upload", json={"part": "selected", "keys": ["x"], "confirm": True}).json() == OFF
    assert operator.post(f"{url(d)}/upload").json() == OFF   # no body
    assert operator.post("/api/sf/S28/batches/2026-01-02_100000/upload", json={}).json() == OFF
    assert sf_jobs.for_season("F27") == [] and store.sf.writes == []
    assert B.read_meta(d)["status"] == B.SIAP


def test_with_uploads_on_upload_all_is_checked_queued_and_run(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)
    u = f"{url(d)}/upload"
    assert operator.post(u, json={"part": "main"}).status_code == 422   # not confirmed
    assert operator.post(u, json={"part": "all", "confirm": True}).status_code == 422
    assert operator.post(u, json={"part": "main", "keys": ["x"], "confirm": True}).status_code == 422
    r = operator.post(u, json={"part": "main", "confirm": True})
    assert r.status_code == 202 and (r.json()["job"]["kind"], r.json()["job"]["part"]) == ("upload", "main")
    assert operator.post(u, json={"part": "main", "confirm": True}).json()["code"] == "job_running"
    assert W.run_once()["status"] == "done"
    meta = B.read_meta(d)
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["by"] == "operator" and store.sf.writes
    again = operator.post(u, json={"part": "main", "confirm": True})
    assert again.status_code == 409 and "diupload" in again.json()["error"]


def test_selected_products_are_previewed_and_uploaded_without_the_held_ones(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "X/S", "BLACK", number=105, price=99),
                status("ALIANA CARDI COTTON", "X/S", "BOTH WHS", number=105)]
    im = store.tmp / "held IM.xlsx"
    write_im(im, rows)
    d = make_batch(0, im=im)
    card = operator.get(url(d)).json()
    assert card["status"] == B.DITAHAN and not card["can_upload"] and card["can_upload_selected"]
    keys = operator.get(f"{url(d)}/keys", params={"q": "aliana"}).json()["keys"][:2]
    held = [r["_key"] for r in operator.get(f"{url(d)}/rows", params={"size": 500}).json()["items"] if r["_held"]]
    preview = operator.post(f"{url(d)}/selected-preview", json={"keys": keys + held}).json()
    assert preview == {"total": 3, "unknown": 0, "held": 1, "insert": 3, "update": 0, "uploaded": 0, "edits": 0}

    body = {"part": "selected", "keys": keys + held, "confirm": True}
    r = operator.post(f"{url(d)}/upload", json=body)
    assert r.status_code == 409 and "bermasalah berat" in r.json()["error"]
    r = operator.post(f"{url(d)}/upload", json={**body, "keys": keys})
    assert r.status_code == 202 and r.json()["job"]["params"] == {"keys": 2}
    assert W.run_once()["status"] == "done"
    flt = '{"UPLOAD": {"rules": [], "join": "and", "included": ["sudah"]}}'
    done = operator.get(f"{url(d)}/rows", params={"filters": flt}).json()["items"]
    assert sorted(r["_key"] for r in done) == sorted(keys) and all(r["_upload"]["by"] == "operator" for r in done)
    assert operator.post(f"{url(d)}/selected-preview", json={"keys": keys}).json()["uploaded"] == 2
    assert operator.get(url(d)).json()["status"] == B.DITAHAN   # choosing products does not change the batch
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_upload.py -q` → `3 failed`
- [ ] **Step 3: Implement** — append to `backend/app/routers/sf_upload.py`:
```python


# ---- the upload -------------------------------------------------------------------------------------------------

class KeysIn(BaseModel):
    keys: list[str]


class UploadIn(BaseModel):
    part: str = "main"              # "main": every main product; "selected": the products in keys
    keys: list[str] | None = None
    confirm: bool = False


def dry_run_actions(d):
    """Product key -> the dry-run's Step 1 action ("akan insert", "akan update", …)."""
    path = d / "dryrun_upload_log.xlsx"

    def compute():
        if not path.exists():
            return {}
        log = pd.read_excel(path, sheet_name="Log")
        step1 = log[log["STEP"] == B.STEP1_LABEL]
        return {B.product_key(k): a for k, a in zip(step1["KUNCI"], step1["AKSI"])}
    return cached(d, "dry-run-actions", [path], compute)


@router.post("/{season}/batches/{batch_id}/selected-preview")
def selected_preview(season: str, batch_id: str, body: KeysIn):
    """What "Upload selected" would send for these keys: counts for the confirmation."""
    d = batch_dir(season, batch_id)
    chosen = list(dict.fromkeys(body.keys))
    templates, _, _ = view(d)
    index = index_products(templates)
    known = [k for k in chosen if k in index]
    held, statuses, actions = held_of(d), upload_statuses(d), dry_run_actions(d)
    edited = {e["key"] for e in B.load_edits(d)}
    return {"total": len(known), "unknown": len(chosen) - len(known),
            "held": sum(held is None or k in held for k in known),
            "insert": sum(actions.get(k) == "akan insert" for k in known),
            "update": sum(actions.get(k) == "akan update" for k in known),
            "uploaded": sum((statuses.get(k) or {}).get("status") == "diupload" for k in known),
            "edits": sum(k in edited for k in known)}


@router.post("/{season}/batches/{batch_id}/upload", status_code=202)
def upload(season: str, batch_id: str, body: UploadIn | None = None):
    """Upload all (part main) or the selected products (part selected, keys) to Salesforce, as a job."""
    if not hold.uploads_enabled():   # the hold, layer 1: before anything else
        raise HTTPException(403, UPLOADS_OFF)
    body = body or UploadIn()
    s = season_of(season)
    d = batch_dir(season, batch_id)
    if body.part not in sf_jobs.PARTS:
        raise HTTPException(422, "part must be main or selected")
    if body.keys is not None and body.part != "selected":
        raise HTTPException(422, "keys go with part selected only")
    if not body.confirm:
        raise HTTPException(422, "Confirm that this batch was reviewed first")
    if s.wip:
        raise HTTPException(409, f"{s.season} is work in progress: uploads to Salesforce are not open yet")
    meta = B.read_meta(d)
    try:
        if body.part == "selected":
            chosen = B.check_pilihan_uploadable(d, meta, body.keys)
        else:
            B.check_uploadable(d, meta, wip=s.wip)
            chosen = None
    except B.BatchError as exc:
        raise HTTPException(409, str(exc)) from None
    return {"job": enqueue(season, "upload", batch_id=batch_id, part=body.part,
                           params={"keys": chosen} if chosen else {})}
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_batches.py tests/sf_upload/test_sf_api_upload.py -q`
  → `32 passed` (29 + 3; the access test now covers all 22 routes).
- [ ] **Step 5:** `git add backend/app/routers/sf_upload.py backend/tests/sf_upload/test_sf_api_upload.py && git commit -m "feat(sf-upload): the upload as a job, refused by the API while uploads are off"`

### Task 7: The whole suite, and the running stack

- [ ] **Step 1:** `docker compose exec -T backend python -m pytest tests/sf_upload -q` → `68 passed`;
  `docker compose exec -T backend python -m pytest tests -q` → `352 passed, 3 skipped`.
- [ ] **Step 2: Live, read-only** (uvicorn `--reload` has picked up the router). Tokens are minted inside the
  container, so no password is typed:
```bash
OP=$(docker compose exec -T backend python -c "from app import auth; print(auth.issue(auth.OPERATOR)['token'])")
GU=$(docker compose exec -T backend python -c "from app import auth; print(auth.issue(auth.GUEST)['token'])")
curl -s -H "Authorization: Bearer $OP" localhost:8085/api/sf/me; echo
curl -s -H "Authorization: Bearer $OP" localhost:8085/api/sf/F27/batches; echo
curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $GU" localhost:8085/api/sf/me
curl -s -o /dev/null -w "%{http_code}\n" localhost:8085/api/sf/me
curl -s -X POST -H "Authorization: Bearer $OP" -H "Content-Type: application/json" \
  -d '{"part":"main","confirm":true}' localhost:8085/api/sf/F27/batches/2026-01-02_100000/upload; echo
```
  Expected, in order:
```text
{"uploads_enabled":false,"seasons":[{"season":"F27","name":"F27","kind":"product","wip":false},{"season":"F27-SWATCH","name":"F27 SWATCH","kind":"swatch","wip":false}]}
{"batches":[],"upload_running":false}
403
401
{"error":"Uploads to Salesforce are switched off","code":"uploads_off"}
```
- [ ] **Step 3:** `docker compose exec -T db psql -U im_master -d im_master -Atc "select count(*) from im2sf_jobs"` → `0`
  and `git status --short` → no modified tracked file (only the untracked files listed in Plan C1, Task 0).
