import { ask, Field, NumberInput } from '../components/ui.jsx';
import { FIXED } from '../fixed.js';

const PACKED = [
  ['bagging_method', 'Bagging method'],
  ['polybag_sticker', 'Polybag sticker'],
  ['packing_method', 'Packing method'],
  ['packing_in_box', 'Packing in box'],
  ['box_labeling', 'Box labeling'],
];
const BOXED = [
  ['box_length_cm', 'Length (cm)'],
  ['box_depth_cm', 'Depth (cm)'],
  ['box_height_cm', 'Height (cm)'],
];

/** A box that is read: the answer is set for the style, not typed. */
const SetBox = ({ value, label, placeholder }) => (
  <input className="input" readOnly tabIndex={-1} value={value} placeholder={placeholder}
    title={`${label} is set automatically and is not typed in`} />
);

/**
 * How the item is bagged, packed and boxed.
 *
 * Only the pieces per box are typed, since 14 Dec 2026. The packing is the
 * same on every style (fixed.js, FIXED); the box is the one the style was
 * given when it was made (BOX), or the one its season was packed in if it
 * is older than that.
 */
export default function PackagingSection({ form, update, meta }) {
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
      <div className="form-grid">
        {PACKED.map(([key, label]) => (
          <Field key={key} label={label}>
            <SetBox value={FIXED[key]} label={label} />
          </Field>
        ))}
      </div>

      <div className="group-label" style={{ marginTop: 26 }}>Box</div>
      <div className="form-grid">
        {BOXED.map(([key, label]) => (
          <Field key={key} label={label}>
            <SetBox value={form[key] ?? ''} label={label} placeholder="Not recorded" />
          </Field>
        ))}
      </div>

      <div className="group-label" style={{ marginTop: 26 }}>Pieces per box</div>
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
    </div>
  );
}
