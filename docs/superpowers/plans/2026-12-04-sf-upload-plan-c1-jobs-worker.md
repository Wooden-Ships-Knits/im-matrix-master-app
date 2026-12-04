# Salesforce upload in PDM — Plan C1: jobs, the worker and the batch store

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The backend container runs a second process, the im2sf worker, that takes jobs from a new `im2sf_jobs`
table (create a batch from an IM, process it again, retry a dry-run, upload) and runs them with the engine against
a batch store on the named volume `im2sf-data`; upload jobs are refused while uploads are off.

**Architecture:** Spec `docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` §4.2, §4.3, §4.4, §6 (layer 2),
§9, §11. Migration `0038_im2sf_jobs` makes the table, with a partial unique index for "one job per season".
`backend/app/sf_jobs.py` is its repository (enqueue, claim with `FOR UPDATE SKIP LOCKED`, finish, interrupt).
`backend/app/im2sf_worker.py` (`python -m app.im2sf_worker`) runs jobs with `im2sf.batch` and, on start, marks
jobs left running `interrupted` and calls the engine's `mark_interrupted`. `backend/app/sf_sources.py` holds the
source seam (`from_im`) and stamps `source: "im"` into each batch. `backend/start.sh` runs migrations, the worker
in a restart loop, then uvicorn; both compose files use it. Nothing under `backend/im2sf/` changes. The `/api/sf`
routes are Plan C2; the Browse screens Plan D.

**Tech Stack:** FastAPI 0.115, psycopg 3.2 + psycopg_pool 3.3, Alembic 1.14, the im2sf engine (pandas 2.2.2),
pytest 8.4, httpx 0.28.1 (FastAPI's TestClient, used from Plan C2), Docker Compose (dev).

**Rules for every task**
- Local only: branch `feat/sf-upload`, commits stay local, **no push**. Plain commit messages, **no Co-Authored-By
  lines**.
- **No Salesforce writes** (spec D5). Tests use the engine tests' fake org; a real login fails the test. Upload jobs
  are refused unless `IM2SF_UPLOADS_ENABLED` is true, and it stays unset/false.
- Tests never touch PDM's data: the jobs live in a scratch schema `im2sf_test` (made from the migration's own
  statements, dropped at the end of the session), the batch store and season files in `tmp_path`.
- PDM has no accounts: `requested_by`, `created_by`, the upload's `by` and the edit log's `by` are the word
  `operator`.
- Do not modify anything under `/Users/webadmin/Dzawil/UPLOADS FALL` or `backend/im2sf/`.
- Commands run from `/Users/webadmin/Dzawil/im-matrix-master-app`. Tests run in the backend container:
  `docker compose exec -T backend python -m pytest tests -q`

## Decisions where the spec is open (C1 and C2)

