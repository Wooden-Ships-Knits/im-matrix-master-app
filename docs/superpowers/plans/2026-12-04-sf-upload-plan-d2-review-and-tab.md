# Salesforce upload in PDM — Plan D2: the review table, the product, the section and the Browse tab

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Operators open *Salesforce upload* in Browse's header (`/#/browse?view=salesforce`) and get the season's
upload: the batch card, the findings, the Step 1–4 review table with server-side filters, sort and search, the
UPLOAD column, held products locked, a tick box per row with *Select all filtered*, *Upload selected (n)* and
*Upload all* (both off while uploads are switched off, with the banner saying so), the product detail with its
edits and *Revert to IM*, a confirm dialog before any upload, History and the Edit log. Guests see no tab.

**Architecture:** Spec `docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` §7, §8, §9, §11. **Requires
Plan D1** (`docs/superpowers/plans/2026-12-04-sf-upload-plan-d1-rules-and-batch.md`): `api.js`'s `/api/sf` client,
`sfupload.js`, the batch card, findings and History screens, and `frontend/test/sfupload.test.mjs`. The decisions
where the spec is open, and every route the page calls, are listed there. This plan adds the last three screens
(`SfReviewTable`, `SfProductDetail`, `SfUpload` — the section that holds the season, the jobs, the confirm dialog
and the downloads), their styles, and the tabs in `pages/Browse.jsx`; `ColumnFilter` gains an `onOpen` prop.

**Tech Stack:** React 18.3, react-router-dom 6.26 (HashRouter), lucide-react 0.383, Vite 5.4 + esbuild (the dev
`web` container, node:20-alpine), Node ≥ 18 on the Mac for the tests.

**Rules for every task**
- Local only: branch `feat/sf-upload`, commits stay local, **no push**. Plain commit messages, **no Co-Authored-By
  lines**.
- **No Salesforce writes** (spec D5). Uploads stay switched off (`IM2SF_UPLOADS_ENABLED` unset); nothing here touches
  `.env` or `backend/`. The page never sends an upload while they are off: both buttons are disabled by
  `uploadBlocked`, the request is made only from the confirm dialog, and a `403 uploads_off` is shown, never retried.
  Never press a button in the running app that would send one (Task 6 checks they are off).
- Frontend only, no new npm dependency, **no new lazy page**: `App.jsx` keeps nine `lazyPage(() => import(` and two
  `<ChunkBoundary>`; every pin of `frontend/test/sheet.test.mjs` stays green, Browse's checked strings included.
- Every request goes through `request()` in `api.js`, downloads included.
- English UI (D7), through `sfupload.js`.
- Only this checkout's containers (compose project `im-matrix-master-app`: `backend`, `web`, `db`); never the
  `im-matrix-master-app-release-plan` stack or any other worktree.
- Commands run from `/Users/webadmin/Dzawil/im-matrix-master-app`. Tests on the Mac: `node frontend/test/sfupload.test.mjs` and
  `node frontend/test/sheet.test.mjs`. Compiling in the dev `web` container:
  `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/<File>.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` for a screen Browse does not import yet, and
  `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web npm run build -- --outDir /tmp/pdm-dist --emptyOutDir` for the app (into the container's /tmp,
  so no `frontend/dist` appears in the working tree).
- New checks go into `frontend/test/sfupload.test.mjs` **above the line `// (new sections go above this line)`**.

## Files (D2)

| File | Responsibility |
|---|---|
| `frontend/src/components/ColumnFilter.jsx` (modify) | optional `onOpen`, called when the panel opens |
| `frontend/src/sections/SfReviewTable.jsx` (create) | the Step 1–4 table: funnels, sort, search, edited only, UPLOAD, locks, selection, *Select all filtered*, *Upload selected (n)*, *Upload all* |
| `frontend/src/sections/SfProductDetail.jsx` (create) | one product: Step 1–4, BOM 1–40, prices per pricebook, edits (price, status, name), *Revert to IM* |
| `frontend/src/sections/SfUpload.jsx` (create) | the section: season, uploads-off banner, no settings, tabs, the batch on screen, jobs followed, confirm dialogs, downloads |
| `frontend/src/styles.css` (modify) | the section's styles, and Browse's tabs on the dark band |
| `frontend/src/pages/Browse.jsx` (modify) | *Styles · Salesforce upload* in the header, operators only; `?view=salesforce` |
| `frontend/test/sfupload.test.mjs` (modify) | the checks of each task |

---

### Task 0: Plan D1 is in

- [ ] **Step 1:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `124`.
- [ ] **Step 2:** `git log --oneline -6 | cat` → the six commits of Plan D1, newest first, from
  `feat(sf-upload): History with every upload attempt, and the edit log` down to
  `feat(sf-upload): the /api/sf client; downloads as Blobs through request(), errors keep their code`.

### Task 1: The review table

**Files:** Modify `frontend/src/components/ColumnFilter.jsx`; Create `frontend/src/sections/SfReviewTable.jsx`;
Modify `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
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
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs`
  Expected: `FAIL  the column funnel says when it opens, for a table paged on the server`, then
  `Error: ENOENT: no such file or directory, open 'frontend/src/sections/SfReviewTable.jsx'` (exit 1).
- [ ] **Step 3: Implement the funnel's `onOpen`** — in `frontend/src/components/ColumnFilter.jsx` replace
```jsx
  contains = null,
  onContains,
}) {
```
  with
```jsx
  contains = null,
  onContains,
  // Called each time the panel opens. For a table paged on the server (the
  // Salesforce upload's), where the page cannot list a column's values
  // itself and asks for them only when somebody opens the funnel.
  onOpen = null,
}) {
```
  and replace
```jsx
  useLayoutEffect(() => { if (open) place(); }, [open]);
```
  with
