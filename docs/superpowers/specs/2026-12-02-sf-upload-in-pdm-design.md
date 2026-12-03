# Salesforce upload in PDM (UPLOADS FALL → Browse)

Date: 2026-12-02. Status: design agreed in conversation, awaiting review of this document.

## 1. Why

PDM is meant to replace the IM workbook. Until it can, the season's products still reach Salesforce from the IM
through the UPLOADS FALL uploader (`/Users/webadmin/Dzawil/UPLOADS FALL/IM_to_Salesforce`: the `im2sf` engine plus
its own React dashboard). This project moves that uploader **into PDM**, under **Browse**, so the IM-to-Salesforce
upload is done from PDM, with PDM's login and look. It is built so the source can later switch from the IM workbook
to PDM's own database (§12).

## 2. Decisions (user, 2026-12-02)

| # | Decision |
|---|---|
| D1 | The IM workbook stays the source for now. The `im2sf` engine moves into PDM's backend unchanged; its five dashboard screens are rebuilt in PDM's UI under Browse. |
| D2 | Long term PDM replaces the IM. Every batch records its source (`im` now, `pdm` later), and nothing after "source → product records" depends on where the records came from. |
| D3 | Sign-in for the upload section: the **dashboard.pt-infashion.com accounts** (warehouse table `auth.users`, the same accounts as the Wholesale Dashboard). The email is recorded; only emails in `UPLOADERS` may upload. |
| D4 | **Local first**: it runs on PDM on this Mac. The reports-vm deployment comes later. Work stays on a local branch; no push or PR until asked. |
| D5 | **No Salesforce writes** (sandbox or production) until the user lifts the hold. Uploads ship switched off. **Reading is allowed**: dry-runs may log in to production and query. |
| D6 | The F27 main products (~2,871, never uploaded) wait until the PDM version is ready. The old dashboard is frozen. |
| D7 | Screens in **English**, like the rest of PDM. IM finding codes (BERAT, PRODUK_GANDA_BEDA_NILAI …) are shown as they are, with an English explanation. |
| D8 | Release 1 = the main-products path. Release 2 = reps samples and swatches (both already in production). |
| D9 | The heavy work runs in a **worker process inside the backend container** (no new container): API and worker are two processes, sharing the code, the database and the batch volume. |

## 3. Scope

**Release 1**
- Upload IM → build + validation (BERAT / warnings) → dry-run against production (read only) → batch.
- Review: batch card, findings, Step 1–4 tables with column filters, product detail, edits (price, status, name) with edit log.
- Upload all / Upload selected — present but **refused while uploads are off** (§6).
- History (batches and upload attempts) and Edit log.
- Staff sign-in, `UPLOADERS`, the jobs table and the worker.
- Two engine fixes (§10).

**Release 2**: Reps samples (sample-list JSON upload, sample upload per group) and Swatches (`F27-SWATCH`, WIP rules).

**Not in scope**: deploying to reports-vm, any Salesforce write, PDM as the source (§12), CI.

## 4. Architecture

```
 browser ── /#/browse?view=salesforce ──► web (Vite on the Mac; nginx on a VM later)
                                              │ /api/…
                                              ▼
 ┌──────────────── backend container ─────────────────────────────┐
 │  process 1: uvicorn (API)            process 2: im2sf worker     │
 │   /api/auth/staff-login               polls im2sf_jobs          │
 │   /api/sf/…  ── enqueue ──► im2sf_jobs ──► create batch,        │
 │                read batch files            dry-run, upload      │
 │  shared: backend/im2sf (engine), backend/seasons, volume         │
 │          im2sf-data (/app/data/im2sf)                            │
 └──────────────────────────────────────────────────────────────────┘
        │ Postgres (PDM db): im2sf_jobs          │ warehouse (tunnel): auth.users
        │                                         │ Salesforce: login + query (dry-run)
```

### 4.1 The engine: `backend/im2sf/`, `backend/seasons/`

