import { Field } from '../components/ui.jsx';
import { hangTagFor } from '../hangtag.js';
import { FIXED } from '../fixed.js';
import { dutyOf, hsCodeFor } from '../customs.js';

/**
 * How the style ships and clears customs.
 *
 * Only the note is typed. The hang tag went first (hangtag.js, 14 Dec 2026)
 * and the other four on 25 Dec 2026: "if the value is always the same then
 * it is not needed to be the field for data entry". All of it is read off
 * the FORM, so it is right on a style that has not been saved yet and
 * changes as the season, the content code or the yarn is changed.
 *
 * So nothing here is asked for in yellow. A duty category that cannot be
 * worked out is waiting on the content code or the yarn, and says so.
 */
export default function ShippingSection({ form, update }) {
  const duty = dutyOf(form);
  const yarn = String(form.material || '').trim();

  return (
    <div className="form-grid">
      <Field label="Ship via" hint="The same on every style">
        <input className="input" readOnly tabIndex={-1} value={FIXED.ship_via}
          aria-label="Ship via, set automatically"
          title="The same on every style and not typed in" />
      </Field>
      <Field label="HS code" hint="Follows the duty category">
        <input className="input" readOnly tabIndex={-1} value={hsCodeFor(duty)}
          placeholder="Waiting for the duty category"
          aria-label="HS code, set by the duty category"
          title="The HS code follows the duty category and is not typed in" />
      </Field>
      <Field label="Duty category"
        hint={duty ? 'Set by the content code, or the yarn if there is none'
          : yarn ? `No rule for ${yarn} yet — enter the content code`
            : 'Enter the content code or the yarn first'}>
        <input className="input" readOnly tabIndex={-1} value={duty}
          placeholder="Waiting for the content code"
          aria-label="Duty category, set by the content code or the yarn"
          title="The duty category follows the content code and is not typed in" />
      </Field>
      <Field label="Hang tag" hint="Set by the season — Spring or Fall">
        <input className="input" readOnly tabIndex={-1}
          value={hangTagFor(form.season)} placeholder="Follows the season"
          aria-label="Hang tag, set by the season"
          title="The hang tag follows the season and is not typed in" />
      </Field>
      <Field label="Special customer order instructions" hint="The same on every style">
        <input className="input" readOnly tabIndex={-1} value={FIXED.special_instructions}
          aria-label="Special customer order instructions, set automatically"
          title="The same on every style and not typed in" />
      </Field>
      {/* Not asked. A note is a thing somebody had to say, and an empty
          one means there was nothing — which is not a gap. */}
      <Field label="Notes">
        <textarea className="input" value={form.notes}
          onChange={(e) => update({ notes: e.target.value })}
          placeholder="Anything the team should know" />
      </Field>
    </div>
  );
}