| Point | Decision |
|---|---|
| Migration name | `0038_im2sf_jobs`, after `0037_colorway_needs_photo` (the spec's `0034`/`0033` predate four migrations). |
| `from_im` (§4.2) | Written and tested (its records make exactly the templates a batch holds), but not on the create path: the engine's `build()` still reads the IM itself, so the engine stays byte-identical (D1, parity). It is the seam `from_pdm` will mirror. |
| `source: "im"` (D2) | The worker writes it into batch.json after a create/rebuild (`record_source`, under the engine's batch lock); the API shows `im` for a batch without it. The IM's name is the engine's `input_file` without `input - `. |
| Job outcome | create/rebuild/retry: `failed` with the batch's own `error` (fatal build, failed dry-run, pricebook problem) and its `batch_id`; BERAT findings alone hold the batch but the job is `done`. upload: `done` when the engine returned (a partly failed upload shows in the batch status), `failed` when it raised. |
| Progress | The worker stores the phase (`building`, `dry_run`, `uploading`); `GET /api/sf/jobs/{id}` adds the engine's live `step` for a running upload. |
| Interrupted | `mark_interrupted` takes the season folder, not a batch: it runs once per interrupted job's season, holding `upload.lock` as its docstring asks; the job's staged IM folder is removed. |
| Settings | Only `IM2SF_DATA_DIR` and `IM2SF_MAX_IM_MB` go into `Settings`. `IM2SF_UPLOADS_ENABLED`, `IM2SF_TARGET`, `IM2SF_SF_*`, `IM2SF_SEASONS_DIR` are read by the engine from the environment on every call (`hold.uploads_enabled`, `salesforce.default_target`, `season.seasons_dir`), so all three hold layers read the same flag at call time. |
| Hold, layer 1 | `POST …/upload` checks the flag before anything else (season, batch, body), so with uploads off every upload request answers 403 `uploads_off`. `can_upload` / `can_upload_selected` are false while uploads are off; `uploads_enabled` is in `/me` and in the batch card. |
| Staging | An uploaded IM waits in `<season>/.uploads/<id>/` (as in UPLOADS FALL); the job's params hold the id and the IM's name, not a path. |
| Season | `{season}` is the season file's name (`F27`, `F27-SWATCH`); its folder is the file's `season` (`F27`, `F27 SWATCH`). |
| Release 2 | No `part=sample`, `collections`, `trial`, sample preview or sample-list routes, no `part` filter on rows/keys/skipped. |
| Language | Engine messages and status words go out as the engine wrote them; their English (§7) is Plan D's. |
| Edit log | No user filter (everyone is `operator`); the per-batch `edits.xlsx` of UPLOADS FALL is kept; no season-wide xlsx (not in §5). |
| Start | `docker-compose.yml` says `command: ["sh", "/app/start.sh"]` and the image's `CMD` is the same; the dev file adds `--reload`. The image has no `pkill`, so "restart the worker by hand" is `docker compose restart backend`. |
| `TZ` | `Asia/Makassar` on the backend (spec §4.6): batch folder names in Bali time. It applies to every naive time in the backend container. |
| Tests | The jobs tests use a scratch schema (`im2sf_test`) in PDM's database, made from the migration's `STATEMENTS`, so the migration exposes its statements as a list. |

## Files

| File | Responsibility |
|---|---|
| `backend/requirements-dev.txt` (modify) | `httpx==0.28.1` for FastAPI's TestClient (Plan C2) |
| `backend/app/settings.py` (modify) | `IM2SF_DATA_DIR` (batch store), `IM2SF_MAX_IM_MB` |
| `.env.example` (modify) | the two settings, documented |
| `backend/app/main.py` (modify) | an `HTTPException` whose detail is a dict (`{error, code}`) goes out as it is |
| `backend/migrations/versions/0038_im2sf_jobs.py` (create) | the `im2sf_jobs` table, one job per season |
| `backend/app/sf_jobs.py` (create) | the jobs repository: enqueue, get, list, active, claim, progress, finish, interrupt |
| `backend/app/sf_sources.py` (create) | `from_im` (the IM's product records), `record_source` (batch.json `source`) |
| `backend/app/im2sf_worker.py` (create) | the worker: recover, run one job, loop |
| `backend/start.sh` (create) | migrations, the worker in a restart loop, then uvicorn |
| `backend/Dockerfile` (modify) | `/app/data/im2sf`; `CMD` is start.sh |
| `docker-compose.yml` (modify) | `command` start.sh, `TZ=Asia/Makassar`, volume `im2sf-data` → `/app/data/im2sf` |
| `docker-compose.dev.yml` (modify) | `command` start.sh `--reload` |
| `backend/tests/sf_upload/conftest.py` (create) | scratch jobs schema, no real Salesforce, a season store, `make_batch` |
| `backend/tests/sf_upload/test_sf_errors.py` (create) | the error shape |
| `backend/tests/sf_upload/test_sf_jobs.py` (create) | the jobs table and repository |
| `backend/tests/sf_upload/test_sf_sources.py` (create) | `from_im` gives the batch's records; `record_source` |
| `backend/tests/sf_upload/test_sf_worker.py` (create) | the worker: lifecycle, recovery, the hold (layer 2) |

Test file names start with `test_sf_`: `tests/im2sf` already has `test_upload.py` and others, and two test files with
the same name in two folders without `__init__.py` break pytest's collection.

---

### Task 0: Baseline

- [ ] **Step 1:** `git branch --show-current && git status --short`
  Expected: `feat/sf-upload`, and no modified tracked file: only `?? backend/scripts/backfill_bom_sf.py`,
  `?? marketing-calendar.md` and, unless they were committed, the two Plan C files under `docs/superpowers/plans/`.
- [ ] **Step 2:** `docker compose exec -T backend alembic current` → `0037_colorway_needs_photo (head)`
- [ ] **Step 3:** `docker compose exec -T backend python -m pytest tests -q` → `284 passed, 3 skipped`

### Task 1: Test client and settings

**Files:** Modify `backend/requirements-dev.txt`, `backend/app/settings.py`, `.env.example`.

- [ ] **Step 1:** `backend/requirements-dev.txt` becomes:
```text
-r requirements.txt
pytest==8.4.2
# FastAPI's TestClient (tests/sf_upload)
httpx==0.28.1
```
  and the running container gets it (it may already be there from the dropped Plan B; then nothing changes):
  `docker compose exec -T backend pip install -q httpx==0.28.1`
- [ ] **Step 2:** in `backend/app/settings.py`, after `shopify_client_secret: str = ""` (line 74), add:
```python

    # The Salesforce upload (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.4):
    # the batch store, one folder per season (F27/, F27 SWATCH/), on the named
    # volume im2sf-data. The engine's own settings — IM2SF_UPLOADS_ENABLED,
    # IM2SF_TARGET, IM2SF_SF_*, IM2SF_SEASONS_DIR — are read by backend/im2sf
    # from the environment on every call, not here: the upload hold has to
    # follow the environment, never a copy made at startup.
    im2sf_data_dir: str = "/app/data/im2sf"
    # The biggest IM workbook the upload section takes (spec §9: 422 above it).
    im2sf_max_im_mb: int = 32
```
- [ ] **Step 3:** append to the IM → Salesforce block at the end of `.env.example`:
```bash
# Where the batches are kept in the container: the named volume im2sf-data (docker-compose.yml)
IM2SF_DATA_DIR=/app/data/im2sf
# The biggest IM workbook the upload section takes, in MB
IM2SF_MAX_IM_MB=32
```
- [ ] **Step 4:** `docker compose exec -T backend python -c "import httpx; from app.settings import settings; print(httpx.__version__, settings.im2sf_data_dir, settings.im2sf_max_im_mb)"`
  → `0.28.1 /app/data/im2sf 32`
- [ ] **Step 5:** `git add backend/requirements-dev.txt backend/app/settings.py .env.example && git commit -m "feat(sf-upload): batch store and IM size settings, httpx for the API tests"`

### Task 2: Errors may carry a code

**Files:** Modify `backend/app/main.py` (`http_error`); Test `backend/tests/sf_upload/test_sf_errors.py`.

- [ ] **Step 1: Failing test** — `backend/tests/sf_upload/test_sf_errors.py`:
```python
"""PDM's error shape (spec §5): {error}, plus a code where the page acts on it."""
import asyncio
import json

from fastapi import HTTPException

from app.main import http_error


def body(exc):
    return json.loads(asyncio.run(http_error(None, exc)).body)


def test_an_error_with_a_code_keeps_its_shape():
    detail = {"error": "Another job is running", "code": "job_running"}
    assert body(HTTPException(409, detail)) == detail


def test_a_plain_message_is_still_wrapped():
    assert body(HTTPException(404, "No such style")) == {"error": "No such style"}
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_errors.py -q`
  → `1 failed, 1 passed` (the dict comes back wrapped: `{"error": {"error": …, "code": …}}`).
- [ ] **Step 3: Implement** — in `backend/app/main.py`, `http_error` becomes:
```python
@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    # A detail that is already a dict ({error, code}) goes out as it is: the
    # Salesforce upload's page acts on the code (uploads_off, job_running).
    content = exc.detail if isinstance(exc.detail, dict) else {"error": exc.detail}
    return JSONResponse(status_code=exc.status_code, content=content)
```
- [ ] **Step 4:** the same pytest command → `2 passed`
- [ ] **Step 5:** `git add backend/app/main.py backend/tests/sf_upload/test_sf_errors.py && git commit -m "feat(api): an error detail with a code goes out as it is"`

### Task 3: Migration `0038_im2sf_jobs`

**Files:** Create `backend/migrations/versions/0038_im2sf_jobs.py`.

- [ ] **Step 1: Write** `backend/migrations/versions/0038_im2sf_jobs.py`:
```python
"""im2sf_jobs: what the Salesforce upload section asked for, and how it went.

Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3. The
API only inserts a row and answers at once (202); the worker in the backend
container (app/im2sf_worker.py) takes the oldest queued row with FOR UPDATE
SKIP LOCKED, runs it with the im2sf engine and writes back status, error and
progress. The batches themselves stay files on the im2sf-data volume (§4.4);
batch_id names one of their folders.

One job per season at a time: the partial unique index refuses a second
queued or running row for a season, so two requests that race each other
cannot both get in (the API answers 409 job_running).

requested_by is the word "operator": PDM has no accounts (spec §4.5).

The statements are a list so the tests can make the same table in a scratch
schema (tests/sf_upload/conftest.py) without touching this database's own.

Revision ID: 0038_im2sf_jobs
Revises: 0037_colorway_needs_photo
Create Date: 2026-12-04
"""
from alembic import op

revision = "0038_im2sf_jobs"
down_revision = "0037_colorway_needs_photo"
branch_labels = None
depends_on = None

STATEMENTS = [
    """
    CREATE TABLE im2sf_jobs (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        season text NOT NULL,
        kind text NOT NULL
            CHECK (kind IN ('create', 'rebuild', 'retry_dry_run', 'upload')),
        part text CHECK (part IN ('main', 'selected')),
        batch_id text,
        params jsonb NOT NULL DEFAULT '{}'::jsonb,
        status text NOT NULL DEFAULT 'queued'
            CHECK (status IN ('queued', 'running', 'done', 'failed', 'interrupted')),
        requested_by text NOT NULL,
        error text,
        progress jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        started_at timestamptz,
        finished_at timestamptz,
        CHECK ((kind = 'upload') = (part IS NOT NULL))
    )
    """,
    "CREATE UNIQUE INDEX im2sf_jobs_one_per_season ON im2sf_jobs (season)"
    " WHERE status IN ('queued', 'running')",
    "COMMENT ON TABLE im2sf_jobs IS 'What the Salesforce upload section asked"
    " the im2sf worker to do, and how it went. The batches are files on the"
    " im2sf-data volume, and batch_id names one.'",
]


def upgrade() -> None:
    for statement in STATEMENTS:
        op.execute(statement)


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS im2sf_jobs")
```
- [ ] **Step 2:** `docker compose exec -T backend alembic upgrade head`
  Expected (last line): `INFO  [alembic.runtime.migration] Running upgrade 0037_colorway_needs_photo -> 0038_im2sf_jobs, im2sf_jobs: what the Salesforce upload section asked for, and how it went.`
- [ ] **Step 3:** the way back works, and forward again:
  `docker compose exec -T backend sh -c "alembic downgrade -1 && alembic upgrade head && alembic current"`
  → ends with `0038_im2sf_jobs (head)`
- [ ] **Step 4:** `docker compose exec -T db psql -U im_master -d im_master -c "\d im2sf_jobs"` lists the 13 columns
  and `"im2sf_jobs_one_per_season" UNIQUE, btree (season) WHERE status = ANY (ARRAY['queued'::text, 'running'::text])`.
- [ ] **Step 5:** `git add backend/migrations/versions/0038_im2sf_jobs.py && git commit -m "feat(sf-upload): the im2sf_jobs table, one job per season"`

### Task 4: The jobs repository

**Files:** Create `backend/app/sf_jobs.py`, `backend/tests/sf_upload/conftest.py`, `backend/tests/sf_upload/test_sf_jobs.py`.

- [ ] **Step 1: Fixtures** — `backend/tests/sf_upload/conftest.py` (used by every task from here, and by Plan C2):
```python
"""Fixtures for the Salesforce upload's jobs, worker and API (spec §11).

Nothing here may reach Salesforce or PDM's own data:
- a real Salesforce login fails the test; batches are made and dry-run against the engine tests' fake org;
- the jobs live in a scratch schema (im2sf_test) made from migration 0038's own statements, so the real
  im2sf_jobs is never read or written, and a worker under test can never pick up a real job;
- the batch store and the season files are in the test's tmp_path;
- uploads are switched off (IM2SF_UPLOADS_ENABLED unset) unless a test switches them on.
"""
import importlib.util
import sys
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace

import psycopg
import pytest
from psycopg_pool import ConnectionPool

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "im2sf"))   # the engine tests' helpers

from im2sf import batch as B  # noqa: E402
from im2sf import salesforce as S  # noqa: E402
from test_batch import BatchSF  # noqa: E402
from test_build import sample_rows, season_file, write_im  # noqa: E402

from app import db  # noqa: E402
from app.settings import settings  # noqa: E402

SCHEMA = "im2sf_test"
MIGRATION = Path(__file__).resolve().parents[2] / "migrations" / "versions" / "0038_im2sf_jobs.py"


@pytest.fixture(scope="session")
def jobs_pool():
    """A pool on PDM's database whose search_path is the scratch schema, holding only im2sf_jobs."""
    spec = importlib.util.spec_from_file_location("migration_0038_im2sf_jobs", MIGRATION)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    with psycopg.connect(**settings.conninfo, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")
        conn.execute(f"CREATE SCHEMA {SCHEMA}")
        conn.execute(f"SET search_path TO {SCHEMA}")
        for statement in migration.STATEMENTS:
            conn.execute(statement)
    pool = ConnectionPool(kwargs={**settings.conninfo, "options": f"-c search_path={SCHEMA}"},
                          min_size=1, max_size=4, open=True)
    yield pool
    pool.close()
    with psycopg.connect(**settings.conninfo, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")


@pytest.fixture(autouse=True)
def scratch_jobs(jobs_pool, monkeypatch):
    """Every test here runs on the scratch jobs table, emptied."""
    monkeypatch.setattr(db, "pool", jobs_pool)
    with jobs_pool.connection() as conn:
        conn.execute("TRUNCATE im2sf_jobs RESTART IDENTITY")


@pytest.fixture(autouse=True)
def no_real_salesforce(monkeypatch):
    """A real Salesforce login fails the test, and uploads are off unless a test switches them on."""
    import simple_salesforce

    def refuse(*a, **kw):
        pytest.fail("a test tried to log in to the real Salesforce")
    monkeypatch.setattr(simple_salesforce, "Salesforce", refuse)
    monkeypatch.setattr(S, "Salesforce", refuse)
    monkeypatch.delenv("IM2SF_UPLOADS_ENABLED", raising=False)


@pytest.fixture
def store(tmp_path, monkeypatch):
    """Season F27 (the engine tests' synthetic season, under F27's name) in a scratch seasons folder, an empty batch
    store, the synthetic IM, and the fake org as the Salesforce the worker logs in to."""
    seasons = tmp_path / "seasons"
    seasons.mkdir()
    season_file(seasons).rename(seasons / "F27.json")
    monkeypatch.setenv("IM2SF_SEASONS_DIR", str(seasons))
    monkeypatch.setenv("IM2SF_TARGET", "sandbox")
    monkeypatch.setattr(settings, "im2sf_data_dir", str(tmp_path / "data"))
    monkeypatch.setattr(B, "LOCK_WAIT", 0.1)
    sf = BatchSF()

    def connect(target):
        return sf, {"Name": "Test", "Id": "00D"}
    monkeypatch.setattr(S, "connect", connect)
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    return SimpleNamespace(sf=sf, connect=connect, im=im, root=tmp_path / "data" / "F27", tmp=tmp_path)


@pytest.fixture
def make_batch(store):
    """make_batch(minute, im=None): a batch made as the worker makes one (the engine's create_batch), dated
    2 Jan 2026 10:<minute> so that a batch the worker makes later is always newer."""
    def make(minute=0, im=None):
        return B.create_batch("F27", "sandbox", store.connect, input_path=im or store.im,
                              output_root=settings.im2sf_data_dir, now=datetime(2026, 1, 2, 10, minute),
                              created_by="operator")
    return make
```
- [ ] **Step 2: Failing tests** — `backend/tests/sf_upload/test_sf_jobs.py`:
```python
"""The jobs table and its repository (spec §4.3)."""
import psycopg
import pytest

from app import sf_jobs


def test_a_new_job_is_queued_and_made_by_operator():
    job = sf_jobs.enqueue("F27", "create", params={"im_name": "F27 IM.xlsx"})
    assert (job["status"], job["requested_by"], job["params"]) == ("queued", "operator", {"im_name": "F27 IM.xlsx"})
    assert job["started_at"] is None and job["progress"] == {}
    assert sf_jobs.get(job["id"]) == job


def test_one_job_per_season_at_a_time():
    first = sf_jobs.enqueue("F27", "create")
    with pytest.raises(sf_jobs.JobRunning):
        sf_jobs.enqueue("F27", "rebuild")
    other = sf_jobs.enqueue("F27-SWATCH", "create")   # another season is not held up
    assert other["status"] == "queued"
    sf_jobs.finish(first["id"], "done")
    again = sf_jobs.enqueue("F27", "rebuild")          # free again once the first is over
    assert sf_jobs.active("F27")["id"] == again["id"]


def test_claim_takes_the_oldest_queued_job_and_passes_over_a_locked_one(jobs_pool):
    a = sf_jobs.enqueue("F27", "create")
    b = sf_jobs.enqueue("F27-SWATCH", "create")
    with jobs_pool.connection() as conn:   # another worker is taking job a at this moment
        conn.execute("SELECT id FROM im2sf_jobs WHERE id = %s FOR UPDATE", (a["id"],))
        taken = sf_jobs.claim()
        assert taken["id"] == b["id"] and taken["status"] == "running" and taken["started_at"] is not None
    assert sf_jobs.claim()["id"] == a["id"]
    assert sf_jobs.claim() is None


def test_progress_and_the_outcome_are_kept():
    job = sf_jobs.enqueue("F27", "retry_dry_run", batch_id="2026-01-02_100000")
    sf_jobs.claim()
    sf_jobs.set_progress(job["id"], {"phase": "dry_run"})
    sf_jobs.finish(job["id"], "failed", "Dry-run gagal: timeout")
    done = sf_jobs.get(job["id"])
    assert (done["status"], done["error"], done["progress"]) == ("failed", "Dry-run gagal: timeout", {"phase": "dry_run"})
    assert done["batch_id"] == "2026-01-02_100000" and done["finished_at"] >= done["started_at"]
    assert [j["id"] for j in sf_jobs.for_season("F27")] == [job["id"]] and sf_jobs.active("F27") is None


def test_only_running_jobs_are_interrupted():
    running = sf_jobs.enqueue("F27", "upload", batch_id="2026-01-02_100000", part="main")
    sf_jobs.claim()
    queued = sf_jobs.enqueue("F27-SWATCH", "create")
    assert [j["id"] for j in sf_jobs.interrupt_running("stopped")] == [running["id"]]
    assert (sf_jobs.get(running["id"])["status"], sf_jobs.get(running["id"])["error"]) == ("interrupted", "stopped")
    assert sf_jobs.get(queued["id"])["status"] == "queued"


def test_the_table_refuses_what_is_not_a_job():
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "upload")                      # an upload names its part
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "create", part="main")         # and only an upload has one
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "delete_everything")
```
- [ ] **Step 3:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_jobs.py -q`
  → `1 error` (`ModuleNotFoundError: No module named 'app.sf_jobs'`).
- [ ] **Step 4: Implement** — `backend/app/sf_jobs.py`:
```python
"""The Salesforce upload's jobs (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3).

The API only inserts a row (enqueue) and answers at once; the worker (app/im2sf_worker.py) takes the oldest queued
row (claim), runs it with the im2sf engine and writes back progress and the outcome (finish). One job per season at
a time: the table's partial unique index refuses a second queued or running row for a season (JobRunning).

PDM has no accounts, so every job is requested by the word "operator" (spec §4.5).
"""
from psycopg import errors
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from . import db

OPERATOR = "operator"
PARTS = ("main", "selected")
UPLOADS_OFF = "Uploads to Salesforce are switched off"
JOB_RUNNING = "Another job is running"
COLUMNS = ("id, season, kind, part, batch_id, params, status, requested_by, error, progress,"
           " created_at, started_at, finished_at")


class JobRunning(Exception):
    """The season already has a queued or running job."""


def enqueue(season, kind, batch_id=None, part=None, params=None, requested_by=OPERATOR):
    """A new queued job. Raises JobRunning while the season has one queued or running."""
    try:
        with db.transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
            cur.execute(f"INSERT INTO im2sf_jobs (season, kind, part, batch_id, params, requested_by)"
                        f" VALUES (%s, %s, %s, %s, %s, %s) RETURNING {COLUMNS}",
                        (season, kind, part, batch_id, Jsonb(params or {}), requested_by))
            return cur.fetchone()
    except errors.UniqueViolation:
        raise JobRunning(season) from None


def get(job_id):
    with db.pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"SELECT {COLUMNS} FROM im2sf_jobs WHERE id = %s", (job_id,))
        return cur.fetchone()


def for_season(season, limit=50):
    """The season's jobs, newest first."""
    with db.pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"SELECT {COLUMNS} FROM im2sf_jobs WHERE season = %s ORDER BY id DESC LIMIT %s",
                    (season, limit))
        return cur.fetchall()


def active(season):
    """The season's queued or running job, or None."""
    with db.pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"SELECT {COLUMNS} FROM im2sf_jobs WHERE season = %s AND status IN ('queued', 'running')",
                    (season,))
        return cur.fetchone()


