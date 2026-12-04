import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import { cardPhoto, firstTab, fmtTab } from '../releasePlan.js';
import DoublePhotos from './DoublePhotos.jsx';

/**
 * The planning board: the season's SY-AV styles on the left, the Marketing
 * Calendar's releases on the right, each split into its collections. A
 * style is dragged onto a release and a collection; dragged between them
 * to move it; dragged back onto the library, or ×, to take it off.
 *
 * One release at a time, chosen by its tab, the way the sheet has a tab per
 * release date; inside it, one collection at a time, by a tab of its own
 * (ESSENTIALS, BEACH + LAKE, No collection) — the sheet's ESS REPEATS and
 * BEACH REPEATS. A style dragged over either kind of tab opens it; dropped
 * on a collection tab it goes under that collection, on a release tab under
 * the release's only collection or none.
 *
 * A release reads like the team's release-plan sheet: each style a column,
 * its SY colours down it, each a photo over a box with the style and the
 * colour — blue for a repeat colour, white for a new one, the sheet's own
 * legend (REPEAT COLOR).
 *
 * What is placed here IS the release plan — the release view, /api/v1 and
 * the Blast Planner all read it (release_plan/store.py, board()). Every
 * drop is saved at once; the board is redrawn from the server after it.
 */
const DRAG = 'application/x-release-style';
const UNSCHEDULED = 'unscheduled';
const zoneId = (key, collection) => `${key}::${collection || ''}`;
// How long a drag rests on a tab before the tab opens.
const OPEN_AFTER_MS = 450;
// Today as the calendar writes it, in the reader's own day.
const todayIso = () => new Date().toLocaleDateString('sv-SE');

