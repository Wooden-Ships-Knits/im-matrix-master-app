import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { useSeason, writeSeason, seasonName } from '../season.js';

/**
 * Which season this screen is showing, at the right of the band.
 *
 * The pages used to ask — a Season picker at the top of the Matrix, the
 * checklist and the design sheets, three answers to one question. They are
 * all pointed at the season chosen on the front door now, which means the
 * screens no longer say which one that is. This says it.
 *
 * And changes it, since 7 Dec 2026. It had been a link to the front door,
 * which is where the season is chosen — so changing season from a board
 * meant leaving the board, picking, and coming back to it. Now the pill
 * opens a list and picking from it moves the whole app, the way the
 * Matrix's and the report's own pickers do.
 *
 * The front door is still one click away on the wordmark beside this, and
 * it is still the only place a season can be ADDED. This list offers what
 * exists; making a new one is a different act and keeps its own place.
 */
export default function SeasonTag() {
  const season = useSeason();
  const [open, setOpen] = useState(false);
  // null until the list has been asked for. The tag is on six screens and
  // most visits never change season, so nothing is fetched until the pill
  // is actually pressed.
  const [codes, setCodes] = useState(null);
  const box = useRef(null);
  const menu = useRef(null);

  useEffect(() => {
    if (!open || codes !== null) return undefined;
    let live = true;
    api.meta()
      .then((m) => { if (live) setCodes((m?.seasons || []).map((x) => x.code)); })
      // An empty list says so on screen rather than spinning for ever.
      .catch(() => { if (live) setCodes([]); });
    return () => { live = false; };
  }, [open, codes]);

  // Shut on a press anywhere else and on Escape. mousedown rather than
  // click: a press that starts outside has already decided to leave, and
  // waiting for the release leaves the menu over whatever was aimed at.
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  // The list scrolls (22 Dec 2026): a season a half-year, so it only
  // grows. The one showing is brought into the window when the list
  // opens, or a season further down would open on a list without it.
  useEffect(() => {
    if (!open || !codes?.length) return;
    menu.current?.querySelector('.band-season-pick.on')
      ?.scrollIntoView({ block: 'nearest' });
  }, [open, codes]);

  const pick = (code) => {
    writeSeason(code);
    setOpen(false);
  };

  return (
    /* The auto margin lives here now, not on the pill: it is what pushes
       the pill and the sign-out apart, and an auto margin on a child of
       this box would push nothing. */
    <div className="band-season-box" ref={box}>
      <button type="button"
        className={`band-season${season ? '' : ' is-empty'}${open ? ' is-open' : ''}`}
        aria-haspopup="listbox" aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        title={season
          ? `Showing ${seasonName(season)} — press to change it`
          : 'Choose a season'}>
        <span className="band-season-code">
          {season ? seasonName(season) : 'No season'}
        </span>
        <span className="band-season-note">Change</span>
      </button>

      {open && (
        <ul className="band-season-menu" role="listbox" ref={menu}
          aria-label="Season">
          {codes === null && <li className="band-season-none">Loading…</li>}
          {codes?.length === 0 && (
            <li className="band-season-none">No seasons yet</li>
          )}
          {(codes || []).map((c) => (
            <li key={c}>
              {/* Named in full — FALL 27, not F27. The pill says it that
                  way and a list that said it the other would read as a
                  different thing. */}
              <button type="button" role="option" aria-selected={c === season}
                className={`band-season-pick${c === season ? ' on' : ''}`}
                onClick={() => pick(c)}>
                {seasonName(c)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
