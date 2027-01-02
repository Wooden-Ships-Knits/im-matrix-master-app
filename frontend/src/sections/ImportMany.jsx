import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../api.js';
import { ALL_PARTS, defaultSource, importItems } from '../importParts.js';
import { PartsBoxes, StyleList } from './StyleChooser.jsx';

/**
 * Import styles from a past season: as many as are picked, each bringing
 * what it is told to.
 *
 * Asked for on 15 Dec 2026, with the "+" beside the season on the front
 * door framed in red: "it's better to show a button 'Import Style from past
 * seaons or new' then if Import styles is clicked, the user can choose
 * which styles to be imported and also a break down if that style also add
 * everything or just few information like colorways, photo etc".
 *
 * So: a season's styles, collection by collection, each with a tick box.
 * What to bring is said once for all of them (the nine parts, as before),
 * and any one style can be opened to bring less or more than the rest.
 *
 * One press imports them all, in one transaction (repo.import_styles): all
 * of them or none. A style whose garment the season has already is shown
 * and cannot be ticked — importing it again would put it on the sheet
 * twice.
 *
 * The one-style import (ImportStyle) is still the Matrix's, from a
 * collection's add slot. The list and the boxes are StyleChooser's, shared
 * with a new season made as a copy (NewSeason).
 */
export default function ImportMany({ season, onClose, onImported }) {
  const [codes, setCodes] = useState(null);
  const [collections, setCollections] = useState([]);
  const [source, setSource] = useState('');
  // null while it loads.
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState('');
  const [query, setQuery] = useState('');
  // {id: null} follows the shared parts; {id: [...]} is that style's own.
  const [picked, setPicked] = useState({});
  const [shared, setShared] = useState(ALL_PARTS);
  const [keep, setKeep] = useState(true);
  const [into, setInto] = useState('');
  const [newInto, setNewInto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.meta()
      .then((m) => {
        const all = (m?.seasons || []).map((s) => s.code);
        setCodes(all.filter((c) => c !== season));
        setCollections(m?.collections_by_season?.[season] || []);
        setSource(defaultSource(all, season));
      })
      .catch(() => { setCodes([]); setFailed('Could not load the seasons.'); });
  }, [season]);

  // A new season to pick from starts a new pick: ticks on a list that is no
  // longer on screen would be imported without being seen.
  useEffect(() => {
    if (!source) return undefined;
    let live = true;
    setRows(null); setPicked({}); setFailed('');
    api.importableStyles(source, season)
      .then((r) => { if (live) setRows(r || []); })
      .catch((err) => {
        if (live) { setRows([]); setFailed(err.message || 'Could not load that season.'); }
      });
    return () => { live = false; };
  }, [source, season]);

  // Escape from anywhere, not only from a box inside the dialog: after a
  // tap the focus is often on the page under it.
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [busy, onClose]);

  const count = Object.keys(picked).length;
  const own = Object.values(picked).filter(Boolean).length;

  const submit = async () => {
    if (!count || busy) return;
    setBusy(true);
    setError('');
    try {
      const made = await api.importStyles(season,
        importItems(rows, picked, shared, keep, into));
      onImported?.(made, source);
    } catch (err) {
      setError(err.message || 'Could not import those styles');
      setBusy(false);
    }
  };

  return (
    <div className="dialog-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="dialog import-dialog im-dialog" role="dialog" aria-modal="true"
        aria-label={`Import styles into ${season}`}>
        <h3>Import styles into {season}</h3>
        <p className="import-sub">
          Tick the styles, then say what they bring. Each is linked to the
          season it came from as the same garment.
        </p>

        <div className="im-from">
          <label className="im-from-season">
            <span>From</span>
            <select className="input" value={source} disabled={!codes || busy}
              aria-label="Season to import from"
              onChange={(e) => setSource(e.target.value)}>
              {!codes && <option value="">Loading…</option>}
              {(codes || []).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="import-search">
            <Search size={15} aria-hidden="true" />
            <input className="input" value={query} placeholder="Find a style or a collection"
              aria-label="Find a style or a collection"
              onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>

        <StyleList rows={rows} failed={failed} source={source} season={season}
          query={query} picked={picked} setPicked={setPicked} shared={shared}
          busy={busy} />

        {/* For every style ticked, unless it was given its own. */}
        <PartsBoxes value={shared} onChange={setShared} busy={busy} />

        <div className="im-into" role="radiogroup" aria-label={`Collection in ${season}`}>
          <label className="im-radio">
            <input type="radio" checked={keep} disabled={busy}
              onChange={() => setKeep(true)} />
            Each in the collection it was in
          </label>
          <div className="im-radio-row">
            <label className="im-radio">
              <input type="radio" checked={!keep} disabled={busy}
                onChange={() => setKeep(false)} />
              All into
            </label>
            <div className="import-into">
              {newInto ? (
                <input className="input" value={into} disabled={keep || busy}
                  placeholder="New collection name"
                  aria-label={`New collection in ${season}`}
                  onChange={(e) => setInto(e.target.value.toUpperCase())} />
              ) : (
                <select className="input" value={into} disabled={keep || busy}
                  aria-label={`Collection in ${season} for every style`}
                  onChange={(e) => setInto(e.target.value)}>
                  <option value="">No collection</option>
                  {collections.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              )}
              <button type="button" className="btn-chip ghost" disabled={keep || busy}
                onClick={() => { setNewInto((was) => !was); setInto(''); }}>
                {newInto ? 'Choose existing' : '+ New collection'}
              </button>
            </div>
          </div>
        </div>

        <ul className="import-carries">
          <li className="no">
            Never the Tracking Admin ticks, notes, pen marks or prices — those are
            {' '}{season}&rsquo;s to decide
          </li>
        </ul>

        {error && <p className="import-error" role="alert">{error}</p>}

        <div className="dialog-actions im-actions">
          <span className="im-count">
            {count ? `${count} ticked` : 'Nothing ticked yet'}
            {own ? ` · ${own} with ${own === 1 ? 'its' : 'their'} own parts` : ''}
          </span>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-save" onClick={submit}
            disabled={!count || busy || (!keep && newInto && !into.trim())}>
            {busy ? 'Importing…'
              : `Import ${count || ''} ${count === 1 ? 'style' : 'styles'} into ${season}`}
          </button>
        </div>
      </div>
    </div>
  );
}
