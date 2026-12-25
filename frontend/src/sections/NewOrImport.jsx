import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, FlaskConical, History } from 'lucide-react';
import { useToast } from '../components/ui.jsx';
import ImportMany from './ImportMany.jsx';

/**
 * What "Add a new style to IM (Database)" opens, since 12 Dec 2026.
 *
 * The button used to go straight to a blank style. Asked for the same day:
 * "before we are brought to the style editor, let's put an option New
 * style and import a Style from past seasons. a New style will bring to
 * style editor page. while import a Style from past seasons, we will have
 * to type a name. then click on option that show up. then we could choose
 * what to import by clicking a check box."
 *
 * So: two doors. The first is the blank page it always was. The second
 * imports from a past season — as many styles as are ticked since 15 Dec
 * 2026 (ImportMany), each bringing the parts it is told to. One copy ends
 * in the style editor, on it; several end on the Matrix, where they are.
 *
 * And a third since 24 Dec 2026: ProtoTap, for a sweater that is still
 * being developed and has only a temporary name (pages/ProtoTap.jsx).
 *
 * Opened from "Add a new style to IM (Database)". A whole season is copied
 * from the "+" beside the season instead, as it is made (NewSeason).
 *
 * Not sections/AddStyle.jsx, which is the Matrix's own add-a-style form —
 * a name and a collection, typed into the sheet.
 *
 * `season` is where an import lands: the one chosen on the home bar.
 * Without one there is nowhere to land it, and that door says so rather
 * than opening onto a dialog that cannot finish.
 */
export default function NewOrImport({ season, onClose }) {
  const navigate = useNavigate();
  const showToast = useToast();
  const [importing, setImporting] = useState(false);

  if (importing) {
    return (
      <ImportMany
        season={season}
        onClose={onClose}
        onImported={(made, from) => {
          if (made.length === 1) {
            showToast?.(`${made[0].name} imported from ${from}`
              + ' and linked as the same garment', 'success');
            navigate(`/edit/${made[0].id}`);
            return;
          }
          showToast?.(`${made.length} styles imported from ${from} into ${season}`
            + ', each linked as the same garment', 'success');
          navigate(`/matrix?season=${encodeURIComponent(season)}`);
        }}
      />
    );
  }

  return (
    <div className="dialog-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog add-dialog" role="dialog" aria-modal="true"
        aria-label="Add a new style to IM (Database)"
        onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
        <h3>Add a new style to IM (Database)</h3>
        <p className="import-sub">Start from nothing, or from a style that has run before.</p>

        <div className="add-choices">
          <button type="button" className="add-choice" autoFocus
            onClick={() => navigate('/new')}>
            <FilePlus2 size={26} strokeWidth={1.7} aria-hidden="true" />
            <strong>New style</strong>
            <span>A blank style, filled in by hand.</span>
          </button>
          <button type="button" className="add-choice"
            onClick={() => navigate('/prototap/new')}>
            <FlaskConical size={26} strokeWidth={1.7} aria-hidden="true" />
            <strong>ProtoTap</strong>
            <span>A style still in development, under a temporary name.</span>
          </button>
          <button type="button" className="add-choice" disabled={!season}
            title={season ? undefined : 'Choose a season first — an import has to land in one.'}
            onClick={() => setImporting(true)}>
            <History size={26} strokeWidth={1.7} aria-hidden="true" />
            <strong>Import styles from past seasons</strong>
            <span>
              {season
                ? `Tick as many as you need, say what each brings, and they land in ${season}.`
                : 'Choose a season first — an import has to land in one.'}
            </span>
          </button>
        </div>

        <div className="dialog-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
