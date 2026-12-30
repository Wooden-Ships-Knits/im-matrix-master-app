import { useSyncExternalStore } from 'react';
import { Redo2, Undo2 } from 'lucide-react';
import Account from './Account.jsx';
import LangSwitch from './LangSwitch.jsx';
import SummaryButton from './SummaryButton.jsx';
import ViewSwitch from './ViewSwitch.jsx';
import { useToast } from './ui.jsx';
import { canWrite, readSession } from '../session.js';
import { redoLast, snapshot, subscribe, undoLast } from '../undo.js';

/**
 * The band's right-hand corner: the view, the season summary, undo, redo,
 * and who is signed in.
 *
 * The view switch is here because the corner is the one thing every
 * screen draws — asked for on 10 Dec 2026, "on every page". Putting it in
 * the corner is what makes that true of a screen built next year as well.
 * `viewSwitch={false}` is for the front door alone, which draws the
 * switch itself, with its words, beside the season.
 *
 * One component because it is one place — the corner every screen keeps
 * clear — and because two things pinned to the same corner by two rules is
 * two rules to keep in step.
 *
 * The buttons do what ⌘Z and ⇧⌘Z do. They are here because a keystroke is
 * only a way back for somebody who knows it is there: the stack has been
 * reachable by chord alone since it was built, which answers "how do I undo
 * that" for the person who asks and nobody else. A button that greys out
 * also says the other half — that there is nothing to take back — which no
 * keystroke can.
 *
 * A guest has nothing to take back, and is told so in the same place: every
 * page opens for them and none of it can be changed (30 Dec 2026).
 */
export default function BandRight({ viewSwitch = true }) {
  const { steps, undone } = useSyncExternalStore(subscribe, snapshot);
  const toast = useToast();
  const back = steps.length ? steps[steps.length - 1] : null;
  const forward = undone.length ? undone[undone.length - 1] : null;

  const run = async (go, word) => {
    try {
      const label = await go();
      if (label) toast(`${word} — ${label}`);
    } catch (err) {
      toast(err?.message || `Could not ${word.toLowerCase()} that`, 'error');
    }
  };

  return (
    <div className="band-right">
      <LangSwitch />
      {viewSwitch && <ViewSwitch compact />}
      <SummaryButton />
      {!canWrite(readSession()) ? (
        <span className="band-guest" title="Viewing as guest">View only</span>
      ) : (
      <div className="band-undo" role="group" aria-label="Undo and redo">
        <button type="button" className="band-undo-btn"
          disabled={!back}
          title={back ? `Undo ${back.label}  (⌘Z)` : 'Nothing to undo on this screen'}
          aria-label={back ? `Undo ${back.label}` : 'Nothing to undo'}
          onClick={() => run(undoLast, 'Undone')}>
          <Undo2 size={19} />
        </button>
        <button type="button" className="band-undo-btn"
          disabled={!forward}
          title={forward ? `Redo ${forward.label}  (⇧⌘Z)` : 'Nothing to redo'}
          aria-label={forward ? `Redo ${forward.label}` : 'Nothing to redo'}
          onClick={() => run(redoLast, 'Redone')}>
          <Redo2 size={19} />
        </button>
      </div>
      )}
      <Account />
    </div>
  );
}
