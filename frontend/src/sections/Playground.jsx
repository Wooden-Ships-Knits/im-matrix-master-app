import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, GripVertical, LayoutGrid, Printer, Search, Shirt, X,
} from 'lucide-react';
import { api } from '../api.js';
import {
  CARD_PX, CARD_SIZES, MAX_CARDS,
  addCard, moveCard, readBoard, refreshCards, removeCard, writeBoard,
} from '../playground.js';

/**
 * A board to push style cards around on, beside the sheets.
 *
 * The sheets are the agreed order and every move on one is written to the
 * database the moment it happens. That is right for the running order and
 * wrong for working one out — nobody wants to try four groupings in front
 * of the team on the live sheet. So: search a style, drop it on the board,
 * drag the cards about. Nothing here writes to a style.
 *
 * Per season and per browser — see playground.js, which is the only file
 * that knows where it is kept.
 *
 * It lived beside the Matrix sheets until 7 Dec 2026 and took their loaded
 * styles for free. On a screen of its own there is no sheet to read, so it
 * asks for the season itself — once, when the board is opened with
 * something on it. See refreshCards for why it bothers.
 *
 * `collapsible` is for the panel it used to be. On its own page there is
 * nothing to collapse out of the way of, so the chevron goes and the head
 * is a heading rather than a button.
 */
