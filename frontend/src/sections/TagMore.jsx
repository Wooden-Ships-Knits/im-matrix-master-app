import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Panel } from '../components/ui.jsx';

/* How many letters a tag may have before it is cut short: two lines under a
   style on Rep Color, one on a sheet's card. Most are C1/C2; the longest
   spell out each tag color and run to 170. */
export const TAG_ROOM = { text: 40, card: 22 };

/** A tag typed over several lines, as one. A box of one line drops the
    breaks by itself, and runs the words on either side together. */
export const oneLine = (tag) => String(tag || '').replace(/\s+/g, ' ').trim();

export const tagIsLong = (tag, room) => oneLine(tag).length > room;

/**
 * "See more" beside a tag that was cut short, and the whole tag in a panel
 * (30 Dec 2026): written out under the photo it pushed the colors of one
 * style far below its neighbours'. The panel keeps the lines it was typed in.
 */
export default function TagMore({ name, tag }) {
  const [open, setOpen] = useState(false);
  const stop = (e) => e.stopPropagation();
  return (
    // The card underneath opens on a double click, and React hands it the
    // panel's clicks too.
    <span className="tag-more-in" onClick={stop} onDoubleClick={stop}>
      <button type="button" className="tag-more" aria-haspopup="dialog"
        aria-label={`See the whole tag of ${name}`} onClick={() => setOpen(true)}>
        See more
      </button>
      {open && createPortal(
        <Panel label={`Tag of ${name}`} onClose={() => setOpen(false)}>
          <h3>{name}</h3>
          <p className="tag-whole">{tag}</p>
          <div className="dialog-actions">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Close</button>
          </div>
        </Panel>, document.body)}
    </span>
  );
}
