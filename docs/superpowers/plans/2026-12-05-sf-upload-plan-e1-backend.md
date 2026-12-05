# Salesforce upload in PDM — Plan E1: Release 2 backend — reps samples and swatches

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The backend of Release 2: the jobs table takes reps sample uploads (`part = sample`) and a new job kind
(`sample_list`: a new reps sample list is stored, then the newest batch is made again with it); the worker runs both,
and runs jobs of two seasons side by side (products and swatches); `/api/sf` gets the season's sample list
(`GET/POST /{season}/samples`), the batch's reps samples per group (`…/sample-preview`), `?part=main|sample` on the
Step 1–4 tables, values, keys and skipped rows, the samples on the batch card, *Upload samples* (`part = sample`,
`collections`), *Upload selected* for main products only, and the sample attempts in History. Swatches (`F27-SWATCH`)
need nothing new here: they are their own season on the same routes.

**Architecture:** Spec `docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` §2 D10–D14, §3 (Release 2,
2026-12-05), §4.3, §5, §6. A new migration `0039_im2sf_sample_part` widens 0038's two CHECKs (0038 is applied in the
dev database and stays as it is). `backend/app/sf_samples.py` checks, stores and describes the season's sample list
(`<IM2SF_DATA_DIR>/<season>/daftar_sample.json` + `daftar_sample.meta.json`, the old uploader's files). The worker
(`app/im2sf_worker.py`) gets the `sample_list` job and `part = sample`, and claims up to two jobs at once, each in a
thread (the jobs table never holds two of one season). The router (`app/routers/sf_upload.py`) gets the routes and
fields above. Nothing under `backend/im2sf/` changes: the engine already has samples (`samples.py`, `batch.py`
`sample_preview`, `check_sample_uploadable`, `upload_batch(part=SAMPLE, collections=…)`), byte-identical to the old
uploader. The screens are Plan E2.

**Tech Stack:** FastAPI 0.115, psycopg 3.2 + psycopg_pool 3.3, Alembic 1.14, the im2sf engine (pandas 2.2.2),
pytest 8.4, httpx 0.28.1 (FastAPI's TestClient), Docker Compose (dev).

**Rules for every task**
- Local only: branch `feat/sf-upload`, commits stay local, **no push**. Plain commit messages, **no Co-Authored-By
  lines** (nor any other line naming Claude).
- **No Salesforce writes, ever** (spec D5). **The running dev backend has `IM2SF_UPLOADS_ENABLED=true` and real
  production credentials in `.env`.** So: tests use the fakes only (`tests/sf_upload/conftest.py` fails any real
  login and unsets the flag); against the running stack only **read-only GETs** — never post an upload, never upload
  a sample list, never enqueue a create, rebuild, sample_list or upload job (no `POST` to `/api/sf/…` at all), never
  run the worker by hand.
- Tests never touch PDM's data: the jobs live in the scratch schema `im2sf_test` (made from migrations 0038 and 0039,
  dropped at the end of the session), the batch store and season files in `tmp_path`.
- **No seeded sample list** (spec D12): nothing in this plan copies a sample list (`raw-23-Nov.json` or any other)
  into the batch store, the image or the repository.
- Do not modify anything under `/Users/webadmin/Dzawil/UPLOADS FALL` or `backend/im2sf/`. Do not edit
  `0038_im2sf_jobs.py` (it is applied in the dev database). Renumbering 0039 against dev's own 0038–0041 is a
  separate, later step, not part of this plan.
- Only this checkout's containers (compose project `im-matrix-master-app`: `backend`, `web`, `db`).
- Commands run from `/Users/webadmin/Dzawil/im-matrix-master-app`. Tests run in the backend container:
  `docker compose exec -T backend python -m pytest tests -q`

## Decisions where the brief and the spec are open (E1 and E2)

| Point | Decision |
|---|---|
| Migration | `0039_im2sf_sample_part` on top of 0038: drops and re-adds `im2sf_jobs_kind_check` (+ `sample_list`) and `im2sf_jobs_part_check` (+ `sample`), Postgres's own names for 0038's inline CHECKs (checked with `\d im2sf_jobs`). `im2sf_jobs_check` (only an upload has a part) and the one-job-per-season index are unchanged. The downgrade deletes the rows 0038 would refuse first. Its statements are a list, like 0038's, and the test fixture applies both. |
| "Sample list stored → reprocess" | One job, kind `sample_list`: the API checks the `.json` at once (422 in the engine's words for a file that is not a sample list) and stages it in `<season>/.uploads/<id>/`; the worker stores it as the season's list (with its meta) and then makes the newest batch again from that batch's IM, like *Process again*. With no batch (or a batch without its IM) the job only stores the list. So the list never changes under a running build, and one job per season holds (409 `job_running`). |
| The list's meta | `{name, by, at, colours, styles}` as the old uploader wrote it; `by` is `operator` (PDM has no accounts), `at` the engine's local time. `GET /{season}/samples` → `{list: …}` or `{list: null}`. 5 MB at most (the old limit). A swatch season answers 409 "F27 SWATCH has no reps samples". |
| `?part=` | `main` or `sample` (PDM's words, mapped to the engine's `utama` / `sample` with `batch.is_sample`), on `…/rows`, `…/values`, `…/keys`, `…/skipped`; none: both (the API as before); anything else 422. Findings (`…/issues`) are not split: the IM check files a sample finding under the main collection, so the page picks the sample codes instead (E2). |
| Upload selected | Main products only: a sample key in `keys` is 422 "Reps samples go with Upload samples, not Upload selected" (the engine's `check_pilihan_uploadable` accepts samples, and the engine stays as it is). |
| Upload samples | `{part: "sample", collections?, confirm}`; `collections` only with `part=sample`; checked by the engine's `check_sample_uploadable` (newest batch, no pricebook problem, no held sample in a chosen group, IM unchanged); the job's params hold the chosen groups as the engine names them (`["FALL SAMPLE"]`). A batch without samples is 409 "This batch has no reps samples". The hold (403 `uploads_off`) still comes first, and `wip` refuses as for products. |
| The batch card | Adds `has_samples`, `sample` (the engine's record: status, held, upload, history, collections), `can_upload_sample` (uploads on, newest, not WIP, nothing uploading, dry-run clean, at least one group without a held sample), `edits_main` / `edits_sample`, and `dry_run_steps_sample`. `dry_run_steps` now counts the main products' rows only (from the dry-run log's Log sheet), so *Upload all*'s confirm no longer counts the samples it does not send. |
| History | `attempts` lists the sample attempts too (`part: "sample"`, `files: upload_sample_<n>`, with `collections`); a running sample upload's job shows the sample record's live `step`. |
| Parallel jobs | `PARALLEL = 2` threads in the one worker process (not two processes: a second process's start-up `recover()` would mark the first one's running job interrupted). Never two jobs of one season (the index), so product and swatch jobs run side by side, as the old uploader did. |
| Swatches | Nothing new in the backend: `F27-SWATCH` is a season file with `kind: swatch` (already in `/api/sf/me`) and its own folder `F27 SWATCH/`. The page derives it (E2). |
| Tabs (E2) | *Products · Reps samples · Swatches* above *Review · History · Edit log*. Each tab is its own `SfSeason` (Products and Reps samples on PDM's season, Swatches on the swatch season), so switching tabs starts clean. |
| Reps samples tab (E2) | A card instead of the batch card: the list in use or "No sample list yet", *Upload sample list (.json)* (confirmed, then the job), the batch, samples, held, the samples' dry-run per object, status per group, the held samples with their product's codes, the last sample upload, *Upload samples*. Findings: only the sample codes (`DAFTAR_SAMPLE_BELUM_ADA`, `DAFTAR_SAMPLE_RUSAK`, `REPS_SHOPIFY_ONLY`, `SAMPLE_DARI_BARIS_DAFTAR`, `SAMPLE_GANDA`, `SAMPLE_TIDAK_KETEMU`) plus PRICEBOOK when it blocks, without *Show*. The table: `part=sample`, no tick boxes and no *Upload selected / Upload all* (samples go per group; no "selected samples" upload — not in the brief). |
| Upload samples dialog (E2) | Its own dialog (`SfSampleDialog`), not `ConfirmDialog`, whose message sits in a `<p>` that cannot hold a list: a tick box per group (held ones disabled), first ticked: the groups that can go and were not uploaded yet (the old uploader's default), what they send, "cannot be undone". Opened only after `uploadBlocked({…, part: 'sample'})` says yes; the request is made from its confirm only. |
| Swatches tab (E2) | `swatchSeason(me, season)`: `${season}-SWATCH` when `/me` lists it with `kind: swatch` (or with an error, to show it); else "No swatch settings for {season} yet". `writeSeason` stays called from the season picker only. The batch card's IM button reads *Upload IM swatch*. |
| Products tab (E2) | Unchanged except: the table asks `part=main` (no sample rows, *Select all filtered* never picks a sample), the batch card's "Last upload" is the main products' last attempt, and *Upload all*'s confirm counts `edits_main` and says the reps samples do not go. Its findings stay all codes. |

## Files

| File | Responsibility |
|---|---|
| `backend/migrations/versions/0039_im2sf_sample_part.py` (create) | `part = sample`, `kind = sample_list` |
| `backend/app/sf_jobs.py` (modify) | `PARTS` with `sample`; the kinds and parts documented |
| `backend/app/sf_samples.py` (create) | the season's sample list: check (API), store (worker), info |
| `backend/app/im2sf_worker.py` (modify) | `sample_list` jobs, `part = sample` with `collections`, two jobs at once |
| `backend/app/routers/sf_upload.py` (modify) | `?part=`, `…/sample-preview`, the card's sample fields, `…/samples`, Upload samples, Upload selected main only, sample attempts and steps |
| `backend/tests/sf_upload/conftest.py` (modify) | the scratch schema from 0038 and 0039; the `samples` fixture |
| `backend/tests/sf_upload/test_sf_jobs.py` (modify) | sample uploads and sample_list jobs in the table |
| `backend/tests/sf_upload/test_sf_worker.py` (modify) | the sample_list job; two seasons side by side |
| `backend/tests/sf_upload/test_sf_api_samples.py` (create) | the API of Release 2 |

---

### Task 0: Baseline

- [ ] **Step 1:** `git branch --show-current && git status --short`
  Expected: `feat/sf-upload`; untracked `?? backend/scripts/backfill_bom_sf.py` and `?? marketing-calendar.md`, and —
  unless they were committed — ` M docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` and the two plan
  files `?? docs/superpowers/plans/2026-12-05-sf-upload-plan-e1-backend.md`, `…-e2-ui.md`. No other modified file.
- [ ] **Step 2:** `docker compose exec -T backend alembic current` → `0038_im2sf_jobs (head)`
- [ ] **Step 3:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `352 passed, 3 skipped, 1 warning in …`
- [ ] **Step 4:** note the jobs as they are (Task 7 checks nothing was added):
  `docker compose exec -T db psql -U im_master -d im_master -Atc "select count(*), count(*) filter (where status in ('queued','running')) from im2sf_jobs"`
  Expected: `<N>|0` (`1|0` on 2026-12-05). Write `<N>` down.

### Task 1: The jobs table takes reps sample uploads and the sample list job

**Files:** Create `backend/migrations/versions/0039_im2sf_sample_part.py`; Modify `backend/tests/sf_upload/conftest.py`,
`backend/app/sf_jobs.py`; Test `backend/tests/sf_upload/test_sf_jobs.py`.

- [ ] **Step 1: Failing test** — append to the end of `backend/tests/sf_upload/test_sf_jobs.py` (after two blank lines):
```python
def test_a_sample_upload_and_a_sample_list_are_jobs_too():
    upload = sf_jobs.enqueue("F27", "upload", batch_id="2026-01-02_100000", part="sample",
                             params={"collections": ["FALL SAMPLE"]})
    assert (upload["part"], upload["params"]) == ("sample", {"collections": ["FALL SAMPLE"]})
    sf_jobs.finish(upload["id"], "done")
    stored = sf_jobs.enqueue("F27", "sample_list", params={"upload": "u1", "name": "raw.json"})
    assert (stored["kind"], stored["part"]) == ("sample_list", None)
    sf_jobs.finish(stored["id"], "done")
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "sample_list", part="sample")    # only an upload has a part
    with pytest.raises(psycopg.errors.CheckViolation):
        sf_jobs.enqueue("F27", "upload", part="swatch")
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_jobs.py -q 2>&1 | tail -3`
  Expected:
```text
=========================== short test summary info ============================
FAILED tests/sf_upload/test_sf_jobs.py::test_a_sample_upload_and_a_sample_list_are_jobs_too
1 failed, 6 passed in …
```
  (above it: `psycopg.errors.CheckViolation: new row for relation "im2sf_jobs" violates check constraint "im2sf_jobs_part_check"`:
  0038 refuses `part = 'sample'`).
- [ ] **Step 3: The migration** — create `backend/migrations/versions/0039_im2sf_sample_part.py`:
```python
"""im2sf_jobs: reps sample uploads and the sample list job (Release 2).

Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §3, §4.3 (Release 2, 2026-12-05). Two kinds of
row that 0038's CHECKs refused:
- part 'sample': an upload of the reps samples (the "<COLLECTION> SAMPLE" groups), apart from the main products;
- kind 'sample_list': a new reps sample list is made the season's list, then the newest batch is processed again
  with it (the UPLOADS FALL dashboard's save_sample_list + rebuild, as one job).

0038 is applied as it is and stays as it is; this widens its two CHECKs. They were written inline, so Postgres named
them im2sf_jobs_kind_check and im2sf_jobs_part_check. The rule that only an upload has a part (im2sf_jobs_check) and
one job per season (im2sf_jobs_one_per_season) do not change.

The statements are a list so the tests can make the same table in a scratch schema, after 0038's
(tests/sf_upload/conftest.py).

Revision ID: 0039_im2sf_sample_part
Revises: 0038_im2sf_jobs
Create Date: 2026-12-05
"""
from alembic import op

revision = "0039_im2sf_sample_part"
down_revision = "0038_im2sf_jobs"
branch_labels = None
depends_on = None

STATEMENTS = [
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_kind_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_kind_check"
    " CHECK (kind IN ('create', 'rebuild', 'retry_dry_run', 'upload', 'sample_list'))",
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_part_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_part_check CHECK (part IN ('main', 'selected', 'sample'))",
]

# Back to 0038's CHECKs: the rows they refuse go first (the batches keep their own record of every upload).
DOWNGRADE = [
    "DELETE FROM im2sf_jobs WHERE kind = 'sample_list' OR part = 'sample'",
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_kind_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_kind_check"
    " CHECK (kind IN ('create', 'rebuild', 'retry_dry_run', 'upload'))",
    "ALTER TABLE im2sf_jobs DROP CONSTRAINT im2sf_jobs_part_check",
    "ALTER TABLE im2sf_jobs ADD CONSTRAINT im2sf_jobs_part_check CHECK (part IN ('main', 'selected'))",
]


def upgrade() -> None:
    for statement in STATEMENTS:
        op.execute(statement)


def downgrade() -> None:
    for statement in DOWNGRADE:
        op.execute(statement)
```
- [ ] **Step 4: The scratch schema from both migrations** — in `backend/tests/sf_upload/conftest.py`
(1/3) replace
```python
- the jobs live in a scratch schema (im2sf_test) made from migration 0038's own statements, so the real
```
with
```python
- the jobs live in a scratch schema (im2sf_test) made from migrations 0038 and 0039's own statements, so the real
```
(2/3) replace
```python
MIGRATION = Path(__file__).resolve().parents[2] / "migrations" / "versions" / "0038_im2sf_jobs.py"
```
with
```python
MIGRATIONS = Path(__file__).resolve().parents[2] / "migrations" / "versions"
# im2sf_jobs as the database has it: 0038 made it, 0039 widened its CHECKs for the reps samples.
JOBS_MIGRATIONS = ("0038_im2sf_jobs", "0039_im2sf_sample_part")
```
(3/3) replace
```python
    spec = importlib.util.spec_from_file_location("migration_0038_im2sf_jobs", MIGRATION)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    with psycopg.connect(**settings.conninfo, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")
        conn.execute(f"CREATE SCHEMA {SCHEMA}")
        conn.execute(f"SET search_path TO {SCHEMA}")
        for statement in migration.STATEMENTS:
            conn.execute(statement)
```
with
```python
    statements = []
    for name in JOBS_MIGRATIONS:
        spec = importlib.util.spec_from_file_location(f"migration_{name}", MIGRATIONS / f"{name}.py")
        migration = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migration)
        statements += migration.STATEMENTS
    with psycopg.connect(**settings.conninfo, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")
        conn.execute(f"CREATE SCHEMA {SCHEMA}")
        conn.execute(f"SET search_path TO {SCHEMA}")
        for statement in statements:
            conn.execute(statement)
```
- [ ] **Step 5:** in `backend/app/sf_jobs.py`
(1/2) replace
```python
PDM has no accounts, so every job is requested by the word "operator" (spec §4.5).
"""
```
with
```python
Kinds: create, rebuild, retry_dry_run, upload and (Release 2) sample_list, a new reps sample list stored and the
newest batch processed again with it. An upload names its part: main (every main product), selected (the products
in params "keys") or (Release 2) sample (the reps sample groups in params "collections").

PDM has no accounts, so every job is requested by the word "operator" (spec §4.5).
"""
```
(2/2) replace
```python
PARTS = ("main", "selected")
```
with
```python
PARTS = ("main", "selected", "sample")
```
- [ ] **Step 6:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_jobs.py -q 2>&1 | tail -1` → `7 passed in …`
- [ ] **Step 7:** `docker compose exec -T backend alembic upgrade head 2>&1 | tail -1`
  Expected: `INFO  [alembic.runtime.migration] Running upgrade 0038_im2sf_jobs -> 0039_im2sf_sample_part, im2sf_jobs: reps sample uploads and the sample list job (Release 2).`
- [ ] **Step 8:** the way back works (0039's own rows only would be deleted; there are none), and forward again:
  `docker compose exec -T backend sh -c "alembic downgrade -1 && alembic upgrade head && alembic current" 2>&1 | tail -1` → `0039_im2sf_sample_part (head)`
- [ ] **Step 9:** `docker compose exec -T db psql -U im_master -d im_master -c "\d im2sf_jobs" | grep -E "kind_check|part_check"`
  Expected:
```text
    "im2sf_jobs_kind_check" CHECK (kind = ANY (ARRAY['create'::text, 'rebuild'::text, 'retry_dry_run'::text, 'upload'::text, 'sample_list'::text]))
    "im2sf_jobs_part_check" CHECK (part = ANY (ARRAY['main'::text, 'selected'::text, 'sample'::text]))
```
- [ ] **Step 10:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `353 passed, 3 skipped, 1 warning in …`
- [ ] **Step 11:** `git add backend/migrations/versions/0039_im2sf_sample_part.py backend/tests/sf_upload/conftest.py backend/app/sf_jobs.py backend/tests/sf_upload/test_sf_jobs.py && git commit -m "feat(sf-upload): the jobs table takes reps sample uploads and the sample list job"`

### Task 2: The season's sample list, and the worker's sample jobs

**Files:** Create `backend/app/sf_samples.py`; Modify `backend/app/im2sf_worker.py`,
`backend/tests/sf_upload/conftest.py`; Test `backend/tests/sf_upload/test_sf_worker.py`.

- [ ] **Step 1: The `samples` fixture** (the API tests of Tasks 4–6 use it too) — in `backend/tests/sf_upload/conftest.py`
(1/2) replace
```python
from test_build import sample_rows, season_file, write_im  # noqa: E402
```
with
```python
from test_build import sample_list, sample_rows, season_file, write_im  # noqa: E402
```
(2/2) replace
```python
def bearer(role):
```
with
```python
@pytest.fixture
def samples(store):
    """samples(colours): the season's reps sample list in the batch store, where the sample_list job puts it
    (default: one sample, BOO CREW CHUNKY BLACK, in FALL SAMPLE). Batches made after it have reps samples."""
    def write(colours=(("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"]),)):
        store.root.mkdir(parents=True, exist_ok=True)
        return sample_list(store.root, list(colours), "daftar_sample.json")
    return write


def bearer(role):
```
- [ ] **Step 2: Failing tests** — in `backend/tests/sf_upload/test_sf_worker.py`
replace
```python
from app import im2sf_worker as W
from app import sf_jobs
```
with
```python
from app import im2sf_worker as W
from app import sf_jobs, sf_samples
```
  and append to its end (after two blank lines):
```python
def test_a_sample_list_job_stores_the_list_and_makes_the_newest_batch_again(store, make_batch, samples):
    first = make_batch(0)
    assert B.read_meta(first)["samples_file"] is None   # no list yet: no reps samples
    listed = samples()   # written where the API stages it, then moved
    folder = store.root / ".uploads" / "s1"
    folder.mkdir(parents=True)
    listed.rename(folder / "daftar_sample.json")
    sf_jobs.enqueue("F27", "sample_list", params={"upload": "s1", "name": "raw-F27.json"})
    done = W.run_once()
    assert (done["status"], done["error"], done["progress"]) == ("done", None, {"phase": "building"})
    assert done["batch_id"] != first.name and B.latest_batch(store.root).name == done["batch_id"]
    meta = B.read_meta(store.root / done["batch_id"])
    assert meta["samples_file"] == "daftar_sample.json" and meta["dry_run_sample"]["insert"] == 1
    assert meta["input_sha256"] == B.read_meta(first)["input_sha256"]   # the same IM, made again
    info = sf_samples.info(store.root)
    assert (info["name"], info["by"], info["colours"], info["styles"]) == ("raw-F27.json", "operator", 1, 1)
    assert not folder.exists() and store.sf.writes == []


def test_a_sample_list_without_a_batch_is_kept_for_the_next_im(store, samples):
    folder = store.root / ".uploads" / "s1"
    folder.mkdir(parents=True)
    samples().rename(folder / "daftar_sample.json")
    sf_jobs.enqueue("F27", "sample_list", params={"upload": "s1", "name": "raw.json"})
    done = W.run_once()
    assert (done["status"], done["batch_id"], done["progress"]) == ("done", None, {"phase": "sample_list"})
    assert sf_samples.info(store.root)["colours"] == 1 and B.latest_batch(store.root) is None


def test_a_broken_sample_list_fails_the_job_and_changes_nothing(store, make_batch):
    d = make_batch(0)
    folder = store.root / ".uploads" / "s1"
    folder.mkdir(parents=True)
    (folder / "daftar_sample.json").write_text('{"styles": "no"}')
    sf_jobs.enqueue("F27", "sample_list", params={"upload": "s1", "name": "bad.json"})
    failed = W.run_once()
    assert failed["status"] == "failed" and "tidak berisi 'styles'" in failed["error"]
    assert sf_samples.info(store.root) is None and B.latest_batch(store.root) == d and not folder.exists()
```
- [ ] **Step 3:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_worker.py -q 2>&1 | tail -5`
  Expected:
```text
E   ImportError: cannot import name 'sf_samples' from 'app' (/app/app/__init__.py)
=========================== short test summary info ============================
ERROR tests/sf_upload/test_sf_worker.py
!!!!!!!!!!!!!!!!!!!! Interrupted: 1 error during collection !!!!!!!!!!!!!!!!!!!!
1 error in …
```
- [ ] **Step 4: The sample list** — create `backend/app/sf_samples.py`:
```python
"""The season's reps sample list (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §3, Release 2).

The list is the JSON made from the season's MATRIX MASTER: per style its sheet and colour groups, the colours above
the black line being the reps samples (im2sf/samples.py). A season has one list in use, next to its batches:
<IM2SF_DATA_DIR>/<season>/daftar_sample.json, with daftar_sample.meta.json beside it (name, by, at, colours,
styles). Every build reads it (im2sf/build.py sample_list_path) and keeps a copy in the batch.

The UPLOADS FALL dashboard stored a new list at once and then rebuilt the newest batch (dashboard/api/app.py
save_sample_list). Here the two are one job, kind sample_list: the API checks the file and stages it in
<season>/.uploads/<id>/ (check), the worker makes it the season's list (store), then processes the newest batch again.
So the list never changes under a build that is running, and one job per season holds for it as for any job.

A season has no list until an operator uploads one (user, 2026-12-05): nothing is seeded, and until then a build
has no reps samples (the warning DAFTAR_SAMPLE_BELUM_ADA).
"""
import json
import os
import shutil
from pathlib import Path

from im2sf import batch as B
from im2sf.samples import SAMPLE_LIST, SAMPLE_LIST_META, SampleListError, load_sample_list

MAX_MB = 5            # as UPLOADS FALL (MAX_SAMPLE_LIST_BYTES); the F27 list is 0.2 MB
STAGED = SAMPLE_LIST  # the staged file's name in its .uploads/<id>/ folder
EMPTY = "The sample list has no colours above the black line"


def summary(entries):
    """How big a list is: its colours (the reps samples it names) and styles."""
    return {"colours": len(entries), "styles": len({(e["sheet"], e["style"]) for e in entries})}


def check(source, name, folder, max_mb=MAX_MB):
    """Stage an uploaded sample list as ``folder``/daftar_sample.json and check it. Returns {name, colours,
    styles}. Raises ValueError, leaving nothing behind, for a name that is not .json, a file over ``max_mb`` MB, or a
    file that is not a sample list (the engine's SampleListError, in its words)."""
    name = Path(name or "").name.strip()
    if not name.lower().endswith(".json"):
        raise ValueError("The sample list must be a .json file")
    limit = max_mb * 1024 * 1024
    data = source.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f"The sample list is larger than {max_mb} MB")
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / STAGED
    try:
        path.write_bytes(data)
        entries = load_sample_list(path)
        if not entries:
            raise ValueError(EMPTY)
    except Exception:
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return {"name": name, **summary(entries)}


def store(staged, root, name, by, now=None):
    """Make the staged list the season's list in use (``root``: the season's folder) and write its meta. Returns the
    meta. Checked again first: a file that is not a sample list raises SampleListError and changes nothing."""
    entries = load_sample_list(staged)
    if not entries:
        raise SampleListError(EMPTY)
    meta = {"name": name, "by": by, "at": B.now_text(now), **summary(entries)}
    root.mkdir(parents=True, exist_ok=True)
    os.replace(staged, root / SAMPLE_LIST)   # .uploads/ is inside root: the same disk, so this is atomic
    tmp = root / f".{SAMPLE_LIST_META}.tmp"
    tmp.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, root / SAMPLE_LIST_META)
    return meta


def info(root):
    """The season's list in use, {name, by, at, colours, styles}, or None while it has none."""
    if not (root / SAMPLE_LIST).is_file():
        return None
    try:
        return json.loads((root / SAMPLE_LIST_META).read_text(encoding="utf-8"))
    except (OSError, ValueError):   # a list put there by hand
        return {"name": SAMPLE_LIST}
```
- [ ] **Step 5: The worker** — in `backend/app/im2sf_worker.py`
(1/3) replace
```python
from . import db, sf_jobs, sf_sources
```
with
```python
from . import db, sf_jobs, sf_samples, sf_sources
```
(2/3) replace
```python
PARTS = {"main": B.UTAMA, "selected": B.PILIHAN}
```
with
```python
PARTS = {"main": B.UTAMA, "selected": B.PILIHAN, "sample": B.SAMPLE}
```
(3/3) replace
```python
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
```
with
```python
    season, root = job["season"], season_root(job["season"])
    params = job["params"]
    if job["kind"] == "upload":
        if not hold.uploads_enabled():   # the hold, layer 2
            return "failed", sf_jobs.UPLOADS_OFF, job["batch_id"]
        sf_jobs.set_progress(job["id"], {"phase": "uploading"})
        B.upload_batch(root / job["batch_id"], sf_jobs.OPERATOR, connect, part=PARTS[job["part"]],
                       keys=params.get("keys") if job["part"] == "selected" else None,
                       collections=params.get("collections") if job["part"] == "sample" else None)
        return "done", None, job["batch_id"]
    if job["kind"] == "retry_dry_run":
        sf_jobs.set_progress(job["id"], {"phase": "dry_run"})
        meta = B.retry_dry_run(root / job["batch_id"], connect)
        return ("failed" if meta.get("error") else "done"), meta.get("error"), job["batch_id"]
    # create, rebuild, sample_list: a new batch from an IM staged in <season>/.uploads/<upload>/
    folder = root / ".uploads" / params["upload"]
    try:
        if job["kind"] == "sample_list":
            # the staged list becomes the season's list, then the newest batch is made again with it
            sf_jobs.set_progress(job["id"], {"phase": "sample_list"})
            sf_samples.store(folder / sf_samples.STAGED, root, params["name"], sf_jobs.OPERATOR)
            newest = B.latest_batch(root)
            stored = B.read_meta(newest).get("input_file") if newest else None
            if not stored or not (newest / stored).is_file():
                return "done", None, None   # no batch to process again: the next IM is built with the list
            params = {**params, "from_batch": newest.name, "im_name": stored.removeprefix(STORED_PREFIX)}
        sf_jobs.set_progress(job["id"], {"phase": "building"})
        if job["kind"] != "create":
            folder.mkdir(parents=True, exist_ok=True)
```
- [ ] **Step 6:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_worker.py -q 2>&1 | tail -1` → `10 passed in …`
- [ ] **Step 7:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `356 passed, 3 skipped, 1 warning in …`
- [ ] **Step 8:** `git add backend/app/sf_samples.py backend/app/im2sf_worker.py backend/tests/sf_upload/conftest.py backend/tests/sf_upload/test_sf_worker.py && git commit -m "feat(sf-upload): the sample list job stores the list and makes the newest batch again; sample uploads per group"`

The running worker does not reload: it picks this up when Task 7 restarts the backend. Until then nothing queues a
`sample_list` or sample upload job (no route does before Tasks 5 and 6, and the rules forbid posting one).

### Task 3: Jobs of two seasons side by side

**Files:** Modify `backend/app/im2sf_worker.py`; Test `backend/tests/sf_upload/test_sf_worker.py`.

- [ ] **Step 1: Failing test** — in `backend/tests/sf_upload/test_sf_worker.py`
replace
```python
"""The worker (spec §4.3, §6 layer 2, §9): jobs run with the engine, against the fake org."""
import pytest
```
with
```python
"""The worker (spec §4.3, §6 layer 2, §9): jobs run with the engine, against the fake org."""
import threading

import pytest
from test_build import season_file
```
  and append to its end (after two blank lines):
```python
def test_jobs_of_two_seasons_run_side_by_side(store, monkeypatch):
    """Product and swatch jobs may run at the same time (Release 2): one job per season, PARALLEL at once."""
    other = store.tmp / "other"
    other.mkdir()
    season_file(other, season="F28").rename(store.tmp / "seasons" / "F28.json")
    stage(store, "u1")
    staged = store.tmp / "data" / "F28" / ".uploads" / "u2"
    staged.mkdir(parents=True)
    (staged / store.im.name).write_bytes(store.im.read_bytes())
    both = threading.Barrier(2, timeout=30)

    def connect(target):   # each dry-run waits here for the other: only two jobs running together get past
        both.wait()
        return store.connect(target)
    monkeypatch.setattr(S, "connect", connect)
    a = sf_jobs.enqueue("F27", "create", params={"upload": "u1", "im_name": store.im.name})
    b = sf_jobs.enqueue("F28", "create", params={"upload": "u2", "im_name": store.im.name})
    threads = W.start_more([])
    assert len(threads) == W.PARALLEL == 2
    for t in threads:
        t.join(60)
    assert [(sf_jobs.get(j["id"])["status"], sf_jobs.get(j["id"])["error"]) for j in (a, b)] == [
        ("done", None), ("done", None)]
    assert W.start_more([]) == []   # nothing else waits
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_worker.py -q 2>&1 | tail -4`
  Expected:
```text
tests/sf_upload/test_sf_worker.py:168: AttributeError
=========================== short test summary info ============================
FAILED tests/sf_upload/test_sf_worker.py::test_jobs_of_two_seasons_run_side_by_side
1 failed, 10 passed in …
```
  (above: `AttributeError: module 'app.im2sf_worker' has no attribute 'start_more'`).
- [ ] **Step 3: Implement** — in `backend/app/im2sf_worker.py`
(1/5) replace
```python
(sf_jobs.claim), runs it with the im2sf engine and stores the outcome, one job at a time; the engine's own file
locks
```
with
```python
(sf_jobs.claim), runs it with the im2sf engine and stores the outcome. Up to PARALLEL jobs run at once, each in its
own thread; the jobs table never holds two of one season, so they are of different seasons (F27 and F27-SWATCH:
product and swatch uploads may run side by side, as in UPLOADS FALL; Release 2, 2026-12-05). The engine's own file
locks
```
(2/5) replace
```python
import shutil
import time
```
with
```python
import shutil
import threading
import time
```
(3/5) replace
```python
POLL_SECONDS = 2
```
with
```python
POLL_SECONDS = 2
PARALLEL = 2   # jobs at once, never two of one season (the jobs table's index)
```
(4/5) replace
```python
def run_once(connect=None):
    """Claim and run the oldest queued job; the job as it ended, or None when nothing waits."""
    job = sf_jobs.claim()
    if job is None:
        return None
    log.info("job %s: %s %s", job["id"], job["kind"], job["season"])
```
with
```python
def run_claimed(job, connect=None):
    """Run a claimed job and store how it ended; the job as it ended."""
    log.info("job %s: %s %s", job["id"], job["kind"], job["season"])
```
(5/5) replace
```python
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
```
with
```python
    return sf_jobs.get(job["id"])


def run_once(connect=None):
    """Claim and run the oldest queued job; the job as it ended, or None when nothing waits."""
    job = sf_jobs.claim()
    return None if job is None else run_claimed(job, connect)


def start_more(running):
    """Claim queued jobs, each into a thread of its own, while fewer than PARALLEL run. Returns the threads still
    running."""
    running = [t for t in running if t.is_alive()]
    while len(running) < PARALLEL:
        job = sf_jobs.claim()
        if job is None:
            break
        thread = threading.Thread(target=run_claimed, args=(job,), name=f"im2sf-job-{job['id']}", daemon=True)
        thread.start()
        running.append(thread)
    return running


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    db.pool.open(wait=True)
    recover()
    log.info("waiting for jobs")
    running = []
    while True:
        try:
            running = start_more(running)
        except Exception:   # the database went away: wait, then carry on
            log.exception("worker loop")
            time.sleep(POLL_SECONDS * 5)
            continue
        time.sleep(POLL_SECONDS)
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_worker.py -q 2>&1 | tail -1` → `11 passed in …`
- [ ] **Step 5:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `357 passed, 3 skipped, 1 warning in …`
- [ ] **Step 6:** `git add backend/app/im2sf_worker.py backend/tests/sf_upload/test_sf_worker.py && git commit -m "feat(sf-upload): the worker runs jobs of two seasons side by side, so products and swatches need not wait"`

### Task 4: The tables by part, the reps samples per group, the samples on the batch card

**Files:** Modify `backend/app/routers/sf_upload.py`; Test `backend/tests/sf_upload/test_sf_api_samples.py`.

- [ ] **Step 1: Failing tests** — create `backend/tests/sf_upload/test_sf_api_samples.py` (Tasks 5 and 6 append to it):
```python
"""/api/sf, Release 2: the reps sample list, the tables by part, the sample preview and Upload samples (spec §3)."""
import json

from im2sf import batch as B
from test_build import product, sample_rows, season_file, set_yarns, status, write_im

from app import im2sf_worker as W
from app import sf_jobs

BOO = ("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"])
ALIANA = ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])
BOO_SAMPLE = "K59Y2JW012-BLACK-S/M-S"
OFF = {"error": "Uploads to Salesforce are switched off", "code": "uploads_off"}


def url(d):
    return f"/api/sf/F27/batches/{d.name}"


def post_list(operator, name, data):
    return operator.post("/api/sf/F27/samples", files={"file": (name, data, "application/json")})


def list_json(colours):
    styles = {}
    for sheet, style, colorway, yarns in colours:
        item = styles.setdefault((sheet, style), {"style": style, "sheet": sheet, "color_above_black_line": []})
        item["color_above_black_line"].append({"colorway": colorway, "yarns": yarns})
    return json.dumps({"source": "F27 MATRIX MASTER", "styles": list(styles.values())}).encode()


def inserts(steps, step="1 Product2"):
    """New records of one step in a batch card's dry-run counts."""
    return sum(r["JUMLAH"] for r in steps if r["STEP"] == step and r["AKSI"] == "akan insert")


def two_groups(store, make_batch, samples, held=False):
    """A batch with a sample in FALL SAMPLE (BOO) and one in ESSENTIALS SAMPLE (ALIANA); ``held``: ALIANA's S/M
    product has a blocking finding (two prices for one NAME), which holds its sample and its group only."""
    samples([BOO, ALIANA])
    rows = sample_rows()
    if held:
        rows[:0] = [product("ALIANA CARDI COTTON", "S/M", "BLACK", number=105, price=99, whs="BOTH"),
                    status("ALIANA CARDI COTTON", "S/M", "BOTH WHS", number=105)]
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])
    im = store.tmp / "two.xlsx"
    write_im(im, rows)
    return make_batch(0, im=im)


def test_the_tables_keys_values_and_skipped_by_part(store, operator, make_batch, samples):
    samples()
    d = make_batch(0)
    both = operator.get(f"{url(d)}/rows", params={"size": 500}).json()
    main = operator.get(f"{url(d)}/rows", params={"size": 500, "part": "main"}).json()
    sample = operator.get(f"{url(d)}/rows", params={"size": 500, "part": "sample"}).json()
    assert (both["total"], main["total"], sample["total"]) == (17, 16, 1)
    assert [r["SKU__C"] for r in sample["items"]] == [BOO_SAMPLE]
    assert not any(r["_collection"].endswith(" SAMPLE") for r in main["items"])
    step3 = operator.get(f"{url(d)}/rows", params={"step": "step3", "part": "sample"}).json()
    assert step3["total"] == 2 and {r["_collection"] for r in step3["items"]} == {"FALL SAMPLE"}
    values = operator.get(f"{url(d)}/values", params={"column": "_collection", "part": "main"}).json()
    assert values["universe"] == ["ESSENTIALS", "FALL"]
    keys = operator.get(f"{url(d)}/keys", params={"part": "main"}).json()["keys"]
    assert len(keys) == 16 and sample["items"][0]["_key"] not in keys
    assert operator.get(f"{url(d)}/keys", params={"part": "sample"}).json()["keys"] == [sample["items"][0]["_key"]]
    assert operator.get(f"{url(d)}/skipped", params={"part": "sample"}).json()["total"] == 0
    for route in ("rows", "values?column=NAME&", "keys", "skipped"):
        path = f"{url(d)}/{route}" + ("" if "?" in route else "?")
        assert operator.get(f"{path}part=selected").status_code == 422, route


def test_the_sample_preview_and_the_card(store, operator, make_batch, samples, monkeypatch):
    d = two_groups(store, make_batch, samples, held=True)
    preview = operator.get(f"{url(d)}/sample-preview").json()
    assert (preview["total"], preview["held"]) == (2, 1)
    assert preview["held_list"] == [{"COLLECTION": "ESSENTIALS SAMPLE", "NAME": "ALIANA CARDI COTTON-BLACK-S/M",
                                     "KESALAHAN": "PRODUK_GANDA_BEDA_NILAI"}]
    assert [(g["collection"], g["total"], g["held"], g["insert"], g["status"]) for g in preview["collections"]] == [
        ("ESSENTIALS SAMPLE", 1, 1, 1, "belum"), ("FALL SAMPLE", 1, 0, 1, "belum")]
    card = operator.get(url(d)).json()
    assert card["status"] == B.DITAHAN and card["has_samples"]
    assert (card["sample"]["status"], card["sample"]["held"]) == ("belum", 1)   # FALL can still go
    assert not card["can_upload_sample"]   # uploads are off
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    card = operator.get(url(d)).json()
    assert card["can_upload_sample"] and not card["can_upload"]   # the samples go while the main products wait
    assert operator.get("/api/sf/F27/batches/2026-01-02_235959/sample-preview").status_code == 404
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_samples.py -q 2>&1 | tail -3`
  Expected:
```text
FAILED tests/sf_upload/test_sf_api_samples.py::test_the_tables_keys_values_and_skipped_by_part
FAILED tests/sf_upload/test_sf_api_samples.py::test_the_sample_preview_and_the_card
2 failed, 1 warning in …
```
  (the first: `assert (17, 17, 17) == (17, 16, 1)` — `part` is not read yet; the second: `KeyError: 'total'` — there is no
  `…/sample-preview`).
- [ ] **Step 3: Implement** — in `backend/app/routers/sf_upload.py`
(1/13) replace
```python
Engine messages (BatchError, EditError) and status words pass through as the engine wrote them; their English is
the page's (spec §7, Plan D).
```
with
```python
Release 2 (2026-12-05): the reps samples — the "<COLLECTION> SAMPLE" groups, uploaded apart from the main products,
per group — and the season's reps sample list (app/sf_samples.py). The tables, keys, values and skipped rows take
?part=main|sample (the engine's UTAMA and SAMPLE, as UPLOADS FALL's ?part= did); Upload selected takes main products
only, and Upload samples is part sample with the groups chosen. Swatches are their own season (F27-SWATCH) and use
the same routes.

Engine messages (BatchError, EditError) and status words pass through as the engine wrote them; their English is
the page's (spec §7, Plan D).
```
(2/13) replace
```python
UPLOADS_OFF = {"error": sf_jobs.UPLOADS_OFF, "code": "uploads_off"}
```
with
```python
# ?part= of the tables: the main products or the reps samples (UPLOADS FALL's utama / sample).
TABLE_PARTS = ("main", "sample")
UPLOADS_OFF = {"error": sf_jobs.UPLOADS_OFF, "code": "uploads_off"}
```
(3/13) replace
```python
def dry_run_steps(d):
    """The dry-run's counts per step and action (its log's Ringkasan sheet)."""
    path = d / "dryrun_upload_log.xlsx"

    def compute():
        if not path.exists():
            return []
        df = pd.read_excel(path, sheet_name="Ringkasan")
        return [{k: clean(v) for k, v in r.items()} for r in df.to_dict("records")]
    return cached(d, "dry-run-steps", [path], compute)
```
with
```python
def dry_run_steps(d, part="main"):
    """The dry-run's counts per step and action of one part, the main products or the reps samples: its log's Log
    sheet counted the way its Ringkasan sheet counts every row (an action without its reason). Each part is uploaded
    on its own, so each confirm counts its own rows."""
    path = d / "dryrun_upload_log.xlsx"

    def compute():
        log = pd.read_excel(path, sheet_name="Log") if path.exists() else pd.DataFrame()
        if log.empty:
            return []
        log = log[[in_part(c, part) for c in log["COLLECTION"]]]
        log = log.assign(AKSI=log["AKSI"].astype(str).str.replace(r" \(.*", "", regex=True))
        counts = log.groupby(["STEP", "AKSI"]).size().reset_index(name="JUMLAH")
        return [{k: clean(v) for k, v in r.items()} for r in counts.to_dict("records")]
    return cached(d, f"dry-run-steps-{part}", [path], compute)
```
(4/13) replace
```python
def products_of(d):
    """The batch's collections and how many products it has."""
    def compute():
        templates = B.load_templates(d)
        return {"collections": list(templates), "products": B.count_products(templates)}
    return cached(d, "products", [d / "templates.pkl"], compute)
```
with
```python
def products_of(d):
    """The batch's collections and how many products it has (main products and reps samples)."""
    def compute():
        templates = B.load_templates(d)
        return {"collections": list(templates), "products": B.count_products(templates)}
    return cached(d, "products", [d / "templates.pkl"], compute)


def sample_info(d):
    """The batch's reps samples (the engine's sample_preview): total, held, held_list (each held sample with its
    product's blocking codes) and collections (per group: samples, held, dry-run inserts and updates, its last
    upload). Raises ValueError for a blocking finding not tied to a product (then every sample is suspect)."""
    return cached(d, "sample-preview", [d / "templates.pkl", d / "laporan_validasi.xlsx", d / "batch.json",
                                        d / "dryrun_upload_log.xlsx"], lambda: B.sample_preview(d))


def ready_groups(d):
    """The sample groups without a held sample: they can be uploaded (per group; user, 19 Nov 2026)."""
    try:
        return [g["collection"] for g in sample_info(d)["collections"] if not g["held"]]
    except ValueError:   # a blocking finding not tied to a product holds every group
        return []
```
(5/13) replace
```python
    on = hold.uploads_enabled()
    return {**meta, **products_of(d), "id": d.name, "status": status, "is_latest": is_latest,
            "source": meta.get("source", sf_sources.IM), "im_name": im_name(meta), "kind": s.kind, "wip": s.wip,
            "edits": len(B.load_edits(d)), "dry_run_steps": dry_run_steps(d), "attempts": attempts(meta),
            "uploads_enabled": on,
```
with
```python
    on = hold.uploads_enabled()
    products = products_of(d)
    has_samples = any(B.is_sample(c) for c in products["collections"])
    edits = B.load_edits(d)
    _, keys, _ = view(d)
    sample_keys = {key for (c, _, _), key in keys.items() if B.is_sample(c)}
    edits_sample = sum(e["key"] in sample_keys for e in edits)
    return {**meta, **products, "id": d.name, "status": status, "is_latest": is_latest,
            "source": meta.get("source", sf_sources.IM), "im_name": im_name(meta), "kind": s.kind, "wip": s.wip,
            "edits": len(edits), "edits_main": len(edits) - edits_sample, "edits_sample": edits_sample,
            "dry_run_steps": dry_run_steps(d), "dry_run_steps_sample": dry_run_steps(d, "sample"),
            "attempts": attempts(meta),
            "sample": B.sample_record(meta), "has_samples": has_samples,
            "uploads_enabled": on,
```
(6/13) replace
```python
            "can_upload_selected": on and is_latest and not s.wip and B.running_part(meta) is None and dry_run_clean,
```
with
```python
            "can_upload_selected": on and is_latest and not s.wip and B.running_part(meta) is None and dry_run_clean,
            "can_upload_sample": (on and is_latest and not s.wip and has_samples and B.running_part(meta) is None
                                  and dry_run_clean and bool(ready_groups(d))),
```
(7/13) replace
```python
        raise HTTPException(422, "step must be step1, step2, step3 or step4")
```
with
```python
        raise HTTPException(422, "step must be step1, step2, step3 or step4")


def check_part(part):
    if part and part not in TABLE_PARTS:
        raise HTTPException(422, "part must be main or sample")


def in_part(collection, part):
    """Is a row of this collection in the part asked for ("": both)?"""
    return not part or B.is_sample(collection) == (part == "sample")
```
(8/13) replace
```python
def selected_rows(d, step, q, edited, filters, skip=None):
    """The rows a search and the column filters leave, each with UPLOAD (the last upload of its product),
    ``_upload`` (that upload's record) and ``_held`` (its product has a blocking finding)."""
    columns, items, kinds = step_rows(d, step)
```
with
```python
def selected_rows(d, step, q, edited, filters, skip=None, part=""):
    """The rows of ``part`` ("main", "sample", "": both) a search and the column filters leave, each with UPLOAD (the
    last upload of its product), ``_upload`` (that upload's record) and ``_held`` (its product has a blocking
    finding; a sample: its main product)."""
    columns, items, kinds = step_rows(d, step)
    if part:
        items = [r for r in items if in_part(r["_collection"], part)]
```
(9/13) replace
```python
         sort: str = "", page: int = 1, size: int = 50):
    check_step(step)
    d = batch_dir(season, batch_id)
    columns, items, kinds = selected_rows(d, step, q, edited, F.parse(filters))
```
with
```python
         sort: str = "", page: int = 1, size: int = 50, part: str = ""):
    check_step(step)
    check_part(part)
    d = batch_dir(season, batch_id)
    columns, items, kinds = selected_rows(d, step, q, edited, F.parse(filters), part=part)
```
(10/13) replace
```python
           filters: str = ""):
    """A column's values for its filter's tick list: under the other filters, and all of them."""
    check_step(step)
    d = batch_dir(season, batch_id)
    _, all_items, kinds = selected_rows(d, step, "", False, {})
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters), skip=column)
```
with
```python
           filters: str = "", part: str = ""):
    """A column's values for its filter's tick list: under the other filters, and all of them (of the part)."""
    check_step(step)
    check_part(part)
    d = batch_dir(season, batch_id)
    _, all_items, kinds = selected_rows(d, step, "", False, {}, part=part)
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters), skip=column, part=part)
```
(11/13) replace
```python
def keys(season: str, batch_id: str, step: str = "step1", q: str = "", edited: bool = False, filters: str = ""):
    """The products of the rows a search and the filters show ("Select all filtered"): their keys, the held ones
    left out and counted."""
    check_step(step)
    d = batch_dir(season, batch_id)
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters))
```
with
```python
def keys(season: str, batch_id: str, step: str = "step1", q: str = "", edited: bool = False, filters: str = "",
         part: str = ""):
    """The products of the rows a search and the filters show ("Select all filtered"): their keys, the held ones
    left out and counted."""
    check_step(step)
    check_part(part)
    d = batch_dir(season, batch_id)
    _, items, _ = selected_rows(d, step, q, edited, F.parse(filters), part=part)
