import { readSession, writeSession, SESSION_EXPIRED } from './session.js';

// `blob: true` hands back the body as a Blob instead of reading it as JSON:
// a download has to carry the token like every other call (a plain link
// gets 401), so it comes through here too rather than through a fetch of
// its own.
async function request(url, { blob = false, ...options } = {}) {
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
    let code = null;
    try {
      const body = await res.json();
      msg = body.error || msg;
      code = body.code || null;
    } catch { /* keep default */ }
    // The status and the server's `code` ride along for the callers that act
    // on them rather than only showing the words: the spec editor treats 409
    // as "someone else saved", and the Salesforce upload acts on uploads_off
    // and job_running.
    const err = new Error(msg);
    err.status = res.status;
    err.code = code;
    throw err;
  }
  if (blob) return res.blob();
  // 204 has no body, and asking for one throws. Handled here so a route that
  // returns nothing cannot tempt the next caller into its own bare fetch.
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // One password for the team, or no password and read-only.
  health: () => request('/api/health'),
  login: (password) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),
  guest: () => request('/api/auth/guest', { method: 'POST' }),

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
  linkStyle: (id, styleId) =>
    request(`/api/styles/${id}/link`, {
      method: 'POST', body: JSON.stringify({ style_id: styleId }),
    }),
  unlinkStyle: (id) => request(`/api/styles/${id}/unlink`, { method: 'POST' }),
  // Copy an existing style into a season as the same garment. `id` is the
  // style being imported FROM; the copy comes back.
  importStyle: (id, data) =>
    request(`/api/styles/${id}/import`, {
      method: 'POST', body: JSON.stringify(data),
    }),
  createStyle: (data) =>
    request('/api/styles', { method: 'POST', body: JSON.stringify(data) }),
  updateStyle: (id, data) =>
    request(`/api/styles/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteStyle: (id) => request(`/api/styles/${id}`, { method: 'DELETE' }),

  // Matrix Master: what the garment is, and how the sheet is laid out.
  matrixFields: () => request('/api/matrix/fields'),
  yarnCodes: () => request('/api/matrix/yarn-codes'),
  colorwayTags: () => request('/api/matrix/colorway-tags'),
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
  updateMatrix: (styleId, fields) =>
    request(`/api/matrix/${styleId}`, {
      method: 'PATCH', body: JSON.stringify(fields),
    }),
  // The whole block is sent, first to last, so the server never has to work
  // out what the screen meant by "third".
  setMatrixOrder: (styleIds, clear = false) =>
    request('/api/matrix/order', {
      method: 'POST', body: JSON.stringify({ style_ids: styleIds, clear }),
    }),

  // The same, for one availability sheet's own running order. `sheet` is
  // 'syav' or '000av'; clearing puts that sheet back to following the
  // Matrix Master, which is where every block starts.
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

  // ---- The Salesforce upload (Browse → Salesforce upload) ----
  // Operators only: every /api/sf route answers 403 to a guest. `season` is
  // the season file's name (F27), `id` a batch folder (2026-12-04_101500).
  // Jobs answer 202 with {job}; a second one in the season is 409
  // job_running, and an upload while uploads are off is 403 uploads_off.
  sfMe: () => request('/api/sf/me'),
  sfBatches: (season) => request(`${sfRoot(season)}/batches`),
  // No id: the newest batch.
  sfBatch: (season, id) => request(`${sfRoot(season)}/batches/${id ? encodeURIComponent(id) : 'latest'}`),
  sfRows: (season, id, params) => request(`${sfBatchUrl(season, id)}/rows?${sfQuery(params)}`),
  sfValues: (season, id, params) => request(`${sfBatchUrl(season, id)}/values?${sfQuery(params)}`),
  sfKeys: (season, id, params) => request(`${sfBatchUrl(season, id)}/keys?${sfQuery(params)}`),
  sfIssues: (season, id, params) => request(`${sfBatchUrl(season, id)}/issues?${sfQuery(params)}`),
  sfSkipped: (season, id, params) => request(`${sfBatchUrl(season, id)}/skipped?${sfQuery(params)}`),
  // An xlsx of the batch, as a Blob. `name` may name a folder in the batch
  // ("Step_1/Upload Product FALL.xlsx"), so each part is encoded on its own.
  sfFile: (season, id, name) =>
    request(`${sfBatchUrl(season, id)}/files/${name.split('/').map(encodeURIComponent).join('/')}`,
      { blob: true }),
  sfEditsXlsx: (season, id) => request(`${sfBatchUrl(season, id)}/edits.xlsx`, { blob: true }),
  sfEdits: (season, id) => request(`${sfBatchUrl(season, id)}/edits`),
  sfSaveEdit: (season, id, edit) =>
    request(`${sfBatchUrl(season, id)}/edits`, { method: 'PUT', body: JSON.stringify(edit) }),
  sfRevertEdit: (season, id, editId) =>
    request(`${sfBatchUrl(season, id)}/edits/${encodeURIComponent(editId)}`, { method: 'DELETE' }),
  sfEditLog: (season, params) => request(`${sfRoot(season)}/edit-log?${sfQuery(params)}`),
  sfSelectedPreview: (season, id, keys) =>
    request(`${sfBatchUrl(season, id)}/selected-preview`, {
      method: 'POST', body: JSON.stringify({ keys }),
    }),
  sfUploadIm: (season, file) => {
    const form = new FormData();
    form.append('file', file);
    return request(`${sfRoot(season)}/im`, { method: 'POST', body: form });
  },
  sfRebuild: (season) => request(`${sfRoot(season)}/rebuild`, { method: 'POST' }),
  sfRetryDryRun: (season, id) =>
    request(`${sfBatchUrl(season, id)}/retry-dry-run`, { method: 'POST' }),
  // `confirm` is the operator's yes in the confirm dialog; the server refuses
  // an upload without it. `chosen` is the keys of part "selected" (main
  // products) or the sample groups of part "sample"; part "main" has none.
  sfUpload: (season, id, part, chosen) =>
    request(`${sfBatchUrl(season, id)}/upload`, {
      method: 'POST',
      body: JSON.stringify(part === 'selected' ? { part, keys: chosen, confirm: true }
        : part === 'sample' ? { part, collections: chosen, confirm: true } : { part, confirm: true }),
    }),
  // Release 2: the reps samples. The season's sample list in use is {list}
  // ({list: null} while there is none); a new one is checked, then a job
  // (sample_list) stores it and makes the newest batch again with it.
  sfSampleList: (season) => request(`${sfRoot(season)}/samples`),
  sfUploadSampleList: (season, file) => {
    const form = new FormData();
    form.append('file', file);
    return request(`${sfRoot(season)}/samples`, { method: 'POST', body: form });
  },
  sfSamplePreview: (season, id) => request(`${sfBatchUrl(season, id)}/sample-preview`),
  sfJob: (jobId) => request(`/api/sf/jobs/${encodeURIComponent(jobId)}`),
  sfJobs: (season) => request(`${sfRoot(season)}/jobs`),
};

function sfRoot(season) {
  return `/api/sf/${encodeURIComponent(season)}`;
}

function sfBatchUrl(season, id) {
  return `${sfRoot(season)}/batches/${encodeURIComponent(id)}`;
}

// Empty and false are left out: the server reads a missing parameter as its
// default, and "edited=false" would be one more thing to parse.
function sfQuery(params = {}) {
  return new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== '' && v != null && v !== false));
}