Copied from UF's **current working tree**, which includes the 15 uncommitted files (+854/−62: chosen-product
uploads "pilihan", `status_produk.json`, the UPLOAD column). Those files are committed in UF first, so the copy has a
reference commit (with the user's OK). Copied: `im2sf/*.py` (reader, season, build, templates, validation, samples,
batch, edits, upload, pricebooks, salesforce, `__main__`), `seasons/F27.json`, `seasons/F27-SWATCH.json`, the tests
(§11). Not copied: `dashboard/` (rewritten), the old S27 scripts and notebooks, `Input/`, `Output/`, `data/`.

Changes to the engine, kept to what the move needs:
- Paths: `PROJECT_DIR`-relative `Output/`, `seasons/` and `.env` (salesforce.py:14,26,61; batch/build) become
  settings: `IM2SF_DATA_DIR` (default `/app/data/im2sf`), `IM2SF_SEASONS_DIR` (default `/app/seasons`).
- Credentials: production keys are read as `IM2SF_SF_USERNAME / _PASSWORD / _SECURITY_TOKEN`, sandbox as
  `IM2SF_SF_SANDBOX_*`, never PDM's read-only `SALESFORCE_*` (backend/app/settings.py). `connect()` keeps its check
  that the org's `IsSandbox` matches the target. `default_target()` reads `IM2SF_TARGET` from settings (default
  `production` locally, since dry-runs read production and writes are off).
- The upload hold (§6, layer 3).
- Timestamps written with the Asia/Makassar offset (`+08:00`); batch folder names stay local-time names.
- `python-dotenv` reads removed; settings come from PDM's `Settings`.

### 4.2 Sources

`backend/app/sf_sources.py` turns a source into the engine's product records: `from_im(path, season)` wraps
`reader.read_im` (+ `samples.mark_samples`). The batch stores `source: "im"` and the IM file name. A later
`from_pdm(season)` must return records of the same shape (§12); nothing downstream changes.

### 4.3 Jobs and the worker

New table (migration `0034_im2sf_jobs`, after `0033_colorway_photo`):

```
im2sf_jobs(id bigint identity, season text, kind text   -- create | rebuild | retry_dry_run | upload
           part text null                              -- main | selected   (Release 2: sample)
           batch_id text null, params jsonb, status text -- queued | running | done | failed | interrupted
           requested_by text, error text null, progress jsonb,
           created_at, started_at, finished_at timestamptz)
```

- The API only inserts a row and answers at once (`202 {job}`); the page polls `GET /api/sf/jobs/{id}`.
- The worker (`python -m app.im2sf_worker`) takes the oldest queued job with `FOR UPDATE SKIP LOCKED`, runs it with
  the engine (`batch.create_batch`, `rebuild`, `retry_dry_run`, `upload_batch`), and stores status, error and
  progress. The engine's own file locks (`create.lock`, `upload.lock`, `batch.lock`) still guard every batch.
- One job per season at a time; a second request gets `409 Another job is running`.
- On worker start, any job left `running` becomes `interrupted`, and the engine's `mark_interrupted` runs for its
  batch. An interrupted upload can be run again safely: records are matched (SKU + Family, product + pricebook,
  product → APD) and only what is missing or different is sent.
- Start: `backend/start.sh` runs the migrations, starts the worker in a restart loop in the background, then `exec`s
  uvicorn. Both compose files use it (the dev one keeps `--reload` for uvicorn; the worker restarts by hand).

### 4.4 Batch store

Unchanged file format (batch folder, `batch.json`, `templates.pkl`, `dryrun_*`, `edits.json`, `edit_log.jsonl`,
`status_produk.json`, `upload_<n>/`, `upload_pilihan_<n>/`) on a named volume `im2sf-data` → `/app/data/im2sf`,
one folder per season as today (`F27/`, later `F27 SWATCH/`).

### 4.5 Staff sign-in

