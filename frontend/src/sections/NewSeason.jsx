import { useEffect, useState } from 'react';
import { CalendarPlus, Copy, Search } from 'lucide-react';
import { api } from '../api.js';
import { canAddStyle, readSession } from '../session.js';
import { ALL_PARTS, defaultSource, importItems } from '../importParts.js';
import { PartsBoxes, StyleList } from './StyleChooser.jsx';

// What a copy is for, said to an account that may not make one.
// Not a season code, so no style is in it (seasons are S or F and two digits).
const NOT_YET = 'new';

const COPY_LOCKED = 'Copying makes styles, and only the checker and superadmin'
  + ' accounts add styles, for now.';

/**
 * A new season: empty, or a copy of a past one.
 *
 * Asked for on 15 Dec 2026: "when creating a new seasons add choice to copy
 * information from the past seasons … so create a fresh seasons or a copy
 * paste from past seasons. the current flow is create new seasons first
 * then import it.. i know this works too but it will confuse the people".
 *
 * So the "+" beside the season opens this, and the copy is part of making
 * the season rather than a second errand afterwards:
 *   - Fresh: the season alone, as the "+" always made it.
 *   - Copy: a past season's styles, all ticked to start with (untick what
 *     does not run again), each bringing the parts it is told to, into the
 *     collections they were in — and that season's Parameter values and
 *     duty categories, unless that box is unticked.
 *
 * A copy asks once more before it runs, saying how many styles and from
 * where: three hundred styles made by a slip are three hundred to delete
 * one at a time. Then one call makes the season and the copies together,
 * all or nothing (repo.create_season).
 *
 * `codes` is the seasons there are, newest first.
 */
