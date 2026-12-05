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
console.log('\n-- the review table --');
const colf = read('frontend/src/components/ColumnFilter.jsx');
is(/onOpen = null,/.test(colf) && /useEffect\(\(\) => \{ if \(open\) onOpen\?\.\(\); \}, \[open\]\);/.test(colf), true,
  'the column funnel says when it opens, for a table paged on the server');
const table = read('frontend/src/sections/SfReviewTable.jsx');
is(/onOpen=\{\(\) => loadValues\(col\)\}/.test(table), true, 'so a column’s values are asked for then');
is(/STEPS\.map\(\(s\) => \(/.test(table) && /onClick=\{\(\) => pickStep\(s\.id\)\}>\{s\.label\}<\/button>/.test(table),
  true, 'Step 1–4, one at a time');
is(/api\.sfRows\(season, batch\.id, \{ \.\.\.query, sort: sortParam\(sort\), page, size: SIZE \}\)/.test(table), true,
  'filtered, sorted and paged by the server');
is(/!SYSTEM_COLUMNS\.includes\(c\)/.test(table), true, 'without the columns Salesforce fills in');
is(['Select all filtered', 'Edited only', 'Search this step', 'Clear selection'].every((w) => table.includes(w)), true,
  'search, edited only, select all filtered');
is(/values=\{Object\.values\(PRODUCT_UPLOAD\)\}/.test(table)
  && /onChange=\{\(kept\) => setColumn\('UPLOAD', kept && kept\.map\(uploadWord\)\)\}/.test(table), true,
  'the UPLOAD column has its funnel too, in English');
is(/<span className="sfu-lock" title="Held: a blocking finding/.test(table), true,
  'a product with a blocking finding has a lock, not a box');
is(/const pageKeys = \[\.\.\.new Set\(items\.filter\(\(r\) => r\._key && !r\._held\)/.test(table), true,
  'and is never ticked with the page');
is(/disabled=\{!!blockedSelected\}/.test(table) && /disabled=\{!!blockedAll\}/.test(table), true,
  'both upload buttons are off by one rule');
is(/uploadBlocked\(\{ batch, uploadsEnabled, busy, part: 'selected', selected: selection\.size \}\)/.test(table)
  && /uploadBlocked\(\{ batch, uploadsEnabled, busy, part: 'main' \}\)/.test(table), true,
  'uploadBlocked, which says no first of all while uploads are off');
is(/Upload selected \(\{count\(selection\.size\)\}\)/.test(table) && />\s*Upload all\s*</.test(table), true,
  'Upload selected (n) and Upload all');
is(/onClick=\{\(\) => onUpload\('selected'\)\}/.test(table) && /onClick=\{\(\) => onUpload\('main'\)\}/.test(table),
  true, 'and they only ask: the section confirms and sends');
is(/api\.sfUpload/.test(table), false, 'the table never uploads by itself');
console.log('\n-- the product --');
const detail = read('frontend/src/sections/SfProductDetail.jsx');
is(/STEPS\.map\(\(s\) => api\.sfRows\(season, batch\.id, \{ step: s\.id, filters, size: 500 \}\)\)/.test(detail), true,
  'its Step 1–4 rows, one product’s');
is(/bomLines\(details\)/.test(detail) && /<h4>Prices<\/h4>/.test(detail), true, 'BOM 1–40 and its prices per pricebook');
is(/EDIT_FIELDS\.map\(\(f\) => \{/.test(detail), true, 'the edits of Release 1: price, status, name');
is(/step: f\.step, column: f\.column, key: productKey, value: drafts\[f\.field\], pricebook: null,/.test(detail), true,
  'saved to the batch through the cell each is made in');
is(/await api\.sfRevertEdit\(season, batch\.id, edit\.id\);/.test(detail) && /Revert to IM/.test(detail), true,
  'Revert to IM cancels one');
is(/const off = !!blocked \|\| noPrice \|\| saving === f\.field;/.test(detail), true,
  'nothing to edit where the batch may not be edited');
is(/showToast\(englishMessage\(err\.message\), 'error'\)/.test(detail), true, 'and a refusal is read in English');
console.log('\n-- the section --');
const section = read('frontend/src/sections/SfUpload.jsx');
// The hold, as the page keeps it (spec §6): off means off.
is((section.match(/api\.sfUpload\(/g) || []).length, 3,
  'three ways to upload: Upload all, Upload selected and (Release 2) Upload samples');
is((section.match(/run: \(\) => start\(\(\) => api\.sfUpload\(/g) || []).length, 2,
  'the first two only from the confirm dialog (Upload samples from its own, below)');
is(/const reason = uploadBlocked\(\{ batch, uploadsEnabled, busy, part, selected: selection\.size \}\);\n\s*if \(reason\) \{ showToast\(reason, 'error'\); return; \}/
  .test(section), true, 'which is not even offered while uploadBlocked says no');
is(/err\.code === 'uploads_off'\) \{[\s\S]{0,160}onUploadsOff\(\);\n\s*showToast\(UPLOADS_OFF, 'error'\);\n\s*\}/
  .test(section), true, 'a 403 uploads_off turns the page’s uploads off and is shown, never retried');
is(/me && !uploadsEnabled && \(\s*<div className="sfu-banner" role="note">/.test(section)
  && /<strong>\{UPLOADS_OFF\}<\/strong>/.test(section), true,
  'the banner says "Uploads to Salesforce are switched off" while they are');
is(/An upload cannot be undone: the old Salesforce values survive only in the upload log\./.test(section), true,
  'the confirm dialog says an upload cannot be undone');
is(/\{count\(r\.insert\)\} new, \{count\(r\.update\)\} changed/.test(section), true,
  'with what it would insert and update per object');
is(/err\.code === 'job_running'\) \{\n\s*showToast\(JOB_RUNNING, 'error'\);/.test(section), true,
  'a second job in the season: "Another job is running"');
is(/No upload settings for \{season\} yet/.test(section), true, 'a season without settings says so');
is(/const season = useSeason\(\);/.test(section) && /if \(e\.target\.value\) writeSeason\(e\.target\.value\);/.test(section),
  true, 'the season is PDM’s own, and picking one here picks it for the app');
is(/writeSeason\(''\)/.test(section), false, 'without ever unchoosing it');
is(/<SfSeason key=\{season\}/.test(section), true, 'another season starts from nothing');
is(/const TABS = \[\['review', 'Review'\], \['history', 'History'\], \['editlog', 'Edit log'\]\];/.test(section), true,
  'Review, History and Edit log');
is(/setInterval\(async \(\) => \{/.test(section) && /\}, POLL_MS\);/.test(section), true,
  'a running job is followed until it ends');
is(/saveBlob\(blob, savedName\(id, file\.name\)\)/.test(section), true, 'downloads are saved from a Blob');
console.log('\n-- the styles --');
const css = read('frontend/src/styles.css');
const sfuCss = css.slice(css.indexOf('/* ================= Salesforce upload (sections/Sf*.jsx)'));
is(sfuCss.length > 0 && css.includes('/* ================= Salesforce upload (sections/Sf*.jsx)'), true,
  'the section has its block of styles');
const used = new Set(sfScreens.flatMap((f) => [...read(`frontend/src/sections/${f}`)
  .matchAll(/className=\{?[`"]([^`"]+)[`"]/g)].flatMap((m) => m[1].split(/\s+/))
  .filter((c) => /^sfu-[a-z-]+$/.test(c))));
is([...used].filter((c) => !new RegExp(`\\.${c}\\b`).test(css)), [], 'every sfu- class the screens use is styled');
is(/\.sfu-line \{ display: block; \}/.test(sfuCss), true, 'the confirm dialog’s lines stay lines inside its <p>');
is(['.sfu-pill.ready', '.sfu-pill.done', '.sfu-pill.busy', '.sfu-pill.bad', '.sfu-pill.old']
  .every((p) => sfuCss.includes(p)), true, 'a pill colour for every status tone');
console.log('\n-- Browse: Styles · Salesforce upload --');
const browse = read('frontend/src/pages/Browse.jsx');
is(/import SfUpload from '\.\.\/sections\/SfUpload\.jsx';/.test(browse), true,
  'the section is part of Browse, not a page of its own');
is(/const view = !readOnly && params\.get\('view'\) === 'salesforce' \? 'salesforce' : 'styles';/.test(browse),
  true, '/#/browse?view=salesforce opens it — for an operator only');
const band = browse.slice(browse.indexOf('<div className="band-row">'), browse.indexOf('</header>'));
is(/\{!readOnly && \(\s*<div className="browse-views" role="tablist"/.test(band), true,
  'the tabs are in Browse’s header, and a guest has none');
is(['>Styles</button>', '>Salesforce upload</button>'].every((t) => band.includes(t)), true,
  'Styles and Salesforce upload');
is(/view === 'salesforce' \? <SfUpload seasons=\{meta\?\.seasons \|\| \[\]\} \/> : \(/.test(browse), true,
  'the Salesforce view replaces the style list, under the same header');
const app = read('frontend/src/App.jsx');
is([(app.match(/lazyPage\(\(\) => import\(/g) || []).length, (app.match(/<ChunkBoundary>/g) || []).length],
  [9, 2], 'still nine lazy pages and two chunk boundaries');

is(/\.browse-views \.card-title\.tab\.on \{ color: #fff; border-bottom-color: var\(--green-deep\); \}/
  .test(read('frontend/src/styles.css')), true, 'drawn light on the dark band, like the Matrix bar\u2019s tabs');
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
console.log('\n-- Release 2: the styles --');
const css2 = read('frontend/src/styles.css');
is(['.sfu-parts .card-title.tab', '.sfu-list-info', '.sfu-groups', '.sfu-pick-dialog', '.sfu-picks label']
  .every((rule) => css2.includes(`${rule} {`)), true, 'the three tabs, the samples’ card and the groups dialog are styled');
is(css2.indexOf('.sfu-picks {') > css2.indexOf('/* ================= Salesforce upload (sections/Sf*.jsx)')
  && css2.indexOf('.sfu-picks {') < css2.indexOf('/* ================= Browse: Styles · Salesforce upload'), true,
  'inside the section’s block of styles');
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
// (new sections go above this line)
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
