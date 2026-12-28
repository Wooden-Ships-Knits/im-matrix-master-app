import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './styles.css';
// Read here, before the router starts: it has to hear the browser's back
// button first.
import './leaveGuard.js';
import { applyPalette } from './palette.js';
import { startLang } from './i18n/index.js';

// Before the first paint, not in an effect: these are the colours the sheet
// means things in, and a card drawn in the stylesheet's pink and swapped to
// the team's a frame later is a flicker on every page load.
applyPalette();

// The language first, then the app: a list built as a file loads is built in
// the language this browser chose.
startLang().then(() => import('./App.jsx')).then(({ default: App }) => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
));
