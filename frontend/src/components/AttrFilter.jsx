import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import Suggest from './Suggest.jsx';
import { contains, holds } from '../attrs.js';
import { BLANK, BLANK_LABEL } from './ColumnFilter.jsx';

/**
 * Narrow a sheet to the garments that answer a question — every 1 Ply,
 * every Raglan, both at once.
 *
 * One bar over six sheets. Matrix Master draws cards, SY-AV and 000-AV
 * draw a column of colours per style, Shoot draws what is left to
 * photograph and Sales Historical draws figures; all six are the same
 * styles, and "show me the chunky ones" is the same sentence on each. It
 * was on Matrix Master alone, which meant the other five had the whole
 * season or nothing.
 *
 * Several slots, not one: 1 Ply AND Raglan AND Cropped is the sheet
 * somebody is actually looking for, and asking them one at a time means
 * reading the answer three times.
 *
 * It owns the SLOTS — which attributes the bar is asking about, in the
 * order they were added — and nothing else. The answers are the page's,
 * because on Matrix Master they are the Attributes grid's column filters
 * too: one filter over two views, or narrowing the sheet and then
 * switching tabs would quietly show a different set of styles.
 */

/**
 * "Any" as a value, which is not the same as the empty string.
 *
 * The empty string is a real answer — the styles whose gauge nobody has
 * filled in, which is the question this grid gets asked most. The two
 * shared one `<option value="">` in the select this replaces, so
 * "(blank)" was unpickable: choosing it came back as "Any" and showed
 * every style.
 */
export const ANY = '\u0000any';

/**
 * The two ways to ask, and the words on the picker.
 *
 * EQUAL TO is the whole cell and nothing else, chosen off a list of the
 * values that are actually on the sheet. CONTAINS is a fragment typed
 * at it: "cotton" finds JERSEY COTTON and RIB COTTON and COTTON SLUB
 * together, which is one question rather than three slots.
 *
 * Equal to is first and is the default, because it is the one that
 * cannot be got wrong — every answer it offers is an answer that exists.
 */
export const OPS = [
  ['eq', 'Equal to'],
  ['has', 'Contains'],
];

