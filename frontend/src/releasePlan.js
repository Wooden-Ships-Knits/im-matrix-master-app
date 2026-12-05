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

// One style's double photos, one by one, in the order they are offered over
// its colours: two people in two of its colours first (the sheet's MAUI V
// CHUNKY in BREAKER WHITE and SUN GLOW), then those with more of the
// release in them, then the latest shoot. [{photo_url, shoot, people}]
export const styleDoubles = (style, release = new Set()) => {
  const shootOrder = (code) => (code ? Number(code.slice(1)) * 2 + (code[0] === 'F' ? 1 : 0) : 0);
  return (style?.double_photos || []).map((d) => {
    const people = [{ style_id: style.style_id, name: style.name, colours: d.colours || [], here: true },
      ...(d.with || []).map((w) => ({ ...w, colours: w.colours || [], here: release.has(w.style_id) }))];
    return { photo_url: d.photo_url, shoot: d.shoot || '', people,
      own: Math.min((d.colours || []).length, 2), score: people.filter((x) => x.here).length };
  }).sort((a, b) => b.own - a.own || b.score - a.score || shootOrder(b.shoot) - shootOrder(a.shoot)
    || a.photo_url.localeCompare(b.photo_url));
};

// A style's colours in the order its cells were dragged into on a release
// (`saved`, colour names); a colour not in it — new on SY-AV since — after
// the rest, in SY-AV's order.
export const orderColours = (colors, saved) => {
  if (!saved?.length) return colors;
  const at = new Map(saved.map((name, i) => [name, i]));
  return colors.map((c, i) => ({ c, i }))
    .sort((a, b) => (at.get(a.c.name) ?? saved.length + a.i) - (at.get(b.c.name) ?? saved.length + b.i))
    .map(({ c }) => c);
};

// The list with the item at `from` taken out and put back at `to`.
export const moveItem = (list, from, to) => {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = [...list];
  const [item] = out.splice(from, 1);
  out.splice(to, 0, item);
  return out;
};
