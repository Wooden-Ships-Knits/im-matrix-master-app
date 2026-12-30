import { Field, MarkedField, NumberInput, ask } from '../components/ui.jsx';
import { KNIT_PANELS, knitPatch, knitSummed, opsTotal, panelMissing, targetChanged } from '../ops.js';

/**
 * Minutes per operation: what the operation is given, and what the labour
 * cost is built from. The season carries a standard for each operation, but
 * the minutes really do differ per style — Rihanna takes 30 minutes to link
 * where the standard is 26, and 26 to finish where the standard is 22.
 * Leaving the box empty uses the standard; 0 means the operation is not used
 * on this style.
 *
 * One box and no word over it, since 30 Dec 2026: "we dont need target and
 * actual. just need one". From 11 Dec there were two, and the Actual was
 * entered and checked here. It is on the Time Testing page, which still
 * writes it; this screen neither shows it nor sends it.
 *
 * The knitting minutes stand above the grid since 28 Dec 2026 ("move this to
 * operations"; they were the first box on Yarn). A box of their own and not
 * a row: they are one figure with no season standard, and they are costed
 * on the machine's rate, not the operators'.
 *
 * Later the same day the figure stopped being typed: it is the sum of the
 * five panels beside it, and a style that had one before keeps it until its
 * first panel is entered (ops.js, KNIT_PANELS).
 */
export default function OperationsSection({
  form, update, marks = null, session = null, onConfirm = null,
}) {
  const rows = form.operations || [];

  const setMinutes = (code) => (v) =>
    update({
      operations: rows.map((o) => (o.code === code ? { ...o, minutes: v } : o)),
    });

  const total = opsTotal(rows);
  const knit = Number(form.knit_minutes_dev || 0);
  const summed = knitSummed(form);

  /* Enter goes on to the next operation's box, and off the last one. */
  const down = (e) => {
    if (e.key !== 'Enter') return;
    const boxes = [...e.currentTarget.closest('.ops-grid').querySelectorAll('input')];
    const next = boxes[boxes.indexOf(e.currentTarget) + 1];
    e.preventDefault();
    if (!next) { e.currentTarget.blur(); return; }
    next.focus();
    next.select();
  };

  /* Filed under "yarn", where it was first checked: the mark is kept by that
     word, and every check already made would be lost under a new one. */
  const knitting = (
    <div className="form-grid ops-knit">
      <MarkedField section="yarn" field="knit_minutes_dev" value={form.knit_minutes_dev}
        marks={marks} session={session} onConfirm={onConfirm}
        label="Knit minutes / pc"
        hint={summed || !knit ? 'The panels added up' : 'Entered before the panels'}>
        <input className="input ops-knit-sum" readOnly tabIndex={-1}
          value={form.knit_minutes_dev ?? ''} placeholder="0"
          title="Worked out from the panels, not typed. Drives the knitting cost" />
      </MarkedField>
      {KNIT_PANELS.map(([key, label]) => (
        <Field key={key} label={label}
          wanted={panelMissing(form, key) && ask(form[key], 'Minutes to knit it. 0 if the garment has none')}>
          <NumberInput value={form[key]} min="0" aria-label={label}
            onChange={(v) => update(knitPatch(form, key, v))} />
        </Field>
      ))}
    </div>
  );

  if (rows.length === 0) {
    return (
      <div>
        {knitting}
        <p className="muted" style={{ margin: 0 }}>
          Save the style to set its operation minutes.
        </p>
      </div>
    );
  }

  return (
    <div>
      {knitting}
      <div className="ops-grid">
        {rows.map((o) => (
          <div className="ops-row" key={o.code}>
            <div className="ops-name">
              <span className="ops-label">
                {o.name}
                {targetChanged(o) && <span className="ops-flag">changed</span>}
              </span>
            </div>
            <NumberInput
              value={o.minutes ?? ''}
              min="0"
              aria-label={`${o.name}, minutes`}
              onKeyDown={down}
              onChange={setMinutes(o.code)}
              // Only where there is a standard to fall back on. What a grey
              // figure is, the note under the grid says.
              placeholder={
                o.default_minutes != null ? String(o.default_minutes) : undefined
              }
            />
          </div>
        ))}
      </div>

      <div className="ops-total">
        <span>
          {total.toFixed(2)} min of operations
          {knit > 0 && <> + {knit} min knitting</>}
        </span>
        <b>{(total + knit).toFixed(2)} min total</b>
      </div>
      <p className="calc-note">
        An empty box uses the season standard shown in grey. 0 means the
        operation is not used on this style. The labour cost on the Pricing
        screen follows these minutes.
      </p>
    </div>
  );
}
