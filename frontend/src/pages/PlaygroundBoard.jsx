import { Link, useNavigate } from 'react-router-dom';
import Wordmark from '../components/Wordmark.jsx';
import SeasonTag from '../components/SeasonTag.jsx';
import BandRight from '../components/BandRight.jsx';
import { useSeason } from '../season.js';
import Playground from '../sections/Playground.jsx';

/**
 * The playground, on a screen of its own.
 *
 * It was a panel above the Matrix sheets until 7 Dec 2026, open or closed
 * on every tab, sitting between the operator and the sheet they came for.
 * It is not a view of anything — nothing on it writes to a style — so it
 * is its own door on the front page instead, in the Matrices row beside
 * the sheets it is used to work out.
 *
 * The page is a frame and nothing else: the board, its storage and its
 * rules are all in the widget and in playground.js.
 */
export default function PlaygroundBoard() {
  const season = useSeason();
  const navigate = useNavigate();

  return (
    <>
      <header className="band">
        <div className="band-row">
          <Wordmark />
          <SeasonTag />
          <BandRight />
        </div>
      </header>

      {/* Full width. The board is cards side by side, and a reading
          measure would be the one thing it must not have. */}
      <main className="page page-wide">
        {season ? (
          <Playground season={season} collapsible={false}
            onOpen={(c) => navigate(`/edit/${c.id}`)} />
        ) : (
          <section className="card card-pad">
            <p className="muted">
              Choose a season on the <Link to="/">main menu</Link>. The board
              is kept per season, so there is nothing to open without one.
            </p>
          </section>
        )}
      </main>
    </>
  );
}
