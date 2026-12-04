# Salesforce upload in PDM — Plan D1: the page's rules, the batch card, findings and history

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The first half of the Salesforce upload's screens in PDM: the `/api/sf` client in `api.js`
(downloads as Blobs, refusals with their `code`), one module of rules and English words for the whole section
(`frontend/src/sfupload.js`), and the screens of the batch card, the findings, History and the Edit log, each
tested and compiled. Plan D2 adds the review table, the product detail, the section that ties them together, the
styles and the *Styles · Salesforce upload* tabs in Browse.

**Architecture:** Spec `docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` §2 (D3, D5, D7), §6, §7, §8,
§9, §11. The screens live in `frontend/src/sections/Sf*.jsx` and are imported by `pages/Browse.jsx` (no new lazy
page). Everything that decides or translates — status words, the upload buttons' rule, filter parameters, finding
explanations, the engine's Indonesian messages — is in `frontend/src/sfupload.js`, a module without imports or JSX,
so `frontend/test/sfupload.test.mjs` imports and runs it the way `sheet.test.mjs` runs `channel.js`. `api.js` is
tested by running it against a fake `fetch`. The screens are pinned as text and compiled with the dev container's
esbuild until D2 Task 5 puts them on screen. **Requires** Plans A, C1, C2 (`/api/sf`, 352 backend tests).

**Tech Stack:** React 18.3, react-router-dom 6.26 (HashRouter), lucide-react 0.383, Vite 5.4 + esbuild (the dev
`web` container, node:20-alpine), Node ≥ 18 on the Mac for the tests (plain node scripts, no test framework).

**Rules for every task**
- Local only: branch `feat/sf-upload`, commits stay local, **no push**. Plain commit messages, **no Co-Authored-By
  lines**.
- **No Salesforce writes** (spec D5). Uploads stay switched off (`IM2SF_UPLOADS_ENABLED` unset) for all of Plan D;
  nothing here touches `.env` or `backend/`. The page never sends an upload while uploads are off: both upload
  buttons are disabled by one rule (`uploadBlocked`), the request is only made from the confirm dialog, and a
  `403 uploads_off` is shown and never retried.
- Frontend only, no new npm dependency, **no new lazy page**: `App.jsx` keeps nine `lazyPage(() => import(` and two
  `<ChunkBoundary>`, and every pin of `frontend/test/sheet.test.mjs` stays green (Browse's checked strings included).
- Every request goes through `request()` in `api.js` — the file's one `fetch`, pinned by `sheet.test.mjs` —
  downloads included (`fetch` + token + Blob; a plain link gets 401 since c6d808b).
- English UI (D7): the engine's words and messages become English in `sfupload.js`; finding codes are shown as they
  are, each with an English explanation.
- Only this checkout's containers (compose project `im-matrix-master-app`: `backend`, `web`, `db`); never the
  `im-matrix-master-app-release-plan` stack or any other worktree.
- Commands run from `/Users/webadmin/Dzawil/im-matrix-master-app`. Tests run on the Mac: `node frontend/test/sfupload.test.mjs` (and
  `node frontend/test/sheet.test.mjs`). Compiling runs in the dev `web` container, whose `node_modules` are Linux
  ones: a screen not yet imported by Browse is compiled with `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/<File>.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled`; the whole app with
  `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web npm run build -- --outDir /tmp/pdm-dist --emptyOutDir` (into the container's /tmp, so no
  `frontend/dist` appears in the working tree).
- New checks go into `frontend/test/sfupload.test.mjs` **above the line `// (new sections go above this line)`**, which
  stays just before the file's last two lines.

## Decisions where the spec is open (D1 and D2)

| Point | Decision |
|---|---|
| Where the code goes | `frontend/src/sfupload.js` (rules and words, no imports) and seven files in `frontend/src/sections/`: `SfUpload` (the section), `SfBatchCard`, `SfFindings`, `SfReviewTable`, `SfProductDetail`, `SfHistory` (History and the Edit log), `SfParts` (pager, pill). Browse imports `SfUpload` statically, so its chunk grows from 6.4 kB to 64.5 kB (19.9 kB gzipped); a guest downloads it with Browse and never renders it. |
| The view | `/#/browse?view=salesforce` through `useSearchParams` (replace, no history entry). Read only when `!readOnly`: a guest gets the style list whatever the address says, and no tabs. |
| The tabs | Two `card-title tab` buttons in Browse's band, drawn light on the dark band like the Matrix bar's (`.browse-views`); no `band-link`, so the band pins hold. Inside the section: *Review · History · Edit log*. |
| Season | `useSeason()`, PDM's chosen season (`F27`), matched exactly against `/api/sf/me` `seasons[].season`. The section has its own season picker (PDM's seasons from `/api/meta`, passed down by Browse) that calls `writeSeason`, like Browse's own picker; it never unchooses (`writeSeason('')` appears nowhere). `F27-SWATCH` (Release 2) is unreachable, as PDM has no such season. |
| English | Status words as spec §7; job words (*Upload IM, Process again, Retry dry-run, Upload all, Upload selected*; queued → *Waiting for the worker*); upload steps by the Step names. Engine messages through ordered rules in `englishMessage`: every refusal of the engine (BatchError, EditError), the build-stopping and blocking findings' messages, dry-run and pricebook errors, the lock messages, Python reprs unwrapped. A warning's detail text is shown as the IM check wrote it, under its code's English explanation. A message no rule knows is shown as it is, not hidden. The test checks every finding code raised in `backend/im2sf` has an explanation. |
| Salesforce login fails (§9) | A dry-run error naming `SalesforceAuthenticationFailed` / `INVALID_LOGIN` reads "Salesforce refused the login: the password or security token may have changed. The batch is unchanged; Retry dry-run once it is fixed." |
| Column filters | PDM's `ColumnFilter` (sort, value search, ticked values) on every column, the UPLOAD column included (ticked in English, sent as the engine's words). It gains one optional prop, `onOpen`, so a column's values are asked for (`…/values`, under the other filters) when its funnel opens. The server's condition rules (contains, >, …) are not offered; the search box covers "contains". |
| Table layout | 100 rows a page (finding lists and the edit log 50). Columns Salesforce fills in on upload (`ID`, `PRODUCT2ID`, `CREATEDDATE`, `CREATEDBYID`, `LASTMODIFIEDDATE`, `LASTMODIFIEDBYID`, `SYSTEMMODSTAMP`, `ISDELETED`, `ISSTANDARD`) are left out. A row opens its product. |
| Show (findings) | Collects the product keys of every finding of the code (pages of 500) and filters the table on `_key`; findings not tied to a product say so and open their list ("fix in the IM"). The dry-run's skipped rows (`…/skipped`) are a third group of the findings card. |
| Product detail | A dialog over the page, from four `…/rows` calls filtered on the product's `_key` and `GET …/edits`; no new route. Edits: price (Step 2 `UnitPrice`), status (Step 1 `DESCRIPTION`: 000 Only, 000+Shopify, Shopify Only) and name (Step 1 `NAME`, ≤ 80); other columns are not editable from the page although the API allows it. A product without a Step 2 row has no price to edit. |
| Selection | Tick boxes on the newest, non-WIP batch, also while uploads are off (ticking is harmless). Cleared when another batch is shown and when an upload job ends. A held product has a lock, and *Select all filtered* leaves held ones out (the server's `…/keys`). |
| The upload buttons | One rule, `uploadBlocked`: uploads off (from `/me` or the batch's `uploads_enabled`) first, then a job running, an outdated batch, a WIP season, then `can_upload` / `can_upload_selected`; the reason is the button's tooltip. A selected upload blocked by the batch says "(see the batch card)", where the batch's error is shown. |
| Confirm dialog | `ConfirmDialog` from `ui.jsx`, its message lines as block spans. *Upload all*: per object new / changed from the dry-run, the batch's edits, and "An upload cannot be undone: the old Salesforce values survive only in the upload log." *Upload selected*: from `…/selected-preview` (Step 1 new / changed, uploaded before, with edits); held or unknown products stop it with a toast instead of a dialog. *Upload IM* and *Process again* are confirmed too (a new batch; edits do not carry over); *Retry dry-run* is not (it only reads). |
| Jobs | On opening a season, `GET /api/sf/{season}/jobs` finds a job already queued or running; a job is followed with `GET /api/sf/jobs/{id}` every 2 s until it ends, then a toast says how it went and the batch, findings and table reload (a create or rebuild opens the newest batch). The progress bar has no measure while building or dry-running and counts the steps of an upload. While a job runs the job buttons are disabled; a job not started from this tab reads "Another job is running"; a `409 job_running` shows the same words and picks up the running job. An upload in progress warns "Do not restart PDM while the upload runs." |
| Downloads | `request(url, { blob: true })`, saved as `<batch id> <file name>` (the server's own name). The menu: validation report, dry-run log (once a dry-run ran), edits (xlsx), Step 1–4 per collection, each upload attempt's log. Never the stored IM. |
| Edit log xlsx | Per batch (Plan C2: no season-wide xlsx). The tab's batch filter starts on the batch on screen; *Download xlsx* is off on *All batches*. |
| Edits not in the IM | The batch card's `not_in_im` (edits of the last uploaded batch the newest IM still lacks) is a folded note on the card: not listed in §7, but returned by the API and the one warning that an edit is about to be lost. |
| Tests | `frontend/test/sfupload.test.mjs`, the harness of `sheet.test.mjs` (`is(got, want, what)`, exit 1 on a failure). No jsdom or test runner is added. |

## The API the page calls

All through `api.js`; `{season}` is the season file's name (`F27`), `{id}` a batch folder (`2026-12-04_101500`).

| `api.` | Route | Used by |
|---|---|---|
| `meta` (exists) | `GET /api/meta` | Browse: PDM's seasons for the section's picker |
| `sfMe` | `GET /api/sf/me` | the section: uploads on/off, seasons with settings |
| `sfJobs` | `GET /api/sf/{season}/jobs` | the section: a job already running |
| `sfJob` | `GET /api/sf/jobs/{job_id}` | the section: following a job |
| `sfBatch` | `GET /api/sf/{season}/batches/latest`, `GET /api/sf/{season}/batches/{id}` | the batch card |
| `sfBatches` | `GET /api/sf/{season}/batches` | History; the Edit log's batch filter |
| `sfRows` | `GET …/batches/{id}/rows` | the review table; the product detail |
| `sfValues` | `GET …/batches/{id}/values` | a column's funnel |
| `sfKeys` | `GET …/batches/{id}/keys` | *Select all filtered* |
| `sfIssues` | `GET …/batches/{id}/issues` | findings: counts, *Show*, lists |
| `sfSkipped` | `GET …/batches/{id}/skipped` | findings: the dry-run's skipped rows |
| `sfFile` | `GET …/batches/{id}/files/{name}` | downloads (Blob) |
| `sfEditsXlsx` | `GET …/batches/{id}/edits.xlsx` | downloads; the Edit log |
| `sfEdits` | `GET …/batches/{id}/edits` | the product detail |
| `sfSaveEdit` | `PUT …/batches/{id}/edits` | the product detail |
| `sfRevertEdit` | `DELETE …/batches/{id}/edits/{edit_id}` | *Revert to IM* |
| `sfEditLog` | `GET /api/sf/{season}/edit-log` | the Edit log |
| `sfSelectedPreview` | `POST …/batches/{id}/selected-preview` | the confirm dialog of *Upload selected* |
| `sfUploadIm` | `POST /api/sf/{season}/im` (multipart `file`) | *Upload IM* → create job |
| `sfRebuild` | `POST /api/sf/{season}/rebuild` | *Process again* → rebuild job |
| `sfRetryDryRun` | `POST …/batches/{id}/retry-dry-run` | *Retry dry-run* → job |
| `sfUpload` | `POST …/batches/{id}/upload` `{part: main\|selected, keys?, confirm: true}` | *Upload all* / *Upload selected*, from the confirm dialog only; disabled while uploads are off, `403 uploads_off` shown, never retried |

## Files (D1)

| File | Responsibility |
|---|---|
| `frontend/src/api.js` (modify) | `request()` returns a Blob on `blob: true`, and its errors carry `status` and the server's `code`; the `sf*` client |
| `frontend/src/sfupload.js` (create) | the section's words and rules: status words, steps, the batch card's data, jobs, the upload buttons' rule, filter parameters, BOM lines, finding explanations, the engine's messages in English |
| `frontend/src/sections/SfParts.jsx` (create) | the pager and the status pill |
| `frontend/src/sections/SfBatchCard.jsx` (create) | the batch card: facts, dry-run summary, *Upload IM*, *Process again*, *Retry dry-run*, downloads, the job's progress |
| `frontend/src/sections/SfFindings.jsx` (create) | findings by code (blocking, warnings) with *Show* and lists; the dry-run's skipped rows |
| `frontend/src/sections/SfHistory.jsx` (create) | History (batches, every upload attempt and its log) and `SfEditLog` (the season's edit log, xlsx per batch) |
| `frontend/test/sfupload.test.mjs` (create) | the section's tests: requests, rules, words, screens |

---

### Task 0: Baseline

- [ ] **Step 1:** `git branch --show-current && git status --short`
  Expected: `feat/sf-upload`; only `?? backend/scripts/backfill_bom_sf.py`, `?? marketing-calendar.md` and, unless
  they were committed, the two Plan D files under `docs/superpowers/plans/`.
- [ ] **Step 2:** `node frontend/test/sheet.test.mjs > /tmp/sheet.out; echo "exit $?"; grep -c '^ok' /tmp/sheet.out; tail -1 /tmp/sheet.out`
  → `exit 0`, `1214`, `all passed`.
- [ ] **Step 3:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web npm run build -- --outDir /tmp/pdm-dist --emptyOutDir 2>&1 | tail -2`
  → the last line is `✓ built in …`; the line above it lists `index-….js`.
- [ ] **Step 4:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `352 passed, 3 skipped`
  (Plan C2's end state).
- [ ] **Step 5:** `grep -E '^IM2SF_UPLOADS_ENABLED' .env || echo unset` → `unset` (or `IM2SF_UPLOADS_ENABLED=false`):
  uploads are switched off, and stay so.

### Task 1: The `/api/sf` client

**Files:** Create `frontend/test/sfupload.test.mjs`; Modify `frontend/src/api.js` (`request`, the end of `api`).

- [ ] **Step 1: Failing test** — `frontend/test/sfupload.test.mjs`:
```js
/**
 * The Salesforce upload in Browse (spec
 * docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §7, §11).
 *
 *   node frontend/test/sfupload.test.mjs        (from the project root)
 *
 * api.js and sfupload.js have no JSX, so they are imported and run: api.js
 * with its session import swapped for a stub and `fetch` replaced by a fake
 * server, which is how the requests themselves are checked. The screens are
 * JSX and are read as text, the way sheet.test.mjs reads the pages.
 */
import fs from 'fs';

const read = (f) => fs.readFileSync(f, 'utf8');

let fails = 0;
const is = (got, want, what) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) {
    fails += 1;
    console.log(`FAIL  ${what}\n        got  ${JSON.stringify(got)}`
                + `\n        want ${JSON.stringify(want)}`);
  } else {
    console.log(`ok    ${what}`);
  }
};

// ---------------------------------------------------------------- api.js --
console.log('-- the /api/sf requests --');
const apiSrc = read('frontend/src/api.js');
const { api } = await import('data:text/javascript,' + encodeURIComponent(
  apiSrc.replace(/^import .*'\.\/session\.js';$/m,
    "const readSession = () => ({ token: 'tok' }); const writeSession = () => {};"
    + " const SESSION_EXPIRED = 'expired';")));

// A fake server: every call is recorded, and answers with `reply`.
const calls = [];
let reply = () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url, method: init.method || 'GET', body: init.body, headers: init.headers || {} });
  return reply();
};
const last = () => calls[calls.length - 1];
const json = (status, body) => () => new Response(JSON.stringify(body),
  { status, headers: { 'Content-Type': 'application/json' } });

