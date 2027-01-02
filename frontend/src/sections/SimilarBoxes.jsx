import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { api } from '../api.js';
import {
  SIMILAR_MAX, addSimilar, dropSimilar, hasSimilar, similarNames, similarSaid,
} from '../similarlist.js';

const FIRST = 80;

/**
 * The similar styles, picked from the seasons before: in ProtoTap and in
 * the style editor. One box to search in and the list of what is picked
 * over it, which grows with every pick (30 Dec 2026: "we can select
 * multiple styles ... so the list can increase like that"). It was a box
 * for each style until then.
 *
 * `value` is the field as it is stored, one name to a line. The options stay
 * open while styles are ticked; ticking one again takes it out. A name that
 * is not among them can still be added, as it is typed.
 */
export default function SimilarBoxes({ value, onChange, season, disabled = false }) {
  const [past, setPast] = useState([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  // Whether something was picked since the words were typed. If so they
  // have done their work, and leaving the box clears them.
  const used = useRef(false);
  const shut = useRef(null);
  useEffect(() => {
    if (!season) { setPast([]); return undefined; }
    let live = true;
    api.pastStyles(season).then((r) => { if (live) setPast(r); })
      .catch(() => { if (live) setPast([]); });
    return () => { live = false; };
  }, [season]);
  useEffect(() => () => clearTimeout(shut.current), []);

  const names = similarNames(value);
  const full = names.length >= SIMILAR_MAX;
  const typed = query.trim();
  // Every word, in any order: "crew f26" finds F26's crews.
  const found = useMemo(() => {
    const words = query.toUpperCase().split(/\s+/).filter(Boolean);
    return past.filter((o) => words.every((w) => o.toUpperCase().includes(w)));
  }, [past, query]);
  const exact = found.find((o) => o.toUpperCase() === typed.toUpperCase());

  const add = (name) => { used.current = true; onChange(addSimilar(value, name)); };
  const toggle = (name) => {
    if (!hasSimilar(value, name)) { add(name); return; }
    used.current = true;
    onChange(dropSimilar(value, name));
  };
  const leave = () => {
    shut.current = setTimeout(() => {
      setOpen(false);
      if (used.current) setQuery('');
    }, 120);
  };
  const enter = () => {
    if (!typed || full) return;
    // A dash alone is the answer "none", not a search for a hyphen.
    const name = exact || (/^[-?]$/.test(typed) ? typed : found.find((o) => !hasSimilar(value, o)) || typed);
    add(name);
    setQuery('');
  };

  return (
    <div className="sim-boxes">
      {names.length > 0 && (
        <ul className="sim-picked" aria-label="Similar styles picked">
          {names.map((name) => (
            <li key={name}>
              <span>{similarSaid(name)}</span>
              <button type="button" className="icon-btn sim-box-drop" disabled={disabled}
                aria-label={`Remove ${similarSaid(name)}`} title="Remove"
                onClick={() => onChange(dropSimilar(value, name))}>
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="combo" onBlur={leave} onFocus={() => clearTimeout(shut.current)}>
        <input className="input" value={query} disabled={disabled || full}
          aria-label="Add a similar style"
          placeholder={disabled ? '' : full ? 'The list is full' : 'Search past seasons, pick as many as you need'}
          onFocus={() => setOpen(true)}
          onChange={(e) => { used.current = false; setQuery(e.target.value); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setOpen(false); setQuery(''); }
            if (e.key === 'Enter') { e.preventDefault(); enter(); }
          }} />
        {open && !disabled && !full && (
          <div className="combo-list" role="listbox" aria-multiselectable="true">
            {found.slice(0, FIRST).map((o) => {
              const on = hasSimilar(value, o);
              return (
                <button type="button" key={o} role="option" aria-selected={on}
                  className={`combo-option sim-option${on ? ' hl' : ''}`}
                  onMouseDown={(e) => { e.preventDefault(); toggle(o); }}>
                  <span className="sim-option-box" aria-hidden="true">{on && <Check size={13} strokeWidth={3} />}</span>
                  {o}
                </button>
              );
            })}
            {found.length > FIRST && <div className="combo-empty">Type more words to narrow the list</div>}
            {typed && !exact && !hasSimilar(value, typed) && (
              <button type="button" className="combo-option add"
                onMouseDown={(e) => { e.preventDefault(); add(typed); setQuery(''); }}>
                + Add “{typed}”
              </button>
            )}
            {found.length === 0 && !typed && <div className="combo-empty">No options yet</div>}
          </div>
        )}
      </div>
      {!open && typed && (
        <p className="sim-unadded">“{typed}” is not added yet. Press the box again to pick a style, or to add it as typed.</p>
      )}
    </div>
  );
}
