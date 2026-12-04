import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Search, X } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/ui.jsx';
import {
  boxLegend, cardPhoto, firstTab, fmtRelease, fmtSheetDate, fmtTab, LEGEND, legendByKey, zoneBlocks,
} from '../releasePlan.js';
import DoublePhotos, { DoubleHead } from './DoublePhotos.jsx';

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
 * Each colour box carries the sheet's legend (ALREADY RELEASED … REPEAT
 * COLOR, white for new), set by clicking the box; without one, SY-AV's
 * repeat or new. The board replaces the sheet, so a release also says when
 * it was last changed and last printed (LAST UPDATE, PRINT DATE), and
 * prints whole — every collection — as the sheet's tab did.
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
// The library's width, dragged by the bar beside it and kept in this browser.
const LIB_KEY = 'im-master:release-plan-library-width';
const LIB_DEFAULT = 440;
const LIB_MIN = 300;
const libMax = () => Math.max(LIB_MIN, Math.min(900, Math.round(window.innerWidth * 0.6)));
const clampLib = (w) => Math.min(Math.max(Math.round(w), LIB_MIN), libMax());
const readLib = () => {
  try { return clampLib(Number(localStorage.getItem(LIB_KEY)) || LIB_DEFAULT); } catch { return LIB_DEFAULT; }
};
const keepLib = (w) => { try { localStorage.setItem(LIB_KEY, String(w)); } catch { /* fine */ } };

export default function ReleaseBoard({ season, onChanged }) {
  const toast = useToast();
  const [board, setBoard] = useState(null);
  const [query, setQuery] = useState('');
  const [onlyFree, setOnlyFree] = useState(false);
  const [over, setOver] = useState(null);       // the zone under a drag
  const [seeding, setSeeding] = useState(false);
  const [tab, setTab] = useState(null);         // the open release's key
  const [zoneTab, setZoneTab] = useState({});   // {release key: its open collection}
  const [menu, setMenu] = useState(null);       // the box whose legend is being chosen
  const [printing, setPrinting] = useState(null); // {release, at} while one is being printed
  const [libWidth, setLibWidth] = useState(readLib);
  const resizing = useRef(null);
  // Dragging the bar: the library follows the pointer; let go, and it is kept.
  const startResize = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    resizing.current = { x: e.clientX, w: libWidth };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const moveResize = (e) => {
    if (!resizing.current) return;
    setLibWidth(clampLib(resizing.current.w + e.clientX - resizing.current.x));
  };
  const endResize = () => {
    if (!resizing.current) return;
    resizing.current = null;
    setLibWidth((w) => { keepLib(w); return w; });
  };
  const keyResize = (e) => {
    const step = { ArrowLeft: -20, ArrowRight: 20 }[e.key];
    if (e.key === 'Home') { e.preventDefault(); setLibWidth(LIB_DEFAULT); keepLib(LIB_DEFAULT); return; }
    if (step === undefined) return;
    e.preventDefault();
    setLibWidth((w) => { const n = clampLib(w + step); keepLib(n); return n; });
  };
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
  const marks = useMemo(() => Object.fromEntries((board?.marks || []).map((m) => [
    `${m.release_key}|${m.style_id}|${m.colour}`, m])), [board]);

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

  const setLegend = (release, styleId, colour, legend) => {
    setMenu(null);
    setBoard((b) => {
      const rest = (b.marks || []).filter((m) => !(m.release_key === release && m.style_id === styleId
        && m.colour === colour));
      return { ...b, marks: legend ? [...rest, { release_key: release, style_id: styleId, colour, legend, source: 'manual' }] : rest };
    });
    api.setColourLegend(season, release, styleId, colour, legend).then(saved, failed);
  };

  // Print a release whole: every collection, its LAST UPDATE, and today as
  // its PRINT DATE — recorded first, so the paper and PDM say the same.
  const print = async (r) => {
    let at = new Date().toISOString();
    try {
      at = (await api.releasePrinted(season, r.key)).printed_at || at;
    } catch (err) {
      toast?.(err.message || 'Could not record the print date', 'error');
    }
    setPrinting({ release: r, at });
  };
  useEffect(() => {
    if (!printing) return undefined;
    document.body.classList.add('rp-printing');
    const done = () => {
      document.body.classList.remove('rp-printing');
      setPrinting(null);
      load().catch(() => {});
    };
    window.addEventListener('afterprint', done, { once: true });
    // The photos first: a sheet printed before they load prints blanks.
    const imgs = [...document.querySelectorAll('.rp-print-root img')];
    Promise.race([
      Promise.all(imgs.map((im) => (im.complete ? null
        : new Promise((ok) => { im.onload = ok; im.onerror = ok; })))),
      new Promise((ok) => setTimeout(ok, 8000)),
    ]).then(() => window.print());
    return () => window.removeEventListener('afterprint', done);
  }, [printing]);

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
    { key: UNSCHEDULED, name: 'Planned, no date yet', date: null, collections: [], unscheduled: true,
      ...(board.unscheduled || {}) },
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
    <div className="rpb" style={{ '--lib-w': `${libWidth}px` }}
      onDragEnd={() => { stopOpening(); setOver(null); }}>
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

      {/* The bar between the library and the releases: drag it to widen the
          library, or use the arrow keys; double-click puts it back. */}
      <div className="rpb-resize" role="separator" aria-orientation="vertical"
        aria-label="Library width" aria-valuenow={libWidth} aria-valuemin={LIB_MIN} aria-valuemax={900}
        tabIndex={0} title="Drag to widen the library · double-click to reset"
        onPointerDown={startResize} onPointerMove={moveResize} onPointerUp={endResize}
        onPointerCancel={endResize} onKeyDown={keyResize}
        onDoubleClick={() => { setLibWidth(LIB_DEFAULT); keepLib(LIB_DEFAULT); }}>
        <span aria-hidden="true" />
      </div>

      {/* ---- the releases ---- */}
      <div className="rpb-releases">
        <div className="rpb-key">
          <div className="rpb-key-boxes" aria-label="Legend">
            {LEGEND.map((l) => (
              <span key={l.key} className="rpb-key-box" style={{ background: l.fill }}>{l.label}</span>
            ))}
          </div>
          <p>
            Each style is a column with its SY colours down it. Click a colour&rsquo;s box to set its legend;
            drag a column to move the style; × takes it off.
          </p>
        </div>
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
          const releaseIds = new Set(zones.flatMap((c) => (inZone[zoneId(r.key, c)] || []).map((p) => p.style_id)));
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
              <div className="rpb-release-meta">
                <span><b>LAST UPDATE:</b> {r.updated_at ? fmtSheetDate(r.updated_at, true) : '—'}</span>
                <span><b>PRINT DATE:</b> {r.printed_at ? fmtSheetDate(r.printed_at, true) : 'not printed yet'}</span>
                {r.updated_at && r.printed_at && r.updated_at > r.printed_at && (
                  <span className="rpb-stale">changed since it was printed</span>
                )}
                <button type="button" className="btn btn-ghost rpb-print" onClick={() => print(r)}
                  disabled={!!printing} title="Print this release, every collection">
                  <Printer size={15} /> Print
                </button>
              </div>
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
                      <ZoneBlocks items={items} byId={byId} release={releaseIds}
                        column={(p) => {
                          const s = byId[p.style_id];
                          return (
                            <StyleColumn key={p.style_id} s={s} gone={p.gone}
                              releaseKey={p.release_key} marks={marks}
                              menu={menu?.release === p.release_key && menu?.styleId === p.style_id ? menu : null}
                              onMenu={(colour) => setMenu(colour
                                ? { release: p.release_key, styleId: p.style_id, colour } : null)}
                              onLegend={(colour, legend) => setLegend(p.release_key, p.style_id, colour, legend)}
                              onDragStart={(e) => startDrag(e, p.style_id, p.release_key)}
                              onRemove={() => remove(p.style_id, p.release_key)} />
                          );
                        }} />
                      {items.length === 0 && <div className="rpb-drop">Drop styles here</div>}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {printing && createPortal(
        <ReleasePrint release={printing.release} at={printing.at} season={season}
          inZone={inZone} byId={byId} marks={marks} />, document.body)}
    </div>
  );
}

