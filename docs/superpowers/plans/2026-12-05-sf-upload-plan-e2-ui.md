# Salesforce upload in PDM — Plan E2: Release 2 screens — Products · Reps samples · Swatches

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Browse → Salesforce upload gets three tabs, *Products · Reps samples · Swatches*. *Products* is Release 1's
page on the main products only. *Reps samples* shows the season's sample list (and *Upload sample list (.json)*),
the newest batch's reps samples — status per group, the held ones, their findings and their Step 1–4 table — and
*Upload samples* with a tick box per group. *Swatches* is the swatch season of PDM's season (F27 → F27-SWATCH) with
the Products screens and *Upload IM swatch*, or "No swatch settings for {season} yet". Every upload stays behind the
one rule (`uploadBlocked`) and a confirm; the page never sends one while uploads are off.

**Architecture:** Spec `docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` §2 D10–D14, §3, §7. **Requires
Plan E1** (`docs/superpowers/plans/2026-12-05-sf-upload-plan-e1-backend.md`), whose table of decisions covers this
plan too, and Plans D1/D2 (the section as it is). `api.js` gets the three new requests and Upload samples' body;
`sfupload.js` the words and rules (the tabs, the swatch season, sample groups, the samples' button rule, the engine's
sample messages in English); the table, findings, History and batch card learn `part`; a new
`sections/SfSamples.jsx` holds the Reps samples card and the Upload samples dialog; `SfUpload.jsx` puts the tabs
together. No new lazy page, no new dependency.

**Tech Stack:** React 18.3, react-router-dom 6.26 (HashRouter), lucide-react 0.383, Vite 5.4 + esbuild (the dev
`web` container, node:20-alpine), Node ≥ 18 on the Mac for the tests.

**Rules for every task**
- Local only: branch `feat/sf-upload`, commits stay local, **no push**. Plain commit messages, **no Co-Authored-By
  lines** (nor any other line naming Claude).
- **No Salesforce writes, ever** (spec D5). **The running dev stack has uploads switched ON
  (`IM2SF_UPLOADS_ENABLED=true`) with real production credentials**: in the running app, never press *Upload all*,
  *Upload selected*, *Upload samples*, *Upload sample list*, *Upload IM*, *Upload IM swatch*, *Process again* or
  *Retry dry-run*, and never confirm a dialog that would. Task 7 only looks. Nothing here touches `.env` or
  `backend/`.
- The page never sends an upload while uploads are off: every upload button is disabled by `uploadBlocked`, the
  request is made only from a confirm dialog, and a `403 uploads_off` is shown, never retried.
- The swatch season is never written to PDM's season: `writeSeason(` stays in one place, the season picker.
- Frontend only, no new npm dependency, **no new lazy page**: `App.jsx` keeps nine `lazyPage(() => import(` and two
  `<ChunkBoundary>`; every pin of `frontend/test/sheet.test.mjs` stays green.
- Every request goes through `request()` in `api.js`. English UI (D7), through `sfupload.js`.
- Only this checkout's containers (compose project `im-matrix-master-app`: `backend`, `web`, `db`).
- Commands run from `/Users/webadmin/Dzawil/im-matrix-master-app`. Tests on the Mac: `node frontend/test/sfupload.test.mjs` and
  `node frontend/test/sheet.test.mjs`. Compiling in the dev `web` container:
  `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/<File>.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled`, and the app with
  `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web npm run build -- --outDir /tmp/pdm-dist --emptyOutDir` (into the container's /tmp,
  so no `frontend/dist` appears in the working tree).
- New checks go into `frontend/test/sfupload.test.mjs` **above the line `// (new sections go above this line)`**.

## The API the new screens call (Plan E1)

| `api.` | Route | Used by |
|---|---|---|
| `sfSampleList` | `GET /api/sf/{season}/samples` → `{list}` / `{list: null}` | the Reps samples card |
| `sfUploadSampleList` | `POST /api/sf/{season}/samples` (multipart `file`) → 202 `{job, list}` | *Upload sample list (.json)* |
| `sfSamplePreview` | `GET …/batches/{id}/sample-preview` → `{total, held, held_list, collections}` | the card's groups; the Upload samples dialog |
| `sfUpload(season, id, 'sample', groups)` | `POST …/batches/{id}/upload` `{part: "sample", collections, confirm: true}` | *Upload samples* |
| `sfRows`, `sfValues`, `sfKeys`, `sfSkipped` with `part` | `?part=main|sample` | the table and findings of each tab |
| `sfBatch` (exists) | the card's new fields: `has_samples`, `sample`, `can_upload_sample`, `edits_main`, `edits_sample`, `dry_run_steps_sample`; `attempts[].part` may be `sample`, with `collections` | the cards, History |

## Files (E2)

| File | Responsibility |
|---|---|
| `frontend/src/api.js` (modify) | `sfSampleList`, `sfUploadSampleList`, `sfSamplePreview`; `sfUpload` with part `sample` |
| `frontend/src/sfupload.js` (modify) | `SECTIONS`, `swatchSeason`, `groupName`, `sampleStatus`, `SAMPLE_CODES`, `onlyCodes`, `defaultGroups`, `groupTotals`, `attemptLabel`; the new jobs' words; `uploadBlocked` for `part: 'sample'`; the sample messages in English |
| `frontend/src/styles.css` (modify) | the tabs, the samples' card, the groups dialog |
| `frontend/src/sections/SfReviewTable.jsx` (modify) | `part`: main (tick boxes, the two upload buttons) or sample (neither) |
| `frontend/src/sections/SfFindings.jsx` (modify) | `part`: sample shows the sample codes and the samples' skipped rows, without *Show* |
| `frontend/src/sections/SfHistory.jsx` (modify) | every attempt by `attemptLabel` (samples with their groups) |
| `frontend/src/sections/SfBatchCard.jsx` (modify) | `imLabel` (*Upload IM swatch*); the main products' last upload; `JobLine` exported |
| `frontend/src/sections/SfSamples.jsx` (create) | the Reps samples card and the Upload samples dialog |
| `frontend/src/sections/SfUpload.jsx` (modify) | the three tabs, the swatch season, the sample list job, Upload samples |
| `frontend/test/sfupload.test.mjs` (modify) | the checks of each task; two pins of D2 counted again |

---

### Task 0: Plan E1 is in

- [ ] **Step 1:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `369 passed, 3 skipped, 1 warning in …`
- [ ] **Step 2:** `git log --oneline -6 | cat` → the six commits of Plan E1, newest first, from
  `feat(sf-upload): Upload samples per group, Upload selected for main products only, sample attempts in History` down to
  `feat(sf-upload): the jobs table takes reps sample uploads and the sample list job`.
- [ ] **Step 3:** `node frontend/test/sfupload.test.mjs | tail -1` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `171`;
  `node frontend/test/sheet.test.mjs | tail -1` → `all passed`.

### Task 1: The requests

**Files:** Modify `frontend/src/api.js`; Test `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- Release 2: the requests --');
reply = json(200, {});
await api.sfUpload('F27', 'B1', 'sample', ['FALL SAMPLE', 'ESSENTIALS SAMPLE']);
is([last().url, last().method, JSON.parse(last().body)],
  ['/api/sf/F27/batches/B1/upload', 'POST', { part: 'sample', collections: ['FALL SAMPLE', 'ESSENTIALS SAMPLE'], confirm: true }],
  'Upload samples: part sample with the groups ticked, confirmed');
await api.sfUpload('F27', 'B1', 'selected', ['A | F']);
is(JSON.parse(last().body), { part: 'selected', keys: ['A | F'], confirm: true }, 'Upload selected still sends its keys');
await api.sfSampleList('F27');
is([last().url, last().method], ['/api/sf/F27/samples', 'GET'], 'the season’s sample list in use');
await api.sfUploadSampleList('F27', new Blob(['{"styles": []}']));
is([last().url, last().method, last().body instanceof FormData, last().body.has('file')],
  ['/api/sf/F27/samples', 'POST', true, true], 'Upload sample list posts the JSON as the form field "file"');
await api.sfSamplePreview('F27', 'B1');
is(last().url, '/api/sf/F27/batches/B1/sample-preview', 'the batch’s reps samples, per group');
await api.sfRows('F27', 'B1', { step: 'step1', part: 'sample' });
is(last().url, '/api/sf/F27/batches/B1/rows?step=step1&part=sample', 'a table of one part');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: `FAIL  Upload samples: part sample with the groups ticked, confirmed`, then
  `TypeError: api.sfSampleList is not a function` (exit 1).
- [ ] **Step 3: Implement** — in `frontend/src/api.js`
replace
```js
  // `confirm` is the operator's yes in the confirm dialog; the server refuses
  // an upload without it. `keys` go with part "selected" only.
  sfUpload: (season, id, part, keys) =>
    request(`${sfBatchUrl(season, id)}/upload`, {
      method: 'POST',
      body: JSON.stringify(part === 'selected' ? { part, keys, confirm: true } : { part, confirm: true }),
    }),
