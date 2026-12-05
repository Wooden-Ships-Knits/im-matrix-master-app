import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import {
  EDIT_FIELDS, attemptLabel, batchStatus, batchTitle, batchTone, count, editAction, englishMessage, fieldLabel,
  show, when,
} from '../sfupload.js';
import { Pager, Pill } from './SfParts.jsx';

const LOG_SIZE = 50;

/**
 * History: the season's batches, newest first, each with every upload
 * attempt it had and that attempt's log — Upload all, Upload selected and
 * Upload samples (with its groups). Open puts a batch on the Review tab (an
 * older one can be looked at, not edited or uploaded).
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
                        {attemptLabel(a)}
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