```
(12/13) replace
```python
def skipped(season: str, batch_id: str, q: str = "", page: int = 1, size: int = 50):
    """The dry-run's skipped rows (dilewati …)."""
    d = batch_dir(season, batch_id)
```
with
```python
def skipped(season: str, batch_id: str, q: str = "", page: int = 1, size: int = 50, part: str = ""):
    """The dry-run's skipped rows (dilewati …), of the part asked for."""
    check_part(part)
    d = batch_dir(season, batch_id)
```
(13/13) replace
```python
    items = [{k: clean(v) for k, v in r.items()} for r in found.to_dict("records")]
    if q:
        items = [r for r in items if q.lower() in str(r.get("KUNCI", "")).lower()]
    return page_of(items, page, size)
```
with
```python
    items = [{k: clean(v) for k, v in r.items()} for r in found.to_dict("records")]
    items = [r for r in items if in_part(r.get("COLLECTION"), part)]
    if q:
        items = [r for r in items if q.lower() in str(r.get("KUNCI", "")).lower()]
    return page_of(items, page, size)


@router.get("/{season}/batches/{batch_id}/sample-preview")
def sample_preview(season: str, batch_id: str):
    """The batch's reps samples: per group, and the ones held by their main product's blocking finding."""
    d = batch_dir(season, batch_id)
    try:
        return sample_info(d)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_samples.py -q 2>&1 | tail -1` → `2 passed, 1 warning in …`
- [ ] **Step 5:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `360 passed, 3 skipped, 1 warning in …`
  (one more besides the two: the guest/401 check of `test_sf_api_batches.py` covers the new route by itself).
- [ ] **Step 6:** `git add backend/app/routers/sf_upload.py backend/tests/sf_upload/test_sf_api_samples.py && git commit -m "feat(sf-upload): tables by part, the reps samples per group, and the samples on the batch card"`

### Task 5: The season's sample list in the API

**Files:** Modify `backend/app/routers/sf_upload.py`; Test `backend/tests/sf_upload/test_sf_api_samples.py`.

- [ ] **Step 1: Failing tests** — append to the end of `backend/tests/sf_upload/test_sf_api_samples.py` (after two blank lines):
```python
def test_a_sample_list_is_checked_then_a_job_stores_it_and_makes_the_batch_again(store, operator, make_batch):
    first = make_batch(0)
    card = operator.get(url(first)).json()
    assert (card["has_samples"], card["sample"]["status"], card["can_upload_sample"]) == (False, "belum", False)
    assert operator.get("/api/sf/F27/samples").json() == {"list": None}   # nothing is seeded
    assert post_list(operator, "raw.txt", list_json([BOO])).status_code == 422
    r = post_list(operator, "raw.json", b"{not json")
    assert r.status_code == 422 and r.json()["error"].startswith("Daftar sample tidak bisa dibaca")
    r = post_list(operator, "raw.json", list_json([]))
    assert (r.status_code, r.json()) == (422, {"error": "The sample list has no colours above the black line"})
    assert sf_jobs.for_season("F27") == [] and not any((store.root / ".uploads").iterdir())

    r = post_list(operator, "raw-23-Nov.json", list_json([BOO]))
    assert r.status_code == 202
    job, found = r.json()["job"], r.json()["list"]
    assert (job["kind"], job["part"], job["params"]["name"]) == ("sample_list", None, "raw-23-Nov.json")
    assert found == {"name": "raw-23-Nov.json", "colours": 1, "styles": 1}
    assert operator.get("/api/sf/F27/samples").json() == {"list": None}   # stored by the job, not yet
    again = post_list(operator, "raw.json", list_json([BOO]))
    assert again.status_code == 409 and again.json()["code"] == "job_running"
    assert operator.post("/api/sf/F27/rebuild").json()["code"] == "job_running"

    done = W.run_once()
    assert (done["status"], done["error"]) == ("done", None) and done["batch_id"] != first.name
    used = operator.get("/api/sf/F27/samples").json()["list"]
    assert (used["name"], used["by"], used["colours"], used["styles"]) == ("raw-23-Nov.json", "operator", 1, 1)
    card = operator.get("/api/sf/F27/batches/latest").json()
    assert (card["id"], card["has_samples"], card["dry_run_sample"]["insert"]) == (done["batch_id"], True, 1)
    assert (card["products"], card["dry_run"]["insert"]) == (17, 16)
    # each part's confirm counts its own rows: Upload all sends no sample
    assert (inserts(card["dry_run_steps"]), inserts(card["dry_run_steps_sample"])) == (16, 1)
    assert not any((store.root / ".uploads").iterdir()) and store.sf.writes == []