export default function ReleaseBoard({ season, onChanged }) {
  const toast = useToast();
  const [board, setBoard] = useState(null);
  const [query, setQuery] = useState('');
  const [onlyFree, setOnlyFree] = useState(false);
  const [over, setOver] = useState(null);       // the zone under a drag
  const [seeding, setSeeding] = useState(false);
  const [tab, setTab] = useState(null);         // the open release's key
  const [zoneTab, setZoneTab] = useState({});   // {release key: its open collection}
  const openZoneOf = (key, c) => setZoneTab((z) => ({ ...z, [key]: c }));
  const tabRefs = useRef({});
  const opening = useRef(null);                 // {key, timer} while a drag rests on a tab
  const stopOpening = () => { clearTimeout(opening.current?.timer); opening.current = null; };
  useEffect(() => stopOpening, []);

  const load = () => api.releaseBoard(season).then(setBoard);
  useEffect(() => {
    setBoard(null);
    load().catch((err) => toast?.(err.message || 'Could not load the board', 'error'));
  }, [season]);

  const library = board?.library || [];
  const byId = useMemo(() => Object.fromEntries(library.map((s) => [s.style_id, s])), [library]);
  const placed = board?.placed || [];
  const times = useMemo(() => {
    const n = {};
    placed.forEach((p) => { n[p.style_id] = (n[p.style_id] || 0) + 1; });
    return n;
  }, [placed]);
  const inZone = useMemo(() => {
    const z = {};
    placed.forEach((p) => {
      // A placement whose release left the calendar waits under No date yet.
      const id = p.gone ? zoneId(UNSCHEDULED, '') : zoneId(p.release_key, p.collection);
      (z[id] ||= []).push(p);
    });
    Object.values(z).forEach((list) => list.sort((a, b) => a.sort_order - b.sort_order));
    return z;
  }, [placed]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = library.filter((s) => (!onlyFree || !times[s.style_id])
    && words.every((w) => s.name.toLowerCase().includes(w)));

  const saved = () => load().then(() => onChanged?.()).catch(() => {});
  const failed = (err) => { toast?.(err.message || 'Could not save that', 'error'); load().catch(() => {}); };

  const place = (styleId, from, key, collection) => {
    if (from === key && placed.some((p) => p.style_id === styleId && p.release_key === key
      && p.collection === collection)) return;
    setBoard((b) => ({
      ...b,
      placed: [...b.placed.filter((p) => !(p.style_id === styleId
        && (p.release_key === key || p.release_key === from))),
      { release_key: key, style_id: styleId, collection, sort_order: 1e9, gone: false }],
    }));
    api.placeStyle(season, key, collection, styleId, from).then(saved, failed);
  };
  const remove = (styleId, key) => {
    setBoard((b) => ({
      ...b,
      placed: b.placed.filter((p) => !(p.style_id === styleId && p.release_key === key)),
    }));
    api.unplaceStyle(season, key, styleId).then(saved, failed);
  };

  const seed = async () => {
    setSeeding(true);
    try {
      const out = await api.seedBoard(season);
      toast?.(`Board filled from INDEX: ${out.placed} styles placed`);
      await saved();
    } catch (err) {
      toast?.(err.message || 'Could not fill the board', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const startDrag = (e, styleId, from) => {
    e.dataTransfer.setData(DRAG, JSON.stringify({ styleId, from }));
    e.dataTransfer.effectAllowed = 'move';
  };
  const dragged = (e) => {
    try { return JSON.parse(e.dataTransfer.getData(DRAG)); } catch { return null; }
  };
  const zoneProps = (key, collection) => {
    const id = zoneId(key, collection);
    return {
      className: `rpb-zone${over === id ? ' is-over' : ''}`,
      onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (over !== id) setOver(id); },
      onDragLeave: () => { if (over === id) setOver(null); },
      onDrop: (e) => {
        e.preventDefault();
        setOver(null);
        const d = dragged(e);
        if (d) place(d.styleId, d.from, key, collection);
      },
    };
  };

  if (!board) return <p className="result-count">Loading the board…</p>;

  // In date order, as the calendar has them; "No date" last, as on Releases.
  const releases = [
    ...board.releases,
    { key: UNSCHEDULED, name: 'Planned, no date yet', date: null, collections: [], unscheduled: true },
  ].map((r) => ({ ...r, id: r.key }));
  const countOf = (r) => (r.collections.length ? [...r.collections, ''] : [''])
    .reduce((n, c) => n + (inZone[zoneId(r.key, c)]?.length || 0), 0);
  const openKey = releases.some((r) => r.key === tab) ? tab : firstTab(releases, todayIso());
  const open = releases.find((r) => r.key === openKey);

  // Left and right move between tabs, as on Releases.
  const onTabKey = (e) => {
    const at = releases.findIndex((r) => r.key === openKey);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step === undefined || at < 0) return;
    e.preventDefault();
    const next = releases[Math.min(Math.max(at + step, 0), releases.length - 1)];
    setTab(next.key);
    tabRefs.current[next.key]?.focus();
  };

  // A tab under a drag: rest on it and it opens; drop on it and the style
  // goes in, under the release's only collection or under none.
  const tabDrag = (r) => ({
    onDragOver: (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (over !== `tab:${r.key}`) setOver(`tab:${r.key}`);
      if (opening.current?.key !== r.key && r.key !== openKey) {
        stopOpening();
        opening.current = { key: r.key, timer: setTimeout(() => setTab(r.key), OPEN_AFTER_MS) };
      }
    },
    onDragLeave: () => {
      if (over === `tab:${r.key}`) setOver(null);
      if (opening.current?.key === r.key) stopOpening();
    },
    onDrop: (e) => {
      e.preventDefault();
      stopOpening();
      setOver(null);
      const d = dragged(e);
      if (!d) return;
      place(d.styleId, d.from, r.key, r.collections.length === 1 ? r.collections[0] : '');
      setTab(r.key);
    },
  });

  // A collection tab under a drag, the same way: rest on it and it opens;
  // drop on it and the style goes under that collection.
  const zoneTabDrag = (r, c) => {
    const id = `ctab:${zoneId(r.key, c)}`;
    return {
      onDragOver: (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (over !== id) setOver(id);
        if (opening.current?.key !== id) {
          stopOpening();
          opening.current = { key: id, timer: setTimeout(() => openZoneOf(r.key, c), OPEN_AFTER_MS) };
        }
      },
      onDragLeave: () => {
        if (over === id) setOver(null);
        if (opening.current?.key === id) stopOpening();
      },
      onDrop: (e) => {
        e.preventDefault();
        stopOpening();
        setOver(null);
        const d = dragged(e);
        if (!d) return;
        place(d.styleId, d.from, r.key, c);
        openZoneOf(r.key, c);
      },
    };
  };

  return (
    <div className="rpb" onDragEnd={() => { stopOpening(); setOver(null); }}>
      {/* ---- the library ---- */}
      <aside className={`card rpb-lib${over === 'library' ? ' is-over' : ''}`}
        aria-label="Style library"
        onDragOver={(e) => { e.preventDefault(); if (over !== 'library') setOver('library'); }}
        onDragLeave={() => { if (over === 'library') setOver(null); }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(null);
          const d = dragged(e);
          if (d?.from) remove(d.styleId, d.from);     // dropped back: taken off
        }}>
        <header className="rpb-lib-head">
          <h3>Styles <small>SY-AV · {library.length}</small></h3>
          <label className="rpb-search">
            <Search size={15} aria-hidden="true" />
            <input className="input" value={query} placeholder="Search styles"
              onChange={(e) => setQuery(e.target.value)} aria-label="Search styles" />
          </label>
          <p className="rpb-legend">
            Colours: <b className="is-repeat">R</b> repeat colour · <b className="is-new">N</b> new colour
            · <b className="rp-d">D</b> double photo, from Dropbox.
            Drag a style onto a release; drag it back here, or ×, to take it off.
          </p>
          <label className="rpb-free">
            <input type="checkbox" checked={onlyFree} onChange={(e) => setOnlyFree(e.target.checked)} />
            Not planned yet only
          </label>
          {placed.length === 0 && (
            <button type="button" className="btn btn-ghost" disabled={seeding} onClick={seed}>
              {seeding ? 'Filling…' : 'Fill once from the sheet’s INDEX'}
            </button>
          )}
        </header>
        <ul className="rpb-lib-list">
          {shown.map((s) => (
            <LibraryItem key={s.style_id} s={s} times={times[s.style_id] || 0}
              onDragStart={(e) => startDrag(e, s.style_id, null)} />
          ))}
          {shown.length === 0 && <li className="result-count">No style matches.</li>}
        </ul>
      </aside>

      {/* ---- the releases ---- */}
      <div className="rpb-releases">
        <p className="rpb-key">
          <span className="rpb-key-box is-repeat">REPEAT COLOR</span>
          <span className="rpb-key-box is-new">NEW COLOR</span>
          Each style is a column with its SY colours down it. Drag a column to move the style; × takes it off.
        </p>
        <nav className="rp-tabs rpb-tabs" role="tablist" aria-label="Releases" onKeyDown={onTabKey}>
          {releases.map((r) => (
            <button key={r.key} type="button" role="tab" id={`rpb-tab-${r.key}`}
              ref={(el) => { tabRefs.current[r.key] = el; }}
              aria-selected={r.key === openKey} aria-controls="rpb-panel"
              tabIndex={r.key === openKey ? 0 : -1} title={r.name}
              className={`rp-tabbtn${r.key === openKey ? ' on' : ''}`
                + `${r.tentative && !r.unscheduled ? ' is-tbd' : ''}${r.cancelled ? ' is-cancelled' : ''}`
                + `${over === `tab:${r.key}` ? ' is-over' : ''}`}
              onClick={() => setTab(r.key)} {...tabDrag(r)}>
              <span className="rp-tabdate">{fmtTab(r.date, r.end_date)}</span>
              <span className="rp-tabname">{r.name}</span>
              <span className="rp-tabcount">{countOf(r)}</span>
            </button>
          ))}
        </nav>
        {[open].filter(Boolean).map((r) => {
          const zones = r.collections.length ? [...r.collections, ''] : [''];
          const sizes = Object.fromEntries(zones.map((c) => [c, inZone[zoneId(r.key, c)]?.length || 0]));
          // The collection last opened here; else the first with styles in it.
          const openZone = zones.includes(zoneTab[r.key]) ? zoneTab[r.key]
            : (zones.find((c) => sizes[c]) ?? zones[0]);
          const zoneName = (c) => c || (r.collections.length ? 'No collection' : 'Styles');
          const onZoneKey = (e) => {
            const at = zones.indexOf(openZone);
            const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
            if (step === undefined) return;
            e.preventDefault();
            const next = zones[Math.min(Math.max(at + step, 0), zones.length - 1)];
            openZoneOf(r.key, next);
            e.currentTarget.querySelectorAll('[role="tab"]')[zones.indexOf(next)]?.focus();
          };
          const count = countOf(r);
          return (
            <section key={r.key} id="rpb-panel" role="tabpanel" aria-labelledby={`rpb-tab-${r.key}`}
              className={`card rpb-release${r.cancelled ? ' is-cancelled' : ''}`
              + `${r.unscheduled ? ' is-unscheduled' : ''}`}>
              <header className="rpb-release-head">
                <span className="rpb-date">{r.unscheduled ? 'No date' : fmtTab(r.date, r.end_date)}</span>
                <span className="rpb-name">{r.name}</span>
                {r.tentative && !r.unscheduled && <span className="rp-badge">TBD</span>}
                {r.cancelled && <span className="rp-badge rp-badge-cancel">Cancelled</span>}
                <span className="rpb-count">{count}</span>
              </header>
              {zones.length > 1 && (
                <nav className="rpb-ctabs" role="tablist" aria-label={`Collections of ${r.name}`}
                  onKeyDown={onZoneKey}>
                  {zones.map((c) => (
                    <button key={c || '-'} type="button" role="tab" aria-selected={c === openZone}
                      tabIndex={c === openZone ? 0 : -1}
                      className={`rpb-ctab${c === openZone ? ' on' : ''}${c ? '' : ' is-none'}`
                        + `${over === `ctab:${zoneId(r.key, c)}` ? ' is-over' : ''}`}
                      onClick={() => openZoneOf(r.key, c)} {...zoneTabDrag(r, c)}>
                      {zoneName(c)} <span className="rpb-ctab-count">{sizes[c]}</span>
                    </button>
                  ))}
                </nav>
              )}
              <div className="rpb-zones">
                {[openZone].map((c) => {
                  const items = inZone[zoneId(r.key, c)] || [];
                  return (
                    <div key={c || '-'} role={zones.length > 1 ? 'tabpanel' : undefined} {...zoneProps(r.key, c)}>
                      {zones.length === 1 && <div className="rpb-zone-name">{zoneName(c)}</div>}
                      <ul className="rpb-sheet">
                        {items.map((p) => {
                          const s = byId[p.style_id];
                          if (!s) return null;
                          return (
                            <StyleColumn key={p.style_id} s={s} gone={p.gone}
                              onDragStart={(e) => startDrag(e, p.style_id, p.release_key)}
                              onRemove={() => remove(p.style_id, p.release_key)} />
                          );
                        })}
                      </ul>
                      {items.length === 0 && <div className="rpb-drop">Drop styles here</div>}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

// A style on a release, as the sheet draws it: a column, one cell per SY
// colour down it — the colour's photo, and under it a box with the style
// and the colour, blue when the colour is a repeat. Every cell is the same
// height (styles.css, --cell-h), so the rows line up across the columns. A
// style not on SY shows its own photo once.
function StyleColumn({ s, gone, onDragStart, onRemove }) {
  const cells = s.colors.length
    ? s.colors
    : [{ name: 'Not on SY', photo_url: cardPhoto(s).url, new: true, off: true }];
  return (
    <li className={`rpb-col${gone ? ' is-gone' : ''}`} draggable onDragStart={onDragStart}
      title={gone ? 'Its release is no longer in the calendar' : `Drag ${s.name} to move it`}>
      <button type="button" className="rpb-col-x" aria-label={`Take ${s.name} off`}
        onClick={onRemove}><X size={13} /></button>
      {cells.map((c, i) => (
        <div key={`${i}-${c.name}`} className="rpb-cell">
          <div className="rpb-cell-photo">
            {c.photo_url
              ? <img src={c.photo_url} alt={`${s.name} in ${c.name}`} loading="lazy" draggable="false" />
              : <span>No photo</span>}
          </div>
          <div className={`rpb-cell-label${c.off ? '' : c.new ? ' is-new' : ' is-repeat'}`}
            title={`${s.name} · ${c.name}${c.off ? '' : ` — ${c.new ? 'new colour' : 'repeat colour'}`}`}>
            <b>{s.name}</b>
            <span>{c.name}</span>
          </div>
        </div>
      ))}
      {s.double_photos?.length > 0 && (
        <div className="rpb-cell rpb-cell-doubles"><DoublePhotos style={s} max={2} /></div>
      )}
    </li>
  );
}

function Thumb({ url }) {
  return url ? <img className="rpb-thumb" src={url} alt="" loading="lazy" />
    : <i className="rpb-thumb" aria-hidden="true" />;
}

// One style in the library: its photo, name, whether it is a repeat, each
// SY colour with its own photo and whether that colour is new, and the
// double photos it is in.
function LibraryItem({ s, times, onDragStart }) {
  return (
    <li className={`rpb-item${times ? ' is-placed' : ''}`} draggable onDragStart={onDragStart}
      title={`Drag ${s.name} onto a release`}>
      <div className="rpb-item-photo"><Thumb url={cardPhoto(s).url} /></div>
      <div className="rpb-item-body">
        <div className="rpb-item-name">{s.name}</div>
        <div className="rpb-item-tags">
          <span className={`rpb-tag ${s.is_repeat ? 'is-repeat' : 'is-new'}`}>
            {s.is_repeat ? `Repeat style${s.last_season ? ` · ${s.last_season}` : ''}` : 'New style'}
          </span>
          {!s.on_sy && <span className="rpb-tag">Not on SY</span>}
          {times > 0 && <span className="rpb-tag is-count">{times} release{times === 1 ? '' : 's'}</span>}
        </div>
        <ul className="rpb-item-colours">
          {s.colors.map((c) => (
            <li key={c.name} title={`${c.name} — ${c.new ? 'new colour' : 'repeat colour'}`}>
              <Thumb url={c.photo_url} />
              <span>{c.name}</span>
              <b className={c.new ? 'is-new' : 'is-repeat'}>{c.new ? 'N' : 'R'}</b>
            </li>
          ))}
        </ul>
        <DoublePhotos style={s} max={3} />
      </div>
    </li>
  );
}