- `POST /api/auth/staff-login {email, password}` checks `auth.users` in the warehouse (scrypt format
  `scrypt$n$r$p$salt$hash`, as `wholesale_api/auth.py` and web-apps do; active users only), with the same lockout
  (5 wrong passwords in 15 minutes). Connection: `WAREHOUSE_AUTH_DATABASE_URL`, a read-only role that can select
  from `auth.users` only. Locally it goes through the warehouse tunnel (`web-apps/tools/db-tunnel.sh`, port 15433,
  `host.docker.internal` from the container).
- It returns a PDM token of a new kind, `staff`, which carries the email, expires like operator sessions, and has
  operator rights: `guard_api` (c6d808b) accepts it wherever it accepts an operator. Tokens are signed as today
  (backend/app/auth.py).
- `/api/sf/*` requires a staff token for every call, reads included (prices and costs; guests can read every other
  GET since c6d808b). A valid operator or guest session gets `403 {error, code: "staff_required"}`, not 401: PDM's
  client clears the session on any 401 (frontend/src/api.js), which would sign the operator out of the rest of PDM.
  Upload calls also require the email to be in `UPLOADERS`.

### 4.6 Settings (`backend/app/settings.py`, `.env.example`)

`IM2SF_DATA_DIR`, `IM2SF_SEASONS_DIR`, `IM2SF_TARGET`, `IM2SF_UPLOADS_ENABLED` (default `false`),
`IM2SF_SF_USERNAME`, `IM2SF_SF_PASSWORD`, `IM2SF_SF_SECURITY_TOKEN`, `IM2SF_SF_SANDBOX_*`, `IM2SF_MAX_IM_MB`
(default 32), `UPLOADERS` (comma-separated emails), `WAREHOUSE_AUTH_DATABASE_URL`, `TZ=Asia/Makassar` (compose).

### 4.7 Dependencies (`backend/requirements.txt`)

Add `pandas==2.2.2`, `numpy` and `openpyxl` at the versions UF pins (dashboard/requirements.txt), and raise
`simple-salesforce` 1.12.6 → 1.12.10 (UF's version; PDM's read-only sales client is checked against it). PDM's
FastAPI stays as it is: the uploader's API is rewritten as PDM routers, not mounted.

### 4.8 Baseline

Start from `origin/feat/dev-environment` at `c6d808b` (the read guard: every `/api` call needs a token). The local
branch is one commit behind; it is fast-forwarded first. New local branch: `feat/sf-upload`.

## 5. API (`backend/app/routers/sf_upload.py`, prefix `/api/sf`)

The old dashboard's 25 routes, as PDM routers, per season (`{season}` = `F27`):

| Method | Path | Who | Does |
|---|---|---|---|
| GET | `/api/sf/me` | staff | email, uploader yes/no, uploads enabled yes/no, seasons with settings |
| GET | `/api/sf/{season}/batches` | staff | batches, newest first, effective status (Outdated for an open, non-newest batch) |
| GET | `/api/sf/{season}/batches/latest`, `/{id}` | staff | batch detail: status, counts, dry-run summary, can_edit, can_upload, can_upload_selected, source, IM name |
| GET | `/api/sf/{season}/batches/{id}/rows` | staff | Step 1–4 rows, server-side filters and sort (port of `filters.py`), paged ≤ 500 |
| GET | `…/values`, `…/keys` | staff | a column's values under the other filters; the unheld product keys of the filtered rows ("Select all filtered") |
| GET | `…/issues`, `…/skipped` | staff | validation findings (paged, counts per level and code); dry-run "skipped" rows |
| GET | `…/files/{name}` | staff | xlsx downloads (validation report, Step files, upload logs); never the stored IM |
| GET/PUT/DELETE | `…/edits`, `…/edits/{edit_id}` | staff | edits of this batch (newest batch only, editable statuses) |
| GET | `/api/sf/{season}/edit-log` | staff | season-wide edit log, filters |
| POST | `…/selected-preview` | staff | what "Upload selected" would send (total, held, insert, update, already uploaded, edits) |
| POST | `/api/sf/{season}/im` | staff | multipart IM upload (≤ `IM2SF_MAX_IM_MB`) → `create` job |
| POST | `/api/sf/{season}/rebuild`, `…/batches/{id}/retry-dry-run` | staff | jobs |
| POST | `…/batches/{id}/upload` `{part: main|selected, keys?, confirm}` | uploader | upload job — **403 while uploads are off** |
| GET | `/api/sf/jobs/{id}`, `/api/sf/{season}/jobs` | staff | job status, progress, error |