```
with
```js
  // `confirm` is the operator's yes in the confirm dialog; the server refuses
  // an upload without it. `chosen` is the keys of part "selected" (main
  // products) or the sample groups of part "sample"; part "main" has none.
  sfUpload: (season, id, part, chosen) =>
    request(`${sfBatchUrl(season, id)}/upload`, {
      method: 'POST',
      body: JSON.stringify(part === 'selected' ? { part, keys: chosen, confirm: true }
        : part === 'sample' ? { part, collections: chosen, confirm: true } : { part, confirm: true }),
    }),
  // Release 2: the reps samples. The season's sample list in use is {list}
  // ({list: null} while there is none); a new one is checked, then a job
  // (sample_list) stores it and makes the newest batch again with it.
  sfSampleList: (season) => request(`${sfRoot(season)}/samples`),
  sfUploadSampleList: (season, file) => {
    const form = new FormData();
    form.append('file', file);
    return request(`${sfRoot(season)}/samples`, { method: 'POST', body: form });
  },
  sfSamplePreview: (season, id) => request(`${sfBatchUrl(season, id)}/sample-preview`),
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs | tail -1` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `177`.
  `node frontend/test/sheet.test.mjs | tail -1` → `all passed` (api.js still has one `fetch`).
- [ ] **Step 5:** `git add frontend/src/api.js frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the sample list, the sample preview and Upload samples in the /api/sf client"`

### Task 2: The rules and words of Release 2

**Files:** Modify `frontend/src/sfupload.js`; Test `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- Release 2: the rules --');
is(sf.SECTIONS.map((x) => x.label), ['Products', 'Reps samples', 'Swatches'], 'the section’s three tabs');
const me27 = { seasons: [{ season: 'F27', kind: 'product' }, { season: 'F27-SWATCH', name: 'F27 SWATCH', kind: 'swatch' }] };
is(sf.swatchSeason(me27, 'F27')?.season, 'F27-SWATCH', 'PDM’s F27 has the swatch season F27-SWATCH');
is([sf.swatchSeason(me27, 'S28'), sf.swatchSeason({ seasons: [{ season: 'F27-SWATCH', kind: 'product' }] }, 'F27'),
  sf.swatchSeason(null, 'F27')], [null, null, null], 'and no other: none for S28, nor a file that is not a swatch season');
is(sf.swatchSeason({ seasons: [{ season: 'F27-SWATCH', error: 'broken' }] }, 'F27')?.error, 'broken',
  'a broken swatch file is found, to show its error');
is([sf.groupName('FALL SAMPLE'), sf.groupName('ESSENTIALS COTTON SAMPLE')], ['FALL', 'ESSENTIALS COTTON'],
  'a sample group by its collection');
is(['belum', 'diupload', 'sebagian_gagal', 'ditahan'].map(sf.sampleStatus),
  ['Not yet', 'Uploaded', 'Partly failed', 'Held'], 'the samples’ status words');
is(sf.onlyCodes({ BERAT: { SKU_GANDA: 2, DAFTAR_SAMPLE_RUSAK: 1 }, PERINGATAN: { SAMPLE_GANDA: 3, FINISHING_KOSONG: 9 } },
  sf.SAMPLE_CODES), { BERAT: { DAFTAR_SAMPLE_RUSAK: 1 }, PERINGATAN: { SAMPLE_GANDA: 3 } },
  'the Reps samples tab lists the findings about the samples only');
is(sf.SAMPLE_CODES.filter((c) => !(c in sf.FINDINGS)), [], 'each of them explained');
const sampleGroups = [
  { collection: 'ESSENTIALS SAMPLE', total: 4, held: 1, insert: 4, update: 0, status: 'belum' },
  { collection: 'FALL SAMPLE', total: 3, held: 0, insert: 1, update: 2, status: 'belum' },
  { collection: 'LUXE SAMPLE', total: 2, held: 0, insert: 0, update: 2, status: 'diupload' },
];
is(sf.defaultGroups(sampleGroups), ['FALL SAMPLE'], 'the dialog ticks the groups that can go and have not gone');
is(sf.groupTotals(sampleGroups, ['FALL SAMPLE', 'LUXE SAMPLE']), { groups: 2, samples: 5, insert: 1, update: 4 },
  'and counts what the ticked ones send');
is([sf.attemptLabel({ part: 'main', attempt: 2 }), sf.attemptLabel({ part: 'selected', attempt: 1 }),
  sf.attemptLabel({ part: 'sample', attempt: 3, collections: ['FALL SAMPLE', 'LUXE SAMPLE'] })],
  ['All #2', 'Selected #1', 'Samples #3 (FALL, LUXE)'], 'an upload attempt by its button, samples with their groups');
is(sf.batchFiles({ collections: [], attempts: [{ part: 'sample', attempt: 1, files: 'upload_sample_1', collections: ['FALL SAMPLE'] }] })
  .slice(-1)[0], { label: 'Upload log · Samples #1 (FALL)', name: 'upload_sample_1/upload_log.xlsx' },
  'a sample upload’s log is a download too');
is([sf.jobLabel({ kind: 'upload', part: 'sample' }), sf.jobLabel({ kind: 'sample_list' })],
  ['Upload samples', 'Upload sample list'], 'the two new jobs by their buttons');
is(sf.jobProgress({ kind: 'sample_list', status: 'running', progress: { phase: 'sample_list' } }),
  { text: 'Storing the sample list', value: null }, 'storing the list, then building the batch again');
is(sf.jobProgress({ kind: 'upload', part: 'sample', status: 'running', progress: { phase: 'uploading' }, step: '1 Product2' }),
  { text: 'Uploading to Salesforce: Step 1 products', value: 0.2 }, 'a sample upload counts its steps');
const samplesReady = { ...ready, has_samples: true, can_upload_sample: true, sample: { status: 'belum' } };
is(sf.uploadBlocked({ batch: samplesReady, uploadsEnabled: false, busy: false, part: 'sample' }),
  'Uploads to Salesforce are switched off', 'Upload samples: off while uploads are switched off');
is(sf.uploadBlocked({ batch: { ...samplesReady, uploads_enabled: false }, uploadsEnabled: true, busy: false, part: 'sample' }),
  'Uploads to Salesforce are switched off', 'and when the batch says so');
is(sf.uploadBlocked({ batch: samplesReady, uploadsEnabled: true, busy: true, part: 'sample' }), 'Another job is running',
  'and while a job runs');
is(sf.uploadBlocked({ batch: samplesReady, uploadsEnabled: true, busy: false, part: 'sample' }), '',
  'it goes when a group can');
is(sf.uploadBlocked({ batch: { ...samplesReady, has_samples: false, can_upload_sample: false }, uploadsEnabled: true,
  busy: false, part: 'sample' }), 'This batch has no reps samples: upload the sample list first', 'not without samples');
is(sf.uploadBlocked({ batch: { ...samplesReady, can_upload_sample: false, sample: { status: 'ditahan' } },
  uploadsEnabled: true, busy: false, part: 'sample' }),
  'Held: every sample group has a sample whose product has a blocking finding', 'nor while every group is held');
const SAMPLE_MESSAGES = [
  ['Daftar sample tidak bisa dibaca: Expecting value: line 1 column 1 (char 0)',
    'The sample list cannot be read: Expecting value: line 1 column 1 (char 0)'],
  ["Daftar sample tidak berisi 'styles' (format F27 MATRIX MASTER)",
    "The sample list has no 'styles' (the F27 MATRIX MASTER format)"],
  ['Style ke-3 di daftar sample tidak lengkap (perlu style, sheet, color_above_black_line)',
    'Style 3 of the sample list is incomplete (it needs style, sheet and color_above_black_line)'],
  ["Warna di style 'BOO CREW' tidak berformat colorway/yarns", "A colour of style 'BOO CREW' is not in the colorway / yarns form"],
  ['Reps sample ditahan: 2 sample produk utamanya bermasalah berat (ESSENTIALS SAMPLE); perbaiki di IM lalu buat batch baru, atau pilih collection lain',
    'Reps samples held: the main product of 2 samples has a blocking finding (ESSENTIALS SAMPLE); fix it in the IM and make a new batch, or choose other groups'],
  ['Reps sample ditahan: kesalahan berat yang tidak terikat ke produk: KOLOM_GANDA',
    'Reps samples held: blocking findings not tied to a product: KOLOM_GANDA'],
  ['Reps sample tidak bisa di-upload: pricebook belum siap', 'The reps samples cannot be uploaded: the pricebooks are not ready'],
  ['Collection LUXE SAMPLE tidak ada di reps sample batch ini', 'This batch has no reps samples in LUXE SAMPLE'],
  ['Pilih minimal satu collection reps sample', 'Choose at least one sample group'],
  ['Upload berhenti: Tidak ada reps sample di batch ini (daftar sample belum ada atau tidak cocok)',
    'The upload stopped: This batch has no reps samples (there is no sample list yet, or it matches no product)'],
  ['Upload terpilih ditahan: kesalahan berat yang tidak terikat ke produk: KOLOM_GANDA',
    'The selected upload is held: blocking findings not tied to a product: KOLOM_GANDA'],
];
for (const [indonesian, english] of SAMPLE_MESSAGES) is(sf.englishMessage(indonesian), english, indonesian);
is(SAMPLE_MESSAGES.map(([m]) => sf.englishMessage(m)).filter((e) => INDONESIAN.test(e)), [],
  'no reps sample message reaches the page in Indonesian');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: `TypeError: Cannot read properties of undefined (reading 'map')` (exit 1) — `sf.SECTIONS` does not exist yet.
- [ ] **Step 3: Implement** — in `frontend/src/sfupload.js`
(1/8) replace
```js
  for (const a of batch.attempts || []) {
    if (a.files) {
      files.push({ label: `Upload log · ${a.part === 'selected' ? 'selected' : 'all'} #${a.attempt}`,
        name: `${a.files}/upload_log.xlsx` });
    }
  }
  return files;
}
```
with
```js
  for (const a of batch.attempts || []) {
    if (a.files) files.push({ label: `Upload log · ${attemptLabel(a)}`, name: `${a.files}/upload_log.xlsx` });
  }
  return files;
}

