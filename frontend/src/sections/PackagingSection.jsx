import { useMemo } from 'react';
import { Lock } from 'lucide-react';
import { ask, Field, NumberInput } from '../components/ui.jsx';
import { gradedSizes, orderSizes, regradeSizes } from '../grading.js';
import { heldIn } from '../held.js';

// Every style is measured across and down, and only those two. The grid is
// fixed rather than a list anyone extends.
const POMS = ['Lebar / Width', 'Tinggi / Length'];

/**
 * How wide and long the garment is, per size. Stored flat, as
 * { pom, size, value_cm }.
 */
function Dimensions({ form, update, temporary }) {
  const held = heldIn(temporary);
  // The sizes the garment is made in, which the X/L box answers — X/S to
  // X/L, or X/S to M/L — and not the weights table, which has one row
  // (S/M) on most styles.
  const sizes = gradedSizes(form.no_xl);

  // One row per point of measure, carrying whatever is stored for it.
  const rows = useMemo(() => {
    const map = {};
    for (const m of form.measurements) {
      if (!map[m.pom]) map[m.pom] = {};
      if (m.size) map[m.pom][m.size] = m.value_cm;
    }
    return POMS.map((pom) => ({ pom, values: map[pom] || {} }));
  }, [form.measurements]);

  const setValue = (pom, size, v) => update({
    measurements: rows.flatMap((r) => sizes.map((s) => ({
      pom: r.pom, size: s,
      value_cm: r.pom === pom && s === size ? v : r.values[s] ?? '',
    }))),
  });

  return (
    <table className="meas-table">
      <thead>
        <tr>
          <th style={{ width: '30%' }}>Point of measure</th>
          {sizes.map((s) => <th key={s}>{s} (cm)</th>)}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.pom}>
            <td style={{ fontWeight: 600 }}>{r.pom}</td>
            {sizes.map((s) => (
              <td key={s}>
                {/* A <td> is not a field, so the yellow goes straight on
                    the box. */}
                <NumberInput value={r.values[s] ?? ''} min="0" step="0.01"
                  decimals={2} aria-label={`${r.pom}, ${s}`}
                  className={s === 'S/M' ? held(r.pom, r.values[s]) : ''}
                  wanted={ask(r.values[s],
                    `${r.pom} at ${s} \u2014 every size is measured, and the`
                    + ' Matrix sheet prints them')}
                  onChange={(v) => setValue(r.pom, s, v)} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The finished S/M weight, which every other size is graded from. */
function Weight({ form, update, meta }) {
  const sm = form.sizes.find((x) => x.size === 'S/M');
  const smWeight = sm?.weight_kg;

  // S/M drives every other size, so typing it here re-grades the rest. The
  // weight is stored on the S/M size row, so a style without S/M ticked gets
  // it ticked by the first figure typed — this field is where the weight
  // starts, and locking it until someone found the size box sent people
  // looking for the input somewhere else.
  const setSmWeight = (v) => {
    const empty = v === '' || v == null;
    if (!sm && empty) return;
    const sizes = sm ? form.sizes : orderSizes(
      [...form.sizes, { size: 'S/M', weight_kg: '', pcs_per_box: '' }], meta?.sizes);
    update({ sizes: regradeSizes(sizes, v, Number(form.xs_weight_factor) || 0.92) });
  };

  return (
    <div className="form-grid" style={{ marginTop: 14 }}>
      <Field label="Weight S/M (kg)"
        hint={sm ? 'The other sizes are graded from this'
          : 'Entering it ticks S/M; the other sizes are graded from this'}
        wanted={ask(smWeight,
          'Every other size is graded from this one, and the costing'
          + ' weighs the yarn on it')}>
        <NumberInput value={smWeight ?? ''} min="0" step="0.001" decimals={3}
          onChange={setSmWeight} placeholder="e.g. 0.240" />
      </Field>
    </div>
  );
}

/**
 * The garment's dimensions and weight, and the pieces per box for each size. The
 * bagging, packing and box details are not shown in this section.
 *
 * The dimensions and the weight came from the Index Matrix on 25 Dec 2026:
 * "move the entry of the dimension lebar and tinggi inside Packaging", and
 * "also the weight input in Packaging instead". They are still the data
 * entry account's to type, and the pieces per box are still not
 * (10 Dec 2026) — so for that account the editor opens this section and
 * says `pcsShut`, which shuts the second half here.
 */
export default function PackagingSection({ form, update, meta, temporary = {}, pcsShut = false }) {
  // Pieces per box differs by size — a bigger garment means fewer in the same
  // carton — and it feeds the volumetric freight cost, so it belongs with the
  // box rather than with the knit details. Ordered by the sizes table.
  const order = meta?.sizes || [];
  const sizes = [...form.sizes].sort(
    (a, b) => order.indexOf(a.size) - order.indexOf(b.size),
  );
  const setPcs = (size) => (v) =>
    update({
      sizes: form.sizes.map((x) => (x.size === size ? { ...x, pcs_per_box: v } : x)),
    });

  return (
    <div>
      <div className="group-label">Dimensions and weight</div>
      <Dimensions form={form} update={update} temporary={temporary} />
      <Weight form={form} update={update} meta={meta} />

      <fieldset className="sec-body" disabled={pcsShut}>
      <div className="group-label" style={{ marginTop: 26 }}>
        <span>Pieces per box</span>
        {pcsShut && (
          <span className="sec-locked"
            title="The pieces per box are entered by the checking account. You can type the dimensions and the weight above.">
            <Lock size={12} aria-hidden="true" /> <span>Read only</span>
          </span>
        )}
      </div>
      {sizes.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          Tick the sizes this style comes in to enter pieces per box.
        </p>
      ) : (
        <div className="pcs-row">
          {sizes.map((x) => (
            <label className="pcs-cell" key={x.size}>
              <span className="pcs-size">{x.size}</span>
              {/* A label is not a field, so the yellow goes on the box.
                  Not one of the 834 size rows in the book has this, and
                  it is half of the volumetric freight sum. */}
              <NumberInput value={x.pcs_per_box} min="0"
                aria-label={`Pieces per box, ${x.size}`}
                wanted={ask(x.pcs_per_box,
                  `How many ${x.size} fit in the carton — the freight cost`
                  + ' is the box measured against this')}
                onChange={setPcs(x.size)} />
            </label>
          ))}
        </div>
      )}
      </fieldset>
    </div>
  );
}