export default function Playground({ season, onOpen, collapsible = true }) {
  const [shut, setShut] = useState(() => {
    try {
      return window.localStorage.getItem('pdm.playground.open') !== '1';
    } catch { return true; }
  });
  const open = !collapsible || !shut;
  const [cards, setCards] = useState([]);
  const [size, setSize] = useState(() => {
    try {
      const was = window.localStorage.getItem('pdm.playground.size');
      return CARD_SIZES.includes(was) ? was : 'medium';
    } catch { return 'medium'; }
  });
  const [known, setKnown] = useState(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState([]);
  const [listing, setListing] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  // A style being dragged OFF the shelf, as opposed to a card being moved
  // about ON the board. Two different drags that both end on the board, so
  // they are held apart: one reorders, the other adds.
  const [picking, setPicking] = useState(null);
  const [shelfShut, setShelfShut] = useState(() => {
    try { return window.localStorage.getItem('pdm.playground.shelf') === '0'; }
    catch { return false; }
  });
  const box = useRef(null);

  // The board belongs to the season, so changing season swaps boards
  // rather than carrying one across. Read on the season, not on mount:
  // the bar changes season without remounting this.
  useEffect(() => { setCards(readBoard(season)); setKnown(null); }, [season]);

  // The season's styles, or null until they arrive. They do two jobs: the
  // shelf under the board is drawn from them, and the cards already on the
  // board are freshened against them.
  //
  // Asked for whenever the board is open, which used to be "open and with
  // something on it" — right while this was a panel on the Matrix screen
  // and wrong now. An empty board is exactly when the shelf is wanted, and
  // a page called Playground is not paying for a panel nobody opened.
  useEffect(() => {
    if (!open || !season) return undefined;
    let live = true;
    api.matrix({ season, include_parked: true })
      .then((rows) => { if (live) setKnown(rows); })
      .catch(() => { /* a board that cannot freshen still works */ });
    return () => { live = false; };
  }, [season, open]);

  // Names and photos again from what came back. In an effect rather than
  // in render, because it is the stored copy that has to be corrected and
  // not just what is drawn — otherwise the board shows the new name and
  // writes back the old one on the next move.
  useEffect(() => {
    if (!known) return;
    setCards((was) => {
      const fresh = refreshCards(was, known);
      if (fresh !== was) writeBoard(season, fresh);
      return fresh;
    });
  }, [known, season]);

  const put = (next) => { setCards(next); writeBoard(season, next); };

  const toggle = () => {
    setShut((was) => {
      try { window.localStorage.setItem('pdm.playground.open', was ? '1' : '0'); }
      catch { /* a board that cannot remember being open still opens */ }
      return !was;
    });
  };

  const resize = (to) => {
    setSize(to);
    try { window.localStorage.setItem('pdm.playground.size', to); }
    catch { /* as above */ }
  };

  // Waits for a pause in typing: a request per keystroke races itself, and
  // the later answer is not always the later request. The same 220ms as
  // the editor's StyleJump, so the two searches feel like one thing.
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) { setHits([]); return undefined; }
    setListing(true);
    const t = setTimeout(() => {
      api.listStyles({ q, limit: 8 })
        .then((found) => setHits(found.slice(0, 8)))
        .catch(() => setHits([]))
        .finally(() => setListing(false));
    }, 220);
    return () => clearTimeout(t);
  }, [query, open]);

  // Every season, not just the one on screen: the board is where last
  // season's garment is put beside this season's to argue about, and a
  // search that could not reach it would make that impossible.
  const onBoard = useMemo(() => new Set(cards.map((c) => c.id)), [cards]);

  const add = (style) => {
    // Refreshed on the way in where the season's styles are already to
    // hand. The first card on an empty board arrives before they are —
    // the fetch above is what puts the collection and the colour count on
    // it, a moment later.
    put(refreshCards(addCard(cards, style), known));
    setQuery('');
    setHits([]);
  };

  const full = cards.length >= MAX_CARDS;

  /* The Matrix Master layout, as the sheet has it.
   *
   * Same rows, same order, same grouping — `/api/matrix` answers in
   * matrix_order, so the shelf reads down a collection the way the sheet
   * reads across it. Parked styles are left out: the TBD tray is not part
   * of the layout, and a shelf that held both would say the two sit in
   * one place when the whole point of parking is that they do not.
   */
  const shelf = useMemo(() => {
    const by = new Map();
    for (const r of known || []) {
      if (r.matrix_parked) continue;
      const name = r.collection || 'No collection';
      if (!by.has(name)) by.set(name, []);
      by.get(name).push(r);
    }
    return [...by.entries()].map(([name, items]) => ({ name, items }));
  }, [known]);

  const foldShelf = () => {
    setShelfShut((was) => {
      try { window.localStorage.setItem('pdm.playground.shelf', was ? '1' : '0'); }
      catch { /* a shelf that cannot remember being folded still folds */ }
      return !was;
    });
  };

  // Dropping a style from the shelf. On a card it lands in that card's
  // place; on bare board it goes on the end. Already on the board, or a
  // full board, and nothing happens — addCard is the one that decides.
  const drop = (style, onto = null) => {
    if (!style) return;
    const added = refreshCards(addCard(cards, style), known);
    put(onto == null || added === cards
      ? added : moveCard(added, style.id, onto));
  };

  return (
    <section
      // is-page: on its own screen the board IS the page, and the print
      // rules let it through. As a panel on the Matrix screen it is a
      // scratch pad beside somebody else’s sheet and stays off the paper.
      className={`card pg${open ? ' is-open' : ''}${collapsible ? '' : ' is-page'}`}
      ref={box}>
      <div className="pg-head">
        {collapsible ? (
          <button type="button" className="pg-toggle" onClick={toggle}
            aria-expanded={open}
            title="A scratch board. Nothing here changes a sheet or a style.">
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            <LayoutGrid size={15} aria-hidden="true" />
            <span className="pg-title">Playground</span>
            {cards.length > 0 && (
              <span className="result-count">{cards.length}</span>
            )}
          </button>
        ) : (
          <span className="pg-toggle is-fixed"
            title="A scratch board. Nothing here changes a sheet or a style.">
            <LayoutGrid size={15} aria-hidden="true" />
            <span className="pg-title">Playground</span>
            {cards.length > 0 && (
              <span className="result-count">{cards.length}</span>
            )}
          </span>
        )}

        {open && (
          <>
            <div className="pg-find">
              <Search size={15} className="pg-find-icon" aria-hidden="true" />
              <input className="input" type="search" value={query}
                placeholder={full ? `Board is full (${MAX_CARDS})` : 'Add a style…'}
                aria-label="Find a style to put on the board"
                disabled={full}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') { setQuery(''); setHits([]); }
                  // Enter takes the first hit, so a style can be added
                  // without the hand leaving the keyboard.
                  if (e.key === 'Enter' && hits.length) {
                    e.preventDefault();
                    const first = hits.find((h) => !onBoard.has(h.id));
                    if (first) add(first);
                  }
                }} />
              {query.trim().length >= 2 && (
                <ul className="pg-hits">
                  {hits.length === 0 && (
                    <li className="pg-hit none">
                      {listing ? 'Looking…' : 'No style by that name'}
                    </li>
                  )}
                  {hits.map((h) => (
                    <li key={h.id}>
                      <button type="button" className="pg-hit"
                        disabled={onBoard.has(h.id)}
                        onClick={() => add(h)}>
                        <span className="pg-hit-name">{h.name}</span>
                        <span className="pg-hit-where">
                          {h.season}
                          {onBoard.has(h.id) ? ' · on the board' : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="pg-right">
            {/* The board as it stands, numbers and all. It prints what is
                on screen rather than opening a sheet of its own: the board
                IS the arrangement being discussed, and a second rendering
                of it is a second thing to keep in step. The bar, the shelf
                and the card handles are left off the paper. */}
            {cards.length > 0 && (
              <button type="button" className="btn-chip ghost pg-print"
                title="Print the board as it stands"
                onClick={() => window.print()}>
                <Printer size={14} aria-hidden="true" /> Print
              </button>
            )}

            {/* How big the cards are drawn. A board of forty wants
                smaller cards than a board of six, and which it is
                changes through the afternoon. */}
            <div className="pg-sizes" role="group" aria-label="Card size">
              {CARD_SIZES.map((s) => (
                <button type="button" key={s}
                  className={`btn-chip ghost${size === s ? ' on' : ''}`}
                  aria-pressed={size === s}
                  onClick={() => resize(s)}>
                  {s[0].toUpperCase()}
                </button>
              ))}
            </div>

            {cards.length > 0 && (
              <button type="button" className="btn-chip ghost pg-clear"
                title="Take every card off the board"
                onClick={() => put([])}>
                Clear
              </button>
            )}
            </div>
          </>
        )}
      </div>

      {open && (
        <div className="pg-board" style={{ '--pg-card': `${CARD_PX[size]}px` }}
          onDragOver={(e) => { if (picking) e.preventDefault(); }}
          onDrop={(e) => {
            // Bare board, between or after the cards. A drop ON a card is
            // handled by the card and stops there, so this is only ever
            // the end of the order.
            if (!picking) return;
            e.preventDefault();
            drop(picking);
            setPicking(null);
          }}>
          {cards.length === 0 ? (
            <p className="pg-empty">
              Drag a style up from the Matrix Master layout below, or search
              for one above. Then push the cards into the arrangement you
              want.
            </p>
          ) : cards.map((c, i) => (
            <figure
              key={c.id}
              className={`pg-card${dragging === c.id ? ' dragging' : ''}${
                over === c.id && dragging !== c.id ? ' is-over' : ''}`}
              draggable
              onDragStart={(e) => {
                setDragging(c.id);
                e.dataTransfer.effectAllowed = 'move';
                // Some browsers will not start a drag without this, and
                // the id is what the drop needs anyway.
                e.dataTransfer.setData('text/plain', String(c.id));
              }}
              onDragEnd={() => { setDragging(null); setOver(null); }}
              onDragOver={(e) => {
                if (dragging == null && !picking) return;
                e.preventDefault();
                if (over !== c.id) setOver(c.id);
              }}
              onDragLeave={() => { if (over === c.id) setOver(null); }}
              onDrop={(e) => {
                e.preventDefault();
                // Stops here. Without this the board behind would take the
                // same drop and put the style on the END, overwriting the
                // place it was actually dropped — both handlers close over
                // the same `cards`, so the later write simply wins.
                e.stopPropagation();
                if (picking) drop(picking, c.id);
                else if (dragging != null) put(moveCard(cards, dragging, c.id));
                setPicking(null); setDragging(null); setOver(null);
              }}
              onDoubleClick={() => onOpen?.(c)}
              title={`Drag to move · double-click to open ${c.name}`}>
              {/* The card's place in the board, which is the whole point
                  of pushing them about. Above the picture, not on it: that
                  is where the Matrix Master's number strip sits, so a board
                  held up beside a sheet reads the same way — and nothing of
                  the garment is covered. It is the position, not a style
                  number; nothing here is written to a style. */}
              <div className="pg-no" aria-hidden="true">{i + 1}</div>
              <span className="sr-only">{`Position ${i + 1}`}</span>
              <div className="pg-shot">
                {c.image_path
                  ? <img src={c.image_path} alt={c.name}
                      loading="lazy" decoding="async" draggable={false} />
                  : (
                    <span className="pg-none">
                      <Shirt size={24} strokeWidth={1.3} />
                    </span>
                  )}
                <GripVertical className="pg-grip" size={13} aria-hidden="true" />
                {/* Takes the card off the board and nothing else. The
                    style is untouched — this is a board, not a list of
                    styles, and there is no delete here to confuse with
                    the one on the sheet. */}
                <button type="button" className="pg-off"
                  title={`Take ${c.name} off the board`}
                  onClick={(e) => { e.stopPropagation(); put(removeCard(cards, c.id)); }}
                  onDoubleClick={(e) => e.stopPropagation()}>
                  <X size={12} />
                </button>
              </div>
              <figcaption>
                <span className="pg-name">{c.name}</span>
                <span className="pg-where">
                  {[c.season, c.collection].filter(Boolean).join(' · ')}
                  {c.colorway_count ? ` · ${c.colorway_count}c` : ''}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {/* ---- The Matrix Master layout, to reach into ----
          Under the board, not above it: the board is what the page is
          for and keeps the top of the screen; this is the drawer you
          reach down into. On an empty board it is a line of text away,
          which is when it is wanted most.

          Until now the only way onto the board was to know the name and
          type it. That is fine for fetching a style you have in mind and
          useless for the thing the board is actually for — looking at
          what the season HAS and pulling pieces of it out. */}
      {open && (
        <div className="pg-shelf">
          <button type="button" className="pg-shelf-head"
            onClick={foldShelf} aria-expanded={!shelfShut}
            title="The season's Matrix Master layout. Drag a style up onto
 the board — nothing here changes the sheet.">
            {shelfShut ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            <LayoutGrid size={14} aria-hidden="true" />
            <span className="pg-title">Matrix Master</span>
            {season && <span className="result-count">{season}</span>}
          </button>

          {!shelfShut && (shelf.length === 0 ? (
            <p className="pg-empty">
              {season ? 'Nothing on the layout for this season yet.'
                : 'Choose a season on the main menu.'}
            </p>
          ) : shelf.map((g) => (
            <div className="pg-shelf-group" key={g.name}>
              <div className="pg-shelf-name">
                {g.name}
                <span className="result-count">{g.items.length}</span>
              </div>
              <ul className="pg-picks">
                {g.items.map((r) => {
                  const on = onBoard.has(r.id);
                  return (
                    <li key={r.id}>
                      {/* Dragged up, or pressed. The press is not a
                          shortcut for the drag: a board of forty is
                          built by pressing, and a drag is for putting
                          one style in one place. */}
                      <button type="button"
                        className={`pg-pick${on ? ' is-on' : ''}`}
                        draggable={!on && !full}
                        disabled={on || full}
                        title={on ? `${r.name} is already on the board`
                          : (full ? `Board is full (${MAX_CARDS})`
                            : `Drag ${r.name} onto the board, or press to add it`)}
                        onDragStart={(e) => {
                          setPicking(r);
                          e.dataTransfer.effectAllowed = 'copy';
                          e.dataTransfer.setData('text/plain', String(r.id));
                        }}
                        onDragEnd={() => { setPicking(null); setOver(null); }}
                        onClick={() => drop(r)}>
                        <span className="pg-pick-shot">
                          {r.image_path
                            ? <img src={r.image_path} alt="" loading="lazy"
                                decoding="async" draggable={false} />
                            : <Shirt size={16} strokeWidth={1.3} />}
                        </span>
                        <span className="pg-pick-name">{r.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )))}
        </div>
      )}
    </section>
  );
}
