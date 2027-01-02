import { Fragment, memo, useRef, useState } from 'react';
import { ImagePlus, Shirt } from 'lucide-react';
import PhotoViewer, { usePhotoPeek } from '../components/PhotoViewer.jsx';

/**
 * One style's column on the Pricing Matrix, laid out as F27 MATRIX PRICING.
 *
 * The workbook is the same shape as the layout sheet — one column per style,
 * twelve to a block, numbered 1, 2, 3, S1, 4 in the same two running
 * sequences — but under the name it carries what the garment costs rather
 * than what it is made of.
 *
 * The rows under the name come from PRICING_ROWS below rather than being
 * written out here, so what the rows are is data, and changing them is
 * editing the list, not the card.
 */

/**
 * The stack under the name, top to bottom — the order PB fills the F27
 * template in, read off her S27 and F27 sheets by the price-matrix project
 * (DEFINITIONS §1.1, docs/caveats.md §13):
 *
 *   r18  FAF / FAH   she circles a side: finishing for 000
 *   r19  66          WHLS
 *   r21  FAF / FAH   finishing for SY
 *   r22  NO X/L      printed under some columns only
 *   r23  147         retail
 *   r24  124         sale (F26, F27) — sample in S27
 *
 *   key       the column on the style
 *   label     what the workbook prints at the left of the row
 *   money     shown as an amount, right-aligned
 *   big       the 16pt rows — the two FAF / FAH lines
 *   finishing a FAF / FAH row: two sides to mark, for `channel`
 *   note      the NO X/L line: a yes/no, printed only when yes
 *   sample    the column to show instead when this one is empty and that
 *             one is not — S27 writes a sample price where F26 and F27
 *             write a sale price, in the same place on the sheet
 *
 * Backfilled from IM MASTER by backend/scripts/backfill_pricing.py.
 */
export const PRICING_ROWS = [
  { key: 'finishing_000', label: 'FAF / FAH', big: true, finishing: true, channel: '000' },
  // WHS, not "Line". It is whls_line_price_usd — the wholesale price — and
  // the style editor already calls it Wholesale. Two names for one figure
  // on two screens is how somebody ends up typing it into both.
  { key: 'whls_line_price_usd', label: 'WHS', money: true },
  { key: 'finishing_sy', label: 'FAF / FAH', big: true, finishing: true, channel: 'SY' },
  { key: 'no_xl', label: 'NO X/L', note: true },
  { key: 'whls_retail_price_usd', label: 'Retail', money: true },
  // The column the style editor's Pricing section calls "Sale Price" — IM
  // FINAL SALE PRICE, the markdown from the retail above it.
  { key: 'final_sale_price_usd', label: 'Sale', money: true, sample: 'final_sample_price_usd' },
];

const SIDES = ['FAF', 'FAH'];

/** 'BOTH' -> {FAF, FAH}; 'FAF' -> {FAF}; nothing -> {}. */
export const sidesOf = (value) => {
  const v = String(value || '').toUpperCase();
  if (v === 'BOTH') return new Set(SIDES);
  return new Set(SIDES.includes(v) ? [v] : []);
};

/**
 * What a FAF / FAH row holds after one side is clicked: that side marked
 * or unmarked, the other left as it was. Both marked is BOTH, neither is
 * '' — which the server stores as "not decided".
 */
export const toggleSide = (value, side) => {
  const next = sidesOf(value);
  if (next.has(side)) next.delete(side); else next.add(side);
  if (next.size === 2) return 'BOTH';
  return next.size ? [...next][0] : '';
};

/** The Sale row shows the sample price where a season wrote that instead. */
export const rowFor = (style, row) => (
  row.sample && style?.[row.key] == null && style?.[row.sample] != null
    ? { ...row, key: row.sample, label: 'Sample' }
    : row);

export const money = (v) => (
  v == null || v === ''
    ? ''
    : Number(v).toLocaleString('en-US', {
      minimumFractionDigits: 0, maximumFractionDigits: 2,
    }));

/** What a row shows for this style, as text. */
export const valueOf = (style, row) => {
  if (!row.key) return '';
  const raw = style?.[row.key];
  if (raw == null || raw === '') return '';
  return row.money ? money(raw) : String(raw);
};

