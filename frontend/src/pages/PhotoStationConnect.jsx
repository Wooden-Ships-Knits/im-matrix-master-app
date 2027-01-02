import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Wordmark from '../components/Wordmark.jsx';
import BandRight from '../components/BandRight.jsx';
import PhotoStationIcon from '../components/PhotoStationIcon.jsx';
import { api } from '../api.js';
import { canWrite, readSession, signOut } from '../session.js';

/**
 * "Connect this computer?", which Photo Station opens in the browser.
 *
 * The app needs a key from its server, and this is instead of emailing one:
 * somebody with an account here says yes, and the browser goes back to the
 * app on this same computer with the proof (backend/app/routers/computers.py).
 * Only ever to 127.0.0.1, whatever the address of this page says, so a link
 * sent by somebody else connects nothing of theirs.
 *
 * Signed out, the login screen stands here first and the address waits.
 */
const SECRET = /^[A-Za-z0-9_-]{43}$/;

/** What Photo Station put in the address, or null when it was not Photo Station. */
const askedFor = (params) => {
  const port = Number(params.get('port'));
  const [state, challenge] = [params.get('state'), params.get('challenge')];
  const computer = (params.get('computer') || '').trim();
  const good = Number.isInteger(port) && port > 0 && port < 65536
    && SECRET.test(state) && SECRET.test(challenge) && computer && computer.length <= 100;
  return good ? { port, state, challenge, computer } : null;
};

export default function PhotoStationConnect() {
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [problem, setProblem] = useState('');
  const session = readSession();
  const asked = askedFor(params);

  const connect = async () => {
    setBusy(true); setProblem('');
    try {
      const { ticket } = await api.connectComputer(asked.challenge, asked.computer);
      const back = new URLSearchParams({ state: asked.state, ticket });
      // replace: this question is answered, so Back does not ask it again.
      window.location.replace(`http://127.0.0.1:${asked.port}/connect?${back}`);
    } catch (err) {
      setProblem(err.message || 'That did not work. Try again.');
      setBusy(false);
    }
  };

  return (
    <>
      <header className="band">
        <div className="band-row">
          <Wordmark />
          <BandRight />
        </div>
      </header>
      <main className="page ps-page">
        <section className="ps-hero">
          <PhotoStationIcon />
          {!asked ? (
            <>
              <h1>Connect a computer</h1>
              <p className="ps-lead">Open Photo Station on that computer, go to Settings and
                press <b>Connect</b>. It brings you back here.</p>
            </>
          ) : !canWrite(session) ? (
            <>
              <h1>Connect this computer?</h1>
              <p className="ps-lead">Guests cannot connect a computer. Sign in with your own account.</p>
              <button type="button" className="btn btn-save" onClick={signOut}>Sign in</button>
            </>
          ) : declined ? (
            <>
              <h1>Not connected</h1>
              <p className="ps-lead">Nothing was changed. You can close this page.</p>
            </>
          ) : (
            <>
              <h1>Connect this computer?</h1>
              <p className="ps-lead">Photo Station on <b translate="no">{asked.computer}</b> will be able to
                read the season&rsquo;s lists, and to add and move photos in the company&rsquo;s Dropbox.</p>
              <div className="ps-gets">
                <button type="button" className="btn btn-save" disabled={busy} onClick={connect}>
                  {busy ? 'Connecting…' : 'Yes, connect it'}
                </button>
                <button type="button" className="btn ps-second" disabled={busy}
                  onClick={() => setDeclined(true)}>No</button>
              </div>
              <p className="ps-note">Say yes only if you just pressed <b>Connect</b> in Photo Station on this computer.</p>
            </>
          )}
          {problem && <p className="ps-problem" role="alert">{problem}</p>}
        </section>
      </main>
    </>
  );
}
