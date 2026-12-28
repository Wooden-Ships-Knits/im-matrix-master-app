import { useState } from 'react';
import { X } from 'lucide-react';
import TickPill, { PanelFind, Pill } from './FilterPill.jsx';
import { fromWords, wordsOf } from '../attrs.js';
import { BLANK, BLANK_LABEL } from './ColumnFilter.jsx';

/**
 * Narrow a sheet to the garments that answer a question — every 1 Ply,
 * every Raglan, both at once.
 *
 * One bar over six sheets. Matrix Master draws cards, SY-AV and 000-AV
 * draw a column of colours per style, Sales Rep draws what the reps carry
 * and Sales Historical draws figures; all are the same styles, and "show
 * me the chunky ones" is the same sentence on each.
 *
 * A pill per attribute being asked about, and "More filters" to ask about
 * another: 1 Ply AND Raglan AND Cropped is the sheet somebody is actually
 * looking for. Inside one pill the ticks are OR — 7GG or 9GG — and a word
 * typed can be asked for or left out: Style name “fair isle”, not “cardi”.
 *
 * It owns which pills stand on the bar and in what order, and nothing else.
 * The answers are the page's, because on Matrix Master they are the
 * Attributes grid's column filters too: one filter over two views. So a
 * column narrowed on the grid stands here as a pill as well.
 */
export default function AttrFilter({
  // [{ key, label }] — every column the sheet could be asked about.
  // `name` is offered first, for what the search box beside this cannot
  // do: leave a word out.
  columns = [],
  // { [key]: filter } — see attrs.js for the two shapes a filter takes.
  filters = {},
  // Takes an updater, like a useState setter.
  setFilters,
  // { [key]: string[] } — what each attribute still has to offer.
  options = {},
  // How many of the page's OTHER pills are answered, so the X at the end
  // of the row is there for them too.
  others = 0,
  // Every pill on the row off, the page's own included.
  onClear,
}) {
  // The order the pills were asked in, and the one that is open. An open
  // pill keeps its place with nothing ticked — un-ticking the last value
  // must not take the panel out from under the pointer — and one shut
  // with no answer goes.
  const [asked, setAsked] = useState([]);
  const [openKey, setOpenKey] = useState(null);

  const order = [...asked,
    ...Object.keys(filters).filter((k) => filters[k] && !asked.includes(k))];
  const pills = order.filter((k) => filters[k] || k === openKey);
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

  // An attribute already being asked about is not offered again: two pills
  // on one column would fight, the second winning silently.
  const offered = named.filter((c) => !pills.includes(c.key));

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

      {offered.length > 0 && (
        <Pill label="More filters">
          {(shut) => (
            <AttrMenu columns={offered} onPick={(key) => {
              shut();
              setAsked([...pills, key]);
              setOpenKey(key);
            }} />
          )}
        </Pill>
      )}

      {count > 0 && (
        <button type="button" className="fpill-off" onClick={onClear}
          title="Clear all filters" aria-label="Clear all filters">
          <X size={14} strokeWidth={2.6} />
        </button>
      )}
    </>
  );
}

/** What else the sheet can be asked about, typed at or picked. */
function AttrMenu({ columns, onPick }) {
  const [find, setFind] = useState('');
  const q = find.trim().toLowerCase();
  const listed = columns.filter((c) => c.label.toLowerCase().includes(q));
  return (
    <>
      <PanelFind value={find} onChange={setFind} placeholder="Find an attribute" />
      <div className="fpill-list">
        {listed.map((c) => (
          <button type="button" key={c.key} className="fpill-row"
            onClick={() => onPick(c.key)}>
            <span className="fpill-val">{c.label}</span>
          </button>
        ))}
        {listed.length === 0 && <p className="colf-none">Nothing matches.</p>}
      </div>
    </>
  );
}