```jsx
  useLayoutEffect(() => { if (open) place(); }, [open]);

  useEffect(() => { if (open) onOpen?.(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
```
- [ ] **Step 4: The table** — `frontend/src/sections/SfReviewTable.jsx`:
```jsx
import { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import ColumnFilter from '../components/ColumnFilter.jsx';
import {
  PRODUCT_UPLOAD, STEPS, SYSTEM_COLUMNS, count, englishMessage, filterParam, productUpload, show,
  sortParam, uploadBlocked, uploadTone, uploadWord, when,
} from '../sfupload.js';
import { Pager, Pill } from './SfParts.jsx';

const SIZE = 100;

/**
 * The review table: the batch's Step 1–4 rows with its edits applied, paged,
 * filtered and sorted on the server (it holds thousands of rows). A row
 * opens its product. The tick boxes choose products for Upload selected; a
 * product with a blocking finding has a lock instead, and Select all
 * filtered leaves those out.
 */
export default function SfReviewTable({
  season, batch, reloadKey, selection, onSelect, focus, onClearFocus, uploadsEnabled, busy,
  onOpen, onUpload,
}) {
  const showToast = useToast();
  const [step, setStep] = useState('step1');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [edited, setEdited] = useState(false);
  const [ticked, setTicked] = useState({});       // column -> the values kept
  const [sort, setSort] = useState(null);         // {column, dir}
  const [page, setPage] = useState(1);
  const [values, setValues] = useState({});       // column -> its values, as last asked
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Search as you type, after a pause: each keystroke is a server round trip.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  // Each step has its own columns, so its filters and sort start clean.
  const pickStep = (next) => {
    setStep(next);
    setTicked({});
    setSort(null);
    setValues({});
    setPage(1);
  };

  const filters = filterParam(ticked, focus);
  const query = { step, q: search, edited, filters };
  useEffect(() => setPage(1), [search, edited, filters]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    api.sfRows(season, batch.id, { ...query, sort: sortParam(sort), page, size: SIZE })
      .then((r) => { if (live) setData(r); })
      .catch((err) => { if (live) showToast(englishMessage(err.message), 'error'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [season, batch.id, step, search, edited, filters, sort, page, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadValues = (column) => {
    api.sfValues(season, batch.id, { ...query, column })
      .then((r) => setValues((was) => ({ ...was, [column]: r.values })))
      .catch((err) => showToast(englishMessage(err.message), 'error'));
  };

  const shown = useMemo(() => {
    const cols = (data?.columns || []).filter((c) => c !== 'UPLOAD' && !SYSTEM_COLUMNS.includes(c));
    return ['_collection', ...(cols.includes('NAME') ? ['NAME'] : []), ...cols.filter((c) => c !== 'NAME')];
  }, [data?.columns]);

  const selectable = batch.is_latest && !batch.wip;
  const items = data?.items || [];
  const pageKeys = [...new Set(items.filter((r) => r._key && !r._held).map((r) => r._key))];
  const pageAll = pageKeys.length > 0 && pageKeys.every((k) => selection.has(k));

  const tick = (keys, on) => onSelect((was) => {
    const next = new Set(was);
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)));
    return next;
  });

  async function selectAllFiltered() {
    try {
      const r = await api.sfKeys(season, batch.id, query);
      tick(r.keys, true);
      showToast(`${count(r.keys.length)} products selected`
        + `${r.held ? ` · ${count(r.held)} held ones left out` : ''}`);
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
    }
  }

  const setColumn = (column, kept) => setTicked((was) => {
    const next = { ...was };
    if (kept === null) delete next[column]; else next[column] = kept;
    return next;
  });
  const narrowed = Object.keys(ticked).length + (edited ? 1 : 0) + (search ? 1 : 0);
  const clearAll = () => { setTicked({}); setSort(null); setEdited(false); setQ(''); };

  const blockedSelected = uploadBlocked({ batch, uploadsEnabled, busy, part: 'selected', selected: selection.size });
  const blockedAll = uploadBlocked({ batch, uploadsEnabled, busy, part: 'main' });

  return (
    <section className="card sfu-review">
      <div className="sfu-steps" role="tablist" aria-label="Which step">
        {STEPS.map((s) => (
          <button key={s.id} type="button" role="tab" aria-selected={step === s.id}
            className={`card-title tab${step === s.id ? ' on' : ''}`}
            onClick={() => pickStep(s.id)}>{s.label}</button>
        ))}
      </div>

      <div className="sfu-toolbar">
        <input className="input sfu-search" type="search" value={q} placeholder="Search this step"
          aria-label="Search this step" onChange={(e) => setQ(e.target.value)} />
        <label className="chk-toggle">
          <input type="checkbox" checked={edited} onChange={(e) => setEdited(e.target.checked)} />
          Edited only
        </label>
        {(narrowed > 0 || sort) && (
          <button type="button" className="btn-chip ghost" onClick={clearAll}>
            Clear {narrowed > 0 ? `${narrowed} filter${narrowed === 1 ? '' : 's'}` : 'the sort'}
          </button>
        )}
        <span className="sfu-spacer" />
        {selectable && (
          <>
            <button type="button" className="btn-chip ghost" onClick={selectAllFiltered}
              disabled={loading || !data?.total}
              title="Every product these filters show, on every page; held ones are left out">
              Select all filtered
            </button>
            {selection.size > 0 && (
              <button type="button" className="btn-chip ghost" onClick={() => onSelect(new Set())}>
                Clear selection
              </button>
            )}
          </>
        )}
        <button type="button" className="btn btn-danger" disabled={!!blockedSelected}
          title={blockedSelected || undefined} onClick={() => onUpload('selected')}>
          Upload selected ({count(selection.size)})
        </button>
        <button type="button" className="btn btn-danger" disabled={!!blockedAll}
          title={blockedAll || undefined} onClick={() => onUpload('main')}>
          Upload all
        </button>
      </div>

      {focus && (
        <div className="sfu-focus">
          Showing the {count(focus.keys.length)} products with <code>{focus.label}</code>.
          <button type="button" className="sfu-link" onClick={onClearFocus}>Show all</button>
        </div>
      )}

      {!data && <div className="spinner" aria-label="Loading" />}
      {data && (
        <div className="sfu-scroll">
          <table className="sfu-table sfu-rows">
            <thead>
              <tr>
                <th className="sfu-pick">
                  {selectable && (
                    <input type="checkbox" checked={pageAll} disabled={!pageKeys.length}
                      aria-label="Select the products on this page"
                      onChange={(e) => tick(pageKeys, e.target.checked)} />
                  )}
                </th>
                <th>
                  {/* The engine's words on the server, English on screen:
                      ticks are translated on the way in and out. */}
                  <span className="colf-head">
                    <span>Upload</span>
                    <ColumnFilter
                      label="Upload"
                      values={Object.values(PRODUCT_UPLOAD)}
                      selected={ticked.UPLOAD ? ticked.UPLOAD.map(productUpload) : null}
                      onChange={(kept) => setColumn('UPLOAD', kept && kept.map(uploadWord))}
                      sort={sort?.column === 'UPLOAD' ? sort.dir : null}
                      onSort={(dir) => setSort(dir ? { column: 'UPLOAD', dir } : null)}
                    />
                  </span>
                </th>
                {shown.map((col) => (
                  <th key={col}>
                    <span className="colf-head">
                      <span>{col === '_collection' ? 'Collection' : col}</span>
                      <ColumnFilter
                        label={col === '_collection' ? 'Collection' : col}
                        values={values[col] || []}
                        selected={ticked[col] ?? null}
                        onChange={(kept) => setColumn(col, kept)}
                        sort={sort?.column === col ? sort.dir : null}
                        onSort={(dir) => setSort(dir ? { column: col, dir } : null)}
                        onOpen={() => loadValues(col)}
                      />
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={loading ? 'is-loading' : undefined}>
              {items.map((r, n) => (
                <tr key={`${r._collection}|${r._key}|${r._pricebook ?? ''}|${n}`}
                  className={selection.has(r._key) ? 'is-picked' : undefined}
                  onClick={() => { if (r._key) onOpen(r._key); }}>
                  <td className="sfu-pick" onClick={(e) => e.stopPropagation()}>
                    {r._key && r._held && (
                      <span className="sfu-lock" title="Held: a blocking finding. Fix it in the IM, then Process again.">
                        <Lock size={14} aria-label="Held" />
                      </span>
                    )}
                    {r._key && !r._held && selectable && (
                      <input type="checkbox" checked={selection.has(r._key)}
                        aria-label={`Select ${r.NAME || r._key}`}
                        onChange={(e) => tick([r._key], e.target.checked)} />
                    )}
                  </td>
                  <td>
                    <Pill tone={uploadTone(r.UPLOAD)}
                      title={r._upload ? `${r._upload.by || ''} · ${when(r._upload.at) || 'not finished'}` : undefined}>
                      {productUpload(r.UPLOAD)}
                    </Pill>
                  </td>
                  {shown.map((col) => {
                    const e = r._edits?.[col];
                    return (
                      <td key={col}
                        className={[data.kinds?.[col] === 'number' ? 'num' : '', e ? 'is-edited' : '']
                          .filter(Boolean).join(' ') || undefined}
                        title={e ? `Edited: IM ${show(e.im_value) || '—'} → ${show(e.value) || '—'}` : undefined}>
                        {show(r[col])}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!items.length && !loading && (
                <tr><td colSpan={shown.length + 2} className="muted">No rows match.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={data.page} size={data.size} total={data.total} onPage={setPage} />}
    </section>
  );
}
```
- [ ] **Step 5:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `138`. `node frontend/test/sheet.test.mjs | tail -1` →
  `all passed` (its three `ColumnFilter` pins).
