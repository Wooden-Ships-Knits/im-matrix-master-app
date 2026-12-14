import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CirclePlus } from 'lucide-react';
import { api } from '../api.js';
import { useSeason } from '../season.js';
import { canAddStyle, readSession } from '../session.js';
import NewOrImport from './NewOrImport.jsx';

// What the greyed button says to an account that may not press it. Whose
// it is, not only that it is not yours.
const ADD_LOCKED = 'Only the checker and superadmin accounts add a new style'
  + ' here, for now.';

/**
 * "Add a new style to IM (Database)", and the two-door dialog it opens.
 *
 * On the front door since 12 Dec 2026: "let's add button 'Add a new style
 * to IM (Database)' at the header in homepage. only Checker and superadmin
 * can click that for now." And on the IM Sheet's bar since 14 Dec 2026:
 * "let's add a button to add a new style. the same way as the button in
 * the homepage." The same way, so it is the same button: one component on
 * two bars, and whatever is changed about it next is changed on both.
 *
 * CLICK, so everybody signed in sees it and two accounts can press it
 * (session.js, STYLE_ADDERS). Greyed with a sentence rather than hidden: a
 * button that is there for the person at the next desk and missing for you
 * reads as a broken page, and the sentence says whose it is. The server
 * holds the same line (auth.require_style_maker).
 *
 * The label is in two pieces so the second can go when the bar is too
 * narrow for all of it (styles.css, .band-add-tail). The name read out is
 * always the whole one.
 */
export default function AddStyleButton() {
  const season = useSeason();
  // Read once: signing in or out remounts the whole app.
  const [mayAdd] = useState(() => canAddStyle(readSession()));
  const [open, setOpen] = useState(false);
  // Each season's collections, for the door that imports: a copy has to be
  // told which one it lands in. Asked for on the press rather than with
  // the page, since most visits never press it — and asked again on the
  // next press, because an import can have made a new one.
  const [collectionsBySeason, setCollectionsBySeason] = useState({});

  const press = () => {
    setOpen(true);
    api.meta()
      .then((m) => setCollectionsBySeason(m?.collections_by_season || {}))
      // Nothing to say: the list is then only "No collection", and a new
      // one can still be typed.
      .catch(() => {});
  };

  return (
    <>
      <button type="button" className="btn-chip band-add"
        disabled={!mayAdd}
        aria-label="Add a new style to IM (Database)"
        title={mayAdd ? 'Open a blank style and add it to the database'
          : ADD_LOCKED}
        onClick={press}>
        <CirclePlus size={16} strokeWidth={2.2} aria-hidden="true" />
        <span>
          Add a new style<span className="band-add-tail"> to IM (Database)</span>
        </span>
      </button>

      {/* On the page, not in the bar the button sits in: the bar is sticky
          with a layer of its own, and a dialog inside it could never be
          drawn above anything the bar is under. */}
      {open && createPortal(
        <NewOrImport season={season}
          collections={collectionsBySeason[season] || []}
          onClose={() => setOpen(false)} />,
        document.body,
      )}
    </>
  );
}