await api.sfMe();
is([last().url, last().method], ['/api/sf/me', 'GET'], 'who and which seasons: GET /api/sf/me');
is(last().headers.Authorization, 'Bearer tok', 'with the session token, like every call');
await api.sfBatch('F27');
is(last().url, '/api/sf/F27/batches/latest', 'no batch id is the newest batch');
await api.sfBatch('F27', '2026-12-04_101500');
is(last().url, '/api/sf/F27/batches/2026-12-04_101500', 'an id is that batch');
await api.sfBatches('F27');
is(last().url, '/api/sf/F27/batches', 'the season’s batches');
await api.sfRows('F27', 'B1', { step: 'step2', q: '', edited: false, filters: '', sort: 'NAME:asc', page: 2, size: 100 });
is(last().url, '/api/sf/F27/batches/B1/rows?step=step2&sort=NAME%3Aasc&page=2&size=100',
  'rows: empty and false parameters are left out');
await api.sfRows('F27', 'B1', { step: 'step1', edited: true });
is(last().url, '/api/sf/F27/batches/B1/rows?step=step1&edited=true', 'and true is sent as true');
await api.sfValues('F27', 'B1', { step: 'step1', column: 'NAME' });
is(last().url, '/api/sf/F27/batches/B1/values?step=step1&column=NAME', 'a column’s values');
await api.sfKeys('F27', 'B1', { step: 'step1', q: 'crew' });
is(last().url, '/api/sf/F27/batches/B1/keys?step=step1&q=crew', 'Select all filtered asks for the keys');
await api.sfIssues('F27', 'B1', { code: 'SKU_GANDA', size: 500 });
is(last().url, '/api/sf/F27/batches/B1/issues?code=SKU_GANDA&size=500', 'findings of one code');
await api.sfSkipped('F27', 'B1', { page: 1, size: 50 });
is(last().url, '/api/sf/F27/batches/B1/skipped?page=1&size=50', 'the dry-run’s skipped rows');
await api.sfEdits('F27', 'B1');
is(last().url, '/api/sf/F27/batches/B1/edits', 'the batch’s edits');
await api.sfSaveEdit('F27', 'B1', { step: 'step2', column: 'UnitPrice', key: 'K | F', value: '70', pricebook: null });
is([last().url, last().method, JSON.parse(last().body)],
  ['/api/sf/F27/batches/B1/edits', 'PUT', { step: 'step2', column: 'UnitPrice', key: 'K | F', value: '70', pricebook: null }],
  'an edit is a PUT of step, column, key, value');
await api.sfRevertEdit('F27', 'B1', 'e3');
is([last().url, last().method], ['/api/sf/F27/batches/B1/edits/e3', 'DELETE'], 'Revert to IM deletes the edit');
await api.sfEditLog('F27', { batch: '', sku: 'crew', field: 'price', page: 1, size: 50 });
is(last().url, '/api/sf/F27/edit-log?sku=crew&field=price&page=1&size=50', 'the season’s edit log');
await api.sfSelectedPreview('F27', 'B1', ['A | F', 'B | F']);
is([last().url, last().method, JSON.parse(last().body)],
  ['/api/sf/F27/batches/B1/selected-preview', 'POST', { keys: ['A | F', 'B | F'] }],
  'what Upload selected would send');
await api.sfUploadIm('F27', new Blob(['PK']));
is([last().url, last().method, last().body instanceof FormData, last().body.has('file')],
  ['/api/sf/F27/im', 'POST', true, true], 'Upload IM posts the workbook as the form field "file"');
is('Content-Type' in last().headers, false, 'and lets the browser write the multipart header');
await api.sfRebuild('F27');
is([last().url, last().method], ['/api/sf/F27/rebuild', 'POST'], 'Process again');
await api.sfRetryDryRun('F27', 'B1');
is([last().url, last().method], ['/api/sf/F27/batches/B1/retry-dry-run', 'POST'], 'Retry dry-run');
await api.sfJob(41);
is(last().url, '/api/sf/jobs/41', 'one job');
await api.sfJobs('F27');
is(last().url, '/api/sf/F27/jobs', 'the season’s jobs');
await api.sfUpload('F27', 'B1', 'main');
is([last().url, last().method, JSON.parse(last().body)],
  ['/api/sf/F27/batches/B1/upload', 'POST', { part: 'main', confirm: true }], 'Upload all: part main, confirmed');
await api.sfUpload('F27', 'B1', 'selected', ['A | F']);
is(JSON.parse(last().body), { part: 'selected', keys: ['A | F'], confirm: true },
  'Upload selected: part selected with its keys');

reply = () => new Response(new Blob(['xlsx']), { status: 200 });
const file = await api.sfFile('F27', 'B1', 'Step_1/Upload Product FALL.xlsx');
is(last().url, '/api/sf/F27/batches/B1/files/Step_1/Upload%20Product%20FALL.xlsx',
  'a download keeps its folder and encodes each part');
is([file instanceof Blob, await file.text()], [true, 'xlsx'], 'and comes back as a Blob, through request()');
await api.sfEditsXlsx('F27', 'B1');
is(last().url, '/api/sf/F27/batches/B1/edits.xlsx', 'the batch’s edits as xlsx');

reply = json(403, { error: 'Uploads to Salesforce are switched off', code: 'uploads_off' });
const off = await api.sfUpload('F27', 'B1', 'main').catch((e) => e);
is([off.message, off.status, off.code], ['Uploads to Salesforce are switched off', 403, 'uploads_off'],
  'a refusal keeps its words, its status and its code');
reply = json(409, { error: 'Another job is running', code: 'job_running' });
is((await api.sfRebuild('F27').catch((e) => e)).code, 'job_running', 'so the page can tell a busy season apart');
reply = json(404, { error: 'No batch yet: upload an IM' });
const none = await api.sfBatch('F27').catch((e) => e);
is([none.status, none.code], [404, null], 'an error without a code has none');