export default function AttrFilter({
  // [{ key, label }] — every column the sheet could be asked about.
  // `name` is left out here: the box beside it searches names already.
  columns = [],
  // { [key]: filter } — see attrs.js for the two shapes a filter takes.
  filters = {},
  // Takes an updater, like a useState setter.
  setFilters,
  // { [key]: string[] } — what each attribute still has to offer.
  options = {},
  // Everything off. The page's, not this component's: on Matrix Master
  // it puts the grid's sort back as well.
  onClear,
}) {
  // The slots: which attribute each is asking about and how it is
  // asking. One empty one to start with, so there is always somewhere
  // to begin. An object per slot rather than two lists side by side —
  // two lists is two things to keep the same length.
  const [slots, setSlots] = useState([{ key: '', op: OPS[0][0] }]);

  const count = Object.values(filters).filter(Boolean).length;

  // An attribute already being asked about is not offered again: two
  // slots on one column would fight, the second winning silently.
  const keys = slots.map((s) => s.key);
  const attrsFor = (key) => columns
    .filter((c) => c.key !== 'name' && (c.key === key || !keys.includes(c.key)))
    .map((c) => ({ value: c.key, label: c.label }));

  const valuesFor = (key) => [
    { value: ANY, label: 'Any' },
    ...(options[key] || []).map((v) => (
      { value: v, label: v === BLANK ? BLANK_LABEL : v })),
  ];

  // What a CONTAINS box lists: the sheet's own values, which Suggest
  // narrows to the ones the fragment catches as it is typed. Advice
  // rather than a menu — the answer is the text, not a pick off it —
  // so the fragment can be read against real cells before it is
  // trusted. The blank is left out: there is no fragment inside it.
  const likeFor = (key) => (options[key] || [])
    .filter(Boolean).map((v) => ({ value: v, label: v }));

  const forget = (key) => setFilters((now) => {
    const next = { ...now };
    if (key) delete next[key];
    return next;
  });

  const askAbout = (slot, was, picked) => {
    // The attribute this slot used to ask about is no longer being
    // asked, so its answer goes too.
    forget(was);
    setSlots((now) => {
      const next = [...now];
      next[slot] = { ...next[slot], key: picked };
      // An emptied slot in the middle of the row is a gap to nowhere;
      // only the last one is kept, so there is always somewhere to start.
      return picked || next.length === 1
        ? next : next.filter((_, i) => i !== slot);
    });
  };

  // The two operators take different shapes of answer, so the old one
  // cannot be carried across: an exact value is not a fragment.
  const askHow = (slot, key, op) => {
    forget(key);
    setSlots((now) => {
      const next = [...now];
      next[slot] = { ...next[slot], op };
      return next;
    });
  };

  const answer = (key, picked) => setFilters((now) => {
    const next = { ...now };
    // "Any" is this column saying nothing, which is the filter removed
    // rather than a value to match against.
    if (picked === ANY) delete next[key]; else next[key] = [picked];
    return next;
  });

  // An empty fragment is every cell, which is the filter taken off —
  // not a filter that happens to keep everything, which would leave the
  // Clear button lit with nothing to clear.
  const answerLike = (key, text) => setFilters((now) => {
    const next = { ...now };
    if (!text) delete next[key]; else next[key] = contains(text);
    return next;
  });

  return (
    <div className="mx-bar-filter">
      {slots.map(({ key, op }, slot) => (
        // The slot's position is its identity: these are not reordered,
        // and two empty slots are not the same slot.
        // eslint-disable-next-line react/no-array-index-key
        <span className="mx-bar-pair" key={slot}>
          <Suggest
            value={key}
            options={attrsFor(key)}
            placeholder="Filter…"
            label={`Filter ${slot + 1}, which attribute`}
            empty="No attribute by that name"
            clearTo={key ? '' : undefined}
            clearTitle="Take this filter off"
            onChange={(picked) => askAbout(slot, key, picked)}
          />

          {/* Two choices, so a select rather than a box to type at:
              the typeahead is for the lists that are long enough to
              lose your place in. */}
          {key && (
            <select className="input mx-bar-op" value={op}
              aria-label={`${columns.find((c) => c.key === key)?.label} — how to match`}
              onChange={(e) => askHow(slot, key, e.target.value)}>
              {OPS.map(([how, word]) => (
                <option key={how} value={how}>{word}</option>
              ))}
            </select>
          )}

          {key && op === 'has' && (
            <Suggest
              free
              className="mx-bar-value"
              value={holds(filters[key]) ? filters[key].has : ''}
              options={likeFor(key)}
              placeholder="Any text…"
              label={`${columns.find((c) => c.key === key)?.label} contains`}
              empty="Nothing on this sheet has that in it"
              clearTo=""
              clearTitle="Any value"
              onChange={(text) => answerLike(key, text)}
            />
          )}

          {key && op !== 'has' && (
            <Suggest
              className="mx-bar-value"
              value={Array.isArray(filters[key]) ? filters[key][0] : ANY}
              options={valuesFor(key)}
              label={`${columns.find((c) => c.key === key)?.label} is`}
              empty="No value like that on this sheet"
              clearTo={ANY}
              clearTitle="Any value"
              onChange={(picked) => answer(key, picked)}
            />
          )}
        </span>
      ))}

      {/* Only once the last slot is answering something: a row of empty
          pickers is a row of nothing. */}
      {slots[slots.length - 1].key && (
        <button type="button" className="btn-chip ghost"
          onClick={() => setSlots((was) => [...was, { key: '', op: OPS[0][0] }])}
          title="Narrow it further">
          <Plus size={14} /> Add filter
        </button>
      )}

      {count > 0 && (
        <button type="button" className="btn-chip ghost"
          onClick={() => { onClear(); setSlots([{ key: '', op: OPS[0][0] }]); }}
          title={count === 1 ? 'Show every style again'
            : `${count} filters — show every style again`}>
          <X size={14} /> Clear{count > 1 ? ` (${count})` : ''}
        </button>
      )}
    </div>
  );
}
