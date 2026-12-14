import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, History } from 'lucide-react';
import { useToast } from '../components/ui.jsx';
import ImportStyle from './ImportStyle.jsx';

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
 * So: two doors. The first is the blank page it always was. The second is
 * the Matrix's own import dialog (ImportStyle) — the same search, the same
 * list, the same link between the two seasons — asked to offer the parts
 * one by one. Both end in the style editor, on a blank style or on the
 * copy.
 *
 * Not sections/AddStyle.jsx, which is the Matrix's own add-a-style form —
 * a name and a collection, typed into the sheet.
 *
 * `season` is where an import lands: the one chosen on the home bar.
 * Without one there is nowhere to land it, and that door says so rather
 * than opening onto a dialog that cannot finish.
 */
export default function NewOrImport({ season, collections, onClose }) {
  const navigate = useNavigate();
  const showToast = useToast();
  const [importing, setImporting] = useState(false);

  if (importing) {
    return (
      <ImportStyle
        season={season}
        collections={collections}
        pickParts
        onClose={onClose}
        onImported={(made, from) => {
          showToast?.(`${made.name} imported from ${from.season}`
            + ' and linked as the same garment', 'success');
          navigate(`/edit/${made.id}`);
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
          <button type="button" className="add-choice" disabled={!season}
            title={season ? undefined : 'Choose a season first — an import has to land in one.'}
            onClick={() => setImporting(true)}>
            <History size={26} strokeWidth={1.7} aria-hidden="true" />
            <strong>Import a style from past seasons</strong>
            <span>
              {season
                ? `Find it by name, tick what to bring, and it lands in ${season}.`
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
