import { useMemo } from 'react';
import { Field, NumberInput, Combo } from '../components/ui.jsx';
import { orderSizes, regradeSizes } from '../grading.js';

// Every style is measured across and down, and only those two. The grid is
// fixed rather than a list anyone extends.
const POMS = ['Lebar / Width', 'Tinggi / Length'];

// Collected here, stored on the style. Free text with suggestions rather than
// fixed lists — the workbooks never state the vocabulary, so it learns it.
const ATTRIBUTES = [
  ['print_placement', 'Printed'],
  ['based_body', 'Base body'],
  ['bottom_type', 'Bottom type'],
  ['bottom_rib', 'Bottom rib'],
  ['similar_style_past', 'Similar style from past season'],
  ['distressed', 'Distressed'],
  ['sleeve_category', 'Sleeve category'],
  ['sleeve_length', 'Sleeve length'],
  ['length_category', 'Length category'],
];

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
export default function MeasurementsSection({ form, update, meta }) {
  const sizes = form.sizes.map((x) => x.size);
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
    update({ sizes: regradeSizes(sizes, v, Number(form.xs_weight_factor) || 0.9) });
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
      if (sizes.length === 0) flat.push({ pom: r.pom, size: '', value_cm: '' });
    }
    update({ measurements: flat });
  };

  const setValue = (pom, size, v) =>
    rebuild(rows.map((r) => (r.pom === pom ? { ...r, values: { ...r.values, [size]: v } } : r)));

  return (
    <div>
      {sizes.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>
          Tick the sizes this style comes in (top panel) first — the
          measurement columns follow the sizes.
        </p>
      ) : (
        <>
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
                      <NumberInput value={r.values[s] ?? ''} min="0" step="0.01"
                        decimals={2} aria-label={`${r.pom}, ${s}`}
                        onChange={(v) => setValue(r.pom, s, v)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <div className="group-label" style={{ marginTop: 30 }}>What this style is</div>
      <div className="form-grid">
        <Field label="GG (machine)" hint="Shown on the Yarn screen too">
          <Combo value={form.gauge} onChange={field('gauge')}
            options={opts.gauge_detail || []} placeholder="e.g. 3G + 3GP" />
        </Field>
        <Field label="Construction" hint="Shown on the Yarn screen too">
          <Combo value={form.construction} onChange={field('construction')}
            options={opts.construction || []} placeholder="e.g. MACHINE KNIT" />
        </Field>
        {/* A different field from the one above it, and the one the Matrix
            sheet prints: the stitch pattern, not the knit method. It is
            MACHINE KNIT on nearly every style above and says nothing about
            this one, which is why the sheet carries this instead. It had no
            field anywhere until the card's attribute rows stopped being
            editable. */}
        <Field label="Construction (Matrix)"
          hint="The stitch pattern — shown on the Matrix sheet">
          <Combo value={form.matrix_construction}
            onChange={field('matrix_construction')}
            options={opts.matrix_construction || []}
            placeholder="e.g. Sido Bolong" />
        </Field>
        <Field label="Weight S/M (kg)"
          hint={sm ? 'The other sizes are graded from this'
            : 'Entering it ticks S/M; the other sizes are graded from this'}>
          <NumberInput value={smWeight ?? ''} min="0" step="0.001" decimals={3}
            onChange={setSmWeight} placeholder="e.g. 0.240" />
        </Field>

        {ATTRIBUTES.map(([key, label]) => (
          <Field key={key} label={label}>
            <Combo value={form[key]} onChange={field(key)}
              options={opts[key] || []} />
          </Field>
        ))}

        <Field label="Ply" hint="Whole number">
          <NumberInput value={form.ply} min="0" step="1" onChange={field('ply')} />
        </Field>
        <Field label="Yarn" hint="YCA, YST, YAC…">
          <Combo value={form.yarn_type} onChange={field('yarn_type')}
            options={meta?.yarnTypes || []} placeholder="e.g. YCA" />
        </Field>
      </div>
    </div>
  );
}
