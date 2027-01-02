import { Component, Suspense, lazy, useEffect, useLayoutEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ToastProvider } from './components/ui.jsx';
import Login from './pages/Login.jsx';
import NoSuchPage from './pages/NoSuchPage.jsx';
import { readSession, canWrite, SESSION_EXPIRED } from './session.js';
import DevBanner from './components/DevBanner.jsx';
import UndoKeys from './components/UndoKeys.jsx';
import Assistant from './components/Assistant.jsx';
import { useSeason, applySeasonTheme } from './season.js';
import { useView, applyView } from './view.js';
import { useLang } from './i18n/index.js';

/**
 * Each page is its own chunk, fetched on first visit and then held for ever
 * by the immutable asset cache (frontend/nginx.conf). The login screen used
 * to pay for the whole app — Matrix, the print sheet, the editor — before a
 * password had even been typed.
 *
 * Login itself stays eager: it is the screen that must never depend on a
 * second request succeeding.
 */
const RELOADED = 'im-master:chunk-reloaded';

const lazyPage = (load) => lazy(() => load()
  .then((m) => {
    // A successful import clears the one-shot flag, so the NEXT deploy can
    // use its reload too. Left set, the first recovery would also be the
    // last one this tab ever got.
    try { sessionStorage.removeItem(RELOADED); } catch { /* fine */ }
    return m;
  })
  .catch((err) => {
    // nginx deliberately 404s hashed assets that a redeploy replaced, so a
    // tab that outlives a deploy asks for a chunk that no longer exists.
    // One reload fetches the new index.html and the new chunk names. The
    // flag keeps a genuinely broken network from reloading in a loop; if
    // storage itself is blocked, fall through to the error boundary rather
    // than reload blind.
    let alreadyTried = true;
    try {
      alreadyTried = sessionStorage.getItem(RELOADED) === '1';
      sessionStorage.setItem(RELOADED, '1');
    } catch { /* treat as already tried */ }
    if (!alreadyTried) {
      window.location.reload();
      return new Promise(() => {});   // keep Suspense up through the reload
    }
    throw err;
  }));

const Home = lazyPage(() => import('./pages/Home.jsx'));
const Browse = lazyPage(() => import('./pages/Browse.jsx'));
const StyleEditor = lazyPage(() => import('./pages/StyleEditor.jsx'));
const Report = lazyPage(() => import('./pages/Report.jsx'));
const Checklist = lazyPage(() => import('./pages/Checklist.jsx'));
const Matrix = lazyPage(() => import('./pages/Matrix.jsx'));
const Design = lazyPage(() => import('./pages/Design.jsx'));
const ColorTable = lazyPage(() => import('./pages/ColorTable.jsx'));
const PrintSheet = lazyPage(() => import('./pages/PrintSheet.jsx'));
const ReleasePlan = lazyPage(() => import('./pages/ReleasePlan.jsx'));
const Margins = lazyPage(() => import('./pages/Margins.jsx'));
const Spec = lazyPage(() => import('./pages/Spec.jsx'));
const SalesforceSync = lazyPage(() => import('./pages/SalesforceSync.jsx'));
const PlaygroundBoard = lazyPage(() => import('./pages/PlaygroundBoard.jsx'));
const ImSheet = lazyPage(() => import('./pages/ImSheet.jsx'));
const Parameter = lazyPage(() => import('./pages/Parameter.jsx'));
const BaseBodies = lazyPage(() => import('./pages/BaseBodies.jsx'));
const ProtoTap = lazyPage(() => import('./pages/ProtoTap.jsx'));
const MasterData = lazyPage(() => import('./pages/MasterData.jsx'));
const Graph = lazyPage(() => import('./pages/Graph.jsx'));
const ComingSoon = lazyPage(() => import('./pages/ComingSoon.jsx'));
const PhotoStation = lazyPage(() => import('./pages/PhotoStation.jsx'));
const PhotoStationConnect = lazyPage(() => import('./pages/PhotoStationConnect.jsx'));

/**
 * The floor under lazy(): without a boundary, a chunk that cannot be
 * fetched even after the one-shot reload unmounts the whole root — a white
 * page with no way out. This is plain words and a button instead.
 */
class ChunkBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { broken: false };
  }

  static getDerivedStateFromError() {
    return { broken: true };
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="page">
        <section className="card card-pad">
          <h2 className="card-title">Could not load that screen</h2>
          <p className="card-sub">
            The connection dropped or the app was updated underneath this
            tab. Reloading fixes both.
          </p>
          <button type="button" className="btn btn-save"
            onClick={() => window.location.reload()}>
            Reload
          </button>
        </section>
      </main>
    );
  }
}

