import { Shirt } from 'lucide-react';
import TagMore, { TAG_ROOM, tagIsLong } from './TagMore.jsx';

/**
 * Rep Color as text: one photo of the garment, its name, its Tag, and the
 * names of its colors, A to Z. Asked for on the 29 Dec 2026 checklist, for
 * reading the colors without a photo of each; "Images" beside it is the
 * sheet as it was.
 *
 * No yarn words and no codes. `cols` is what the images are drawn from:
 * [{ row, colours }], the colors already the channel's and in order. The Rep
 * Sample (`sampleOf`) is listed first, over a line, as on the images.
 */
export default function RepText({ cols, sampleOf, onOpen }) {
  const samplesOf = ({ row, colours }) => colours.filter((c) => sampleOf(row).includes(c));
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
          <p className={`rt-tag${r.colorway_tag ? '' : ' is-empty'}${
            tagIsLong(r.colorway_tag, TAG_ROOM.text) ? ' is-long' : ''}`}>
            TAG: {r.colorway_tag || 'none'}
          </p>
          {tagIsLong(r.colorway_tag, TAG_ROOM.text) && <TagMore name={r.name} tag={r.colorway_tag} />}
          {[samplesOf({ row: r, colours }),
            colours.filter((c) => !sampleOf(r).includes(c))].map((list, i) => list.length > 0 && (
            <ul key={i === 0 ? 'samples' : 'rest'} className={`rt-colors${i === 0 ? ' is-samples' : ''}`}>
              {list.map((c) => <li key={c}>{c}</li>)}
            </ul>
          ))}
        </article>
      ))}
    </div>
  );
}
