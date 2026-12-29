import { Shirt } from 'lucide-react';

/**
 * Rep Color as text: one photo of the garment, its name, its Tag, and the
 * names of its colors, A to Z. Asked for on the 29 Dec 2026 checklist, for
 * reading the colors without a photo of each; "Images" beside it is the
 * sheet as it was.
 *
 * No yarn words and no codes. `cols` is what the images are drawn from:
 * [{ row, colours }], the colors already the channel's and in order.
 */
export default function RepText({ cols, onOpen }) {
  return (
    <div className="rt-grid">
      {cols.map(({ row: r, colours }) => (
        <article className="rt-style" key={r.id} data-style-id={r.id}>
          <div className="rt-photo" title={`Double-click to open ${r.name}`}
            onDoubleClick={() => onOpen(r)}>
            {r.image_path
              ? <img src={r.image_path} alt={r.name} loading="lazy" decoding="async" />
              : <Shirt size={28} strokeWidth={1.3} aria-hidden="true" />}
          </div>
          <h4 className="rt-name">{r.name}</h4>
          <p className={`rt-tag${r.colorway_tag ? '' : ' is-empty'}`}>
            TAG: {r.colorway_tag || 'none'}
          </p>
          <ul className="rt-colors">
            {colours.map((c) => <li key={c}>{c}</li>)}
          </ul>
        </article>
      ))}
    </div>
  );
}
