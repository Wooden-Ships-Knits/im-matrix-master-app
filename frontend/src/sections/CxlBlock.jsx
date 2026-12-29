/**
 * CXL: the season's deleted styles, the last block of the Matrix layout.
 *
 * 29 Dec 2026: "can we have like trashbin CXL collection so we know the
 * deleted historical". Read only. These are not styles any more (migration
 * 0061): no number, nothing to drag or open, and no other sheet has them.
 */
const when = (iso) => new Date(iso).toLocaleDateString('en-GB',
  { day: 'numeric', month: 'short', year: 'numeric' });

export default function CxlBlock({ items }) {
  if (!items.length) return null;
  return (
    <section className="card mx-sheet cxl">
      <div className="mx-layout-head">
        <h3 className="card-title">CXL</h3>
        <span className="result-count">{items.length} deleted</span>
      </div>
      <div className="sheet-grid">
        {items.map((s) => (
          <div className="sheet-card" key={s.id}>
            <div className="sheet-photo">
              {s.image_path
                ? <img src={s.image_path} alt={s.name} loading="lazy" decoding="async" />
                : <span>No photo</span>}
            </div>
            <div className="sheet-name">{s.name}</div>
            <div className="cxl-from">{s.collection}</div>
            <div className="cxl-when">
              {when(s.deleted_at)}{s.deleted_by ? ` · ${s.deleted_by}` : ''}
            </div>
            {s.colorways.length > 0 && (
              <ul className="cxl-colours">
                {s.colorways.map((c) => <li key={c}>{c}</li>)}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