- [ ] **Step 6:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfReviewTable.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled`.
- [ ] **Step 7:** `git add frontend/src/components/ColumnFilter.jsx frontend/src/sections/SfReviewTable.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the Step 1-4 review table with server-side funnels, selection and the upload buttons"`

### Task 2: The product detail

**Files:** Create `frontend/src/sections/SfProductDetail.jsx`; Modify `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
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
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs` → `Error: ENOENT: no such file or directory, open 'frontend/src/sections/SfProductDetail.jsx'` (exit 1).
- [ ] **Step 3: Implement** — `frontend/src/sections/SfProductDetail.jsx`:
```jsx
import { useEffect, useState } from 'react';
import { RotateCcw, Save, X } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import {
  EDIT_FIELDS, STATUSES, STEPS, SYSTEM_COLUMNS, bomLines, editBlocked, englishMessage, isBomColumn,
  productFilter, productUpload, show, uploadTone, when,
} from '../sfupload.js';
import { Pill } from './SfParts.jsx';

/**
 * One product of the batch: its Step 1–4 values, BOM 1–40, its prices per
 * pricebook, and the three edits of Release 1 — price, status and name.
 * An edit changes this batch's upload only (not the IM, not PDM's tables),
 * is logged, and Revert to IM takes it back.
 */
export default function SfProductDetail({ season, batch, productKey, onClose, onChanged }) {
  const showToast = useToast();
  const [rows, setRows] = useState(null);      // {step1: [...], step2, step3, step4}
  const [edits, setEdits] = useState([]);      // this product's edits
  const [drafts, setDrafts] = useState({});    // field -> what is being typed
  const [saving, setSaving] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    const filters = productFilter(productKey);
    Promise.all([
      ...STEPS.map((s) => api.sfRows(season, batch.id, { step: s.id, filters, size: 500 })),
      api.sfEdits(season, batch.id),
    ]).then(([s1, s2, s3, s4, e]) => {
      if (!live) return;
      setRows({ step1: s1.items, step2: s2.items, step3: s3.items, step4: s4.items });
      setEdits(e.edits.filter((x) => x.key === productKey));
    }).catch((err) => { if (live) showToast(englishMessage(err.message), 'error'); });
    return () => { live = false; };
  }, [season, batch.id, productKey, version]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [onClose]);

  const product = rows?.step1[0];
  const details = rows?.step4[0];
  const blocked = editBlocked(batch);
  const current = { price: rows?.step2[0]?.UnitPrice, status: product?.DESCRIPTION, name: product?.NAME };
  const editOf = (field) => edits.find((e) => e.field === field);

  function changed(message) {
    showToast(message);
    setVersion((v) => v + 1);
    onChanged();
  }

  async function save(f) {
    setSaving(f.field);
    try {
      const r = await api.sfSaveEdit(season, batch.id, {
        step: f.step, column: f.column, key: productKey, value: drafts[f.field], pricebook: null,
      });
      setDrafts((was) => { const next = { ...was }; delete next[f.field]; return next; });
      changed(r.edit ? `${f.label} saved for this batch` : `${f.label} is the IM value again`);
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
    } finally {
      setSaving('');
    }
  }

  async function revert(f, edit) {
    setSaving(f.field);
    try {
      await api.sfRevertEdit(season, batch.id, edit.id);
      changed(`${f.label}: back to the IM value`);
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
    } finally {
      setSaving('');
    }
  }

  const plain = (row) => Object.entries(row || {})
    .filter(([k, v]) => !k.startsWith('_') && k !== 'UPLOAD' && !SYSTEM_COLUMNS.includes(k)
      && !isBomColumn(k) && show(v) !== '');

  return (
    <div className="dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog sfu-detail" role="dialog" aria-modal="true" aria-label={`Product ${productKey}`}>
        <div className="sfu-detail-head">
          <div>
            <h3>{product?.NAME || productKey}</h3>
            <p className="muted">{productKey}{product?._collection ? ` · ${product._collection}` : ''}</p>
          </div>
          {product && <Pill tone={uploadTone(product.UPLOAD)}>{productUpload(product.UPLOAD)}</Pill>}
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button>
        </div>

        {!rows && <div className="spinner" aria-label="Loading" />}
        {rows && !product && <p className="sfu-error">This product is not in the batch any more.</p>}
        {product && (
          <>
            {product._held && (
              <p className="sfu-error">
                Held: this product has a blocking finding. Fix it in the IM, then Process again.
              </p>
            )}

            <h4>Edits for this batch</h4>
            <p className="muted">
              Saved to this batch's upload only — not the IM, not PDM's own tables — and logged.
              {blocked && ` ${blocked}.`}
            </p>
            <table className="sfu-kv sfu-edits">
              <thead>
                <tr><th scope="col">Field</th><th scope="col">Now</th><th scope="col">In the IM</th>
                  <th scope="col">Change to</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
              </thead>
              <tbody>
                {EDIT_FIELDS.map((f) => {
                  const edit = editOf(f.field);
                  const noPrice = f.field === 'price' && !rows.step2.length;
                  const draft = drafts[f.field];
                  const set = (value) => setDrafts((was) => ({ ...was, [f.field]: value }));
                  const off = !!blocked || noPrice || saving === f.field;
                  return (
                    <tr key={f.field}>
                      <th scope="row">{f.label}</th>
                      <td className={edit ? 'is-edited' : undefined}>{show(current[f.field]) || '—'}</td>
                      <td className="muted" title={edit ? `${edit.by} · ${when(edit.at)}` : undefined}>
                        {edit ? show(edit.im_value) || '—' : 'the same'}
                      </td>
                      <td>
                        {noPrice && <span className="muted">Not priced in this season</span>}
                        {!noPrice && f.field === 'status' && (
                          <select className="input" value={draft ?? show(current.status)} disabled={off}
                            aria-label="New status" onChange={(e) => set(e.target.value)}>
                            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                          </select>
                        )}
                        {!noPrice && f.field !== 'status' && (
                          <input className="input" value={draft ?? show(current[f.field])} disabled={off}
                            inputMode={f.field === 'price' ? 'decimal' : undefined}
                            maxLength={f.field === 'name' ? 80 : undefined}
                            aria-label={`New ${f.label.toLowerCase()}`}
                            onChange={(e) => set(e.target.value)} />
                        )}
                      </td>
                      <td className="sfu-edit-actions">
                        <button type="button" className="btn-chip" disabled={off || draft === undefined}
                          onClick={() => save(f)}>
                          <Save size={14} /> Save
                        </button>
                        {edit && (
                          <button type="button" className="btn-chip ghost" disabled={!!blocked || saving === f.field}
                            onClick={() => revert(f, edit)}>
                            <RotateCcw size={14} /> Revert to IM
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <h4>Prices</h4>
            {!rows.step2.length && !rows.step3.length && (
              <p className="muted">No prices: this product is not priced in this season (Steps 2 and 3 leave it out).</p>
            )}
            {(rows.step2.length > 0 || rows.step3.length > 0) && (
              <table className="sfu-kv">
                <tbody>
                  {rows.step2.map((r) => (
                    <tr key="standard"><th scope="row">Standard</th><td className="num">{show(r.UnitPrice)}</td></tr>
                  ))}
                  {rows.step3.map((r) => (
                    <tr key={r._pricebook}><th scope="row">{r._pricebook}</th><td className="num">{show(r.UnitPrice)}</td></tr>
                  ))}
                </tbody>
              </table>
            )}

            <h4>BOM</h4>
            {bomLines(details).length === 0 && <p className="muted">No BOM lines.</p>}
            {bomLines(details).length > 0 && (
              <table className="sfu-kv">
                <thead><tr><th scope="col">Slot</th><th scope="col">Item</th><th scope="col">Qty (kg; pieces for buttons and zips)</th></tr></thead>
                <tbody>
                  {bomLines(details).map((b) => (
                    <tr key={b.slot}><th scope="row">BOM {b.slot}</th><td>{b.item || '—'}</td><td className="num">{b.qty || '—'}</td></tr>
                  ))}
                </tbody>
              </table>
            )}

            <h4>Step 1 products</h4>
            <KeyValues pairs={plain(product)} />
            <h4>Step 4 product details</h4>
            {details ? <KeyValues pairs={plain(details)} /> : <p className="muted">No Step 4 row.</p>}
          </>
        )}
      </div>
    </div>
  );
}

function KeyValues({ pairs }) {
  return (
    <table className="sfu-kv">
      <tbody>
        {pairs.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{show(v)}</td></tr>)}
      </tbody>
    </table>
  );
}
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `145`.
- [ ] **Step 5:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfProductDetail.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled`.
- [ ] **Step 6:** `git add frontend/src/sections/SfProductDetail.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the product detail: Step 1-4, BOM, prices, edits and Revert to IM"`