export default function NewSeason({ codes, onClose, onMade }) {
  const [mayCopy] = useState(() => canAddStyle(readSession()));
  const [code, setCode] = useState('');
  const [copy, setCopy] = useState(false);
  const [source, setSource] = useState('');
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState('');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState({});
  const [shared, setShared] = useState(ALL_PARTS);
  const [rates, setRates] = useState(true);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const want = code.trim().toUpperCase();
  const wellFormed = /^[SF]\d{2}$/.test(want);
  const taken = codes.includes(want);
  const codeProblem = !want ? '' : !wellFormed
    ? 'A season code is S or F and two digits, like F29.'
    : taken ? `${want} exists already.` : '';

  // Where a copy comes from, until it is chosen: the same half of the year
  // before. Follows the code while it is being typed, not after a choice.
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (!chosen && wellFormed) setSource(defaultSource(codes, want));
  }, [want, wellFormed, chosen, codes]);

  // Every style ticked to start with: a copy is the season again, less
  // what does not run. Nothing is "already" in a season that is not made.
  useEffect(() => {
    if (!copy || !source) return undefined;
    let live = true;
    setRows(null); setPicked({}); setFailed('');
    // Asked against no season at all: the one being made has nothing in it
    // yet, so no style is "already" there.
    api.importableStyles(source, NOT_YET)
      .then((r) => {
        if (!live) return;
        setRows(r || []);
        setPicked(Object.fromEntries((r || []).map((x) => [x.id, null])));
      })
      .catch((err) => {
        if (live) { setRows([]); setFailed(err.message || 'Could not load that season.'); }
      });
    return () => { live = false; };
  }, [copy, source]);

  useEffect(() => {
    const esc = (e) => {
      if (e.key !== 'Escape' || busy) return;
      if (sure) setSure(false); else onClose();
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [busy, sure, onClose]);

  const count = Object.keys(picked).length;
  const own = Object.values(picked).filter(Boolean).length;
  const ready = wellFormed && !taken && !busy && (!copy || (source && rows !== null));

  const make = async () => {
    if (!ready) return;
    // A copy is said back once before it runs.
    if (copy && !sure) { setSure(true); return; }
    setBusy(true);
    setError('');
    try {
      let made;
      if (copy) {
        made = await api.copySeason({
          code: want, source, rates,
          items: importItems(rows, picked, shared, true, ''),
        });
      } else {
        await api.addMeta('season', want);
        made = { season: want, source: null, styles: 0, rates_from: null };
      }
      onMade?.(want, made);
    } catch (err) {
      setError(err.message || 'Could not make that season.');
      setSure(false);
      setBusy(false);
    }
  };

  const what = count === 1 ? '1 style' : `${count} styles`;

  return (
    <div className="dialog-backdrop"
      onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className={`dialog import-dialog im-dialog ns-dialog${copy ? ' is-copy' : ''}`}
        role="dialog" aria-modal="true" aria-label="New season">
        <h3>New season</h3>

        {sure ? (
          <div className="ns-sure">
            <p className="ns-sure-q">
              Make <strong>{want}</strong> and copy <strong>{what}</strong> from
              {' '}<strong>{source}</strong> into it?
            </p>
            <ul className="import-carries">
              {count > 0 && (
                <li className="yes">
                  Each in the collection it was in, linked to {source} as the same garment
                  {own ? ` (${own} with ${own === 1 ? 'its' : 'their'} own parts)` : ''}
                </li>
              )}
              <li className={rates ? 'yes' : 'no'}>
                {rates
                  ? `${source}'s Parameter values and duty categories`
                  : `Not ${source}'s Parameter values: ${want} starts on the newest season's`}
              </li>
              <li className="no">
                Never the Tracking Admin ticks, notes, pen marks or prices — those are {want}&rsquo;s to decide
              </li>
            </ul>
            {error && <p className="import-error" role="alert">{error}</p>}
            <div className="dialog-actions">
              <button type="button" className="btn-ghost" disabled={busy}
                onClick={() => setSure(false)}>
                Back
              </button>
              <button type="button" className="btn btn-save" autoFocus disabled={busy}
                onClick={make}>
                {busy ? `Copying ${what}…` : `Make ${want} with ${what}`}
              </button>
            </div>
          </div>
        ) : (
          <>
            <label className="ns-code">
              <span>Season code</span>
              <input className="input" autoFocus value={code} maxLength={3}
                placeholder="e.g. F29" aria-label="New season code"
                disabled={busy}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => { if (e.key === 'Enter' && !copy) { e.preventDefault(); make(); } }} />
              {codeProblem && <small className="ns-problem">{codeProblem}</small>}
            </label>

            <div className="add-choices ns-choices" role="radiogroup" aria-label="How to start it">
              <button type="button" role="radio" aria-checked={!copy}
                className={`add-choice${!copy ? ' on' : ''}`} disabled={busy}
                onClick={() => setCopy(false)}>
                <CalendarPlus size={24} strokeWidth={1.7} aria-hidden="true" />
                <strong>Fresh</strong>
                <span>An empty season, on the newest season&rsquo;s Parameter values.</span>
              </button>
              <button type="button" role="radio" aria-checked={copy}
                className={`add-choice${copy ? ' on' : ''}`} disabled={!mayCopy || busy}
                title={mayCopy ? undefined : COPY_LOCKED}
                onClick={() => setCopy(true)}>
                <Copy size={24} strokeWidth={1.7} aria-hidden="true" />
                <strong>Copy from a past season</strong>
                <span>
                  {mayCopy
                    ? 'Its styles and its Parameter values. Untick what does not run again.'
                    : COPY_LOCKED}
                </span>
              </button>
            </div>

            {copy && (
              <>
                <div className="im-from">
                  <label className="im-from-season">
                    <span>From</span>
                    <select className="input" value={source} disabled={busy}
                      aria-label="Season to copy"
                      onChange={(e) => { setChosen(true); setSource(e.target.value); }}>
                      {!source && <option value="">Choose…</option>}
                      {codes.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label className="import-search">
                    <Search size={15} aria-hidden="true" />
                    <input className="input" value={query}
                      placeholder="Find a style or a collection"
                      aria-label="Find a style or a collection"
                      onChange={(e) => setQuery(e.target.value)} />
                  </label>
                </div>

                <StyleList rows={rows} failed={failed} source={source}
                  season={want || 'the new season'} query={query}
                  picked={picked} setPicked={setPicked} shared={shared} busy={busy} />

                <PartsBoxes value={shared} onChange={setShared} busy={busy}
                  legend="What the styles bring" />

                <label className="im-radio ns-rates">
                  <input type="checkbox" checked={rates} disabled={busy}
                    onChange={() => setRates((was) => !was)} />
                  Also copy {source || 'its'}&rsquo;s Parameter values and duty categories
                </label>
              </>
            )}

            {error && <p className="import-error" role="alert">{error}</p>}

            <div className="dialog-actions im-actions">
              {copy && (
                <span className="im-count">
                  {count ? `${count} ticked` : 'No styles ticked: the season and its values only'}
                  {own ? ` · ${own} with ${own === 1 ? 'its' : 'their'} own parts` : ''}
                </span>
              )}
              <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="btn btn-save" disabled={!ready} onClick={make}>
                {busy ? 'Making…'
                  : copy ? `Make ${want || 'the season'} with ${what}…`
                    : `Make ${want || 'the season'}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
