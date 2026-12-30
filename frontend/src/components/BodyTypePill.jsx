import TickPill from './FilterPill.jsx';
import { BODY_TYPES, OTHER, isOther, otherKey, otherWord } from '../bodytype.js';

const TITLES = {
  collar: 'Not accurate yet: read from the style name, so a collared cardigan can be missing',
  [OTHER]: 'Neither the style name nor the base body says which',
};

/**
 * Which garments the sheet is showing: cardigans, crewnecks, V-necks.
 * Called Categories on screen since 29 Dec 2026. What each word means is
 * bodytype.js, for every page that draws this. OTHER opens a box for a word
 * of the person's own.
 */
export default function BodyTypePill({ picked, onPick }) {
  const word = otherWord(picked);
  // The list ticks OTHER; what is typed under it is kept in the same answer.
  const pick = (next) => onPick(next.map((k) => (k === OTHER ? otherKey(word) : k)));
  const type = (text) => onPick(picked.map((k) => (isOther(k) ? otherKey(text) : k)));
  return (
    <TickPill label="Categories" onPick={pick}
      picked={picked.map((k) => (isOther(k) ? OTHER : k))}
      title={picked.length ? undefined : 'Read from the style name'}
      items={BODY_TYPES.map((b) => ({
        ...b,
        title: TITLES[b.key],
        warned: b.key === 'collar',
        ...(b.key === OTHER && {
          said: word.trim() ? `“${word.trim()}”` : undefined,
          typed: { value: word, onChange: type, placeholder: 'Type a word, such as poncho' },
        }),
      }))} />
  );
}
