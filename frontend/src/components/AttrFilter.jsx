import { useState } from 'react';
import { X } from 'lucide-react';
import TickPill from './FilterPill.jsx';
import { fromWords, wordsOf } from '../attrs.js';
import { BLANK, BLANK_LABEL } from './ColumnFilter.jsx';

/**
 * Narrow a sheet to the garments that answer a question: every 3GG, every
 * Jersey, both at once.
 *
 * One bar over six sheets. Matrix Master draws cards, SY-AV and 000-AV
 * draw a column of colours per style, Placement draws what the reps carry
 * and Sales Historical draws figures; all are the same styles.
 *
 * GG (machine) and Construction stood here unasked until 30 Dec 2026. Only
 * what the page names in `always` does now: Other, on the Matrix. Any other
 * pill is a column narrowed on the Attributes grid. Between
 * pills it is AND; inside one the ticks are OR — 7GG or 9GG — and a word typed
 * can be asked for or left out.
 *
 * It owns which pills stand on the bar and in what order, and nothing else.
 * The answers are the page's, because on Matrix Master they are the
 * Attributes grid's column filters too: one filter over two views. So a
 * column narrowed on the grid stands here as a pill as well, for as long as
 * it is narrowed.
 */
export default function AttrFilter({
  // [{ key, label }] — every column the sheet could be asked about.
  columns = [],
  // { [key]: filter } — see attrs.js for the two shapes a filter takes.
  filters = {},
  // Takes an updater, like a useState setter.
  setFilters,
  // The keys whose pill is always on the bar.
  always = [],
  // { [key]: string[] } — what each attribute still has to offer.
  options = {},
  // How many of the page's OTHER pills are answered, so the X at the end
  // of the row is there for them too.
  others = 0,
  // Every pill on the row off, the page's own included.
  onClear,
}) {
  // The order the pills stand in, and the one that is open. An open pill
  // keeps its place with nothing ticked: un-ticking the last value must not
  // take the panel out from under the pointer.
  const [asked, setAsked] = useState([]);
  const [openKey, setOpenKey] = useState(null);

  const order = [...asked,
    ...Object.keys(filters).filter((k) => filters[k] && !asked.includes(k))];
  const fixed = always.filter((k) => columns.some((c) => c.key === k));
  const pills = [...fixed,
    ...order.filter((k) => !fixed.includes(k) && (filters[k] || k === openKey))];
  const count = Object.values(filters).filter(Boolean).length + others;

  const toggled = (key) => (is) => {
    if (is) { setAsked(pills); setOpenKey(key); }
    else setOpenKey((was) => (was === key ? null : was));
  };

  // No answer is the filter removed, not an empty list: an empty list keeps
  // nothing at all.
  const answer = (key, f) => setFilters((now) => {
    const next = { ...now };
    if (f) next[key] = f; else delete next[key];
    return next;
  });

  // "Style" is the grid's heading for it; on the bar that says nothing.
  const named = columns.map((c) => (
    c.key === 'name' ? { ...c, label: 'Style name' } : c));
  const labelOf = (key) => named.find((c) => c.key === key)?.label || key;

  return (
    <>
      {pills.map((key) => {
        const f = filters[key];
        return (
          <TickPill key={key} label={labelOf(key)}
            startOpen={key === openKey} onToggle={toggled(key)}
            items={(options[key] || []).map((v) => (
              { key: v, label: v === BLANK ? BLANK_LABEL : v, blank: v === BLANK }))}
            picked={Array.isArray(f) ? f : []}
            onPick={(kept) => answer(key, kept.length ? kept : null)}
            words={wordsOf(f)}
            onWords={(words) => answer(key, fromWords(words))} />
        );
      })}

      {count > 0 && (
        <button type="button" className="fpill-off" onClick={onClear}
          title="Clear all filters" aria-label="Clear all filters">
          <X size={14} strokeWidth={2.6} />
        </button>
      )}
    </>
  );
}