Errors keep PDM's shape (`{error}`, plus a `code` where the page acts on it: `staff_required`, `uploads_off`,
`job_running`). Only a missing or invalid token is a 401 (§4.5).

## 6. The upload hold (D5)

Three independent layers; any one of them stops a write:
1. **API**: `POST …/upload` returns `403 {error: "Uploads to Salesforce are switched off", code: "uploads_off"}`
   unless `IM2SF_UPLOADS_ENABLED`.
2. **Worker**: refuses to run an `upload` job unless the flag is on (the job fails with the same message).
3. **Engine**: `upload.upload()` in apply mode, `pricebooks` with apply, and every insert/update/delete helper raise
   before connecting for writes unless the flag is on. Dry-runs (`apply=False`) are allowed.

The flag defaults to `false`, is read at call time, and is only turned on by editing `.env` and restarting, with the
user's go-ahead. The page shows "Uploads to Salesforce are switched off" and disables both upload buttons.

## 7. UI (Browse, Release 1)

- **Tabs** in Browse's header: *Styles* (today's page, unchanged) and *Salesforce upload*
  (`/#/browse?view=salesforce`). Not shown to guests. Built in `frontend/src/sections/` (no new lazy page; the
  `sheet.test.mjs` pins stay: nine lazy pages, two chunk boundaries, Browse's checked strings).
- **Sign-in card** when the session is not a staff session: "Sign in with your dashboard.pt-infashion.com account".
- **Season** follows PDM's season picker; a season without `seasons/<SEASON>.json` shows "No upload settings for
  S28 yet".
- **Batch card**: status pill, created by/at, source and IM name, target, product count, dry-run summary (new /
  changed / same per object), buttons *Upload IM*, *Process again*, *Retry dry-run* (when it failed), downloads
  (validation report, Step 1–4). A progress bar while a job runs; "Another job is running" when one is.
- **Findings**: blocking (BERAT) and warnings grouped by code with counts and an English explanation; *Show*
  filters the table to the products concerned.
- **Review tab**: a Step switch (Step 1 products · Step 2 standard prices · Step 3 pricebook prices · Step 4 product
  details), column filters and sort on every column (server-side), search, an UPLOAD column (Not yet · Uploaded ·
  Failed · Skipped · Interrupted), a lock on products with a blocking finding, a checkbox per row and *Select all
  filtered*, *Upload selected (n)* and *Upload all* (only without blocking findings). A row opens the product's detail:
  its Step 1–4 values, BOM 1–40 with kg, prices per pricebook, and its edits (price, status, name), saved to this batch
  only (not the IM, not PDM's tables) and logged; *Revert to IM* cancels an edit.
- **Confirm dialog** before any upload: how many inserts and updates per object, and that an upload cannot be undone
  (old values survive only in the upload log).
- **History tab**: batches of the season and every upload attempt, with their logs. **Edit log tab**: who, when,
  product, field, from → to, filterable, xlsx download.
- Status words: ditahan → Held, siap_review → Ready for review, sedang_upload → Uploading, diupload → Uploaded,
  sebagian_gagal → Partly failed, usang → Outdated; per product belum → Not yet, sudah → Uploaded, gagal → Failed,
  dilewati → Skipped, terputus → Interrupted. Engine messages in Indonesian are translated at the API edge.
- Downloads use `fetch` with the token and a blob (plain links get 401 since c6d808b).
- Styling with PDM's tokens and existing patterns (tabs as in Matrix, tables and column filters as in
  Checklist/Matrix, ConfirmDialog, toasts, status pills).

## 8. Who may do what

| | See | Upload IM, Process again, edit | Upload to Salesforce |
|---|---|---|---|
| Guest | no (tab hidden, API 401) | no | no |
| PDM password only | no (asked to sign in as staff) | no | no |
| dashboard.pt-infashion.com account | yes | yes | no |
| … and in `UPLOADERS` | yes | yes | yes, when uploads are on |

## 9. Errors

- Build or dry-run fails → the job and batch show the message; *Retry dry-run* / *Process again*.
- Worker stopped mid-job → *Interrupted*; run it again (safe, §4.3). While an upload runs the page warns not to
  restart PDM.
- Salesforce login fails (changed password or token) → a clear message; the batch is unchanged.
- IM too big or not an `.xlsx` → 422 before anything is stored.
- Warehouse unreachable at sign-in → "Can't reach the account database" (locally: start the tunnel).

## 10. Engine fixes in Release 1

1. `Construction__c` is compared case-insensitively (Salesforce stores "Machine Knit", the IM sends "MACHINE KNIT"),
   so re-runs stop updating ~3,000 APD records for nothing.
2. The dry-run checks every numeric value against the field's precision and scale and every text against its length
   from `describe()`, and reports a finding instead of failing at upload (the sandbox trial lost 24 APD rows to
   Packing Volume `1.34855248686517E10`).

## 11. Tests

- UF's pytest suite (~4,300 lines) moves to `backend/tests/im2sf/`; pytest goes into a dev requirements file and runs
  in the backend container. The IAP test is dropped; the F26 regression is skipped when its workbook is absent.
- **Parity**: the same F27 IM, built in PDM, gives the same `templates.pkl` frames and Step 1–4 files as UF's batch
  `Output/F27/2026-11-23_155233` (a test that runs when that folder is reachable, plus a one-off manual check).
- **Hold**: with the flag off, each of the three layers refuses on its own (API, worker, engine), against a fake
  Salesforce that fails the test on any write.
- **API**: the permissions table (§8); job lifecycle (queued → running → done / failed / interrupted); edits on the
  newest batch only; downloads never serve the stored IM.
- **Real dry-run** against production (read only, allowed): its counts compared with UF's last dry-run of the same IM.
- **Frontend**: `npm run build`, the existing `sheet.test.mjs`, and tests for the new section's strings and tabs.

## 12. Later: PDM as the source

| Release | What |
|---|---|
| 3 | **IM vs PDM comparison**: every IM batch is also compared, per product and field, with what PDM holds; the differences are listed (information only). |
| 4 | Close PDM's gaps found in the mapping: 11 fields missing and 18 unclear (of 79), BOM slots 21 → 40, BOM kg per size (needs the distribution weight per size), finishing category, product-code padding, the `zone`/`highlight` loss in `save_style`, colour ids that change on every editor save. |
| 5 | **Build from PDM** (`from_pdm`): when a season's comparison is clean, its batches come from PDM and the IM is no longer used for uploads. |

Also later: deploy to reports-vm (single host, volume backed up with the database, nginx `client_max_body_size` for
`/api/sf/`, a person with VM access), CI.

## 13. Held questions

| # | Question | Meanwhile |
|---|---|---|
| H1 | Who is in `UPLOADERS`? | Empty: nobody can upload (and uploads are off anyway). |
| H2 | Who creates the read-only warehouse role for `auth.users`, and with which name? | Locally, a URL the user provides. |
| H3 | Which is authoritative for price, channel/status and name: PDM's Matrix or batch edits? | Batch edits change only that batch's upload, as today; PDM's values do not reach Salesforce (shown in Release 3). |
| H4 | Who writes and approves `seasons/*.json` (pricebooks, families, BOM slots, hang tag), and which season after F27? | F27 and F27-SWATCH only. |
| H5 | Sandbox trials from PDM: a per-batch target, or a "try on sandbox" action? | Target from `IM2SF_TARGET`; no trial button in Release 1 (writes are off). |
| H6 | Does the old Output store (95 batches, 2.4 GB) need importing? | No: F27 starts with a fresh batch from the newest IM; the old store stays on the Mac as an archive. |
