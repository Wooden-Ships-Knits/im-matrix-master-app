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
  const query = { step, q: search, edited, filters, part };
  useEffect(() => setPage(1), [search, edited, filters]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    api.sfRows(season, batch.id, { ...query, sort: sortParam(sort), page, size: SIZE })
      .then((r) => { if (live) setData(r); })
      .catch((err) => { if (live) showToast(englishMessage(err.message), 'error'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [season, batch.id, step, search, edited, filters, sort, page, reloadKey, part]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadValues = (column) => {
    api.sfValues(season, batch.id, { ...query, column })
      .then((r) => setValues((was) => ({ ...was, [column]: r.values })))
      .catch((err) => showToast(englishMessage(err.message), 'error'));
  };

  const shown = useMemo(() => {
    const cols = (data?.columns || []).filter((c) => c !== 'UPLOAD' && !SYSTEM_COLUMNS.includes(c));
    return ['_collection', ...(cols.includes('NAME') ? ['NAME'] : []), ...cols.filter((c) => c !== 'NAME')];
  }, [data?.columns]);

  const selectable = part === 'main' && batch.is_latest && !batch.wip;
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
