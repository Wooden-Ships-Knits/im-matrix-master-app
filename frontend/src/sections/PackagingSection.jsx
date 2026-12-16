import { ask, NumberInput } from '../components/ui.jsx';

/**
 * Pieces per box for each size of the style. The bagging, packing and box
 * details are not shown in this section.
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
