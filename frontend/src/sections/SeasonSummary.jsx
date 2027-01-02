import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { api } from '../api.js';
import { Panel } from '../components/ui.jsx';
import { openingSeason, useSeason } from '../season.js';
import { LINES, TOTAL_LABELS, summaryBlocks, unplaced, yearsBack } from '../summary.js';

const shown = (cell, key) => {
  const v = cell?.[key];
  if (v == null) return '–';
  return key === 'average' ? v.toFixed(2) : v;
};

/**
 * The season summary, over whatever screen it was asked for from: the team's
 * SUMMARY MASTER, block for block. What each number counts is in summary.js.
 *
 * It opens on the season the app is on and can be turned to another without
 * moving the app there: looking up last fall should not change the board
 * underneath.
 */
export default function SeasonSummary({ onClose }) {
  const chosen = useSeason();
  const [codes, setCodes] = useState(null);
  const [picked, setPicked] = useState(null);
  const [seasons, setSeasons] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(() => new Set(['all']));
  // Kept while the panel is up: F26 is a column of F27, F26 and F28.
  const kept = useRef(new Map());

  const season = picked || chosen;

  useEffect(() => {
    let live = true;
    api.meta().then((m) => {
      if (!live) return;
      const all = m?.seasons || [];
      setCodes(all.map((s) => s.code));
      if (!chosen) setPicked((was) => was || openingSeason(all));
    }).catch((err) => { if (live) setError(err?.message || 'Could not load the summary'); });
    return () => { live = false; };
  }, [chosen]);

  useEffect(() => {
    if (!codes || !season) return undefined;
    let live = true;
    setSeasons(null);
    setError('');
    const rowsOf = (code) => {
      if (!codes.includes(code)) return null;
      if (!kept.current.has(code)) {
        const asked = api.matrix({ season: code, include_parked: true });
        asked.catch(() => kept.current.delete(code));
        kept.current.set(code, asked);
      }
      return kept.current.get(code);
    };
    const years = yearsBack(season);
    Promise.all(years.map(rowsOf)).then((all) => {
      if (!live) return;
      setSeasons(years.map((code, i) => ({
        code, rows: all[i], repeats: codes.includes(yearsBack(code, 2)[1]),
      })));
    }).catch((err) => { if (live) setError(err?.message || 'Could not load the summary'); });
    return () => { live = false; };
  }, [codes, season]);

  const blocks = useMemo(() => (seasons ? summaryBlocks(seasons) : []), [seasons]);
  const lost = seasons ? unplaced(seasons[0].rows) : 0;
  const allOpen = blocks.length > 0 && blocks.every((b) => open.has(b.key));
  const flip = (key) => setOpen((was) => {
    const next = new Set(was);
    if (!next.delete(key)) next.add(key);
    return next;
  });
  // The first column of each side, where the line between the two is drawn.
  const edge = (i) => (seasons && i % seasons.length === 0 ? 'is-edge' : '');
  const look = (i, cell, key) => `${edge(i)}${cell?.[key] ? '' : ' is-none'}`.trim() || undefined;

  return (
    <Panel label="Season summary" className="sum" onClose={onClose}>
      <div className="sum-head">
        <h3>Season summary</h3>
        <select className="input" aria-label="Season" value={season || ''}
          onChange={(e) => setPicked(e.target.value)}>
          {(codes || (season ? [season] : [])).map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {seasons && (
          <button type="button" className="btn-chip ghost"
            onClick={() => setOpen(new Set(allOpen ? [] : blocks.map((b) => b.key)))}>
            {allOpen ? 'Close all' : 'Open all'}
          </button>
        )}
        <button type="button" className="icon-btn sum-close" aria-label="Close" title="Close"
          onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {error && <p className="sum-note" role="alert">{error}</p>}
      {!error && !seasons && <p className="sum-note" role="status">Loading…</p>}
      {!error && seasons && (
        <>
          <div className="sum-scroll">
            <table className="sum-table">
              <thead>
                <tr>
                  <th rowSpan={2} scope="col">Styles</th>
                  <th colSpan={seasons.length} scope="colgroup" className="is-edge">000 - AV</th>
                  <th colSpan={seasons.length} scope="colgroup" className="is-edge">SY - AV</th>
                </tr>
                <tr>
                  {['000', 'sy'].map((side) => seasons.map((s, i) => (
                    <th key={side + s.code} scope="col" className={edge(i) || undefined}
                      title={s.rows ? undefined : `${s.code} is not in the app`}>{s.code}</th>
                  )))}
                </tr>
              </thead>
              <tbody>
                {blocks.map((b) => (
                  <Fragment key={b.key}>
                    <tr className={`sum-block${b.name === null ? ' is-all' : ''}${b.level ? ' is-part' : ''}`}>
                      <th scope="row">
                        <button type="button" aria-expanded={open.has(b.key)}
                          onClick={() => flip(b.key)}>
                          <ChevronRight size={15} aria-hidden="true" />
                          <span>{b.name === null ? 'Grand total' : (b.name || 'Without a collection')}</span>
                        </button>
                      </th>
                      {b.cells.map((c, i) => <td key={i} className={look(i, c, 'styles')}>{shown(c, 'styles')}</td>)}
                    </tr>
                    {open.has(b.key) && LINES.map((line) => (
                      <tr key={line.key} className={line.starts ? 'is-start' : undefined}>
                        <th scope="row">{(b.name === null && TOTAL_LABELS[line.key]) || line.label}</th>
                        {b.cells.map((c, i) => (
                          <td key={i} className={look(i, c, line.key)}>{shown(c, line.key)}</td>
                        ))}
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sum-note">
            A style counts on a side when it has a colour there, so one sold on both is in both.
            One in two collections is in both of them; the rows “not in other collections” count
            it once, in the upper one.
            A dash is what the app cannot know: its first season is {codes[codes.length - 1]}.
            {lost > 0 && ` ${lost} in ${season} have no warehouse on any colour and are not counted.`}
          </p>
        </>
      )}
    </Panel>
  );
}