def claim():
    """The oldest queued job, now running; None when nothing waits.

    FOR UPDATE SKIP LOCKED: a row another worker is taking at this moment is passed over, not waited for."""
    with db.transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute("SELECT id FROM im2sf_jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED")
        row = cur.fetchone()
        if row is None:
            return None
        cur.execute(f"UPDATE im2sf_jobs SET status = 'running', started_at = now() WHERE id = %s"
                    f" RETURNING {COLUMNS}", (row["id"],))
        return cur.fetchone()


def set_progress(job_id, progress):
    with db.transaction() as conn:
        conn.execute("UPDATE im2sf_jobs SET progress = %s WHERE id = %s", (Jsonb(progress), job_id))


def finish(job_id, status, error=None, batch_id=None):
    """The outcome: done, failed or interrupted, with the error to show and the batch it concerns."""
    with db.transaction() as conn:
        conn.execute("UPDATE im2sf_jobs SET status = %s, error = %s, batch_id = coalesce(%s, batch_id),"
                     " finished_at = now() WHERE id = %s", (status, error, batch_id, job_id))


def interrupt_running(error):
    """Every running job becomes interrupted (its worker died with it). Returns those jobs."""
    with db.transaction() as conn, conn.cursor(row_factory=dict_row) as cur:
        cur.execute(f"UPDATE im2sf_jobs SET status = 'interrupted', error = %s, finished_at = now()"
                    f" WHERE status = 'running' RETURNING {COLUMNS}", (error,))
        return cur.fetchall()
