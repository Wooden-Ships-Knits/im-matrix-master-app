import { ConfirmDialog } from '../components/ui.jsx';
import { HIGHLIGHTS, WHS_CHANNELS } from './SheetCard.jsx';

/** What a click on a Matrix card asks about before it is saved. */
export const ASKED_FIRST = ['whs_channel', 'matrix_band', 'matrix_highlight', 'needs_photo'];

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
    needs_photo: value === 'true' ? {
      title: `Does ${row.name} need a new photo?`,
      message: 'NEED NEW PHOTO will show on its picture.',
      confirmLabel: 'Yes, flag it',
    } : {
      title: `Take NEED NEW PHOTO off ${row.name}?`,
      message: 'Do this once the new photo is in.',
      confirmLabel: 'Yes, take it off',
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
    </ConfirmDialog>
  );
}
