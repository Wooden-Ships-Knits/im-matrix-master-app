import { ask, Field, Combo } from '../components/ui.jsx';

/** How the style ships and clears customs. */
export default function ShippingSection({ form, update, meta }) {
  const field = (k) => (v) => update({ [k]: v });
  const opts = meta?.options || {};

  return (
    <div className="form-grid">
      {/* Yellow means it is your turn — see `ask` in components/ui.jsx.
          Every field on this screen is empty on all but ten styles in the
          book, so this section reads almost entirely yellow today. That is
          the backlog, drawn rather than described. */}
      <Field label="Ship via"
        wanted={ask(form.ship_via, 'How the garment travels — the freight'
          + ' quote and the lead time both start here')}>
        <Combo value={form.ship_via} onChange={field('ship_via')}
          options={opts.ship_via || []} placeholder="e.g. SEA OR AIR OK" />
      </Field>
      <Field label="HS code" hint="Harmonised tariff code"
        wanted={ask(form.hs_code, 'The tariff code customs clears the'
          + ' garment on. Nothing ships without one.')}>
        <Combo value={form.hs_code} onChange={field('hs_code')}
          options={opts.hs_code || []} placeholder="e.g. 6110.20.2020" />
      </Field>
      <Field label="Duty category"
        wanted={ask(form.duty_category, 'What the duty is charged at, which'
          + ' follows the content — and the content codes are not loaded'
          + ' yet either')}>
        <Combo value={form.duty_category} onChange={field('duty_category')}
          options={opts.duty_category || []} placeholder="e.g. 345" />
      </Field>
      <Field label="Hang tag"
        wanted={ask(form.hang_tag, 'Which tag goes on the garment')}>
        <Combo value={form.hang_tag} onChange={field('hang_tag')}
          options={opts.hang_tag || []} placeholder="e.g. #1 PALM + XSMALL WHITE TAG" />
      </Field>
      <Field label="Special customer order instructions"
        wanted={ask(form.special_instructions, 'Anything the factory has to'
          + ' do differently for this one. "AS USUAL" is an answer.')}>
        <textarea className="input" value={form.special_instructions}
          onChange={(e) => field('special_instructions')(e.target.value)}
          placeholder="e.g. AS USUAL. NOTHING SPECIAL" />
      </Field>
      {/* Not asked. A note is a thing somebody had to say, and an empty
          one means there was nothing — which is not a gap. */}
      <Field label="Notes">
        <textarea className="input" value={form.notes}
          onChange={(e) => field('notes')(e.target.value)}
          placeholder="Anything the team should know" />
      </Field>
    </div>
  );
}
