import { createContext, useCallback, useContext, useEffect, useRef, useState }
  from 'react';
import { CalendarDays, Check, CheckCircle2, AlertCircle, ChevronDown, ShieldCheck } from 'lucide-react';
import { cellState } from '../session.js';
import { roundFixed } from '../format.js';

/* ---------------- Toast ---------------- */

const ToastContext = createContext(() => {});

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    // Something that went wrong is a sentence to read and act on, so it
    // stays about twice as long as "Saved".
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)),
      type === 'error' ? 7000 : 3200);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="toast-wrap" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.type === 'success' ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/* ---------------- A panel to read ---------------- */

/**
 * Something to look at over the page, with nothing to answer. As every
 * dialog here: Escape or a press outside is the way out, Tab stays inside,
 * and what opened it has the focus again afterwards.
 */
export function Panel({ label, onClose, className = '', children }) {
  const box = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [before] = useState(() => document.activeElement);
  useEffect(() => {
    box.current?.focus();
    const key = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        close.current();
        return;
      }
      if (e.key !== 'Tab') return;
      if (!box.current) return;
      const all = [...box.current.querySelectorAll('button:not([disabled]), select, input:not([disabled])')];
      const at = all.indexOf(document.activeElement);
      const leaves = e.shiftKey ? at <= 0 : at === all.length - 1;
      if (!all.length || !leaves) return;
      e.preventDefault();
      all[e.shiftKey ? all.length - 1 : 0].focus();
    };
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('keydown', key, true);
      if (before?.isConnected) before.focus?.();
    };
  }, [before]);
  return (
    <div className="dialog-backdrop panel-back"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog panel${className ? ` ${className}` : ''}`} ref={box} tabIndex={-1}
        role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

/* ---------------- Confirm dialog ---------------- */

export function ConfirmDialog({ open, ...rest }) {
  return open ? <OpenDialog {...rest} /> : null;
}

/* The dialog while it is up. Its own component so that it is made fresh
   each time: what had the focus before is remembered as it opens and given
   the focus back as it closes. */
function OpenDialog({ title, message, confirmLabel = 'Yes, continue',
  cancelLabel = 'Cancel',
  danger = false, onConfirm, onCancel, altLabel, onAlt, busy = false, wide = false,
  children }) {
  const box = useRef(null);
  const [before] = useState(() => document.activeElement);
  // Taken here and not with autoFocus: strict mode runs an effect, undoes it
  // and runs it again, and undoing this one hands the focus back.
  useEffect(() => {
    box.current?.querySelector('[data-first]')?.focus();
    return () => { if (before?.isConnected) before.focus?.(); };
  }, [before]);

  // Escape is "no", as it is on every other panel in the app, and Tab goes
  // round the buttons rather than off into the page behind them.
  const live = useRef({});
  live.current = { onCancel, busy };
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        if (!live.current.busy) live.current.onCancel();
        return;
      }
      if (e.key !== 'Tab') return;
      const all = [...(box.current?.querySelectorAll('button:not([disabled]), input:not([disabled])') || [])];
      if (all.length === 0) return;
      const at = all.indexOf(document.activeElement);
      const next = e.shiftKey ? at - 1 : at + 1;
      e.preventDefault();
      all[(next + all.length) % all.length].focus();
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, []);

  // A third way out, for when the choice is not really yes-or-no. The discard
  // prompt offered "lose the work" or "stay here", and the thing most people
  // wanted — save it and go — was not on the dialog at all.
  const hasAlt = !!(altLabel && onAlt);
  return (
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className={`dialog${hasAlt ? ' has-three' : ''}${wide ? ' is-wide' : ''}`} ref={box}
        role="alertdialog" aria-modal="true" aria-label={title}>
        <h3>{title}</h3>
        <p>{message}</p>
        {children}
        <div className="dialog-actions">
          {/* Named by the caller when "Cancel" would be the wrong word for
              it. Cancelling a prompt that offers to clear a flag leaves the
              flag up, which is a choice about the style and not a decision
              to abandon — so the button says what it does. */}
          {/* And it holds the focus when the other answer destroys
              something: Enter pressed out of habit must not delete a style
              (28 Dec 2026). */}
          <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}
            data-first={(danger && !hasAlt) || undefined}>
            {cancelLabel}
          </button>
          <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-save'}`}
            onClick={onConfirm} disabled={busy}
            data-first={(!danger && !hasAlt) || undefined}>
            {confirmLabel}
          </button>
          {/* Last, so the safe action holds the rightmost slot and the focus.
              With only two buttons the destructive one is the answer to the
              question and belongs there; once there is something better to do
              than lose the work, it should not be what Enter reaches. */}
          {hasAlt && (
            <button type="button" className="btn btn-save" onClick={onAlt}
              disabled={busy} autoFocus>
              {busy ? 'Saving…' : altLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Field wrappers ---------------- */

/**
 * `wanted` paints the box yellow: this field is empty and something on
 * screen has made it matter — a style that sells on SY with no SY
 * collection, a Different SY name ticked with no name under it.
 *
 * The same yellow the eight sections use, and for the same reason: the
 * thing that wants an answer is the BOX, not the question above it. Pass
 * a string and it is the title, so hovering says WHY this one is asking
 * rather than leaving somebody to work it out.
 *
 * Only where the answer is genuinely wanted. Every field in this editor is
 * empty on most styles — finishing on all 1,675, the gauge on 1,674 — and
 * a card painted yellow in eight places says nothing at all.
 */
/**
 * `wanted` for an ordinary field: empty hands back the REASON, filled
 * hands back false.
 *
 * One function because every section asks the same question of a
 * different key, and six copies of `value === '' || value == null` is six
 * chances to disagree about what empty means. 0 is a value, not a blank —
 * a box weighing 0 kg has been answered.
 */
export const ask = (value, why) => (value === '' || value == null ? why : false);

export function Field({ label, hint, aside, wanted = false, className = '', children }) {
  return (
    <div
      className={`field${wanted ? ' is-wanted' : ''}${className ? ` ${className}` : ''}`}
      title={typeof wanted === 'string' ? wanted : undefined}>
      {/* `aside` rides on the label's line — a switch that belongs to
          this field and nothing else. Beside the <label>, never inside
          it: a label nested in a label is a click target that fights
          the one it is in. Wrapped only when there IS one, so every
          other field keeps the markup `.field > label` is written for. */}
      {aside
        ? (
          <div className="field-head">
            {label && <label>{label}</label>}
            {aside}
          </div>
        )
        : label && <label>{label}</label>}
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function TextInput({ value, onChange, ...rest }) {
  return (
    <input className="input" value={value ?? ''}
      onChange={(e) => onChange(e.target.value)} {...rest} />
  );
}

/**
 * `wanted` here is the Field's, on a box that has no Field around it — the
 * Packaging measures a garment in a table, and a <td> is not a field.
 * Same class, same colour, same meaning: this one is empty and somebody is
 * waiting for it.
 */
export function NumberInput({ value, onChange, decimals, wanted = false,
  className = '', ...rest }) {
  const [editing, setEditing] = useState(false);

  // `decimals` rounds what is shown, never what is stored. A yarn percentage
  // is held to six decimals because the sheet keeps it as a fraction
  // (0.97933884 -> 97.933884%) and the percentages have to total 100, so
  // rounding the value itself would break the BOM. Focusing gives the full
  // number back to edit.
  const round = decimals != null && !editing
    && value !== '' && value != null && !Number.isNaN(Number(value));
  const shown = round ? roundFixed(value, decimals) : (value ?? '');

  return (
    <input type="number" inputMode="decimal" step="any"
      title={typeof wanted === 'string' ? wanted : undefined}
      {...rest}
      className={`input${wanted ? ' is-wanted' : ''}${className ? ` ${className}` : ''}`}
      value={shown}
      onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)}
      onChange={(e) => onChange(e.target.value)} />
  );
}

/** "2026-07-01" as "01 - July - 2026": the month by name, never a number. */
const longDate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  const at = new Date(2000, m - 1, 1);
  const month = at.toLocaleDateString('en-GB', { month: 'long' });
  return `${String(d).padStart(2, '0')} - ${month} - ${y}`;
};

/**
 * A date, written with its month by name. The browser's own date box writes
 * numbers and cannot be told otherwise, so it lies unseen on top of the
 * words: it still opens the calendar and takes typing.
 */
export function DateInput({ value, onChange, ...rest }) {
  const open = (e) => {
    try { e.currentTarget.showPicker?.(); } catch { /* the browser opens it itself */ }
  };
  return (
    <span className="date-box">
      <span className="input date-text" aria-hidden="true">
        <span>{value ? longDate(value) : ''}</span>
        <CalendarDays size={16} />
      </span>
      <input type="date" {...rest} value={value || ''} onClick={open}
        onChange={(e) => onChange(e.target.value)} />
    </span>
  );
}

/** A from/to pair. Sales are always asked for over a period, never a day. */
export function DateRange({ value = {}, onChange }) {
  const set = (k) => (v) => onChange({ ...value, [k]: v });
  return (
    <div className="date-range">
      <DateInput aria-label="From" value={value.from}
        max={value.to || undefined} onChange={set('from')} />
      <span className="date-sep">to</span>
      <DateInput aria-label="To" value={value.to}
        min={value.from || undefined} onChange={set('to')} />
    </div>
  );
}


export function PriceInput({ value, onChange, ...rest }) {
  return (
    <div className={`price-input${rest.disabled ? ' is-disabled' : ''}`}>
      <span className="currency">$</span>
      <input className="input" type="number" inputMode="decimal" step="any" min="0"
        value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />
    </div>
  );
}

/**
 * A checkbox.
 *
 * `tone` makes it a channel box instead of a plain one: a filled circle in
 * that channel's colour, with no tick in it. Red is SY and pink is 000
 * everywhere else in the app — the Matrix number cell, the repeat circles on
 * a card — so the box that SETS the channel is drawn the same way as every
 * box that reports it. A tick would say only "on", which is the one thing the
 * label beside it already says.
 *
 * Checked is still a fill against an outline, so it does not rest on telling
 * red from pink.
 */
/**
 * A press that only changes what is SHOWN: a tab, a part of a drawing.
 *
 * Not a <button>, on purpose. The style editor shuts a section with one
 * <fieldset disabled>, which stops every real button inside it, and somebody
 * who may only read still has to be able to turn the page.
 */
export function ViewButton({ onClick, role = 'button', children, ...rest }) {
  return (
    <span role={role} tabIndex={0} onClick={onClick} {...rest}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(e); }
      }}>
      {children}
    </span>
  );
}