// A style on a release, as the sheet draws it: a column, one cell per SY
// colour down it — the colour's photo, and under it a box with the style
// and the colour, blue when the colour is a repeat. Every cell is the same
// height (styles.css, --cell-h), so the rows line up across the columns. A
// style not on SY shows its own photo once.
function StyleColumn({ s, gone, releaseKey, marks, menu, onMenu, onLegend, onDragStart, onRemove,
  printOnly = false }) {
  const cells = s.colors.length
    ? s.colors
    : [{ name: 'Not on SY', photo_url: cardPhoto(s).url, new: true, off: true }];
  if (printOnly) {
    // On paper: the photos and the boxes in their legend colours, nothing to click.
    return (
      <li className="rpb-col">
        {cells.map((c, i) => {
          const fill = c.off ? undefined
            : (legendByKey[boxLegend(marks, releaseKey, s.style_id, c.name, c.new).key] || legendByKey.new).fill;
          return (
            <div key={`${i}-${c.name}`} className="rpb-cell">
              <div className="rpb-cell-photo">
                {c.photo_url ? <img src={c.photo_url} alt="" /> : <span>No photo</span>}
              </div>
              <div className="rpb-cell-label" style={fill ? { background: fill } : undefined}>
                <b>{s.name}</b>
                <span>{c.name}</span>
              </div>
            </div>
          );
        })}
      </li>
    );
  }
  const said = { sheet: 'copied from the sheet', manual: 'set on the board', sy: 'from SY-AV' };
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
          {c.off ? (
            <div className="rpb-cell-label" title={`${s.name} · ${c.name}`}>
              <b>{s.name}</b>
              <span>{c.name}</span>
            </div>
          ) : (() => {
            const lg = boxLegend(marks, releaseKey, s.style_id, c.name, c.new);
            const def = legendByKey[lg.key] || legendByKey.new;
            const open = menu?.colour === c.name;
            return (
              <div className="rpb-cell-legend">
                <button type="button" className={`rpb-cell-label is-pick${lg.source === 'sy' ? '' : ' is-marked'}`}
                  style={{ background: def.fill }} aria-haspopup="menu" aria-expanded={open}
                  title={`${s.name} · ${c.name} — ${def.label} (${said[lg.source]}). Click to change.`}
                  onClick={() => onMenu(open ? null : c.name)}>
                  <b>{s.name}</b>
                  <span>{c.name}</span>
                </button>
                {open && (
                  <LegendMenu current={lg} onPick={(key) => onLegend(c.name, key)} onClose={() => onMenu(null)} />
                )}
              </div>
            );
          })()}
        </div>
      ))}
    </li>
  );
}