def test_swatches_have_no_sample_list(store, operator):
    folder = store.tmp / "swatch"
    folder.mkdir()
    season_file(folder, season="F27 SWATCH", kind="swatch").rename(store.tmp / "seasons" / "F27-SWATCH.json")
    r = operator.post("/api/sf/F27-SWATCH/samples", files={"file": ("raw.json", list_json([BOO]), "application/json")})
    assert (r.status_code, r.json()) == (409, {"error": "F27 SWATCH has no reps samples"})
    assert operator.get("/api/sf/F27-SWATCH/samples").json() == {"list": None}
    assert sf_jobs.for_season("F27-SWATCH") == []
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_samples.py -q 2>&1 | tail -3`
  Expected:
```text
FAILED tests/sf_upload/test_sf_api_samples.py::test_a_sample_list_is_checked_then_a_job_stores_it_and_makes_the_batch_again
FAILED tests/sf_upload/test_sf_api_samples.py::test_swatches_have_no_sample_list
2 failed, 2 passed, 1 warning in …
```
- [ ] **Step 3: Implement** — in `backend/app/routers/sf_upload.py`
(1/2) replace
```python
from .. import sf_jobs, sf_sources
```
with
```python
from .. import sf_jobs, sf_samples, sf_sources
```
(2/2) replace
```python
@router.get("/jobs/{job_id}")
```
with
```python
@router.get("/{season}/samples")
def sample_list(season: str):
    """The season's reps sample list in use: {list: {name, by, at, colours, styles}}, or {list: null} while it has
    none (nothing is seeded: user, 2026-12-05)."""
    season_of(season)
    return {"list": sf_samples.info(root_of(season))}