// Still one fetch in the file: downloads go through request() too.
is([...apiSrc.matchAll(/^.*\bfetch\(/gm)].map((m) => m[0].trim()), ['const res = await fetch('],
  'api.js still calls fetch in one place only');

// (new sections go above this line)
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: Node stops before the first check with `TypeError: api.sfMe is not a function` (exit 1).
- [ ] **Step 3: Implement** — three changes in `frontend/src/api.js`. Replace
```js
async function request(url, options = {}) {
```
  with
```js
// `blob: true` hands back the body as a Blob instead of reading it as JSON:
// a download has to carry the token like every other call (a plain link
// gets 401), so it comes through here too rather than through a fetch of
// its own.
async function request(url, { blob = false, ...options } = {}) {
```
  then replace
```js
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch { /* keep default */ }
    throw new Error(msg);
  }
```
  with
```js
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    let code = null;
    try {
      const body = await res.json();
      msg = body.error || msg;
      code = body.code || null;
    } catch { /* keep default */ }
    // The status and the server's `code` ride along, for the pages that act
    // on them rather than only showing the words (the Salesforce upload's
    // uploads_off and job_running).
    const err = new Error(msg);
    err.status = res.status;
    err.code = code;
    throw err;
  }
  if (blob) return res.blob();
```
  and replace the end of the file,
```js
      { method: 'POST', body: form });
  },
};
```
  with
```js
      { method: 'POST', body: form });
  },

  // ---- The Salesforce upload (Browse → Salesforce upload) ----
  // Operators only: every /api/sf route answers 403 to a guest. `season` is
  // the season file's name (F27), `id` a batch folder (2026-12-04_101500).
  // Jobs answer 202 with {job}; a second one in the season is 409
  // job_running, and an upload while uploads are off is 403 uploads_off.
  sfMe: () => request('/api/sf/me'),
  sfBatches: (season) => request(`${sfRoot(season)}/batches`),
  // No id: the newest batch.
  sfBatch: (season, id) => request(`${sfRoot(season)}/batches/${id ? encodeURIComponent(id) : 'latest'}`),
  sfRows: (season, id, params) => request(`${sfBatchUrl(season, id)}/rows?${sfQuery(params)}`),
  sfValues: (season, id, params) => request(`${sfBatchUrl(season, id)}/values?${sfQuery(params)}`),
  sfKeys: (season, id, params) => request(`${sfBatchUrl(season, id)}/keys?${sfQuery(params)}`),
  sfIssues: (season, id, params) => request(`${sfBatchUrl(season, id)}/issues?${sfQuery(params)}`),
  sfSkipped: (season, id, params) => request(`${sfBatchUrl(season, id)}/skipped?${sfQuery(params)}`),
  // An xlsx of the batch, as a Blob. `name` may name a folder in the batch
  // ("Step_1/Upload Product FALL.xlsx"), so each part is encoded on its own.
  sfFile: (season, id, name) =>
    request(`${sfBatchUrl(season, id)}/files/${name.split('/').map(encodeURIComponent).join('/')}`,
      { blob: true }),
  sfEditsXlsx: (season, id) => request(`${sfBatchUrl(season, id)}/edits.xlsx`, { blob: true }),
  sfEdits: (season, id) => request(`${sfBatchUrl(season, id)}/edits`),
  sfSaveEdit: (season, id, edit) =>
    request(`${sfBatchUrl(season, id)}/edits`, { method: 'PUT', body: JSON.stringify(edit) }),
  sfRevertEdit: (season, id, editId) =>
    request(`${sfBatchUrl(season, id)}/edits/${encodeURIComponent(editId)}`, { method: 'DELETE' }),
  sfEditLog: (season, params) => request(`${sfRoot(season)}/edit-log?${sfQuery(params)}`),
  sfSelectedPreview: (season, id, keys) =>
    request(`${sfBatchUrl(season, id)}/selected-preview`, {
      method: 'POST', body: JSON.stringify({ keys }),
    }),
  sfUploadIm: (season, file) => {
    const form = new FormData();
    form.append('file', file);
    return request(`${sfRoot(season)}/im`, { method: 'POST', body: form });
  },
  sfRebuild: (season) => request(`${sfRoot(season)}/rebuild`, { method: 'POST' }),
  sfRetryDryRun: (season, id) =>
    request(`${sfBatchUrl(season, id)}/retry-dry-run`, { method: 'POST' }),
  // `confirm` is the operator's yes in the confirm dialog; the server refuses
  // an upload without it. `keys` go with part "selected" only.
  sfUpload: (season, id, part, keys) =>
    request(`${sfBatchUrl(season, id)}/upload`, {
      method: 'POST',
      body: JSON.stringify(part === 'selected' ? { part, keys, confirm: true } : { part, confirm: true }),
    }),
  sfJob: (jobId) => request(`/api/sf/jobs/${encodeURIComponent(jobId)}`),
  sfJobs: (season) => request(`${sfRoot(season)}/jobs`),
};

function sfRoot(season) {
  return `/api/sf/${encodeURIComponent(season)}`;
}

function sfBatchUrl(season, id) {
  return `${sfRoot(season)}/batches/${encodeURIComponent(id)}`;
}

// Empty and false are left out: the server reads a missing parameter as its
// default, and "edited=false" would be one more thing to parse.
function sfQuery(params = {}) {
  return new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== '' && v != null && v !== false));
}
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → the last line is `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `31`.
  And `node frontend/test/sheet.test.mjs | tail -1` → `all passed` (its api.js pins: one `fetch`, the 204, the 401).
- [ ] **Step 5:** `git add frontend/src/api.js frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the /api/sf client; downloads as Blobs through request(), errors keep their code"`

### Task 2: The section's words and rules

**Files:** Create `frontend/src/sfupload.js`; Modify `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
// ------------------------------------------------------------ sfupload.js --
console.log('\n-- the words --');
const sf = await import('data:text/javascript,' + encodeURIComponent(read('frontend/src/sfupload.js')));

is(['ditahan', 'siap_review', 'sedang_upload', 'diupload', 'sebagian_gagal', 'usang'].map(sf.batchStatus),
  ['Held', 'Ready for review', 'Uploading', 'Uploaded', 'Partly failed', 'Outdated'],
  'the batch status words of spec §7');
is(['belum', 'sudah', 'gagal', 'dilewati', 'terputus'].map(sf.productUpload),
  ['Not yet', 'Uploaded', 'Failed', 'Skipped', 'Interrupted'], 'and the UPLOAD column’s');
is(sf.batchStatus('something_new'), 'something_new', 'a word it does not know is shown as it is');
is(sf.STEPS.map((s) => s.label),
  ['Step 1 products', 'Step 2 standard prices', 'Step 3 pricebook prices', 'Step 4 product details'],
  'the four steps, named as the spec names them');
is(sf.batchTitle('2026-12-04_101502'), '4 Dec 2026, 10:15', 'a batch is named by when it was made');
is(sf.when('2026-12-04T09:05:59+08:00'), '4 Dec 2026, 09:05', 'and so is every engine time');
is([sf.fieldLabel('price'), sf.fieldLabel('status'), sf.fieldLabel('name'), sf.fieldLabel('step4.BOMLM__C')],
  ['Price', 'Status', 'Name', 'Step 4 BOMLM__C'], 'the edited fields');
is(['simpan', 'kembali ke IM', 'batal'].map(sf.editAction),
  ['Saved', 'Back to the IM value', 'Reverted to IM'], 'and what happened to them');

console.log('\n-- the batch card --');
const dry = sf.dryRunTable([
  { STEP: '1 Product2', AKSI: 'akan insert', JUMLAH: 120 },
  { STEP: '1 Product2', AKSI: 'akan update', JUMLAH: 30 },
  { STEP: '1 Product2', AKSI: 'sama', JUMLAH: 2700 },
  { STEP: '1 Product2', AKSI: 'dilewati', JUMLAH: 3 },
  { STEP: '3 Harga collection + Wholesale', AKSI: 'akan insert', JUMLAH: 90 },
]);
is(dry.map((r) => [r.object, r.insert, r.update, r.same, r.skipped]),
  [['Products', 120, 30, 2700, 3], ['Standard prices', 0, 0, 0, 0],
   ['Pricebook prices', 90, 0, 0, 0], ['Product details', 0, 0, 0, 0]],
  'the dry-run summary: new, changed, same and skipped per object');
is(sf.batchFiles({ collections: ['FALL'], dry_run_steps: [{}],
  attempts: [{ part: 'main', attempt: 1, files: 'upload_1' }, { part: 'selected', attempt: 2, files: null }] })
  .map((f) => f.name),
  ['laporan_validasi.xlsx', 'dryrun_upload_log.xlsx', 'edits.xlsx', 'Step_1/Upload Product FALL.xlsx',
   'Step_2/Upload Standard Pricebook FALL.xlsx', 'Step_3/Upload Pricebook FALL.xlsx',
   'Step_4/Upload Additional Product Info FALL.xlsx', 'upload_1/upload_log.xlsx'],
  'downloads: the validation report, the dry-run log, the edits, Step 1–4 and each upload log');
is(sf.batchFiles({ collections: [] }).some((f) => f.name.startsWith('input - ')), false,
  'never the stored IM');
is(sf.savedName('B1', 'Step_1/Upload Product FALL.xlsx'), 'B1 Upload Product FALL.xlsx',
  'saved under the batch’s name, as the server names it');

console.log('\n-- jobs --');
is([sf.jobActive({ status: 'queued' }), sf.jobActive({ status: 'running' }), sf.jobActive({ status: 'done' }),
  sf.jobActive(null)], [true, true, false, false], 'queued and running are the active ones');
is([sf.jobLabel({ kind: 'create' }), sf.jobLabel({ kind: 'rebuild' }), sf.jobLabel({ kind: 'retry_dry_run' }),
  sf.jobLabel({ kind: 'upload', part: 'main' }), sf.jobLabel({ kind: 'upload', part: 'selected' })],
  ['Upload IM', 'Process again', 'Retry dry-run', 'Upload all', 'Upload selected'], 'each job by its button');
is(sf.jobProgress({ kind: 'create', status: 'queued', progress: {} }),
  { text: 'Waiting for the worker', value: null }, 'a queued job waits for the worker');
is(sf.jobProgress({ kind: 'rebuild', status: 'running', progress: { phase: 'building' } }),
  { text: 'Building the batch from the IM', value: null }, 'a build has no measure');
is(sf.jobProgress({ kind: 'upload', status: 'running', progress: { phase: 'uploading' }, step: '2 Harga standard' }),
  { text: 'Uploading to Salesforce: Step 2 standard prices', value: 0.4 }, 'an upload counts its steps');

console.log('\n-- the upload buttons --');
const ready = { uploads_enabled: true, is_latest: true, wip: false, status: 'siap_review',
  can_upload: true, can_upload_selected: true, error: null };
for (const part of ['main', 'selected']) {
  is(sf.uploadBlocked({ batch: ready, uploadsEnabled: false, busy: false, part, selected: 3 }),
    'Uploads to Salesforce are switched off', `${part}: off while uploads are switched off`);
  is(sf.uploadBlocked({ batch: { ...ready, uploads_enabled: false }, uploadsEnabled: true, busy: false, part, selected: 3 }),
    'Uploads to Salesforce are switched off', `${part}: off when the batch says so, whatever /me said`);
  is(sf.uploadBlocked({ batch: ready, uploadsEnabled: true, busy: true, part, selected: 3 }),
    'Another job is running', `${part}: off while a job runs`);
}
is(sf.uploadBlocked({ batch: ready, uploadsEnabled: true, busy: false, part: 'main' }), '',
  'Upload all goes when the batch is ready and uploads are on');
is(sf.uploadBlocked({ batch: { ...ready, status: 'ditahan', can_upload: false }, uploadsEnabled: true, busy: false, part: 'main' }),
  'Held: fix the blocking findings in the IM, then Process again', 'and not while blocking findings hold it');
is(sf.uploadBlocked({ batch: ready, uploadsEnabled: true, busy: false, part: 'selected', selected: 0 }),
  'Tick the products to upload first', 'Upload selected needs a selection');
is(sf.uploadBlocked({ batch: ready, uploadsEnabled: true, busy: false, part: 'selected', selected: 2 }), '',
  'and goes with one');
is(sf.uploadBlocked({ batch: { ...ready, is_latest: false }, uploadsEnabled: true, busy: false, part: 'main' }),
  'Only the newest batch can be uploaded', 'an outdated batch never');
is(sf.editBlocked({ can_edit: false, is_latest: true, status: 'diupload' }),
  'The batch is uploaded: it cannot be edited', 'edits: why not');
is(sf.editBlocked({ can_edit: true }), '', 'and nothing when they may');

console.log('\n-- the table’s filters --');
is(sf.filterParam({}, null, ''), '', 'no filter is no parameter');
is(JSON.parse(sf.filterParam({ NAME: ['A', ''], UPLOAD: ['gagal'] }, { label: 'SKU_GANDA', keys: ['K | F'] })),
  { NAME: { rules: [], join: 'and', included: ['A', ''] },
    UPLOAD: { rules: [], join: 'and', included: ['gagal'] },
    _key: { rules: [], join: 'and', included: ['K | F'] } },
  'ticked values and a finding’s products, in the server’s shape');
is(['Failed', 'Not yet', 'Interrupted'].map(sf.uploadWord), ['gagal', 'belum', 'terputus'],
  'the UPLOAD column is ticked in English and filtered in the engine’s words');
is(JSON.parse(sf.productFilter('K | F')), { _key: { rules: [], join: 'and', included: ['K | F'] } },
  'one product’s rows');
is([sf.sortParam({ column: 'NAME', dir: 'desc' }), sf.sortParam(null)], ['NAME:desc', ''], 'the sort');
is(sf.bomLines({ BOM1__C: 'Y1 RED', BOM1QTY__C: 0.25, BOM2__C: '', BOM3__C: 'XBP4', BOM3QTY__C: 6 }),
  [{ slot: 1, item: 'Y1 RED', qty: '0.25' }, { slot: 3, item: 'XBP4', qty: '6' }], 'BOM 1–40: the filled slots');
is([sf.isBomColumn('BOM12QTY__C'), sf.isBomColumn('BOMLM__C')], [true, false], 'BOM n, not the label BOMs');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: the api checks pass, then `Error: ENOENT: no such file or directory, open 'frontend/src/sfupload.js'` (exit 1).
- [ ] **Step 3: Implement** — `frontend/src/sfupload.js`:
```js
/**
 * The Salesforce upload's words and rules (Browse → Salesforce upload).
 *
 * Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §7. The
 * engine behind /api/sf (backend/im2sf) speaks Indonesian, and the API passes
 * its status words and messages through as the engine wrote them (Plan C2).
 * This is where they become English, once, for every screen of the section.
 *
 * No imports and no JSX, so frontend/test/sfupload.test.mjs can import the
 * file as it is, without a build.
 */

// ---- status words (spec §7) ----

export const BATCH_STATUS = {
  ditahan: 'Held',
  siap_review: 'Ready for review',
  sedang_upload: 'Uploading',
  diupload: 'Uploaded',
  sebagian_gagal: 'Partly failed',
  usang: 'Outdated',
};

// The UPLOAD column: the last upload of each product.
export const PRODUCT_UPLOAD = {
  belum: 'Not yet',
  sudah: 'Uploaded',
  gagal: 'Failed',
  dilewati: 'Skipped',
  terputus: 'Interrupted',
};

// The pill's colour says what to do about it, not which word it is.
const BATCH_TONE = {
  ditahan: 'bad', siap_review: 'ready', sedang_upload: 'busy',
  diupload: 'done', sebagian_gagal: 'bad', usang: 'old',
};
const UPLOAD_TONE = { belum: '', sudah: 'done', gagal: 'bad', dilewati: 'warn', terputus: 'bad' };

export const batchStatus = (word) => BATCH_STATUS[word] || word || '—';
export const batchTone = (word) => BATCH_TONE[word] || '';
export const productUpload = (word) => PRODUCT_UPLOAD[word] || word || '—';
export const uploadTone = (word) => UPLOAD_TONE[word] || '';
// Back from the English to the engine's word, for the UPLOAD column's filter.
export const uploadWord = (label) => Object.keys(PRODUCT_UPLOAD).find((w) => PRODUCT_UPLOAD[w] === label) || label;

// ---- the four steps ----

// `log` is how the engine names the step in its logs and progress.
export const STEPS = [
  { id: 'step1', label: 'Step 1 products', object: 'Products', log: '1 Product2',
    folder: 'Step_1', file: 'Upload Product' },
  { id: 'step2', label: 'Step 2 standard prices', object: 'Standard prices', log: '2 Harga standard',
    folder: 'Step_2', file: 'Upload Standard Pricebook' },
  { id: 'step3', label: 'Step 3 pricebook prices', object: 'Pricebook prices',
    log: '3 Harga collection + Wholesale', folder: 'Step_3', file: 'Upload Pricebook' },
  { id: 'step4', label: 'Step 4 product details', object: 'Product details',
    log: '4 Additional Product Info', folder: 'Step_4', file: 'Upload Additional Product Info' },
];

// Columns Salesforce fills in on upload: always empty in a batch, so the
// tables leave them out.
export const SYSTEM_COLUMNS = [
  'ID', 'PRODUCT2ID', 'CREATEDDATE', 'CREATEDBYID', 'LASTMODIFIEDDATE',
  'LASTMODIFIEDBYID', 'SYSTEMMODSTAMP', 'ISDELETED', 'ISSTANDARD',
];

// The status a product can be given (backend/im2sf/edits.py STATUSES).
export const STATUSES = ['000 Only', '000+Shopify', 'Shopify Only'];

// The three edits of Release 1, and the cell each is made through.
export const EDIT_FIELDS = [
  { field: 'price', label: 'Price', step: 'step2', column: 'UnitPrice' },
  { field: 'status', label: 'Status', step: 'step1', column: 'DESCRIPTION' },
  { field: 'name', label: 'Name', step: 'step1', column: 'NAME' },
];

export const fieldLabel = (field) => {
  const known = EDIT_FIELDS.find((f) => f.field === field);
  if (known) return known.label;
  const m = /^step(\d)\.(.+)$/.exec(field || '');
  return m ? `Step ${m[1]} ${m[2]}` : field || '';
};

export const EDIT_ACTION = { simpan: 'Saved', 'kembali ke IM': 'Back to the IM value', batal: 'Reverted to IM' };
export const editAction = (word) => EDIT_ACTION[word] || word || '';

// ---- the batch ----

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-12-04_101500' reads as '4 Dec 2026, 10:15'. */
export function batchTitle(id) {
  const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})/.exec(id || '');
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}, ${m[4]}:${m[5]}` : id || '';
}

/** An engine time ('2026-12-04T10:15:02' or with +08:00) as '4 Dec 2026, 10:15'. */
export function when(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(text || '');
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}, ${m[4]}:${m[5]}` : text || '';
}

