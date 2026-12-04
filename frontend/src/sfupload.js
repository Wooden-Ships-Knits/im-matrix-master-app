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
