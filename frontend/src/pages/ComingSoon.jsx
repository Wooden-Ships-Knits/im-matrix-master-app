import { Link } from 'react-router-dom';
import BandRight from '../components/BandRight.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { useSeason } from '../season.js';

/**
 * The place kept for a board that is not built yet.
 *
 * Line Sheet waits this way. It has its own address already, so the real page
 * can take over the route and nothing that points at it has to change (Master
 * Data did, and Shoot Matrix).
 */
export default function ComingSoon() {
  const season = useSeason();
  return (
    <>
      <header className="band">
        <div className="band-row"><Wordmark /><BandRight /></div>
      </header>
      <main className="page">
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
      </main>
    </>
  );
}
