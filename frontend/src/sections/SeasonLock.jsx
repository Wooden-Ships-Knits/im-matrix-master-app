import { useState } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { api } from '../api.js';
import { ConfirmDialog, useToast } from '../components/ui.jsx';

/**
 * Lock a whole season once it is final, or open it again.
 *
 * From the 29 Dec 2026 checklist: "freeze confirmed styles". The same lock
 * as a style's own, so a change in the middle of a locked season unlocks the
 * one style it is about, on its card, and the rest stay shut. Never pressed
 * by the app: a person says when a season is final.
 *
 * The question sums the season up first, counted from the server and not
 * from the sheet, which may be narrowed to one collection.
 */
export default function SeasonLock({ season, onChanged }) {
  const toast = useToast();
  const [sum, setSum] = useState(null);
  const [busy, setBusy] = useState(false);

  const ask = async () => {
    setBusy(true);
    try {
      const rows = await api.matrix({ season, include_parked: true });
      setSum({
        all: rows.length,
        locked: rows.filter((r) => r.locked).length,
        untagged: rows.filter((r) => !r.colorway_tag).length,
        waiting: rows.filter((r) => r.repeat_pending || r.similar_pending).length,
      });
    } catch (e) {
      toast?.(e.message || 'Could not read the season', 'error');
    } finally {
      setBusy(false);
    }
  };

  const go = async (locked) => {
    setBusy(true);
    try {
      const r = await api.setSeasonLock(season, locked);
      toast?.(locked ? `${r.changed} styles of ${season} locked`
        : `${r.changed} styles of ${season} can be edited again`, 'success');
      setSum(null);
      onChanged();
    } catch (e) {
      toast?.(e.message || 'Could not change the lock', 'error');
    } finally {
      setBusy(false);
    }
  };

  const open = sum ? sum.all - sum.locked : 0;
  const both = sum && open > 0 && sum.locked > 0;
  return (
    <>
      <button type="button" className="btn-chip" onClick={ask} disabled={busy}
        title="Lock every style of the season, or open them all">
        <Lock size={14} aria-hidden="true" /> Season lock
      </button>
      {sum && (
        <ConfirmDialog open title={open > 0 ? `Lock ${season}?` : `Open ${season} again?`}
          message={open > 0
            ? 'A locked style cannot be changed or deleted until it is unlocked on its card.'
            : 'Anybody who can edit styles can change them again.'}
          busy={busy} cancelLabel="Leave it"
          confirmLabel={open > 0 && !both ? `Lock ${open} styles` : `Open ${sum.locked} styles`}
          onConfirm={() => go(open > 0 && !both)}
          altLabel={both ? `Lock ${open} styles` : undefined}
          onAlt={both ? () => go(true) : undefined}
          onCancel={() => setSum(null)}>
          <ul className="sum-list">
            <li><Lock size={14} aria-hidden="true" /> {sum.locked} of {sum.all} styles are locked</li>
            {sum.untagged > 0 && (
              <li className="is-due"><LockOpen size={14} aria-hidden="true" /> {sum.untagged} have no Tag yet</li>
            )}
            {sum.waiting > 0 && (
              <li className="is-due"><LockOpen size={14} aria-hidden="true" /> {sum.waiting} have something waiting for approval</li>
            )}
          </ul>
        </ConfirmDialog>
      )}
    </>
  );
}
