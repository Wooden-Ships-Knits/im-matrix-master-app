import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Wordmark from '../components/Wordmark.jsx';
import { api } from '../api.js';
import { useSeason, writeSeason, seasonName } from '../season.js';
// The boards and the words that find them. Each card is a name and a
// picture of the sheet, nothing else — the front door is a set of doors,
// not a page to read — so what somebody types has to be matched against
// words that are not on it.
import { MATRICES, COLOUR, INDEXES, COLOR_BOARD, matchBoards } from '../boards.js';
import SheetThumb from '../components/SheetThumb.jsx';
import SignOut from '../components/SignOut.jsx';
import { CirclePlus, ClipboardList, TextSearch, ListChecks, Palette, SwatchBook, Plus, Search } from 'lucide-react';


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
export default function Home() {
  const season = useSeason();
  const navigate = useNavigate();
  // What was typed into the search box. It narrows the cards rather than
  // searching the data — the boards are the things being chosen between,
  // and there are ten of them, not ten thousand.
  const [find, setFind] = useState('');
  const matrices = matchBoards(MATRICES, find);
  const colour = matchBoards(COLOUR, find);
  const indexes = matchBoards(INDEXES, find);
  // null while the list is still coming. Distinguished from [] so the
  // picker can say which of the two it is.
  const [seasons, setSeasons] = useState(null);
  const [failed, setFailed] = useState(false);
  // Adding a season. It used to live beside the Matrix's own picker; with
  // the season chosen here instead, this is the only place left that lists
  // them, so it is the only place a new one can be made.
  const [adding, setAdding] = useState(false);
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    api.meta()
      .then((m) => setSeasons((m?.seasons || []).map((s) => s.code)))
      // No toast: this page has no band to put one under, and the failure
      // has a place of its own under the picker.
      .catch(() => { setSeasons([]); setFailed(true); });
  }, []);

  // Where a board opens. The sheets of the Matrix are one page with the
  // sheet named in the address; Sales Historical has a page of its own.
  const hrefFor = ({ sheet, page }) => (
    page || (`/matrix?season=${encodeURIComponent(season)}`
      + (sheet ? `&sheet=${sheet}` : '')));

  const addSeason = async () => {
    const want = code.trim().toUpperCase();
    // The server generates season_number and the code's own columns from
    // this, so a code it cannot parse is refused here rather than there.
    if (!/^[SF]\d{2}$/.test(want)) {
      setProblem('A season code is S or F and two digits, like F29.');
      return;
    }
    setSaving(true);
    setProblem('');
    try {
      await api.addMeta('season', want);
      const fresh = await api.meta();
      setSeasons((fresh?.seasons || []).map((x) => x.code));
      setCode('');
      setAdding(false);
      writeSeason(want);        // land in the season that was just made
    } catch (err) {
      setProblem(err.message || 'Could not add that season.');
    } finally {
      setSaving(false);
    }
  };

  // Newest first. The seasons come back in the order they were made, and
  // the one being worked on is almost always the last one added.
  const options = [...(seasons || [])].reverse();

  return (
    <>
      {/* The wordmark stays centred on the page, not in what is left of
          the row beside the button — so Sign out is placed over the band
          rather than laid out in it. */}
      <header className="band home-band">
        <Wordmark to={null} centred />
        <SignOut />
      </header>

      <section className="season-hero">
        <span className="season-eyebrow">{season ? 'Season' : 'PT In Fashion'}</span>
        <h1 className="season-title">
          {season ? seasonName(season) : 'Choose a season'}
        </h1>
        <div className="season-pick">
          {adding ? (
            <>
              <input className="input season-select" autoFocus value={code}
                placeholder="e.g. F29" aria-label="New season code"
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); addSeason(); }
                  if (e.key === 'Escape') { setCode(''); setAdding(false); setProblem(''); }
                }} />
              <button type="button" className="season-add is-wide"
                disabled={saving} onClick={addSeason}>
                {saving ? 'Adding…' : 'Add'}
              </button>
              <button type="button" className="season-add is-wide"
                onClick={() => { setCode(''); setAdding(false); setProblem(''); }}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <select className="input season-select" value={season}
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
              {/* Beside the picker, not an entry inside it — an "add" option
                  in a select reads as a season right up until somebody picks
                  it by mistake. */}
              <button type="button" className="season-add"
                title="Add a season" aria-label="Add a season"
                onClick={() => setAdding(true)}>
                <Plus size={17} strokeWidth={2.6} />
              </button>
            </>
          )}
        </div>
        {problem && <p className="season-sub season-problem">{problem}</p>}
        {failed && (
          <p className="season-sub">
            The season list did not load. Reload the page — without it there
            is nothing to choose from.
          </p>
        )}
      </section>

      {/* Hidden rather than disabled: a row of cards that cannot be clicked
          reads as a broken page, and the panel above already says what to
          do about it. */}
      {season && (
        <main className="home-main">
          {/* One box for the whole front door. Enter opens the board when
              only one is left, so a board can be reached by typing its
              name and nothing else. */}
          <form className="home-find" onSubmit={(e) => {
            e.preventDefault();
            const only = [...matrices, ...colour, ...indexes];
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

          {/* One section per kind of board. The matrices first: they are
              what the team is in all day. */}
          {matrices.length > 0 && (
          <section className="home-section">
            <h2 className="home-section-title">Matrices</h2>
            <div className="home-wrap">
              {matrices.map(({ art, sheet, page, label }) => (
                <Link key={label} className="home-card"
                  to={hrefFor({ sheet, page })}>
                  <span className="thumb-frame"><SheetThumb sheet={art} /></span>
                  <span className="label">{label}</span>
                </Link>
              ))}
            </div>
          </section>
          )}

          {colour.length > 0 && (
          <section className="home-section">
            <h2 className="home-section-title">Colour</h2>
            <div className="home-wrap">
              {/* Called Color Board, and it leaves PDM.

                  The colour work lives in its own app at
                  color-board.pt-infashion.com for now. PDM's own /colors
                  screen is still here and still works if you type the
                  address — this card simply is not the way to it, so an
                  <a>, not a <Link>: a router link to an address the router
                  does not own goes nowhere.

                  Same tab, not a new one. It is a destination, not a
                  reference looked up beside what you were doing, and the
                  front door has no unsaved work to come back to. */}
              <a href={COLOR_BOARD} className="home-card">
                <span className="icon-frame"><SwatchBook size={46} strokeWidth={1.6} /></span>
                <span className="label">Color Board</span>
              </a>
            </div>
          </section>
          )}

          {indexes.length > 0 && (
          <section className="home-section">
            <h2 className="home-section-title">Indexes</h2>
            <div className="home-wrap">
              {indexes.map(({ page, label }) => (
                <Link key={label} className="home-card" to={page}>
                  <span className="icon-frame"><TextSearch size={46} strokeWidth={1.6} /></span>
                  <span className="label">{label}</span>
                </Link>
              ))}
            </div>
          </section>
          )}

          {matrices.length + colour.length + indexes.length === 0 && (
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
              /design, /colors, /checklist and /report open if you type the
              address, and the top band of every other page still
              links to them.

              Color Table came back on 28 Nov as Color Board, above —
              pointing at the separate colour app rather than at /colors.

              Each of these wants a section of its own when it comes back:
              Add beside the matrices, Checklist and Report in a "Preparing"
              section, Design wherever the team puts it. Browse came back on
              30 Nov, under Indexes.

              Uncomment a card to put it back.
              --------------------------------------------------------------- */}

          {/* <Link to="/new" className="home-card">
            <span className="icon-frame"><CirclePlus size={46} strokeWidth={1.6} /></span>
            <span className="label">Add</span>
          </Link> */}

          {/* <Link to="/design" className="home-card">
            <span className="icon-frame"><Palette size={46} strokeWidth={1.6} /></span>
            <span className="label">Design</span>
          </Link> */}

          {/* <Link to="/checklist" className="home-card">
            <span className="icon-frame"><ListChecks size={46} strokeWidth={1.6} /></span>
            <span className="label">Checklist</span>
          </Link> */}

          {/* <Link to="/report" className="home-card">
            <span className="icon-frame"><ClipboardList size={46} strokeWidth={1.6} /></span>
            <span className="label">Report</span>
          </Link> */}
        </main>
      )}

      {!season && <div className="home-wrap is-waiting" />}

      <footer className="home-foot">
        PT In Fashion — knitwear style master data
      </footer>
    </>
  );
}
