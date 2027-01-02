import { useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, CopyPlus, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { ALL_PARTS, importItems } from '../importParts.js';
import { nextOf, sorted } from '../repeats.js';
import { useToast } from '../components/ui.jsx';

/**
 * Do one thing to several styles, picked off the Matrix.
 *
 * It began as "repeat several styles" (29 Dec 2026 checklist) and became bulk
 * edit the same day: pick the styles, then repeat them into another season,
 * move them there, or delete them. Each asks first, with every style by name.
 *
 * The page holds what is picked and hands the cards a press to pick them
 * with; `styles` is those rows. A repeat is the front door's import, yellow
 * until approved. A move takes the style itself along, and a delete puts
 * them in CXL. Both are the accounts' that may delete a style (`mayMove`),
 * and all of the styles or none (repo.move_styles, repo.delete_styles).
 */
const DOES = {
  repeat: { label: 'Repeat', Icon: CopyPlus, wrong: 'Could not repeat those styles' },
  move: { label: 'Move to season', Icon: ArrowRightLeft, wrong: 'Could not move those styles' },
  delete: { label: 'Delete', Icon: Trash2, wrong: 'Could not delete those styles' },
};

export default function BulkEdit({ season, seasons, styles, mayMove, onDone, onCancel }) {
  const toast = useToast();
  const [doing, setDoing] = useState(null);     // 'repeat', 'move', 'delete'
  const [into, setInto] = useState('');
  const [there, setThere] = useState(null);     // ids that season has already
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Held right under the page's header, which is one row tall or three
  // depending on the window and the filters in it. On the tablet only its
  // first line stays on screen, and the header has no box of its own.
  const bar = useRef(null);
  useEffect(() => {
    const head = document.querySelector('.mx-bar');
    const line = head?.querySelector('.band-row');
    if (!line || typeof ResizeObserver === 'undefined') return undefined;
    const place = () => {
      if (!bar.current) return;
      const held = head.offsetHeight ? head : line;
      const at = parseFloat(window.getComputedStyle(held).top) || 0;
      bar.current.style.top = `${at + held.offsetHeight + 8}px`;
    };
    const watch = new ResizeObserver(place);
    watch.observe(head);
    watch.observe(line);
    return () => watch.disconnect();
  }, []);

  const open = (what) => {
    // A repeat has a likely season. Where a style moves is always chosen.
    setInto(what === 'repeat' ? nextOf(season, seasons) : '');
    setError(''); setDoing(what);
  };

  useEffect(() => {
    setThere(null);
    if (!doing || doing === 'delete' || !into) return undefined;
    let live = true;
    api.importableStyles(season, into)
      .then((rows) => {
        if (live) setThere(new Set(rows.filter((r) => r.already).map((r) => r.id)));
      })
      .catch((e) => { if (live) setError(e.message || 'Could not load that season.'); });
    return () => { live = false; };
  }, [doing, into, season]);

  const { go: will, already, locked } = sorted(styles, doing, there);
  const n = will.length;
  const ready = n > 0 && (doing === 'delete' || (into && there));

  const go = async () => {
    setBusy(true); setError('');
    const ids = will.map((r) => r.id);
    try {
      if (doing === 'repeat') {
        await api.importStyles(into, importItems(
          will, Object.fromEntries(ids.map((id) => [id, null])), ALL_PARTS, true, ''));
        toast?.(n === 1 ? `1 style repeated into ${into}` : `${n} styles repeated into ${into}`, 'success');
      } else if (doing === 'move') {
        await api.moveStyles(into, ids);
        toast?.(n === 1 ? `1 style moved to ${into}` : `${n} styles moved to ${into}`, 'success');
      } else {
        await api.deleteStyles(ids);
        toast?.(n === 1 ? '1 style moved to CXL' : `${n} styles moved to CXL`, 'success');
      }
      onDone(doing);
    } catch (e) {
      setError(e.message || DOES[doing].wrong);
      setBusy(false);
    }
  };

  useEffect(() => {
    const esc = (e) => {
      if (e.key !== 'Escape' || busy) return;
      if (doing) setDoing(null); else onCancel();
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [doing, busy, onCancel]);

  const title = {
    repeat: n === 1 ? 'Repeat 1 style into another season?' : `Repeat ${n} styles into another season?`,
    move: n === 1 ? 'Move 1 style to another season?' : `Move ${n} styles to another season?`,
    delete: n === 1 ? `Delete 1 style from ${season}?` : `Delete ${n} styles from ${season}?`,
  }[doing];
  const says = {
    repeat: 'Each is copied with its colors, yarns and figures, and stays yellow'
      + ' until it is approved. Prices, ticks and notes are not copied.',
    move: `They leave ${season} with everything on them, prices, ticks, notes and sales`
      + ` too, and keep their collection. They come off the ${season} release plan.`,
    delete: 'They leave every sheet and go to CXL, at the foot of the Matrix, with'
      + ' everything on them. They can be restored from there.',
  }[doing];
  const yes = {
    repeat: 'Yes, repeat', move: 'Yes, move', delete: 'Yes, delete',
  }[doing];

  return (
    <>
      <div className="rep-bar" ref={bar} role="group" aria-label="Bulk edit">
        <b>{styles.length === 1 ? '1 style picked' : `${styles.length} styles picked`}</b>
        <span className="muted">Press the cards you want, then choose what to do</span>
        <span className="rep-does">
          {Object.entries(DOES).filter(([k]) => k === 'repeat' || mayMove)
            .map(([k, { label, Icon }]) => (
              <button key={k} type="button" disabled={!styles.length}
                className={`btn ${k === 'delete' ? 'btn-danger' : 'btn-save'}`}
                onClick={() => open(k)}>
                <Icon size={16} aria-hidden="true" /> <span>{label}</span>
              </button>
            ))}
          <button type="button" className="btn-ghost" onClick={onCancel}>Cancel</button>
        </span>
      </div>

      {doing && (
        <div className="dialog-backdrop"
          onMouseDown={(e) => e.target === e.currentTarget && !busy && setDoing(null)}>
          <div className="dialog rep-dialog" role="alertdialog" aria-modal="true" aria-label={title}>
            <h3>{title}</h3>
            <p>{says}</p>
            {doing !== 'delete' && (
              <label className="rep-into">
                <span>Into</span>
                <select className="input" value={into} aria-label="Season" autoFocus disabled={busy}
                  onChange={(e) => { setError(''); setInto(e.target.value); }}>
                  <option value="">Season…</option>
                  {seasons.filter((c) => c !== season).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            )}
            {n > 0 && (
              <ul className="rep-list">
                {will.map((r) => (
                  <li key={r.id}><b>{r.name}</b> <span>{r.collection || 'No collection'}</span></li>
                ))}
              </ul>
            )}
            {already.length > 0 && (
              <>
                <p className="rep-there">Already in {into}, so left alone:</p>
                <ul className="rep-list is-there">
                  {already.map((r) => <li key={r.id}>{r.name}</li>)}
                </ul>
              </>
            )}
            {locked.length > 0 && (
              <>
                <p className="rep-there">Locked, so left alone:</p>
                <ul className="rep-list is-there">
                  {locked.map((r) => <li key={r.id}>{r.name}</li>)}
                </ul>
              </>
            )}
            {error && <p className="import-error" role="alert">{error}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn-ghost" disabled={busy}
                onClick={() => setDoing(null)}>Go back</button>
              <button type="button" className={`btn ${doing === 'delete' ? 'btn-danger' : 'btn-save'}`}
                onClick={go} disabled={busy || !ready}>
                {!busy ? yes : doing === 'repeat' ? 'Copying…'
                  : doing === 'move' ? 'Moving…' : 'Deleting…'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
