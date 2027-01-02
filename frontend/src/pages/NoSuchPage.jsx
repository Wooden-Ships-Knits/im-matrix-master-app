import { Link } from 'react-router-dom';
import BandRight from '../components/BandRight.jsx';
import Wordmark from '../components/Wordmark.jsx';

/** An address with nothing at it: an old bookmark, or a mistyped one. It
 *  was a blank page until 28 Dec 2026, with no way out of it. */
export default function NoSuchPage() {
  return (
    <>
      <header className="band">
        <div className="band-row"><Wordmark /><BandRight /></div>
      </header>
      <main className="page">
        <section className="card card-pad">
          <h2 className="card-title">There is no page here</h2>
          <p className="card-sub">The address may be old or mistyped.</p>
          <Link to="/" className="btn btn-save">Go to the main menu</Link>
        </section>
      </main>
    </>
  );
}
