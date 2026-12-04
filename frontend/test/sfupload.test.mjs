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