export function CheckBox({ label, checked, onChange, tone = null,
  disabled = false, title = undefined, small = false, className = '' }) {
  return (
    <label
      className={`check${tone ? ` check-${tone}` : ''}`
        + `${small ? ' check-sm' : ''}${disabled ? ' is-off' : ''}`
        + `${className ? ` ${className}` : ''}`}
      title={title}
    >
      <input type="checkbox" checked={!!checked} disabled={disabled}
        onChange={(e) => onChange(e.target.checked)} />
      <span className="box">{!tone && <Check size={17} strokeWidth={3.2} />}</span>
      {label}
    </label>
  );
}

/* ---------------- CheckBox with a list behind it ----------------
 * A CheckBox that also carries a caret. The box is the whole block on or
 * off, as before; the caret opens a list of the parts, so a block can be
 * narrowed to the few rows somebody is working from instead of being all
 * or nothing.
 *
 * `picked` is null for all of them and an array of keys for a subset —
 * null rather than the full list, so a part added later is shown by
 * default rather than hidden from everyone who ever opened this menu.
 */
export function CheckBoxMenu({ label, checked, onChange, title,
  items = [], picked = null, onPick }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  // mousedown, not click: a press that starts outside has already decided
  // to leave, and waiting for the release leaves the list over whatever
  // was aimed at.
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  const all = picked === null;
  const on = (k) => all || picked.includes(k);
  const count = all ? items.length : picked.length;

  const toggle = (k, want) => {
    const next = items.map((i) => i.key).filter((i) => (i === k ? want : on(i)));
    // Back to every one of them is stored as null, not as the full list.
    onPick(next.length === items.length ? null : next);
  };

  return (
    <span className="checkmenu" ref={box}>
      <CheckBox label={label} checked={checked} onChange={onChange}
        title={title} />
      <button type="button"
        className={`checkmenu-caret${all ? '' : ' is-some'}`}
        aria-expanded={open}
        aria-label={`Choose which to show under ${label}`}
        title={all ? `Showing all ${items.length}`
                   : `Showing ${count} of ${items.length}`}
        onClick={() => setOpen((v) => !v)}>
        {!all && <span className="checkmenu-count">{count}</span>}
        <ChevronDown size={13} strokeWidth={2.6} />
      </button>

      {open && (
        <div className="checkmenu-list" role="group" aria-label={label}>
          <button type="button" className="checkmenu-all"
            onClick={() => onPick(all ? [] : null)}>
            {all ? 'None' : 'All'}
          </button>
          {items.map((it) => (
            <CheckBox key={it.key} small label={it.label}
              className="checkmenu-item"
              checked={on(it.key)}
              onChange={(v) => toggle(it.key, v)} />
          ))}
        </div>
      )}
    </span>
  );
}

