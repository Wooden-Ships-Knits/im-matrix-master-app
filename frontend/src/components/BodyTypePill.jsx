import TickPill from './FilterPill.jsx';
import { BODY_TYPES, OTHER } from '../bodytype.js';

const TITLES = {
  collar: 'Not accurate yet: read from the style name, so a collared cardigan can be missing',
  [OTHER]: 'Neither the style name nor the base body says which',
};

/**
 * Which garments the sheet is showing: cardigans, crewnecks, V-necks.
 * Called Categories on screen since 29 Dec 2026. What each word means is
 * bodytype.js, for every page that draws this.
 */
export default function BodyTypePill({ picked, onPick }) {
  return (
    <TickPill label="Categories" picked={picked} onPick={onPick}
      title={picked.length ? undefined : 'Read from the style name'}
      items={BODY_TYPES.map((b) => ({ ...b, title: TITLES[b.key], warned: b.key === 'collar' }))} />
  );
}