```
- [ ] **Step 5:** `docker compose exec -T backend python -m pytest tests/sf_upload -q` → `8 passed`
  (6 here, 2 from Task 2); then `docker compose exec -T db psql -U im_master -d im_master -Atc "select count(*) from information_schema.schemata where schema_name = 'im2sf_test'"` → `0` (the scratch schema is gone).
- [ ] **Step 6:** `git add backend/app/sf_jobs.py backend/tests/sf_upload/conftest.py backend/tests/sf_upload/test_sf_jobs.py && git commit -m "feat(sf-upload): the jobs repository, claimed with FOR UPDATE SKIP LOCKED"`

### Task 5: Sources — `from_im` and the batch's source

**Files:** Create `backend/app/sf_sources.py`, `backend/tests/sf_upload/test_sf_sources.py`.

- [ ] **Step 1: Failing tests** — `backend/tests/sf_upload/test_sf_sources.py`:
```python
"""Sources (spec §4.2, D2): the IM's product records, and the source each batch records."""
import pandas as pd
import pytest

from im2sf import batch as B
from im2sf.season import load_season
from im2sf.templates import build_templates

from app import sf_sources


def test_from_im_gives_the_records_the_batch_was_built_from(store, make_batch):
    d = make_batch(0)
    records, issues, _ = sf_sources.from_im(store.im, "F27")
    assert records and all("reps" in r for r in records)
    rebuilt = build_templates(records, load_season("F27"), issues)
    kept = B.load_templates(d)
    assert sorted(rebuilt) == sorted(kept)
    for collection, steps in kept.items():
        for step, frame in steps.items():
            pd.testing.assert_frame_equal(rebuilt[collection][step], frame)


