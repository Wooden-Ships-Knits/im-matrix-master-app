import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Download, ExternalLink, RefreshCw } from 'lucide-react';
import { api } from '../api.js';
import BandRight from '../components/BandRight.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { useToast } from '../components/ui.jsx';
import { csvOf, download } from '../csv.js';
import { fieldsOf, fileOf, inkOn, searchRows, todayIso, widthOf } from '../masterdata.js';
import MasterAdvanced from '../sections/MasterAdvanced.jsx';
import MasterSheet from '../sections/MasterSheet.jsx';
import { useSeason } from '../season.js';
import { xlsxOf } from '../xlsx.js';

/**
 * Master Data: the season's tab of the MASTER DATA PLANNING spreadsheet, one
 * row per style and colour.
 *
 * Asked for on 31 Dec 2026: "Master Data should be like this. Build it
 * similar like in the spreadsheet. I want we have 2 views." The Spreadsheet
 * view is the sheet, its own columns in its own colours. The Advanced view
 * is the same rows as styles: a photo, and where each colour stands.
 *
 * Read only: the team types into the sheet every day, and a second place to
 * type would be a second place to disagree. A season without a tab laid out
 * this way is drawn from the app's own data under the same headings.
 */
const VIEW_KEY = 'im-master:masterdata-view';
const readView = () => {
  try { return window.localStorage.getItem(VIEW_KEY) === 'advanced' ? 'advanced' : 'sheet'; }
  catch { return 'sheet'; }
};

const VIEWS = [{ key: 'sheet', label: 'Spreadsheet' }, { key: 'advanced', label: 'Advanced' }];

const clock = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function Source({ source, season, busy, onRefresh }) {
  const own = source.kind === 'app';
  return (
    <div className="md-source">
      {own ? (
        <span>
          {source.reason === 'no_tab' && `The spreadsheet has no ${season} tab yet, so this is the app's own data.`}
          {source.reason === 'old_layout' && `The spreadsheet's ${season} tab has the old layout, so this is the app's own data.`}
          {source.reason === 'unread' && 'The spreadsheet could not be read, so this is the app\'s own data.'}
        </span>
      ) : (
        <span>From {source.title}, {season} tab, read at {clock(source.read_at)}</span>
      )}
      {source.problem && <span className="md-problem">{source.problem}</span>}
      <button type="button" className="md-link" onClick={onRefresh} disabled={busy}>
        <RefreshCw size={13} aria-hidden="true" className={busy ? 'md-spin' : ''} /> Refresh
      </button>
      {source.url && (
        <a className="md-link" href={source.url} target="_blank" rel="noreferrer">
          <ExternalLink size={13} aria-hidden="true" /> Open the spreadsheet
        </a>
      )}
    </div>
  );
}

function ExportMenu({ onPick, disabled }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const shut = (e) => { if (!e.target.closest?.('.ims-export')) setOpen(false); };
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', shut);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', shut);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const pick = (kind) => { setOpen(false); onPick(kind); };
  return (
    <div className="ims-export">
      <button type="button" className="btn-chip export" disabled={disabled}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        title="The rows and columns on the screen, as Excel or CSV">
        <Download size={14} /> Export <ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && (
        <div className="ims-export-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => pick('xlsx')}>Excel <span>.xlsx</span></button>
          <button type="button" role="menuitem" onClick={() => pick('csv')}>CSV <span>.csv</span></button>
        </div>
      )}
    </div>
  );
}

export default function MasterData() {
  const season = useSeason();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(readView);
  const [query, setQuery] = useState('');
  // What the view below has on the screen, for the file: { columns, rows }.
  const [onScreen, setOnScreen] = useState(null);

  useEffect(() => {
    if (!season) return undefined;
    let live = true;
    setData(null); setError(''); setOnScreen(null);
    api.masterData(season)
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e.message || 'Could not load the list'); });
    return () => { live = false; };
  }, [season]);

  const refresh = async () => {
    setBusy(true);
    try {
      const d = await api.masterData(season, true);
      // The season may have been changed while the sheet was being read.
      setData((was) => (was && was.season === d.season ? d : was));
    } catch (e) {
      toast?.(e.message || 'Could not load the list', 'error');
    } finally {
      setBusy(false);
    }
  };

  const choose = (next) => {
    setView(next);
    try { window.localStorage.setItem(VIEW_KEY, next); } catch { /* this tab only */ }
  };

  const columns = useMemo(() => (data?.columns || [])
    .map((c, i) => ({ ...c, w: widthOf(c, data.rows, i) })), [data]);
  const fields = useMemo(() => fieldsOf(columns), [columns]);
  const rows = useMemo(() => searchRows(data?.rows || [], query), [data, query]);
  const today = todayIso();
  const seen = useCallback((what) => setOnScreen(what), []);

  const save = async (kind) => {
    const file = fileOf(columns, onScreen.columns, onScreen.rows);
    const name = `master-data-${season.toLowerCase()}-${today}`;
    try {
      if (kind === 'csv') { download(`${name}.csv`, csvOf(file.heads, file.rows)); return; }
      const at = file.columns.map((c) => columns.indexOf(c));
      const fill = (hex) => (hex && hex !== '#ffffff'
        ? { fill: hex.slice(1).toUpperCase(), ink: inkOn(hex).slice(1) } : null);
      download(`${name}.xlsx`, await xlsxOf(file.heads, file.rows, {
        sheet: season,
        freeze: file.columns.findIndex((c) => c.field === 'colour') + 1,
        headPaint: file.columns.map((c) => fill(c.color) || { fill: 'FFFFFF', ink: '1F1F1F' }),
        paint: (r, i) => fill(data.palette[onScreen.rows[r].b[at[i]]]),
      }));
    } catch (e) {
      toast?.(e.message || 'The workbook could not be made', 'error');
    }
  };

  return (
    <>
      <header className="band mx-bar">
        <div className="band-row">
          <Wordmark />
          <div className="mx-sheets"><span className="card-title tab on">Master Data</span></div>
          <SeasonTag /><BandRight />
        </div>
      </header>
      <main className="page ims-page md-page">
        {!season && (
          <p className="result-count mx-waiting">
            No season chosen. Pick one on the <Link to="/">main menu</Link>.
          </p>
        )}
        {error && <section className="card card-pad"><p className="costing-missing">{error}</p></section>}
        {season && !data && !error && <div className="spinner" aria-label="Loading" />}
        {data && (
          <>
            <div className="ims-toolbar">
              <div className="seg" role="group" aria-label="View">
                {VIEWS.map(({ key, label }) => (
                  <button key={key} type="button" className={`seg-btn${view === key ? ' on' : ''}`}
                    aria-pressed={view === key} onClick={() => choose(key)}>{label}</button>
                ))}
              </div>
              <input className="input ims-find" type="search" value={query}
                placeholder="Find a style, a colour, a person" aria-label="Find a style, a colour, a person"
                onChange={(e) => setQuery(e.target.value)} />
              <Source source={data.source} season={season} busy={busy} onRefresh={refresh} />
              <ExportMenu disabled={!onScreen?.rows.length} onPick={save} />
            </div>
            {view === 'sheet' ? (
              <MasterSheet key={season} season={season} columns={columns} rows={rows}
                total={data.rows.length} palette={data.palette} fields={fields} onScreen={seen} />
            ) : (
              <MasterAdvanced key={season} columns={columns} rows={rows}
                fields={fields} today={today} onScreen={seen} />
            )}
          </>
        )}
      </main>
    </>
  );
}