@router.post("/{season}/samples", status_code=202)
def upload_sample_list(season: str, file: UploadFile = File(...)):
    """Upload sample list: the JSON is checked and staged, and a sample_list job makes it the season's list, then
    makes the newest batch again with it (UPLOADS FALL's save_sample_list + rebuild, as one job)."""
    s = season_of(season)
    if s.kind != "product":
        raise HTTPException(409, f"{s.season} has no reps samples")
    root = root_of(season)
    if sf_jobs.active(season):
        raise HTTPException(409, JOB_RUNNING)
    staged = uuid.uuid4().hex
    folder = root / ".uploads" / staged
    try:
        found = sf_samples.check(file.file, file.filename, folder)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from None
    job = enqueue(season, "sample_list", cleanup=folder, params={"upload": staged, "name": found["name"]})
    return {"job": job, "list": found}


@router.get("/jobs/{job_id}")
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_samples.py -q 2>&1 | tail -1` → `4 passed, 1 warning in …`
- [ ] **Step 5:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `364 passed, 3 skipped, 1 warning in …`
  (GET and POST `/{season}/samples` add two to the guest/401 check).
- [ ] **Step 6:** `git add backend/app/routers/sf_upload.py backend/tests/sf_upload/test_sf_api_samples.py && git commit -m "feat(sf-upload): the season's reps sample list: checked, then stored by a job that makes the batch again"`

### Task 6: Upload samples per group, Upload selected for main products only, the sample attempts

**Files:** Modify `backend/app/routers/sf_upload.py`; Test `backend/tests/sf_upload/test_sf_api_samples.py`.

- [ ] **Step 1: Failing tests** — append to the end of `backend/tests/sf_upload/test_sf_api_samples.py` (after two blank lines):
```python
def test_uploads_off_upload_samples_is_refused_first(store, operator, make_batch, samples):
    samples()
    d = make_batch(0)
    r = operator.post(f"{url(d)}/upload", json={"part": "sample", "collections": ["FALL"], "confirm": True})
    assert (r.status_code, r.json()) == (403, OFF)
    assert sf_jobs.for_season("F27") == [] and store.sf.writes == []


