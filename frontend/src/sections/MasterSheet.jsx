import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import ColumnFilter from '../components/ColumnFilter.jsx';
import ColumnPicker from '../components/ColumnPicker.jsx';
import { CheckBox } from '../components/ui.jsx';
import { compare } from '../attrs.js';
import { windowOf } from '../imsheet.js';
import { bandsOf, inkOn, isDate, lacks, pickRows, sortRows, textOf } from '../masterdata.js';
import { useView } from '../view.js';

/**
 * Master Data as the spreadsheet has it: the same columns in the same order,
 * under the same coloured headings, with the cells' own colours.
 *
 * Drawn like the IM Sheet (ImSheet.jsx) and in its pane: every row one
 * height, only the rows in sight drawn. The description and the colour stay
 * put once they reach the left edge. What the sheet does by clicking a cell
 * to read all of it, the line above the headings does here.
 */
// Must match --ims-row in styles.css (30px, and 42px in Tablet View).
const ROW_H = { windows: 30, tablet: 42 };
const HELD = ['name', 'colour'];

// The columns put away, by season. Nothing kept: the ones the sheet itself hides.
const hideKey = (season) => `im-master:masterdata-hidden:${season}`;
const readHidden = (season) => {
  try {
    const kept = JSON.parse(window.localStorage.getItem(hideKey(season)) || 'null');
    return Array.isArray(kept) ? kept : null;
  } catch { return null; }
};

/** A heading's funnel. Its list is made when somebody reaches for it, not for
 *  a hundred columns on every letter typed (the IM Sheet's own reason). */
function Funnel({ column, columns, at, rows, picks, setPicks, sort, setSort }) {
  const [armed, setArmed] = useState(false);
  const values = useMemo(() => {
    if (!armed) return [];
    // A date is listed by its day, not by the name of its month.
    const said = new Map(pickRows(rows, columns, picks, column.key).map((r) => [textOf(r, at), r.c[at]]));
    return [...said].sort(([, a], [, b]) => (!a) - (!b)
      || (isDate(a) && isDate(b) ? (a < b ? -1 : 1) : compare(a, b))).map(([v]) => v);
  }, [armed, rows, columns, picks, column, at]);
  return (
    <span className="ims-funnel" onPointerDownCapture={() => setArmed(true)} onFocusCapture={() => setArmed(true)}>
      <ColumnFilter label={column.label} values={values}
        selected={Array.isArray(picks[column.key]) ? picks[column.key] : null}
        onChange={(kept) => setPicks((was) => {
          const next = { ...was };
          if (kept === null) delete next[column.key]; else next[column.key] = kept;
          return next;
        })}
        sort={sort?.key === column.key ? sort.dir : null}
        onSort={(dir) => setSort(dir ? { key: column.key, dir } : null)} />
    </span>
  );
}

const Row = memo(function Row({ r, drawn, palette, left, picked }) {
  return (
    <tr data-n={r.n}>
      {drawn.map(({ c, i }) => {
        const text = textOf(r, i);
        const held = HELD.includes(c.field);
        const paint = palette[r.b[i]];
        const cls = [held && 'ims-frozen', c.rule && 'md-rule', text.startsWith('#') && 'md-broken',
          picked === c.key && 'md-picked'].filter(Boolean).join(' ');
        return (
          <td key={c.key} data-col={c.key} className={cls || undefined} title={text || undefined}
            style={{ background: paint, color: paint ? inkOn(paint) : undefined, left: held ? left[c.field] : undefined }}>
            {c.field === 'name' && r.style_id
              ? <Link to={`/edit/${r.style_id}`}>{text}</Link> : text}
          </td>
        );
      })}
    </tr>
  );
});