export const count = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'));

/** A cell as the tables show it. */
export function show(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  return String(value);
}

/**
 * The dry-run's counts per object, from its log's summary (the batch card's
 * `dry_run_steps`: rows of {STEP, AKSI, JUMLAH}, AKSI without its reason).
 */
export function dryRunTable(rows = []) {
  return STEPS.map((s) => {
    const of = (action) => rows
      .filter((r) => r.STEP === s.log && r.AKSI === action)
      .reduce((n, r) => n + (Number(r.JUMLAH) || 0), 0);
    return { id: s.id, object: s.object, insert: of('akan insert'), update: of('akan update'),
      same: of('sama'), skipped: of('dilewati') };
  });
}

/** The xlsx files a batch offers, in the order the Downloads menu lists them. */
export function batchFiles(batch) {
  const files = [{ label: 'Validation report', name: 'laporan_validasi.xlsx' }];
  if ((batch.dry_run_steps || []).length) {
    files.push({ label: 'Dry-run log', name: 'dryrun_upload_log.xlsx' });
  }
  // Made by the server from edits.json and the edit log, not a file of the batch.
  files.push({ label: 'Edits', name: 'edits.xlsx', edits: true });
  for (const s of STEPS) {
    for (const c of batch.collections || []) {
      files.push({ label: `${s.label} · ${c}`, name: `${s.folder}/${s.file} ${c}.xlsx` });
    }
  }
  for (const a of batch.attempts || []) {
    if (a.files) {
      files.push({ label: `Upload log · ${a.part === 'selected' ? 'selected' : 'all'} #${a.attempt}`,
        name: `${a.files}/upload_log.xlsx` });
    }
  }
  return files;
}

/** The name a downloaded file is saved under: the batch first, as the server names it. */
export const savedName = (batchId, name) => `${batchId} ${name.split('/').pop()}`;

/**
 * Hand a downloaded Blob to the browser as a file. The one function in this
 * module that touches the page; nothing here calls it on import.
 */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- jobs ----

export const POLL_MS = 2000;

const JOB_KIND = { create: 'Upload IM', rebuild: 'Process again', retry_dry_run: 'Retry dry-run' };
const JOB_PHASE = {
  building: 'Building the batch from the IM',
  dry_run: 'Dry-run against Salesforce (read only)',
  uploading: 'Uploading to Salesforce',
};
export const JOB_STATUS = {
  queued: 'Queued', running: 'Running', done: 'Done', failed: 'Failed', interrupted: 'Interrupted',
};

export const jobActive = (job) => !!job && (job.status === 'queued' || job.status === 'running');

export function jobLabel(job) {
  if (!job) return '';
  if (job.kind === 'upload') return job.part === 'selected' ? 'Upload selected' : 'Upload all';
  return JOB_KIND[job.kind] || job.kind;
}

// Where a running upload is, in the order the engine goes (batch.py
// upload_batch: the pricebooks, the four steps, then "selesai").
const UPLOAD_STEPS = ['pricebook', ...STEPS.map((s) => s.log), 'selesai'];

/** How far a job is: {text, value} — value 0..1 for an upload, null while there is no measure. */
export function jobProgress(job) {
  if (!job) return { text: '', value: null };
  if (job.status === 'queued') return { text: 'Waiting for the worker', value: null };
  const phase = JOB_PHASE[job.progress?.phase] || 'Starting';
  if (job.kind !== 'upload' || !job.step) return { text: phase, value: null };
  const at = UPLOAD_STEPS.indexOf(job.step);
  if (at < 0) return { text: phase, value: null };
  const name = job.step === 'pricebook' ? 'pricebooks'
    : job.step === 'selesai' ? 'finishing' : STEPS[at - 1].label;
  return { text: `${phase}: ${name}`, value: at / (UPLOAD_STEPS.length - 1) };
}

// ---- the upload buttons ----

export const UPLOADS_OFF = 'Uploads to Salesforce are switched off';
export const JOB_RUNNING = 'Another job is running';

/**
 * Why an upload button is off, or '' when it may be pressed. `part` is
 * 'main' (Upload all) or 'selected' (Upload selected, `selected` products
 * ticked). Uploads switched off comes first and overrides everything: the
 * page never offers an upload the server would refuse with uploads_off.
 */
export function uploadBlocked({ batch, uploadsEnabled, busy, part, selected = 0 }) {
  if (!uploadsEnabled || !batch || !batch.uploads_enabled) return UPLOADS_OFF;
  if (busy) return JOB_RUNNING;
  if (!batch.is_latest) return 'Only the newest batch can be uploaded';
  if (batch.wip) return 'Uploads are not open for this season yet (work in progress)';
  if (part === 'selected') {
    if (!batch.can_upload_selected) return 'The selected products cannot be uploaded now (see the batch card)';
    return selected ? '' : 'Tick the products to upload first';
  }
  if (batch.can_upload) return '';
  if (batch.status === 'ditahan') return 'Held: fix the blocking findings in the IM, then Process again';
  if (batch.status === 'diupload') return 'Already uploaded';
  if (batch.status === 'sedang_upload') return 'An upload is running';
  return 'This batch cannot be uploaded';
}

/** Why the batch cannot be edited, or '' when it can. */
export function editBlocked(batch) {
  if (!batch) return 'No batch';
  if (batch.can_edit) return '';
  if (!batch.is_latest) return 'Only the newest batch can be edited';
  return `The batch is ${batchStatus(batch.status).toLowerCase()}: it cannot be edited`;
}

// ---- the review table's filters ----

/**
 * The `filters` parameter of …/rows, …/values and …/keys: JSON {column:
 * {rules, join, included}} (backend/app/sf_filters.py). The page sets ticked
 * values only; `focus` (the products of a finding) is a filter on the
 * product key.
 */
export function filterParam(ticked = {}, focus = null) {
  const out = {};
  for (const [column, values] of Object.entries(ticked)) {
    if (Array.isArray(values)) out[column] = { rules: [], join: 'and', included: values };
  }
  if (focus) out._key = { rules: [], join: 'and', included: focus.keys };
  return Object.keys(out).length ? JSON.stringify(out) : '';
}

/** One product's rows, for its detail: the product key and nothing else. */
export const productFilter = (key) => JSON.stringify({ _key: { rules: [], join: 'and', included: [key] } });

/** The sort parameter: 'COLUMN:asc', or '' for the server's order. */
export const sortParam = (sort) => (sort ? `${sort.column}:${sort.dir}` : '');

// ---- what a product holds ----

const BOM_SLOTS = 40;

/** BOM 1–40 of a Step 4 row: the filled slots, each with its yarn and quantity. */
export function bomLines(row = {}) {
  const lines = [];
  for (let n = 1; n <= BOM_SLOTS; n += 1) {
    const item = row[`BOM${n}__C`];
    const qty = row[`BOM${n}QTY__C`];
    if (show(item) || show(qty)) lines.push({ slot: n, item: show(item), qty: show(qty) });
  }
  return lines;
}

/** Is this a BOM column (shown in the BOM list rather than among the details)? */
export const isBomColumn = (column) => /^BOM\d+(QTY)?__C$/.test(column);
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `68`.
- [ ] **Step 5:** `git add frontend/src/sfupload.js frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the page's words and rules: status words, steps, jobs, upload buttons, filters"`

### Task 3: Findings explained, the engine's messages in English

**Files:** Modify `frontend/src/sfupload.js` (append), `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- findings --');
// Every code the IM check can raise has an English explanation (spec D7).
const pyCodes = new Set();
for (const f of fs.readdirSync('backend/im2sf').filter((n) => n.endsWith('.py'))) {
  const src = read(`backend/im2sf/${f}`);
  for (const m of src.matchAll(/\.(?:add|fatal)\(\s*(?:(?:BERAT|PERINGATAN|level)\s*,\s*)?"([A-Z][A-Z0-9_]+)"/g)) {
    pyCodes.add(m[1]);
  }
}
is(pyCodes.size > 40, true, 'the engine’s finding codes are found');
is([...pyCodes].filter((c) => !(c in sf.FINDINGS)), [], 'and every one is explained');
const groups = sf.findingGroups({ BERAT: { SKU_GANDA: 2, NAMA_RUSAK: 5 }, PERINGATAN: { FINISHING_KOSONG: 9 } },
  ['NAMA_RUSAK', 'PRICEBOOK', 'SKU_GANDA']);
is(groups.map((g) => [g.label, g.codes.map((c) => [c.code, c.count])]),
  [['Blocking', [['NAMA_RUSAK', 5], ['SKU_GANDA', 2], ['PRICEBOOK', null]]], ['Warnings', [['FINISHING_KOSONG', 9]]]],
  'grouped blocking first, most first; PRICEBOOK comes from the batch');
is(sf.findingGroups({}, []), [], 'no findings, no groups');

console.log('\n-- the engine’s messages, in English --');
const INDONESIAN = /\b(tidak|sudah|sedang|berjalan|harus|gagal|dilewati|ditahan|terbaru|hanya|dobel|boleh|pilih|lihat|berisi|baris|bisa|belum|dipakai|maksimal|terputus|berhenti|tunggu|bermasalah|kosong|ditemukan)\b/i;
const MESSAGES = [
  ['Dry-run gagal: SalesforceAuthenticationFailed(\'INVALID_LOGIN\')',
    'Salesforce refused the login: the password or security token may have changed. The batch is unchanged; Retry dry-run once it is fixed.'],
  ['Dry-run gagal: ConnectionError(\'timed out\')', "The dry-run against Salesforce failed: ConnectionError('timed out')"],
  ['Pricebook bermasalah: FW27 Wholesale: dobel; Standard Price Book: belum ada',
    'Pricebook problem: FW27 Wholesale: duplicate; Standard Price Book: missing'],
  ["Sheet 'F27' tidak ada di IM.xlsx. Sheet yang ada: S27 (lihat laporan_validasi.xlsx)",
    "The IM has no sheet 'F27' (IM.xlsx has: S27) (see the validation report)"],
  ['Build tidak bisa jalan (lihat laporan_validasi.xlsx)', 'The IM could not be built (see the validation report)'],
  ['Batch sedang dibuat, tunggu sebentar', 'A batch is being built; wait a moment'],
  ['Batch sedang dipakai, coba lagi', 'The batch is busy; try again'],
  ['Hanya batch terbaru yang bisa diedit', 'Only the newest batch can be edited'],
  ['Batch berstatus diupload; tidak bisa diedit', 'The batch is uploaded; it cannot be edited'],
  ['Harga harus lebih dari 0', 'Price must be more than 0'],
  ['Harga harus berupa angka', 'Price must be a number'],
  ['Status gudang harus salah satu dari: 000 Only, 000+Shopify, Shopify Only',
    'Status must be one of: 000 Only, 000+Shopify, Shopify Only'],
  ['Nama tidak boleh kosong', 'Name cannot be empty'],
  ['Nama maksimal 80 karakter (91 diisi)', 'Name can have at most 80 characters (91 given)'],
  ['Nama ALIANA CREW - S sudah dipakai produk lain di collection FALL',
    'The name ALIANA CREW - S is already used by another product in collection FALL'],
  ['Edit e4 tidak bisa dibatalkan: Nama X sudah dipakai produk lain di collection FALL — batalkan dulu edit yang bergantung padanya',
    'Edit e4 cannot be reverted: The name X is already used by another product in collection FALL; revert the edit that depends on it first'],
  ['Produk A | F tidak ada di batch ini', 'Product A | F is not in this batch'],
  ['Upload berhenti: Pricebook belum siap: FW27 Wholesale belum ada',
    'The upload stopped: The pricebooks are not ready: FW27 Wholesale missing'],
  ["BatchError('Upload terputus di tengah jalan (proses berhenti)')", 'The upload was interrupted (the process stopped)'],
  ['Batch berstatus ditahan; tidak bisa di-upload: Pricebook bermasalah: X: dobel',
    'The batch is held; it cannot be uploaded: Pricebook problem: X: duplicate'],
  ['Upload terpilih tidak bisa: pricebook belum siap',
    'The selected products cannot be uploaded: the pricebooks are not ready'],
  ['3 produk terpilih bermasalah berat (A | F, B | F, C | F); hapus dari pilihan atau perbaiki di IM',
    '3 selected products have a blocking finding (A | F, B | F, C | F); untick them or fix them in the IM'],
  ["Ukuran 'XXL' tidak dikenal (harus XS, S, M, L, XL): 'CREW - XXL'",
    "Unknown size 'XXL' (must be XS, S, M, L, XL): 'CREW - XXL'"],
  ['F27-SWATCH masih WIP: aturan produknya belum final, upload ke Salesforce belum dibuka',
    'F27-SWATCH is work in progress: its product rules are not final, so uploads to Salesforce are not open yet'],
];
for (const [indonesian, english] of MESSAGES) is(sf.englishMessage(indonesian), english, indonesian);
// Every refusal the engine can send the page, in a form with values filled in.
const REFUSALS = [
  'Upload sedang berjalan; batch baru dibuat setelah upload selesai',
  'Upload sedang berjalan; dry-run diulang setelah upload selesai',
  'Upload atau pembuatan batch lain sedang berjalan; tunggu sebentar',
  'Hanya batch terbaru yang bisa dry-run ulang', 'Batch berstatus diupload; dry-run tidak perlu diulang',
  'Upload reps sample sedang berjalan; batch tidak bisa diedit', 'Upload terpilih sedang berjalan; batch tidak bisa diedit',
  'Edit e9 tidak ada', 'Batch 2026-12-04_101500 tidak ada', 'ISACTIVE harus TRUE atau FALSE',
  'Harga tidak boleh negatif', 'Kolom NAMEX tidak ada di step1', 'Kolom SKU__C tidak bisa diedit',
  'Pilih baris pricebook yang diedit', 'Kolom step9.X tidak ada', 'Baris step3 FW27 Wholesale untuk A | F tidak ada',
  'Batch ini sudah usang; hanya batch terbaru yang bisa di-upload', 'Upload lain di batch ini sedang berjalan',
  'Pilih minimal satu produk', '2 produk tidak ada di batch ini: A | F, B | F', 'Upload terpilih ditahan: x',
  'File IM di batch tidak ada; buat batch baru', 'File IM di batch berubah setelah direview; buat batch baru',
  'Upload reps sample sedang berjalan; tunggu sampai selesai', 'Upload terpilih sedang berjalan; tunggu sampai selesai',
  'Upload selesai tapi log gagal disimpan: disk full', 'File IM harus .xlsx: IM.xls',
  'File IM tidak ditemukan: /x/IM.xlsx', 'File IM tidak bisa dibuka (IM.xlsx): bad zip',
  "Baris header (berisi CAT dan STYLE) tidak ditemukan di 30 baris pertama sheet 'F27'",
  'Kolom wajib tidak ditemukan di IM: STYLE; GAUCE',
  "Subgroup 'GRASSY' ada di bawah collection 'FALL' (baris 120), tapi di pengaturan season masuk ESSENTIALS",
  "Header grup 'HOLIDAY' di baris 80 tidak ada di pengaturan season (F27.json); tambahkan sebagai collection atau subgroup",
  "DESCRIPTION tidak berformat 'STYLE - SIZE': 'CREW'", "WS TAG COLOR kosong (dan bukan baris status): 'CREW - S'",
  "Baris status 'CREW - 000 ONLY' (baris 40) menutup produk lain",
  "Kolom WHS berisi 'X' (dikenal: 000, BOTH, SY); status gudang tidak bisa ditentukan",
  'Kolom WHS (setelah WS TAG COLOR) kosong; status gudang tidak bisa ditentukan',
  '4 baris produk tidak punya label collection di bawahnya (baris 10–13); tidak diproses',
  "Collection 'LUXE' dari pengaturan tidak ditemukan di IM", 'Kode produk tidak lengkap, kolom kosong: CAT, #',
  "Harga bukan angka: 'TBD'", 'SKU FA27-001 dipakai 2 NAME berbeda: A, B',
  'NAME sama muncul 2x dengan nilai berbeda di: price; baris Excel 10, 12. Template memakai baris pertama',
  "Kolom 'STYLE' (style) ada di 2 tempat: C, D. Sementara dipakai C. Pilih yang benar di pengaturan season, mis. {\"name\": \"STYLE\", \"nth\": 2} untuk kolom D",
];
is(REFUSALS.map(sf.englishMessage).filter((e) => INDONESIAN.test(e)), [],
  'no refusal of the engine reaches the page in Indonesian');
is(sf.englishMessage('Another job is running'), 'Another job is running', 'English from the API is left alone');

is([sf.skipReason('dilewati (SKU sudah ada di Family lain: F27)'),
  sf.skipReason('dilewati (angka di luar batas field: Packing_Volume__c=1e16 (max 14 digits before the point))'),
  sf.skipReason('dilewati (pricebook FW27 Wholesale tidak ada)')],
  ['The SKU already exists in another Family: F27',
   'A number does not fit its Salesforce field: Packing_Volume__c=1e16 (max 14 digits before the point)',
   'Pricebook FW27 Wholesale does not exist'], 'why the dry-run skipped a row');
is(sf.stepLabel('4 Additional Product Info'), 'Step 4 product details', 'and in which step');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: `TypeError: Cannot use 'in' operator to search for 'PRICEBOOK' in undefined` (exit 1): `FINDINGS` does
  not exist yet. (The first check of the section, that more than 40 codes are found in `backend/im2sf`, has passed.)
- [ ] **Step 3: Implement** — append to the end of `frontend/src/sfupload.js`:
```js
// ---- findings ----

