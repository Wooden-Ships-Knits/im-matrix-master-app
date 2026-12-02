import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import './styles.css';
import App from './App.jsx';
import { applyPalette } from './palette.js';

// Before the first paint, not in an effect: these are the colours the sheet
// means things in, and a card drawn in the stylesheet's pink and swapped to
// the team's a frame later is a flicker on every page load.
applyPalette();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
);
