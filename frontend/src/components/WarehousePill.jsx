import TickPill from './FilterPill.jsx';
import { WAREHOUSE_FILTERS } from '../channel.js';

/**
 * Which warehouse the garment sells from: Shopify only, 000 only, or
 * available on either. What each one lets through is WAREHOUSE_FILTERS in
 * channel.js, so the pages that draw this cannot mean different things.
 *
 * Nothing ticked is every style, one with no warehouse recorded included.
 */
export default function WarehousePill({ picked, onPick }) {
  return (
    <TickPill label="Warehouse" items={WAREHOUSE_FILTERS} picked={picked} onPick={onPick} />
  );
}

/** The three answers a style can hold. */
const HELD = [
  { key: 'SY ONLY', tone: 'is-sy', label: 'SHOPIFY ONLY', title: 'Styles sold on Shopify (SY) and nowhere else' },
  { key: '000 ONLY', tone: 'is-000', label: 'WAREHOUSE 000 ONLY', title: 'Styles sold from warehouse 000 and nowhere else' },
  { key: 'BOTH', tone: 'is-both', label: 'BOTH', title: 'Styles sold on Shopify and from warehouse 000' },
];

/**
 * One style's warehouse, in words and the app's colours: red for Shopify,
 * pink for 000, black for both.
 */
export function WarehouseName({ channel }) {
  const w = HELD.find((x) => x.key === channel);
  return (
    <span className={`sf-chan ${w ? w.tone : 'is-none'}`} title={w?.title}>
      {w ? w.label : 'No warehouse'}
    </span>
  );
}
