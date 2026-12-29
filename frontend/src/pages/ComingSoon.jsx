import { Link } from 'react-router-dom';
import BandRight from '../components/BandRight.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { useSeason } from '../season.js';

/**
 * The place kept for a board that is not built yet.
 *
 * From the meeting with Paola: "in your main page with the matrices, even if
 * you don't have shoot matrix, you should have the placeholder for it, so
 * we're organized with the way it's going to be." Line Sheet waits the same
 * way, and Master Data since 29 Dec 2026. Each has its own address already, so the real page can take over the
 * route and nothing that points at it has to change.
 */
export default function ComingSoon({ board }) {
  const season = useSeason();
  return (
    <>
      <header className="band">
        <div className="band-row"><Wordmark /><BandRight /></div>
      </header>
      <main className="page">
        {board === 'line-sheet' ? (
          <section className="card card-pad">
            <h2 className="card-title">Line Sheet</h2>
            <p className="card-sub">
              This page is not built yet. It will show each style in its rep
              sample color, with prices and swatches, in the order arranged
              on Placement.
            </p>
            <Link className="btn btn-save"
              to={`/matrix?season=${encodeURIComponent(season)}&sheet=rep`}>
              Open Placement
            </Link>
          </section>
        ) : board === 'master-data' ? (
          <section className="card card-pad">
            <h2 className="card-title">Master Data</h2>
            <p className="card-sub">This page is not built yet.</p>
            <Link to="/" className="btn btn-save">Go to the main menu</Link>
          </section>
        ) : (
          <section className="card card-pad">
            <h2 className="card-title">Shoot Matrix</h2>
            <p className="card-sub">
              This page is not built yet. It will list the colors to
              photograph for a shoot.
            </p>
            <Link to="/" className="btn btn-save">Go to the main menu</Link>
          </section>
        )}
      </main>
    </>
  );
}