### Task 3: The section

**Files:** Create `frontend/src/sections/SfUpload.jsx`; Modify `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
console.log('\n-- the section --');
const section = read('frontend/src/sections/SfUpload.jsx');
// The hold, as the page keeps it (spec §6): off means off.
is((section.match(/api\.sfUpload\(/g) || []).length, 2, 'two ways to upload, Upload all and Upload selected');
is((section.match(/run: \(\) => start\(\(\) => api\.sfUpload\(/g) || []).length, 2,
  'and both only from the confirm dialog');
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
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs` → `Error: ENOENT: no such file or directory, open 'frontend/src/sections/SfUpload.jsx'` (exit 1).
- [ ] **Step 3: Implement** — `frontend/src/sections/SfUpload.jsx`:
```jsx
import { useCallback, useEffect, useState } from 'react';
import { ShieldOff } from 'lucide-react';
import { api } from '../api.js';
import { ConfirmDialog, useToast } from '../components/ui.jsx';
import { useSeason, writeSeason } from '../season.js';
import {
  JOB_RUNNING, JOB_STATUS, POLL_MS, UPLOADS_OFF, count, dryRunTable, englishMessage, jobActive,
  jobLabel, saveBlob, savedName, uploadBlocked,
} from '../sfupload.js';
import SfBatchCard from './SfBatchCard.jsx';
import SfFindings from './SfFindings.jsx';
import SfReviewTable from './SfReviewTable.jsx';
import SfProductDetail from './SfProductDetail.jsx';
import SfHistory, { SfEditLog } from './SfHistory.jsx';

/**
 * Browse → Salesforce upload: the IM-to-Salesforce upload of the season
 * (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §7).
 *
 * Operators only — Browse does not show the tab to a guest, and every
 * /api/sf call refuses one. The season is PDM's own: picking one here picks
 * it for the whole app, as Browse's own picker does. A season works here
 * only once it has upload settings (backend/seasons/<SEASON>.json).
 *
 * Nothing on this page writes to Salesforce while uploads are switched off
 * (spec §6): both upload buttons stay off, and the one request that could
 * (POST …/upload) is refused by the server with uploads_off anyway, which
 * the page then shows rather than retries.
 */
export default function SfUpload({ seasons = [] }) {
  const season = useSeason();
  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState('');

  useEffect(() => {
    api.sfMe().then(setMe).catch((err) => setMeError(err.message));
  }, []);

  const settings = me?.seasons.find((s) => s.season === season);
  const uploadsEnabled = !!me?.uploads_enabled;

  return (
    <main className="page sfu">
      <section className="card card-pad sfu-head">
        <h2 className="card-title">Salesforce upload</h2>
        <label className="sfu-season">
          <span>Season</span>
          {/* The app's season, not a copy: picking one here moves the whole
              app to it, like the picker on the Styles view. */}
          <select className="input" value={season}
            onChange={(e) => { if (e.target.value) writeSeason(e.target.value); }}>
            {!season && <option value="">Choose a season</option>}
            {seasons.map((s) => <option key={s.code} value={s.code}>{s.code}</option>)}
          </select>
        </label>
      </section>

      {me && !uploadsEnabled && (
        <div className="sfu-banner" role="note">
          <ShieldOff size={20} aria-hidden="true" />
          <div>
            <strong>{UPLOADS_OFF}</strong>
            <span>
              Batches can still be built, dry-run against Salesforce (read only), reviewed
              and edited. Upload selected and Upload all stay off until uploads are switched on.
            </span>
          </div>
        </div>
      )}

      {meError && <p className="sfu-error">{meError}</p>}
      {!me && !meError && <div className="spinner" aria-label="Loading" />}
      {me && !season && (
        <p className="result-count">No season chosen. Pick the season to upload above.</p>
      )}
      {me && season && !settings && (
        <section className="card card-pad sfu-card">
          <h3 className="sfu-card-title">No upload settings for {season} yet</h3>
          <p className="muted">
            The upload reads each season's settings (pricebooks, families, BOM slots) from
            its own file, and {season} has none.
            {me.seasons.length > 0 && ` Seasons with settings: ${me.seasons.map((s) => s.season).join(', ')}.`}
          </p>
        </section>
      )}
      {settings?.error && <p className="sfu-error">{settings.error}</p>}
      {settings && !settings.error && (
        // Keyed on the season: another season starts from nothing — no
        // batch, selection or open product carried across.
        <SfSeason key={season} season={season} uploadsEnabled={uploadsEnabled}
          onUploadsOff={() => setMe((was) => ({ ...was, uploads_enabled: false }))} />
      )}
    </main>
  );
}

const TABS = [['review', 'Review'], ['history', 'History'], ['editlog', 'Edit log']];

function SfSeason({ season, uploadsEnabled, onUploadsOff }) {
  const showToast = useToast();
  const [tab, setTab] = useState('review');
  const [batchId, setBatchId] = useState(null);       // null: the newest batch
  const [batch, setBatch] = useState(undefined);      // undefined: loading; null: no batch yet
  const [batchError, setBatchError] = useState('');
  const [job, setJob] = useState(null);               // the season's last job seen here
  const [mine, setMine] = useState(false);            // started from this page
  const [reloadKey, setReloadKey] = useState(0);
  const [selection, setSelection] = useState(() => new Set());
  const [focus, setFocus] = useState(null);           // {label, keys}: a finding's products
  const [openKey, setOpenKey] = useState(null);       // the product whose detail is open
  const [ask, setAsk] = useState(null);               // the confirm dialog
  const busy = jobActive(job);
  const reload = () => setReloadKey((k) => k + 1);

  const loadBatch = useCallback(async () => {
    try {
      setBatch(await api.sfBatch(season, batchId));
      setBatchError('');
    } catch (err) {
      setBatch(null);
      // No batch at all is a state of the season, not an error.
      setBatchError(err.status === 404 && !batchId ? '' : englishMessage(err.message));
    }
  }, [season, batchId]);

  useEffect(() => { loadBatch(); }, [loadBatch, reloadKey]);

  // Another batch on screen: nothing ticked, focused or open carries over.
  useEffect(() => {
    setSelection(new Set());
    setFocus(null);
    setOpenKey(null);
  }, [batch?.id]);

  // A job may already be running — started in another tab, or before a reload.
  const findActive = useCallback(() => {
    api.sfJobs(season)
      .then((r) => { if (r.active) { setJob(r.active); setMine(false); } })
      .catch(() => {});
  }, [season]);
  useEffect(findActive, [findActive]);

  // Follow a queued or running job until it ends.
  useEffect(() => {
    if (!busy) return undefined;
    let gone = false;
    const timer = setInterval(async () => {
      let next;
      try { next = await api.sfJob(job.id); } catch { return; }   // a blip: ask again next time
      if (gone) return;
      setJob(next);
      if (!jobActive(next)) ended(next);
    }, POLL_MS);
    return () => { gone = true; clearInterval(timer); };
  }, [busy, job?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function ended(next) {
    const what = jobLabel(next);
    if (next.status === 'done') showToast(`${what}: done`);
    else showToast(`${what}: ${englishMessage(next.error) || JOB_STATUS[next.status]}`, 'error');
    // A new batch is the newest one, and that is the one to look at.
    if (next.kind === 'create' || next.kind === 'rebuild') { setBatchId(null); setTab('review'); }
    if (next.kind === 'upload') setSelection(new Set());
    reload();
  }

  async function start(run) {
    try {
      const { job: queued } = await run();
      setJob(queued);
      setMine(true);
    } catch (err) {
      if (err.code === 'job_running') {
        showToast(JOB_RUNNING, 'error');
        findActive();
      } else if (err.code === 'uploads_off') {
        // The server's word is final: show it, never try again.
        onUploadsOff();
        showToast(UPLOADS_OFF, 'error');
      } else {
        showToast(englishMessage(err.message), 'error');
      }
    }
  }

  async function download(id, file) {
    try {
      const blob = file.edits ? await api.sfEditsXlsx(season, id) : await api.sfFile(season, id, file.name);
      saveBlob(blob, savedName(id, file.name));
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
    }
  }

  const askUploadIm = (file) => setAsk({
    title: 'Make a new batch from this IM?',
    message: `${file.name} is checked, built into the Step 1–4 tables and dry-run against `
      + `Salesforce (read only).${batch ? ' Edits in the current batch do not carry over to the new one.' : ''}`,
    label: 'Upload IM',
    run: () => start(() => api.sfUploadIm(season, file)),
  });

  const askProcessAgain = () => setAsk({
    title: 'Process the IM again?',
    message: 'A new batch is built from the IM of the newest batch and dry-run again (read only). '
      + 'Edits in the current batch do not carry over to the new one.',
    label: 'Process again',
    run: () => start(() => api.sfRebuild(season)),
  });

  async function askUpload(part) {
    // The buttons are already off when this says no; asked again because
    // the dialog is the last step before the request.
    const reason = uploadBlocked({ batch, uploadsEnabled, busy, part, selected: selection.size });
    if (reason) { showToast(reason, 'error'); return; }
    const target = batch.target === 'production' ? 'Production' : 'Sandbox';
    const undo = 'An upload cannot be undone: the old Salesforce values survive only in the upload log.';
    if (part === 'main') {
      setAsk({
        title: `Upload all to Salesforce ${target}?`,
        danger: true,
        label: 'Yes, upload all',
        message: (
          <>
            {dryRunTable(batch.dry_run_steps).map((r) => (
              <span key={r.id} className="sfu-line">
                {r.object}: {count(r.insert)} new, {count(r.update)} changed
              </span>
            ))}
            {batch.edits > 0 && <span className="sfu-line">{count(batch.edits)} edits of this batch go with them.</span>}
            <span className="sfu-line sfu-undo">{undo}</span>
          </>
        ),
        run: () => start(() => api.sfUpload(season, batch.id, 'main')),
      });
      return;
    }
    const keys = [...selection];
    let preview;
    try {
      preview = await api.sfSelectedPreview(season, batch.id, keys);
    } catch (err) {
      showToast(englishMessage(err.message), 'error');
      return;
    }
    if (preview.held || preview.unknown) {
      showToast(`${count(preview.held + preview.unknown)} of the selected products cannot go `
        + '(a blocking finding, or not in this batch): untick them first', 'error');
      return;
    }
    setAsk({
      title: `Upload ${count(preview.total)} selected products to Salesforce ${target}?`,
      danger: true,
      label: `Yes, upload ${count(preview.total)}`,
      message: (
        <>
          <span className="sfu-line">
            Products: {count(preview.insert)} new, {count(preview.update)} changed
            {preview.uploaded > 0 && ` (${count(preview.uploaded)} were uploaded before)`}.
          </span>
          <span className="sfu-line">
            Their standard prices, pricebook prices and product details go with them
            {preview.edits > 0 && `, with the edits of ${count(preview.edits)} of them`}.
          </span>
          <span className="sfu-line sfu-undo">{undo}</span>
        </>
      ),
      run: () => start(() => api.sfUpload(season, batch.id, 'selected', keys)),
    });
  }

  async function confirmAsk() {
    const { run } = ask;
    setAsk(null);
    await run();
  }

  return (
    <>
      <div className="sfu-tabs" role="tablist" aria-label="Salesforce upload">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id}
            className={`card-title tab${tab === id ? ' on' : ''}`}
            onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>

      {tab === 'review' && (
        <>
          {batch === undefined && <div className="spinner" aria-label="Loading" />}
          {batchError && <p className="sfu-error">{batchError}</p>}
          {batch !== undefined && !batchError && (
            <SfBatchCard batch={batch} job={job} mine={mine}
              onUploadIm={askUploadIm} onProcessAgain={askProcessAgain}
              onRetryDryRun={() => start(() => api.sfRetryDryRun(season, batch.id))}
              onDownload={download} onOpenNewest={() => setBatchId(null)} />
          )}
          {batch && (
            <SfFindings season={season} batch={batch} reloadKey={reloadKey}
              focus={focus} onFocus={setFocus} />
          )}
          {batch && (
            <SfReviewTable season={season} batch={batch} reloadKey={reloadKey}
              selection={selection} onSelect={setSelection}
              focus={focus} onClearFocus={() => setFocus(null)}
              uploadsEnabled={uploadsEnabled} busy={busy}
              onOpen={setOpenKey} onUpload={askUpload} />
          )}
        </>
      )}
      {tab === 'history' && (
        <SfHistory season={season} reloadKey={reloadKey} openId={batch?.id} onDownload={download}
          onOpen={(id) => { setBatchId(id); setTab('review'); }} />
      )}
      {tab === 'editlog' && (
        <SfEditLog season={season} batchId={batch?.id} reloadKey={reloadKey} onDownload={download} />
      )}

      {openKey && batch && (
        <SfProductDetail season={season} batch={batch} productKey={openKey}
          onClose={() => setOpenKey(null)} onChanged={reload} />
      )}

      <ConfirmDialog
        open={!!ask}
        danger={!!ask?.danger}
        title={ask?.title || ''}
        message={ask?.message || ''}
        confirmLabel={ask?.label}
        onConfirm={confirmAsk}
        onCancel={() => setAsk(null)}
      />
    </>
  );
}
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `160`.
- [ ] **Step 5:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web ./node_modules/.bin/esbuild src/sections/SfUpload.jsx --bundle --jsx=automatic --loader:.js=jsx --outdir=/tmp/esbuild-check --log-level=warning && echo compiled` → `compiled` (this compiles every screen of the section).
- [ ] **Step 6:** `git add frontend/src/sections/SfUpload.jsx frontend/test/sfupload.test.mjs && git commit -m "feat(sf-upload): the section: season, uploads-off banner, jobs followed, confirm before upload"`

