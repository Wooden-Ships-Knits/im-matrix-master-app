import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Columns3, Search, X } from 'lucide-react';
import { serverText } from '../i18n/index.js';

/**
 * Which columns the sheet draws.
 *
 * Not the same job as ColumnFilter, which narrows the VALUES inside one
 * column. This one decides whether a column is there at all — 24 of them
 * is the whole IM, and most days somebody is reading four.
 *
 * Shaped after ColumnFilter all the same: the same panel in a fixed layer,
 * the same search box, the same "these" bar, so there is one way to pick
 * things in this app and not two.
 *
 * `shown` is null for "all of them" rather than a list of every key. The
 * columns are declared in code, so a list written today would hide a column
 * added tomorrow from everybody who had ever opened this panel.
 */
function panelStyle(rect) {
  if (!rect) return { visibility: 'hidden' };
  const W = 460;
  // Under the button's left edge, which is where the eye already is, and
  // pulled back only far enough to stay on screen.
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - W - 8));
  return { top: `${rect.bottom + 6}px`, left: `${left}px`, width: `${W}px` };
}

export default function ColumnPicker({
  // [{ key, label, group }], in the order the sheet draws them.
  columns,
  // [[key, title]] — the sections, in the order they are offered.
  groups,
  // The keys being drawn, or null for all of them.
  shown = null,
  onChange,
  // Drawn ticked and refused: the one column the row cannot do without.
  fixedLabel = null,
}) {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState('');
  const [rect, setRect] = useState(null);
  const btnRef = useRef(null);
  const panelRef = useRef(null);

  const place = () => {
    const next = btnRef.current?.getBoundingClientRect() || null;
    setRect((was) => (
      was && next && was.top === next.top && was.left === next.left
      && was.bottom === next.bottom ? was : next));
  };

  useLayoutEffect(() => { if (open) place(); }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const shut = (e) => {
      if (panelRef.current?.contains(e.target)) return;
      if (btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const key = (e) => {
      if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); }
    };
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    document.addEventListener('pointerdown', shut, true);
    document.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
      document.removeEventListener('pointerdown', shut, true);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const keys = useMemo(() => columns.map((c) => c.key), [columns]);
  const draws = (k) => shown === null || shown.includes(k);
  const drawn = keys.filter(draws).length;

  // Keeps the sheet's own order however the ticks were pressed, so a column
  // put back lands where it belongs rather than at the end.
  const settle = (next) => onChange(
    next.length === keys.length ? null : keys.filter((k) => next.includes(k)));

  const toggle = (k) => {
    const now = shown === null ? keys : shown;
    settle(now.includes(k) ? now.filter((x) => x !== k) : [...now, k]);
  };

  const matching = useMemo(() => {
    const q = find.trim().toLowerCase();
    if (!q) return columns;
    return columns.filter((c) => c.label.toLowerCase().includes(q));
  }, [columns, find]);

  // Only what the search is showing, so "find cost, tick these" means those.
  const allMatching = matching.length > 0 && matching.every((c) => draws(c.key));
  const toggleMatching = () => {
    const now = shown === null ? keys : shown;
    const theirs = matching.map((c) => c.key);
    settle(allMatching
      ? now.filter((k) => !theirs.includes(k))
      : [...new Set([...now, ...theirs])]);
  };

  const toggleGroup = (g) => {
    const theirs = matching.filter((c) => c.group === g).map((c) => c.key);
    const now = shown === null ? keys : shown;
    settle(theirs.every((k) => draws(k))
      ? now.filter((k) => !theirs.includes(k))
      : [...new Set([...now, ...theirs])]);
  };

  const label = shown === null ? 'Columns' : `Columns ${drawn} of ${keys.length}`;

  return (
    <span className="colp">
      <button type="button" ref={btnRef}
        className={`btn-chip colp-btn${shown === null ? '' : ' on'}`}
        aria-haspopup="dialog" aria-expanded={open}
        title="Choose which columns the sheet draws"
        onClick={() => setOpen((was) => !was)}>
        <Columns3 size={16} /> {label}
      </button>

      {open && (
        <div className="colp-panel" ref={panelRef} style={panelStyle(rect)}
          role="dialog" aria-label="Choose the columns">
          <div className="colp-head">
            <div className="colf-find">
              <Search size={13} aria-hidden="true" />
              <input className="colf-find-input" value={find} autoFocus
                placeholder="Find a column" aria-label="Find a column"
                onChange={(e) => setFind(e.target.value)} />
              {find && (
                <button type="button" className="colf-find-clear"
                  aria-label="Clear the search" onClick={() => setFind('')}>
                  <X size={12} />
                </button>
              )}
            </div>
            <button type="button" className="colp-shut" aria-label="Close"
              onClick={() => setOpen(false)}>
              <X size={15} />
            </button>
          </div>

          <div className="colf-bar">
            <button type="button" className="colf-link" onClick={toggleMatching}
              disabled={matching.length === 0}>
              {allMatching ? 'Clear these' : 'Select these'}
            </button>
            <span className="colf-n">
              {find ? `${matching.length} of ` : ''}{drawn} of {keys.length} shown
            </span>
          </div>

          <div className="colp-body">
            {fixedLabel && !find && (
              <label className="colp-row is-fixed"
                title="Always drawn — it is what the row is about">
                <span className="colf-tick on" aria-hidden="true">
                  <Check size={11} strokeWidth={3.5} />
                </span>
                <input type="checkbox" className="sr-only" checked disabled readOnly />
                <span className="colp-val">{fixedLabel}</span>
              </label>
            )}
            {matching.length === 0 && <p className="colf-none">Nothing matches.</p>}
            {groups.map(([g, title]) => {
              const mine = matching.filter((c) => c.group === g);
              if (mine.length === 0) return null;
              return (
                <div className="colp-group" key={g}>
                  <div className="colp-group-head">
                    <span className="colp-group-title">{serverText(title)}</span>
                    <button type="button" className="colf-link"
                      onClick={() => toggleGroup(g)}>
                      {mine.every((c) => draws(c.key)) ? 'None' : 'All'}
                    </button>
                  </div>
                  <div className="colp-grid">
                    {mine.map((c) => (
                      <label className="colp-row" key={c.key}>
                        <span className={`colf-tick${draws(c.key) ? ' on' : ''}`}
                          aria-hidden="true">
                          {draws(c.key) && <Check size={11} strokeWidth={3.5} />}
                        </span>
                        <input type="checkbox" className="sr-only"
                          checked={draws(c.key)} onChange={() => toggle(c.key)} />
                        <span className="colp-val">{c.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="colp-foot">
            <button type="button" className="colf-link" onClick={() => onChange([])}>
              Clear all
            </button>
            <button type="button" className="colf-link" onClick={() => onChange(null)}>
              Show every column
            </button>
          </div>
        </div>
      )}
    </span>
  );
}
