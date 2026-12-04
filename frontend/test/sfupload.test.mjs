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
// (new sections go above this line)
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
