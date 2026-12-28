import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

/**
 * A filter on the bar: one pill that opens a list of ticks.
 *
 * Asked for on 28 Dec 2026 with a picture of another app's search bar. Each
 * question is a pill that says what it is about, turns light once it is
 * answered and says the answer, and opens a white panel with a row per
 * value and "Clear all" at the foot. The bar it replaces spent a chip per
 * value on two questions and three boxes in a row on every other.
 *
 * Nothing ticked is everything, never nothing: a filter at rest must not
 * hide the style that arrives tomorrow with a value nobody has listed.
 */

/** The pill and its panel. What is in the panel is the caller's:
 *  `children` is given the way to shut it. */
export function Pill({ label, said = '', on = false, startOpen = false,
  onToggle, title, children }) {
  const [open, setOpen] = useState(startOpen);
  const [left, setLeft] = useState(0);
  const box = useRef(null);
  const panel = useRef(null);
  const button = useRef(null);

  const turn = (next) => { setOpen(next); onToggle?.(next); };

  // Hung from the pill's left edge, and slid back when that would run off
  // the window: the row wraps, so any pill can be the one at the right.
  useLayoutEffect(() => {
    if (!open || !panel.current) return;
    const at = box.current.getBoundingClientRect().left;
    const room = document.documentElement.clientWidth - 8 - panel.current.offsetWidth;
    setLeft(Math.min(0, Math.max(8, room) - at));
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) turn(false); };
    const key = (e) => {
      if (e.key === 'Escape') { turn(false); button.current?.focus(); }
    };
    document.addEventListener('pointerdown', away, true);
    // Tabbed out of, or on to the next pill: one panel at a time.
    document.addEventListener('focusin', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('focusin', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);                                    // eslint-disable-line

  return (
    <span className="fpill" ref={box}>
      <button type="button" ref={button} title={title}
        className={`btn-chip fpill-btn${on ? ' on' : ''}`}
        aria-haspopup="dialog" aria-expanded={open}
        onClick={() => turn(!open)}>
        <span className="fpill-word">
          {label}{said && <>: <b>{said}</b></>}
        </span>
        <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" />
      </button>
      {open && (
        <div className="fpill-panel" ref={panel} role="dialog" aria-label={label}
          style={{ left: `${left}px` }}>
          {children(() => turn(false))}
        </div>
      )}
    </span>
  );
}

/** The box at the head of a list too long to read down. */
export function PanelFind({ value, onChange, placeholder }) {
  return (
    <div className="colf-find">
      <Search size={13} aria-hidden="true" />
      <input className="colf-find-input" value={value} autoFocus
        placeholder={placeholder} aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)} />
      {value && (
        <button type="button" className="colf-find-clear"
          aria-label="Clear the search" onClick={() => onChange('')}>
          <X size={12} />
        </button>
      )}
    </div>
  );
}

function TickRow({ label, title, checked, blank, onChange }) {
  return (
    <label className="fpill-row" title={title}>
      <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} />
      <span className={`colf-tick${checked ? ' on' : ''}`} aria-hidden="true">
        {checked && <Check size={11} strokeWidth={3.5} />}
      </span>
      <span className={`fpill-val${blank ? ' blank' : ''}`}>{label}</span>
    </label>
  );
}

/** What the pill says once it is answered: the first one, and how many more. */
export const saidOf = (names) => (
  names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] || '');

// Past this many the list has a search box: ten can be read, ninety yarns cannot.
const LONG = 10;

/**
 * A pill whose panel is ticks.
 *
 * `items` is [{ key, label, title?, blank? }], `picked` the keys ticked, and
 * `onPick` is handed the next list. `like` and `onLike` add the other way of
 * asking — every value with these letters in it — and only an attribute has
 * it; `like` is null while it is not being asked.
 */
export default function TickPill({ label, items = [], picked = [], onPick,
  like = null, onLike, startOpen, onToggle, title }) {
  const [find, setFind] = useState('');
  const names = picked.map((k) => items.find((i) => i.key === k)?.label ?? k);
  const text = find.trim();
  const listed = text
    ? items.filter((i) => i.label.toLowerCase().includes(text.toLowerCase())) : items;
  const asking = like !== null;

  return (
    <Pill label={label} title={title} startOpen={startOpen}
      on={asking || picked.length > 0}
      said={asking ? `“${like}”` : saidOf(names)}
      onToggle={(is) => { if (!is) setFind(''); onToggle?.(is); }}>
      {() => (
        <>
          {(onLike || items.length > LONG) && (
            <PanelFind value={find} onChange={setFind} placeholder="Search values" />
          )}
          <div className="fpill-list" role="group" aria-label={label}>
            {asking && (
              <TickRow checked label={`Contains “${like}”`} onChange={() => onLike(null)} />
            )}
            {onLike && text && text !== like && (
              <TickRow checked={false} label={`Contains “${text}”`}
                title="Every value with this in it, the ones added later too"
                onChange={() => { onLike(text); setFind(''); }} />
            )}
            {listed.map((i) => (
              <TickRow key={i.key} label={i.label} title={i.title} blank={i.blank}
                checked={picked.includes(i.key)}
                onChange={() => onPick(picked.includes(i.key)
                  ? picked.filter((k) => k !== i.key) : [...picked, i.key])} />
            ))}
            {listed.length === 0 && <p className="colf-none">Nothing matches.</p>}
          </div>
          <button type="button" className="fpill-clear"
            disabled={!asking && picked.length === 0}
            onClick={() => { if (asking) onLike(null); else onPick([]); }}>
            Clear all
          </button>
        </>
      )}
    </Pill>
  );
}