def test_upload_samples_per_group_as_a_job(store, operator, make_batch, samples, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = two_groups(store, make_batch, samples, held=True)
    u = f"{url(d)}/upload"
    assert operator.post(u, json={"part": "main", "collections": ["FALL"], "confirm": True}).status_code == 422
    assert operator.post(u, json={"part": "sample", "keys": ["x"], "confirm": True}).status_code == 422
    held = operator.post(u, json={"part": "sample", "confirm": True})   # every group: ESSENTIALS is held
    assert held.status_code == 409 and held.json()["error"].startswith("Reps sample ditahan: 1 sample")
    r = operator.post(u, json={"part": "sample", "collections": ["ESSENTIALS"], "confirm": True})
    assert r.status_code == 409 and "ESSENTIALS SAMPLE" in r.json()["error"]
    r = operator.post(u, json={"part": "sample", "collections": ["fall"], "confirm": True})
    assert r.status_code == 202
    job = r.json()["job"]
    assert (job["kind"], job["part"], job["params"]) == ("upload", "sample", {"collections": ["FALL SAMPLE"]})
    done = W.run_once()
    assert (done["status"], done["error"], done["progress"]) == ("done", None, {"phase": "uploading"})
    meta = B.read_meta(d)
    assert meta["status"] == B.DITAHAN and meta["sample"]["collections"]["FALL SAMPLE"]["status"] == B.DIUPLOAD
    skus = [w[2].get("SKU__c") for w in store.sf.writes if w[1] == "Product2" and w[0] == "POST"]
    assert skus == [BOO_SAMPLE]   # the sample of FALL, and nothing else
    attempt = operator.get(url(d)).json()["attempts"][-1]
    assert (attempt["part"], attempt["files"], attempt["collections"], attempt["by"]) == (
        "sample", "upload_sample_1", ["FALL SAMPLE"], "operator")
    preview = operator.get(f"{url(d)}/sample-preview").json()
    assert [g["status"] for g in preview["collections"]] == ["belum", "diupload"]
    flt = '{"UPLOAD": {"rules": [], "join": "and", "included": ["sudah"]}}'
    sent = operator.get(f"{url(d)}/rows", params={"part": "sample", "filters": flt}).json()["items"]
    assert [r["SKU__C"] for r in sent] == [BOO_SAMPLE]


def test_a_running_sample_upload_shows_its_step(store, operator, make_batch, samples):
    samples()
    d = make_batch(0)
    meta = B.read_meta(d)
    meta["sample"] = {**meta["sample"], "status": B.SEDANG, "upload": {"attempt": 1, "step": "2 Harga standard"}}
    B.write_meta(d, meta)
    job = sf_jobs.enqueue("F27", "upload", batch_id=d.name, part="sample", params={"collections": ["FALL SAMPLE"]})
    sf_jobs.claim()
    seen = operator.get(f"/api/sf/jobs/{job['id']}").json()
    assert (seen["status"], seen["step"], seen["params"]) == ("running", "2 Harga standard",
                                                              {"collections": ["FALL SAMPLE"]})


def test_upload_selected_takes_main_products_only(store, operator, make_batch, samples, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    samples()
    d = make_batch(0)
    sample_key = operator.get(f"{url(d)}/rows", params={"part": "sample"}).json()["items"][0]["_key"]
    main_key = operator.get(f"{url(d)}/rows", params={"part": "main"}).json()["items"][0]["_key"]
    r = operator.post(f"{url(d)}/upload", json={"part": "selected", "keys": [main_key, sample_key], "confirm": True})
    assert (r.status_code, r.json()) == (422, {"error": "Reps samples go with Upload samples, not Upload selected"})
    assert operator.post(f"{url(d)}/upload", json={"part": "selected", "keys": [main_key],
                                                   "confirm": True}).status_code == 202
    assert sf_jobs.for_season("F27")[0]["params"] == {"keys": [main_key]}


def test_a_batch_without_samples_has_none_to_upload(store, operator, make_batch, monkeypatch):
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
    d = make_batch(0)   # no sample list
    card = operator.get(url(d)).json()
    assert (card["has_samples"], card["can_upload_sample"], card["can_upload"]) == (False, False, True)
    assert operator.get(f"{url(d)}/sample-preview").json()["total"] == 0
    r = operator.post(f"{url(d)}/upload", json={"part": "sample", "confirm": True})
    assert (r.status_code, r.json()) == (409, {"error": "This batch has no reps samples"})
    assert sf_jobs.for_season("F27") == []
```
- [ ] **Step 2:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_samples.py -q 2>&1 | tail -5`
  Expected:
```text
FAILED tests/sf_upload/test_sf_api_samples.py::test_upload_samples_per_group_as_a_job
FAILED tests/sf_upload/test_sf_api_samples.py::test_a_running_sample_upload_shows_its_step
FAILED tests/sf_upload/test_sf_api_samples.py::test_upload_selected_takes_main_products_only
FAILED tests/sf_upload/test_sf_api_samples.py::test_a_batch_without_samples_has_none_to_upload
4 failed, 5 passed, 1 warning in …
```
  `test_uploads_off_upload_samples_is_refused_first` passes already: the hold comes before the part is read. It stays
  as the guard that it keeps doing so.
- [ ] **Step 3: Implement** — in `backend/app/routers/sf_upload.py`
(1/6) replace
```python
def attempts(meta):
    """Every upload attempt of a batch, oldest first: all products (upload_<n>/), selected (upload_pilihan_<n>/)."""
    chosen = B.pilihan_record(meta)
    records = (("main", [*(meta.get("upload_history") or []), meta.get("upload") or {}]),
               ("selected", [*(chosen.get("history") or []), chosen.get("upload") or {}]))
    out = [{"part": part, **{k: a.get(k) for k in ("attempt", "files", "by", "started_at", "finished_at", "step",
                                                   "failed", "error", "sent")}}
```
with
```python
def attempts(meta):
    """Every upload attempt of a batch, oldest first: all products (upload_<n>/), selected (upload_pilihan_<n>/) and
    reps samples (upload_sample_<n>/, with the groups it sent)."""
    chosen, sample = B.pilihan_record(meta), B.sample_record(meta)
    records = (("main", [*(meta.get("upload_history") or []), meta.get("upload") or {}]),
               ("selected", [*(chosen.get("history") or []), chosen.get("upload") or {}]),
               ("sample", [*(sample.get("history") or []), sample.get("upload") or {}]))
    out = [{"part": part, **{k: a.get(k) for k in ("attempt", "files", "by", "started_at", "finished_at", "step",
                                                   "failed", "error", "sent", "collections")}}
```
(2/6) replace
```python
            record = B.pilihan_record(meta)["upload"] if job["part"] == "selected" else meta.get("upload") or {}
```
with
```python
            if job["part"] == "selected":
                record = B.pilihan_record(meta)["upload"]
            elif job["part"] == "sample":
                record = B.sample_record(meta).get("upload") or {}
            else:
                record = meta.get("upload") or {}
```
(3/6) replace
```python
class UploadIn(BaseModel):
    part: str = "main"              # "main": every main product; "selected": the products in keys
    keys: list[str] | None = None
    confirm: bool = False
```
with
```python
class UploadIn(BaseModel):
    part: str = "main"              # "main": every main product; "selected": the main products in keys;
    keys: list[str] | None = None   # "sample": the reps samples of the groups in collections (None: every group)
    collections: list[str] | None = None
    confirm: bool = False
```
(4/6) replace
```python
    """Upload all (part main) or the selected products (part selected, keys) to Salesforce, as a job."""
```
with
```python
    """Upload all (part main), the selected main products (part selected, keys) or the reps samples (part sample,
    collections) to Salesforce, as a job."""
```
(5/6) replace
```python
        raise HTTPException(422, "part must be main or selected")
    if body.keys is not None and body.part != "selected":
        raise HTTPException(422, "keys go with part selected only")
```
with
```python
        raise HTTPException(422, "part must be main, selected or sample")
    if body.keys is not None and body.part != "selected":
        raise HTTPException(422, "keys go with part selected only")
    if body.collections is not None and body.part != "sample":
        raise HTTPException(422, "collections go with part sample only")
```
(6/6) replace
```python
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
with
```python
    meta = B.read_meta(d)
    params = {}
    try:
        if body.part == "selected":
            params["keys"] = B.check_pilihan_uploadable(d, meta, body.keys)
            index = index_products(B.load_templates(d))
            if any(B.is_sample(index[k]["collection"]) for k in params["keys"]):
                raise HTTPException(422, "Reps samples go with Upload samples, not Upload selected")
        elif body.part == "sample":
            params["collections"] = B.check_sample_uploadable(d, meta, body.collections)
            if not params["collections"]:
                raise HTTPException(409, "This batch has no reps samples")
        else:
            B.check_uploadable(d, meta, wip=s.wip)
    except B.BatchError as exc:
        raise HTTPException(409, str(exc)) from None
    return {"job": enqueue(season, "upload", batch_id=batch_id, part=body.part, params=params)}
```
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests/sf_upload/test_sf_api_samples.py -q 2>&1 | tail -1` → `9 passed, 1 warning in …`
- [ ] **Step 5:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `369 passed, 3 skipped, 1 warning in …`
- [ ] **Step 6:** `git add backend/app/routers/sf_upload.py backend/tests/sf_upload/test_sf_api_samples.py && git commit -m "feat(sf-upload): Upload samples per group, Upload selected for main products only, sample attempts in History"`

### Task 7: The whole suite, and the running stack (read only)

- [ ] **Step 1:** `docker compose exec -T backend python -m pytest tests/sf_upload -q 2>&1 | tail -1` → `85 passed, 1 warning in …`;
  `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `369 passed, 3 skipped, 1 warning in …`.
- [ ] **Step 2: The worker picks up Tasks 2–3.** uvicorn `--reload` has the router already; the worker restarts only
  with the container, and a restart marks a running job interrupted. So first make sure none runs:
  `docker compose exec -T db psql -U im_master -d im_master -Atc "select count(*) from im2sf_jobs where status in ('queued','running')"` → `0`
  (anything else: stop here and wait until it is `0`). Then:
  `docker compose restart backend && until docker compose logs --since 2m backend 2>&1 | grep -q "waiting for jobs"; do sleep 2; done; docker compose logs --since 2m backend 2>&1 | grep -E "Application startup complete|waiting for jobs"`
  Expected: `INFO:     Application startup complete.` and `… im2sf-worker INFO waiting for jobs`.
  `docker compose exec -T backend alembic current` → `0039_im2sf_sample_part (head)`.
- [ ] **Step 3: Live, read-only GETs.** Tokens are minted inside the container (no password typed); every call is a GET:
```bash
OP=$(docker compose exec -T backend python -c "from app import auth; print(auth.issue(auth.OPERATOR)['token'])")
GU=$(docker compose exec -T backend python -c "from app import auth; print(auth.issue(auth.GUEST)['token'])")
H="Authorization: Bearer $OP"
curl -s -H "$H" localhost:8085/api/sf/F27/samples; echo
curl -s -H "$H" localhost:8085/api/sf/F27-SWATCH/samples; echo
curl -s -H "$H" localhost:8085/api/sf/F27-SWATCH/batches; echo
B=$(curl -s -H "$H" localhost:8085/api/sf/F27/batches/latest | python3 -c "import json,sys; print(json.load(sys.stdin)['id'])")
curl -s -H "$H" localhost:8085/api/sf/F27/batches/$B | python3 -c "import json,sys; d=json.load(sys.stdin); print({k: d[k] for k in ('products', 'has_samples', 'can_upload_sample', 'edits_sample')}, d['sample']['status'])"
curl -s -H "$H" "localhost:8085/api/sf/F27/batches/$B/rows?part=main&size=1" | python3 -c "import json,sys; print('main', json.load(sys.stdin)['total'])"
curl -s -H "$H" "localhost:8085/api/sf/F27/batches/$B/rows?part=sample&size=1" | python3 -c "import json,sys; print('sample', json.load(sys.stdin)['total'])"
curl -s -H "$H" localhost:8085/api/sf/F27/batches/$B/sample-preview; echo
curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $GU" localhost:8085/api/sf/F27/samples
curl -s -o /dev/null -w "%{http_code}\n" localhost:8085/api/sf/F27/samples
curl -s -H "$H" localhost:8085/api/sf/F27/jobs | python3 -c "import json,sys; print('active', json.load(sys.stdin)['active'])"
```
  Expected, in order (the products count is the newest F27 batch's: `2904` for `2026-12-05_114341`, the newest on
  2026-12-05; whatever the batch, `main` equals `products` and the samples are none, as there is no sample list):
```text
{"list":null}
{"list":null}
{"batches":[],"upload_running":false}
{'products': 2904, 'has_samples': False, 'can_upload_sample': False, 'edits_sample': 0} belum
main 2904
sample 0
{"total":0,"held":0,"held_list":[],"collections":[]}
403
401
active None
```
- [ ] **Step 4: Nothing was written.**
  `docker compose exec -T db psql -U im_master -d im_master -Atc "select count(*) from im2sf_jobs"` → `<N>` from Task 0
  Step 4; `docker compose exec -T backend sh -c 'ls /app/data/im2sf/F27 | grep -c daftar_sample || true'` → `0` (no
  sample list: none is seeded, D12); `git status --short` → only the untracked files of Task 0 Step 1.