export const LEVELS = [
  { level: 'BERAT', label: 'Blocking', note: 'These hold the batch: fix them in the IM, then Process again.' },
  { level: 'PERINGATAN', label: 'Warnings', note: 'Recorded only; they do not stop an upload.' },
];

// The IM check's codes stay as they are (spec D7); this says what each means.
export const FINDINGS = {
  BENANG_X_TANPA_PERSEN: 'A yarn with Y% = X is sent with quantity 0: its weight is already in another slot of the same colour.',
  BOM_LEBIH_DARI_BATAS: 'The BOM has more slots filled than Salesforce has fields for; the extra ones are not sent.',
  BOM_SWATCH_TANPA_QTY: "A swatch BOM quantity could not be read (Y% must be '=kg/SWATCH WEIGHT' or a number); it is left empty.",
  BUKAN_XLSX: 'The IM is not an .xlsx file.',
  COLLECTION_TIDAK_ADA: 'A collection named in the season settings is not in the IM.',
  DAFTAR_SAMPLE_BELUM_ADA: 'There is no reps sample list yet, so no sample products are made.',
  DAFTAR_SAMPLE_RUSAK: 'The reps sample list cannot be read.',
  FINISHING_DUA_BLOK_BEDA: 'Both finishing blocks are chosen, with different values.',
  FINISHING_KOSONG: "The style's FINAL FINISHING CATEGORY is empty, so FINISHINGCATEGORY__C is sent empty.",
  FINISHING_TIDAK_DIKENAL: 'FINAL FINISHING CATEGORY is neither FAF nor FAH; it is not used.',
  GAUGE_TIDAK_DIKENAL: 'The gauge has no knitting-time (LT_K*) field; it is left empty.',
  HARGA_BUKAN_ANGKA: 'The price is not a number.',
  HEADER_TIDAK_ADA: 'The header row was not found in the IM sheet.',
  HEADER_TIDAK_DIKENAL: 'A group header in the IM is not in the season settings (add it as a collection or subgroup).',
  INPUT_RUSAK: 'The IM file cannot be opened.',
  INPUT_TIDAK_ADA: 'The IM file was not found.',
  INPUT_TIDAK_JELAS: 'Exactly one IM file is needed.',
  KANCING_RESLETING_ENDS_SALAH: 'Buttons and zippers are counted from ENDS, which must be a whole number.',
  KOLOM_GANDA: 'A column appears more than once in the IM.',
  KOLOM_TIDAK_ADA: 'A required column is missing from the IM.',
  KOLOM_WAJIB_KOSONG: 'A required cell is empty (the product code, or WS TAG COLOR).',
  LINK_TANPA_KOLOM: 'The gauge has no LINK time field; it is left empty.',
  LT_DARI_NILAI: "A time cell holds a value instead of the '(minutes/60)*…' formula; the minutes are worked back from the value.",
  LT_FIN_FAH_KOSONG: 'The FAH block follows the FAF times, but they are missing; LT_FIN__C is left empty.',
  LT_TIDAK_TERBACA: 'A process time cannot be read; it is left empty.',
  NAMA_RUSAK: "DESCRIPTION is not in the form 'STYLE - SIZE'.",
  PENANDA_AKHIR_TIDAK_ADA: 'The end marker was not found, so the whole sheet was read.',
  PRICEBOOK: 'A pricebook in Salesforce is missing, inactive or duplicated, and the upload cannot fix it by itself.',
  PRODUK_DI_DUA_COLLECTION: 'The product is in two collections; it goes into the templates of each.',
  PRODUK_GANDA_BEDA_NILAI: 'The same NAME appears more than once with different values.',
  PRODUK_GANDA_DIGABUNG: 'The same NAME appears more than once with the same values; the rows are merged.',
  PRODUK_TANPA_HARGA: 'No price: the product is left out of Step 2 and Step 3.',
  PRODUK_TANPA_SUBGROUP: 'Product rows sit directly above a collection label, without a subgroup.',
  REPS_SHOPIFY_ONLY: 'A Shopify Only product is on the reps sample list; its sample is made and priced like a 000 product.',
  SAMPLE_DARI_BARIS_DAFTAR: 'A reps sample was taken from the rows named in the sample list.',
  SAMPLE_GANDA: 'A colour on the sample list matches more than one product.',
  SAMPLE_TIDAK_KETEMU: 'An entry of the reps sample list was not found in the IM.',
  SHEET_TIDAK_ADA: "The IM has no sheet with the season's name.",
  SKU_GANDA: 'The same SKU is used by different products.',
  STATUS_BEDA_PRODUK: 'A status row closes a different product.',
  STATUS_KOSONG: 'The WHS column is empty, so the warehouse status cannot be decided.',
  SUBGROUP_SALAH_COLLECTION: 'A subgroup sits under a different collection than the season settings say.',
  TANPA_COLLECTION: 'Product rows have no collection label below them.',
  UKURAN_TIDAK_DIKENAL: 'The size is not one the upload knows.',
  WHS_TIDAK_DIKENAL: 'The WHS column holds something other than 000, BOTH or SY.',
};

export const findingText = (code) => FINDINGS[code] || 'A finding of the IM check (see the validation report).';

/**
 * The findings to list, from …/issues `counts` ({BERAT: {CODE: n}, …}) and
 * the batch's blocking codes. PRICEBOOK blocks without being a finding of
 * the IM check, so it is added from the batch.
 */
export function findingGroups(counts = {}, blocking = []) {
  return LEVELS.map(({ level, label, note }) => {
    const codes = Object.entries(counts[level] || {})
      .map(([code, n]) => ({ code, count: n, text: findingText(code), fromIm: true }));
    if (level === 'BERAT' && blocking.includes('PRICEBOOK') && !codes.some((c) => c.code === 'PRICEBOOK')) {
      codes.push({ code: 'PRICEBOOK', count: null, text: findingText('PRICEBOOK'), fromIm: false });
    }
    codes.sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.code.localeCompare(b.code));
    return { level, label, note, codes };
  }).filter((g) => g.codes.length);
}

// ---- the engine's messages, in English ----

const PRICEBOOK_STATUS = {
  ada: 'found', 'ada, tidak aktif': 'inactive', 'belum ada': 'missing',
  dibuat: 'created', dobel: 'duplicate', 'gagal dibuat': 'could not be created',
};
const pricebookStatus = (word) => PRICEBOOK_STATUS[word] || word;

const LABEL = { Harga: 'Price', 'Status gudang': 'Status', Nama: 'Name' };
const label = (word) => LABEL[word] || word;
const status = (word) => batchStatus(word).toLowerCase();

const LOGIN_REFUSED = /SalesforceAuthenticationFailed|INVALID_LOGIN|authentication failure/i;