### Task 4: The styles

**Files:** Modify `frontend/src/styles.css` (append), `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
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
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs` → four `FAIL` lines (`the section has its block of styles`,
  `every sfu- class the screens use is styled`, `the confirm dialog’s lines stay lines inside its <p>`,
  `a pill colour for every status tone`) and `4 FAILED` (exit 1).
- [ ] **Step 3: Implement** — append to the end of `frontend/src/styles.css`, after one blank line:
```css
/* ================= Salesforce upload (sections/Sf*.jsx) =================
   Spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §7.
   Built from the tokens like every other screen, so it follows the season. */
.sfu { display: flex; flex-direction: column; gap: 16px; }
.sfu .card-title { margin: 0; }
.sfu-head { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
.sfu-season { display: inline-flex; align-items: center; gap: 10px; margin-left: auto; font-weight: 600; }
.sfu-season .input { width: auto; min-width: 120px; }
.sfu-tabs, .sfu-steps {
  display: flex; gap: 22px; flex-wrap: wrap;
  border-bottom: 1px solid var(--border);
}
.sfu-steps { padding: 14px 18px 0; gap: 18px; }
.sfu-steps .card-title.tab { font-size: 0.95rem; }

.sfu-banner {
  display: flex; gap: 12px; align-items: flex-start;
  padding: 14px 18px; border-radius: var(--radius);
  background: var(--danger-soft); color: var(--danger);
  border: 1px solid #EAD4D1;
}
.sfu-banner div { display: flex; flex-direction: column; gap: 3px; }
.sfu-banner span { color: var(--text); font-size: 0.92rem; }

.sfu-error {
  margin: 10px 0 0; padding: 10px 14px; border-radius: var(--radius-sm);
  background: var(--danger-soft); color: var(--danger); font-size: 0.92rem;
}
.sfu-note {
  margin: 10px 0 0; padding: 10px 14px; border-radius: var(--radius-sm);
  background: var(--inset); font-size: 0.92rem;
}
.sfu-note summary { cursor: pointer; font-weight: 600; }
.sfu-note ul { margin: 8px 0 0; padding-left: 18px; }
.sfu-warn { margin: 6px 0 0; color: var(--danger); font-weight: 700; font-size: 0.88rem; }
.sfu-bad { color: var(--danger); }

.sfu-card-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.sfu-card-title { margin: 0; font-family: var(--display); font-weight: 600; font-size: 1.25rem; }
.sfu-target {
  font-size: 0.7rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
  padding: 3px 8px; border-radius: 6px; border: 1px solid var(--border-strong); color: var(--muted);
}
.sfu-target.production { border-color: var(--danger); color: var(--danger); }

.sfu-pill {
  display: inline-block; white-space: nowrap;
  font-size: 0.7rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase;
  padding: 3px 8px; border-radius: 6px;
  background: var(--tile); color: var(--primary);
}
.sfu-pill.ready { background: #E3EDE5; color: var(--green-deep); }
.sfu-pill.done  { background: var(--success); color: #fff; }
.sfu-pill.busy  { background: #F3E7D3; color: #8A6320; }
.sfu-pill.warn  { background: #F3E7D3; color: #8A6320; }
.sfu-pill.bad   { background: var(--danger-soft); color: var(--danger); }
.sfu-pill.old   { background: var(--inset); color: var(--muted); }

.sfu-facts { display: flex; flex-wrap: wrap; gap: 8px 28px; margin: 14px 0 0; }
.sfu-facts div { display: flex; flex-direction: column; }
.sfu-facts dt {
  font-size: 0.72rem; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; color: var(--muted);
}
.sfu-facts dd { margin: 2px 0 0; font-weight: 600; }

.sfu-dry { margin-top: 14px; border-collapse: collapse; font-size: 0.92rem; min-width: 420px; }
.sfu-dry caption { text-align: left; font-weight: 700; padding-bottom: 6px; }
.sfu-dry th, .sfu-dry td { padding: 5px 14px 5px 0; border-bottom: 1px solid var(--inset); text-align: right; }
.sfu-dry th[scope="row"], .sfu-dry thead th:first-child { text-align: left; }
.sfu-dry thead th { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
.sfu-dry td { font-variant-numeric: tabular-nums; }

.sfu-attempt { margin: 10px 0 0; font-size: 0.9rem; }
.sfu-attempt.bad { color: var(--danger); }

.sfu-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 16px; }
.sfu-downloads { position: relative; }
.sfu-downloads summary { list-style: none; cursor: pointer; }
.sfu-downloads summary::-webkit-details-marker { display: none; }
.sfu-downloads-list {
  position: absolute; z-index: 30; top: calc(100% + 6px); left: 0;
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
  min-width: 300px; max-height: 360px; overflow-y: auto;
  padding: 8px; background: var(--card); border: 1px solid var(--border);
  border-radius: var(--radius-sm); box-shadow: var(--shadow-lift);
}
.sfu-link {
  background: none; border: 0; padding: 4px 6px; font: inherit; font-weight: 600;
  color: var(--green-deep); cursor: pointer; text-align: left; border-radius: 6px;
}
.sfu-link:hover { text-decoration: underline; }

.sfu-job { margin-top: 14px; display: flex; flex-direction: column; gap: 6px; font-size: 0.92rem; }
.sfu-job-other { color: var(--muted); }
.sfu-progress {
  width: 100%; max-width: 520px; height: 8px; border: 0; border-radius: 999px; overflow: hidden;
  background: var(--inset); accent-color: var(--green-deep);
}
.sfu-progress::-webkit-progress-bar { background: var(--inset); }
.sfu-progress::-webkit-progress-value { background: var(--green-deep); }
.sfu-progress::-moz-progress-bar { background: var(--green-deep); }

.sfu-findings h4 { margin: 14px 0 2px; font-size: 1rem; }
.sfu-findings .muted { margin: 0; font-size: 0.88rem; }
.sfu-group { border-left: 3px solid var(--border-strong); padding-left: 12px; margin-top: 12px; }
.sfu-group.bad { border-left-color: var(--danger); }
.sfu-group.warn { border-left-color: #C9A45C; }
.sfu-codes { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.sfu-code-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sfu-code { font-size: 0.8rem; font-weight: 700; background: var(--inset); padding: 2px 6px; border-radius: 5px; }
.sfu-count { font-weight: 800; font-variant-numeric: tabular-nums; min-width: 2.5em; }
.sfu-code-text { flex: 1 1 260px; font-size: 0.92rem; }
.sfu-code-actions { display: inline-flex; gap: 6px; }
.btn-chip.ghost.on { border-color: var(--green-deep); color: var(--green-deep); }
.sfu-list { margin: 8px 0 4px; }

.sfu-review { padding: 0; overflow: hidden; }
.sfu-toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 14px 18px; }
.sfu-toolbar .chk-toggle { padding-bottom: 0; }
.sfu-search { width: 240px; }
.sfu-select { width: auto; }
.sfu-spacer { flex: 1; }
.sfu-focus {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  margin: 0 18px 12px; padding: 8px 12px; border-radius: var(--radius-sm);
  background: rgba(var(--accent-rgb), 0.08); font-size: 0.92rem;
}

.sfu-scroll { overflow-x: auto; }
.sfu-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
.sfu-table th {
  position: sticky; top: 0; z-index: 2;
  background: var(--green-deep); color: #fff; text-align: left; white-space: nowrap;
  font-size: 0.74rem; font-weight: 800; letter-spacing: 0.04em; padding: 8px 10px;
}
.sfu-table th .colf-btn { color: rgba(255, 255, 255, 0.8); }
.sfu-table td { padding: 7px 10px; border-top: 1px solid var(--border); white-space: nowrap; vertical-align: top; }
.sfu-table td.num { text-align: right; font-variant-numeric: tabular-nums; }
.sfu-table .sfu-wrap { white-space: normal; min-width: 280px; }
.sfu-rows tbody tr { cursor: pointer; }
.sfu-rows tbody tr:hover td { background: var(--inset); }
.sfu-table tr.is-picked td { background: rgba(var(--accent-rgb), 0.07); }
.sfu-table td.is-edited, .sfu-kv td.is-edited { background: #FFF4C9; font-weight: 600; }
.sfu-table tbody.is-loading { opacity: 0.5; }
.sfu-pick { width: 34px; text-align: center; }
.sfu-lock { color: var(--danger); display: inline-flex; }
.sfu-attempts { list-style: none; margin: 0; padding: 0; }
.sfu-pager {
  display: flex; align-items: center; justify-content: flex-end; gap: 10px;
  padding: 10px 18px; font-size: 0.88rem; font-variant-numeric: tabular-nums;
}
.sfu-pager .icon-btn { width: 34px; height: 34px; }

.sfu-detail { max-width: 860px; max-height: calc(100vh - 48px); overflow-y: auto; }
.sfu-detail-head { display: flex; align-items: flex-start; gap: 12px; }
.sfu-detail-head > div { flex: 1; }
.sfu-detail-head p { margin: 2px 0 0; }
.sfu-detail h4 { margin: 20px 0 6px; font-size: 1rem; }
.sfu-detail .muted { margin: 0 0 6px; font-size: 0.9rem; }
.sfu-kv { border-collapse: collapse; font-size: 0.88rem; width: 100%; }
.sfu-kv th, .sfu-kv td { padding: 5px 10px 5px 0; border-bottom: 1px solid var(--inset); text-align: left; }
.sfu-kv th[scope="row"] { width: 34%; color: var(--muted); font-weight: 600; }
.sfu-kv thead th { font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
.sfu-kv td.num { text-align: right; font-variant-numeric: tabular-nums; }
.sfu-edits th[scope="row"] { width: auto; }
.sfu-edits .input { min-width: 160px; }
.sfu-edit-actions { white-space: nowrap; }
.sfu-edit-actions .btn-chip { min-height: 32px; padding: 5px 12px; font-size: 0.85rem; }

/* The confirm dialog's lines: ConfirmDialog puts its message in a <p>, so
   each line is a span that behaves as a block. */
.sfu-line { display: block; }
.sfu-undo { margin-top: 10px; color: var(--danger); font-weight: 600; }
```
- [ ] **Step 4:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `164`. `node frontend/test/sheet.test.mjs | tail -1` → `all passed`.
- [ ] **Step 5:** `git add frontend/src/styles.css frontend/test/sfupload.test.mjs && git commit -m "style(sf-upload): the Salesforce upload's styles, from PDM's tokens"`