def test_a_batch_records_its_source(store, make_batch):
    d = make_batch(0)
    assert "source" not in B.read_meta(d)   # the engine knows nothing of sources
    sf_sources.record_source(d, sf_sources.IM)
    assert B.read_meta(d)["source"] == "im"


def test_only_known_sources(tmp_path):
    with pytest.raises(ValueError):
        sf_sources.record_source(tmp_path, "pdm")
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_sources.py -q`
  → `1 error` (`ModuleNotFoundError: No module named 'app.sf_sources'`).
- [ ] **Step 3: Implement** — `backend/app/sf_sources.py`:
```python
"""Where a batch's products come from (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.2, D2).

Release 1 has one source, the IM workbook. Every batch records its source in its batch.json ("source": "im"),
next to the IM's name the engine already keeps ("input_file"). Release 5 adds from_pdm(season): it must return
records of the same shape as from_im, so nothing after "source → product records" changes.

from_im is what the engine's build() does before it makes the templates: read the IM (reader.read_im), place the
reader's findings in their collections, then mark the reps samples from the season's sample list
(samples.mark_samples). In Release 1 build() still reads the IM itself, because the engine moved over unchanged
(D1; tests/im2sf/test_parity.py); from_im is the seam, held to the same records by
tests/sf_upload/test_sf_sources.py: its records make exactly the templates a batch holds.
"""
from pathlib import Path