// A message that wraps others comes first, so the inner ones are each
// translated on their own; then the whole sentences.
const RULES = [
  // a build that stopped: its blocking findings, then where to read more
  [/^Build tidak bisa jalan \(lihat laporan_validasi\.xlsx\)$/,
    () => 'The IM could not be built (see the validation report)'],
  [/^(.+) \(lihat laporan_validasi\.xlsx\)$/s,
    (m) => `${m[1].split('; ').map(englishMessage).join('; ')} (see the validation report)`],
  // the build
  [/^File IM harus \.xlsx: (.+)$/, (m) => `The IM must be an .xlsx file: ${m[1]}`],
  [/^File IM tidak ditemukan: (.+)$/, (m) => `The IM file was not found: ${m[1]}`],
  [/^File IM tidak bisa dibuka \((.+?)\): (.+)$/, (m) => `The IM file cannot be opened (${m[1]}): ${m[2]}`],
  [/^Sheet '(.+?)' tidak ada di (.+?)\. Sheet yang ada: (.*)$/,
    (m) => `The IM has no sheet '${m[1]}' (${m[2]} has: ${m[3]})`],
  [/^Baris header \(berisi (.+?) dan (.+?)\) tidak ditemukan di (\d+) baris pertama sheet '(.+)'$/,
    (m) => `No header row (with ${m[1]} and ${m[2]}) in the first ${m[3]} rows of sheet '${m[4]}'`],
  [/^Kolom wajib tidak ditemukan di IM: (.+)$/, (m) => `Required columns missing from the IM: ${m[1]}`],
  [/^Subgroup '(.+?)' ada di bawah collection '(.+?)' \(baris (\d+)\), tapi di pengaturan season masuk (.+)$/,
    (m) => `Subgroup '${m[1]}' sits under collection '${m[2]}' (row ${m[3]}), but the season settings put it in ${m[4]}`],
  [/^Header grup '(.+?)' di baris (\d+) tidak ada di pengaturan season \((.+?)\); tambahkan sebagai collection atau subgroup$/,
    (m) => `Group header '${m[1]}' (row ${m[2]}) is not in the season settings (${m[3]}); add it as a collection or subgroup`],
  [/^Input\/ harus berisi tepat 1 file \.xlsx/, () => 'Exactly one IM file is needed'],
  // the blocking findings, which also lead the batch's error when the build stops
  [/^Kolom '(.+?)' \((.+?)\) ada di (\d+) tempat: (.+?)\. Sementara dipakai (\S+)\. Pilih yang benar di pengaturan season, (.+)$/,
    (m) => `Column '${m[1]}' (${m[2]}) is in ${m[3]} places: ${m[4]}. ${m[5]} is used for now; pick the right one in the season settings, ${m[6].replace(/^mis\. /, 'e.g. ').replace(' untuk kolom ', ' for column ')}`],
  [/^DESCRIPTION tidak berformat 'STYLE - SIZE': (.+)$/, (m) => `DESCRIPTION is not in the form 'STYLE - SIZE': ${m[1]}`],
  [/^WS TAG COLOR kosong \(dan bukan baris status\): (.+)$/,
    (m) => `WS TAG COLOR is empty (and this is not a status row): ${m[1]}`],
  [/^Baris status '(.+?)' \(baris (\d+)\) menutup produk lain$/,
    (m) => `Status row '${m[1]}' (row ${m[2]}) closes a different product`],
  [/^Ukuran '(.+?)' tidak dikenal \(harus (.+?)\): (.+)$/, (m) => `Unknown size '${m[1]}' (must be ${m[2]}): ${m[3]}`],
  [/^Kolom WHS berisi '(.+?)' \(dikenal: 000, BOTH, SY\); status gudang tidak bisa ditentukan$/,
    (m) => `The WHS column holds '${m[1]}' (known: 000, BOTH, SY); the warehouse status cannot be decided`],
  [/^Kolom WHS berisi '(.+?)' \(dikenal: 000, BOTH, SY\); dipakai status baris$/,
    (m) => `The WHS column holds '${m[1]}' (known: 000, BOTH, SY); the status row is used`],
  [/^Kolom WHS \(setelah WS TAG COLOR\) kosong; status gudang tidak bisa ditentukan$/,
    () => 'The WHS column (after WS TAG COLOR) is empty; the warehouse status cannot be decided'],
  [/^(\d+) baris produk tidak punya label collection di bawahnya \(baris (.+?)\); tidak diproses$/,
    (m) => `${m[1]} product rows have no collection label below them (rows ${m[2]}); they are left out`],
  [/^Collection '(.+?)' dari pengaturan tidak ditemukan di IM$/,
    (m) => `Collection '${m[1]}' from the season settings is not in the IM`],
  [/^Kode produk tidak lengkap, kolom kosong: (.+)$/, (m) => `The product code is incomplete; empty: ${m[1]}`],
  [/^Harga bukan angka: (.+)$/, (m) => `The price is not a number: ${m[1]}`],
  [/^NAME sama muncul (\d+)x dengan nilai berbeda di: (.+?); baris Excel (.+?)\. Template memakai baris pertama$/,
    (m) => `The same NAME appears ${m[1]} times with different ${m[2]}; Excel rows ${m[3]}. The first row is used`],
  [/^SKU (.+?) dipakai (\d+) NAME berbeda: (.+)$/, (m) => `SKU ${m[1]} is used by ${m[2]} different NAMEs: ${m[3]}`],
  // the dry-run and the pricebooks
  [/^Dry-run gagal: (.+)$/s, (m) => (LOGIN_REFUSED.test(m[1])
    ? 'Salesforce refused the login: the password or security token may have changed. The batch is unchanged; Retry dry-run once it is fixed.'
    : `The dry-run against Salesforce failed: ${m[1]}`)],
  [/^Pricebook bermasalah: (.+)$/, (m) => `Pricebook problem: ${m[1].split('; ')
    .map((p) => p.replace(/^(.*): (.+)$/, (_, book, word) => `${book}: ${pricebookStatus(word)}`)).join('; ')}`],
  [/^Pricebook belum siap: (.+)$/, (m) => `The pricebooks are not ready: ${m[1].split('; ')
    .map((p) => p.replace(/^(.*?) (ada, tidak aktif|belum ada|dobel|gagal dibuat)$/, (_, book, word) => `${book} ${pricebookStatus(word)}`))
    .join('; ')}`],
  [/^pricebook belum siap$/, () => 'the pricebooks are not ready'],
  // one thing at a time
  [/^Batch sedang dibuat, tunggu sebentar$/, () => 'A batch is being built; wait a moment'],
  [/^Batch sedang dipakai, coba lagi$/, () => 'The batch is busy; try again'],
  [/^Upload sedang berjalan; batch baru dibuat setelah upload selesai$/,
    () => 'An upload is running; make the new batch after it ends'],
  [/^Upload sedang berjalan; dry-run diulang setelah upload selesai$/,
    () => 'An upload is running; retry the dry-run after it ends'],
  [/^Upload atau pembuatan batch lain sedang berjalan; tunggu sebentar$/,
    () => 'Another upload or batch build is running; wait a moment'],
  [/^Hanya batch terbaru yang bisa dry-run ulang$/, () => 'Only the newest batch can retry its dry-run'],
  [/^Batch berstatus (\S+); dry-run tidak perlu diulang$/,
    (m) => `The batch is ${status(m[1])}; its dry-run does not need a retry`],
  // edits
  [/^Hanya batch terbaru yang bisa diedit$/, () => 'Only the newest batch can be edited'],
  [/^Batch berstatus (\S+); tidak bisa diedit$/, (m) => `The batch is ${status(m[1])}; it cannot be edited`],
  [/^Upload reps sample sedang berjalan; batch tidak bisa diedit$/,
    () => 'A reps sample upload is running; the batch cannot be edited'],
  [/^Upload terpilih sedang berjalan; batch tidak bisa diedit$/,
    () => 'An upload of selected products is running; the batch cannot be edited'],
  [/^Edit (\S+) tidak bisa dibatalkan: (.+) — batalkan dulu edit yang bergantung padanya$/,
    (m) => `Edit ${m[1]} cannot be reverted: ${englishMessage(m[2])}; revert the edit that depends on it first`],
  [/^Edit (\S+) tidak ada$/, (m) => `Edit ${m[1]} no longer exists`],
  [/^Batch (\S+) tidak ada$/, (m) => `Batch ${m[1]} does not exist`],
  [/^(.+) harus TRUE atau FALSE$/, (m) => `${label(m[1])} must be TRUE or FALSE`],
  [/^(.+) tidak boleh kosong$/, (m) => `${label(m[1])} cannot be empty`],
  [/^(.+) harus salah satu dari: (.+)$/, (m) => `${label(m[1])} must be one of: ${m[2]}`],
  [/^(.+) harus berupa angka$/, (m) => `${label(m[1])} must be a number`],
  [/^(.+) tidak boleh negatif$/, (m) => `${label(m[1])} cannot be negative`],
  [/^(.+) harus lebih dari 0$/, (m) => `${label(m[1])} must be more than 0`],
  [/^(.+) maksimal (\d+) karakter \((\d+) diisi\)$/,
    (m) => `${label(m[1])} can have at most ${m[2]} characters (${m[3]} given)`],
  [/^Produk (.+) tidak ada di batch ini$/, (m) => `Product ${m[1]} is not in this batch`],
  [/^Nama (.+) sudah dipakai produk lain di collection (.+)$/,
    (m) => `The name ${m[1]} is already used by another product in collection ${m[2]}`],
  [/^Kolom (\S+) tidak ada di (\S+)$/, (m) => `Column ${m[1]} is not in ${m[2]}`],
  [/^Kolom (\S+) tidak bisa diedit$/, (m) => `Column ${m[1]} cannot be edited`],
  [/^Kolom (\S+) tidak ada$/, (m) => `Column ${m[1]} does not exist`],
  [/^Pilih baris pricebook yang diedit$/, () => 'Choose the pricebook row to edit'],
  [/^Baris (\S+) (.*) untuk (.+) tidak ada$/, (m) => `${m[3]} has no ${m[1]} row ${m[2]}`.replace(/\s+/g, ' ')],
  // uploads
  [/^Batch ini sudah usang; hanya batch terbaru yang bisa di-upload$/,
    () => 'This batch is outdated; only the newest batch can be uploaded'],
  [/^Upload lain di batch ini sedang berjalan$/, () => 'Another upload of this batch is running'],
  [/^Upload terpilih tidak bisa: (.+)$/,
    (m) => `The selected products cannot be uploaded: ${englishMessage(m[1])}`],
  [/^Pilih minimal satu produk$/, () => 'Select at least one product'],
  [/^(\d+) produk tidak ada di batch ini: (.+)$/, (m) => `${m[1]} products are not in this batch: ${m[2]}`],
  [/^Upload terpilih ditahan: (.+)$/, (m) => `The selected upload is held: ${m[1]}`],
  [/^(\d+) produk terpilih bermasalah berat \((.+)\); hapus dari pilihan atau perbaiki di IM$/,
    (m) => `${m[1]} selected products have a blocking finding (${m[2]}); untick them or fix them in the IM`],
  [/^File IM di batch tidak ada; buat batch baru$/, () => "The batch's IM file is missing; make a new batch"],
  [/^File IM di batch berubah setelah direview; buat batch baru$/,
    () => "The batch's IM file changed after the review; make a new batch"],
  [/^Batch berstatus (\S+); tidak bisa di-upload(?:: (.+))?$/s,
    (m) => `The batch is ${status(m[1])}; it cannot be uploaded${m[2] ? `: ${englishMessage(m[2])}` : ''}`],
  [/^Upload reps sample sedang berjalan; tunggu sampai selesai$/,
    () => 'A reps sample upload is running; wait until it ends'],
  [/^Upload terpilih sedang berjalan; tunggu sampai selesai$/,
    () => 'An upload of selected products is running; wait until it ends'],
  [/^(.+) masih WIP: aturan produknya belum final, upload ke Salesforce belum dibuka$/,
    (m) => `${m[1]} is work in progress: its product rules are not final, so uploads to Salesforce are not open yet`],
  [/^Upload berhenti: (.+)$/s, (m) => `The upload stopped: ${englishMessage(m[1])}`],
  [/^Upload selesai tapi log gagal disimpan: (.+)$/s,
    (m) => `The upload finished, but its log could not be saved: ${m[1]}`],
  [/^Upload terputus di tengah jalan \(proses berhenti\)$/,
    () => 'The upload was interrupted (the process stopped)'],
];

/**
 * An engine message in English. A message this does not know is shown as
 * the engine wrote it rather than hidden: an untranslated sentence is
 * better than a page that says nothing went wrong.
 */
export function englishMessage(text) {
  let message = String(text ?? '').trim();
  // An upload attempt keeps its error as Python's repr: BatchError('…').
  const repr = /^[A-Za-z_]+\((['"])([\s\S]*)\1\)$/.exec(message);
  if (repr) message = repr[2];
  for (const [pattern, english] of RULES) {
    const m = pattern.exec(message);
    if (m) return english(m);
  }
  return message;
}

// Why the dry-run skipped a row (its log's AKSI: "dilewati (…)").
const SKIPS = [
  [/^SKU \+ Family dobel di IM$/, () => 'SKU + Family appear twice in the IM'],
  [/^dobel di Salesforce$/, () => 'The product is twice in Salesforce'],
  [/^sudah diambil alih oleh (.+)$/, (m) => `Already taken over by ${m[1]}`],
  [/^SKU sudah ada di Family lain: (.+)$/, (m) => `The SKU already exists in another Family: ${m[1]}`],
  [/^angka di luar batas field: (.+)$/, (m) => `A number does not fit its Salesforce field: ${m[1]}`],
  [/^produk tidak ada di Step 1$/, () => 'The product is not in Step 1'],
  [/^harga standard tidak ada$/, () => 'There is no standard price'],
  [/^pricebook (.+) tidak ada$/, (m) => `Pricebook ${m[1]} does not exist`],
  [/^harga dobel di Salesforce$/, () => 'The price is twice in Salesforce'],
  [/^Additional Product Info dobel di Salesforce$/, () => 'Additional Product Info is twice in Salesforce'],
];

export function skipReason(action) {
  const inner = /^dilewati \((.*)\)$/s.exec(String(action ?? ''));
  if (!inner) return String(action ?? '');
  for (const [pattern, english] of SKIPS) {
    const m = pattern.exec(inner[1]);
    if (m) return english(m);
  }
  return inner[1];
}

/** The step a log row names ('1 Product2'), as the page names it. */
export const stepLabel = (logStep) => (STEPS.find((s) => s.log === logStep) || {}).label || logStep || '';
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `100`.
- [ ] **Step 5:** `git add frontend/src/sfupload.js frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): findings explained in English, the engine's messages translated"`

### Task 4: The batch card

**Files:** Create `frontend/src/sections/SfParts.jsx`, `frontend/src/sections/SfBatchCard.jsx`; Modify
`frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
// -------------------------------------------------------------- the screens --
console.log('\n-- the batch card --');
// Every screen of the section asks through api.js, never fetch: a bare fetch
// sends no token (sheet.test.mjs keeps the same rule for api.js itself).
const sfScreens = fs.readdirSync('frontend/src/sections').filter((f) => /^Sf.*\.jsx$/.test(f));
is(sfScreens.filter((f) => /\bfetch\(/.test(read(`frontend/src/sections/${f}`))), [],
  'no Salesforce upload screen calls fetch itself');
is(sfScreens.filter((f) => /href=\{?["'`]\/api\/sf/.test(read(`frontend/src/sections/${f}`))), [],
  'and no download is a plain link (it would get 401)');
