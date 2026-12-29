import { ConfirmDialog } from '../components/ui.jsx';
import { HIGHLIGHTS, WHS_CHANNELS } from './SheetCard.jsx';

/** What a click on a Matrix card asks about before it is saved. */
export const ASKED_FIRST = ['whs_channel', 'matrix_band', 'matrix_highlight', 'photo_status'];

/** The boxes behind the camera on a card's photo: the column each one is, and
 *  the class that gives it the colour it has on the picture. */
const PHOTO_BOXES = [
  { key: 'photo_tbd', label: 'TBD', cls: 'is-tbd' },
  { key: 'needs_photo', label: 'Need New Photo', cls: 'is-new' },
];
/** And the one about its frame, twice as wide for a front and a back. */
const EXTEND = 'photo_extend';

/**
 * "Are you sure?" for the boxes on a Matrix card.
 *
 * Asked for on 28 Dec 2026: "when the button box is clicked, to prevent a
 * change by mistake, every change should ask confirmation (just like changing
 * warehouse in style editor page)". One stray click on the number moved a
 * style off SY.
 *
 * The number and the highlighter have more than two answers and a click only
 * steps to the next one. Asked one step at a time, going from BOTH to SY ONLY
 * would have saved 000 ONLY on the way. So the question offers all of them,
 * opened on the one the click meant.
 *
 * The photo's status is two boxes and not one answer (asked for the same day):
 * a picture can be TBD and need a new photo at once. Extend joined them on
 * 29 Dec. Its `value` is all of them, { photo_tbd, needs_photo, photo_extend },
 * and the page saves the ones that changed.
 *
 * `ask` is { row, key, value }, or null for nothing being asked.
 */
export default function CardChange({ ask, onPick, onConfirm, onCancel }) {
  if (!ask) return null;
  const { row, key, value } = ask;
  const said = {
    whs_channel: {
      title: `Where is ${row.name} sold?`,
      message: 'This changes which availability sheets the style is on.',
      confirmLabel: 'Yes, change it',
    },
    matrix_highlight: {
      title: `Change the highlight on ${row.name}?`,
      message: 'The highlighter bar above the photo.',
      confirmLabel: 'Yes, change it',
    },
    matrix_band: value ? {
      title: `Put the purple band on ${row.name}?`,
      message: 'The bar with the star, above the photo.',
      confirmLabel: 'Yes, put it on',
    } : {
      title: `Take the purple band off ${row.name}?`,
      message: 'The bar with the star, above the photo.',
      confirmLabel: 'Yes, take it off',
    },
    photo_status: {
      title: `Photo status of ${row.name}`,
      message: 'TBD and Need New Photo show on the picture.',
      confirmLabel: 'Save',
    },
  }[key];
  const choices = {
    // The sheet's own words for the channels, as the workbook writes them.
    whs_channel: WHS_CHANNELS.map((v) => ({ v, label: v })),
    matrix_highlight: ['', ...HIGHLIGHTS].map((v) => ({
      v,
      label: { '': 'None', green: 'Green', amber: 'Amber', blue: 'Blue' }[v],
    })),
  }[key];

  return (
    <ConfirmDialog open title={said.title} message={said.message}
      confirmLabel={said.confirmLabel} onConfirm={onConfirm} onCancel={onCancel}>
      {choices && (
        <div className="pick-one" role="group" aria-label={said.title}>
          {choices.map(({ v, label }) => (
            <button key={v || 'none'} type="button" aria-pressed={v === value}
              className={`pick-one-btn is-${(v || 'none').toLowerCase().replace(' ', '-')}`}
              onClick={() => onPick(v)}>
              <i aria-hidden="true" />{label}
              {v === (row[key] || (key === 'whs_channel' ? 'BOTH' : '')) && <small>now</small>}
            </button>
          ))}
        </div>
      )}
      {key === 'photo_status' && (
        <div className="pick-boxes" role="group" aria-label={said.title}>
          {PHOTO_BOXES.map(({ key: box, label, cls }) => (
            <label key={box} className="pick-box">
              <input type="checkbox" checked={value[box]}
                onChange={(e) => onPick({ ...value, [box]: e.target.checked })} />
              <span className={`shoot-tag ${cls}`}>{label}</span>
            </label>
          ))}
          <label className="pick-box">
            <input type="checkbox" checked={value[EXTEND]}
              onChange={(e) => onPick({ ...value, [EXTEND]: e.target.checked })} />
            <span className="pick-box-say">
              <b>Extend</b>
              <small>A wider frame, for a front and back photo</small>
            </span>
          </label>
        </div>
      )}
    </ConfirmDialog>
  );
}
