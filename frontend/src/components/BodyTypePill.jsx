import TickPill from './FilterPill.jsx';
import { BODY_TYPES, OTHER } from '../bodytype.js';

/**
 * Which garments the sheet is showing: cardigans, crewnecks, V-necks.
 * What each word means is bodytype.js, for every page that draws this.
 */
export default function BodyTypePill({ picked, onPick }) {
  return (
    <TickPill label="Body type" picked={picked} onPick={onPick}
      items={BODY_TYPES.map((b) => (b.key === OTHER
        ? { ...b, title: 'Neither the style name nor the base body says which' } : b))} />
  );
}