const card = read('frontend/src/sections/SfBatchCard.jsx');
is(/<input ref=\{input\} type="file" accept="\.xlsx" hidden/.test(card), true,
  'Upload IM takes an .xlsx, its input hidden by the browser');
is(['Upload IM', 'Process again', 'Retry dry-run', 'Downloads', 'No batch yet'].every((w) => card.includes(w)), true,
  'the card’s buttons, and the card of a season with no batch');
is(/\{batch\.is_latest && batch\.dry_run_failed && \(/.test(card), true,
  'Retry dry-run only when the newest batch’s dry-run failed');
is(/disabled=\{busy\} title=\{busyTitle\}/.test(card) && /const busyTitle = busy \? JOB_RUNNING : undefined;/.test(card),
  true, 'while a job runs, the job buttons wait and say why');
is(/\{!mine && <span className="sfu-job-other"> — \{JOB_RUNNING\}<\/span>\}/.test(card), true,
  'a job started elsewhere says "Another job is running"');
is(/<progress className="sfu-progress" max=\{1\} value=\{value \?\? undefined\} \/>/.test(card), true,
  'with a progress bar');
is(/Do not restart PDM while the upload runs\./.test(card), true, 'an upload warns not to restart PDM (spec §9)');
is(/batchFiles\(batch\)\.map\(\(f\) => \(/.test(card) && /onClick=\{\(\) => onDownload\(batch\.id, f\)\}/.test(card),
  true, 'every download goes to the page’s own download, which carries the token');
is(/\{batch\.error && <p className="sfu-error">\{englishMessage\(batch\.error\)\}<\/p>\}/.test(card), true,
  'a build or dry-run that failed says why, in English');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: the two checks over `frontend/src/sections/Sf*.jsx` pass (there are none yet), then
  `Error: ENOENT: no such file or directory, open 'frontend/src/sections/SfBatchCard.jsx'` (exit 1).
- [ ] **Step 3: Implement** — `frontend/src/sections/SfParts.jsx`:
```jsx
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { count } from '../sfupload.js';

/**
 * Small pieces the Salesforce upload's screens share. Pages of a server-paged
 * list: what is on screen out of how many, and the way to the next page.
 */
export function Pager({ page, size, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(page * size, total);
  return (
    <div className="sfu-pager">
      <button type="button" className="icon-btn" aria-label="Previous page"
        disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <ChevronLeft size={18} />
      </button>
      <span>{count(from)}–{count(to)} of {count(total)}</span>
      <button type="button" className="icon-btn" aria-label="Next page"
        disabled={page >= pages} onClick={() => onPage(page + 1)}>
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

/** A status word in its pill. `tone` is from sfupload.js (batchTone, uploadTone). */
export function Pill({ tone, children, title }) {
  return <span className={`sfu-pill${tone ? ` ${tone}` : ''}`} title={title}>{children}</span>;
}
```
- [ ] **Step 4:** `frontend/src/sections/SfBatchCard.jsx`:
```jsx
import { useRef } from 'react';
import { Download, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import {
  JOB_RUNNING, JOB_STATUS, batchFiles, batchStatus, batchTitle, batchTone, count, dryRunTable,
  englishMessage, fieldLabel, jobActive, jobLabel, jobProgress, show, when,
} from '../sfupload.js';
import { Pill } from './SfParts.jsx';

/**
 * The batch card: what the batch is, what its dry-run found in Salesforce,
 * and the jobs that make or remake a batch — Upload IM, Process again,
 * Retry dry-run. `batch` null is a season with no batch yet.
 */
export default function SfBatchCard({
  batch, job, mine, onUploadIm, onProcessAgain, onRetryDryRun, onDownload, onOpenNewest,
}) {
  const input = useRef(null);
  const busy = jobActive(job);
  const busyTitle = busy ? JOB_RUNNING : undefined;

  const uploadIm = (
    <>
      <input ref={input} type="file" accept=".xlsx" hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';   // the same file again is a new pick
          if (file) onUploadIm(file);
        }} />
      <button type="button" className="btn btn-save" disabled={busy} title={busyTitle}
        onClick={() => input.current?.click()}>
        <Upload size={17} /> Upload IM
      </button>
    </>
  );

  if (batch === null) {
    return (
      <section className="card card-pad sfu-card">
        <h3 className="sfu-card-title">No batch yet</h3>
        <p className="muted">
          Upload the season's IM workbook (.xlsx). It is checked, built into the Step 1–4
          tables and dry-run against Salesforce (read only); the result is the season's first batch.
        </p>
        <div className="sfu-actions">{uploadIm}</div>
        <JobLine job={job} mine={mine} batch={null} />
      </section>
    );
  }

  const dry = dryRunTable(batch.dry_run_steps);
  const last = (batch.attempts || []).slice(-1)[0];
  const notInIm = batch.not_in_im || [];

  return (
    <section className="card card-pad sfu-card">
      <div className="sfu-card-head">
        <h3 className="sfu-card-title">Batch {batchTitle(batch.id)}</h3>
        <Pill tone={batchTone(batch.status)}>{batchStatus(batch.status)}</Pill>
        <span className={`sfu-target ${batch.target}`}
          title="Where this batch was dry-run, and where its upload would go">
          {batch.target === 'production' ? 'Production' : 'Sandbox'}
        </span>
      </div>

      <dl className="sfu-facts">
        <div><dt>Created</dt><dd>{when(batch.created_at)}{batch.created_by ? ` by ${batch.created_by}` : ''}</dd></div>
        <div><dt>Source</dt><dd>{batch.source === 'im' ? 'IM' : batch.source}{batch.im_name ? ` · ${batch.im_name}` : ''}</dd></div>
        <div><dt>Products</dt><dd>{count(batch.products)}</dd></div>
        <div><dt>Edits</dt><dd>{count(batch.edits)}</dd></div>
      </dl>

      {!batch.is_latest && (
        <p className="sfu-note">
          This batch is outdated: only the newest batch can be edited or uploaded.{' '}
          <button type="button" className="sfu-link" onClick={onOpenNewest}>Open the newest batch</button>
        </p>
      )}
      {batch.error && <p className="sfu-error">{englishMessage(batch.error)}</p>}

      {dry.some((r) => r.insert || r.update || r.same || r.skipped) && (
        <table className="sfu-dry">
          <caption>Dry-run against Salesforce (read only)</caption>
          <thead>
            <tr><th scope="col">Object</th><th scope="col">New</th><th scope="col">Changed</th>
              <th scope="col">Same</th><th scope="col">Skipped</th></tr>
          </thead>
          <tbody>
            {dry.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.object}</th>
                <td>{count(r.insert)}</td><td>{count(r.update)}</td>
                <td>{count(r.same)}</td><td>{count(r.skipped)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {notInIm.length > 0 && (
        <details className="sfu-note">
          <summary>
            {count(notInIm.length)} edits from batch {batchTitle(notInIm[0].batch)} are not in the IM yet
          </summary>
          <p className="muted">
            An edit lives only in its own batch. Put these values in the IM, or edit them again
            here, or the next upload sends the IM's value.
          </p>
          <ul>
            {notInIm.slice(0, 20).map((m) => (
              <li key={`${m.key}-${m.field}-${m.pricebook || ''}`}>
                <code>{m.key}</code> {fieldLabel(m.field)}{m.pricebook ? ` (${m.pricebook})` : ''}:{' '}
                {show(m.value)} <span className="muted">· the IM has {show(m.im_value_now) || '—'}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {last && (
        <p className={`sfu-attempt${last.error || last.failed ? ' bad' : ''}`}>
          Last upload ({last.part === 'selected' ? 'selected products' : 'all products'},
          attempt {last.attempt}): {when(last.finished_at || last.started_at) || 'not finished'}
          {last.failed != null && ` · ${count(last.failed)} failed`}
          {last.error && ` · ${englishMessage(last.error)}`}
        </p>
      )}

      <div className="sfu-actions">
        {uploadIm}
        <button type="button" className="btn btn-ghost" disabled={busy} title={busyTitle}
          onClick={onProcessAgain}>
          <RefreshCw size={17} /> Process again
        </button>
        {batch.is_latest && batch.dry_run_failed && (
          <button type="button" className="btn btn-ghost" disabled={busy} title={busyTitle}
            onClick={onRetryDryRun}>
            <RotateCcw size={17} /> Retry dry-run
          </button>
        )}
        <details className="sfu-downloads">
          <summary className="btn btn-ghost"><Download size={17} /> Downloads</summary>
          <div className="sfu-downloads-list">
            {batchFiles(batch).map((f) => (
              <button key={f.name} type="button" className="sfu-link"
                onClick={() => onDownload(batch.id, f)}>{f.label}</button>
            ))}
          </div>
        </details>
      </div>
      <JobLine job={job} mine={mine} batch={batch} />
    </section>
  );
}

function JobLine({ job, mine, batch }) {
  if (!job) return null;
  if (jobActive(job)) {
    const { text, value } = jobProgress(job);
    return (
      <div className="sfu-job" role="status">
        <div>
          <strong>{jobLabel(job)}</strong> · {text}
          {!mine && <span className="sfu-job-other"> — {JOB_RUNNING}</span>}
        </div>
        {/* No value is the browser's own "working, no measure yet". */}
        <progress className="sfu-progress" max={1} value={value ?? undefined} />
        {job.kind === 'upload' && (
          <p className="sfu-warn">Do not restart PDM while the upload runs.</p>
        )}
      </div>
    );
  }
  if (job.status === 'done') return null;   // the toast said so, and the card shows the result
  // A failed build or dry-run is already the batch's own error, shown above.
  if (batch?.error && job.batch_id === batch.id) return null;
  return (
    <p className="sfu-error">
      {jobLabel(job)} {(JOB_STATUS[job.status] || job.status).toLowerCase()}: {englishMessage(job.error)}
    </p>
  );
}
```
- [ ] **Step 5:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `111`.
- [ ] **Step 6:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfBatchCard.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled`.
- [ ] **Step 7:** `git add frontend/src/sections/SfParts.jsx frontend/src/sections/SfBatchCard.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the batch card: status, dry-run summary, Upload IM, Process again, Retry dry-run, downloads"`

### Task 5: Findings

**Files:** Create `frontend/src/sections/SfFindings.jsx`; Modify `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- findings, on screen --');
const findings = read('frontend/src/sections/SfFindings.jsx');
is(/const groups = findingGroups\(counts, batch\.blocking \|\| \[\]\);/.test(findings), true,
  'the findings come grouped, blocking first');
is(/<code className="sfu-code">\{c\.code\}<\/code>/.test(findings)
  && /<span className="sfu-code-text">\{c\.text\}<\/span>/.test(findings), true,
  'each code as it is, with its English explanation (spec D7)');
is(/onFocus\(\{ label: code, keys: \[\.\.\.keys\] \}\);/.test(findings), true,
  'Show narrows the table to the products of the code');
is(/if \(page \* ALL_SIZE >= r\.total\) break;/.test(findings), true,
  'all of them, however many pages the findings run to');
is(/<td className="sfu-wrap">\{englishMessage\(i\.PESAN\)\}<\/td>/.test(findings), true,
  'the list shows each finding’s detail, in English where the page knows it');
is(/<td className="sfu-wrap">\{skipReason\(r\.AKSI\)\}<\/td>/.test(findings), true,
  'and the dry-run’s skipped rows say why');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs` → `Error: ENOENT: no such file or directory, open 'frontend/src/sections/SfFindings.jsx'` (exit 1).
- [ ] **Step 3: Implement** — `frontend/src/sections/SfFindings.jsx`:
```jsx
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import { count, englishMessage, findingGroups, show, skipReason, stepLabel } from '../sfupload.js';
import { Pager } from './SfParts.jsx';

const LIST_SIZE = 50;
const ALL_SIZE = 500;   // the most the API gives in one page

/**
 * What the IM check found, by code: the blocking ones (they hold the batch)
 * and the warnings, each with how many, what it means, and Show — which
 * narrows the table below to the products concerned. The dry-run's skipped
 * rows close the card: Salesforce, not the IM, decided those.
 */
export default function SfFindings({ season, batch, reloadKey, focus, onFocus }) {
  const showToast = useToast();
  const [counts, setCounts] = useState(null);
  const [skipped, setSkipped] = useState(0);
  const [open, setOpen] = useState(null);   // the code whose list is open, or 'skipped'

  useEffect(() => {
    let live = true;
    setCounts(null);
    api.sfIssues(season, batch.id, { size: 1 })
      .then((r) => { if (live) setCounts(r.counts || {}); })
      .catch(() => { if (live) setCounts({}); });
    api.sfSkipped(season, batch.id, { size: 1 })
      .then((r) => { if (live) setSkipped(r.total); })
      .catch(() => {});
    return () => { live = false; };
  }, [season, batch.id, reloadKey]);

  if (!counts) return null;
  const groups = findingGroups(counts, batch.blocking || []);
  if (!groups.length && !skipped) return null;

  async function showProducts(code) {
    const keys = new Set();
    try {
      for (let page = 1; ; page += 1) {
        const r = await api.sfIssues(season, batch.id, { code, page, size: ALL_SIZE });
        r.items.forEach((i) => { if (i._key) keys.add(i._key); });
        if (page * ALL_SIZE >= r.total) break;
      }
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
      return;
    }
    if (!keys.size) {
      showToast('These findings are not tied to a product: see the list, and fix them in the IM', 'error');
      setOpen(code);
      return;
    }
    onFocus({ label: code, keys: [...keys] });
  }

  const toggle = (what) => setOpen((was) => (was === what ? null : what));

  return (
    <section className="card card-pad sfu-findings">
      <h3 className="sfu-card-title">Findings</h3>
      {groups.map((g) => (
        <div key={g.level} className={`sfu-group ${g.level === 'BERAT' ? 'bad' : 'warn'}`}>
          <h4>{g.label}</h4>
          <p className="muted">{g.note}</p>
          <ul className="sfu-codes">
            {g.codes.map((c) => (
              <li key={c.code}>
                <div className="sfu-code-row">
                  <code className="sfu-code">{c.code}</code>
                  {c.count != null && <span className="sfu-count">{count(c.count)}</span>}
                  <span className="sfu-code-text">{c.text}</span>
                  {c.fromIm && (
                    <span className="sfu-code-actions">
                      <button type="button"
                        className={`btn-chip ghost${focus?.label === c.code ? ' on' : ''}`}
                        onClick={() => showProducts(c.code)}>Show</button>
                      <button type="button" className="btn-chip ghost" aria-expanded={open === c.code}
                        onClick={() => toggle(c.code)}>{open === c.code ? 'Hide list' : 'List'}</button>
                    </span>
                  )}
                </div>
                {open === c.code && <FindingList season={season} batch={batch} code={c.code} />}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {skipped > 0 && (
        <div className="sfu-group warn">
          <h4>Skipped in the dry-run</h4>
          <p className="muted">Rows the upload would leave out, because of what Salesforce already holds.</p>
          <ul className="sfu-codes">
            <li>
              <div className="sfu-code-row">
                <span className="sfu-count">{count(skipped)}</span>
                <span className="sfu-code-text">rows skipped</span>
                <span className="sfu-code-actions">
                  <button type="button" className="btn-chip ghost" aria-expanded={open === 'skipped'}
                    onClick={() => toggle('skipped')}>{open === 'skipped' ? 'Hide list' : 'List'}</button>
                </span>
              </div>
              {open === 'skipped' && <SkippedList season={season} batch={batch} />}
            </li>
          </ul>
        </div>
      )}
    </section>
  );
}

function FindingList({ season, batch, code }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    api.sfIssues(season, batch.id, { code, page, size: LIST_SIZE })
      .then((r) => { if (live) setData(r); })
      .catch((err) => { if (live) setData({ items: [], total: 0, error: err.message }); });
    return () => { live = false; };
  }, [season, batch.id, code, page]);
  if (!data) return <div className="spinner" aria-label="Loading" />;
  return (
    <div className="sfu-list">
      {data.error && <p className="sfu-error">{englishMessage(data.error)}</p>}
      <table className="sfu-table">
        <thead><tr><th>Excel row</th><th>Collection</th><th>Product</th><th>Detail</th></tr></thead>
        <tbody>
          {data.items.map((i, n) => (
            <tr key={`${i['BARIS EXCEL']}-${n}`}>
              <td className="num">{show(i['BARIS EXCEL']) || '—'}</td>
              <td>{show(i.COLLECTION) || '—'}</td>
              <td>{show(i.NAME) || <span className="muted">not a product: fix in the IM</span>}</td>
              <td className="sfu-wrap">{englishMessage(i.PESAN)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager page={page} size={LIST_SIZE} total={data.total} onPage={setPage} />
    </div>
  );
}

function SkippedList({ season, batch }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    api.sfSkipped(season, batch.id, { page, size: LIST_SIZE })
      .then((r) => { if (live) setData(r); })
      .catch((err) => { if (live) setData({ items: [], total: 0, error: err.message }); });
    return () => { live = false; };
  }, [season, batch.id, page]);
  if (!data) return <div className="spinner" aria-label="Loading" />;
  return (
    <div className="sfu-list">
      {data.error && <p className="sfu-error">{englishMessage(data.error)}</p>}
      <table className="sfu-table">
        <thead><tr><th>Step</th><th>Collection</th><th>Product</th><th>Why</th></tr></thead>
        <tbody>
          {data.items.map((r, n) => (
            <tr key={`${r.KUNCI}-${n}`}>
              <td>{stepLabel(r.STEP)}</td>
              <td>{show(r.COLLECTION)}</td>
              <td>{show(r.KUNCI)}</td>
              <td className="sfu-wrap">{skipReason(r.AKSI)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager page={page} size={LIST_SIZE} total={data.total} onPage={setPage} />
    </div>
  );
}
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `117`.
- [ ] **Step 5:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfFindings.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled`.
- [ ] **Step 6:** `git add frontend/src/sections/SfFindings.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): findings by code with Show, and the dry-run's skipped rows"`

### Task 6: History and the Edit log

**Files:** Create `frontend/src/sections/SfHistory.jsx`; Modify `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- History and Edit log --');
const history = read('frontend/src/sections/SfHistory.jsx');
is(/onClick=\{\(\) => onDownload\(b\.id, \{ name: `\$\{a\.files\}\/upload_log\.xlsx` \}\)\}>Log<\/button>/.test(history),
  true, 'every upload attempt with its log');
is(/<Pill tone=\{batchTone\(b\.status\)\}>\{batchStatus\(b\.status\)\}<\/Pill>/.test(history), true,
  'each batch’s status in English');
is(/onClick=\{\(\) => onOpen\(b\.id\)\}>Open<\/button>/.test(history), true, 'and a way to open it');
is(/export function SfEditLog\(/.test(history), true, 'the edit log');
is(/api\.sfEditLog\(season, \{ batch, sku: skuQuery, field, page, size: LOG_SIZE \}\)/.test(history), true,
  'filtered by batch, product and field');
is(/disabled=\{!batch\}/.test(history) && /onDownload\(batch, \{ name: 'edits\.xlsx', edits: true \}\)/.test(history),
  true, 'and downloaded as xlsx, per batch');
is(/<td>\{editAction\(e\.action\)\}<\/td>/.test(history) && /fieldLabel\(e\.field\)/.test(history), true,
  'in English');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs` → `Error: ENOENT: no such file or directory, open 'frontend/src/sections/SfHistory.jsx'` (exit 1).
- [ ] **Step 3: Implement** — `frontend/src/sections/SfHistory.jsx`:
```jsx
import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import {
  EDIT_FIELDS, batchStatus, batchTitle, batchTone, count, editAction, englishMessage, fieldLabel, show,
  when,
} from '../sfupload.js';
import { Pager, Pill } from './SfParts.jsx';

const LOG_SIZE = 50;

/**
 * History: the season's batches, newest first, each with every upload
 * attempt it had and that attempt's log. Open puts a batch on the Review
 * tab (an older one can be looked at, not edited or uploaded).
 */
export default function SfHistory({ season, reloadKey, openId, onOpen, onDownload }) {
  const showToast = useToast();
  const [batches, setBatches] = useState(null);

  useEffect(() => {
    let live = true;
    api.sfBatches(season)
      .then((r) => { if (live) setBatches(r.batches); })
      .catch((err) => { if (live) { setBatches([]); showToast(englishMessage(err.message), 'error'); } });
    return () => { live = false; };
  }, [season, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!batches) return <div className="spinner" aria-label="Loading" />;
  return (
    <section className="card sfu-review">
      <div className="sfu-scroll">
        <table className="sfu-table">
          <thead>
            <tr><th>Batch</th><th>Status</th><th>IM</th><th>Target</th><th>Dry-run new / changed</th>
              <th>Uploads</th><th><span className="sr-only">Open</span></th></tr>
          </thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.id} className={b.id === openId ? 'is-picked' : undefined}>
                <td><strong>{batchTitle(b.id)}</strong><div className="muted">{b.created_by || ''}</div></td>
                <td><Pill tone={batchTone(b.status)}>{batchStatus(b.status)}</Pill></td>
                <td>{b.im_name || '—'}</td>
                <td>{b.target === 'production' ? 'Production' : 'Sandbox'}</td>
                <td className="num">
                  {b.dry_run?.insert != null ? `${count(b.dry_run.insert)} / ${count(b.dry_run.update)}` : '—'}
                </td>
                <td>
                  {b.attempts.length === 0 && <span className="muted">—</span>}
                  <ul className="sfu-attempts">
                    {b.attempts.map((a) => (
                      <li key={`${a.part}-${a.attempt}`}>
                        {a.part === 'selected' ? 'Selected' : 'All'} #{a.attempt}
                        {' · '}{when(a.finished_at || a.started_at) || 'not finished'}
                        {a.failed != null && ` · ${count(a.failed)} failed`}
                        {a.error && <span className="sfu-bad"> · {englishMessage(a.error)}</span>}
                        {a.files && (
                          <button type="button" className="sfu-link"
                            onClick={() => onDownload(b.id, { name: `${a.files}/upload_log.xlsx` })}>Log</button>
                        )}
                      </li>
                    ))}
                  </ul>
                </td>
                <td>
                  <button type="button" className="btn-chip ghost" onClick={() => onOpen(b.id)}>Open</button>
                </td>
              </tr>
            ))}
            {batches.length === 0 && <tr><td colSpan={7} className="muted">No batch yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Edit log: every edit of the season — saves, reverts and back-to-IM —
 * newest first, filterable. The xlsx is per batch (the server writes it from
 * the batch's edits and their log), so it downloads the batch picked here.
 */
export function SfEditLog({ season, batchId, reloadKey, onDownload }) {
  const showToast = useToast();
  const [batches, setBatches] = useState([]);
  const [batch, setBatch] = useState(batchId || '');
  const [sku, setSku] = useState('');
  const [skuQuery, setSkuQuery] = useState('');
  const [field, setField] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => {
    api.sfBatches(season).then((r) => setBatches(r.batches.map((b) => b.id))).catch(() => {});
  }, [season, reloadKey]);
  useEffect(() => {
    const t = setTimeout(() => setSkuQuery(sku.trim()), 300);
    return () => clearTimeout(t);
  }, [sku]);
  useEffect(() => setPage(1), [batch, skuQuery, field]);
  useEffect(() => {
    let live = true;
    api.sfEditLog(season, { batch, sku: skuQuery, field, page, size: LOG_SIZE })
      .then((r) => { if (live) setData(r); })
      .catch((err) => { if (live) { setData({ items: [], total: 0, page: 1, size: LOG_SIZE }); showToast(englishMessage(err.message), 'error'); } });
    return () => { live = false; };
  }, [season, batch, skuQuery, field, page, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="card sfu-review">
      <div className="sfu-toolbar">
        <select className="input sfu-select" value={batch} aria-label="Batch"
          onChange={(e) => setBatch(e.target.value)}>
          <option value="">All batches</option>
          {batches.map((id) => <option key={id} value={id}>{batchTitle(id)}</option>)}
        </select>
        <input className="input sfu-search" type="search" value={sku} placeholder="Product (SKU | Family)"
          aria-label="Product" onChange={(e) => setSku(e.target.value)} />
        <select className="input sfu-select" value={field} aria-label="Field"
          onChange={(e) => setField(e.target.value)}>
          <option value="">Every field</option>
          {EDIT_FIELDS.map((f) => <option key={f.field} value={f.field}>{f.label}</option>)}
        </select>
        <span className="sfu-spacer" />
        <button type="button" className="btn btn-ghost" disabled={!batch}
          title={batch ? undefined : 'Choose a batch: the xlsx is per batch'}
          onClick={() => onDownload(batch, { name: 'edits.xlsx', edits: true })}>
          <Download size={17} /> Download xlsx
        </button>
      </div>
      {!data && <div className="spinner" aria-label="Loading" />}
      {data && (
        <div className="sfu-scroll">
          <table className="sfu-table">
            <thead>
              <tr><th>When</th><th>Who</th><th>Batch</th><th>Product</th><th>Field</th>
                <th>From → to</th><th>What</th></tr>
            </thead>
            <tbody>
              {data.items.map((e, n) => (
                <tr key={`${e.batch}-${e.id}-${e.at}-${n}`}>
                  <td>{when(e.at)}</td>
                  <td>{e.by}</td>
                  <td>{batchTitle(e.batch)}</td>
                  <td>{e.key}</td>
                  <td>{fieldLabel(e.field)}{e.pricebook ? ` · ${e.pricebook}` : ''}</td>
                  <td><span className="muted">{show(e.before) || '—'}</span> → <strong>{show(e.after) || '—'}</strong></td>
                  <td>{editAction(e.action)}</td>
                </tr>
              ))}
              {data.items.length === 0 && <tr><td colSpan={7} className="muted">No edits.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={data.page} size={data.size} total={data.total} onPage={setPage} />}
    </section>
  );
}
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `124`.
- [ ] **Step 5:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfHistory.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled`.
- [ ] **Step 6:** `git add frontend/src/sections/SfHistory.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): History with every upload attempt, and the edit log"`

Plan D1 ends here: nothing is on screen yet. Plan D2
(`docs/superpowers/plans/2026-12-04-sf-upload-plan-d2-review-and-tab.md`) continues with the review table.
