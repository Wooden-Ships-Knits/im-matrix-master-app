import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

/**
 * Pick one of a closed list, by typing at it.
 *
 * A select makes you hunt a list of ninety yarn types with the mouse. A
 * plain text box lets you type "ragln" and shows an empty sheet, which
 * reads as an empty season rather than a typo. This is the third thing:
 * you type, and what you are typing towards is listed under your hand.
 *
 * CLOSED, deliberately. `Combo` in ui.jsx is the other half of the pair —
 * it INVENTS values, because the style editor's fields are whatever the
 * team writes in them. These options are the season's own words, read
 * off the rows on screen, and a value that is not among them matches
 * nothing. So the typing narrows and only a pick commits; leaving the box
 * half-typed puts the chosen label back rather than filtering on a
 * fragment.
 *
 * It owns no answer, only the typing. The page holds what is chosen.
 */
export default function Suggest({
  // The chosen option's value. Compared with ===, so the caller's own
  // sentinel for "no answer" works as well as a real one.
  value,
  onChange,
  // [{ value, label }]. Labels are what is searched and shown; values
  // are what comes back.
  options = [],
  placeholder = '',
  label,
  // What to say when the typing matches nothing in the list.
  empty = 'Nothing matches',
  // Typing IS the answer, and the list is only advice. For CONTAINS,
  // where "cotton" is a real answer that is not one of the values —
  // it is the thing several of them have in common. Off, the list is
  // closed and only a pick commits.
  free = false,
  className = '',
  // The X that puts the answer back to `value` of this. Left off, there
  // is no X — a slot that must always answer something.
  clearTo,
  clearTitle = 'Clear',
}) {
  // null is "show me what is chosen"; a string is what is being typed.
  // Two states rather than one, so an empty box is not read as a chosen
  // blank — and so Escape has something to go back to.
  const [typed, setTyped] = useState(null);
  const [open, setOpen] = useState(false);
  // Which row Enter would take. -1 is none: the first ArrowDown lands on
  // the first row rather than the second.
  const [hi, setHi] = useState(-1);
  const box = useRef(null);
  const list = useRef(null);
  const listId = useId();

  const chosen = options.find((o) => o.value === value);
  const shown = typed !== null ? typed
    : (free ? (value ?? '') : (chosen?.label ?? ''));

  const matches = useMemo(() => {
    // Before a key is pressed there is nothing typed, but a free box
    // already holds an answer — and the list under it has to be what
    // THAT catches, or opening it would offer every value back.
    const q = String(typed ?? (free ? value : '') ?? '').trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => String(o.label).toLowerCase().includes(q));
  }, [options, typed, free, value]);

  // Keep the highlight on a row that still exists: narrowing the list
  // from under a highlight of 7 would otherwise leave Enter pointing at
  // nothing.
  useEffect(() => { setHi((was) => (was >= matches.length ? -1 : was)); }, [matches.length]);

  // Follow the keyboard down a list taller than its box.
  useEffect(() => {
    if (!open || hi < 0) return;
    list.current?.children[hi]?.scrollIntoView({ block: 'nearest' });
  }, [hi, open]);

  const shut = () => { setOpen(false); setTyped(null); setHi(-1); };

  const pick = (option) => {
    onChange(option.value);
    shut();
  };

  return (
    <div
      className={`sug${className ? ` ${className}` : ''}`}
      ref={box}
      // Closed when the focus genuinely leaves — not when it moves to
      // the X beside the box, which is inside it.
      onBlur={(e) => { if (!box.current?.contains(e.relatedTarget)) shut(); }}
    >
      <input
        className="input sug-input"
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && hi >= 0 ? `${listId}-${hi}` : undefined}
        aria-label={label}
        // The chosen value, because the box is narrower than the words
        // the season uses — "Jersey + Intarsia 1x1" arrives truncated and
        // this is the only way to read the end of it. What the slot is
        // FOR when there is nothing in it yet.
        title={shown || label}
        value={shown}
        placeholder={placeholder}
        // Selected on focus, so typing replaces the answer that is there
        // rather than being appended to the end of it.
        onFocus={(e) => { setOpen(true); e.target.select(); }}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setTyped(e.target.value); setOpen(true); setHi(-1);
          // Free typing answers as it goes; a closed list waits for a
          // pick, or "ragln" would filter the sheet down to nothing.
          if (free) onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) { setOpen(true); return; }
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setHi((was) => {
              if (!matches.length) return -1;
              const next = was + step;
              // Stops at both ends rather than wrapping: a list that
              // jumps from the last row back to the first loses the
              // reader's place.
              return Math.max(0, Math.min(matches.length - 1, next));
            });
            return;
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            // No highlight means the one thing left after typing —
            // which is what typing until there is one is for.
            const take = hi >= 0 ? matches[hi] : (typed !== null && matches.length === 1
              ? matches[0] : null);
            if (take) pick(take); else shut();
            return;
          }
          // Escape puts the chosen label back; a second one is the
          // browser's to handle (clearing a search box, leaving a dialog).
          if (e.key === 'Escape' && (open || typed !== null)) { e.stopPropagation(); shut(); }
          if (e.key === 'Tab') shut();
        }}
      />

      {clearTo !== undefined && value !== clearTo ? (
        <button type="button" className="sug-clear" title={clearTitle}
          aria-label={clearTitle}
          onClick={() => { onChange(clearTo); shut(); }}>
          <X size={13} />
        </button>
      ) : (
        <ChevronDown className="sug-caret" size={13} aria-hidden="true" />
      )}

      {open && (
        <ul className="sug-list" id={listId} role="listbox" ref={list}
          aria-label={label}>
          {matches.length === 0 && <li className="sug-none">{empty}</li>}
          {matches.map((o, i) => (
            <li key={String(o.value)} id={`${listId}-${i}`} role="option"
              aria-selected={o.value === value}>
              <button
                type="button"
                className={`sug-opt${i === hi ? ' hl' : ''}${o.value === value ? ' on' : ''}`}
                // Mouse DOWN, prevented: the click would otherwise blur
                // the input first and shut the list out from under it.
                onMouseDown={(e) => { e.preventDefault(); pick(o); }}
              >
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
