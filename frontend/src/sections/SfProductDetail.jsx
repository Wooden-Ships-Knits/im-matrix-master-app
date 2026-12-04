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