function PriceCard({
  style: s, index = null, onEdit = null, onOpen = null, onPhoto = null, onCrop = null,
  rows = PRICING_ROWS,
}) {
  const open = onOpen ? () => onOpen(s) : undefined;

  // The same photo frame as the Matrix card: double-click opens the style,
  // hovering brings up the button, and a file dropped anywhere on the frame
  // is taken. It is the SAME photo — styles.photo_url — so a picture added
  // from here appears on the Matrix card and the printed sheet too.
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const takeFile = async (file) => {
    if (!file || !onPhoto || busy) return;
    setBusy(true);
    try { await onPhoto(s, file); } finally { setBusy(false); }
  };

  // A single click opens the photo; the double-click above still opens the
  // style. Twelve columns to a page here, so the frame is about 118px — see
  // PhotoViewer.
  const peek = usePhotoPeek();
  const shot = s.image_path ? { src: s.image_path, label: s.name } : null;

  return (
    <div className={`pmx-card${onEdit ? ' is-editable' : ''}`}
      data-style-id={s.id}>
      {index != null && <div className="pmx-index">{index}</div>}

      <div className={`pmx-photo${shot || open ? ' can-open' : ''}`}
        {...peek.frame(shot, open)}
        title={[shot && 'Click to see the photo',
                open && `double-click to open ${s.name}`]
          .filter(Boolean).join(' · ') || undefined}
        onDragOver={onPhoto ? (e) => {
          if (!e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          e.stopPropagation();
        } : undefined}
        onDrop={onPhoto ? (e) => {
          if (!e.dataTransfer.files?.length) return;
          e.preventDefault();
          e.stopPropagation();
          takeFile(e.dataTransfer.files[0]);
        } : undefined}>
        {s.image_path
          ? <img src={s.image_path} alt={s.name} loading="lazy" decoding="async" />
          : <Shirt size={26} strokeWidth={1.2} aria-hidden="true" />}

        {onPhoto && (
          <>
            {/* `hidden`, not a class. A file input that is only hidden by
                the project stylesheet renders as "Choose File | No file
                chosen" in the middle of the photo the moment that
                stylesheet is late, missing or overridden. The attribute is
                the browser's own display:none and needs nothing loaded. */}
            <input ref={fileRef} hidden className="pmx-photo-file" type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                takeFile(e.target.files?.[0]);
                e.target.value = '';   // so the same file can be picked again
              }} />
            <button type="button" className="pmx-photo-add" disabled={busy}
              title={s.image_path ? `Replace the photo for ${s.name}`
                                  : `Add a photo for ${s.name}`}
              onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}
              // The frame opens the style on double-click; two quick clicks
              // on this button must not do that as well.
              onDoubleClick={(e) => e.stopPropagation()}>
              <ImagePlus size={13} />
              {busy ? 'Uploading…' : s.image_path ? 'Replace' : 'Add photo'}
            </button>
          </>
        )}
      </div>

      {peek.shot && (
        <PhotoViewer {...peek.shot} onClose={peek.close}
          crop={onCrop && !s.locked ? {
            styleId: s.id,
            wide: !!s.photo_extend,
            onSave: (box, was) => onCrop(s, null, peek.shot.src, box, was),
          } : null} />
      )}

      {/* Opens the style, like the frame above it. */}
      <div className={`pmx-name${open ? ' can-open' : ''}`}
        onDoubleClick={open}
        title={open ? `Double-click to open ${s.name}` : undefined}>
        {s.name}
      </div>

      <dl className="pmx-rows">
        {rows.map((base) => {
          const row = rowFor(s, base);

          // FAF / FAH: the sheet prints both words and PB circles one. So
          // does the card — both words, the marked one ringed — and clicking
          // a word marks or unmarks it, the way she would with a pen.
          if (row.finishing) {
            const marked = sidesOf(s[row.key]);
            return (
              <div key={row.key}
                className={`pmx-row big pmx-finish${marked.size ? '' : ' empty'}`}>
                <dt title={`Finishing for ${row.channel}`}>{row.channel}</dt>
                <dd>
                  {SIDES.map((side, i) => {
                    const on = marked.has(side);
                    const cls = `pmx-side${on ? ' on' : ''}`;
                    return (
                      <Fragment key={side}>
                        {i > 0 && <span className="pmx-slash">/</span>}
                        {onEdit ? (
                          <button type="button" className={cls} aria-pressed={on}
                            title={`${on ? 'Unmark' : 'Mark'} ${side} for ${row.channel} — ${s.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onEdit(s, row.key, toggleSide(s[row.key], side));
                            }}
                            onDoubleClick={(e) => e.stopPropagation()}>
                            {side}
                          </button>
                        ) : <span className={cls}>{side}</span>}
                      </Fragment>
                    );
                  })}
                </dd>
              </div>
            );
          }

          // NO X/L is printed under the columns it applies to and nowhere
          // else, so an unmarked style shows an empty line, not "no".
          if (row.note) {
            const on = Boolean(s[row.key]);
            return (
              <div key={row.key} className={`pmx-row note${on ? '' : ' empty'}`}>
                <dd>
                  {onEdit ? (
                    <button type="button" className="pmx-note-toggle" aria-pressed={on}
                      title={`${on ? 'Remove' : 'Add'} ${row.label} — ${s.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onEdit(s, row.key, on ? 'false' : 'true');
                      }}
                      onDoubleClick={(e) => e.stopPropagation()}>
                      {row.label}
                    </button>
                  ) : (on ? row.label : '')}
                </dd>
              </div>
            );
          }

          const shown = valueOf(s, row);
          // A dash on PB's sheet, N/A in the IM: an SY-only style has no
          // wholesale price, and an empty box would read as one not yet set.
          const na = row.key === 'whls_line_price_usd' && s.whs_channel === 'SY ONLY'
            ? 'N/A' : '';
          return (
            <div key={row.key}
              className={`pmx-row${row.big ? ' big' : ''}${shown ? '' : ' empty'}`}>
              <dt>{row.label}</dt>
              <dd>
                {onEdit ? (
                  <input
                    className="pmx-input"
                    // Keyed on the stored value so a save made elsewhere
                    // reaches an uncontrolled field.
                    key={shown}
                    defaultValue={shown}
                    placeholder={na || undefined}
                    inputMode={row.money ? 'decimal' : undefined}
                    aria-label={`${row.label} — ${s.name}`}
                    onClick={(e) => e.stopPropagation()}
                    onBlur={(e) => {
                      const next = e.target.value.trim();
                      if (next === shown) return;
                      onEdit(s, row.key, next);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.target.blur();
                      if (e.key === 'Escape') { e.target.value = shown; e.target.blur(); }
                    }}
                  />
                ) : (shown || na)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

// Memoised for the same reason as SheetCard: one price blur used to
// re-render the whole season's sheet twice (optimistic patch + server echo).
export default memo(PriceCard);
