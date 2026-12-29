import { ShieldCheck } from 'lucide-react';
import { Field, MarkedField, NumberInput, ask } from '../components/ui.jsx';
import {
  KNIT_PANELS, OPS_COLUMNS, actualGap, actualState, actualValue, knitPatch, knitSummed, knitTimed,
  opsTotals, panelMissing, targetChanged,
} from '../ops.js';

/**
 * Minutes per operation, twice: what the operation is given, and what it
 * took.
 *
 * Asked for on 11 Dec 2026: "make two columns on each parts. name it Actual
 * and Target. the flow is the team set the actual target first then later in
 * time testing they will input it."
 *
 * TARGET is the figure this section always held, and what the labour cost is
 * built from. The season carries a standard for each operation, but the
 * minutes really do differ per style — Rihanna takes 30 minutes to link where
 * the standard is 26, and 26 to finish where the standard is 22. Leaving the
 * box empty uses the standard; 0 means the operation is not used on this
 * style.
 *
 * ACTUAL is typed in later, off the time test. It is a record beside the
 * target and nothing reads it for a cost: empty means not timed yet.
 *
 * Since 11 Dec 2026 the Actual is entered and then checked, like a yarn
 * figure (ops.js, actualState): yellow while an operation in use has none,
 * white once the data entry account has typed it, yellow again for the
 * checking account until it is confirmed, grey after. Under the name, how
 * far it is from the Target: over wants a review, faster is said in green.
 *
 * The knitting minutes stand above the grid since 28 Dec 2026 ("move this to
 * operations"; they were the first box on Yarn). A box of their own and not
 * a row: they are one figure with no Target and no season standard, and they
 * are costed on the machine's rate, not the operators'.
 *
 * Later the same day the figure stopped being typed: it is the sum of the
 * five panels beside it, and a style that had one before keeps it until its
 * first panel is entered (ops.js, KNIT_PANELS).
 */
export default function OperationsSection({
  form, update, marks = null, session = null, onConfirm = null,
}) {
  const rows = form.operations || [];

  const setCell = (code, key) => (v) =>
    update({
      operations: rows.map((o) => (o.code === code ? { ...o, [key]: v } : o)),
    });

  const { target, actual, timed, due } = opsTotals(rows);
  const knit = Number(form.knit_minutes_dev || 0);
  const summed = knitSummed(form);
  const timedKnit = knitTimed(form);

  /* Enter goes on to the next operation's box OF THE SAME KIND.
     The two columns are filled at different times — every target first, the
     actuals weeks later — so the next box wanted is never the one beside
     this one. The editor's own Enter (StyleEditor, nextBox) walks the boxes
     in the order they are written, which here would be actual, target,
     actual, target. It stands down when the default has been prevented,
     which is how a Combo keeps Enter too. */
  const down = (e) => {
    if (e.key !== 'Enter') return;
    const boxes = [...e.currentTarget.closest('.ops-grid')
      .querySelectorAll(`input[data-col="${e.currentTarget.dataset.col}"]`)];
    const next = boxes[boxes.indexOf(e.currentTarget) + 1];
    e.preventDefault();
    if (!next) { e.currentTarget.blur(); return; }
    next.focus();
    next.select();
  };

  /* Filed under "yarn", where it was first checked: the mark is kept by that
     word, and every check already made would be lost under a new one.
     Under the boxes, what the time test timed of the knitting: the paper
     form's ten panels, sent by the time test and typed nowhere. */
  const knitting = (<>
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
    {timedKnit && (
      <p className="calc-note" style={{ margin: '0 0 14px' }}>Actual {timedKnit.minutes} min knitting: {timedKnit.panels}</p>
    )}
  </>);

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
        {Array.from({ length: OPS_COLUMNS }, (_, k) => (
          <div className="ops-row ops-head" key={`head-${k}`} aria-hidden="true">
            <span className="ops-name" />
            <span className="ops-col">Actual</span>
            <span className="ops-col">Target</span>
          </div>
        ))}
        {rows.map((o) => {
          const state = actualState(o, session, marks);
          const value = actualValue(o);
          const mark = state === 'confirmed'
            ? marks.find((m) => m.section === 'operations' && m.field === o.code) : null;
          const gap = actualGap(o);
          return (
            <div className="ops-row" key={o.code}>
              <div className="ops-name">
                <span className="ops-label">
                  {o.name}
                  {targetChanged(o) && <span className="ops-flag">changed</span>}
                </span>
                {/* Asked for on 11 Dec 2026: longer than the Target "needs
                    review", shorter is "faster" and green. Once the time
                    has been confirmed the review has happened, and only the
                    minutes stay. */}
                {gap != null && (
                  <span className={`ops-gap ${gap > 0 ? 'is-over' : 'is-under'}`}>
                    {gap > 0
                      ? `${gap} min over${state === 'confirmed' ? '' : ', review'}`
                      : `${-gap} min faster`}
                  </span>
                )}
              </div>
              {/* The checking account's confirm, beside the box it is about.
                  Only a checker is handed onConfirm, and only on a saved
                  style; what is confirmed is the figure as it reads now. */}
              {onConfirm && value !== '' ? (
                <button type="button"
                  className={`ops-check${state === 'confirmed' ? ' is-confirmed' : ''}`}
                  aria-pressed={state === 'confirmed'}
                  aria-label={`Confirm ${o.name}, actual minutes`}
                  title={state === 'confirmed'
                    ? `Confirmed by ${mark.confirmed_by}. Press to take that off.`
                    : 'Confirm this time is right'}
                  onClick={() => onConfirm(o.code,
                    state === 'confirmed' ? null : value, true, 'operations')}>
                  <ShieldCheck size={15} aria-hidden="true" />
                </button>
              ) : (state === 'confirmed' ? (
                <span className="ops-check is-confirmed is-read"
                  title={`Confirmed by ${mark.confirmed_by}`}>
                  <ShieldCheck size={15} aria-hidden="true" />
                </span>
              ) : null)}
              <NumberInput
                value={o.actual_minutes ?? ''}
                min="0"
                className={`ops-actual-box is-${state}`}
                data-col="actual"
                aria-label={`${o.name}, actual minutes`}
                onKeyDown={down}
                onChange={setCell(o.code, 'actual_minutes')}
              />
              <NumberInput
                value={o.minutes ?? ''}
                min="0"
                data-col="target"
                aria-label={`${o.name}, target minutes`}
                onKeyDown={down}
                onChange={setCell(o.code, 'minutes')}
                // Only where there is a standard to fall back on. An
                // operation without one had two grey words here until 11 Dec
                // 2026, when they were asked to go: fifteen boxes saying
                // the same thing was more to read than fifteen empty ones.
                // The standard itself lost its word the same day, when the
                // box was narrowed to two digits: the note under the grid
                // says what a grey figure is.
                placeholder={
                  o.default_minutes != null ? String(o.default_minutes) : undefined
                }
              />
            </div>
          );
        })}
      </div>

      <div className="ops-total">
        <span>
          Target {target.toFixed(2)} min of operations
          {knit > 0 && <> + {knit} min knitting</>}
        </span>
        <b>{(target + knit).toFixed(2)} min total</b>
      </div>
      {timed > 0 && (
        <div className="ops-total ops-actual">
          <span>
            Actual {actual.toFixed(2)} min of operations, {timed} of {due} timed
          </span>
        </div>
      )}

      <p className="calc-note">
        An empty Target uses the season standard shown in grey. 0 means the
        operation is not used on this style. The labour cost on the Pricing
        screen follows Target.
      </p>
    </div>
  );
}
