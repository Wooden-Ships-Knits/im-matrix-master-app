import { Monitor, Tablet } from 'lucide-react';
import { useView, writeView } from '../view.js';

/* The two cuts of the app, by the names they were asked for under. */
const OPTIONS = [
  { key: 'windows', label: 'Windows View', icon: Monitor },
  { key: 'tablet', label: 'Tablet View', icon: Tablet },
];

/**
 * Windows View / Tablet View, in the front door's bar — and, since
 * 10 Dec 2026, in the corner of every other one ("put the Swtich Windows
 * View / Tablet View on every page"). The data entry account works inside
 * a style, three screens from the door, and going back to it to change
 * the view meant losing the place.
 *
 * `compact` is the corner's form: the two pictures and no words. A bar's
 * corner already holds undo, redo and who is signed in, and every bar but
 * the door's has its own work to fit beside them. The door keeps the
 * words, where it was drawn on the screenshot that asked for it.
 *
 * Two named halves rather than one switch that flips: a toggle says "on"
 * and leaves you to work out on WHAT, and neither of these is the off
 * position of the other. Both names are on screen, and the one in force is
 * the one that is filled in.
 *
 * A radio group, because that is what it is — one of two, always one.
 * The words step aside on a narrow bar and the pictures carry it; the
 * name stays on the button for a screen reader and a long press.
 */
export default function ViewSwitch({ compact = false }) {
  const view = useView();
  return (
    <div className={`view-switch${compact ? ' is-compact' : ''}`}
      role="radiogroup" aria-label="View">
      {OPTIONS.map(({ key, label, icon: Icon }) => (
        <button key={key} type="button" role="radio"
          aria-checked={view === key}
          aria-label={label} title={label}
          className={`view-switch-btn${view === key ? ' on' : ''}`}
          onClick={() => writeView(key)}>
          <Icon size={17} strokeWidth={2} aria-hidden="true" />
          <span className="view-switch-word">{label}</span>
        </button>
      ))}
    </div>
  );
}
