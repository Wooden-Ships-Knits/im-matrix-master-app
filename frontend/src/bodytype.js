/**
 * What kind of garment a style is: a cardigan, a crewneck, a V-neck.
 *
 * Not the base body, which says which earlier garment it was drawn from.
 * Paola's "body category", asked for as a filter on 28 Dec 2026: the way
 * the shop sorts its sweaters.
 *
 * Nobody has typed it, so it is read out of the STYLE NAME, which nearly
 * always says it, and out of the base body when the name does not: AVALON
 * TOP is drawn from LOBSTER CREW. The name wins, because the base body is
 * where a garment started and not what it became.
 *
 * The first six are the categories on wooden-ships.com, and vests, which
 * the shop has as a product type. A style can be two of them, as it can
 * there: a V cardigan is under both. The rest have no page on the shop and
 * are called by the word in their name. OTHER is what neither the name nor
 * the base body could say, so that nothing is ever quietly missing.
 */
export const OTHER = 'other';

const TYPES = [
  { key: 'cardigan', label: 'CARDIGANS', says: /\bCARDI(GAN)?S?\b/ },
  { key: 'crew', label: 'CREWNECKS', says: /\bCREW(\s?NECK)?S?\b/ },
  { key: 'v', label: 'V-NECKS', says: /\bV\b|\bV\s?NECK\b/ },
  { key: 't', label: 'T-NECKS & MOCK NECKS',
    says: /\bT(?!-?\s?SHIRT)\b|\bT\s?NECK\b|\bTURTLE\s?NECK\b|\bMOCK\b|\bCOWL(\s?NECK)?\b/ },
  { key: 'tee', label: 'TEES, TANKS & SHORT SLEEVES',
    says: /\bTEES?\b|\bTANKS?\b|\bHALF SLEEVES?\b|\bSHORT SLEEVES?\b|\bSLEEVELESS\b/ },
  { key: 'vest', label: 'VESTS', says: /\bVESTS?\b/ },
  { key: 'roll', label: 'ROLLNECKS', says: /\bROLL\s?NECKS?\b/ },
  { key: 'hoodie', label: 'HOODIES', says: /\bHOOD(IE|ED)?S?\b/ },
  { key: 'collar', label: 'COLLARS, POLOS & HALF ZIPS', says: /\bCOLLAR(ED)?\b|\bPOLOS?\b|\bHALF ZIP\b/ },
  // How it closes, 29 Dec 2026. A half zip is not a full one: it is above.
  { key: 'button', label: 'BUTTON', closes: true, says: /\bBUTTON(S|ED)?\b/ },
  { key: 'zip', label: 'FULL ZIP', closes: true, says: /^(?!.*\bHALF ZIP\b).*\bZIP(PERED)?\b/ },
];

/** What the filter offers, in this order. */
export const BODY_TYPES = [...TYPES.map(({ key, label }) => ({ key, label })),
  { key: OTHER, label: 'OTHER' }];

const said = (text) => {
  const t = String(text || '').toUpperCase();
  return TYPES.filter((b) => b.says.test(t));
};
const keys = (types) => types.map((b) => b.key);

/** The types of one style, never none. */
export const bodyTypesOf = (r) => {
  const named = said(r?.name);
  // BUTTON and FULL ZIP say how it closes and not what it is, so the base
  // body still answers for a name that says nothing else.
  if (named.some((b) => !b.closes)) return keys(named);
  const drawn = said(r?.based_body).filter((b) => !b.closes);
  return drawn.length + named.length ? keys([...drawn, ...named]) : [OTHER];
};

/**
 * OTHER with a word typed under it is a category of the person's own: the
 * styles with that word in their name, whatever else they are (30 Dec 2026).
 * It is ticked as `other=PONCHO`, so a page keeps one list and no second
 * answer. OTHER with nothing typed is still what no category could name.
 */
export const otherKey = (word) => (word ? `${OTHER}=${word}` : OTHER);
export const isOther = (key) => key === OTHER || String(key).startsWith(`${OTHER}=`);
export const otherWord = (kinds) => (
  (kinds || []).find(isOther) || '').slice(OTHER.length + 1);

const plain = (text) => String(text || '').toUpperCase().replace(/\s+/g, ' ').trim();

/** The styles of any of the picked types; nothing picked is all of them. */
export const bodyKept = (items, kinds) => {
  if (!kinds?.length) return items || [];
  const word = plain(otherWord(kinds));
  const asked = kinds.map((k) => (isOther(k) ? OTHER : k)).filter((k) => !word || k !== OTHER);
  return (items || []).filter((r) => (word && plain(r?.name).includes(word))
    || bodyTypesOf(r).some((k) => asked.includes(k)));
};