from im2sf import batch as B
from im2sf.build import fill_collections, sample_list_path
from im2sf.reader import read_im
from im2sf.samples import SampleListError, load_sample_list, mark_samples
from im2sf.season import load_season
from im2sf.validation import BERAT, Issues

from .settings import settings

IM = "im"
SOURCES = (IM,)


def from_im(path, season, samples_path=None):
    """(records, issues, info) of the IM at ``path`` for ``season`` (a season name or file, as the engine takes
    it): one record per colour row, the reps samples marked from ``samples_path``, else the season's current list
    in the batch store. A finding that stops the read (a missing column …) raises validation.BuildError, as in
    build()."""
    season = load_season(season)
    issues = Issues()
    records, info = read_im(Path(path), season, issues, season.bom_slots)
    fill_collections(issues, records)
    if season.kind == "product":   # swatches have no reps samples
        entries = None
        samples = sample_list_path(season, settings.im2sf_data_dir, samples_path)
        if samples is not None:
            try:
                entries = load_sample_list(samples)
            except SampleListError as exc:
                issues.add(BERAT, "DAFTAR_SAMPLE_RUSAK", str(exc))
                entries = []
        mark_samples(records, entries, list(season.collections), issues)
    return records, issues, info


def record_source(batch_dir, source):
    """Write the batch's source into its batch.json, under the engine's batch lock."""
    if source not in SOURCES:
        raise ValueError(f"Unknown source: {source}")
    with B.batch_lock(batch_dir):
        meta = B.read_meta(batch_dir)
        meta["source"] = source
        B.write_meta(batch_dir, meta)
```
- [ ] **Step 4:** the same pytest command → `3 passed`
- [ ] **Step 5:** `git add backend/app/sf_sources.py backend/tests/sf_upload/test_sf_sources.py && git commit -m "feat(sf-upload): from_im, and every batch records its source"`

### Task 6: The worker

**Files:** Create `backend/app/im2sf_worker.py`, `backend/tests/sf_upload/test_sf_worker.py`.

- [ ] **Step 1: Failing tests** — `backend/tests/sf_upload/test_sf_worker.py`:
```python
"""The worker (spec §4.3, §6 layer 2, §9): jobs run with the engine, against the fake org."""
import pytest

from im2sf import batch as B
from im2sf import salesforce as S

from app import im2sf_worker as W
from app import sf_jobs


def stage(store, upload):
    """The IM as the API leaves it for a create job: <season>/.uploads/<upload>/<name>."""
    folder = store.root / ".uploads" / upload
    folder.mkdir(parents=True)
    (folder / store.im.name).write_bytes(store.im.read_bytes())
    return folder


def test_a_create_job_makes_a_batch_from_the_staged_im(store):
    folder = stage(store, "u1")
    job = sf_jobs.enqueue("F27", "create", params={"upload": "u1", "im_name": store.im.name})
    done = W.run_once()
    assert (done["id"], done["status"], done["error"]) == (job["id"], "done", None)
    assert done["progress"] == {"phase": "building"}
    meta = B.read_meta(store.root / done["batch_id"])
    assert meta["status"] == B.SIAP and meta["source"] == "im" and meta["created_by"] == "operator"
    assert meta["input_file"] == "input - F27 IM.xlsx" and meta["target"] == "sandbox"
    assert not folder.exists()   # the batch keeps its own copy of the IM
    assert store.sf.writes == []
    assert W.run_once() is None   # nothing else waits


def test_a_failed_dry_run_fails_the_job_and_a_retry_job_repairs_the_batch(store, monkeypatch):
    def down(target):
        raise RuntimeError("Salesforce is down for maintenance")
    monkeypatch.setattr(S, "connect", down)
    stage(store, "u1")
    sf_jobs.enqueue("F27", "create", params={"upload": "u1", "im_name": store.im.name})
    failed = W.run_once()
    assert failed["status"] == "failed" and "down for maintenance" in failed["error"]
    d = store.root / failed["batch_id"]
    assert B.read_meta(d)["dry_run_failed"] and B.read_meta(d)["status"] == B.DITAHAN

    monkeypatch.setattr(S, "connect", store.connect)
    sf_jobs.enqueue("F27", "retry_dry_run", batch_id=d.name)
    retried = W.run_once()
    assert (retried["status"], retried["error"], retried["batch_id"]) == ("done", None, d.name)
    assert B.read_meta(d)["status"] == B.SIAP


def test_rebuild_makes_a_new_batch_from_the_im_kept_in_the_newest(store, make_batch):
    first = make_batch(0)
    sf_jobs.enqueue("F27", "rebuild", params={"upload": "u2", "from_batch": first.name, "im_name": store.im.name})
    done = W.run_once()
    assert done["status"] == "done" and done["batch_id"] != first.name
    meta = B.read_meta(store.root / done["batch_id"])
    assert meta["input_sha256"] == B.read_meta(first)["input_sha256"] and meta["source"] == "im"
    assert B.latest_batch(store.root).name == done["batch_id"]


def test_a_job_left_running_is_interrupted_and_its_batch_put_right(store, make_batch):
    d = make_batch(0)
    meta = B.read_meta(d)
    meta["status"] = B.SEDANG   # an upload whose worker died half way
    meta["upload"] = {"attempt": 1, "files": "upload_1", "by": "operator", "step": "1 Product2"}
    B.write_meta(d, meta)
    job = sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="main")
    assert sf_jobs.claim()["id"] == job["id"]
    W.recover()
    after = sf_jobs.get(job["id"])
    assert after["status"] == "interrupted" and after["error"] == W.INTERRUPTED
    meta = B.read_meta(d)
    assert meta["status"] == B.SEBAGIAN and meta["upload"]["interrupted"] is True
    assert sf_jobs.active("F27") is None   # the season is free again


def test_the_worker_refuses_an_upload_job_while_uploads_are_off(store, make_batch, monkeypatch):
    d = make_batch(0)
    monkeypatch.setattr(B, "upload_batch", lambda *a, **k: pytest.fail("the worker called the engine's upload"))
    monkeypatch.setattr(S, "connect", lambda target: pytest.fail("the worker logged in for an upload"))
    sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="main")   # as if the API had let it through
    job = W.run_once()
    assert (job["status"], job["error"]) == ("failed", "Uploads to Salesforce are switched off")
    assert B.read_meta(d)["status"] == B.SIAP and store.sf.writes == []


