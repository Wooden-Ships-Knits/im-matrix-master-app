import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download } from 'lucide-react';
import { api } from '../api.js';
import BandRight from '../components/BandRight.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { CheckBox, useToast } from '../components/ui.jsx';
import { csvOf, download } from '../csv.js';
import { HEADS, cm, fileRows, lacks, listRows } from '../masterlist.js';
import { useSeason } from '../season.js';
import { xlsxOf } from '../xlsx.js';

/**
 * Master Data: every style of the season with its length and width.
 *
 * From the 29 Dec 2026 checklist, which asked for a master list of styles
 * with their length and width data. The two are the S/M ones, the size the
 * others are graded from, typed in the style editor under Packaging; a
 * yellow cell is one nobody has filled in, and its style's name opens it.
 *
 * Read only: a second place to type them would be a second place to
 * disagree. The export is what is on screen.
 */
export default function MasterList() {
  const season = useSeason();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);

  useEffect(() => {
    if (!season) return undefined;
    let live = true;
    setRows(null); setError('');
    api.matrix({ season, include_parked: true })
      .then((r) => { if (live) setRows(r); })
      .catch((e) => { if (live) setError(e.message || 'Could not load the list'); });
    return () => { live = false; };
  }, [season]);

  const shown = useMemo(() => listRows(rows || [], { query, onlyMissing }),
    [rows, query, onlyMissing]);
  const missing = useMemo(() => (rows || []).filter(lacks).length, [rows]);

  const save = async (kind) => {
    const name = `master-list-${season.toLowerCase()}-${new Date().toISOString().slice(0, 10)}`;
    try {
      if (kind === 'csv') download(`${name}.csv`, csvOf(HEADS, fileRows(shown)));
      else {
        download(`${name}.xlsx`,
          await xlsxOf(HEADS, fileRows(shown), { sheet: season, freeze: 1 }));
      }
    } catch (e) {
      toast?.(e.message || 'The workbook could not be made', 'error');
    }
  };

  const size = (v) => (
    <td className={`num${cm(v) ? '' : ' is-missing'}`} title={cm(v) ? undefined : 'Not filled in yet'}>
      {cm(v)}
    </td>
  );

  return (
    <>
      <header className="band">
        <div className="band-row"><Wordmark /><SeasonTag /><BandRight /></div>
      </header>
      <main className="page">
        <section className="card card-pad ml-bar">
          <h2 className="card-title">Master Data</h2>
          <input className="input" type="search" value={query} placeholder="Find a style"
            aria-label="Find a style" onChange={(e) => setQuery(e.target.value)} />
          <CheckBox label="Only the ones missing a figure" checked={onlyMissing}
            onChange={setOnlyMissing} />
          {rows && (
            <span className="result-count">
              {shown.length} of {rows.length} styles · {missing} missing a figure
            </span>
          )}
          <span className="ml-files">
            <button type="button" className="btn-chip" disabled={!shown.length}
              onClick={() => save('xlsx')}>
              <Download size={14} aria-hidden="true" /> Excel
            </button>
            <button type="button" className="btn-chip" disabled={!shown.length}
              onClick={() => save('csv')}>
              <Download size={14} aria-hidden="true" /> CSV
            </button>
          </span>
        </section>

        {!season && (
          <p className="result-count mx-waiting">
            No season chosen. Pick one on the <Link to="/">main menu</Link>.
          </p>
        )}
        {error && <section className="card card-pad"><p className="costing-missing">{error}</p></section>}
        {season && !rows && !error && <div className="spinner" aria-label="Loading" />}
        {rows && shown.length === 0 && <p className="result-count">No styles for this selection.</p>}
        {shown.length > 0 && (
          <section className="card ml-card">
            <table className="ml-table">
              <thead>
                <tr>
                  <th>Style</th><th>Collection</th><th>Style code</th>
                  <th className="num">Length S/M (cm)</th><th className="num">Width S/M (cm)</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <th scope="row"><Link to={`/edit/${r.id}`}>{r.name}</Link></th>
                    <td>{r.collection}</td>
                    <td>{r.style_code}</td>
                    {size(r.length_sm)}
                    {size(r.width_sm)}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </>
  );
}