// An upload attempt, by the button that made it; a sample upload with its groups.
const ATTEMPT_PART = { main: 'All', selected: 'Selected', sample: 'Samples' };

export function attemptLabel(a) {
  const groups = a.part === 'sample' && a.collections?.length
    ? ` (${a.collections.map(groupName).join(', ')})` : '';
  return `${ATTEMPT_PART[a.part] || a.part} #${a.attempt}${groups}`;
}
```
(2/8) replace
```js
const JOB_KIND = { create: 'Upload IM', rebuild: 'Process again', retry_dry_run: 'Retry dry-run' };
const JOB_PHASE = {
  building: 'Building the batch from the IM',
```
with
```js
const JOB_KIND = {
  create: 'Upload IM', rebuild: 'Process again', retry_dry_run: 'Retry dry-run', sample_list: 'Upload sample list',
};
const UPLOAD_JOB = { main: 'Upload all', selected: 'Upload selected', sample: 'Upload samples' };
const JOB_PHASE = {
  sample_list: 'Storing the sample list',
  building: 'Building the batch from the IM',
```
(3/8) replace
```js
  if (job.kind === 'upload') return job.part === 'selected' ? 'Upload selected' : 'Upload all';
```
with
```js
  if (job.kind === 'upload') return UPLOAD_JOB[job.part] || 'Upload';
```
(4/8) replace
```js
 * Why an upload button is off, or '' when it may be pressed. `part` is
 * 'main' (Upload all) or 'selected' (Upload selected, `selected` products
 * ticked). Uploads switched off comes first and overrides everything: the
 * page never offers an upload the server would refuse with uploads_off.
 */
```
with
```js
 * Why an upload button is off, or '' when it may be pressed. `part` is
 * 'main' (Upload all), 'selected' (Upload selected, `selected` products
 * ticked) or 'sample' (Upload samples). Uploads switched off comes first and
 * overrides everything: the page never offers an upload the server would
 * refuse with uploads_off.
 */
```
(5/8) replace
```js
  if (batch.wip) return 'Uploads are not open for this season yet (work in progress)';
```
with
```js
  if (batch.wip) return 'Uploads are not open for this season yet (work in progress)';
  if (part === 'sample') {
    if (!batch.has_samples) return 'This batch has no reps samples: upload the sample list first';
    if (batch.can_upload_sample) return '';
    if (batch.sample?.status === 'ditahan') {
      return 'Held: every sample group has a sample whose product has a blocking finding';
    }
    return 'The reps samples cannot be uploaded now (see the card)';
  }
```
(6/8) replace
```js
// ---- the review table's filters ----
```
with
```js
// ---- what to upload: the section's three tabs (Release 2) ----

export const SECTIONS = [
  { id: 'products', label: 'Products' },
  { id: 'samples', label: 'Reps samples' },
  { id: 'swatches', label: 'Swatches' },
];

/**
 * The swatch season of PDM's season, from /api/sf/me: F27 has F27-SWATCH
 * when the server has settings for it as a swatch season (or a broken file
 * by that name, to show its error); null otherwise. It is never one of PDM's
 * own seasons, so the page must never pick it for the app.
 */
export function swatchSeason(me, season) {
  if (!me || !season) return null;
  const found = (me.seasons || []).find((s) => s.season === `${season}-SWATCH`);
  return found && (found.error || found.kind === 'swatch') ? found : null;
}

/** A sample group without its " SAMPLE": "FALL SAMPLE" is FALL. */
export const groupName = (group) => String(group ?? '').replace(/ SAMPLE$/, '');

/** The status of the reps samples, or of one group; 'belum' is not uploaded yet. */
export const sampleStatus = (word) => (word === 'belum' ? 'Not yet' : batchStatus(word));

// The IM check's findings about the reps samples: the Reps samples tab lists these.
export const SAMPLE_CODES = [
  'DAFTAR_SAMPLE_BELUM_ADA', 'DAFTAR_SAMPLE_RUSAK', 'REPS_SHOPIFY_ONLY', 'SAMPLE_DARI_BARIS_DAFTAR',
  'SAMPLE_GANDA', 'SAMPLE_TIDAK_KETEMU',
];

/** The counts of these codes only, from …/issues `counts` ({BERAT: {CODE: n}, …}). */
export function onlyCodes(counts = {}, codes = []) {
  const out = {};
  for (const [level, byCode] of Object.entries(counts)) {
    const kept = Object.entries(byCode).filter(([code]) => codes.includes(code));
    if (kept.length) out[level] = Object.fromEntries(kept);
  }
  return out;
}

/**
 * The groups the Upload samples dialog ticks first: those that can go (no
 * held sample) and were not uploaded yet, as UPLOADS FALL did.
 */
export const defaultGroups = (groups = []) =>
  groups.filter((g) => !g.held && g.status !== 'diupload').map((g) => g.collection);

/** What the chosen groups would send: samples, and the dry-run's new and changed products. */
export function groupTotals(groups = [], chosen = []) {
  const picked = groups.filter((g) => chosen.includes(g.collection));
  const sum = (k) => picked.reduce((n, g) => n + (Number(g[k]) || 0), 0);
  return { groups: picked.length, samples: sum('total'), insert: sum('insert'), update: sum('update') };
}

// ---- the review table's filters ----
```
(7/8) replace
```js
  [/^Upload terpilih ditahan: (.+)$/, (m) => `The selected upload is held: ${m[1]}`],
```
with
```js
  [/^Upload terpilih ditahan: (.+)$/, (m) => `The selected upload is held: ${englishMessage(m[1])}`],
```
(8/8) replace
```js
  [/^Upload terputus di tengah jalan \(proses berhenti\)$/,
    () => 'The upload was interrupted (the process stopped)'],
];
```
with
```js
  [/^Upload terputus di tengah jalan \(proses berhenti\)$/,
    () => 'The upload was interrupted (the process stopped)'],
  // the reps samples (Release 2): the sample list, and Upload samples
  [/^Daftar sample tidak bisa dibaca: (.+)$/s, (m) => `The sample list cannot be read: ${m[1]}`],
  [/^Daftar sample tidak berisi 'styles' \(format F27 MATRIX MASTER\)$/,
    () => "The sample list has no 'styles' (the F27 MATRIX MASTER format)"],
  [/^Style ke-(\d+) di daftar sample tidak lengkap \(perlu style, sheet, color_above_black_line\)$/,
    (m) => `Style ${m[1]} of the sample list is incomplete (it needs style, sheet and color_above_black_line)`],
  [/^Warna di style '(.+)' tidak berformat colorway\/yarns$/,
    (m) => `A colour of style '${m[1]}' is not in the colorway / yarns form`],
  [/^Reps sample tidak bisa di-upload: (.+)$/, (m) => `The reps samples cannot be uploaded: ${englishMessage(m[1])}`],
  [/^Reps sample ditahan: (\d+) sample produk utamanya bermasalah berat \((.+)\); perbaiki di IM lalu buat batch baru, atau pilih collection lain$/,
    (m) => `Reps samples held: the main product of ${m[1]} samples has a blocking finding (${m[2]}); fix it in the IM and make a new batch, or choose other groups`],
  [/^Reps sample ditahan: (.+)$/, (m) => `Reps samples held: ${englishMessage(m[1])}`],
  [/^kesalahan berat yang tidak terikat ke produk: (.+)$/,
    (m) => `blocking findings not tied to a product: ${m[1]}`],
  [/^Collection (.+) tidak ada di reps sample batch ini$/, (m) => `This batch has no reps samples in ${m[1]}`],
  [/^Pilih minimal satu collection reps sample$/, () => 'Choose at least one sample group'],
  [/^Tidak ada reps sample di batch ini \(daftar sample belum ada atau tidak cocok\)$/,
    () => 'This batch has no reps samples (there is no sample list yet, or it matches no product)'],
  [/^Pilihan collection hanya untuk reps sample$/, () => 'Sample groups go with Upload samples only'],
];
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs | tail -1` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `210`.
- [ ] **Step 5:** `git add frontend/src/sfupload.js frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the rules and words of reps samples and swatches"`