### Task 5: The tabs in Browse

**Files:** Modify `frontend/src/pages/Browse.jsx`, `frontend/src/styles.css` (append), `frontend/test/sfupload.test.mjs`.

- [ ] **Step 1: Failing test** — insert above `// (new sections go above this line)`:
```js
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
```
- [ ] **Step 2:** `node frontend/test/sfupload.test.mjs` → six `FAIL` lines (`the section is part of Browse, not a page of its own` …
  `drawn light on the dark band, like the Matrix bar’s tabs`) and `6 FAILED`; `still nine lazy pages and two chunk
  boundaries` passes (exit 1).
- [ ] **Step 3: Implement** — six changes in `frontend/src/pages/Browse.jsx`. Every line `sheet.test.mjs` checks in
  it stays as it is; the style list is wrapped, not re-indented.
  - the router import: replace
```jsx
import { Link, useNavigate } from 'react-router-dom';
```
    with
```jsx
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
```
  - the section's import, after SignOut's: replace
```jsx
import SignOut from '../components/SignOut.jsx';
```
    with
```jsx
import SignOut from '../components/SignOut.jsx';
import SfUpload from '../sections/SfUpload.jsx';
```
  - the view, at the top of `Browse`: replace
```jsx
  const navigate = useNavigate();
  const showToast = useToast();
```
    with
