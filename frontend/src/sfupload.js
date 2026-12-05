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

const JOB_KIND = {
  create: 'Upload IM', rebuild: 'Process again', retry_dry_run: 'Retry dry-run', sample_list: 'Upload sample list',
};
const UPLOAD_JOB = { main: 'Upload all', selected: 'Upload selected', sample: 'Upload samples' };
const JOB_PHASE = {
  sample_list: 'Storing the sample list',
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
  if (job.kind === 'upload') return UPLOAD_JOB[job.part] || 'Upload';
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
 * 'main' (Upload all), 'selected' (Upload selected, `selected` products
 * ticked) or 'sample' (Upload samples). Uploads switched off comes first and
 * overrides everything: the page never offers an upload the server would
 * refuse with uploads_off.
 */
export function uploadBlocked({ batch, uploadsEnabled, busy, part, selected = 0 }) {
  if (!uploadsEnabled || !batch || !batch.uploads_enabled) return UPLOADS_OFF;
  if (busy) return JOB_RUNNING;
  if (!batch.is_latest) return 'Only the newest batch can be uploaded';
  if (batch.wip) return 'Uploads are not open for this season yet (work in progress)';
  if (part === 'sample') {
    if (!batch.has_samples) return 'This batch has no reps samples: upload the sample list first';
    if (batch.can_upload_sample) return '';
    if (batch.sample?.status === 'ditahan') {
      return 'Held: every sample group has a sample whose product has a blocking finding';
    }
    return 'The reps samples cannot be uploaded now (see the card)';
  }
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
  [/^Upload terpilih ditahan: (.+)$/, (m) => `The selected upload is held: ${englishMessage(m[1])}`],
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
