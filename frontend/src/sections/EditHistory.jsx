import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { api } from '../api.js';
import ChangeList from './ChangeList.jsx';

/**
 * Who changed what on this style, and when, the latest first.
 *
 * From the 29 Dec 2026 checklist, with the pop-up that lists a save's
 * changes. It starts on that day: what was changed before it was not kept.
 * `stamp` asks again after a save.
 */
const when = (iso) => {
  try {
    return new Date(iso).toLocaleString(undefined,
      { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return ''; }
};

const FIRST = 5;

export default function EditHistory({ styleId, stamp }) {
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api.styleChanges(styleId)
      .then((r) => { if (live) setRows(r); })
      .catch(() => { if (live) { setRows([]); setFailed(true); } });
    return () => { live = false; };
  }, [styleId, stamp]);

  if (!rows) return null;
  const shown = all ? rows : rows.slice(0, FIRST);
  return (
    <section className="name-history edit-history" aria-label="Edit history">
      <h3 className="nh-title">
        <ClipboardList size={14} aria-hidden="true" /> Edit history
      </h3>
      {failed && <p className="nh-empty">Could not load the edit history.</p>}
      {!failed && rows.length === 0 && <p className="nh-empty">No changes recorded yet.</p>}
      {shown.map((r) => (
        <details key={r.id} className="eh-item">
          <summary>
            <b>{r.by || 'Unknown'}</b>
            <span>{r.changes.length === 1 ? '1 change' : `${r.changes.length} changes`}</span>
            <span>{r.place}</span>
            <time dateTime={r.at}>{when(r.at)}</time>
          </summary>
          <ChangeList rows={r.changes} />
        </details>
      ))}
      {rows.length > FIRST && !all && (
        <button type="button" className="btn-chip ghost" onClick={() => setAll(true)}>
          Show all {rows.length}
        </button>
      )}
    </section>
  );
}