```jsx
  const navigate = useNavigate();
  const showToast = useToast();

  // Two views under one header: the style list, and the Salesforce upload
  // (spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md §7).
  // In the address (/#/browse?view=salesforce) so a reload stays put. A
  // guest never gets the second one: no tab, and the address alone does
  // not open it — the API would refuse every call anyway.
  const [params, setParams] = useSearchParams();
  const view = !readOnly && params.get('view') === 'salesforce' ? 'salesforce' : 'styles';
  const showView = (next) => setParams(next === 'salesforce' ? { view: 'salesforce' } : {}, { replace: true });
```
  - the tabs, in the band, before the guest's label: replace
```jsx
          {readOnly && <span className="band-guest">Viewing as guest</span>}
```
    with
```jsx
          {!readOnly && (
            <div className="browse-views" role="tablist" aria-label="What to browse">
              <button type="button" role="tab" aria-selected={view === 'styles'}
                className={`card-title tab${view === 'styles' ? ' on' : ''}`}
                onClick={() => showView('styles')}>Styles</button>
              <button type="button" role="tab" aria-selected={view === 'salesforce'}
                className={`card-title tab${view === 'salesforce' ? ' on' : ''}`}
                onClick={() => showView('salesforce')}>Salesforce upload</button>
            </div>
          )}
          {readOnly && <span className="band-guest">Viewing as guest</span>}
```
  - the style list becomes one of two views: open the condition before its `<main>`: replace
