import { useMemo } from 'react';
import { ask, Field, NumberInput, Combo } from '../components/ui.jsx';
import { gradedSizes, orderSizes, regradeSizes } from '../grading.js';

// Every style is measured across and down, and only those two. The grid is
// fixed rather than a list anyone extends.
const POMS = ['Lebar / Width', 'Tinggi / Length'];

// Collected here, stored on the style. Free text with suggestions rather than
// fixed lists — the workbooks never state the vocabulary, so it learns it.
//
// The third item is what the box says when it is empty and yellow. One
// per field: "this is empty" is the box repeating what the box shows, and
// the only thing worth saying is what READS it.
const ATTRIBUTES = [
  ['print_placement', 'Printed',
    'The Matrix sheet prints this, and the card\u2019s attribute rows read it'],
  ['based_body', 'Base body',
    'The body this style is built on \u2014 printed on the Matrix sheet'],
  ['bottom_type', 'Bottom type', 'Printed on the Matrix sheet'],
  ['bottom_rib', 'Bottom rib', 'Printed on the Matrix sheet'],
  ['similar_style_past', 'Similar style from past season',
    'The garment this one was built from, if there was one'],
  ['distressed', 'Distressed', 'Printed on the Matrix sheet'],
  ['sleeve_category', 'Sleeve category', 'Printed on the Matrix sheet'],
  ['sleeve_length', 'Sleeve length', 'Printed on the Matrix sheet'],
  ['length_category', 'Length category', 'Printed on the Matrix sheet'],
];

// Yellow means it is your turn: this box is empty and something reads
// it. `ask` is in components/ui.jsx, beside the Field it feeds — every
// section asks the same question of a different key. Asked for on 9 Dec,
// for every part of the editor rather than the few fields it started on.

/**
 * The Index Matrix: point-of-measure grid per size, and what the garment is.
 *
 * The two points of measure are fixed. Measurements are stored flat as
 * { pom, size, value_cm }. The attributes below them live on the style, and
 * this is where every one of them is entered — the ten rows at the foot of a
 * Matrix card, and the Attributes grid beside it, read them and no longer
 * write them. Two editable homes for one field meant two people filling in
 * whichever they were looking at.
 *
 * Gauge and construction are shown on the Yarn screen too, so the Matrix
 * reads as one description of the garment rather than sending the operator
 * between screens to finish a sentence.
 */
export default function MeasurementsSection({ form, update, meta, temporary = {} }) {
  // Yellow as well, but filled: ProtoTap brought it in as a temporary value
  // and nobody has replaced it. It goes white when it is changed, or when
  // the prototype is Final.
  const held = (key, value) => (
    temporary[key] != null && value != null && value !== ''
      && (temporary[key] === value || Number(temporary[key]) === Number(value))
      ? 'is-temporary' : '');
  // The sizes the garment is made in, which the X/L box answers — X/S to
  // X/L, or X/S to M/L. It used to read form.sizes, the weights table, and
  // every style in the database has exactly one row there (S/M, from the
  // import), so the grid drew one column on all 1,675 of them and the note
  // above it sent people to tick sizes in a panel that no longer exists.
  const sizes = gradedSizes(form.no_xl);
  const field = (k) => (v) => update({ [k]: v });
  const opts = meta?.options || {};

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

  // One row per point of measure, carrying whatever is stored for it.
  const rows = useMemo(() => {
    const map = {};
    for (const m of form.measurements) {
      if (!map[m.pom]) map[m.pom] = {};
      if (m.size) map[m.pom][m.size] = m.value_cm;
    }
    return POMS.map((pom) => ({ pom, values: map[pom] || {} }));
  }, [form.measurements]);

  const rebuild = (rowList) => {
    const flat = [];
    for (const r of rowList) {
      for (const size of sizes) {
        flat.push({ pom: r.pom, size, value_cm: r.values[size] ?? '' });
      }
    }
    update({ measurements: flat });
  };

  const setValue = (pom, size, v) =>
    rebuild(rows.map((r) => (r.pom === pom ? { ...r, values: { ...r.values, [size]: v } } : r)));

  return (
    <div>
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
                      the box. Every one of these is empty on every style
                      in the book — the import carried no measurements at
                      all — which is exactly the backlog the colour is for
                      on this screen. */}
                  <NumberInput value={r.values[s] ?? ''} min="0" step="0.01"
                    decimals={2} aria-label={`${r.pom}, ${s}`}
                    className={s === 'S/M' ? held(r.pom, r.values[s]) : ''}
                    wanted={ask(r.values[s],
                      `${r.pom} at ${s} \u2014 the Index Matrix measures every`
                      + ' size, and the sheet prints them')}
                    onChange={(v) => setValue(r.pom, s, v)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="group-label" style={{ marginTop: 30 }}>What this style is</div>
      <div className="form-grid">
        <Field label="GG (machine)" hint="Shown on the Yarn screen too"
          wanted={ask(form.gauge,
            'The machine the garment is knitted on \u2014 the Matrix sheet'
            + ' prints it and the Yarn screen reads it')}>
          <Combo value={form.gauge} onChange={field('gauge')}
            options={opts.gauge_detail || []} placeholder="e.g. 3G + 3GP" />
        </Field>
        {/* A different field from the one above it, and the one the Matrix
            sheet prints: the stitch pattern, not the knit method. It is
            MACHINE KNIT on every style above and says nothing about
            this one, which is why the sheet carries this instead. It had no
            field anywhere until the card's attribute rows stopped being
            editable. */}
        <Field label="Construction (Matrix)"
          hint="The stitch pattern — shown on the Matrix sheet"
          wanted={ask(form.matrix_construction,
            'The stitch pattern the Matrix sheet prints. It is the'
            + ' most filled-in attribute in the book and this style has'
            + ' none.')}>
          <Combo value={form.matrix_construction}
            onChange={field('matrix_construction')}
            options={opts.matrix_construction || []}
            placeholder="e.g. Sido Bolong" />
        </Field>
        <Field label="Weight S/M (kg)"
          hint={sm ? 'The other sizes are graded from this'
            : 'Entering it ticks S/M; the other sizes are graded from this'}
          wanted={ask(smWeight,
            'Every other size is graded from this one, and the costing'
            + ' weighs the yarn on it')}>
          <NumberInput value={smWeight ?? ''} min="0" step="0.001" decimals={3}
            onChange={setSmWeight} placeholder="e.g. 0.240" />
        </Field>

        {ATTRIBUTES.map(([key, label, why]) => (
          <Field key={key} label={label} wanted={ask(form[key], why)}
            className={held(key, form[key])}>
            <Combo value={form[key]} onChange={field(key)}
              options={opts[key] || []} />
          </Field>
        ))}

        <Field label="Ply" hint="Whole number"
          wanted={ask(form.ply, 'How many ends the yarn is spun to \u2014'
            + ' printed on the Matrix sheet')}>
          <NumberInput value={form.ply} min="0" step="1" onChange={field('ply')} />
        </Field>
        <Field label="Yarn" hint="YCA, YST, YAC…"
          wanted={ask(form.yarn_type, 'Which yarn the garment is knitted'
            + ' from \u2014 printed on the Matrix sheet')}>
          <Combo value={form.yarn_type} onChange={field('yarn_type')}
            options={meta?.yarnTypes || []} placeholder="e.g. YCA" />
        </Field>
      </div>
    </div>
  );
}
