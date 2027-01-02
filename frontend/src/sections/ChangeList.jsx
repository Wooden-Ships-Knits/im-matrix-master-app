/**
 * What changed, one line each: the field, what it said, what it says now.
 * The pop-up before a save and the edit history both draw it, from the same
 * rows (backend/app/changes.py).
 */
export default function ChangeList({ rows }) {
  return (
    <ul className="chg-list">
      {rows.map((r) => (
        <li key={r.field}>
          <span className="chg-field">{r.field}</span>
          <span className="chg-said">
            <span className={`chg-was${r.was ? '' : ' is-empty'}`}>{r.was || '(empty)'}</span>
            <span className="chg-arrow" aria-label="became">→</span>
            <span className={`chg-now${r.now ? '' : ' is-empty'}`}>{r.now || '(empty)'}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
