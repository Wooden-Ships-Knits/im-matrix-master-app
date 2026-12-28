import TickPill from './FilterPill.jsx';

/**
 * Which warehouse the garment sells from.
 *
 * Asked for on 28 Dec 2026: the Shopify-only styles on Matrix Master, the
 * same on Sales Historical, and any combination of the two warehouses. The
 * three ticks are the three answers a style can hold, so every combination
 * is a pair of them: "available on 000" is 000 ONLY with BOTH, "available
 * on Shopify" is SHOPIFY ONLY with BOTH.
 *
 * Nothing ticked is every style, one with no warehouse recorded included.
 * The rule itself is warehouseKept in channel.js, so the two pages cannot
 * mean different things by a tick.
 */
const WAREHOUSES = [
  { key: 'SY ONLY', tone: 'is-sy', label: 'SHOPIFY ONLY', title: 'Styles sold on Shopify (SY) and nowhere else' },
  { key: '000 ONLY', tone: 'is-000', label: '000 ONLY', title: 'Styles sold from warehouse 000 and nowhere else' },
  { key: 'BOTH', tone: 'is-both', label: 'BOTH', title: 'Styles sold on Shopify and from warehouse 000' },
];

/**
 * `byColor` is whose warehouse is asked: the style's, or each colour's. By
 * colour, a card keeps only the colours that match. `note` is said under
 * the choice while it is by colour.
 */
export default function WarehousePill({ picked, onPick, byColor = false, onByColor, note }) {
  return (
    <TickPill label={byColor ? 'Warehouse by color' : 'Warehouse'}
      items={WAREHOUSES} picked={picked} onPick={onPick}
      head={(
        <>
          <div className="fpill-seg" role="radiogroup" aria-label="Filter by">
            <button type="button" role="radio" aria-checked={!byColor}
              title="Styles by their own warehouse, with all their colors"
              onClick={() => onByColor(false)}>Style</button>
            <button type="button" role="radio" aria-checked={byColor}
              title="Each color by its own warehouse. The other colors are hidden."
              onClick={() => onByColor(true)}>Style & color</button>
          </div>
          {byColor && note && <p className="fpill-note">{note}</p>}
        </>
      )} />
  );
}

/**
 * One style's warehouse, in the pill's own words and the app's colours: red
 * for Shopify, pink for 000, black for both.
 */
export function WarehouseName({ channel }) {
  const w = WAREHOUSES.find((x) => x.key === channel);
  return (
    <span className={`sf-chan ${w ? w.tone : 'is-none'}`} title={w?.title}>
      {w ? w.label : 'No warehouse'}
    </span>
  );
}
