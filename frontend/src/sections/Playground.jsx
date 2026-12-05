import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, GripVertical, LayoutGrid, Search, Shirt, X,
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
 * `rows` is the Matrix screen's own styles, handed in so a card can take
 * its name and photo again for free. See refreshCards.
 */
export default function Playground({ season, rows, onOpen }) {
  const [open, setOpen] = useState(() => {
    try {
      return window.localStorage.getItem('pdm.playground.open') === '1';
    } catch { return false; }
  });
  const [cards, setCards] = useState([]);
  const [size, setSize] = useState(() => {
    try {
      const was = window.localStorage.getItem('pdm.playground.size');
      return CARD_SIZES.includes(was) ? was : 'medium';
    } catch { return 'medium'; }
  });
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState([]);
  const [listing, setListing] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const box = useRef(null);

  // The board belongs to the season, so changing season swaps boards
  // rather than carrying one across. Read on the season, not on mount:
  // the Matrix bar changes season without remounting this.
  useEffect(() => { setCards(readBoard(season)); }, [season]);

  // Names and photos again from what the screen already loaded. In an
  // effect rather than in render, because it is the stored copy that has
  // to be corrected and not just what is drawn — otherwise the board
  // shows the new name and writes back the old one on the next move.
  useEffect(() => {
    setCards((was) => {
      const fresh = refreshCards(was, rows);
      if (fresh !== was) writeBoard(season, fresh);
      return fresh;
    });
  }, [rows, season]);

  const put = (next) => { setCards(next); writeBoard(season, next); };

  const toggle = () => {
    setOpen((was) => {
      try { window.localStorage.setItem('pdm.playground.open', was ? '0' : '1'); }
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
    // Refreshed on the way in, not only by the effect above: that one
    // fires when `rows` arrives, which is before the card exists. A style
    // of the season on screen would otherwise sit there showing only what
    // the search returns — no collection, no colour count — until the
    // next reload.
    put(refreshCards(addCard(cards, style), rows));
    setQuery('');
    setHits([]);
  };

  const full = cards.length >= MAX_CARDS;

  return (
    <section className={`card pg${open ? ' is-open' : ''}`} ref={box}>
      <div className="pg-head">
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
          </>
        )}
      </div>

      {open && (
        <div className="pg-board" style={{ '--pg-card': `${CARD_PX[size]}px` }}>
          {cards.length === 0 ? (
            <p className="pg-empty">
              Search above to put a style on the board, then drag the cards
              into the arrangement you want.
            </p>
          ) : cards.map((c) => (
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
                if (dragging == null) return;
                e.preventDefault();
                if (over !== c.id) setOver(c.id);
              }}
              onDragLeave={() => { if (over === c.id) setOver(null); }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragging != null) put(moveCard(cards, dragging, c.id));
                setDragging(null); setOver(null);
              }}
              onDoubleClick={() => onOpen?.(c)}
              title={`Drag to move · double-click to open ${c.name}`}>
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
    </section>
  );
}
