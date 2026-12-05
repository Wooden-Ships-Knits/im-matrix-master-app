import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import {
  SAMPLE_CODES, count, englishMessage, findingGroups, onlyCodes, show, skipReason, stepLabel,
} from '../sfupload.js';
import { Pager } from './SfParts.jsx';

const LIST_SIZE = 50;
const ALL_SIZE = 500;   // the most the API gives in one page

/**
 * What the IM check found, by code: the blocking ones (they hold the batch)
 * and the warnings, each with how many, what it means, and Show — which
 * narrows the table below to the products concerned. The dry-run's skipped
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
  const [counts, setCounts] = useState(null);
  const [skipped, setSkipped] = useState(0);
  const [open, setOpen] = useState(null);   // the code whose list is open, or 'skipped'

  useEffect(() => {
    let live = true;
    setCounts(null);
    api.sfIssues(season, batch.id, { size: 1 })
      .then((r) => { if (live) setCounts(sample ? onlyCodes(r.counts, SAMPLE_CODES) : r.counts || {}); })
      .catch(() => { if (live) setCounts({}); });
    api.sfSkipped(season, batch.id, { size: 1, part })
      .then((r) => { if (live) setSkipped(r.total); })
      .catch(() => {});
    return () => { live = false; };
  }, [season, batch.id, reloadKey, sample, part]);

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
      <h3 className="sfu-card-title">{sample ? 'Reps sample findings' : 'Findings'}</h3>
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
                      {!sample && (
                        <button type="button"
                          className={`btn-chip ghost${focus?.label === c.code ? ' on' : ''}`}
                          onClick={() => showProducts(c.code)}>Show</button>
                      )}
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
              {open === 'skipped' && <SkippedList season={season} batch={batch} part={part} />}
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