export default function App() {
  const [session, setSession] = useState(readSession);
  // The chosen season colours the whole app, including the page background
  // and the login screen, so it is painted onto <html> from up here rather
  // than by the front door — which is one route among ten.
  //
  // Layout, not effect: an ordinary effect paints after the first frame,
  // which is a flash of the wrong season on every page load.
  const season = useSeason();
  useLayoutEffect(() => { applySeasonTheme(season); }, [season]);
  // And the cut: Windows View or Tablet View (view.js). On <html> for the
  // same reason the season is, and in a layout effect for the same reason —
  // a tablet that paints one frame of the desk layout has already jumped
  // by the time it can be read.
  const view = useView();
  useLayoutEffect(() => { applyView(view); }, [view]);
  // English or Bahasa Indonesia. Read here so a switch redraws every screen
  // where it stands, without a reload that would lose unsaved work.
  useLang();

  // The token can die while the tab is open — it is good for twelve hours and
  // nobody closes a tab. api.js clears it and fires this; without it the page
  // keeps offering buttons the server will refuse.
  useEffect(() => {
    const signedOut = () => setSession(null);
    window.addEventListener(SESSION_EXPIRED, signedOut);
    return () => window.removeEventListener(SESSION_EXPIRED, signedOut);
  }, []);

  // Nothing is reachable without a session — not even the browse page, so
  // the app never renders a screen it would then have to take away.
  if (!session) {
    return (
      <ToastProvider>
        <DevBanner />
        <Login onSignedIn={setSession} />
      </ToastProvider>
    );
  }

  // A guest opens every page and changes nothing (30 Dec 2026). The API
  // refuses a guest's writes regardless; each page asks canWrite, or the
  // narrower question its own controls ask, so it does not offer what it
  // cannot do. The two pages that are only a form for making something have
  // nothing on them to read, so a guest is sent to the front door instead.
  //
  // canWrite, not "is the operator": there are several signed-in roles and
  // most of them are not called operator.
  const orHome = (page) => (canWrite(session) ? page : <Navigate to="/" replace />);

  return (
    <ToastProvider>
      <DevBanner />
      {/* ⌘Z. One binding for every screen that can name its own opposite. */}
      <UndoKeys />
      <ChunkBoundary>
        {/* fallback={null}: the page keeps its background while a chunk
            loads, which on a LAN is a handful of milliseconds. */}
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/browse" element={<Browse />} />
            <Route path="/new" element={orHome(<StyleEditor key="new" />)} />
            <Route path="/report" element={<Report />} />
            <Route path="/checklist" element={<Checklist />} />
            <Route path="/matrix" element={<Matrix />} />
            <Route path="/design" element={<Design />} />
            <Route path="/colors" element={<ColorTable />} />
            <Route path="/print" element={<PrintSheet />} />
            <Route path="/release-plan" element={<ReleasePlan />} />
            <Route path="/edit/:id" element={<StyleEditor />} />
            <Route path="/margins" element={<Margins />} />
            <Route path="/photo-station" element={<PhotoStation />} />
            <Route path="/photo-station/connect" element={<PhotoStationConnect />} />
            <Route path="/spec" element={<Spec />} />
            <Route path="/salesforce" element={<SalesforceSync />} />
            <Route path="/playground" element={<PlaygroundBoard />} />
            <Route path="/im-sheet" element={<ImSheet />} />
            <Route path="/parameters" element={<Parameter />} />
            <Route path="/base-bodies" element={<BaseBodies />} />
            <Route path="/prototap" element={<ProtoTap list />} />
            <Route path="/prototap/new" element={orHome(<ProtoTap />)} />
            <Route path="/prototap/:id" element={<ProtoTap />} />
            <Route path="/line-sheet" element={<ComingSoon board="line-sheet" />} />
            <Route path="/shoot-matrix" element={<ComingSoon board="shoot-matrix" />} />
            <Route path="/master-data" element={<MasterData />} />
            <Route path="/graph" element={orHome(<Graph />)} />
            <Route path="/spec/style/:styleId" element={<Spec />} />
            <Route path="/spec/sheet/:sheetId" element={<Spec />} />
            <Route path="*" element={<NoSuchPage />} />
          </Routes>
        </Suspense>
      </ChunkBoundary>
      {/* Beside the pages and not on one, so an answer goes on being written
          while its asker walks through the app. Not for guests: a guest has
          no password, and every question is paid for. */}
      {canWrite(session) && <Assistant />}
    </ToastProvider>
  );
}
