import { Suspense, lazy, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Wordmark from '../components/Wordmark.jsx';
import { api } from '../api.js';
import { useSeason, writeSeason, readSeason, seasonName, openingSeason } from '../season.js';
// The boards and the words that find them. Each card is a name and a
// picture of the sheet, nothing else — the front door is a set of doors,
// not a page to read — so what somebody types has to be matched against
// words that are not on it.
import {
  MATRICES, DESIGN, PHOTO_ROW, INDEXES, COLOR_BOARD,
  matchBoards, orderBoards, moveBoard,
} from '../boards.js';
import SheetThumb from '../components/SheetThumb.jsx';
import BandRight from '../components/BandRight.jsx';
import ViewSwitch from '../components/ViewSwitch.jsx';
import AddStyleButton from '../sections/AddStyleButton.jsx';
import NewSeason from '../sections/NewSeason.jsx';
import { canWrite, readSession } from '../session.js';
import { useToast } from '../components/ui.jsx';
import { CirclePlus, ClipboardList, TextSearch, Palette, SwatchBook, Plus, Search, RotateCcw, CalendarDays, DraftingCompass, CloudUpload, Sheet, SlidersHorizontal, Shirt, Timer, Shapes, FlaskConical, Database, MonitorDown } from 'lucide-react';

// The panel and its counts are fetched when it is opened and not before:
// most visits never open it.
const SeasonSummary = lazy(() => import('../sections/SeasonSummary.jsx'));

// One picture each. They shared the magnifier on the reasoning that they
// are all look-ups, which is true and useless: four identical icons in a
// row of four is a row with no icons at all, and the eye reads the words
// instead — which is what the picture was there to save it doing.
//
// So: what each one is ABOUT. The release plan is a calendar of drops, Spec
// & Pola is drawn with a compass and a ruler, the IM Sheet is a spreadsheet.
const INDEX_ICON = {
  'Release Plan': CalendarDays,
  'Master Data': Database,
  'Spec & Pola': DraftingCompass,
  'Salesforce Sync': CloudUpload,
  IM: Sheet,
  Parameter: SlidersHorizontal,
  // A body is the garment's shape before anything is put on it.
  'Base Bodies': Shirt,
  // The time testing app, off site like the colour board.
  'Time Test': Timer,
  // The design sheets: slots marked out on the garment.
  'Color Sequence': Shapes,
  // A style still being tried out.
  ProtoTap: FlaskConical,
  // Installed on a computer, not opened here.
  'Photo Station': MonitorDown,
};
const IndexIcon = ({ label }) => {
  const Icon = INDEX_ICON[label] || TextSearch;
  return <Icon size={46} strokeWidth={1.6} />;
};

/**
 * The front door, and the season gate.
 *
 * Every board behind this page reads one season at a time, and each used to
 * ask which — so getting to the Matrix for S27 meant picking S27 on the way
 * in and then again on arrival, and picking it a third time on the
 * checklist. The question is asked once, here, and the answer travels
 * (season.js): the boards open already pointed at it, and the app wears
 * that season's colours so there is no doubt which one is on screen.
 *
 * Nothing below the panel is offered until a season is chosen. A board with
 * no season is an empty screen with a picker on it, which is this page
 * again with more steps.
 */
/**
 * The order the cards were dragged into, per section.
 *
 * In this browser, not on the server: the running order of a collection
 * is a decision the team makes together and lives on the style, but
 * which door you reach for first is personal. Nobody else should find
 * their front door rearranged because somebody tidied theirs.
 *
 * Shaped { matrices: [label…], design: […], photos: […],
 * indexes: […] } — labels,
 * because that is what a board is known by in boards.js. Every read is
 * guarded: storage throws in a private window and comes back empty
 * after a clear, and a front door that cannot remember an order must
 * still draw one.
 */
const ORDER_KEY = 'im-master:home-order';

const readOrder = () => {
  try {
    const raw = window.localStorage.getItem(ORDER_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
};

const writeOrder = (value) => {
  try {
    if (Object.keys(value).length) {
      window.localStorage.setItem(ORDER_KEY, JSON.stringify(value));
    } else {
      window.localStorage.removeItem(ORDER_KEY);
    }
  } catch { /* a door that cannot remember an order still opens */ }
};

export default function Home() {
  const season = useSeason();
  const navigate = useNavigate();
  const showToast = useToast();
  // The Summary card is a link to this page with ?open=summary, so it drags
  // and answers to Enter like every other card, and Back closes the panel.
  const [params, setParams] = useSearchParams();
  // What was typed into the search box. It narrows the cards rather than
  // searching the data — the boards are the things being chosen between,
  // and there are ten of them, not ten thousand.
  const [find, setFind] = useState('');
  // The order they were dragged into, and the drag in progress.
  const [order, setOrder] = useState(readOrder);
  const [dragging, setDragging] = useState(null);   // { section, label }
  const [over, setOver] = useState(null);           // the label under it

  // Searching narrows the cards, so while it is doing that a drag would
  // be reordering a list you can only partly see — drop a card two
  // places along and it lands somewhere else once the box is cleared.
  const sorting = find.trim() === '';

  const matrices = orderBoards(matchBoards(MATRICES, find), order.matrices);
  // `design` was `colour` until 9 Dec 2026. The key is renamed with the
  // row, unlike `indexes`, which keeps its old name because people have
  // dragged four cards into an order there: this row held ONE card, so
  // there was no order to throw away.
  const design = orderBoards(matchBoards(DESIGN, find), order.design);
  const indexes = orderBoards(matchBoards(INDEXES, find), order.indexes);
  const photos = orderBoards(matchBoards(PHOTO_ROW, find), order.photos);
  const shown = { matrices, design, photos, indexes };

  // Within a section only. Dragging Shoot into Misc. would make the
  // headings lie, and the headings are what the sections are for.
  const dropOn = (section, label) => {
    const held = dragging;
    setDragging(null); setOver(null);
    if (!held || held.section !== section || held.label === label) return;
    const next = {
      ...order,
      [section]: moveBoard(shown[section].map((b) => b.label), held.label, label),
    };
    setOrder(next);
    writeOrder(next);
  };

  // Everything a card needs to be dragged, or nothing at all while the
  // search is narrowing them.
  const dragFor = (section, label) => (sorting ? {
    draggable: true,
    onDragStart: (e) => {
      setDragging({ section, label });
      e.dataTransfer.effectAllowed = 'move';
      // Firefox will not start a drag without data on the transfer.
      e.dataTransfer.setData('text/plain', label);
    },
    onDragEnd: () => { setDragging(null); setOver(null); },
    onDragOver: (e) => {
      if (!dragging || dragging.section !== section) return;
      e.preventDefault();
      if (over !== label) setOver(label);
    },
    onDragLeave: () => { if (over === label) setOver(null); },
    onDrop: (e) => { e.preventDefault(); dropOn(section, label); },
    className: `home-card${dragging?.label === label ? ' dragging' : ''}`
      + `${over === label && dragging && dragging.label !== label ? ' is-over' : ''}`,
  } : { className: 'home-card' });

  // Beside the heading of a section that has been rearranged, and
  // nowhere else: a reset button on an untouched section is a button
  // that does nothing, and one button for the page would quietly drop
  // an order for a section nobody is looking at.
  const resetFor = (section) => (order[section] ? (
    <button type="button" className="home-reset"
      title={`Back to the order ${section} came in`}
      onClick={() => {
        const next = { ...order };
        delete next[section];
        setOrder(next);
        writeOrder(next);
      }}>
      <RotateCcw size={12} /> Reset
    </button>
  ) : null);
  // null while the list is still coming. Distinguished from [] so the
  // picker can say which of the two it is.
  const [seasons, setSeasons] = useState(null);
  const [failed, setFailed] = useState(false);
  // Making a season. It used to live beside the Matrix's own picker; with
  // the season chosen here instead, this is the only place left that lists
  // them, so it is the only place a new one can be made. A dialog since 15
  // Dec 2026, which asks whether it starts empty or as a copy of a past
  // season (sections/NewSeason.jsx).
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    api.meta()
      .then((m) => {
        const codes = (m?.seasons || []).map((s) => s.code);
        setSeasons(codes);
        // Open on a season rather than on a question. Nobody comes to
        // the front door to pick S25; they come to get into the season
        // the team is in, and until now that was two clicks every time.
        //
        // The newest one with real work in it, not the newest: codes
        // are made before the work reaches them (season.js).
        //
        // Only when nothing is chosen yet. A season picked on purpose
        // outlives a page load; this is the opening offer, not a reset.
        if (!readSeason() && codes.length) {
          writeSeason(openingSeason(m.seasons), { fade: false });
        }
      })
      // No toast: this page has no band to put one under, and the failure
      // has a place of its own under the picker.
      .catch(() => { setSeasons([]); setFailed(true); });
  }, []);

  // Where a board opens. The sheets of the Matrix are one page with the
  // sheet named in the address; Sales Historical has a page of its own.
  const hrefFor = ({ sheet, page }) => (
    page || (`/matrix?season=${encodeURIComponent(season)}`
      + (sheet ? `&sheet=${sheet}` : '')));

  // A season made in the dialog: the list again, and the app pointed at it.
  const madeSeason = async (want, made) => {
    setAdding(false);
    try {
      const fresh = await api.meta();
      setSeasons((fresh?.seasons || []).map((x) => x.code));
    } catch { /* the list is stale until a reload; the season is made */ }
    writeSeason(want);
    showToast?.(made?.source
      ? `${want} made with ${made.styles} ${made.styles === 1 ? 'style' : 'styles'} from ${made.source}`
      : `${want} made`, 'success');
    if (made?.styles) navigate(`/matrix?season=${encodeURIComponent(want)}`);
  };

  // Newest first, which is the order the server sends: F28, S28, F27…
  // It used to be reversed here, which put S25 at the top of the list
  // and the season in hand eight rows down.
  const options = seasons || [];

  return (
    <>
      {/* One bar, and then the boards.
          .....................................................................
          "Half the screen is taken up by headers… between a vertical
          loss of 50% and a horizontal loss of 50%, the widgets are only
          getting 25% of the usable space." Measured on a 1920×1080
          screen that was right to the percentage: a 96px band, a 280px
          season panel and 44px of padding came to about 420px before
          the first card, and the 880px column the cards sat in was 46%
          of the width.

          So the band, the panel and the search are one line: the name,
          the season, the search, the way out. The panel said the season
          in 2.6rem type; the picker says it in the bar, which is the
          same fact in a line instead of a page.
          ..................................................................... */}
      <header className="band home-bar">
        <div className="band-row">
          <Wordmark to={null} />

          <div className="home-bar-pick">
            {/* The season, named in full — FALL 27, not F27. It is the
                one thing on this bar that says where the whole app is
                pointed, and the panel it replaced said it in 2.6rem
                type. */}
            <select className="input home-bar-season" value={season}
              disabled={seasons === null}
              aria-label="Season"
              onChange={(e) => writeSeason(e.target.value)}>
              <option value="">
                {seasons === null ? 'Loading seasons…' : 'Choose a season…'}
              </option>
              {options.map((c) => (
                <option key={c} value={c}>{seasonName(c)}</option>
              ))}
            </select>
            {/* Beside the picker, not an entry inside it — an "add"
                option in a select reads as a season right up until
                somebody picks it by mistake. */}
            {canWrite(readSession()) && (
              <button type="button" className="mx-season-add"
                title="Make a new season, empty or as a copy of a past one"
                aria-label="New season"
                disabled={seasons === null}
                onClick={() => setAdding(true)}>
                <Plus size={15} strokeWidth={2.6} />
              </button>
            )}
          </div>
          {adding && createPortal(
            <NewSeason codes={seasons || []} onClose={() => setAdding(false)}
              onMade={madeSeason} />,
            document.body,
          )}

          {/* Windows View / Tablet View (view.js). Beside the season
              because it is the same kind of answer: given once, here, and
              carried to every screen behind this one. */}
          <ViewSwitch />

          {/* A new style, from the front door. Asked for on 12 Dec 2026,
              with this stretch of the bar framed in red: "let's add
              button 'Add a new style to IM (Database)' at the header in
              homepage. only Checker and superadmin can click that for
              now."

              The button, who may press it and the dialog it opens are one
              component, because the IM Sheet's bar carries the same one
              (sections/AddStyleButton.jsx). */}
          <AddStyleButton />

          {/* Enter opens the board when only one is left, so a board can
              be reached by typing its name and nothing else. */}
          <form className="home-find" onSubmit={(e) => {
            e.preventDefault();
            // Every row on the page. This read `...colour` until 12 Dec
            // 2026 — the name `design` had before 9 Dec — which is not
            // defined, so Enter threw and opened nothing at all.
            const only = [...matrices, ...design, ...photos, ...indexes];
            if (only.length !== 1) return;
            if (only[0].href) window.location.href = only[0].href;
            else navigate(hrefFor(only[0]));
          }}>
            <span className="home-find-box">
              <Search size={16} className="home-find-icon" aria-hidden="true" />
              <input className="input home-find-input" type="search" value={find}
                placeholder="Search" aria-label="Search the boards"
                onChange={(e) => setFind(e.target.value)} />
            </span>
          </form>

          {/* No switch in this corner: the one above, with its words, is
              this bar's. Every other screen gets it from the corner. */}
          <BandRight viewSwitch={false} />
        </div>
      </header>

      {/* The two things the panel used to say when they happen, and
          nothing when they do not. */}
      {failed && (
        <p className="result-count home-note">
          {'The season list did not load. Reload the page — '
            + 'without it there is nothing to choose from.'}
        </p>
      )}

      {/* Hidden rather than disabled: a row of cards that cannot be clicked
          reads as a broken page, and the panel above already says what to
          do about it. */}
      {season && (
        <main className="home-main">
          {/* One section per kind of board. The matrices first: they are
              what the team is in all day. */}
          {matrices.length > 0 && (
          <section className="home-section">
            <h2 className="home-section-title">
              Matrices{resetFor('matrices')}
            </h2>
            <div className="home-wrap">
              {matrices.map(({ art, sheet, page, label, soon }) => {
                const drag = dragFor('matrices', label);
                return (
                  <Link key={label} {...drag} to={hrefFor({ sheet, page })}
                    className={`${drag.className}${soon ? ' is-soon' : ''}`}>
                    <span className="thumb-frame"><SheetThumb sheet={art} /></span>
                    <span className="label">{label}</span>
                    {soon && <span className="home-soon">Not built yet</span>}
                  </Link>
                );
              })}
            </div>
          </section>
          )}

          {design.length > 0 && (
          <section className="home-section">
            <h2 className="home-section-title">
              Design{resetFor('design')}
            </h2>
            <div className="home-wrap">
              {/* The one row that mixes a board inside PDM with one
                  outside it, so the card is drawn from what the board
                  carries rather than written out twice.

                  The colour work lives in its own app at
                  color-board.pt-infashion.com for now. PDM's own /colors
                  screen is still here and still works if you type the
                  address — that card simply is not the way to it, so an
                  <a>, not a <Link>: a router link to an address the router
                  does not own goes nowhere. Same tab, not a new one: it is
                  a destination, not a reference looked up beside what you
                  were doing, and the front door has no unsaved work to
                  come back to. */}
              {design.map(({ href, page, label }) => (
                href ? (
                  <a key={label} href={href} {...dragFor('design', label)}>
                    <span className="icon-frame">
                      {label === 'Color Board'
                        ? <SwatchBook size={46} strokeWidth={1.6} />
                        : <IndexIcon label={label} />}
                    </span>
                    {/* The card says Yarn and the board is called Color
                        Board. The label is what the order is keyed on and
                        what the search matches, so it stays as it is.
                        Every other board that leaves PDM (Time Test) says
                        its own name. */}
                    {label === 'Color Board'
                      ? <span className="label">Yarn</span>
                      : <span className="label">{label}</span>}
                  </a>
                ) : (
                  <Link key={label} {...dragFor('design', label)} to={page}>
                    <span className="icon-frame"><IndexIcon label={label} /></span>
                    <span className="label">{label}</span>
                  </Link>
                )
              ))}
            </div>
          </section>
          )}

          {photos.length > 0 && (
          <section className="home-section">
            <h2 className="home-section-title">
              HD Automations{resetFor('photos')}
            </h2>
            <div className="home-wrap">
              {photos.map(({ page, label }) => (
                <Link key={label} {...dragFor('photos', label)} to={page}>
                  <span className="icon-frame"><IndexIcon label={label} /></span>
                  <span className="label">{label}</span>
                </Link>
              ))}
            </div>
          </section>
          )}

          {indexes.length > 0 && (
          <section className="home-section">
            <h2 className="home-section-title">
              {/* "Indexes", then "Misc.". The code keeps the first name;
                  see boards.js for why. */}
              IM{resetFor('indexes')}
            </h2>
            <div className="home-wrap">
              {indexes.map(({ page, label, soon }) => {
                const drag = dragFor('indexes', label);
                return (
                  <Link key={label} {...drag} to={page}
                    className={`${drag.className}${soon ? ' is-soon' : ''}`}>
                    <span className="icon-frame"><IndexIcon label={label} /></span>
                    <span className="label">{label}</span>
                    {soon && <span className="home-soon">Not built yet</span>}
                  </Link>
                );
              })}
            </div>
          </section>
          )}

          {matrices.length + design.length + photos.length + indexes.length === 0 && (
            <p className="home-section result-count">
              No board called &ldquo;{find.trim()}&rdquo;.
            </p>
          )}

          {/* ---------------------------------------------------------------
              Hidden on purpose — 26 Nov 2026, and Add on 30 Nov. The rebuild
              is being shown one screen at a time, so the front door offers
              the matrices, the colour board and Browse, and nothing else
              for now.
              Nothing is removed: the routes all still work, so /new,
              /design, /colors and /report open if you type the
              address, and the top band of every other page still
              links to them.

              Color Table came back on 28 Nov as Color Board, above —
              pointing at the separate colour app rather than at /colors.

              Each of these wants a section of its own when it comes back:
              Add beside the matrices, Report wherever the team puts it,
              Design likewise. Browse, Margins and Tracking Admin were on
              the front door until 29 Dec; they are hidden in boards.js.

              Uncomment a card to put it back.
              --------------------------------------------------------------- */}

          {/* <Link to="/new" className="home-card">
            <span className="icon-frame"><CirclePlus size={46} strokeWidth={1.6} /></span>
            <span className="label">Add</span>
          </Link> */}

          {/* Design came back on 23 Dec 2026 as Diagram, in the Design row
              (boards.js). This card is kept as it was. */}
          {/* <Link to="/design" className="home-card">
            <span className="icon-frame"><Palette size={46} strokeWidth={1.6} /></span>
            <span className="label">Design</span>
          </Link> */}

          {/* <Link to="/report" className="home-card">
            <span className="icon-frame"><ClipboardList size={46} strokeWidth={1.6} /></span>
            <span className="label">Report</span>
          </Link> */}
        </main>
      )}

      {/* Nothing until a season is chosen — which is a moment now
          rather than a state, since the page opens on one. No panel to
          send them to: the picker is in the bar, two inches up.

          The footer went with the rest of the furniture (1 Dec 2026).
          It said the name of the company under a page whose top line
          already carries it. */}
      {!season && (
        <p className="result-count home-note">Choose a season in the bar.</p>
      )}

      {params.get('open') === 'summary' && createPortal(
        <Suspense fallback={null}>
          <SeasonSummary onClose={() => setParams({}, { replace: true })} />
        </Suspense>,
        document.body,
      )}

    </>
  );
}
