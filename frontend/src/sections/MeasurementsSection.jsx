import { useState } from 'react';
import { ask, Field, NumberInput, Combo } from '../components/ui.jsx';
import { Check } from 'lucide-react';
import { heldIn } from '../held.js';
import { similarNames } from '../similarlist.js';
import { similarWaits } from '../wants.js';
import SimilarBoxes from './SimilarBoxes.jsx';
import OtherTags from './OtherTags.jsx';

// Collected here, stored on the style. Free text with suggestions rather than
// fixed lists — the workbooks never state the vocabulary, so it learns it.
//
// The third item is what the box says when it is empty and yellow. One
// per field: "this is empty" is the box repeating what the box shows, and
// the only thing worth saying is what READS it.
const ATTRIBUTES = [
  ['based_body', 'Base body',
    'The body this style is built on \u2014 printed on the Matrix sheet'],
  ['bottom_type', 'Bottom type', 'Printed on the Matrix sheet'],
  ['bottom_rib', 'Bottom rib', 'Printed on the Matrix sheet'],
  ['similar_style_past', 'Similar style from past season',
    'The garment this one was built from, if there was one'],
  ['distressed', 'Distressed', 'Printed on the Matrix sheet'],
  ['sleeve_category', 'Armhole', 'Printed on the Matrix sheet'],
  ['length_category', 'Length category', 'Printed on the Matrix sheet'],
];

// Yellow means it is your turn: this box is empty and something reads
// it. `ask` is in components/ui.jsx, beside the Field it feeds — every
// section asks the same question of a different key. Asked for on 9 Dec,
// for every part of the editor rather than the few fields it started on.

/**
 * The Index Matrix: what the garment is.
 *
 * The attributes live on the style, and this is where they are entered — the
 * rows at the foot of a Matrix card, and the Attributes grid beside it, read
 * them and no longer write them, all but the tags under Other. Two editable homes for one field meant two
 * people filling in whichever they were looking at.
 *
 * The width and length, and the S/M weight, were typed here until 25 Dec
 * 2026: "move the entry of the dimension lebar and tinggi inside Packaging.
 * too many information in Index Matrix". They are on PackagingSection now.
 *
 * Gauge and construction are shown on the Yarn screen too, so the Matrix
 * reads as one description of the garment rather than sending the operator
 * between screens to finish a sentence.
 */
export default function MeasurementsSection({ form, update, meta, temporary = {},
  marks = null, onConfirm = null }) {
  const held = heldIn(temporary);
  const field = (k) => (v) => update({ [k]: v });
  const opts = meta?.options || {};
  const [tag, setTag] = useState('');
  const waits = marks !== null && similarWaits(form, marks);

  return (
    <div>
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
        {ATTRIBUTES.map(([key, label, why]) => (key === 'similar_style_past' ? (
          /* Several since 29 Dec 2026, yellow until a checking account
             approves them, and again once they are changed. */
          <Field key={key} label={label} wanted={ask(form[key], why)}
            className={`sim-field${waits ? ' is-temporary' : ''}`}
            aside={waits && onConfirm ? (
              <button type="button" className="btn-chip sim-approve"
                onClick={() => onConfirm(key, similarNames(form[key]).join('\n'), true, 'measurements')}>
                <Check size={13} aria-hidden="true" /> Approve
              </button>
            ) : null}>
            <SimilarBoxes value={form[key]} onChange={field(key)} season={form.season} />
          </Field>
        ) : (
          <Field key={key} label={label} wanted={ask(form[key], why)}
            className={held(key, form[key])}>
            <Combo value={form[key]}
              onChange={key === 'based_body' ? (v) => update({ based_body: v.toUpperCase() }) : field(key)}
              options={opts[key] || []} />
          </Field>
        )))}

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
        {/* Never yellow: most styles have nothing to say here. */}
        <Field label="Other" className="tags-field">
          <OtherTags value={form.other_tags} onChange={field('other_tags')}
            offered={opts.other_tags || []} typed={tag} onTyped={setTag} />
          {tag.trim() && (
            <p className="sim-unadded">“{tag.trim()}” is not added yet. Press Add, or pick a tag.</p>
          )}
        </Field>
      </div>
    </div>
  );
}
