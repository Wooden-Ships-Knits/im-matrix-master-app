import { Suspense, lazy, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarChart3 } from 'lucide-react';

const SeasonSummary = lazy(() => import('../sections/SeasonSummary.jsx'));

/**
 * The way into the season summary, in the corner of every screen
 * (30 Dec 2026). The panel and its counts are fetched when it is pressed and
 * not before: most visits never open it.
 */
export default function SummaryButton() {
  const [open, setOpen] = useState(false);
  return (
    <div className="band-undo band-sum">
      <button type="button" className="band-undo-btn" aria-haspopup="dialog"
        title="Season summary" aria-label="Season summary"
        onClick={() => setOpen(true)}>
        <BarChart3 size={18} aria-hidden="true" />
      </button>
      {open && createPortal(
        <Suspense fallback={null}>
          <SeasonSummary onClose={() => setOpen(false)} />
        </Suspense>, document.body)}
    </div>
  );
}