// A collection as the sheet lays it out: blocks of styles, each under its
// double photo (releasePlan.js, zoneBlocks), side by side and wrapping.
// When none of them has a double photo, no row for them at all.
function ZoneBlocks({ items, byId, release, column, printOnly = false }) {
  const placed = items.filter((p) => byId[p.style_id]);
  const byStyle = new Map(placed.map((p) => [p.style_id, p]));
  const blocks = zoneBlocks(placed.map((p) => byId[p.style_id]), release);
  const heads = blocks.some((b) => b.double);
  return (
    <div className="rpb-blocks">
      {blocks.map((b) => (
        <div key={b.ids.join('-')} className={`rpb-block${heads ? '' : ' no-head'}`}
          style={{ '--n': b.ids.length }}>
          {heads && <DoubleHead group={b.double} printOnly={printOnly} />}
          <ul className="rpb-block-cols">{b.ids.map((id) => column(byStyle.get(id)))}</ul>
        </div>
      ))}
    </div>
  );
}

// A release on paper, as the sheet's tab printed: its title, the legend,
// LAST UPDATE and PRINT DATE, then every collection with its styles.
function ReleasePrint({ release: r, at, season, inZone, byId, marks }) {
  const zones = r.collections.length ? [...r.collections, ''] : [''];
  const releaseIds = new Set(zones.flatMap((c) => (inZone[zoneId(r.key, c)] || []).map((p) => p.style_id)));
  const when = r.unscheduled ? 'NO DATE' : fmtRelease(r.date, r.end_date).toUpperCase();
  return (
    <div className="rp-print-root">
      <header className="rp-print-head">
        <h1>{season} - RELEASE PLAN - {when} - {r.name}</h1>
        <div className="rpb-key-boxes">
          {LEGEND.map((l) => (
            <span key={l.key} className="rpb-key-box" style={{ background: l.fill }}>{l.label}</span>
          ))}
        </div>
        <p><b>LAST UPDATE:</b> {r.updated_at ? fmtSheetDate(r.updated_at) : ''}</p>
        <p><b>PRINT DATE:</b> {fmtSheetDate(at)}</p>
      </header>
      {zones.map((c) => {
        const items = (inZone[zoneId(r.key, c)] || []).filter((p) => byId[p.style_id]);
        if (!items.length) return null;
        return (
          <section key={c || '-'} className="rp-print-zone">
            {r.collections.length > 0 && <h2>{c || 'No collection'}</h2>}
            <ZoneBlocks items={items} byId={byId} release={releaseIds} printOnly
              column={(p) => (
                <StyleColumn key={p.style_id} s={byId[p.style_id]} releaseKey={r.key} marks={marks} printOnly />
              )} />
          </section>
        );
      })}
    </div>
  );
}

// The legend's choices for one box, and "SY-AV" to take the mark off.
function LegendMenu({ current, onPick, onClose }) {
  const ref = useRef(null);
  // Escape, or a click anywhere else, closes it.
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    const away = (e) => { if (ref.current && !ref.current.parentNode.contains(e.target)) onClose(); };
    window.addEventListener('keydown', key);
    document.addEventListener('mousedown', away);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('mousedown', away);
    };
  }, [onClose]);
  return (
    <div className="rpb-legend-menu" role="menu" ref={ref}>
      {LEGEND.map((l) => (
        <button key={l.key} type="button" role="menuitemradio"
          aria-checked={current.source !== 'sy' && current.key === l.key}
          className={current.source !== 'sy' && current.key === l.key ? 'on' : undefined}
          onClick={() => onPick(l.key)}>
          <i style={{ background: l.fill }} aria-hidden="true" />{l.label}
        </button>
      ))}
      <button type="button" role="menuitemradio" aria-checked={current.source === 'sy'}
        className={`is-auto${current.source === 'sy' ? ' on' : ''}`} onClick={() => onPick(null)}>
        <i aria-hidden="true" />Automatic — SY-AV&rsquo;s repeat / new
      </button>
    </div>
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
