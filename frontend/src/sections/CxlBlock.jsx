import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '../components/ui.jsx';

/**
 * CXL: the season's deleted styles, the last block of the Matrix layout.
 *
 * 29 Dec 2026: "can we have like trashbin CXL collection so we know the
 * deleted historical". These are not styles any more (migration 0061): no
 * number, nothing to drag or open, and no other sheet has them.
 *
 * Restore since 31 Dec: "we will have it in trashbin that we can restore it
 * again. so this trashbin let's called it CXL (Cancel)". `onRestore` is null
 * for an account that may not delete a style. A style of YR or SALE has no
 * collection to go back to, which the server says with `restorable`.
 */
const when = (iso) => new Date(iso).toLocaleDateString('en-GB',
  { day: '2-digit', month: 'long', year: 'numeric' }).replace(/ /g, ' - ');

export default function CxlBlock({ items, onRestore = null }) {
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);

  const restore = async () => {
    setBusy(true);
    await onRestore(ask);
    setBusy(false);
    setAsk(null);
  };

  // The question outlives the last card: restoring it empties the block.
  if (!items.length && !ask) return null;
  return (
    <section className="card mx-sheet cxl">
      <div className="mx-layout-head">
        <h3 className="card-title">CXL (Cancel)</h3>
        <span className="result-count">{items.length} deleted</span>
      </div>
      <div className="sheet-grid">
        {items.map((s) => (
          <div className="sheet-card" key={s.id}>
            <div className="sheet-photo">
              {s.image_path
                ? <img src={s.image_path} alt={s.name} loading="lazy" decoding="async" />
                : <span>No photo</span>}
            </div>
            <div className="sheet-name">{s.name}</div>
            {onRestore && s.restorable && (
              <button type="button" className="btn-chip cxl-restore"
                aria-label={`Restore ${s.name}`} onClick={() => setAsk(s)}>
                <RotateCcw size={14} aria-hidden="true" /> Restore
              </button>
            )}
            <div className="cxl-from">{s.collection}</div>
            <div className="cxl-when">
              {when(s.deleted_at)}{s.deleted_by ? ` · ${s.deleted_by}` : ''}
            </div>
            {s.colorways.length > 0 && (
              <ul className="cxl-colours">
                {s.colorways.map((c) => <li key={c}>{c}</li>)}
              </ul>
            )}
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={!!ask}
        title={ask ? `Restore ${ask.name}?` : ''}
        message={ask?.collection
          ? `It goes back to ${ask.collection} with everything it had, on every sheet.`
          : 'It goes back to the Matrix with everything it had, on every sheet.'}
        confirmLabel="Yes, restore"
        busy={busy}
        onConfirm={restore}
        onCancel={() => setAsk(null)}
      />
    </section>
  );
}
