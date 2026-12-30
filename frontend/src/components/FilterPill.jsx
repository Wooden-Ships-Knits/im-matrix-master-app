import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
      <button type="button" ref={button} title={title || said || undefined}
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

function TickRow({ label, title, checked, blank, warned, onChange }) {
  return (
    <label className="fpill-row" title={title}>
      <input type="checkbox" className="sr-only" checked={checked} onChange={onChange} />
      <span className={`colf-tick${checked ? ' on' : ''}`} aria-hidden="true">
        {checked && <Check size={11} strokeWidth={3.5} />}
      </span>
      <span className={`fpill-val${blank ? ' blank' : ''}${warned ? ' is-warned' : ''}`}>{label}</span>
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
 * `items` is [{ key, label, title?, blank?, warned?, typed?, said? }] (warned
 * is drawn in red: not accurate yet; `typed`, { value, onChange, placeholder },
 * puts a box to write in under the row while it is ticked, and `said` is what
 * the pill then calls it), `picked` the keys ticked, and
 * `onPick` is handed the next list. `words` and `onWords` add the other way
 * of asking — every value with these letters in it, or without them — and
 * only an attribute has it. They are { has, not }: see wordsOf in attrs.js.
 */
export default function TickPill({ label, items = [], picked = [], onPick,
  words = { has: null, not: [] }, onWords, startOpen, onToggle, title }) {
  const [find, setFind] = useState('');
  // The row ticked just now, whose box takes the cursor. Not on opening the
  // panel again: that is the search's.
  const [fresh, setFresh] = useState(null);
  const { has, not } = words;
  const text = find.trim();
  const listed = text
    ? items.filter((i) => i.label.toLowerCase().includes(text.toLowerCase())) : items;
  const asking = has !== null || not.length > 0;
  const names = asking
    ? [...(has !== null ? [`“${has}”`] : []), ...not.map((t) => `not “${t}”`)]
    : picked.map((k) => {
      const i = items.find((x) => x.key === k);
      return i?.said ?? i?.label ?? k;
    });
  // A question typed is a question asked: the box empties for the next one.
  const ask = (next) => { onWords(next); setFind(''); };

  return (
    <Pill label={label} title={title} startOpen={startOpen}
      on={asking || picked.length > 0}
      // Words are said in full: "+1" would hide which way the second one asks.
      said={asking ? names.join(', ') : saidOf(names)}
      onToggle={(is) => { if (!is) { setFind(''); setFresh(null); } onToggle?.(is); }}>
      {(shut) => (
        <>
          {onWords
            ? <PanelFind value={find} onChange={setFind} placeholder="Search, or type a word" />
            : items.length > LONG && (
              <PanelFind value={find} onChange={setFind} placeholder="Search values" />
            )}
          <div className="fpill-list" role="group" aria-label={label}>
            {has !== null && (
              <TickRow checked label={`Contains “${has}”`}
                onChange={() => onWords({ has: null, not })} />
            )}
            {not.map((t) => (
              <TickRow key={`not ${t}`} checked label={`Does not contain “${t}”`}
                onChange={() => onWords({ has, not: not.filter((x) => x !== t) })} />
            ))}
            {onWords && text && text !== has && (
              <TickRow checked={false} label={`Contains “${text}”`}
                title="Every value with this in it, the ones added later too"
                onChange={() => ask({ has: text, not })} />
            )}
            {onWords && text && !not.includes(text) && (
              <TickRow checked={false} label={`Does not contain “${text}”`}
                title="Leave out every value with this in it"
                onChange={() => ask({ has, not: [...not, text] })} />
            )}
            {listed.map((i) => {
              const on = picked.includes(i.key);
              return (
                <Fragment key={i.key}>
                  <TickRow label={i.label} title={i.title} blank={i.blank} warned={i.warned}
                    checked={on}
                    onChange={() => {
                      setFresh(on ? null : i.key);
                      onPick(on ? picked.filter((k) => k !== i.key) : [...picked, i.key]);
                    }} />
                  {i.typed && on && (
                    <input className="fpill-typed" value={i.typed.value}
                      placeholder={i.typed.placeholder} aria-label={i.typed.placeholder}
                      autoFocus={fresh === i.key}
                      onChange={(e) => i.typed.onChange(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') shut(); }} />
                  )}
                </Fragment>
              );
            })}
            {listed.length === 0 && <p className="colf-none">Nothing matches.</p>}
          </div>
          {/* Nothing picked is no answer of either kind, words included. */}
          <button type="button" className="fpill-clear"
            disabled={!asking && picked.length === 0} onClick={() => onPick([])}>
            Clear all
          </button>
        </>
      )}
    </Pill>
  );
}
