import { useState } from 'react';
import { Check } from 'lucide-react';
import { api } from '../api.js';
import { ConfirmDialog, useToast } from '../components/ui.jsx';

/**
 * Say yes to the styles repeated from a past season, so they stop being
 * yellow. Every one waiting is ticked to begin with; untick what is not
 * right yet. For the accounts that approve what others entered.
 */
export default function ApproveRepeats({ rows, onApproved }) {
  const toast = useToast();
  const [ticked, setTicked] = useState(null);   // a Set while it is asking
  const [busy, setBusy] = useState(false);
  if (!rows.length) return null;

  const go = async () => {
    if (!ticked.size) { setTicked(null); return; }
    setBusy(true);
    try {
      const { approved } = await api.approveRepeats([...ticked]);
      toast?.(approved.length === 1 ? '1 repeat approved'
        : `${approved.length} repeats approved`, 'success');
      setTicked(null);
      onApproved(approved);
    } catch (e) {
      toast?.(e.message || 'Could not approve those', 'error');
    } finally {
      setBusy(false);
    }
  };
  const flip = (id) => setTicked((was) => {
    const next = new Set(was);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <>
      <button type="button" className="btn-chip is-wanted"
        onClick={() => setTicked(new Set(rows.map((r) => r.id)))}>
        <Check size={14} aria-hidden="true" />
        {rows.length === 1 ? '1 repeat to approve' : `${rows.length} repeats to approve`}
      </button>
      {ticked && (
        <ConfirmDialog open title="Approve these repeats?"
          message="The ones ticked stop being yellow."
          confirmLabel={`Approve ${ticked.size}`} cancelLabel="Not yet"
          busy={busy}
          onConfirm={go} onCancel={() => setTicked(null)}>
          <div className="pick-boxes rep-approve">
            {rows.map((r) => (
              <label key={r.id} className="pick-box">
                <input type="checkbox" checked={ticked.has(r.id)} onChange={() => flip(r.id)} />
                <b>{r.name}</b> <span className="muted">{r.collection}</span>
              </label>
            ))}
          </div>
        </ConfirmDialog>
      )}
    </>
  );
}