export default function MasterSheet({ season, columns, rows: found, total, palette, fields, onScreen }) {
  const rowH = ROW_H[useView()] || ROW_H.windows;
  const [picks, setPicks] = useState({});
  const [sort, setSort] = useState(null);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [hidden, setHidden] = useState(() => readHidden(season));
  const [cell, setCell] = useState(null);       // { n, key }: the cell being read

  const away = useMemo(() => new Set(hidden
    || columns.filter((c) => c.hidden).map((c) => c.key)), [hidden, columns]);
  const drawn = useMemo(() => {
    const kept = columns.map((c, i) => ({ c, i }))
      .filter(({ c }) => c.rule || HELD.includes(c.field) || !away.has(c.key));
    // A rule stands between two sections: not first, not last, not twice.
    return kept.filter(({ c }, k) => !c.rule
      || (k > 0 && k < kept.length - 1 && !kept[k - 1].c.rule && kept.some((o, j) => j < k && !o.c.rule)));
  }, [columns, away]);
  const bands = useMemo(() => bandsOf(drawn.map(({ c }) => c)), [drawn]);
  const width = drawn.reduce((sum, { c }) => sum + c.w, 0);
  const left = useMemo(() => {
    const name = columns.find((c) => c.field === 'name');
    return { name: 0, colour: name.w };
  }, [columns]);

  const base = useMemo(() => (onlyMissing ? found.filter((r) => lacks(r, fields)) : found),
    [found, onlyMissing, fields]);
  const rows = useMemo(() => sortRows(pickRows(base, columns, picks), columns, sort),
    [base, columns, picks, sort]);
  useEffect(() => { onScreen({ columns: drawn.map(({ c }) => c), rows }); }, [drawn, rows, onScreen]);

  /* ---- the window ---------------------------------------------------- */
  const wrap = useRef(null);
  const frame = useRef(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(600);
  useLayoutEffect(() => {
    const measure = () => setViewH(wrap.current?.clientHeight || 600);
    measure();
    window.addEventListener('resize', measure);
    return () => { window.removeEventListener('resize', measure); cancelAnimationFrame(frame.current); };
  }, []);
  useEffect(() => {
    if (wrap.current) wrap.current.scrollTop = 0;
    setScrollTop(0);
  }, [base, picks, sort]);
  const onScroll = (e) => {
    const top = e.currentTarget.scrollTop;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setScrollTop(top));
  };
  const win = windowOf(rows.length, rowH, scrollTop, viewH);

  const pickable = useMemo(() => columns
    .filter((c) => !c.rule && !HELD.includes(c.field))
    .map((c) => ({ key: c.key, label: c.label, group: c.group || c.label })), [columns]);
  const groups = useMemo(() => [...new Set(pickable.map((c) => c.group))].map((g) => [g, g]), [pickable]);
  const choose = (shown) => {
    const next = shown === null ? [] : pickable.map((c) => c.key).filter((k) => !shown.includes(k));
    setHidden(next);
    try { window.localStorage.setItem(hideKey(season), JSON.stringify(next)); } catch { /* this tab only */ }
  };
  const shownKeys = pickable.map((c) => c.key).filter((k) => !away.has(k));

  const read = cell && rows.find((r) => r.n === cell.n);
  const readAt = cell ? columns.findIndex((c) => c.key === cell.key) : -1;
  const held = Object.keys(picks).length;

  return (
    <>
      <div className="ims-toolbar md-tools">
        <ColumnPicker columns={pickable} groups={groups} fixedLabel="Description and colour"
          shown={shownKeys.length === pickable.length ? null : shownKeys} onChange={choose} />
        <CheckBox small label="No length or width" checked={onlyMissing} onChange={setOnlyMissing} />
        {(held > 0 || sort) && (
          <button type="button" className="btn-chip ims-clear" onClick={() => { setPicks({}); setSort(null); }}>
            <X size={14} /> Clear filters and sort
          </button>
        )}
        <p className="result-count ims-count">{rows.length} of {total} rows</p>
      </div>

      <div className="md-line" aria-live="polite">
        {read && readAt >= 0 ? (
          <>
            <b>{columns[readAt].label}</b>
            <span className="md-line-of">{read.c[fields.name]} · {read.c[fields.colour]}</span>
            <span className="md-line-text">{textOf(read, readAt) || '—'}</span>
          </>
        ) : <span className="muted">Click a cell to read all of it here</span>}
      </div>

      <div className="ims-wrap md-wrap" ref={wrap} onScroll={onScroll}>
        <table className="ims md" style={{ width: `${width}px` }}>
          <colgroup>{drawn.map(({ c }) => <col key={c.key} style={{ width: `${c.w}px` }} />)}</colgroup>
          <thead>
            <tr className="ims-bands">
              {bands.map((b) => (
                <th key={b.key} colSpan={b.span} scope="colgroup" title={b.label || undefined}
                  className={b.rule ? 'md-rule' : 'ims-band'}
                  style={{ background: b.color, color: inkOn(b.color) }}>
                  {/* Held at the pane's edge past the two columns that stay
                      put, and no wider than its own section. */}
                  {b.label && <span className="md-band" style={{ maxWidth: `${b.width - 26}px` }}>{b.label}</span>}
                </th>
              ))}
            </tr>
            <tr className="ims-heads">
              {drawn.map(({ c, i }) => (
                <th key={c.key} scope="col" title={c.label || undefined}
                  aria-sort={sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  className={[HELD.includes(c.field) && 'ims-frozen', c.rule && 'md-rule',
                    inkOn(c.color) === '#FFFFFF' && 'md-dark'].filter(Boolean).join(' ') || undefined}
                  style={{ background: c.color, color: inkOn(c.color), left: left[c.field] }}>
                  {!c.rule && (
                    <span className="colf-head">
                      <span className="ims-label">{c.label}</span>
                      <Funnel column={c} columns={columns} at={i} rows={base}
                        picks={picks} setPicks={setPicks} sort={sort} setSort={setSort} />
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody onClick={(e) => {
            const td = e.target.closest('td[data-col]');
            if (td) setCell({ n: Number(td.parentNode.dataset.n), key: td.dataset.col });
          }}>
            {win.above > 0 && <tr className="ims-gap" style={{ height: `${win.above}px` }}><td colSpan={drawn.length} /></tr>}
            {rows.slice(win.first, win.last).map((r) => (
              <Row key={r.n} r={r} drawn={drawn} palette={palette} left={left}
                picked={cell?.n === r.n ? cell.key : null} />
            ))}
            {win.below > 0 && <tr className="ims-gap" style={{ height: `${win.below}px` }}><td colSpan={drawn.length} /></tr>}
          </tbody>
        </table>
        {rows.length === 0 && <p className="muted ims-none">Nothing in this season answers to that.</p>}
      </div>
    </>
  );
}