/* ---------------- Combobox ----------------
 * Dropdown-first input: staff pick from the list instead of typing.
 * Typing filters the list; when `allowNew`, an unknown value can be
 * added with one click and is saved for next time.
 *
 * Enter takes the first match. With `enterAdds` it takes what was typed
 * instead, and "+ Add" heads the list to say so: for a box whose new values
 * are often part of an old one, such as a colour (26 Dec 2026).
 *
 * With `offerNew`, and `allowNew` off, a new value is taken only when "+ Add"
 * is pressed or entered: half a word left in the box is never kept
 * (ProtoTap's Collection, 31 Dec 2026).
 */
export function Combo({ value, onChange, options = [], placeholder,
  allowNew = true, enterAdds = false, offerNew = false, onSelect, disabled = false, title, tagOf = null }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(null); // null = show saved value
  const blurTimer = useRef(null);

  const shown = query === null ? (value ?? '') : query;
  const q = (query ?? '').toLowerCase();
  const filtered = query
    ? options.filter((o) => o.toLowerCase().includes(q))
    : options;
  const same = options.find((o) => o.toLowerCase() === q.trim());
  const exact = same !== undefined;
  const mayAdd = allowNew || offerNew;

  const pick = (v) => {
    onChange(v);
    onSelect?.(v);
    setQuery(null);
    setOpen(false);
  };

  const add = mayAdd && query && query.trim() && !exact && (
    <button type="button" className="combo-option add"
      onMouseDown={(e) => { e.preventDefault(); pick(query.trim()); }}>
      + Add “{query.trim()}”
    </button>
  );

  return (
    <div className="combo"
      onBlur={() => { blurTimer.current = setTimeout(() => { setOpen(false); setQuery(null); }, 120); }}
      onFocus={() => clearTimeout(blurTimer.current)}>
      <input
        className="input"
        value={shown}
        placeholder={disabled ? '' : placeholder}
        // Locked, not hidden or cleared: the value is real and comes
        // straight back if whatever shut it is turned on again. The
        // placeholder goes with it, because an empty locked box
        // suggesting what to type is an invitation it will refuse.
        disabled={disabled}
        title={title}
        onFocus={() => { if (!disabled) setOpen(true); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); if (allowNew) onChange(e.target.value); }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { setOpen(false); setQuery(null); }
          if (e.key === 'Enter') {
            e.preventDefault();
            if (enterAdds && allowNew && query?.trim()) pick(same ?? query.trim());
            else if (filtered.length > 0 && query) pick(filtered[0]);
            else if (mayAdd && query?.trim()) pick(query.trim());
            else setOpen(false);
          }
        }}
      />
      {open && !disabled && (
        <div className="combo-list" role="listbox">
          {enterAdds && add}
          {filtered.slice(0, 80).map((o) => (
            <button type="button" key={o}
              className={`combo-option ${o === value ? 'hl' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); pick(o); }}>
              {/* A tag, never part of the value: it says which list the
                  option comes from, and what gets stored is the name
                  alone. */}
              {tagOf?.(o) && <span className="combo-tag">{tagOf(o)}</span>}
              {o}
            </button>
          ))}
          {!enterAdds && add}
          {filtered.length === 0 && (!mayAdd || !query) && (
            <div className="combo-empty">No options yet</div>
          )}
        </div>
      )}
    </div>
  );
}


/**
 * A field that says whether anybody has checked it.
 *
 * Three states and one rule: yellow means it is YOUR turn. An empty box is
 * the enterer's turn, a filled one nobody has confirmed is the checker's,
 * and grey is everyone's "this has been checked". Operator and guest can
 * act on neither, so they are never nagged — see cellState in session.js
 * for the table.
 *
 * Confirmed means "confirmed AT THIS VALUE". `marks` carries the text that
 * was approved; a figure edited since no longer matches it and goes back to
 * wanting a look, without the edit having to be noticed anywhere. That is
 * also why the confirm button sends the value it can see: whatever is on
 * screen is what is being approved.
 *
 * `field` is the form key, which is also the key in field_marks. Everything
 * else — the label, the hint, the control — is the ordinary Field.
 */
export function MarkedField({
  section, field, value, marks, session, onConfirm,
  label, hint, children,
}) {
  const mark = marks?.find((m) => m.section === section && m.field === field);
  const filled = !(value === '' || value == null);
  // The value as text, the way it was stored: a number typed as 2 and read
  // back as "2" is the same answer, and must not read as an edit.
  const confirmed = !!mark && String(mark.value) === String(value ?? '');
  const state = cellState(session, { filled, confirmed });
  const may = typeof onConfirm === 'function';

  return (
    <Field
      className={`marked is-${state}`}
      label={label}
      hint={hint}
      aside={may && filled ? (
        <button type="button" className="mark-go"
          title={confirmed
            ? `Confirmed by ${mark.confirmed_by}. Press to take that off.`
            : 'Confirm this figure is right'}
          onClick={() => onConfirm(field, confirmed ? null : String(value ?? ''))}>
          <ShieldCheck size={12} aria-hidden="true" />
          {confirmed ? 'Confirmed' : 'Confirm'}
        </button>
      ) : (confirmed ? (
        // Everyone else is told who checked it, and cannot undo it.
        <span className="mark-done" title={`Confirmed by ${mark.confirmed_by}`}>
          <ShieldCheck size={12} aria-hidden="true" /> Checked
        </span>
      ) : null)}
    >
      {children}
    </Field>
  );
}