### Task 3: The styles

The screens of Tasks 4–6 use these classes, and D2's check "every sfu- class the screens use is styled" would fail
on the first of them without this task.

**Files:** Modify `frontend/src/styles.css`; Test `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- Release 2: the styles --');
const css2 = read('frontend/src/styles.css');
is(['.sfu-parts .card-title.tab', '.sfu-list-info', '.sfu-groups', '.sfu-pick-dialog', '.sfu-picks label']
  .every((rule) => css2.includes(`${rule} {`)), true, 'the three tabs, the samples’ card and the groups dialog are styled');
is(css2.indexOf('.sfu-picks {') > css2.indexOf('/* ================= Salesforce upload (sections/Sf*.jsx)')
  && css2.indexOf('.sfu-picks {') < css2.indexOf('/* ================= Browse: Styles · Salesforce upload'), true,
  'inside the section’s block of styles');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: `FAIL  the three tabs, the samples’ card and the groups dialog are styled`,
  `FAIL  inside the section’s block of styles`, `2 FAILED` (exit 1).
- [ ] **Step 3: Implement** — in `frontend/src/styles.css`
replace
```css
.sfu-undo { margin-top: 10px; color: var(--danger); font-weight: 600; }
```
with
```css
.sfu-undo { margin-top: 10px; color: var(--danger); font-weight: 600; }

/* Release 2: Products · Reps samples · Swatches above the season's own tabs,
   a size up so the two rows read as two levels; the reps samples' card and
   the Upload samples dialog with a tick box per sample group. */
.sfu-parts .card-title.tab { font-size: 1.1rem; }
.sfu-list-info { margin: 12px 0 0; font-size: 0.92rem; }
.sfu-groups { margin-top: 16px; }
.sfu-groups td:last-child { text-align: left; }
.sfu-pick-dialog { max-width: 580px; }
.sfu-pick-dialog p.sfu-line { margin-bottom: 8px; }
.sfu-picks { list-style: none; margin: 8px 0 16px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.sfu-picks label { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; cursor: pointer; }
.sfu-picks input:disabled ~ strong { color: var(--muted); }
.sfu-picks .muted { font-size: 0.88rem; }
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs | tail -1` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `212`.
  `node frontend/test/sheet.test.mjs | tail -1` → `all passed`.
- [ ] **Step 5:** `git add frontend/src/styles.css frontend/test/sfupload.test.mjs && git commit -m "style(sf-upload): the three tabs, the reps samples' card and the groups dialog"`

### Task 4: The table, findings, History and the batch card by part

**Files:** Modify `frontend/src/sections/SfReviewTable.jsx`, `frontend/src/sections/SfFindings.jsx`,
`frontend/src/sections/SfHistory.jsx`, `frontend/src/sections/SfBatchCard.jsx`; Test `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- Release 2: the table, findings, history and card by part --');
const table2 = read('frontend/src/sections/SfReviewTable.jsx');
is(/onOpen, onUpload, part = 'main',\n\}\) \{/.test(table2) && /const query = \{ step, q: search, edited, filters, part \};/.test(table2),
  true, 'the table asks for one part’s rows, values and keys');
is(/const selectable = part === 'main' && batch\.is_latest && !batch\.wip;/.test(table2), true,
  'only the main products have tick boxes');
is(/\{part === 'main' && \(\n\s*<>\n\s*<button type="button" className="btn btn-danger" disabled=\{!!blockedSelected\}/.test(table2), true,
  'and Upload selected and Upload all: the reps samples go per group');
const findings2 = read('frontend/src/sections/SfFindings.jsx');
is(/setCounts\(sample \? onlyCodes\(r\.counts, SAMPLE_CODES\) : r\.counts \|\| \{\}\)/.test(findings2), true,
  'the Reps samples tab lists the findings about the samples');
is(/api\.sfSkipped\(season, batch\.id, \{ size: 1, part \}\)/.test(findings2)
  && /api\.sfSkipped\(season, batch\.id, \{ page, size: LIST_SIZE, part \}\)/.test(findings2), true,
  'and each tab the dry-run’s skipped rows of its own part');
is(/\{!sample && \(\n\s*<button type="button"/.test(findings2), true,
  'without Show: a sample finding names the main product, not a sample row');
const history2 = read('frontend/src/sections/SfHistory.jsx');
is(/\{attemptLabel\(a\)\}/.test(history2), true, 'History names every attempt, sample uploads with their groups');
const card2 = read('frontend/src/sections/SfBatchCard.jsx');
is(/<Upload size=\{17\} \/> \{imLabel\}/.test(card2) && /imLabel = 'Upload IM',/.test(card2), true,
  'the IM button can be Upload IM swatch');
is(/const last = \(batch\.attempts \|\| \[\]\)\.filter\(\(a\) => a\.part !== 'sample'\)\.slice\(-1\)\[0\];/.test(card2), true,
  'the batch card’s last upload is the main products’');
is(/export function JobLine\(/.test(card2), true, 'the job line is shared with the samples’ card');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: ten `FAIL` lines, from `FAIL  the table asks for one part’s rows, values and keys` to
  `FAIL  the job line is shared with the samples’ card`, then `10 FAILED` (exit 1).
- [ ] **Step 3: The table** — in `frontend/src/sections/SfReviewTable.jsx`
(1/5) replace
```jsx
 * filtered leaves those out.
 */
export default function SfReviewTable({
  season, batch, reloadKey, selection, onSelect, focus, onClearFocus, uploadsEnabled, busy,
  onOpen, onUpload,
}) {
```
with
```jsx
 * filtered leaves those out.
 *
 * `part` is which rows: 'main', the main products (the Products and
 * Swatches tabs, with the tick boxes and both upload buttons), or 'sample',
 * the reps samples (the Reps samples tab: no tick boxes, they go per group
 * with Upload samples on the card above).
 */
export default function SfReviewTable({
  season, batch, reloadKey, selection, onSelect, focus, onClearFocus, uploadsEnabled, busy,
  onOpen, onUpload, part = 'main',
}) {
```
(2/5) replace
```jsx
  const query = { step, q: search, edited, filters };
```
with
```jsx
  const query = { step, q: search, edited, filters, part };
```
(3/5) replace
```jsx
  }, [season, batch.id, step, search, edited, filters, sort, page, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
```
with
```jsx
  }, [season, batch.id, step, search, edited, filters, sort, page, reloadKey, part]); // eslint-disable-line react-hooks/exhaustive-deps
```
(4/5) replace
```jsx
  const selectable = batch.is_latest && !batch.wip;
```
with
```jsx
  const selectable = part === 'main' && batch.is_latest && !batch.wip;
```
(5/5) replace
```jsx
        <button type="button" className="btn btn-danger" disabled={!!blockedSelected}
          title={blockedSelected || undefined} onClick={() => onUpload('selected')}>
          Upload selected ({count(selection.size)})
        </button>
        <button type="button" className="btn btn-danger" disabled={!!blockedAll}
          title={blockedAll || undefined} onClick={() => onUpload('main')}>
          Upload all
        </button>
```
with
```jsx
        {part === 'main' && (
          <>
            <button type="button" className="btn btn-danger" disabled={!!blockedSelected}
              title={blockedSelected || undefined} onClick={() => onUpload('selected')}>
              Upload selected ({count(selection.size)})
            </button>
            <button type="button" className="btn btn-danger" disabled={!!blockedAll}
              title={blockedAll || undefined} onClick={() => onUpload('main')}>
              Upload all
            </button>
          </>
        )}
```
- [ ] **Step 4: Findings** — in `frontend/src/sections/SfFindings.jsx`
(1/7) replace
```jsx
import { count, englishMessage, findingGroups, show, skipReason, stepLabel } from '../sfupload.js';
```
with
```jsx
import {
  SAMPLE_CODES, count, englishMessage, findingGroups, onlyCodes, show, skipReason, stepLabel,
} from '../sfupload.js';
```
(2/7) replace
```jsx
 * rows close the card: Salesforce, not the IM, decided those.
 */
export default function SfFindings({ season, batch, reloadKey, focus, onFocus }) {
  const showToast = useToast();
```
with
```jsx
 * rows close the card: Salesforce, not the IM, decided those.
 *
 * `part` 'sample' (the Reps samples tab): only the findings about the reps
 * samples and the samples' skipped rows, without Show — the IM check names
 * a sample finding by its main product, which the samples' table does not
 * list.
 */
export default function SfFindings({ season, batch, reloadKey, focus, onFocus, part = 'main' }) {
  const showToast = useToast();
  const sample = part === 'sample';
```
(3/7) replace
```jsx
      .then((r) => { if (live) setCounts(r.counts || {}); })
      .catch(() => { if (live) setCounts({}); });
    api.sfSkipped(season, batch.id, { size: 1 })
      .then((r) => { if (live) setSkipped(r.total); })
      .catch(() => {});
    return () => { live = false; };
  }, [season, batch.id, reloadKey]);
```
with
```jsx
      .then((r) => { if (live) setCounts(sample ? onlyCodes(r.counts, SAMPLE_CODES) : r.counts || {}); })
      .catch(() => { if (live) setCounts({}); });
    api.sfSkipped(season, batch.id, { size: 1, part })
      .then((r) => { if (live) setSkipped(r.total); })
      .catch(() => {});
    return () => { live = false; };
  }, [season, batch.id, reloadKey, sample, part]);
```
(4/7) replace
```jsx
      <h3 className="sfu-card-title">Findings</h3>
```
with
```jsx
      <h3 className="sfu-card-title">{sample ? 'Reps sample findings' : 'Findings'}</h3>
```
(5/7) replace
```jsx
                    <span className="sfu-code-actions">
                      <button type="button"
                        className={`btn-chip ghost${focus?.label === c.code ? ' on' : ''}`}
                        onClick={() => showProducts(c.code)}>Show</button>
```
with
```jsx
                    <span className="sfu-code-actions">
                      {!sample && (
                        <button type="button"
                          className={`btn-chip ghost${focus?.label === c.code ? ' on' : ''}`}
                          onClick={() => showProducts(c.code)}>Show</button>
                      )}
```
(6/7) replace
```jsx
              {open === 'skipped' && <SkippedList season={season} batch={batch} />}
```
with
```jsx
              {open === 'skipped' && <SkippedList season={season} batch={batch} part={part} />}
```
(7/7) replace
```jsx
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
```
with
```jsx
function SkippedList({ season, batch, part }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  useEffect(() => {
    let live = true;
    api.sfSkipped(season, batch.id, { page, size: LIST_SIZE, part })
      .then((r) => { if (live) setData(r); })
      .catch((err) => { if (live) setData({ items: [], total: 0, error: err.message }); });
    return () => { live = false; };
  }, [season, batch.id, page, part]);
```
- [ ] **Step 5: History** — in `frontend/src/sections/SfHistory.jsx`
(1/3) replace
```jsx
import {
  EDIT_FIELDS, batchStatus, batchTitle, batchTone, count, editAction, englishMessage, fieldLabel, show,
  when,
} from '../sfupload.js';
```
with
```jsx
import {
  EDIT_FIELDS, attemptLabel, batchStatus, batchTitle, batchTone, count, editAction, englishMessage, fieldLabel,
  show, when,
} from '../sfupload.js';
```
(2/3) replace
```jsx
 * History: the season's batches, newest first, each with every upload
 * attempt it had and that attempt's log. Open puts a batch on the Review
 * tab (an older one can be looked at, not edited or uploaded).
```
with
```jsx
 * History: the season's batches, newest first, each with every upload
 * attempt it had and that attempt's log — Upload all, Upload selected and
 * Upload samples (with its groups). Open puts a batch on the Review tab (an
 * older one can be looked at, not edited or uploaded).
```
(3/3) replace
```jsx
                        {a.part === 'selected' ? 'Selected' : 'All'} #{a.attempt}
```
with
```jsx
                        {attemptLabel(a)}
```
- [ ] **Step 6: The batch card** — in `frontend/src/sections/SfBatchCard.jsx`
(1/6) replace
```jsx
  JOB_RUNNING, JOB_STATUS, batchFiles, batchStatus, batchTitle, batchTone, count, dryRunTable,
```
with
```jsx
  JOB_RUNNING, JOB_STATUS, attemptLabel, batchFiles, batchStatus, batchTitle, batchTone, count, dryRunTable,
```
(2/6) replace
```jsx
 * Retry dry-run. `batch` null is a season with no batch yet.
 */
export default function SfBatchCard({
  batch, job, mine, onUploadIm, onProcessAgain, onRetryDryRun, onDownload, onOpenNewest,
}) {
```
with
```jsx
 * Retry dry-run. `batch` null is a season with no batch yet. `imLabel` names
 * the IM button: "Upload IM", or "Upload IM swatch" on the Swatches tab.
 */
export default function SfBatchCard({
  batch, job, mine, onUploadIm, onProcessAgain, onRetryDryRun, onDownload, onOpenNewest, imLabel = 'Upload IM',
}) {
```
(3/6) replace
```jsx
        <Upload size={17} /> Upload IM
```
with
```jsx
        <Upload size={17} /> {imLabel}
```
(4/6) replace
```jsx
  const last = (batch.attempts || []).slice(-1)[0];
```
with
```jsx
  // The main products' last upload: the reps samples' are on their own tab.
  const last = (batch.attempts || []).filter((a) => a.part !== 'sample').slice(-1)[0];
```
(5/6) replace
```jsx
          Last upload ({last.part === 'selected' ? 'selected products' : 'all products'},
          attempt {last.attempt}): {when(last.finished_at || last.started_at) || 'not finished'}
```
with
```jsx
          Last upload ({attemptLabel(last)}): {when(last.finished_at || last.started_at) || 'not finished'}
```
(6/6) replace
```jsx
function JobLine({ job, mine, batch }) {
```
with
```jsx
export function JobLine({ job, mine, batch }) {
```
- [ ] **Step 7:** `node frontend/test/sfupload.test.mjs | tail -1` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `222`.
- [ ] **Step 8:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfUpload.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled` (the section compiles every screen it imports).
- [ ] **Step 9:** `git add frontend/src/sections/SfReviewTable.jsx frontend/src/sections/SfFindings.jsx frontend/src/sections/SfHistory.jsx frontend/src/sections/SfBatchCard.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the table, findings, History and batch card by part: main products or reps samples"`

### Task 5: The Reps samples card and the Upload samples dialog

**Files:** Create `frontend/src/sections/SfSamples.jsx`; Test `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- Release 2: the reps samples --');
const samplesSrc = read('frontend/src/sections/SfSamples.jsx');
is(/api\.sfSampleList\(season\)/.test(samplesSrc) && /Sample list <strong>\{list\.name\}<\/strong> · \{count\(list\.colours\)\} colours · \{count\(list\.styles\)\} styles/.test(samplesSrc),
  true, 'the sample list in use: name, colours, styles');
is(/uploaded \{when\(list\.at\)\}/.test(samplesSrc) && /No sample list yet\./.test(samplesSrc), true,
  'when it was uploaded, or that there is none yet');
is(/<input ref=\{input\} type="file" accept="\.json,application\/json" hidden/.test(samplesSrc)
  && /Upload sample list \(\.json\)/.test(samplesSrc) && /onUploadList\(file\)/.test(samplesSrc), true,
  'Upload sample list takes a .json and only asks: the section confirms and sends');
is(/api\.sfSamplePreview\(season, batch\.id\)/.test(samplesSrc) && /<caption>Status per group<\/caption>/.test(samplesSrc),
  true, 'the status of each sample group');
is(/samples held: their main product has a blocking finding/.test(samplesSrc) && /<code>\{h\.KESALAHAN\}<\/code>/.test(samplesSrc),
  true, 'the held samples, each with its product’s blocking codes');
is(/const blocked = uploadBlocked\(\{ batch, uploadsEnabled, busy, part: 'sample' \}\);/.test(samplesSrc)
  && /disabled=\{!!blocked\}/.test(samplesSrc) && /onClick=\{onUpload\}>\s*Upload samples\s*</.test(samplesSrc), true,
  'Upload samples is off by the same rule as every upload button');
is(/<input type="checkbox" disabled=\{g\.held > 0\} checked=\{chosen\.includes\(g\.collection\)\}/.test(samplesSrc), true,
  'the dialog has a tick box per group, none for a held one');
is(/onClick=\{\(\) => onConfirm\(chosen\)\}/.test(samplesSrc) && /disabled=\{!totals\.groups\}/.test(samplesSrc), true,
  'and sends the ticked groups, at least one');
is(/An upload cannot be undone: the old Salesforce values survive only in the upload log\./.test(samplesSrc), true,
  'saying an upload cannot be undone');
is(/api\.sfUpload/.test(samplesSrc), false, 'the samples’ screens never upload by themselves');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: `Error: ENOENT: no such file or directory, open 'frontend/src/sections/SfSamples.jsx'` (exit 1).
- [ ] **Step 3: Implement** — create `frontend/src/sections/SfSamples.jsx`:
```jsx
import { useEffect, useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import {
  JOB_RUNNING, attemptLabel, batchTitle, batchTone, count, defaultGroups, dryRunTable, englishMessage,
  groupName, groupTotals, sampleStatus, uploadBlocked, when,
} from '../sfupload.js';
import { JobLine } from './SfBatchCard.jsx';
import { Pill } from './SfParts.jsx';

/**
 * The Reps samples tab's card (spec §3, Release 2): the season's sample list
 * in use and Upload sample list (.json), then the newest batch's reps
 * samples — the "<COLLECTION> SAMPLE" groups, each with its status — the ones
 * held by their main product's blocking finding, and Upload samples, which
 * only asks: the section opens SfSampleDialog and sends.
 *
 * A new sample list is a job like Upload IM: it is stored, then the newest
 * batch is made again with it. There is no list until one is uploaded.
 */
export default function SfSampleCard({
  season, batch, job, mine, reloadKey, uploadsEnabled, busy, onUploadList, onUpload, onOpenNewest,
}) {
  const showToast = useToast();
  const input = useRef(null);
  const [list, setList] = useState(undefined);      // undefined: loading; null: no list yet
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');

  useEffect(() => {
    let live = true;
    api.sfSampleList(season)
      .then((r) => { if (live) setList(r.list); })
      .catch((err) => { if (live) { setList(null); showToast(englishMessage(err.message), 'error'); } });
    return () => { live = false; };
  }, [season, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true;
    setPreview(null);
    setPreviewError('');
    if (batch?.has_samples) {
      api.sfSamplePreview(season, batch.id)
        .then((r) => { if (live) setPreview(r); })
        .catch((err) => { if (live) setPreviewError(englishMessage(err.message)); });
    }
    return () => { live = false; };
  }, [season, batch?.id, batch?.has_samples, reloadKey]);

  const busyTitle = busy ? JOB_RUNNING : undefined;
  const blocked = uploadBlocked({ batch, uploadsEnabled, busy, part: 'sample' });
  const record = batch?.sample;
  const last = (batch?.attempts || []).filter((a) => a.part === 'sample').slice(-1)[0];
  const dry = dryRunTable(batch?.dry_run_steps_sample);
  const groups = preview?.collections || [];
  const heldList = preview?.held_list || [];

  return (
    <section className="card card-pad sfu-card">
      <div className="sfu-card-head">
        <h3 className="sfu-card-title">Reps samples</h3>
        {batch && <Pill tone={batchTone(record?.status)}>{sampleStatus(record?.status)}</Pill>}
        {batch && (
          <span className={`sfu-target ${batch.target}`}
            title="Where this batch was dry-run, and where its upload would go">
            {batch.target === 'production' ? 'Production' : 'Sandbox'}
          </span>
        )}
      </div>

      {list && (
        <p className="sfu-list-info">
          Sample list <strong>{list.name}</strong> · {count(list.colours)} colours · {count(list.styles)} styles
          {list.at && <span className="muted"> · uploaded {when(list.at)}{list.by ? ` by ${list.by}` : ''}</span>}
        </p>
      )}
      {list === null && (
        <p className="sfu-note">
          No sample list yet. Upload the JSON made from the season's MATRIX MASTER: its colours above
          the black line are the reps samples. Until then no batch has any.
        </p>
      )}

      {batch === null && (
        <p className="muted">No batch yet: upload the IM on the Products tab. Every batch made after the sample list uses it.</p>
      )}
      {batch && (
        <>
          <dl className="sfu-facts">
            <div><dt>Batch</dt><dd>{batchTitle(batch.id)}</dd></div>
            <div><dt>Samples</dt><dd>{count(batch.has_samples ? preview?.total : 0)}</dd></div>
            <div><dt>Held</dt><dd>{count(preview ? preview.held : record?.held)}</dd></div>
            <div><dt>Edits</dt><dd>{count(batch.edits_sample)}</dd></div>
          </dl>
          {!batch.is_latest && (
            <p className="sfu-note">
              This batch is outdated: only the newest batch can be uploaded.{' '}
              <button type="button" className="sfu-link" onClick={onOpenNewest}>Open the newest batch</button>
            </p>
          )}
          {batch.error && <p className="sfu-error">{englishMessage(batch.error)}</p>}
          {previewError && <p className="sfu-error">{previewError}</p>}

          {dry.some((r) => r.insert || r.update || r.same || r.skipped) && (
            <table className="sfu-dry">
              <caption>Dry-run of the reps samples (read only)</caption>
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

          {groups.length > 0 && (
            <table className="sfu-dry sfu-groups">
              <caption>Status per group</caption>
              <thead>
                <tr><th scope="col">Group</th><th scope="col">Samples</th><th scope="col">New</th>
                  <th scope="col">Changed</th><th scope="col">Status</th></tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.collection}>
                    <th scope="row">{groupName(g.collection)}</th>
                    <td>{count(g.total)}</td><td>{count(g.insert)}</td><td>{count(g.update)}</td>
                    <td>
                      {g.held
                        ? <Pill tone="bad">Held · {count(g.held)}</Pill>
                        : <Pill tone={batchTone(g.status)}>{sampleStatus(g.status)}</Pill>}
                      {g.finished_at && <span className="muted"> {when(g.finished_at)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {heldList.length > 0 && (
            <details className="sfu-note">
              <summary>{count(heldList.length)} samples held: their main product has a blocking finding</summary>
              <p className="muted">
                A held sample cannot go, nor can its group. Fix the product in the IM, then Process
                again on the Products tab; the other groups can go meanwhile.
              </p>
              <ul>
                {heldList.map((h) => (
                  <li key={`${h.COLLECTION}|${h.NAME}`}>
                    <code>{h.NAME}</code> {groupName(h.COLLECTION)} · <code>{h.KESALAHAN}</code>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {last && (
            <p className={`sfu-attempt${last.error || last.failed ? ' bad' : ''}`}>
              Last sample upload ({attemptLabel(last)}): {when(last.finished_at || last.started_at) || 'not finished'}
              {last.failed != null && ` · ${count(last.failed)} failed`}
              {last.error && ` · ${englishMessage(last.error)}`}
            </p>
          )}
        </>
      )}

      <div className="sfu-actions">
        <input ref={input} type="file" accept=".json,application/json" hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';   // the same file again is a new pick
            if (file) onUploadList(file);
          }} />
        <button type="button" className="btn btn-save" disabled={busy} title={busyTitle}
          onClick={() => input.current?.click()}>
          <Upload size={17} /> Upload sample list (.json)
        </button>
        {batch && (
          <button type="button" className="btn btn-danger" disabled={!!blocked}
            title={blocked || undefined} onClick={onUpload}>
            Upload samples
          </button>
        )}
      </div>
      <JobLine job={job} mine={mine} batch={batch} />
    </section>
  );
}

/**
 * The confirm dialog of Upload samples: a tick box per sample group (a held
 * group cannot be ticked), what the ticked groups send, and that an upload
 * cannot be undone. It sends nothing itself: `onConfirm(groups)` does.
 * Not ConfirmDialog, whose message sits in a <p> that cannot hold a list.
 */
export function SfSampleDialog({ season, batch, onCancel, onConfirm }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState([]);

  useEffect(() => {
    let live = true;
    api.sfSamplePreview(season, batch.id)
      .then((r) => { if (live) { setPreview(r); setChosen(defaultGroups(r.collections)); } })
      .catch((err) => { if (live) setError(englishMessage(err.message)); });
    return () => { live = false; };
  }, [season, batch.id]);

  const groups = preview?.collections || [];
  const totals = groupTotals(groups, chosen);
  const target = batch.target === 'production' ? 'Production' : 'Sandbox';
  const title = `Upload reps samples to Salesforce ${target}?`;
  const toggle = (group) => setChosen((was) => (was.includes(group)
    ? was.filter((g) => g !== group) : [...was, group]));

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dialog sfu-pick-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        {!preview && !error && <div className="spinner" aria-label="Loading" />}
        {error && <p className="sfu-error">{error}</p>}
        {groups.length > 0 && (
          <ul className="sfu-picks">
            {groups.map((g) => (
              <li key={g.collection}>
                <label>
                  <input type="checkbox" disabled={g.held > 0} checked={chosen.includes(g.collection)}
                    onChange={() => toggle(g.collection)} />
                  <strong>{groupName(g.collection)}</strong>
                  <span className="muted">
                    {count(g.total)} samples · {count(g.insert)} new, {count(g.update)} changed ·{' '}
                    {g.held ? `held: ${count(g.held)} with a blocking finding` : sampleStatus(g.status)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <p className="sfu-line">
          {count(totals.samples)} samples in {count(totals.groups)} groups: {count(totals.insert)} new,{' '}
          {count(totals.update)} changed. Only reps samples go; the main products and their status do not change.
        </p>
        <p className="sfu-line sfu-undo">An upload cannot be undone: the old Salesforce values survive only in the upload log.</p>
        <div className="dialog-actions">
          <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn-danger" disabled={!totals.groups}
            onClick={() => onConfirm(chosen)}>
            Yes, upload {count(totals.samples)} samples
          </button>
        </div>
      </div>
    </div>
  );
}
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs | tail -1` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `232`
  (D2's "every sfu- class the screens use is styled" now reads this screen too, and holds: Task 3).
- [ ] **Step 5:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfSamples.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled`.
- [ ] **Step 6:** `git add frontend/src/sections/SfSamples.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the reps samples' card and the Upload samples dialog, a tick box per group"`

### Task 6: The section: Products · Reps samples · Swatches

**Files:** Modify `frontend/src/sections/SfUpload.jsx`; Test `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- Release 2: the section --');
const section2 = read('frontend/src/sections/SfUpload.jsx');
is(/SECTIONS\.map\(\(s\) => \(/.test(section2) && /onClick=\{\(\) => setSection\(s\.id\)\}>\{s\.label\}<\/button>/.test(section2),
  true, 'Products · Reps samples · Swatches');
is(/const swatch = swatchSeason\(me, season\);/.test(section2) && /No swatch settings for \{season\} yet/.test(section2), true,
  'Swatches is the swatch season of PDM’s season, or says it has none');
is((section2.match(/writeSeason\(/g) || []).length, 1, 'the season picker is still the one place that picks the app’s season');
is(/<SfSeason key=\{swatch\.season\} season=\{swatch\.season\} section="swatches"/.test(section2)
  && /imLabel=\{section === 'swatches' \? 'Upload IM swatch' : 'Upload IM'\}/.test(section2), true,
  'so the swatch season is only ever this tab’s, with Upload IM swatch');
is(/section="samples"/.test(section2) && /<SfSampleCard season=\{season\}/.test(section2) && /part=\{rows\}/.test(section2),
  true, 'Reps samples: the same season, the samples’ card and the samples’ table');
is(/if \(part === 'sample'\) \{ setSampleAsk\(true\); return; \}/.test(section2)
  && section2.indexOf("if (part === 'sample') { setSampleAsk(true); return; }")
    > section2.indexOf('const reason = uploadBlocked({ batch, uploadsEnabled, busy, part, selected: selection.size });'),
  true, 'Upload samples opens its dialog only after uploadBlocked said yes');
is(/onConfirm=\{\(groups\) => \{ setSampleAsk\(false\); start\(\(\) => api\.sfUpload\(season, batch\.id, 'sample', groups\)\); \}\}/
  .test(section2), true, 'and sends from there only, as a job');
is(/run: \(\) => start\(\(\) => api\.sfUploadSampleList\(season, file\)\),/.test(section2)
  && /becomes the season's reps sample list/.test(section2), true,
  'a new sample list is confirmed first, then a job stores it and makes the batch again');
is(/\['create', 'rebuild', 'sample_list'\]\.includes\(next\.kind\)/.test(section2), true,
  'after which the newest batch is the one on screen');
is(/\{count\(batch\.edits_main\)\} edits of this batch go with them\./.test(section2)
  && /The reps samples do not: they go from the Reps samples tab\./.test(section2), true,
  'Upload all counts the main products’ edits and says the samples stay');
```
  and count D2's two "the hold, as the page keeps it" pins again: in `frontend/test/sfupload.test.mjs`
(1/2) replace
```js
is((section.match(/api\.sfUpload\(/g) || []).length, 2, 'two ways to upload, Upload all and Upload selected');
```
with
```js
is((section.match(/api\.sfUpload\(/g) || []).length, 3,
  'three ways to upload: Upload all, Upload selected and (Release 2) Upload samples');
```
(2/2) replace
```js
  'and both only from the confirm dialog');
```
with
```js
  'the first two only from the confirm dialog (Upload samples from its own, below)');
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: ten `FAIL` lines — `FAIL  three ways to upload: Upload all, Upload selected and (Release 2) Upload samples`
  (got `2`), then from `FAIL  Products · Reps samples · Swatches` to
  `FAIL  Upload all counts the main products’ edits and says the samples stay` — and `10 FAILED` (exit 1).
  (`the season picker is still the one place that picks the app’s season` passes already, and must keep passing.)
- [ ] **Step 3: Implement** — in `frontend/src/sections/SfUpload.jsx`
(1/16) replace
```jsx
  JOB_RUNNING, JOB_STATUS, POLL_MS, UPLOADS_OFF, count, dryRunTable, englishMessage, jobActive,
  jobLabel, saveBlob, savedName, uploadBlocked,
} from '../sfupload.js';
import SfBatchCard from './SfBatchCard.jsx';
```
with
```jsx
  JOB_RUNNING, JOB_STATUS, POLL_MS, SECTIONS, UPLOADS_OFF, count, dryRunTable, englishMessage, jobActive,
  jobLabel, saveBlob, savedName, swatchSeason, uploadBlocked,
} from '../sfupload.js';
import SfBatchCard from './SfBatchCard.jsx';
import SfSampleCard, { SfSampleDialog } from './SfSamples.jsx';
```
(2/16) replace
```jsx
 * Nothing on this page writes to Salesforce while uploads are switched off
 * (spec §6): both upload buttons stay off, and the one request that could
 * (POST …/upload) is refused by the server with uploads_off anyway, which
 * the page then shows rather than retries.
 */
export default function SfUpload({ seasons = [] }) {
  const season = useSeason();
  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState('');
```
with
```jsx
 * Three tabs (Release 2, 2026-12-05): Products — the season's main
 * products; Reps samples — the same season's batch, its sample list and the
 * reps samples, uploaded per group; Swatches — the swatch season (F27 has
 * F27-SWATCH when the server has settings for it), its own batches and IM.
 * The swatch season is the server's, not PDM's: it is never written to the
 * app's season.
 *
 * Nothing on this page writes to Salesforce while uploads are switched off
 * (spec §6): every upload button stays off, and the one request that could
 * (POST …/upload) is refused by the server with uploads_off anyway, which
 * the page then shows rather than retries.
 */
export default function SfUpload({ seasons = [] }) {
  const season = useSeason();
  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState('');
  const [section, setSection] = useState('products');
```
(3/16) replace
```jsx
  const uploadsEnabled = !!me?.uploads_enabled;
```
with
```jsx
  const swatch = swatchSeason(me, season);
  const uploadsEnabled = !!me?.uploads_enabled;
  const onUploadsOff = () => setMe((was) => ({ ...was, uploads_enabled: false }));
```
(4/16) replace
```jsx
              and edited. Upload selected and Upload all stay off until uploads are switched on.
```
with
```jsx
              and edited. Upload selected, Upload all and Upload samples stay off until uploads
              are switched on.
```
(5/16) replace
```jsx
      {me && season && !settings && (
```
with
```jsx
      {me && season && (
        <div className="sfu-tabs sfu-parts" role="tablist" aria-label="What to upload">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={section === s.id}
              className={`card-title tab${section === s.id ? ' on' : ''}`}
              onClick={() => setSection(s.id)}>{s.label}</button>
          ))}
        </div>
      )}
      {me && season && section !== 'swatches' && !settings && (
```
(6/16) replace
```jsx
      {settings?.error && <p className="sfu-error">{settings.error}</p>}
      {settings && !settings.error && (
        // Keyed on the season: another season starts from nothing — no
        // batch, selection or open product carried across.
        <SfSeason key={season} season={season} uploadsEnabled={uploadsEnabled}
          onUploadsOff={() => setMe((was) => ({ ...was, uploads_enabled: false }))} />
      )}
```
with
```jsx
      {section !== 'swatches' && settings?.error && <p className="sfu-error">{settings.error}</p>}
      {/* Keyed on the season: another season starts from nothing — no batch,
          selection or open product carried across. Each tab is its own slot,
          so switching tabs starts from nothing too. */}
      {section === 'products' && settings && !settings.error && (
        <SfSeason key={season} season={season} section="products" uploadsEnabled={uploadsEnabled}
          onUploadsOff={onUploadsOff} />
      )}
      {section === 'samples' && settings && !settings.error && (
        <SfSeason key={season} season={season} section="samples" uploadsEnabled={uploadsEnabled}
          onUploadsOff={onUploadsOff} />
      )}
      {me && season && section === 'swatches' && !swatch && (
        <section className="card card-pad sfu-card">
          <h3 className="sfu-card-title">No swatch settings for {season} yet</h3>
          <p className="muted">
            The swatches of {season} go to Salesforce as a season of their own, {season}-SWATCH,
            from their own IM and settings file, and the server has none for {season}.
          </p>
        </section>
      )}
      {section === 'swatches' && swatch?.error && <p className="sfu-error">{swatch.error}</p>}
      {section === 'swatches' && swatch && !swatch.error && (
        // The swatch season is the server's (F27-SWATCH), never written to
        // the app's season, which stays F27.
        <SfSeason key={swatch.season} season={swatch.season} section="swatches" uploadsEnabled={uploadsEnabled}
          onUploadsOff={onUploadsOff} />
      )}
```
(7/16) replace
```jsx
function SfSeason({ season, uploadsEnabled, onUploadsOff }) {
  const showToast = useToast();
```
with
```jsx
/**
 * One season's upload: its batch on the Review tab, History and the Edit
 * log. `section` 'products' and 'swatches' show the main products (the
 * batch card, Upload selected, Upload all); 'samples' shows the same
 * season's reps samples (the sample card, Upload samples per group).
 */
function SfSeason({ season, section, uploadsEnabled, onUploadsOff }) {
  const showToast = useToast();
  const samples = section === 'samples';
  const rows = samples ? 'sample' : 'main';
```
(8/16) replace
```jsx
  const [ask, setAsk] = useState(null);               // the confirm dialog
```
with
```jsx
  const [ask, setAsk] = useState(null);               // the confirm dialog
  const [sampleAsk, setSampleAsk] = useState(false);  // the Upload samples dialog
```
(9/16) replace
```jsx
    if (next.kind === 'create' || next.kind === 'rebuild') { setBatchId(null); setTab('review'); }
```
with
```jsx
    if (['create', 'rebuild', 'sample_list'].includes(next.kind)) { setBatchId(null); setTab('review'); }
```
(10/16) replace
```jsx
  const askProcessAgain = () => setAsk({
```
with
```jsx
  const askSampleList = (file) => setAsk({
    title: 'Use this sample list?',
    message: `${file.name} becomes the season's reps sample list, in place of the one in use. `
      + (batch
        ? 'The newest batch is then made again with it and dry-run against Salesforce (read only). '
          + 'Edits in the current batch do not carry over to the new one.'
        : 'There is no batch yet: the next IM is built with it.'),
    label: 'Upload sample list',
    run: () => start(() => api.sfUploadSampleList(season, file)),
  });

  const askProcessAgain = () => setAsk({
```
(11/16) replace
```jsx
    if (reason) { showToast(reason, 'error'); return; }
```
with
```jsx
    if (reason) { showToast(reason, 'error'); return; }
    // Upload samples has its own dialog: a tick box per sample group.
    if (part === 'sample') { setSampleAsk(true); return; }
```
(12/16) replace
```jsx
            {batch.edits > 0 && <span className="sfu-line">{count(batch.edits)} edits of this batch go with them.</span>}
```
with
```jsx
            {batch.edits_main > 0 && (
              <span className="sfu-line">{count(batch.edits_main)} edits of this batch go with them.</span>
            )}
            {batch.has_samples && (
              <span className="sfu-line">The reps samples do not: they go from the Reps samples tab.</span>
            )}
```
(13/16) replace
```jsx
          {batch !== undefined && !batchError && (
            <SfBatchCard batch={batch} job={job} mine={mine}
              onUploadIm={askUploadIm} onProcessAgain={askProcessAgain}
```
with
```jsx
          {batch !== undefined && !batchError && samples && (
            <SfSampleCard season={season} batch={batch} job={job} mine={mine} reloadKey={reloadKey}
              uploadsEnabled={uploadsEnabled} busy={busy}
              onUploadList={askSampleList} onUpload={() => askUpload('sample')}
              onOpenNewest={() => setBatchId(null)} />
          )}
          {batch !== undefined && !batchError && !samples && (
            <SfBatchCard batch={batch} job={job} mine={mine}
              imLabel={section === 'swatches' ? 'Upload IM swatch' : 'Upload IM'}
              onUploadIm={askUploadIm} onProcessAgain={askProcessAgain}
```
(14/16) replace
```jsx
              focus={focus} onFocus={setFocus} />
```
with
```jsx
              focus={focus} onFocus={setFocus} part={rows} />
```
(15/16) replace
```jsx
              onOpen={setOpenKey} onUpload={askUpload} />
```
with
```jsx
              onOpen={setOpenKey} onUpload={askUpload} part={rows} />
```
(16/16) replace
```jsx
      <ConfirmDialog
        open={!!ask}
```
with
```jsx
      {sampleAsk && batch && (
        <SfSampleDialog season={season} batch={batch} onCancel={() => setSampleAsk(false)}
          onConfirm={(groups) => { setSampleAsk(false); start(() => api.sfUpload(season, batch.id, 'sample', groups)); }} />
      )}

      <ConfirmDialog
        open={!!ask}
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs | tail -1` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `242`.
- [ ] **Step 5:** `node frontend/test/sheet.test.mjs > /tmp/sheet.out; echo "exit $?"; grep -c '^ok' /tmp/sheet.out; tail -1 /tmp/sheet.out`
  → `exit 0`, `1214`, `all passed` (Browse's pins, nine lazy pages, two chunk boundaries).
- [ ] **Step 6:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web npm run build -- --outDir /tmp/pdm-dist --emptyOutDir 2>&1 | grep -E 'Browse-|built in'`
  → `../tmp/pdm-dist/assets/Browse-<hash>.js   77.51 kB │ gzip: 22.90 kB` (64.52 kB before) and `✓ built in …`.
- [ ] **Step 7:** `git add frontend/src/sections/SfUpload.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): Products, Reps samples and Swatches tabs in the Salesforce upload"`

### Task 7: In the running app — look only (uploads are ON in this stack)

Do not press any button that makes a job or an upload (see the Rules). Close every dialog with *Cancel*.

- [ ] **Step 1:** Sign in as operator at http://localhost:5174, Browse → *Salesforce upload*, season F27. Expected:
  *Products · Reps samples · Swatches* above *Review · History · Edit log*; *Products* on. No "switched off" banner
  (uploads are on in this stack).
- [ ] **Step 2 (Products):** the batch card as before (*Upload IM*, *Process again*, *Downloads*); the table's Step 1
  pager counts the main products only (`1–100 of 2,904` for batch `2026-12-05_114341`, the same as the card's
  *Products* while there is no sample list). Open a column funnel: its values load. Do not press *Upload selected* or
  *Upload all*.
- [ ] **Step 3 (Reps samples):** the card *Reps samples* with the pill *Not yet*, the note "No sample list yet. …",
  the facts *Batch*, *Samples 0*, *Held 0*, *Edits 0*, no group table, *Upload sample list (.json)*, and *Upload samples*
  **disabled**, its tooltip "This batch has no reps samples: upload the sample list first". *Reps sample findings* lists
  only `DAFTAR_SAMPLE_BELUM_ADA` (one warning, with *List* and no *Show*; that batch's blocking codes,
  `PRODUK_GANDA_BEDA_NILAI` and `STATUS_KOSONG`, stay on *Products*). The table below has no tick boxes, no upload buttons, and
  "No rows match.".
- [ ] **Step 4 (Swatches):** "No batch yet" with *Upload IM swatch* (season F27-SWATCH; PDM's season picker still says
  F27). History: "No batch yet."
- [ ] **Step 5:** pick a season with no swatch settings (e.g. S27) in the section's picker. Expected on *Swatches*:
  "No swatch settings for S27 yet"; on *Products*: "No upload settings for S27 yet". Pick F27 again.
- [ ] **Step 6:** In a private window, *Continue as guest*, open `http://localhost:5174/#/browse?view=salesforce`.
  Expected: the style list, no tabs (as in D2).
- [ ] **Step 7: Nothing was sent or queued:**
  `docker compose exec -T db psql -U im_master -d im_master -Atc "select count(*) from im2sf_jobs"` → the `<N>` of
  Plan E1 Task 0 Step 4; `docker compose exec -T backend sh -c 'ls /app/data/im2sf/F27 | grep -c daftar_sample || true'` → `0`;
  `git status --short` → only the untracked files listed in Plan E1, Task 0.
- [ ] **Step 8:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `369 passed, 3 skipped, 1 warning in …`;
  `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `242`; `node frontend/test/sheet.test.mjs | tail -1` → `all passed`.
