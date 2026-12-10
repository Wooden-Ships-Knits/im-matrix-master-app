import { Monitor, Tablet } from 'lucide-react';
import { useView, writeView } from '../view.js';

/* The two cuts of the app, by the names they were asked for under. */
const OPTIONS = [
  { key: 'windows', label: 'Windows View', icon: Monitor },
  { key: 'tablet', label: 'Tablet View', icon: Tablet },
];

/**
 * Windows View / Tablet View, in the front door's bar.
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
export default function ViewSwitch() {
  const view = useView();
  return (
    <div className="view-switch" role="radiogroup" aria-label="View">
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