def test_with_uploads_on_an_upload_job_sends_the_batch(store, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)
    sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="main")
    job = W.run_once()
    assert (job["status"], job["error"], job["progress"]) == ("done", None, {"phase": "uploading"})
    meta = B.read_meta(d)
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["by"] == "operator"
    assert store.sf.writes   # the fake org, and only the fake org, got the records


def test_an_engine_refusal_fails_the_job_with_its_message(store, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    old = make_batch(0)
    make_batch(1)
    sf_jobs.enqueue("F27", "upload", batch_id=old.name, part="main")
    job = W.run_once()
    assert job["status"] == "failed" and "usang" in job["error"]
    assert store.sf.writes == []
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_worker.py -q`
  → `1 error` (`ModuleNotFoundError: No module named 'app.im2sf_worker'`).
- [ ] **Step 3: Implement** — `backend/app/im2sf_worker.py`:
```python
"""The Salesforce upload's worker: the second process in the backend container.

    python -m app.im2sf_worker

Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3. It takes the oldest queued job
(sf_jobs.claim), runs it with the im2sf engine and stores the outcome, one job at a time; the engine's own file
locks (create.lock, upload.lock, batch.lock) still guard every batch. backend/start.sh starts it in a restart loop.
In development uvicorn reloads on an edit and this does not: after changing it, `docker compose restart backend`.

On start, a job left running belongs to a worker that died: it becomes interrupted, and the engine's
mark_interrupted turns a batch left in sedang_upload into sebagian_gagal. It may have written to Salesforce, so it
can be uploaded again: records are matched, and only what is missing or different is sent.

The upload hold, layer 2 (spec §6): an upload job is refused unless IM2SF_UPLOADS_ENABLED is true, whatever the
API let through. The engine (layer 3, im2sf/hold.py) refuses on its own as well.
"""
import logging
import shutil
import time
from pathlib import Path

from im2sf import batch as B
from im2sf import hold, salesforce
from im2sf.season import load_season

from . import db, sf_jobs, sf_sources
from .settings import settings

log = logging.getLogger("im2sf-worker")

POLL_SECONDS = 2
INTERRUPTED = "The worker stopped while this job ran (PDM restarted); run it again"
STORED_PREFIX = "input - "   # the engine keeps the IM in the batch as "input - <name>"
PARTS = {"main": B.UTAMA, "selected": B.PILIHAN}


def season_root(season):
    """The season's folder in the batch store: <IM2SF_DATA_DIR>/<the season file's "season">, e.g. …/F27."""
    return Path(settings.im2sf_data_dir) / load_season(season).season


def recover():
    """Jobs left running become interrupted, and the engine puts their season's batches right."""
    for job in sf_jobs.interrupt_running(INTERRUPTED):
        log.warning("job %s (%s, %s) was interrupted", job["id"], job["kind"], job["season"])
        try:
            root = season_root(job["season"])
            if job["params"].get("upload"):
                shutil.rmtree(root / ".uploads" / job["params"]["upload"], ignore_errors=True)
            if root.is_dir():
                # mark_interrupted wants upload.lock held: then no upload is running in the season
                with B.file_lock(root / B.LOCK, B.LOCK_WAIT, "upload.lock is held"):
                    B.mark_interrupted(root)
        except Exception:
            log.exception("could not put the batches of %s right", job["season"])


def run_job(job, connect):
    """Run one claimed job with the engine. Returns (status, error, batch_id)."""
    season, root = job["season"], season_root(job["season"])
    if job["kind"] == "upload":
        if not hold.uploads_enabled():   # the hold, layer 2
            return "failed", sf_jobs.UPLOADS_OFF, job["batch_id"]
        sf_jobs.set_progress(job["id"], {"phase": "uploading"})
        keys = job["params"].get("keys") if job["part"] == "selected" else None
        B.upload_batch(root / job["batch_id"], sf_jobs.OPERATOR, connect, part=PARTS[job["part"]], keys=keys)
        return "done", None, job["batch_id"]
    if job["kind"] == "retry_dry_run":
        sf_jobs.set_progress(job["id"], {"phase": "dry_run"})
        meta = B.retry_dry_run(root / job["batch_id"], connect)
        return ("failed" if meta.get("error") else "done"), meta.get("error"), job["batch_id"]
    # create, rebuild: a new batch from an IM staged in <season>/.uploads/<upload>/
    sf_jobs.set_progress(job["id"], {"phase": "building"})
    params = job["params"]
    folder = root / ".uploads" / params["upload"]
    try:
        if job["kind"] == "rebuild":
            folder.mkdir(parents=True, exist_ok=True)
            shutil.copy2(root / params["from_batch"] / (STORED_PREFIX + params["im_name"]),
                         folder / params["im_name"])
        batch_dir = B.create_batch(season, salesforce.default_target(), connect,
                                   input_path=folder / params["im_name"], output_root=settings.im2sf_data_dir,
                                   created_by=sf_jobs.OPERATOR)
    finally:
        shutil.rmtree(folder, ignore_errors=True)   # the batch keeps its own copy of the IM
    sf_sources.record_source(batch_dir, sf_sources.IM)
    meta = B.read_meta(batch_dir)
    return ("failed" if meta.get("error") else "done"), meta.get("error"), batch_dir.name


def run_once(connect=None):
    """Claim and run the oldest queued job; the job as it ended, or None when nothing waits."""
    job = sf_jobs.claim()
    if job is None:
        return None
    log.info("job %s: %s %s", job["id"], job["kind"], job["season"])
    try:
        status, error, batch_id = run_job(job, connect or salesforce.connect)
    except Exception as exc:
        log.exception("job %s failed", job["id"])
        status, error, batch_id = "failed", str(exc) or type(exc).__name__, job["batch_id"]
    sf_jobs.finish(job["id"], status, error, batch_id)
    return sf_jobs.get(job["id"])


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    db.pool.open(wait=True)
    recover()
    log.info("waiting for jobs")
    while True:
        try:
            if run_once() is None:
                time.sleep(POLL_SECONDS)
        except Exception:   # the database went away: wait, then carry on
            log.exception("worker loop")
            time.sleep(POLL_SECONDS * 5)


if __name__ == "__main__":
    main()
```
- [ ] **Step 4:** the same pytest command → `7 passed`
- [ ] **Step 5:** `git add backend/app/im2sf_worker.py backend/tests/sf_upload/test_sf_worker.py && git commit -m "feat(sf-upload): the im2sf worker, with the upload hold's second layer"`

### Task 7: `start.sh` and the compose files

**Files:** Create `backend/start.sh`; Modify `backend/Dockerfile`, `docker-compose.yml`, `docker-compose.dev.yml`.

- [ ] **Step 1:** `backend/start.sh`:
```sh
#!/bin/sh
# The backend container's two processes (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3):
#   - the im2sf worker (python -m app.im2sf_worker) in the background, started again 5 s after it stops;
#   - uvicorn, the API, in the foreground: exec, so it receives the container's signals.
# The migrations run first, so neither starts on an old schema.
#
# Production: the image's CMD and docker-compose.yml run it as it is.
# Development (docker-compose.dev.yml): `sh /app/start.sh --reload`. The arguments go to uvicorn, so the API
# reloads on an edit; the worker does not: after changing it, `docker compose restart backend`.
set -e

alembic upgrade head

(
  while true; do
    python -m app.im2sf_worker || true
    echo "start.sh: the im2sf worker stopped; starting it again in 5 s" >&2
    sleep 5
  done
) &

exec uvicorn app.main:app --host 0.0.0.0 --port 8080 "$@"
```
- [ ] **Step 2:** `backend/Dockerfile` — the `mkdir` and the `CMD` become:
```dockerfile
# Photos and the Salesforce upload's batch store live here; the compose file
# mounts a named volume over each.
RUN mkdir -p /app/data/uploads /app/data/im2sf

EXPOSE 8080

# Migrations, the im2sf worker, then the API (start.sh).
CMD ["sh", "/app/start.sh"]
```
- [ ] **Step 3:** `docker-compose.yml`, service `backend` — after `build: ./backend` add:
```yaml
    # Migrations, the Salesforce upload's worker, then the API: two processes
    # in one container (backend/start.sh; spec
    # docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §4.3).
    command: ["sh", "/app/start.sh"]
```
  after `GCS_CREDENTIALS: ${GCS_CREDENTIALS:-}` add:
```yaml
      # Bali time: the Salesforce upload names its batch folders after the
      # local time they were made (spec §4.6).
      TZ: Asia/Makassar
```
  after `- imports:/app/import` add:
```yaml
      # The Salesforce upload's batch store (spec §4.4): per season, every
      # batch's IM, templates, findings, dry-run and upload logs. The upload
      # logs are the only record of what was sent, so back this up alongside
      # pg_dump.
      - im2sf-data:/app/data/im2sf
```
  and the top-level `volumes:` gets `im2sf-data:` after `imports:`.
- [ ] **Step 4:** `docker-compose.dev.yml`, service `backend` — the `command: >` block (the `sh -c "alembic upgrade head && uvicorn … --reload"` one) becomes:
```yaml
    # backend/start.sh, as in production, with uvicorn's --reload. The im2sf
    # worker it also starts does not reload: after changing it,
    # `docker compose restart backend`.
    command: ["sh", "/app/start.sh", "--reload"]
```
  and the comment over `- ./backend:/app` becomes:
```yaml
      # The source, so uvicorn --reload sees an edit. The uploads and
      # im2sf-data volumes from the base file still mount over
      # /app/data/uploads and /app/data/im2sf.
```
  (Compose merges a service's `volumes` by mount path, so the base file's named volumes stay in the dev stack.)
- [ ] **Step 5:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml config | grep -nE "start.sh|--reload|im2sf|TZ:"`
  Expected (line numbers may differ):
```text
9:      - /app/start.sh
10:      - --reload
38:      TZ: Asia/Makassar
68:        source: im2sf-data
69:        target: /app/data/im2sf
133:  im2sf-data:
134:    name: im-matrix-master-app_im2sf-data
```
  and `docker compose -f docker-compose.yml config | grep -nE "start.sh|im2sf|TZ:"` shows the same without `--reload`.
- [ ] **Step 6: Recreate the dev backend** (it reads the new command, volume and TZ only when recreated):
  `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build backend`
  → `Container im-matrix-master-app-backend-1  Started`. A recreated container has lost the test tools installed
  by hand: `docker compose exec -T backend pip install -q -r requirements-dev.txt`
- [ ] **Step 7: Check both processes**
  - `docker compose logs backend 2>&1 | grep -E "im2sf-worker|Uvicorn running"` →
    `… im2sf-worker INFO waiting for jobs` and `INFO:     Uvicorn running on http://0.0.0.0:8080 (Press CTRL+C to quit)`
  - `docker compose exec -T backend sh -c 'date +%Z && ls -d /app/data/im2sf'` → `WITA` and `/app/data/im2sf`
  - `docker volume ls --format '{{.Name}}' | grep im2sf` → `im-matrix-master-app_im2sf-data`
  - `curl -s localhost:8085/api/health` → `{"status":"ok","dev":true,"database":"ok","db_name":"im_master"}`
- [ ] **Step 8: Restart by hand** — `docker compose restart backend`, wait a few seconds, then
  `docker compose logs --since 1m backend 2>&1 | grep "waiting for jobs"` → one line (the worker came back).
- [ ] **Step 9:** `git add backend/start.sh backend/Dockerfile docker-compose.yml docker-compose.dev.yml && git commit -m "feat(sf-upload): start.sh runs the im2sf worker beside the API; batch store volume, Bali time"`

### Task 8: The whole suite

- [ ] **Step 1:** `docker compose exec -T backend python -m pytest tests -q` → `302 passed, 3 skipped`
  (284 before, plus 18 in `tests/sf_upload`).
- [ ] **Step 2:** `docker compose exec -T db psql -U im_master -d im_master -Atc "select count(*) from im2sf_jobs"`
  → `0`: no test wrote to the real table.
- [ ] **Step 3:** `git status --short` → the same untracked files as in Task 0, nothing modified. Nothing to commit.
