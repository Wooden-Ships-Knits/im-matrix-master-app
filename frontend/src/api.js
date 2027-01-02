import { readSession, writeSession, SESSION_EXPIRED } from './session.js';
import { serverText } from './i18n/index.js';
import { lineReader } from './assistant.js';

async function send(url, options = {}) {
  // Every call carries the session if there is one. The server decides what
  // it is allowed to do — this only saves it having to ask.
  const token = readSession()?.token;
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  // A 401 anywhere but the sign-in call itself means the token we sent is
  // expired or no longer valid — the password may have changed under us. Drop
  // it and tell the app, so it puts the login screen back instead of leaving
  // a page that looks signed in and refuses every change.
  //
  // /api/auth/ is excluded because a wrong password is a 401 too, and
  // "your session expired" is the wrong thing to say to someone mistyping it.
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    writeSession(null);
    try { window.dispatchEvent(new Event(SESSION_EXPIRED)); } catch { /* no window */ }
    throw new Error('Your session has expired — please sign in again');
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch { /* keep default */ }
    // The status rides along for the callers that answer one differently:
    // the spec editor treats 409 as "someone else saved", not as a failure.
    const err = new Error(serverText(msg));
    err.status = res.status;
    throw err;
  }
  return res;
}

async function request(url, options = {}) {
  const res = await send(url, options);
  // 204 has no body, and asking for one throws. Handled here so a route that
  // returns nothing cannot tempt the next caller into its own bare fetch.
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // One password for the team, or no password and read-only.
  health: () => request('/api/health'),
  login: (username, password) =>
    request('/api/auth/login',
      { method: 'POST', body: JSON.stringify({ username, password }) }),
  guest: () => request('/api/auth/guest', { method: 'POST' }),
  // Your own, and the current one is asked for again: a session is twelve
  // hours long and lives in the browser, so a screen somebody walked away
  // from would otherwise be enough to take the account over. The session
  // survives the change — tokens are signed with the app key, not with
  // the password.
  changePassword: (current, next) =>
    request('/api/auth/password',
      { method: 'POST', body: JSON.stringify({ current, next }) }),

  // Photo Station's installers, and an address to save one from: a browser
  // saving a file sends no token, so the address carries its own.
  photoStation: () => request('/api/downloads/photo-station'),
  photoStationLink: (platform) =>
    request(`/api/downloads/photo-station/${platform}/link`),
  // Yes, connect this computer: the ticket its Photo Station waits for.
  connectComputer: (challenge, computer) =>
    request('/api/computers/connect',
      { method: 'POST', body: JSON.stringify({ challenge, computer }) }),

  meta: () => request('/api/meta'),
  // `season` is only read when type is 'collection': a collection belongs to a
  // season, and the table has required that all along.
  addMeta: (type, name, season = null) =>
    request(`/api/meta/${type}`, {
      method: 'POST', body: JSON.stringify(season ? { name, season } : { name }),
    }),

  listStyles: (filters = {}) => {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== '' && v != null));
    return request(`/api/styles?${qs}`);
  },
  // The same list, flattened one row per colourway — what Browse draws
  // with Sheet view on. Same filters, so the two views answer the same
  // question and the sheet is the one that shows every column.
  styleRows: (filters = {}) => {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== '' && v != null));
    return request(`/api/styles/rows?${qs}`);
  },
  getStyle: (id) => request(`/api/styles/${id}`),
  // Every name this style and its colourways have gone by.
  nameHistory: (id) => request(`/api/styles/${id}/names`),
  costing: (id) => request(`/api/styles/${id}/costing`),
  // Read only (migration 0039): one style's chain per size and finishing, the
  // season's margin board, and the app held against Excel.
  costingStyle: (id) => request(`/api/costing/style/${id}`),
  // The chain as it would be if the form were saved: the server runs the
  // save and rolls it back, so nothing is kept.
  costingPreview: (id, data) => request(`/api/costing/preview/${id}`, {
    method: 'POST', body: JSON.stringify(data),
  }),
  costingSeason: (code) => request(`/api/costing/season/${encodeURIComponent(code)}`),
  costingChecks: (season) =>
    request(`/api/costing/checks${season ? `?season=${encodeURIComponent(season)}` : ''}`),
  costingSeasons: () => request('/api/costing/seasons'),

  // The IM Sheet: a season the way its IM MASTER workbook is laid out.
  // Each style once, with its sizes and its colours beside it; the page
  // multiplies them into the workbook's rows (imsheet.js).
  imSheet: (code) => request(`/api/im-sheet/${encodeURIComponent(code)}`),
  // Master Data: the season's tab of MASTER DATA PLANNING, one row per
  // style and colour. `fresh` reads the sheet again (pages/MasterData.jsx).
  masterData: (code, fresh = false) =>
    request(`/api/master-data/${encodeURIComponent(code)}${fresh ? '?fresh=true' : ''}`),
  // A season's constants, and the ones that changed sent back with what
  // the page had read for them: { changes, was } (pages/Parameter.jsx).
  parameters: (code) => request(`/api/parameters/${encodeURIComponent(code)}`),
  saveParameters: (code, body) => request(`/api/parameters/${encodeURIComponent(code)}`, {
    method: 'PUT', body: JSON.stringify(body),
  }),
  // The colour of one heading, for the whole team (migration 0054): green,
  // yellow, grey, red, blue, pink or black. Answers { header_colors }.
  setImSheetHeaderColor: (season, key, color) => request(
    `/api/im-sheet/${encodeURIComponent(season)}/header-color`, {
      method: 'PUT', body: JSON.stringify({ key, color }),
    }),
  // One cell of it, stored as typed — the superadmin account's. `cell` is
  // { style_id, key, value, size, colorway_id, label } (imsheet.js,
  // cellTarget); the answer is { style }, that style read again.
  setImSheetCell: (cell) => request('/api/im-sheet/cell', {
    method: 'PATCH', body: JSON.stringify(cell),
  }),
  // Import (22 Dec 2026). A spreadsheet sent back, read into rows of text
  // and nothing stored: { name, rows }. The page works out the changes.
  readImSheetFile: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/api/im-sheet/read-file', { method: 'POST', body: form });
  },
  // The changes the person said yes to, stored together or not at all.
  // `cells` is a list of cellTarget()s; the answer is { cells, styles }.
  setImSheetCells: (season, cells) => request(
    `/api/im-sheet/${encodeURIComponent(season)}/cells`, {
      method: 'POST', body: JSON.stringify({ cells }),
    }),

  // Spec & pola sheets (migration 0040): one per style, or loose ones
  // started from scratch. A sheet is saved whole, naming the version it
  // started from; a 409 means somebody else saved it in between.
  specSheets: (season) =>
    request(`/api/spec${season ? `?season=${encodeURIComponent(season)}` : ''}`),
  specForStyle: (styleId) => request(`/api/spec/style/${styleId}`),
  specSheet: (id) => request(`/api/spec/${id}`),
  // `extra` is for { keepalive: true }: the last save of a tab being closed.
  createSpec: (data, extra = {}) =>
    request('/api/spec', { method: 'POST', body: JSON.stringify(data), ...extra }),
  saveSpec: (id, data, extra = {}) =>
    request(`/api/spec/${id}`, { method: 'PUT', body: JSON.stringify(data), ...extra }),
  deleteSpec: (id) => request(`/api/spec/${id}`, { method: 'DELETE' }),

  // The same garment in other seasons, and the links that say so.
  related: (id) => request(`/api/styles/${id}/related`),
  // Every earlier style this one is like: base body, construction, icons,
  // zippers and buttons (backend/app/similar.py).
  similarStyles: (id) => request(`/api/styles/${id}/similar`),
  // Styles built like this one, with their pieces per box (SimilarPacking).
  similarPacking: (id) => request(`/api/styles/${id}/similar-packing`),
  // Every base body with the styles built on it, for the Base Bodies page.
  baseBodies: ({ q = '', season = '' } = {}) => {
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (season) qs.set('season', season);
    const tail = qs.toString();
    return request(`/api/base-bodies${tail ? `?${tail}` : ''}`);
  },
  // ProtoTap: a style entered while it is still a prototype. A save sends
  // what was changed (prototap.js, `changes`).
  prototypes: (season = '') =>
    request(`/api/prototap${season ? `?season=${encodeURIComponent(season)}` : ''}`),
  prototapOptions: () => request('/api/prototap/options'),
  // Every style of the seasons before this one, as "F26 - NAME".
  pastStyles: (season) =>
    request(`/api/prototap/past-styles?season=${encodeURIComponent(season)}`),
  // The past styles closest to what is on ProtoTap's form (SuggestSimilar).
  // A box left empty is not sent; the machines go one by one.
  suggestSimilar: ({ gauge, ...form }) => {
    const q = new URLSearchParams(Object.entries(form).filter(([, v]) => v || v === 0));
    gauge.forEach((m) => q.append('gauge', m));
    return request(`/api/prototap/similar?${q}`);
  },
  // The styles of two years that were made on a base body, with what each is
  // knitted in and on: prototap.js, baseBodies.
  baseBodiesFor: (season) =>
    request(`/api/prototap/base-bodies?season=${encodeURIComponent(season)}`),
  prototype: (id) => request(`/api/prototap/${id}`),
  createProto: (body) =>
    request('/api/prototap', { method: 'POST', body: JSON.stringify(body) }),
  saveProto: (id, body) =>
    request(`/api/prototap/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  finalProto: (id, final) =>
    request(`/api/prototap/${id}/final`, { method: 'POST', body: JSON.stringify({ final }) }),
  linkStyle: (id, styleId) =>
    request(`/api/styles/${id}/link`, {
      method: 'POST', body: JSON.stringify({ style_id: styleId }),
    }),
  unlinkStyle: (id) => request(`/api/styles/${id}/unlink`, { method: 'POST' }),
  // Which colour of an earlier season each of a style's colours is:
  // `{links, candidates}`. Matched on the name by default — the Matrix's
  // own rule, answered once on the server so the editor and the sheet
  // cannot disagree — and overridden by what anyone said by hand.
  fieldMarks: (id) => request(`/api/styles/${id}/field-marks`),
  // value null takes a confirmation off. Who confirmed it is read from the
  // token at the server; there is nothing to send and nothing to forge.
  setFieldMark: (id, section, field, value) =>
    request(`/api/styles/${id}/field-mark`, {
      method: 'POST',
      body: JSON.stringify({ section, field, value }),
    }),
  colorwayHistory: (id) => request(`/api/styles/${id}/colorway-history`),
  // Join two colours, or break a name match. `linked` null takes the
  // ruling away rather than saying no: the pair goes back to its names.
  setColorwayLink: (id, colorway, otherStyleId, otherColorway, linked) =>
    request(`/api/styles/${id}/colorway-link`, {
      method: 'POST',
      body: JSON.stringify({
        colorway, other_style_id: otherStyleId, other_colorway: otherColorway, linked,
      }),
    }),
  // Copy an existing style into a season as the same garment. `id` is the
  // style being imported FROM; the copy comes back.
  importStyle: (id, data) =>
    request(`/api/styles/${id}/import`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  // A season's styles for the front door's import, each saying whether
  // `into` has the same garment already; and several copied at once, all
  // of them or none (repo.import_styles).
  importableStyles: (source, into) =>
    request(`/api/styles/importable?source=${encodeURIComponent(source)}`
      + `&into=${encodeURIComponent(into)}`),
  importStyles: (season, items) =>
    request('/api/styles/import-many', {
      method: 'POST', body: JSON.stringify({ season, items }),
    }),
  // Make a season as a copy of a past one: its rates, and the styles
  // ticked (repo.create_season). A fresh season is still addMeta('season').
  copySeason: (data) =>
    request('/api/meta/season/copy', { method: 'POST', body: JSON.stringify(data) }),
  createStyle: (data) =>
    request('/api/styles', { method: 'POST', body: JSON.stringify(data) }),
  updateStyle: (id, data) =>
    request(`/api/styles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  // What a save would change, before it is made: [{ field, was, now }]. The
  // server runs the save and rolls it back (backend/app/changes.py). And
  // what was changed before, by whom, the latest first.
  previewChanges: (id, data) => request(`/api/styles/${id}/changes/preview`, {
    method: 'POST', body: JSON.stringify(data),
  }),
  styleChanges: (id) => request(`/api/styles/${id}/changes`),
  deleteStyle: (id) => request(`/api/styles/${id}`, { method: 'DELETE' }),
  // Bulk edit: several styles moved to a season, or deleted, all or none.
  moveStyles: (season, style_ids) => request('/api/styles/move', {
    method: 'POST', body: JSON.stringify({ season, style_ids }),
  }),
  deleteStyles: (style_ids) => request('/api/styles/delete', {
    method: 'POST', body: JSON.stringify({ style_ids }),
  }),
  // The style editor's lock switch (22 Dec 2026). While on, the database
  // refuses every change to the style; answers {locked_at, locked_by}.
  setStyleLock: (id, locked) => request(`/api/styles/${id}/lock`, {
    method: 'POST', body: JSON.stringify({ locked }) }),

  // Matrix Master: what the garment is, and how the sheet is laid out.
  matrixFields: () => request('/api/matrix/fields'),
  yarnCodes: () => request('/api/matrix/yarn-codes'),
  colorwayTags: () => request('/api/matrix/colorway-tags'),
  // What this season's hand-applied marks mean, in the team's own words —
  // the band, its star and the three highlighter colours. Nothing derives
  // these, so an empty answer is the ordinary one.
  cxl: (season) => request(`/api/matrix/cxl?season=${encodeURIComponent(season)}`),
  // `id` is the CXL row's own, not the style's.
  restoreStyle: (id) => request(`/api/matrix/cxl/${id}/restore`, { method: 'POST' }),
  markNotes: (season) =>
    request(`/api/matrix/mark-notes?season=${encodeURIComponent(season || '')}`),
  // One mark at a time; the answer is the season's whole set, because the
  // Legend and every card on the sheet read it together.
  setMarkNote: (season, mark, note) =>
    request('/api/matrix/mark-notes', {
      method: 'PUT', body: JSON.stringify({ season, mark, note }),
    }),
  // The design sheets: which yarn sits in each knit slot, per colourway.
  // Where the C1/C2/C3 markers sit on a style's photo. The whole map goes
  // at once: dragging one is a change to the arrangement, not to a field.
  setDesignMarks: (styleId, marks) =>
    request(`/api/matrix/design/${styleId}/marks`, {
      method: 'PUT', body: JSON.stringify({ marks }),
    }),
  design: (filters = {}) => {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== '' && v != null));
    return request(`/api/matrix/design?${qs}`);
  },
  markColorway: (styleId, color, mark) =>
    request(`/api/matrix/${styleId}/colorway`, {
      method: 'PATCH', body: JSON.stringify({ color, mark }),
    }),
  // `zone` is the band it lands in — there is an add button under each.
  addColorway: (styleId, color, zone = 'main') =>
    request(`/api/matrix/${styleId}/colorway`, {
      method: 'POST', body: JSON.stringify({ color, zone }),
    }),
  deleteColorway: (styleId, color) =>
    request(`/api/matrix/${styleId}/colorway?color=${encodeURIComponent(color)}`,
      { method: 'DELETE' }),
  renameColorway: (styleId, color, name) =>
    request(`/api/matrix/${styleId}/colorway`, {
      method: 'PATCH', body: JSON.stringify({ color, name }),
    }),
  highlightColorway: (styleId, color, highlight) =>
    request(`/api/matrix/${styleId}/colorway`, {
      method: 'PATCH', body: JSON.stringify({ color, highlight }),
    }),
  // NEED NEW PHOTO on one COLOUR. The first colourway's picture is the
  // garment's own, so that one is the style's flag — updateMatrix with
  // needs_photo — and this is every other colour's.
  colorwayNeedsPhoto: (styleId, color, needs_photo) =>
    request(`/api/matrix/${styleId}/colorway`, {
      method: 'PATCH', body: JSON.stringify({ color, needs_photo }),
    }),
  // How a colour is to be photographed: the Shoot Matrix's marks (shoot.js).
  shootColorway: (styleId, color, shoot) =>
    request(`/api/matrix/${styleId}/colorway`, {
      method: 'PATCH', body: JSON.stringify({ color, shoot }),
    }),
  updateMatrix: (styleId, fields) =>
    request(`/api/matrix/${styleId}`, {
      method: 'PATCH', body: JSON.stringify(fields),
    }),
  // Lock every style of a season, or open them all: { season, changed }.
  setSeasonLock: (season, locked) =>
    request('/api/matrix/season-lock', {
      method: 'POST', body: JSON.stringify({ season, locked }),
    }),
  // Styles repeated from a past season, said yes to: { approved: [ids] }.
  approveRepeats: (styleIds) =>
    request('/api/matrix/repeats/approve', {
      method: 'POST', body: JSON.stringify({ style_ids: styleIds }),
    }),
  // The whole block is sent, first to last, so the server never has to work
  // out what the screen meant by "third".
  setMatrixOrder: (styleIds, clear = false) =>
    request('/api/matrix/order', {
      method: 'POST', body: JSON.stringify({ style_ids: styleIds, clear }),
    }),

  // The same, for a sheet with a running order of its own. `sheet` is
  // 'syav' or '000av'; clearing puts that sheet back to following the
  // Matrix Master, which is where every block starts.
  // Placement: the Matrix Master's order and how many each row holds.
  setPlacement: (season, collection, styleIds, rows) =>
    request('/api/matrix/placement', {
      method: 'POST',
      body: JSON.stringify({ season, collection, style_ids: styleIds, rows }),
    }),
  setAvOrder: (sheet, styleIds, clear = false) =>
    request('/api/matrix/av-order', {
      method: 'POST',
      body: JSON.stringify({ sheet, style_ids: styleIds, clear }),
    }),

  // The Color Table: the yarn colours as a swatch board, grouped by palette.
  colorTable: () => request('/api/colors'),
  colorStyles: (colorId) => request(`/api/colors/${colorId}/styles`),
  updateYarnColor: (colorId, fields) =>
    request(`/api/colors/${colorId}`, {
      method: 'PATCH', body: JSON.stringify(fields),
    }),
  createPalette: (name) =>
    request('/api/colors/palettes', {
      method: 'POST', body: JSON.stringify({ name }),
    }),
  // The import's open questions, and the answer to one. Confirming writes an
  // alias, so the next import places that row by itself.
  colorReview: (status = 'open') =>
    request(`/api/colors/review?status=${encodeURIComponent(status)}`),
  answerReview: (itemId, payload) =>
    request(`/api/colors/review/${itemId}`, {
      method: 'POST', body: JSON.stringify(payload),
    }),

  // Changes people propose: kilos of one colour covering another's
  // shortage, and yarn swaps per colourway. Neither touches the BOM.
  colorChanges: () => request('/api/colors/changes'),
  colorChangeHistory: () => request('/api/colors/changes/history'),
  colorColorways: (colorId) => request(`/api/colors/${colorId}/colorways`),
  colorCandidates: (colorId) => request(`/api/colors/${colorId}/candidates`),
  saveColorSub: (payload) =>
    request('/api/colors/subs', { method: 'POST', body: JSON.stringify(payload) }),
  withdrawColorSub: (id) =>
    request(`/api/colors/subs/${id}`, { method: 'DELETE' }),
  saveProposal: (payload) =>
    request('/api/colors/proposals', { method: 'POST', body: JSON.stringify(payload) }),
  withdrawProposal: (id) =>
    request(`/api/colors/proposals/${id}`, { method: 'DELETE' }),

  // CSAT — the Color Sequence Adjustment Table: colours laid out freely on
  // shared pages to compare them. Positions only.
  csatPages: () => request('/api/colors/csat'),
  csatPage: (name) => request(`/api/colors/csat/${name}`),
  saveCsat: (name, payload) =>
    request(`/api/colors/csat/${name}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCsat: (name) =>
    request(`/api/colors/csat/${name}`, { method: 'DELETE' }),

  // The operator's preparation checklist, read as a grid for a whole season.
  checklistSteps: () => request('/api/checklist/steps'),
  checklist: (filters = {}) => {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== '' && v != null));
    return request(`/api/checklist?${qs}`);
  },
  setStep: (styleId, step, done, doneBy) =>
    request(`/api/checklist/${styleId}`, {
      method: 'POST',
      body: JSON.stringify({ step, done, done_by: doneBy }),
    }),

  // The printed review sheet: styles grouped by collection.
  matrix: (filters = {}) => {
    const qs = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== '' && v != null));
    return request(`/api/styles/matrix?${qs}`);
  },

  // Place a style's colourways: which band each sits in, and in what order.
  arrangeColorways: (styleId, colorways) =>
    request(`/api/matrix/${styleId}/colorways/arrange`, {
      method: 'POST', body: JSON.stringify({ colorways }),
    }),

  // One row per garment: the seasons it ran in, under whatever names.
  lookup: (q) => request(`/api/styles/lookup?q=${encodeURIComponent(q || '')}`),

  // Ask Salesforce and Shopify for a window and store what comes back.
  // Both are live calls, so this can take a while.
  fetchSales: (season, start_date, end_date) =>
    request('/api/sales/fetch', {
      method: 'POST',
      body: JSON.stringify({ season, start_date, end_date }),
    }),

  // Which sales windows have been loaded.
  salesPeriods: (season) =>
    request(`/api/sales/periods${season ? `?season=${encodeURIComponent(season)}` : ''}`),

  // Reports: prepared, submitted, then approved or sent back.
  listReports: (status) =>
    request(`/api/reports${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  createReport: (data) =>
    request('/api/reports', { method: 'POST', body: JSON.stringify(data) }),
  updateReport: (id, data) =>
    request(`/api/reports/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  setReportStatus: (id, status, extra = {}) =>
    request(`/api/reports/${id}/status`, {
      method: 'POST', body: JSON.stringify({ status, ...extra }),
    }),
  // Through request(), like everything else. It used to call fetch directly
  // and so sent no Authorization header at all — the guard on writes refused
  // it every time, for everyone, which looked like a broken button rather
  // than a missing token.
  deleteReport: (id) => request(`/api/reports/${id}`, { method: 'DELETE' }),

  // The season's release plan: the Marketing Calendar's releases with the
  // styles its sheet puts in them (routers/release_plan.py). Sync is
  // operator-only; the sheet is set on the server, not here.
  releasePlan: (season) =>
    request(`/api/release-plan?season=${encodeURIComponent(season)}`),
  // One photo for the release plan, tagged with every style in it (at least
  // one): tags is [{ style_id, colour }], the colour optional.
  uploadReleasePhoto: (season, tags, file) => {
    const form = new FormData();
    form.append('season', season);
    form.append('tags', JSON.stringify(tags));
    form.append('image', file);
    return request('/api/release-plan/photos', { method: 'POST', body: form });
  },
  // The planning board (routers/release_plan.py): releases × collections,
  // what is placed where, and the SY-AV library. Placing and removing are
  // operator-only.
  releaseBoard: (season) =>
    request(`/api/release-plan/board?season=${encodeURIComponent(season)}`),
  placeStyle: (season, release, collection, styleId, fromRelease = null) =>
    request('/api/release-plan/board/place', {
      method: 'POST',
      body: JSON.stringify({ season, release, collection, style_id: styleId, from_release: fromRelease }),
    }),
  unplaceStyle: (season, release, styleId) =>
    request('/api/release-plan/board/remove', {
      method: 'POST', body: JSON.stringify({ season, release, style_id: styleId }),
    }),
  seedBoard: (season) =>
    request('/api/release-plan/board/seed', { method: 'POST', body: JSON.stringify({ season }) }),
  // What a colour box on a release means (release_plan/legend.py); null goes
  // back to SY-AV's repeat / new.
  setColourLegend: (season, release, styleId, colour, legend) =>
    request('/api/release-plan/board/legend', {
      method: 'POST', body: JSON.stringify({ season, release, style_id: styleId, colour, legend }),
    }),
  // The double photo over a style's colours on a release, in slot 0 or 1;
  // null lets the slot fill itself again.
  pickDouble: (season, release, styleId, slot, photoUrl) =>
    request('/api/release-plan/board/double', {
      method: 'POST', body: JSON.stringify({ season, release, style_id: styleId, slot, photo_url: photoUrl }),
    }),
  // The note on a double photo slot (0, 1) over a style on a release; empty removes it.
  setHeadNote: (season, release, styleId, slot, note) =>
    request('/api/release-plan/board/head-note', {
      method: 'POST', body: JSON.stringify({ season, release, style_id: styleId, slot, note }),
    }),
  // A style's colour cells on a release, in the order they were dragged
  // into; [] goes back to SY-AV's.
  setColourOrder: (season, release, styleId, colours) =>
    request('/api/release-plan/board/order', {
      method: 'POST', body: JSON.stringify({ season, release, style_id: styleId, colours }),
    }),
  // A release printed from the board: its PRINT DATE.
  releasePrinted: (season, release) =>
    request('/api/release-plan/board/printed', { method: 'POST', body: JSON.stringify({ season, release }) }),
  // The team's note on a style in a release; an empty note removes it.
  setReleaseNote: (season, release, styleId, note) =>
    request('/api/release-plan/note', {
      method: 'PUT', body: JSON.stringify({ season, release, style_id: styleId, note }),
    }),
  syncReleasePlan: (season) =>
    request('/api/release-plan/sync', {
      method: 'POST', body: JSON.stringify({ season }),
    }),

  // The part of a photo the sheets show (components/PhotoCrop.jsx).
  photoCrop: (id, photo) =>
    request(`/api/styles/${id}/photo-crop?photo=${encodeURIComponent(photo)}`),
  cropPhoto: (id, { photo, color = null, box = null }) =>
    request(`/api/styles/${id}/photo-crop`, {
      method: 'POST', body: JSON.stringify({ photo, color, box }),
    }),
  uploadImage: (id, file) => {
    const form = new FormData();
    form.append('image', file);
    return request(`/api/styles/${id}/image`, { method: 'POST', body: form });
  },

  // One COLOUR of a garment, for the SY-AV sheet. The colour is named, not
  // numbered: saving a style deletes and re-inserts its colourway rows, so
  // an id held by the browser would be stale by the time it uploaded.
  //
  // The name goes in the QUERY, not the path. "KHAKI/BREAKER WHITE" is an
  // ordinary colourway name, and a %2F inside a path segment is normalised
  // or refused by proxies and servers long before the route sees it.
  uploadColorwayImage: (id, color, file) => {
    const form = new FormData();
    form.append('image', file);
    return request(
      `/api/styles/${id}/colorway-image?color=${encodeURIComponent(color)}`,
      { method: 'POST', body: form });
  },

  // The assistant (components/Assistant.jsx). An answer comes a line at a
  // time while it is written; `onEvent` gets each as it arrives.
  assistant: () => request('/api/assistant'),
  assistantModels: () => request('/api/assistant/models'),
  assistantGraph: (season) => request(`/api/assistant/graph?season=${encodeURIComponent(season)}`),
  assistantChat: (id) => request(`/api/assistant/chats/${id}`),
  deleteAssistantChat: (id) => request(`/api/assistant/chats/${id}`, { method: 'DELETE' }),
  saveCard: (id) => request(`/api/assistant/cards/${id}/save`, { method: 'POST' }),
  declineCard: (id) => request(`/api/assistant/cards/${id}/decline`, { method: 'POST' }),
  askAssistant: async (body, onEvent, signal) => {
    const res = await send('/api/assistant/ask',
      { method: 'POST', body: JSON.stringify(body), signal });
    const reader = res.body.getReader();
    const words = new TextDecoder();
    const whole = lineReader();
    for (;;) {
      const { done, value } = await reader.read();
      const events = whole(done ? `${words.decode()}\n` : words.decode(value, { stream: true }));
      for (const e of events) {
        onEvent(e.type === 'error' ? { ...e, message: serverText(e.message) } : e);
      }
      if (done) return;
    }
  },
};