```jsx
      <main className="page">
        {/* -------- Query panel -------- */}
```
    with
```jsx
      {view === 'salesforce' ? <SfUpload seasons={meta?.seasons || []} /> : (
      <main className="page">
        {/* -------- Query panel -------- */}
```
  - and close it after `</main>`: replace
```jsx
        ))}
      </main>

      <ConfirmDialog
```
    with
```jsx
        ))}
      </main>
      )}

      <ConfirmDialog
```
- [ ] **Step 4:** append to the end of `frontend/src/styles.css`, after one blank line:
```css
/* ================= Browse: Styles · Salesforce upload =================
   The two views of Browse, in the band. The band is dark, so the tabs wear
   the Matrix bar's light-on-dark (.mx-bar .card-title.tab) rather than the
   page's dark-on-light. */
.browse-views { display: flex; gap: 15px; align-items: center; }
.browse-views .card-title.tab {
  font-size: 0.92rem; padding-bottom: 3px;
  color: rgba(240, 243, 238, 0.58);
}
.browse-views .card-title.tab:hover { color: #fff; }
.browse-views .card-title.tab.on { color: #fff; border-bottom-color: var(--green-deep); }
```
- [ ] **Step 5:** `node frontend/test/sfupload.test.mjs` → `all passed`; `node frontend/test/sfupload.test.mjs | grep -c '^ok'` → `171`.
- [ ] **Step 6:** `node frontend/test/sheet.test.mjs > /tmp/sheet.out; echo "exit $?"; grep -c '^ok' /tmp/sheet.out; tail -1 /tmp/sheet.out`
  → `exit 0`, `1214`, `all passed` (nine lazy pages, two chunk boundaries, Browse's band and season pins).
- [ ] **Step 7:** `docker compose -f docker-compose.yml -f docker-compose.dev.yml exec -T web npm run build -- --outDir /tmp/pdm-dist --emptyOutDir 2>&1 | grep -E 'Browse-|built in'`
  → `…/assets/Browse-….js   64.51 kB │ gzip: 19.90 kB` (about; it was 6.43 kB) and `✓ built in …`.
- [ ] **Step 8:** `git add frontend/src/pages/Browse.jsx frontend/src/styles.css frontend/test/sfupload.test.mjs && git commit -m "feat(browse): Styles and Salesforce upload tabs, operators only"`

### Task 6: In the running app, with uploads off

The dev server (`web`, http://localhost:5174) reloads on its own. Look, do not send: no *Upload all* or *Upload
selected* click, and no edit saved unless the user asks for one (an edit changes the batch's upload and its log).

- [ ] **Step 1:** Sign in as operator at http://localhost:5174 and open Browse. Expected: the band shows *Styles* (on)
  and *Salesforce upload*; the style list is as before.
- [ ] **Step 2:** Click *Salesforce upload*. Expected: the address becomes `/#/browse?view=salesforce`; a red
  banner "Uploads to Salesforce are switched off"; the *Season* picker shows the app's season. A reload stays here.
- [ ] **Step 3:** Pick a season with no `backend/seasons/<SEASON>.json` (e.g. `S27`) in the section's picker.
  Expected: "No upload settings for S27 yet", "Seasons with settings: F27, F27-SWATCH." Pick `F27` again.
- [ ] **Step 4:** On F27, *Review*. Without a batch: "No batch yet" and *Upload IM* (do not press it unless the user
  wants a batch: it builds one and dry-runs it against production, read only). With a batch: the card (status pill,
  created, source and IM, products, edits, the dry-run table), *Findings* if any, and the table. Hover *Upload all*
  and *Upload selected (0)*: both disabled, tooltip "Uploads to Salesforce are switched off".
- [ ] **Step 5 (with a batch):** switch Step 1–4; open a column's funnel (its values load), tick one value, then
  *Clear …*; tick two rows (*Upload selected (2)* stays disabled); press *Show* on a finding (the table narrows,
  *Show all* undoes it); click a row (the product opens: edits, prices, BOM, Step 1 and Step 4; Escape closes it);
  *Downloads* → *Validation report* saves `<batch id> laporan_validasi.xlsx`.
- [ ] **Step 6:** *History* lists the batches (with *Open*), *Edit log* lists the edits; *Download xlsx* is off on
  *All batches*.
- [ ] **Step 7:** In a private window, *Continue as guest*, then open `http://localhost:5174/#/browse?view=salesforce`.
  Expected: the style list, "Viewing as guest", no tabs.
- [ ] **Step 8:** Nothing was sent to Salesforce:
  `docker compose exec -T db psql -U im_master -d im_master -c "select kind, status, count(*) from im2sf_jobs group by 1, 2 order by 1, 2"`
  → no row with kind `upload` (the API refuses an upload before queueing it while uploads are off).
- [ ] **Step 9:** `docker compose exec -T backend python -m pytest tests -q 2>&1 | tail -1` → `352 passed, 3 skipped`
  (the backend is untouched); `git status --short` → only the untracked `backend/scripts/backfill_bom_sf.py` and
  `marketing-calendar.md`; `git log --oneline -11 | cat` → the eleven Plan D commits.
