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

export default function WarehousePill({ picked, onPick }) {
  return <TickPill label="Warehouse" items={WAREHOUSES} picked={picked} onPick={onPick} />;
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
