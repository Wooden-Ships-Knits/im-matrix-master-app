/**
 * The Release Plan page's words and dates, kept out of the JSX so
 * frontend/test/releasePlan.test.mjs can run them with plain node.
 */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// '2027-01-09' is a calendar day, not a moment. Read in UTC so no time zone
// can move it to the 8th or the 10th.
const day = (iso) => new Date(`${iso}T00:00:00Z`);

// "Sat 9 Jan 2027"
export const fmtDay = (iso) => {
  const d = day(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

// "Sat 16 – Sun 17 Jan 2027"; across a month, "Sun 31 Jan – Mon 1 Feb 2027".
export const fmtRelease = (date, endDate) => {
  if (!date) return 'No date yet';
  if (!endDate) return fmtDay(date);
  const a = day(date);
  const b = day(endDate);
  const sameMonth = a.getUTCMonth() === b.getUTCMonth()
    && a.getUTCFullYear() === b.getUTCFullYear();
  const left = sameMonth
    ? `${DAYS[a.getUTCDay()]} ${a.getUTCDate()}`
    : fmtDay(date).replace(/ \d{4}$/, '');
  return `${left} – ${fmtDay(endDate)}`;
};

// When it was last synced, in the reader's own clock: "3 Dec 10:12".
export const fmtSynced = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${hh}:${mm}`;
};

// One problem from the last sync (release_plan/build.py), as a sentence.
export const problemText = (p) => {
  switch (p?.kind) {
    case 'style_not_found':
      return `INDEX row ${p.row}: no style called “${p.name}” in this season`;
    case 'release_not_a_tab':
      return `INDEX row ${p.row}: “${p.value}” (for ${p.style}) is not a tab in the sheet`;
    case 'style_ambiguous':
      return `INDEX row ${p.row}: ${p.style_ids.length} styles are called “${p.name}”; all are shown`;
    case 'date_not_in_calendar':
      return `${p.release}: the Marketing Calendar has no release on ${fmtDay(p.date)}, so it is shown on its own`;
    case 'two_calendar_releases':
      return `${p.release}: the Marketing Calendar has ${p.calendar_ids.length} releases on ${fmtDay(p.date)}; its styles went to the first`;
    case 'photos_unreachable':
      return `The colour photos could not be listed, so the last list was kept: ${p.message}`;
    case 'double_folder_unknown':
      return `Dropbox has double photos in “${p.folder}”, and no style of this season is called that`;
    default:
      return JSON.stringify(p);
  }
};

// The API sends dated releases first, in date order, and undated ones last.
export const splitByDate = (releases = []) => ({
  dated: (releases || []).filter((r) => r.date),
  undated: (releases || []).filter((r) => !r.date),
});

// A tab's date: "2 Jan", "16–17 Jan", "31 Jan–1 Feb", or "No date".
export const fmtTab = (date, endDate) => {
  if (!date) return 'No date';
  const a = day(date);
  const one = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  if (!endDate) return one(a);
  const b = day(endDate);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()}–${one(b)}`
    : `${one(a)}–${one(b)}`;
};

// The tab to open first: the next release still to come (or under way),
// else the last one, else whatever there is. `today` is 'YYYY-MM-DD'.
export const firstTab = (releases = [], today) => {
  const dated = (releases || []).filter((r) => r.date);
  const next = dated.find((r) => (r.end_date || r.date) >= today);
  return (next || dated[dated.length - 1] || (releases || [])[0])?.id ?? null;
};

// The big picture on a card: a colour that is on SY, never the sample
// colour the main photo was shot in when that colour is not sold on SY
// (ARDEN CROPPED CREW's main photo is SOFT APRICOT; its SY colour is
// BREAKER WHITE). The style's photo only when no SY colour has one.
export const cardPhoto = (style) => {
  // A photo uploaded on the release plan for this style comes first: the
  // team chose it for the release.
  if (style?.release_photo) return { url: style.release_photo, colour: null };
  const shown = (style?.colors || []).find((c) => c.photo_url);
  return shown
    ? { url: shown.photo_url, colour: shown.name }
    : { url: style?.photo_url || '', colour: null };
};

// A double photo, in words: "KATE STRIPED V COTTON in CAPRICE PINK, with
// MINI DAISY V COTTON in CHERRY PASTILLE". A colour only where the file
// name said one.
const inColours = (name, colours = []) => (colours.length
  ? `${name} in ${colours.join(' and ')}` : name);

export const doubleLabel = (styleName, photo) => {
  const others = (photo?.with || []).map((o) => inColours(o.name, o.colours));
  const me = inColours(styleName, photo?.colours);
  return others.length ? `${me}, with ${others.join(', ')}` : me;
};

// The release-plan sheet's legend, in its order, with its own fills
// (release_plan/legend.py). A colour box is one of these.
export const LEGEND = [
  { key: 'already_released', label: 'ALREADY RELEASED', fill: '#1EFF00' },
  { key: 'future_release', label: 'FUTURE RELEASE', fill: '#FFC000' },
  { key: 'same_date', label: 'SAME RELEASE DATE BUT DIFFERENT COLLECTION', fill: '#B379FF' },
  { key: 'o4', label: 'O4 STYLES/COLORS (#PCS OF POSSIBLE)', fill: '#00FDFF' },
  { key: 'repeat', label: 'REPEAT COLOR', fill: '#00B0F0' },
  { key: 'new', label: 'NEW COLOR', fill: '#FFFFFF' },
];
export const legendByKey = Object.fromEntries(LEGEND.map((l) => [l.key, l]));

// A box's legend on a release: the mark set for it in PDM (by hand, or
// copied from the sheet), else SY-AV's word — repeat colour or new.
export const boxLegend = (marks, release, styleId, colour, isNew) => {
  const mark = marks?.[`${release}|${styleId}|${colour}`];
  if (mark) return { key: mark.legend, source: mark.source };
  return { key: isNew ? 'new' : 'repeat', source: 'sy' };
};

// The sheet's own way of writing a date: "Fri, Dec 4, 26"; with the time
// of day for the board, "Fri, Dec 4, 26 · 13:48" (the reader's clock).
export const fmtSheetDate = (iso, withTime = false) => {
  if (!iso) return '';
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: '2-digit' });
  if (!withTime) return day;
  return `${day} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// The double photos to head a collection with, as the sheet puts its
// pictures of two models above the styles. Every double of the styles in
// it, once; frames of the same pair in the same colours (a burst of one
// pose) make one group, shown by its first. Groups showing the most of the
// release's own styles first (the FLAG V TEE + LOBSTER ROLL picture heads
// AM REPEAT), then the latest shoot. `styles` are the library's styles in
// the collection; `release` the ids of every style on the release.
export const headerDoubles = (styles = [], release = new Set()) => {
  const seen = new Map();
  styles.forEach((s) => (s?.double_photos || []).forEach((d) => {
    const entry = seen.get(d.photo_url) || { photo_url: d.photo_url, shoot: d.shoot || '', people: new Map() };
    entry.people.set(s.style_id, { style_id: s.style_id, name: s.name, colours: d.colours || [], here: true });
    (d.with || []).forEach((w) => {
      if (!entry.people.has(w.style_id)) {
        entry.people.set(w.style_id, { ...w, colours: w.colours || [], here: release.has(w.style_id) });
      }
    });
    seen.set(d.photo_url, entry);
  }));
  const shootOrder = (code) => (code ? Number(code.slice(1)) * 2 + (code[0] === 'F' ? 1 : 0) : 0);
  const groups = new Map();
  [...seen.values()].forEach((e) => {
    const people = [...e.people.values()].sort((a, b) => a.style_id - b.style_id);
    const key = people.map((x) => `${x.style_id}:${[...x.colours].sort().join('/')}`).join('|');
    const g = groups.get(key) || { key, people, score: people.filter((x) => x.here).length, photos: [] };
    g.photos.push({ photo_url: e.photo_url, shoot: e.shoot });
    groups.set(key, g);
  });
  const latest = (g) => Math.max(...g.photos.map((p) => shootOrder(p.shoot)));
  return [...groups.values()]
    .map((g) => ({ ...g, photos: g.photos.sort((a, b) => shootOrder(b.shoot) - shootOrder(a.shoot)
      || a.photo_url.localeCompare(b.photo_url)) }))
    .sort((a, b) => b.score - a.score || latest(b) - latest(a) || b.photos.length - a.photos.length
      || a.key.localeCompare(b.key));
};

// A collection laid out as the sheet lays it out: a double photo spans the
// columns of the styles in it, side by side under it (FLAG V TEE and
// LOBSTER ROLL under their picture), the pictures of most styles first;
// then every other style on its own column, in the board's order, with no
// picture over it — a double is two styles, so it heads two columns.
// [{ double: group | null, ids: [style id, …] }]
export const zoneBlocks = (styles = [], release = new Set()) => {
  const groups = headerDoubles(styles, release);
  const place = new Map(styles.map((s, i) => [s.style_id, i]));
  const used = new Set();
  const blocks = [];
  groups.forEach((g) => {
    const ids = g.people.map((x) => x.style_id).filter((id) => place.has(id) && !used.has(id));
    if (ids.length < 2) return;
    ids.sort((a, b) => place.get(a) - place.get(b)).forEach((id) => used.add(id));
    blocks.push({ double: g, ids });
  });
  styles.forEach((s) => {
    if (used.has(s.style_id)) return;
    used.add(s.style_id);
    blocks.push({ double: null, ids: [s.style_id] });
  });
  return blocks;
};
