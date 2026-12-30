import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronsLeft, ChevronsRight, CloudUpload, Image as ImageIcon, FlaskConical, Lock, LockOpen, Search, Camera, Shirt, Box, BadgeDollarSign, Calculator, PackageOpen, Truck, Timer, ClipboardList, ListChecks, LayoutGrid, Palette, Ruler, ShieldCheck, Sheet, SwatchBook, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import BandRight from '../components/BandRight.jsx';
import {
  cascadeChannel, channelOf, effectiveChannel, sellsOn000, sellsOnSy,
} from '../channel.js';
import { readSeason } from '../season.js';
import { readView, shortBelow, useView } from '../view.js';
import { canAddStyle, canConfirm, canEditPanel, canEditSections,
         canNameColorways, canWrite,
         cellState, readSession } from '../session.js';
import { sectionWants } from '../wants.js';
import { roundFixed } from '../format.js';
import { gradedSizes } from '../grading.js';
import { derivedSkuOf } from '../sku.js';
// ⌘Z. The form, the checks and the photo flag all record what they
// replaced — see undo.js for what a step is and how long it lives.
import { forget, record, recordOnce } from '../undo.js';
import {
  Field, TextInput, PriceInput, CheckBox, Combo, ConfirmDialog, useToast,
} from '../components/ui.jsx';
import BomSection from '../sections/BomSection.jsx';
import YarnSection from '../sections/YarnSection.jsx';
import PricingSection from '../sections/PricingSection.jsx';
import CostingSection from '../sections/CostingSection.jsx';
import CostingInput from '../sections/CostingInput.jsx';
import PackagingSection from '../sections/PackagingSection.jsx';
import SalesforceSyncSection from '../sections/SalesforceSyncSection.jsx';
import ShippingSection from '../sections/ShippingSection.jsx';
import MeasurementsSection from '../sections/MeasurementsSection.jsx';
import SimilarStyles from '../sections/SimilarStyles.jsx';
import SimilarPacking from '../sections/SimilarPacking.jsx';
import OperationsSection from '../sections/OperationsSection.jsx';
import PastSeasons from '../sections/PastSeasons.jsx';
import { BOX } from '../fixed.js';
import { dutyBasis } from '../customs.js';
import { knitSummed } from '../ops.js';
import { isTbd } from '../tbd.js';
import { applyPacking, restorePacking } from '../packing.js';
import { orderCollections, SY_TAG, WHS_TAG } from '../collections.js';
import { pagesOf, partsOf } from '../summary.js';
import StyleJump from '../sections/StyleJump.jsx';
import Wordmark from '../components/Wordmark.jsx';
import { useLeaveGuard } from '../leaveGuard.js';
import NameHistory from '../sections/NameHistory.jsx';
import EditHistory from '../sections/EditHistory.jsx';
import ChangeList from '../sections/ChangeList.jsx';

// In the order a cost is built: what the garment is, what it is made of,
// how long it takes, how it is packed and shipped — then what it all costs,
// and last the price, with the margin that cost leaves beside it.
/* Said in four places on this screen, so it is written in one. The mirror
   of the sections' own line, and worded the same way: what YOUR account
   does, not only what it does not. */
const PANEL_LOCKED = 'The style itself is the operator account\u2019s \u2014 its'
  + ' name, season, warehouse, photo and code. Yours fills in the sections.';

/* Behind the "Read only" chip on a section, for an account that fills in
   none of them. */
const SECTIONS_LOCKED = 'This part is filled in by the data entry and'
  + ' checking accounts. Yours can change everything else on the style.';
/* Behind every "Locked" chip while the style's switch is on (22 Dec 2026). */
const STYLE_LOCKED = 'This style is locked, so nothing on it can be changed'
  + ' or deleted. Turn the lock off at the top to edit it.';
/* And the one on a section's button when there is a yellow box inside. */
const WAITING = 'Something in this section is waiting for you';

const SECTIONS = [
  { key: 'measurements', label: 'Index Matrix', icon: Ruler },
  { key: 'bom', label: 'BOM', icon: Box },
  { key: 'yarn', label: 'Yarn', icon: Shirt },
  { key: 'operations', label: 'Operations', icon: Timer },
  { key: 'packaging', label: 'Pieces per Box', icon: PackageOpen },
  { key: 'shipping', label: 'Shipping', icon: Truck },
  { key: 'costing', label: 'Costing', icon: Calculator },
  { key: 'pricing', label: 'Pricing', icon: BadgeDollarSign },
  // Last, and apart from the other nine: the eight before it are what the
  // garment IS, and this is where it goes afterwards. Interface only for
  // now — see SalesforceSyncSection.
  { key: 'salesforce', label: 'Salesforce Sync', icon: CloudUpload },
];

/**
 * The sheets "Show in Matrix" can open this style on.
 *
 * The Matrix's own five, in the order its tabs sit in — see SHEETS in
 * Matrix.jsx, which is the list that decides what `?sheet=` will accept.
 * Sales Historical is not here: it is a different screen, and it asks for
 * a period as well as a season, so there is nothing to open it AT.
 */
// Why the SKU parts cannot be typed in. One sentence, one place,
// so the three fields cannot drift into saying different things.
/* The code's three typed parts, and who types each. Written out because
   they are three different answers on one line of six cells, and a reader
   who sees two boxes shut and one open deserves to be told why.

   9 Dec 2026. Until this day the whole block was shut for everyone, with
   a note saying the rights model to open it did not exist — PDM had roles
   and not per-field permissions. It has them now, for these three. */
const CODE_LOCK = {
  content: 'The content code is entered by the data entry account and'
    + ' confirmed by the checking one.',
  gauge: 'The gauge code is entered by the data entry account.',
  style_number: 'The style number is the checking account\u2019s.',
};

const MATRIX_SHEETS = [
  { key: 'master', label: 'Matrix Master' },
  { key: 'pricing', label: 'Pricing Matrix' },
  // `av` names the channel an availability sheet is of, so a style with
  // nothing on that channel can be left out of the menu: the sheet would
  // open on a style that has no row there. The other three carry every
  // style, so they have no channel and are always offered.
  { key: 'syav', label: 'SY-AV Matrix', av: 'sy' },
  { key: '000av', label: 'Rep Color', av: '000' },
  // Hidden with its tab on 23 Dec 2026.
  // { key: 'shoot', label: 'Shoot' },
  // Offered when the style has a colour above the black rule: the sheet
  // carries only those, so it would open on nothing of this style.
  { key: 'rep', label: 'Placement', rep: true },
];

// Yarn colours are named, never given a value: "YCA BREAKER WHITE - 658" says
// what to order, not what it looks like. These are the plain colour words that
// appear in the names, so a swatch can be shown for most of them. It is an
// approximation for scanning, not a colour reference — anything unrecognised
// gets a neutral chip rather than a guess.
const COLOR_WORDS = [
  ['BREAKER WHITE', '#F4F2ED'], ['PURE SNOW', '#FAFAF7'], ['ALABASTER', '#EFEAE0'],
  ['IVORY', '#F4EFE2'], ['CREAM', '#F2E8D5'], ['OATMEAL', '#DDD3C0'],
  ['ALMOND BUTTER', '#D8BD93'], ['CAMEL', '#C19A6B'], ['KHAKI', '#B3A078'],
  ['SAND', '#D9C8AC'], ['STONE', '#C8C0B4'], ['CEMENT', '#A9A69F'],
  ['FRIGID GRAY', '#A8AFB2'], ['CHARCOAL', '#43484B'], ['GRAY', '#8E9295'],
  ['GREY', '#8E9295'], ['BLACK', '#23262A'], ['WHITE', '#F6F5F1'],
  ['DARKEST INDIGO', '#232F45'], ['INDIGO', '#31456B'], ['NAVY', '#1F2D4D'],
  ['DENIM', '#4A6484'], ['MYKONOS', '#2F6FA8'], ['ALASKA NIGHT', '#2B3A4A'],
  ['TURQUOISE', '#3AA7A0'], ['TEAL', '#2F6B6B'], ['SAGE', '#9CAD92'],
  ['OLIVE', '#77794A'], ['GREEN', '#5C7A52'], ['MUSTARD', '#C8972F'],
  ['YELLOW', '#D9B23C'], ['ORANGE', '#C97A3E'], ['RUST', '#A8543A'],
  ['BURGUNDY', '#6E2B37'], ['WINE', '#6B2C3A'], ['RED', '#B0413E'],
  ['PINK WHIM', '#DCA3AE'], ['PINK', '#D79AA6'], ['PURPLE', '#6B5183'],
  ['CHOCOLATE', '#4E3A2E'], ['BROWN', '#6B5240'], ['TAN', '#B99A73'],
  ['BEIGE', '#DCCDB4'], ['NATURAL', '#E4DAC6'], ['BLUE', '#3F6390'],
];

/** Approximate swatch for a yarn colour name, or null when nothing matches. */
function swatchFor(name) {
  const n = (name || '').toUpperCase();
  for (const [word, hex] of COLOR_WORDS) {
    if (n.includes(word)) return hex;
  }
  return null;
}

/**
 * A column name as the toast should say it: "whls_line_price_usd" is what
 * the table calls it, "whls line price" is what the person changed.
 *
 * A map of sixty labels would be a second place to maintain every field
 * name in, and it would be wrong the first time a section renamed one.
 * This is only ever read out after the fact, so close is enough.
 */
const niceField = (key) => String(key || '')
  .replace(/_(usd|kg)$/, '')
  .replace(/_/g, ' ')
  .trim() || 'that';

/**
 * Whether the style card is folded down to one line.
 *
 * In this browser rather than in the address: it is how one person likes to
 * work — somebody entering eight sections of measurements wants the screen
 * for the section, somebody checking a garment wants the photograph — and
 * it is not something to send anybody in a link. Every access is guarded,
 * because storage throws in a private window, and an editor that cannot
 * remember the choice simply opens with the card showing.
 *
 * Until somebody chooses, the VIEW chooses (view.js, 10 Dec 2026): open at
 * a desk, as it always was, and folded on a tablet. The card is the
 * operator's and read-only to the account that works on the tablet, and
 * open it stood a screen and a half between that account and the first
 * box it may type in — measured, the section began 1,656px down an
 * 820px-wide screen. Told beats guessed: fold or unfold it once and that
 * is what is kept.
 */
const FOLD_KEY = 'im-master:editor-fold';

const readFold = () => {
  try {
    if (window.localStorage.getItem(FOLD_KEY) === null) return readView() === 'tablet';
    return window.localStorage.getItem(FOLD_KEY) === '1';
  } catch { return false; }
};

/* The boxes Enter walks between in Tablet View. Not the tick boxes, which
   Enter would have to skip past to reach the next figure, and not a box
   that cannot be typed in. */
const BOXES = 'input:not([type="checkbox"]):not([type="file"])'
  + ':not([disabled]):not([readonly]), select:not([disabled])';

const writeFold = (shut) => {
  try { window.localStorage.setItem(FOLD_KEY, shut ? '1' : '0'); }
  catch { /* an editor that cannot remember it still folds */ }
};

const emptyForm = (season = '') => ({
  name: '', sku_code: '', status: 'active', content_code: '', style_number: '',
  gauge_code: '', material: '', admin_pct: '', knit_minutes_dev: '',
  // The panels it is the sum of (ops.js, KNIT_PANELS).
  knit_left_sleeve_min: '', knit_right_sleeve_min: '', knit_front_min: '',
  knit_back_min: '', knit_collar_min: '',
  // The other cost inputs the Costing input card types: the PROD-line
  // minutes (S25 is costed on them), and the take-home price of a style
  // finished at home.
  knit_minutes_prod: '', finishing_home_price_idr: '',
  xs_weight_factor: 0.92, whs_channel: '', finishing_location: '',
  // Whether the style is graded up to X/L. Stored the other way round,
  // as no_xl: the Pricing Matrix prints NO X/L as a note on the card, so
  // the column is named for the note it feeds. One column, read two ways
  // — flipping it would mean rewriting the card and the IM import for the
  // sake of a tick box's wording.
  no_xl: false,
  // what the garment is — collected on the Matrix screen
  based_body: '', print_placement: '', bottom_type: '', bottom_rib: '',
  similar_style_past: '', distressed: '', sleeve_category: '',
  sleeve_length: '', length_category: '', yarn_type: '', ply: '',
  season, collection: '', sub_group: '',
  // Where the garment sits on the web store, when that is not where
  // it sits in the season. Locked shut unless the style sells on SY.
  collection_sy: '', collection_part: '',
  // The name it is sold under on the web store, when that is not
  // the one everything else matches on. Behind a tick box: the two
  // names are the same on nearly every style.
  style_name_sy: '',
  // Unticked until someone says where it sells. Both prices stay locked
  // until then, which is the point: a style with no channel has no price.
  sell_sy: false, sell_000: false,
  sizes: [],
  colorways: [],
  operations: [],
  measurements: [],
  // No construction, tension or packing: they are the same on every style
  // and are not the form's to hold (fixed.js). This is the Matrix's
  // construction — a stitch pattern — which has no sensible default: it
  // differs per style, and a wrong default reads as an answer.
  matrix_construction: '',
  composition_care: '', color_sequence: '', gauge: '',
  total_ends: '', logo_label: '', details: '',
  wholesale_price: '', retail_price: '', sy_price: '', sy_sale_price: '',
  price_000: '', sample_price: '',
  // The box a new style is given; an older one loads with its own.
  ...BOX, pcs_per_box: '',
  // As it was loaded, and what it was read off then. Neither is typed or
  // stored from here: customs.js works out what to show from the two.
  duty_category: '', duty_basis: '',
  notes: '',
});

/** Map a style returned by the API into editable form state. */
function toForm(s) {
  const f = emptyForm();
  for (const k of Object.keys(f)) {
    if (k in s && s[k] !== null && !Array.isArray(f[k])) f[k] = s[k];
  }
  // The standard box is for a style not made yet. One that was saved with
  // none has none: its freight is costed on an estimate, not on ours.
  for (const k of Object.keys(BOX)) f[k] = s[k] ?? '';
  // A total typed before there were panels: what comes back when a panel
  // typed by mistake is emptied again (ops.js, knitPatch). Never stored.
  f.knit_minutes_typed = knitSummed(f) ? '' : f.knit_minutes_dev;
  f.duty_basis = dutyBasis(f);
  f.status = s.status || 'active';
  f.sell_sy = !!s.sell_sy;
  f.sell_000 = !!s.sell_000;
  f.no_xl = !!s.no_xl;
  f.sizes = (s.sizes || []).map((x) => ({
    size: x.size, weight_kg: x.weight_kg ?? '', pcs_per_box: x.pcs_per_box ?? '',
    // The weight the yarn is costed on (the IM's PRE COMPONENT WT). The
    // finished weight above is the Matrix's; the two differ by a style's
    // buttons and trims.
    pre_wt_kg: x.pre_wt_kg ?? '',
  }));
  f.colorways = (s.colorways || []).map((cw) => ({
    name: cw.name,
    // The name this colour is STORED under, sent back with every save so
    // the server can tell a colour renamed from one removed and another
    // added (repo.py, write_style). Never edited: the box above it changes
    // `name`, and this is what it was. A colour added in this sitting has
    // null here until the save that stores it.
    was: cw.name,
    // Kept as the stored string rather than two booleans: one field cannot
    // fall out of step with itself, and the two tick boxes are read off it
    // with channelParts() wherever they are drawn.
    whs_channel: cw.whs_channel ?? '',
    // This colour's own photo, for the SY-AV sheet. Read-only here: the
    // upload route sets it and save_style carries it, so nothing the form
    // sends can change it. It is in the form only so the pane can draw it.
    photo_url: cw.photo_url ?? '',
    // Which band of the Matrix card this colour sits in. Read-only too:
    // the band is set by dragging the row on the card, and save_style
    // carries it over. Here so the BOM section can mark the sample colour.
    zone: cw.zone ?? 'main',
    // The pen on the Matrix card, and read-only for the same reason the
    // band is: it is set on that screen, and write_style puts the stored
    // one back whatever the payload says. Here because blue and red mean
    // the colour is not to be sold on SY, which is a thing the BOM
    // section's Warehouse boxes have to obey.
    mark: cw.mark ?? '',
    sub_to: cw.sub_to ?? '',
    sub_reason: cw.sub_reason ?? '',
    subbed_on: cw.subbed_on ?? '',
    bom: (cw.bom || []).map((b) => ({
      yarn: b.yarn ?? '', percent: b.percent ?? '', ends: b.ends ?? '', note: b.note ?? '',
      // The part of the garment, set on the Blueprint tab. It was left
      // out of this list until 10 Dec 2026, so a style opened again read
      // every yarn as "Whole garment" and the next Save wrote that over
      // the part that had been stored.
      component: b.component ?? '',
    })),
  }));
  f.operations = (s.operations || []).map((o) => ({
    code: o.code, name: o.name, default_minutes: o.default_minutes,
    applies_by_default: !!o.applies_by_default,
    minutes: o.minutes ?? '',
    // Not `actual_minutes`, what the operation took when it was timed: it is
    // the Time Testing page's, and the server leaves the stored figure of a
    // row WITHOUT that key.
  }));
  f.weight_actuals = s.weight_actuals || [];
  f.measurements = (s.measurements || []).map((m) => ({
    pom: m.pom, size: m.size ?? '', value_cm: m.value_cm ?? '',
  }));
  return f;
}

/** The subject of the prompt that offers to take NEED NEW PHOTO off —
 *  "The garment’s photo is", "VERDIGRIS and OATMEAL are". `null` stands
 *  for the garment's own picture, which is the first colourway's. */
function shotNames(shots) {
  const names = shots.map((c) => (c === null ? 'The garment’s photo' : c));
  const list = names.length < 2
    ? names[0]
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${list} ${names.length > 1 ? 'are' : 'is'}`;
}

export default function StyleEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();

  // Who is signed in, for what the sections may offer. Read once: signing
  // in or out remounts the whole app, so there is nothing to watch for.
  const session = readSession();
  /* The lock, asked for on 22 Dec 2026: "a switch to lock a style so
     information about that style neither can be deleted or edited". The
     database refuses every change to a locked style (migration 0055);
     here every box simply goes read only, so nobody types into a form
     that cannot be saved. {at, by} while locked, null while not. */
  const [lock, setLock] = useState(null);
  // The name ProtoTap gave the style, while it has no final one. Not part
  // of the form: a name typed over it is simply the style's name.
  const [tempName, setTempName] = useState('');
  // The same for what else it brought in as temporary: the base body, the
  // similar style, Lebar and Tinggi (repo.temporary_values).
  const [temporary, setTemporary] = useState({});
  // Began in ProtoTap: {final}, or null. Offers a way back to its form.
  const [proto, setProto] = useState(null);
  const locked = !!(id && lock);
  // Taking it off is never one press: unlocking asks first.
  const [askUnlock, setAskUnlock] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  // Who may turn it on and off: the accounts that may delete the style,
  // since that is the thing a lock is there to stop (styles.py, /lock).
  // A guest reads the style: no Save, no Discard, every box shut.
  const maySave = canWrite(session);
  const mayLock = canEditPanel(session);
  const mayEditSections = canEditSections(session) && !locked;
  // The mirror, since 9 Dec 2026. The panel is what the garment IS and it
  // is the operator's; the sections are the figures about it and they are
  // the editor's and the checker's. Every refusal that matters happens at
  // the API (auth.strip_panel and require_panel_writer) — this is so
  // nobody is handed a box that will throw their typing away.
  //
  // Except on a style that does not exist yet, since 12 Dec 2026. The
  // checking account adds one from the front door ("Add a new style to IM
  // (Database)", session.js STYLE_ADDERS) and a style is added by naming
  // it — so on /new its card is open to that account too. Once it is
  // saved there is an id, and the card is the operator's again.
  const mayEditPanel = (canEditPanel(session) || (!id && canAddStyle(session)))
    && !locked;
  // The photograph is not part of that. Its upload is a route of its own
  // and still the panel's alone (uploads.py), so an adder who picked a
  // picture would save the style and then be refused the photo.
  const mayEditPhoto = canEditPanel(session) && !locked;
  /* NONE of the SKU strip's three typed cells is the panel's, asked for
     on 9 Dec 2026. They sit on the style card but they are the book's own
     numbering rather than what the garment is:

       CONTENT   entered by the data entry account, confirmed by the
                 checking one — the sections' own pattern, on a cell that
                 is not in a section.
       GAUGE     entered by the data entry account. Not confirmed: it was
                 not asked for.
       STYLE #   the checking account alone. Not the operator's either,
                 which is why it needs a question of its own rather than
                 riding on mayEditCode.

     So the operator fills in the card and types none of the code on it. */
  const mayEditCode = mayEditSections;
  const mayEditStyleNo = canConfirm(session) && !locked;
  const [meta, setMeta] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [section, setSection] = useState('bom');
  // The colour list on the BOM — a name, a new colour, a link to a past
  // one — is the operator's as well as the section accounts' (10 Dec
  // 2026). The yarn lines under each colour are not: BomSection shuts
  // those itself when it is told `yarnsShut`.
  const mayNameColours = canNameColorways(session) && !locked;
  const bomOpen = section === 'bom' && mayNameColours;
  const [folded, setFolded] = useState(readFold);
  const fold = (shut) => { setFolded(shut); writeFold(shut); };
  // Tablet View (view.js). The stylesheet does most of it; what needs the
  // markup is the dock — the sections and Save, moved to the edge of the
  // screen a thumb reaches — and two things a keyboard on glass wants.
  const tablet = useView() === 'tablet';
  const sectionCard = useRef(null);
  /* Picking a section from the dock. The dock stays put while the page
     scrolls, so a section chosen from the foot of a long BOM would open
     wherever the last one was left. Pressing the one already open is the
     way back to its top. */
  const openSection = (key) => {
    setSection(key);
    sectionCard.current?.scrollIntoView({ block: 'start' });
  };
  /* Picking a section at the desk, from the tiles or from the strip under
     the header. The section opens below the style card, and on a laptop
     that is below the screen: the tile went dark and nothing else seemed
     to happen. So the page goes to it, unless it is already in view.
     Costing stays put, because its figures open right under the tiles. */
  const pickSection = (key) => {
    setSection(key);
    if (key === 'costing') return;
    requestAnimationFrame(() => {
      const card = sectionCard.current;
      if (!card) return;
      const { top } = card.getBoundingClientRect();
      if (top >= 0 && top < window.innerHeight * 0.45) return;
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    });
  };
  /* Whether the tiles have gone off the top. While they have, the header
     carries the garment's name and the nine sections on one thin line, so
     a long BOM never costs the way back up. */
  const tilesCard = useRef(null);
  const [tilesGone, setTilesGone] = useState(false);
  /* Enter moves on to the next box.
     A tablet's keyboard has no Tab, so without this every figure costs a
     reach up to the glass and back — eight dimensions on Packaging,
     twenty on Operations. A Combo keeps Enter for itself: it picks from
     its list, and says so by preventing the default, which is the test
     here. The last box puts the keyboard away, and that is what uncovers
     Save. */
  const nextBox = (e) => {
    if (e.key !== 'Enter' || e.defaultPrevented) return;
    if (e.target.tagName !== 'INPUT') return;
    const boxes = [...e.currentTarget.querySelectorAll(BOXES)];
    const next = boxes[boxes.indexOf(e.target) + 1];
    e.preventDefault();
    if (!next) { e.target.blur(); return; }
    next.focus();
    // What is already there is selected, so a figure being corrected is
    // typed over rather than added to.
    if (next.tagName === 'INPUT') next.select();
  };
  /* The list under a Combo needs somewhere to stand (view.js, shortBelow).
     The lowest line on show is the keyboard's top edge when it is up — the
     visual viewport, which is what shrinks on Android while the page
     behind it keeps its size — or the dock's, held upright, when it is
     not. On its side the dock is down the edge and is no floor at all. */
  const makeRoom = (el) => {
    const vv = window.visualViewport;
    let floor = vv ? vv.offsetTop + vv.height : window.innerHeight;
    const dock = document.querySelector('.dock')?.getBoundingClientRect();
    if (dock && dock.width > dock.height) floor = Math.min(floor, dock.top);
    const short = shortBelow(el.getBoundingClientRect().bottom, floor);
    if (short > 0) window.scrollBy({ top: short, behavior: 'smooth' });
  };
  /* Two things as a box takes focus. The key says what it does — "Next"
     rather than a bent arrow that promises a new line — and it is set
     here because this is when the keyboard reads it. And a Combo is given
     its room. */
  const hintNext = (e) => {
    if (e.target.tagName !== 'INPUT') return;
    e.target.enterKeyHint = 'next';
    if (e.target.closest('.combo')) makeRoom(e.target);
  };
  /* And again once the keyboard has finished arriving, which is the
     moment the room actually goes: at the tap there was still a whole
     screen under the box. */
  useEffect(() => {
    const vv = window.visualViewport;
    if (!tablet || !vv) return undefined;
    const settled = () => {
      const el = document.activeElement;
      if (el && sectionCard.current?.contains(el) && el.closest('.combo')) makeRoom(el);
    };
    vv.addEventListener('resize', settled);
    return () => vv.removeEventListener('resize', settled);
  }, [tablet]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!!id);
  useEffect(() => {
    const el = tilesCard.current;
    if (!el) { setTilesGone(false); return undefined; }
    const seen = new IntersectionObserver(([entry]) => {
      setTilesGone(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    }, { rootMargin: '-64px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [tablet, loading]);
  // Where to go once the discard is confirmed, or false when not asking.
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Whether the delete gate is open. Deleting takes eight tables with it,
  // so it is never one press.
  // Which matrix to open this style on. Six sheets read the same styles
  // and the question "show me this one" has six answers, so the button
  // asks rather than picking Matrix Master for everybody.
  const [sheetPick, setSheetPick] = useState(false);
  const sheetPickRef = useRef(null);
  const [confirmGone, setConfirmGone] = useState(false);
  // Which warehouse box or finishing option was clicked, waiting to be
  // confirmed. Asked for at the 5 Dec review: these are small targets
  // that decide which sheets a garment is on and who finishes it, and the
  // colourways cascade with the warehouse — a mis-click moved a style
  // between warehouses with nothing on screen to say it had happened.
  const [askWhs, setAskWhs] = useState(null);
  // The other seasons this garment ran in, handed up by PastSeasons so
  // the flag above and the list below read the same rows.
  const [linked, setLinked] = useState(null);
  // Which of this style's colours ran in an earlier season of the garment,
  // keyed by the colour's name here. Null until it has been asked for.
  const [cwPast, setCwPast] = useState(null);
  // Which fields somebody has already checked. Null while it is being
  // fetched, so a field does not flash "nobody has looked at this" on the
  // way to "confirmed".
  const [marks, setMarks] = useState(null);
  /* Which of the nine still have a yellow box in them (wants.js), for
     the buttons that open them: the tiles at a desk, the dock on a
     tablet. Asked for on 10 Dec 2026, so the backlog can be read off the
     nine without opening each. Worked out from the form rather than
     looked for on screen — only one section is drawn at a time. */
  const wanted = SECTIONS.map(({ key }) => key)
    .filter((key) => sectionWants(key, form, { session, marks }));
  const [deleting, setDeleting] = useState(false);
  const [costing, setCosting] = useState([]);
  // v_style_costing for this style (migration 0039): undefined while it
  // loads, null for a style not saved yet.
  const [chain, setChain] = useState(undefined);
  const [preview, setPreview] = useState('');

  // NEED NEW PHOTO on the garment's own picture — raised here and on the
  // Matrix layout. Kept out of `form` on purpose: it is written with its own
  // request the moment it is pressed, and anything in `form` counts towards
  // the unsaved-changes prompt, which a flag that is already stored must not.
  const [needsPhoto, setNeedsPhoto] = useState(false);
  // The same flag for every OTHER colour, keyed by colour name — the first
  // colourway's picture is the garment's, so its flag is the one above.
  // Out of `form` for the same reason, and keyed by name for the reason
  // pendingShots is: a save deletes and re-inserts the colourway rows, so
  // an id held here would be stale by the time it was used.
  //
  // A colour is in this map only if the server has a row for it. That is
  // what says whether it can be flagged yet: one typed in this sitting has
  // nowhere to write to until the save creates it.
  const [shotWanted, setShotWanted] = useState({});
  const readShotWanted = (st) => setShotWanted(Object.fromEntries(
    (st.colorways || []).map((cw) => [cw.name, !!cw.needs_photo])));

  const [serverImage, setServerImage] = useState(null);
  const [pendingImage, setPendingImage] = useState(null);
  // Photos picked for individual COLOURS, keyed by colour name, waiting for
  // the save. Not uploaded on pick: a colour typed in this sitting does not
  // exist on the server until the save creates it, and the upload route
  // keys on the name. Keyed by name rather than id for the same reason the
  // route is — save_style deletes and re-inserts the colourway rows, so an
  // id held here would be stale by the time it was used.
  const [pendingShots, setPendingShots] = useState({});
  // What the colourway channels were before the style was narrowed to one
  // channel, and what the narrowing set them to — see setChannel, which is
  // where this is explained. Declared here because hydrate() clears it.
  // A ref, not state: nothing is drawn from it, and it must not count
  // towards the unsaved-changes prompt.
  const cascaded = useRef(null);   // { before: {name: channel}, set: channel }
  const previewUrl = useMemo(
    () => (pendingImage ? URL.createObjectURL(pendingImage) : null), [pendingImage]);
  const fileRef = useRef(null);
  const nameRef = useRef(null);
  // What this style has been called before. Loaded beside the style and taken
  // again after every save: a save is when a rename is recorded, so the panel
  // would otherwise show the state from before the change that just happened.
  const [names, setNames] = useState([]);
  const loadNames = (styleId) => {
    if (!styleId) { setNames([]); return; }
    api.nameHistory(styleId).then(setNames).catch(() => setNames([]));
  };

  const snapshot = useRef('');
  const dirty = JSON.stringify(form) !== snapshot.current
    || !!pendingImage || Object.keys(pendingShots).length > 0;

  function readLock(s) {
    setLock(s?.locked_at ? { at: s.locked_at, by: s.locked_by } : null);
  }

  /* The switch. Locking is one press; unlocking comes here only once the
     "are you sure?" has been answered (askUnlock). A form with unsaved
     typing is not locked: what was typed could then never be saved. */
  async function switchLock(on) {
    if (on && dirty) {
      showToast('Save or discard your changes first, then lock it', 'error');
      return;
    }
    setLockBusy(true);
    try {
      const r = await api.setStyleLock(id, on);
      readLock(r);
      showToast(on ? `${form.name || 'Style'} locked`
        : `${form.name || 'Style'} can be edited again`);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLockBusy(false);
      setAskUnlock(false);
    }
  }

  function hydrate(f, image = null) {
    // A step restores a field to what it said before. After a save that is
    // a value the server no longer holds, so putting it back would dirty
    // the form again without saying so — and after loading another style
    // it belongs to the style that just left the screen.
    forget();
    setForm(f);
    snapshot.current = JSON.stringify(f);
    setServerImage(image);
    setPendingImage(null);
    setPendingShots({});
    // Whatever the channel boxes were going to put back belongs to the
    // style that has just been replaced. See setChannel.
    cascaded.current = null;
  }

  useEffect(() => {
    api.meta().then((m) => {
      setMeta(m);
      if (!id) {
        // A new style lands in the season the app is pointed at. The newest
        // season is only the fallback now — and the chosen one is checked
        // against the list, because a code remembered from months ago may
        // since have been deleted.
        const codes = (m.seasons || []).map((x) => x.code);
        const chosen = readSeason();
        const f = emptyForm(codes.includes(chosen) ? chosen
          : m.seasons.at(-1)?.code || '');
        f.sizes = m.sizes.map((size) => ({ size, weight_kg: '' })); // all sizes pre-ticked
        hydrate(f);
      }
    }).catch((e) => showToast(e.message, 'error'));
  }, []); // eslint-disable-line

  useEffect(() => {
    if (!id) { setChain(null); return undefined; }
    setLoading(true);
    // Without this, jumping style-to-style can hydrate the form with the
    // PREVIOUS style's slower response — and Save would then write that
    // style's data over this one. The guard makes a superseded response a
    // no-op instead.
    let live = true;
    api.getStyle(id)
      .then((s) => {
        if (!live) return;
        hydrate(toForm(s), s.image_path);
        readLock(s);
        setNeedsPhoto(!!s.needs_photo);
        setTempName(s.name_temporary ? s.name : '');
        setTemporary(s.temporary || {});
        setProto(s.prototap || null);
        readShotWanted(s);
        setLoading(false);
        api.costing(id).then((c) => { if (live) setCosting(c); })
          .catch(() => { if (live) setCosting([]); });
        api.costingStyle(id).then((c) => { if (live) setChain(c); })
          .catch(() => { if (live) setChain(null); });
        api.colorwayHistory(id).then((h) => { if (live) setCwPast(h); })
          .catch(() => { if (live) setCwPast({}); });
        api.fieldMarks(id).then((m) => { if (live) setMarks(m); })
          .catch(() => { if (live) setMarks([]); });
        loadNames(id);
      })
      .catch((e) => {
        if (!live) return;
        showToast(e.message, 'error');
        navigate('/browse');
      });
    return () => { live = false; };
  }, [id]); // eslint-disable-line

  /**
   * Every change to the form, from every section, comes through here — so
   * this is also where ⌘Z gets what it needs: the keys the change touched
   * and what they said before it.
   *
   * `track` false is the undo putting them back, which must not record a
   * step of its own or ⌘Z would sit there toggling one field.
   *
   * Nothing is written to the server here. Undoing a change you have not
   * saved puts the form back; undoing one you HAVE saved is not offered at
   * all, because the stack is emptied on every load and every save (see
   * hydrate) rather than quietly making the form dirty again behind a
   * figure somebody else may already have read.
   */
  const update = (patch, track = true) => {
    if (track) {
      const keys = Object.keys(patch);
      const was = {};
      for (const k of keys) was[k] = form[k];
      recordOnce(`form:${keys.join(',')}`,
        keys.length === 1 ? niceField(keys[0]) : 'the last change',
        () => update(was, false), null,
        () => update(patch, false));
    }
    setForm((f) => ({ ...f, ...patch }));
  };
  const field = (k) => (v) => update({ [k]: v });

  // While the form has unsaved changes and the costing is on screen, what
  // Costing and Pricing show is a preview of those changes: the server runs
  // the save and rolls it back (costing.preview), so the figures are the
  // ones Save would leave. Asked for a moment after typing stops, and only
  // the newest answer is drawn.
  const [liveChain, setLiveChain] = useState(null);
  const previewSeq = useRef(0);
  const costingOnScreen = section === 'costing' || section === 'pricing';
  // The input card is the Costing tab's; Pricing shows the margin it leads to.
  const costingCard = section === 'costing';
  useEffect(() => {
    if (!id || !dirty || !costingOnScreen) {
      previewSeq.current += 1;
      setLiveChain(null);
      return undefined;
    }
    const seq = ++previewSeq.current;
    const t = setTimeout(() => {
      api.costingPreview(id, form)
        .then((c) => { if (seq === previewSeq.current) setLiveChain(c); })
        .catch(() => {});   // a half-typed form can fail; the last good one stays
    }, 400);
    return () => clearTimeout(t);
  }, [form, id, dirty, costingOnScreen]); // eslint-disable-line
  const shownChain = liveChain || chain;

  /* ---- top-panel helpers ---- */

  const toggleSize = (size) => (checked) => {
    // The one form change that loses figures rather than replacing one:
    // unticking a size takes its weight and pieces per box with it. The
    // whole list goes on the stack, not the tick.
    const was = form.sizes;
    record(`the ${size} sizes`, () => update({ sizes: was }, false));
    setForm((f) => {
      const order = meta?.sizes || [];
      const sizes = checked
        ? [...f.sizes, { size, weight_kg: '', pcs_per_box: '', pre_wt_kg: '' }]
            .sort((a, b) => order.indexOf(a.size) - order.indexOf(b.size))
        : f.sizes.filter((x) => x.size !== size);
      return { ...f, sizes };
    });
  };

  // Which colourway the panel is previewing. Defaults to the first one, which
  // is the top of the BOM, and falls back to it if that colourway is renamed
  // or removed while it is selected.
  const colorNames = form.colorways.map((cw) => cw.name).filter(Boolean);
  // The dropdown is a list of colours, and nothing else. There is no
  // separate "main photo": the garment's photo IS the first colourway's,
  // which is the colour the team shoots, so picking the first colour shows
  // and sets `styles.photo_url` — the picture the Matrix card and the
  // printed sheet draw. Every other colour has its own.
  //
  // A style with no colourways yet has nowhere to put a picture by colour,
  // so it falls back to the garment's own and the select says so.
  const activeColor = colorNames.includes(preview) ? preview : (colorNames[0] || '');
  const activeCw = form.colorways.find((cw) => cw.name === activeColor);
  // Whether the colour on screen is the one the main photo is of.
  const isMainColor = !!activeColor && activeColor === colorNames[0];

  /* ---- NEED NEW PHOTO, for the picture on screen ----
   *
   * The flag follows the photo. The upload button one pane down decides
   * where a new picture goes with exactly this test — the garment's own
   * photo_url when the first colour is showing or there are no colours
   * yet, that colour's own otherwise — and the flag has to land on the
   * same row, or a style would carry two flags about one picture and they
   * would disagree.
   */
  const mainShot = !activeColor || isMainColor;
  const wantsShot = mainShot ? needsPhoto : !!shotWanted[activeColor];
  // Only once there is a row to write to. The style exists from the first
  // save; a colour typed in this sitting does not until the save creates
  // it, and asking the server to flag it would be a 404 the person cannot
  // act on.
  const canFlag = !!id && (mainShot
    || Object.prototype.hasOwnProperty.call(shotWanted, activeColor));
  const [flagging, setFlagging] = useState(false);

  /* Pictures that a save has just put a new photo on while they were still
   * flagged NEED NEW PHOTO, waiting to be asked about.
   *
   * The flag does not come off by itself. It says the photographer owes
   * this style a shot, and a file arriving is not the same as somebody
   * looking at the new picture and agreeing it is the one they wanted —
   * a placeholder, a stand-in colour, the wrong garment all arrive the
   * same way. So the save asks.
   *
   * Carries the style id rather than reading `id`, because the first save
   * of a new style sets the flag and uploads the photo before the route
   * has the id in it.
   */
  const [askClear, setAskClear] = useState(null);  // { styleId, shots: [...] }

  /** Raise or clear NEED NEW PHOTO on whichever picture is showing. */
  async function flagPhoto(on, track = true) {
    if (!canFlag || flagging) return;
    setFlagging(true);
    // Moved before the request, and put back if it fails: the button is
    // the readout, so a press that looks like nothing happened reads as a
    // broken button and gets pressed again.
    const was = wantsShot;
    const colour = activeColor;
    if (mainShot) setNeedsPhoto(on);
    else setShotWanted((m) => ({ ...m, [colour]: on }));
    try {
      if (mainShot) {
        // The style's own flag, the one the Matrix card draws — written
        // the same way the Matrix writes it, as the words rather than a
        // boolean, because that is what update_style_field reads.
        await api.updateMatrix(id, { needs_photo: on ? 'true' : 'false' });
      } else {
        await api.colorwayNeedsPhoto(id, colour, on);
      }
      if (track) {
        record(on ? 'the photo request' : 'taking the photo request off',
          () => flagPhoto(was, false), null, null,
          () => flagPhoto(on, false));
      }
    } catch (e) {
      if (mainShot) setNeedsPhoto(was);
      else setShotWanted((m) => ({ ...m, [colour]: was }));
      showToast(e.message, 'error');
    } finally {
      setFlagging(false);
    }
  }

  // Is the Style-SY box open?
  //
  // Derived from the style, plus a tick the person just made. Derived so
  // that loading ANOTHER style gets it right with no effect to keep in
  // step — a style that has a store name shows it, one that has not
  // does not. The tick only has to open a box that is empty.
  //
  // Unticking clears the name rather than hiding it. A name still stored
  // but not on screen is a name nobody can see and nobody can remove,
  // and "no different SY name" has to mean there is not one.
  const [askedSyName, setAskedSyName] = useState(false);
  const syNameOpen = !!form.style_name_sy || askedSyName;
  const toggleSyName = (on) => {
    setAskedSyName(on);
    if (!on && form.style_name_sy) update({ style_name_sy: '' });
  };
  // Both store fields are shut on a style that is not on the store at
  // all — there is no listing for a garment nobody can buy there. The
  // tick box goes with the field it opens, or it would be a tick that
  // reveals something already locked.
  //
  // Locked, never hidden: a name set before the channel was ticked off
  // is still on screen, greyed, rather than silently kept somewhere
  // nobody can see it.
  const sellsSy = !!form.sell_sy;

  const primaryColor = form.colorways[0]?.name ?? '';
  const setPrimaryColor = (name) => {
    setForm((f) => {
      const colorways = f.colorways.length
        ? f.colorways.map((cw, i) => (i === 0 ? { ...cw, name } : cw))
        : [{ name, bom: [{ yarn: '', percent: '', ends: '', note: '' }] }];
      return { ...f, colorways };
    });
  };

  /* ---- actions ---- */

  // What a save would change, on screen until it is answered: { rows, to }.
  // `to` is where to go once it has saved, for a save on the way out.
  const [askSave, setAskSave] = useState(null);
  // Counted up by each save, so the edit history is read again.
  const [savedTimes, setSavedTimes] = useState(0);

  // What the save sends, for the save itself and for the list of what it
  // would change.
  const payloadOf = (asDraft) => ({
    ...form,
    status: asDraft ? 'draft' : 'active',
  });

  /* Every save of a style on the sheets shows the exact changes first
     (29 Dec 2026 checklist: "bank-style"). The server works them out by
     running the save and taking it back, so the list is what will be stored
     and not what was typed. A new style and a draft save at once: nobody
     reads them yet. So does a save that changes nothing. */
  async function checkedSave(to = null) {
    const asDraft = form.status === 'draft';
    if (!id || asDraft || !form.name.trim()) return save(asDraft);
    setSaving(true);
    let rows;
    try {
      rows = await api.previewChanges(id, payloadOf(asDraft));
    } catch (e) {
      showToast(e.message, 'error');
      setSaving(false);
      return false;
    }
    setSaving(false);
    const photos = [...(pendingImage ? ['Photo'] : []),
      ...Object.keys(pendingShots).map((colour) => `Photo of ${colour}`)];
    rows = [...rows, ...photos.map((field) => ({ field, was: '', now: 'a new photo' }))];
    if (!rows.length) return save(asDraft);
    setAskSave({ rows, to });
    return false;
  }

  async function sayYes() {
    const { to } = askSave;
    const ok = await save(false);
    setAskSave(null);
    if (ok && to != null) leave(to);
  }

  // Returns whether it saved. Anything that acts on the result — leaving the
  // page, for one — has to know, and a failed save that still navigated would
  // lose exactly the work the prompt was protecting.
  async function save(asDraft = false) {
    if (!form.name.trim()) {
      showToast('Please enter a style name first', 'error');
      nameRef.current?.focus();
      return false;
    }
    setSaving(true);
    try {
      const payload = payloadOf(asDraft);
      const saved = id
        ? await api.updateStyle(id, payload)
        : await api.createStyle(payload);

      let image = saved.image_path;
      if (pendingImage) {
        const r = await api.uploadImage(saved.id, pendingImage);
        image = r.image_path;
      }

      // After the style is saved, so a colour added in this sitting has a
      // row to attach to. The save's own answer cannot carry these back —
      // they are written after it — so the paths are folded into the form
      // by hand rather than re-reading the style.
      const shots = Object.entries(pendingShots);
      const next = toForm(saved);
      if (shots.length) {
        const done = await Promise.all(shots.map(async ([colour, file]) => {
          const r = await api.uploadColorwayImage(saved.id, colour, file);
          return [colour, r.image_path];
        }));
        const paths = Object.fromEntries(done);
        next.colorways = next.colorways.map((cw) => (
          paths[cw.name] ? { ...cw, photo_url: paths[cw.name] } : cw));
      }
      hydrate(next, image);
      // The save answers with the stored row, so a flag raised on the Matrix
      // while this was open shows up rather than staying as it was on load.
      setNeedsPhoto(!!saved.needs_photo);
      setTempName(saved.name_temporary ? saved.name : '');
      setTemporary(saved.temporary || {});
      setProto(saved.prototap || null);
      readLock(saved);
      // And a colour added in this sitting now has a row, so it becomes
      // flaggable without a reload.
      readShotWanted(saved);
      // Which of the pictures this save uploaded is still on the
      // photographer's list. A new style is created flagged (repo.py,
      // save_style) because it has no picture of it yet, so the very
      // first save with a photo lands here.
      const stillFlagged = [
        ...(pendingImage && saved.needs_photo ? [null] : []),
        ...shots.map(([colour]) => colour).filter((colour) => (saved.colorways || [])
          .some((cw) => cw.name === colour && cw.needs_photo)),
      ];
      if (stillFlagged.length) setAskClear({ styleId: saved.id, shots: stillFlagged });
      loadNames(saved.id);
      setSavedTimes((n) => n + 1);
      api.costing(saved.id).then(setCosting).catch(() => setCosting([]));
      api.costingStyle(saved.id).then(setChain).catch(() => setChain(null));
      // Renaming a colour is what builds the trail the repeat flag walks,
      // so this is asked again rather than kept from the load.
      api.colorwayHistory(saved.id).then(setCwPast).catch(() => setCwPast({}));
      // Re-read after a save: a figure edited here no longer matches the
      // value that was confirmed, and the screen has to stop calling it
      // checked the moment the edit lands rather than on the next visit.
      api.fieldMarks(saved.id).then(setMarks).catch(() => setMarks([]));
      showToast(asDraft ? 'Draft saved' : 'Style saved');
      if (!id) navigate(`/edit/${saved.id}`, { replace: true });
      return true;
    } catch (e) {
      showToast(e.message, 'error');
      return false;
    } finally {
      setSaving(false);
    }
  }

  /** Take NEED NEW PHOTO off every picture the prompt is asking about. */
  async function clearAskedFlags() {
    const { styleId, shots } = askClear;
    setAskClear(null);
    try {
      for (const colour of shots) {
        if (colour === null) {
          // Written as the words rather than a boolean, the way the Matrix
          // writes it — see flagPhoto.
          await api.updateMatrix(styleId, { needs_photo: 'false' });
          setNeedsPhoto(false);
        } else {
          await api.colorwayNeedsPhoto(styleId, colour, false);
          setShotWanted((m) => ({ ...m, [colour]: false }));
        }
      }
    } catch (e) {
      // The flags that did clear stay cleared; the rest are still up and
      // the Mark button is there to take them off by hand.
      showToast(e.message, 'error');
    }
  }

  /* Delete the style this page is open on.
   *
   * The Matrix could already do it — from the Attributes grid and, since
   * today, by dragging a card onto the bin — but the editor is where a
   * style wrongly created is usually noticed, and from here the only way
   * out was to go and find it on another screen.
   *
   * The server counts what cascaded and the toast says so: colourways,
   * sizes, sales, Tracking Admin ticks and yarn lines all go, and afterwards
   * there is nothing left to look at.
   */
  async function removeStyle() {
    if (!id || deleting) return;
    setDeleting(true);
    try {
      const gone = await api.deleteStyle(id);
      const also = Object.entries(gone?.removed || {})
        .map(([what, n]) => `${n} ${what}`);
      setConfirmGone(false);
      // Past the unsaved-changes guard on purpose: there is no longer a
      // style for the unsaved work to belong to.
      snapshot.current = JSON.stringify(form);
      showToast(`${gone?.name || form.name} removed`
        + (also.length ? `, with ${also.join(', ')}` : ''));
      navigate(matrixHref || '/browse', { replace: true });
    } catch (e) {
      showToast(e.message, 'error');
      setDeleting(false);
    }
  }

  // The third button on the discard prompt. A draft stays a draft: leaving the
  // page is not a decision to publish it.
  async function saveAndLeave() {
    const to = confirmDiscard;
    if (await checkedSave(to)) {
      setConfirmDiscard(false);
      leave(to);
    } else setConfirmDiscard(false);
    // Not saved yet: either the changes are being asked about, which leaves
    // for `to` on a yes, or it was refused and the toast says why.
  }

  function discard() {
    if (dirty) setConfirmDiscard('/browse');
    else navigate('/browse');
  }

  // Leaving with unsaved changes asks first; confirming discards them.
  const leaveTo = (href) => setConfirmDiscard(href);
  // And the ways out this page did not write: the logo, the browser's own
  // back button, a refresh. Until 28 Dec 2026 each of them dropped the work
  // without a word.
  const leave = useLeaveGuard(dirty, setConfirmDiscard);

  // Opened in a fresh tab there is nothing behind the editor, so Back
  // falls to the front door rather than doing nothing.
  const goBack = () => {
    const to = window.history.length > 1 ? -1 : '/';
    if (dirty) leaveTo(to); else navigate(to);
  };

  // Where this style sits on the Matrix layout. Built from what is saved, not
  // what is on screen: the Matrix reads the database, so an unsaved season
  // or collection would point at a block the card is not in. A new style or
  // a draft has no card there at all.
  const saved = dirty ? JSON.parse(snapshot.current || '{}') : form;
  // One address per sheet. `sheet` is left off for Matrix Master, which is
  // the Matrix's own default — the address carries what is not the default,
  // the same rule the Matrix writes its own by.
  const matrixAt = (sheet) => (
    id && saved.status !== 'draft' && saved.season
      ? `/matrix?${new URLSearchParams(Object.entries({
        season: saved.season, collection: saved.collection, tab: 'layout',
        style: id, sheet: sheet === 'master' ? '' : sheet,
      }).filter(([, v]) => v))}`
      : null);
  // Where "Delete it" goes back to, and whether the button is offered at
  // all: a new style or a draft has no card on any sheet.
  const matrixHref = matrixAt('master');
  // Which sheets to offer. An availability sheet is only offered when some
  // colour of this style actually goes to that channel, by the same rule
  // the sheet itself puts rows on: the colour's own warehouse wins, and a
  // one-channel style lends its channel to a colour that has none. Asked of
  // what is saved, like the addresses above.
  //
  // It is the sheet's default view that is answered here. A colour with no
  // warehouse recorded counts for neither channel, as on the sheet. Held and
  // discontinued colours are not asked about: the SY sheet hides them by
  // default too, but hiding the sheet would take away the only way back to
  // them.
  const styleChannel = channelOf(saved.sell_sy, saved.sell_000);
  const sellsOnAv = (which) => (saved.colorways || []).some((cw) => {
    const channel = effectiveChannel(cw.whs_channel, styleChannel);
    return which === 'sy' ? sellsOnSy(channel) : sellsOn000(channel);
  });
  // Above the black rule, as the card draws it: a style sold only on SY
  // has no sample band on its card.
  const withReps = saved.whs_channel !== 'SY ONLY'
    && (saved.colorways || []).some((cw) => cw.zone === 'sample');
  const sheetsOffered = MATRIX_SHEETS.filter((m) => (!m.av || sellsOnAv(m.av)) && (!m.rep || withReps));

  // mousedown, not click: a press that starts outside has already decided
  // to leave, and waiting for the release puts the menu over whatever was
  // aimed at.
  useEffect(() => {
    if (!sheetPick) return undefined;
    const away = (e) => {
      if (!sheetPickRef.current?.contains(e.target)) setSheetPick(false);
    };
    const key = (e) => { if (e.key === 'Escape') setSheetPick(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [sheetPick]);

  // Unsaved work still prompts, whichever sheet was picked: the Matrix
  // reads the database, so leaving without saving would open a sheet that
  // does not have the change on it.
  const goToMatrix = (sheet) => {
    const href = matrixAt(sheet);
    setSheetPick(false);
    if (!href) return;
    if (dirty) leaveTo(href); else navigate(href);
  };

  // And where it sits on the IM Sheet (14 Dec 2026: "below Show In Matrix,
  // add a Button Show In IM Sheet"). What is saved, and the same prompt,
  // for the same reasons. A draft is offered this one: it has no card on
  // the Matrix, but the IM Sheet lists every style of the season.
  const imSheetHref = id && saved.season
    ? `/im-sheet?${new URLSearchParams({ season: saved.season, style: id })}`
    : null;
  const goToImSheet = () => {
    if (dirty) leaveTo(imSheetHref); else navigate(imSheetHref);
  };

  // And back to the ProtoTap form it began on (25 Dec 2026), for a style
  // that began there. The same prompt for unsaved work.
  const protoHref = id && proto ? `/prototap/${id}` : null;
  const goToProto = () => {
    if (dirty) leaveTo(protoHref); else navigate(protoHref);
  };

  // The style code is assembled, not typed: K58C3W709 is category, season
  // number, content, gauge, line letter, style number (schema.md §2.3). Three
  // of the six come from the season, so they are shown but not editable.
  // The order and the all-six-or-nothing rule live in sku.js now: the
  // Salesforce list builds a variant code per colour and size out of the
  // same six, and a second copy here would be a second answer to "what is
  // this garment called".
  const seasonRow = (meta?.seasons || []).find((s) => s.code === form.season);
  const derivedSku = derivedSkuOf(form, meta?.seasons || []);

  /* The content code's confirmation, read out of the same field_marks the
     Yarn section uses — section "sku" rather than "yarn". Confirmed means
     confirmed AT THIS VALUE: a code edited since no longer matches the one
     that was approved and goes back to wanting a look. */
  const contentFilled = !(form.content_code === '' || form.content_code == null);
  const contentMark = (marks || []).find(
    (m) => m.section === 'sku' && m.field === 'content_code');
  /* Only a code can be confirmed. An empty cell with a yes on it would be
     grey, and an empty cell is the one thing this strip is asking for. */
  const contentConfirmed = contentFilled && !!contentMark
    && String(contentMark.value) === String(form.content_code);
  /* And the one rule the eight sections already draw by: yellow means it
     is YOUR turn. Empty is the enterer's, filled-and-unconfirmed is the
     checker's, grey is everybody's "this has been checked". Operator and
     guest are never nagged about it — the cell is not theirs.

     10 Dec 2026: asked whether or not there is a list to pick from. It
     was drawn plain while `content_codes` was empty, because Save dropped
     a code it did not know. Save learns it now, so the cell asks. */
  const contentState = cellState(session, {
    filled: contentFilled,
    confirmed: contentConfirmed,
  });
  /* Typed in upper case, because that is how it is kept: a "c" confirmed
     and read back as "C" would be an edit nobody made. */
  const setContentCode = (v) => field('content_code')(String(v ?? '').toUpperCase());
  /* The gauge is entered and never confirmed, so it has two colours and
     not three: yellow while it is empty and yours to type, plain once it
     is in. cellState would keep it yellow for the checker for ever. */
  const gaugeBlank = form.gauge_code === '' || form.gauge_code == null;
  const gaugeState = !gaugeBlank ? 'entered' : (mayEditCode ? 'wanted' : 'empty');

  /**
   * The style's channel, and the colourways that follow it down.
   *
   * The checkboxes and the channel say the same thing, so one edit writes
   * both — otherwise a style could claim SY ONLY with 000 ticked.
   *
   * The colourways follow by cascadeChannel, which holds the rule and
   * explains it. Called with this render's `form` rather than from inside
   * the updater on purpose: it hands back a memo to keep, and a state
   * updater that writes a ref runs twice under StrictMode — the second
   * pass would see the memo already spent and hand back the UNrestored
   * list, so widening would silently do nothing in development.
   */
  const setChannel = (sy, thousand) => {
    const channel = channelOf(sy, thousand);
    const { colorways, memo } = cascadeChannel(
      form.colorways, channel, cascaded.current);
    cascaded.current = memo;
    update({
      sell_sy: sy, sell_000: thousand, whs_channel: channel, colorways,
    });
  };

  // What the dropdown says, so the prompt can quote the option rather
  // than its letters. Keyed by the stored value.
  const FINISHING_WORDS = {
    '': 'Not set',
    FAF: 'FAF \u2014 finishing at factory',
    FAH: 'FAH \u2014 finishing at home',
    BOTH: 'BOTH',
  };
  const askChannel = (which, want) => setAskWhs({ kind: which, want });
  const askFinishing = (want) => setAskWhs({ kind: 'finishing', want });
  const applyWhs = () => {
    if (!askWhs) return;
    if (askWhs.kind === 'finishing') update({ finishing_location: askWhs.want });
    else if (askWhs.kind === 'sy') setChannel(askWhs.want, form.sell_000);
    else setChannel(form.sell_sy, askWhs.want);
    setAskWhs(null);
  };
  const whsAsk = !askWhs ? null : askWhs.kind === 'finishing'
    ? {
      title: `Finishing: ${FINISHING_WORDS[askWhs.want] || askWhs.want}?`,
      message: 'Where this garment is finished. It is read off the style'
        + ' wherever the question is asked, so it is worth being sure.',
      confirmLabel: 'Yes, set it',
    }
    : {
      title: `${askWhs.want ? 'Sell' : 'Stop selling'} this style on`
        + ` ${askWhs.kind === 'sy' ? 'SY' : '000'}?`,
      // cascadeChannel is what actually moves them; this says so plainly
      // rather than leaving it to be discovered on the sheet afterwards.
      message: 'The colourways follow the style, so this changes which'
        + ' availability sheets they are on.',
      confirmLabel: askWhs.want ? 'Yes, sell it there' : 'Yes, take it off',
    };

  /* The two flags the Matrix card carries, on the editor page too.
   *
   * Asked for at the 5 Dec review: the person filling a style in could
   * not see whether it had run before or whether anything on it was
   * still undecided without going to the Matrix to look.
   *
   * REPEAT is worked out the way the card works it out — an EARLIER
   * season, not merely a linked one. A style linked only forward has
   * not run yet, so it is not a repeat of anything (SheetCard.jsx says
   * the same, off last_season). Rows arrive newest first, so the first
   * earlier one is the most recent.
   *
   * TBD is the workbook's word for undecided, read by the same test the
   * colour table and the Matrix use. The style's own name counts: a
   * style entered as "TBD SOMETHING" is exactly what Paola meant by a
   * preliminary name.
   */
  const myNumber = seasonRow?.season_number;
  const ranBefore = myNumber == null ? [] : (linked || []).filter(
    (r) => r.season_number != null && r.season_number < myNumber);
  // The seasons table runs S25, F25, S26, F26 … on consecutive numbers, so
  // an ODD gap crosses from one half of the year to the other and an even
  // gap stays in the same half. That is the whole of the arithmetic — no
  // season needs parsing, and a season added later falls in line with it.
  // ranBefore is newest first (repo.related_styles orders it that way).
  const sameHalf = ranBefore.filter(
    (r) => (myNumber - r.season_number) % 2 === 0);
  // ROLLOVER: carried straight over from the season immediately before —
  // F27 from S27, S27 from F26. A crossing season further back is not one:
  // the garment was off the line in between, which makes it a
  // re-introduction. There is at most one season one step back, so this
  // finds it rather than picking from a list.
  const rolledFrom = ranBefore.find((r) => myNumber - r.season_number === 1);
  // EXACT REPEAT is the same garment in the same half of the year — F27
  // from F26, S27 from S26 — which is the question it was always being
  // asked, even while it was answering a looser one.
  //
  // It stands down when ROLLOVER is the whole answer, so a style carried
  // over from the season before is not also called a repeat OF that same
  // season: 202 styles would have shown the one season twice under two
  // words.
  //
  // The last clause is the garment with neither. FLAG CREW CHUNKY on F26
  // ran in S25 and in nothing since: crossing, but three steps back, so no
  // rollover, and no season in its own half. It ran before, so the chip
  // names the season it ran in rather than leaving the line empty — which
  // would read as a style nobody had looked up yet. One style today.
  const repeatOf = sameHalf[0] || (rolledFrom ? null : ranBefore[0]) || null;
  const tbdNames = [
    ...(isTbd(form.name) ? ['the style name'] : []),
    ...(form.colorways || []).filter((cw) => isTbd(cw.name)).map((cw) => cw.name),
  ];

  /* Two lists, not one shared one, and each in the season's own order.
   *
   * Sharing them buried the store's names — BLOSSOM, AMERICANA — among
   * the line sheet's internal ones, which is what Paola asked to stop.
   * The store side is read off the styles rather than a table of its
   * own: a name becomes an option the moment somebody uses it.
   *
   * Both are ordered by the season's leading yarn (orderCollections),
   * so fall opens on grassy and spring on cotton, with mercer last.
   */
  // The style's warehouse and a colour's are drawn alike — same two
  // words, same two dots — and nothing on screen said which governed
  // which. Changing the style's cascades to the colours (askChannel says
  // so, but only once it has been clicked), and a colour can sit apart
  // from it. So the group states where the colours actually stand before
  // anybody clicks to find out.
  const cwEffective = form.colorways.map((cw) => effectiveChannel(
    cw.whs_channel, channelOf(form.sell_sy, form.sell_000)));
  const cwTotal = cwEffective.length;
  const cwSet = cwEffective.filter(Boolean).length;
  const cwDiffer = cwEffective.filter(
    (c) => c && c !== channelOf(form.sell_sy, form.sell_000)).length;
  const whsNote = cwTotal === 0 ? ''
    : cwDiffer > 0 ? `${cwDiffer} of ${cwTotal} colours differ`
      : cwSet === 0 ? `${cwTotal} colours, none set`
        : cwSet < cwTotal ? `${cwTotal - cwSet} of ${cwTotal} colours not set`
          : `all ${cwTotal} colours match`;

  const whsCollections = useMemo(
    () => orderCollections(
      meta?.collections_by_season?.[form.season] || meta?.collections || [],
      form.season),
    [meta, form.season]);
  // The names in use, then the rest of the season summary's pages.
  const syCollections = useMemo(
    () => [...new Set([
      ...orderCollections(
        meta?.collections_sy_by_season?.[form.season] || [], form.season),
      ...pagesOf(form.season)])],
    [meta, form.season]);
  const smaller = useMemo(
    () => partsOf(form.season, form.collection), [form.season, form.collection]);

  // Joining two colours, or breaking a name match. The reply is the whole
  // answer for the style, so the panel is filled from it rather than asked
  // again — two calls could land in the wrong order.
  const cwLink = async (colorway, otherStyleId, otherColorway, linked) => {
    if (!id) return;
    try {
      setCwPast(await api.setColorwayLink(
        id, colorway, otherStyleId, otherColorway, linked));
    } catch (e) { showToast(e.message, 'error'); }
  };

  // Confirming is its own call, not part of a save: it is a statement
  // about the figure that is already stored, and a checker who had to
  // press Save to record it could confirm something nobody else can see.
  // `section` defaults to the Yarn section, which was the only one that
  // took marks until the SKU strip's content cell joined it on 9 Dec 2026.
  // The sections pass nothing and read the same as they always did.
  const confirmField = async (field, value, track = true, section = 'yarn') => {
    if (!id) return;
    // What the mark said before, or null for "there was no mark" — which is
    // exactly what setFieldMark takes to remove one, so taking back a yes
    // and taking back a no are the same call with different arguments.
    const was = (marks || []).find(
      (m) => m.section === section && m.field === field)?.value ?? null;
    try {
      setMarks(await api.setFieldMark(id, section, field, value));
      if (track) {
        record(`the check on ${niceField(field)}`,
          () => confirmField(field, was, false, section), null, null,
          () => confirmField(field, value, false, section));
      }
    } catch (e) { showToast(e.message, 'error'); }
  };

  const sectionProps = {
    form, update, meta, costing, chain: shownChain, cwPast, cwLink,
    marks, session,
    // Read by the Index Matrix and Packaging: what is still ProtoTap's own.
    temporary,
    // Read by the BOM section alone: an account that names colours and
    // does not enter their yarn lines.
    yarnsShut: !mayEditSections,
    // Only a checker is handed the confirm, and only on a style that
    // exists. The server refuses anybody else regardless.
    onConfirm: id && !locked && canConfirm(session) ? confirmField : null,
  };
  const Body = {
    bom: BomSection, yarn: YarnSection, operations: OperationsSection,
    pricing: PricingSection, costing: CostingSection, packaging: PackagingSection,
    shipping: ShippingSection, measurements: MeasurementsSection,
    salesforce: SalesforceSyncSection,
  }[section];

  // The file waiting for the save, for whichever colour is selected.
  const pendingShot = activeColor ? pendingShots[activeColor] : null;
  const shotUrl = useMemo(
    () => (pendingShot ? URL.createObjectURL(pendingShot) : null), [pendingShot]);

  // The first colour and the garment are the same picture, so picking it
  // reads and writes styles.photo_url rather than a colourway photo. Any
  // other colour has one of its own.
  const imgSrc = (isMainColor || !activeColor)
    ? (previewUrl || serverImage)
    : (shotUrl || activeCw?.photo_url || null);
  const hasShot = (isMainColor || !activeColor)
    ? !!(previewUrl || serverImage)
    : !!(shotUrl || activeCw?.photo_url);

  return (
    <>
      {/* ---------- Header ---------- */}
      <header className="band ed-band">
        <div className="band-row">
          <Wordmark />
          {/* No Matrix link here any more — 7 Dec 2026. The band link and
              "Show in Matrix" were two doors to the same room, and the
              link was the worse one: it dropped you at whatever season
              the Matrix last had, with nothing selected. The button
              carries the style, its season and its collection, and now
              asks WHICH matrix. Home still has the cards. */}
          {/* Hidden with the rest (Home.jsx, 26 Nov 2026): this is where both
              "Add new" and a style opened from Matrix land, so it is the
              other screen she can reach. The routes are untouched.
          <Link to="/browse" className="band-link"><Search size={18} /> Browse / Edit</Link>
          <Link to="/checklist" className="band-link"><ListChecks size={18} /> Tracking Admin</Link>
          <Link to="/report" className="band-link"><ClipboardList size={18} /> Sales</Link>
          <Link to="/colors" className="band-link"><SwatchBook size={18} /> Color Table</Link>
          <Link to="/design" className="band-link"><Palette size={18} /> Design</Link> */}

          {/* Straight to another style without going back to Browse. It
              leaves through leaveTo, so unsaved work still prompts. */}
          {/* No one screen sits above the editor — it opens from Browse,
              from the Matrix and from another style — so Back is the
              browser's own back rather than a fixed destination that
              would be wrong from most of them. It leaves through
              leaveTo, so unsaved work still prompts. */}
          <button type="button" className="band-back" onClick={goBack}>
            <ArrowLeft size={17} aria-hidden="true" /> Back
          </button>

          <StyleJump onLeave={(styleId) => leaveTo(`/edit/${styleId}`)} />
          
          {/* One save, not two. The green Save chip went on 9 Dec to make
              room for undo and redo in the band.

              It keeps the style’s own status rather than deciding one:
              save(false) wrote "active" and save(true) wrote "draft", so
              leaving only the draft button would have quietly taken every
              style somebody saved off the Matrix sheets, which filter
              drafts out. A draft stays a draft, an active style stays
              active, and nothing about a garment changes because somebody
              pressed Save. */}
          {/* In Tablet View Save is in the dock, under the thumb, and
              there is still one of it. Discard stays up here on purpose:
              the button that throws the work away should not be the
              neighbour of the one that keeps it. */}
          {!tablet && maySave && (
            <button type="button" className={`btn-ghost ed-save${dirty ? ' is-due' : ''}`}
              disabled={saving || loading || locked}
              title={locked ? STYLE_LOCKED : undefined}
              onClick={() => checkedSave()}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          )}
          {maySave && (
            <button type="button" className="btn btn-dark" disabled={saving}
              onClick={discard}>
              Discard
            </button>
          )}
          {form.status === 'draft' && <span className="badge-draft">DRAFT</span>}
          {/* The lock (22 Dec 2026). Shown to everybody, so anybody can
              see a style is settled; pressed only by the accounts that may
              delete it. On: one press. Off: asks first (askUnlock). */}
          {id && !loading && (maySave || locked) && (
            <button type="button" role="switch" aria-checked={locked}
              className={`lock-switch${locked ? ' on' : ''}`}
              disabled={!mayLock || lockBusy}
              title={locked
                ? `Locked${lock?.by ? ` by ${lock.by}` : ''}`
                  + (mayLock ? '. Press to make it editable again.' : '.')
                : (mayLock ? 'Lock this style so nothing on it can be changed or deleted'
                  : 'Editable. The operator account can lock it.')}
              onClick={() => (locked ? setAskUnlock(true) : switchLock(true))}>
              {locked ? <Lock size={14} aria-hidden="true" />
                : <LockOpen size={14} aria-hidden="true" />}
              <span className="lock-switch-track" aria-hidden="true">
                <span className="lock-switch-knob" />
              </span>
              {locked ? 'Locked' : 'Editable'}
            </button>
          )}
          {/* Beside the lock: the way back to the ProtoTap form, shown
              only on a style that began in ProtoTap. */}
          {protoHref && !loading && (
            <button type="button" className="btn-ghost proto-link" onClick={goToProto}
              title={proto.final ? 'Its ProtoTap, marked Final' : 'Open its ProtoTap'}>
              <FlaskConical size={15} aria-hidden="true" /> ProtoTap
            </button>
          )}

          {/* Season and collection moved into the card, above Style:
              they are part of what the garment is, not controls that
              belong beside Save and Discard. */}
          <div className="band-meta">
            {/* <label>Sub group</label>
            <Combo value={form.sub_group} onChange={field('sub_group')}
              options={meta?.subGroups || []} placeholder="Pick or type new" /> */}
            {/* Content decides the duty category, and with it every duty and
                landed figure on the Pricing screen. */}
            {/* <label>Content</label>
            <Combo value={form.content_code} onChange={field('content_code')}
              options={meta?.contentCodes || []} placeholder="C, Y, CPE…" />
            <label>Style #</label>
            <TextInput value={form.style_number} onChange={field('style_number')}
              placeholder="709" /> */}
            {/* GAUCE (col D) — the style-code digit, not the knit detail */}
            {/* <label>Gauge code</label>
            <TextInput value={form.gauge_code} onChange={field('gauge_code')}
              placeholder="1" /> */}
          </div>

          {/* Last in the row, and ordered last whatever the row holds:
              it is the corner of the screen people look to for "who am I",
              and a control added after it must not push it inboard. */}
          <BandRight />
        </div>
        {!tablet && !loading && tilesGone && (
          <div className="ed-strip">
            <span className="ed-strip-season">{form.season || '—'}</span>
            <span className="ed-strip-name" title={form.name}>{form.name || 'New style'}</span>
            <div className="ed-strip-tabs" role="group" aria-label="Go to a section">
              {SECTIONS.map(({ key, label }) => (
                <button key={key} type="button"
                  aria-current={section === key || undefined}
                  className={`ed-strip-tab${section === key ? ' on' : ''}${wanted.includes(key) ? ' is-asking' : ''}`}
                  title={wanted.includes(key) ? WAITING : undefined}
                  onClick={() => pickSection(key)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      <main className="page page-editor">
        {loading ? <div className="spinner" aria-label="Loading style" /> : (
          <div className={`editor-layout${folded ? ' is-shut' : ''}`}>
            <div className="editor-grid">
              {/* ---------- Left: style identity ---------- */}
              <section className={`card card-pad style-panel${folded ? ' is-shut' : ''}`}>
                {/* The whole card folds to one line: the season and the
                    name, which is all you need to know you are on the
                    right garment. Everything it hides is still saved and
                    still there — this changes what is on screen, not what
                    the style is. */}
                <button type="button" className="style-fold"
                  aria-expanded={!folded}
                  title={folded
                    ? 'Show the photo, the warehouse and the rest'
                    : 'Fold this down to the season and the name'}
                  onClick={() => fold(!folded)}>
                  {folded ? <ChevronsRight size={22} strokeWidth={2.4} />
                    : <ChevronsLeft size={22} strokeWidth={2.4} />}
                </button>

                {folded ? (
                  <p className="style-strip">
                    <span className="style-strip-season">{form.season || '—'}</span>
                    {/* The name is typed here too (26 Dec 2026: "when it is
                        collapsed, make this name editable from here"), by
                        whoever types it on the open card. It is the same
                        field as the one there, so Save, undo and the
                        temporary yellow all work alike. A textarea only so
                        a long name wraps on a tablet, as it does when read;
                        a name is still one line, so Enter leaves the box. */}
                    {mayEditPanel ? (
                      <textarea ref={nameRef} value={form.name} rows={1}
                        className={`input style-strip-input${tempName
                          && form.name === tempName ? ' is-temporary-name' : ''}`}
                        aria-label="Style name" title={form.name}
                        placeholder="e.g. MAUI CHUNKY CREW COTTON"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
                        }}
                        onChange={(e) => update({
                          name: e.target.value.replace(/[\r\n]+/g, ' ').toUpperCase() })} />
                    ) : (
                      <span className="style-strip-name" title={form.name}>
                        {form.name || 'New style'}
                      </span>
                    )}
                    {/* The code, as the six cells it is made of rather
                        than one box: K58C3W795 is six answers and three of
                        them are the season's, so a single field would be
                        asking somebody to retype what the app already
                        knows. Same order and same meaning as the block on
                        the open card.

                        Content, gauge and the style number are the style's
                        own and are typed by the entering and checking
                        accounts — the two that fill the sections in. The
                        other three come from the season and are read by
                        everybody. They are what the derived SKU has always
                        been missing: no style in the book has all three, so
                        every SKU on every screen reads as a dash until they
                        are in.

                        Written through `field`, which is `update` — so
                        Save, the unsaved-work prompt and ⌘Z see them like
                        any other field. No captions: the strip is one line.

                        And no placeholder in content or gauge, asked for on
                        10 Dec 2026: "let's not put place holder there". A
                        grey C and a grey 3 were what said which cell was
                        which while it was empty — and once the empty cell
                        went yellow they read as a code somebody had typed.
                        The cell's place in the six says what it is, and its
                        tooltip does. */}
                    <span className="strip-sku">
                      <span className="strip-cell fixed" title="Category — the season's">
                        {seasonRow?.cat_code || '—'}
                      </span>
                      <span className="strip-cell fixed" title="Season number — the season's">
                        {seasonRow?.season_number ?? '—'}
                      </span>
                      {/* A box for whoever fills the sections in, list or
                          no list — 10 Dec 2026. It was a read chip while
                          `content_codes` had no rows, because `save_style`
                          wrote NULL for a code it did not know and a box
                          would have taken typing and thrown it away. Save
                          learns the code now, so the list it picks from is
                          the codes people have typed. */}
                      {mayEditCode ? (
                        <span
                          className={`strip-cell strip-mark is-${contentState}`}
                          title="Content code">
                          <Combo value={form.content_code} onChange={setContentCode}
                            options={meta?.contentCodes || []} />
                        </span>
                      ) : (
                        <span className={`strip-cell is-read strip-mark is-${contentState}`}
                          title="Content code">
                          {form.content_code || '—'}
                        </span>
                      )}
                      {/* The checker's yes, beside the cell it is about.
                          Offered only to a checker, only on a style
                          that exists — there is nothing to attach a
                          confirmation to until there is a row — and only
                          once there is a code to say yes to. Everybody
                          else sees the state in the cell's own colour and
                          is told who gave it. */}
                      {id && !locked && canConfirm(session) && contentFilled ? (
                        <button type="button"
                          className={`strip-confirm${contentConfirmed ? ' is-on' : ''}`}
                          title={contentConfirmed
                            ? `Confirmed by ${contentMark.confirmed_by}.`
                              + ' Press to take that off.'
                            : 'Confirm the content code is right'}
                          aria-label={contentConfirmed
                            ? 'Un-confirm the content code'
                            : 'Confirm the content code'}
                          onClick={() => confirmField(
                            'content_code',
                            contentConfirmed ? null : String(form.content_code ?? ''),
                            true, 'sku')}>
                          <ShieldCheck size={11} aria-hidden="true" />
                        </button>
                      ) : contentConfirmed ? (
                        <span className="strip-confirm is-done"
                          title={`Confirmed by ${contentMark.confirmed_by}`}>
                          <ShieldCheck size={11} aria-hidden="true" />
                        </span>
                      ) : null}
                      {/* Yellow while it is empty and yours to type —
                          asked for on 10 Dec 2026. */}
                      {mayEditCode ? (
                        <span className={`strip-cell strip-mark is-${gaugeState}`}
                          title="Gauge code">
                          <Combo value={form.gauge_code} onChange={field('gauge_code')}
                            options={meta?.options?.gauge || []} />
                        </span>
                      ) : (
                        <span className="strip-cell is-read" title="Gauge code">
                          {form.gauge_code || '—'}
                        </span>
                      )}
                      <span className="strip-cell fixed" title="Style letter — the season's">
                        {seasonRow?.style_letter || '—'}
                      </span>
                      {mayEditStyleNo ? (
                        <span className="strip-cell wide" title="Style number">
                          <TextInput value={form.style_number}
                            onChange={field('style_number')}
                            aria-label="Style number" placeholder="795" />
                        </span>
                      ) : (
                        <span className="strip-cell is-read wide"
                          title="Style number — the checking account types this">
                          {form.style_number || '—'}
                        </span>
                      )}
                    </span>
                    {/* A code somebody typed by hand wins over the parts
                        wherever the SKU is drawn, so it cannot be the one
                        thing this line does not say. */}
                    {form.sku_code && form.sku_code !== derivedSku && (
                      <span className="strip-sku-typed"
                        title={`Typed by hand, and it wins over the parts${
                          derivedSku ? ` — they make ${derivedSku}` : ''}`}>
                        {form.sku_code}
                      </span>
                    )}
                  </p>
                ) : (<>
                {/* The picture and the code, which identify the garment.
                    Named rather than left as "the first child": the fold
                    button is first in the card now, and a rule written
                    for whatever came first followed it there — taking the
                    dividing border with it. */}
                <div className="style-ident">
                  {/* Top of the left column, above the colour picker,
                      and read-only.

                      Paola, 5 Dec: the code fields belong to Novi, and the
                      fields an operator fills in should read as a group
                      apart from them. On the left they are out of the
                      run of boxes altogether — the code and the colour
                      tag are what identifies the garment, and the form
                      beside them is what is being filled in. The rights model
                      that would let Novi — and only Novi — type here does
                      not exist yet: PDM has roles, not per-field
                      permissions. Until it does the whole block is shut,
                      which is the safe half of the decision. The parts
                      that are derived from the season were never typeable.
                  */}
                  <div className="sku-block is-code">
                    <div className="group-label">SKU code</div>
                    <div className="sku-parts">
                      <div className="sku-part fixed">
                        <span className="sku-val">{seasonRow?.cat_code || '\u2014'}</span>
                        <span className="sku-cap">Cat</span>
                      </div>
                      <div className="sku-part fixed">
                        <span className="sku-val">{seasonRow?.season_number ?? '\u2014'}</span>
                        <span className="sku-cap">Season</span>
                      </div>
                      {/* Entered by the data entry account, confirmed by
                          the checking one — the sections' own pattern, on
                          a cell that is not in a section. The colour says
                          whose turn it is; the badge beside it is the yes.

                          Open whether or not `content_codes` has rows
                          (10 Dec 2026): Save learns a code it has not
                          seen, where it used to write NULL. */}
                      <div className={`sku-part strip-mark is-${contentState}`}>
                        <Combo value={form.content_code} onChange={setContentCode}
                          options={meta?.contentCodes || []}
                          disabled={!mayEditCode} title={CODE_LOCK.content} />
                        {id && !locked && canConfirm(session) && contentFilled ? (
                            <button type="button"
                              className={`strip-confirm${contentConfirmed ? ' is-on' : ''}`}
                              title={contentConfirmed
                                ? `Confirmed by ${contentMark.confirmed_by}.`
                                  + ' Press to take that off.'
                                : 'Confirm the content code is right'}
                              aria-label={contentConfirmed
                                ? 'Un-confirm the content code'
                                : 'Confirm the content code'}
                              onClick={() => confirmField(
                                'content_code',
                                contentConfirmed ? null : String(form.content_code ?? ''),
                                true, 'sku')}>
                              <ShieldCheck size={11} aria-hidden="true" />
                            </button>
                          ) : contentConfirmed ? (
                            <span className="strip-confirm is-done"
                              title={`Confirmed by ${contentMark.confirmed_by}`}>
                              <ShieldCheck size={11} aria-hidden="true" />
                          </span>
                        ) : null}
                        <span className="sku-cap">Content</span>
                      </div>
                      {/* The gauge, entered by the data entry account.
                          Not confirmed — only the content part is. Yellow
                          while it is empty, plain once it is in. */}
                      <div className={`sku-part strip-mark is-${gaugeState}`}>
                        <Combo value={form.gauge_code} onChange={field('gauge_code')}
                          options={meta?.options?.gauge || []}
                          disabled={!mayEditCode} title={CODE_LOCK.gauge} />
                        <span className="sku-cap">Gauge</span>
                      </div>
                      <div className="sku-part fixed">
                        <span className="sku-val">{seasonRow?.style_letter || '\u2014'}</span>
                        {/* Their word for it is Style — the style
                            letter, beside the style number. "Line" was
                            the workbook’s. */}
                        <span className="sku-cap">Style</span>
                      </div>
                      {/* The checking account's alone — not the
                          operator's either, which is why it does not ride
                          on the panel's own question. */}
                      <div className="sku-part wide">
                        <TextInput value={form.style_number} onChange={field('style_number')}
                          placeholder="795" disabled={!mayEditStyleNo}
                          title={CODE_LOCK.style_number} />
                        <span className="sku-cap">Style #</span>
                      </div>
                    </div>
                    {/* <div className="sku-result">
                      {derivedSku
                        ? <code>{form.sku_code || derivedSku}</code>
                        : <span className="muted">Pick a season, content, gauge and style number</span>}
                      {form.sku_code && derivedSku && form.sku_code !== derivedSku
                        && <span className="sku-flag">overridden — the parts make {derivedSku}</span>}
                    </div> */}
                    {/* <Field label="Override" hint="Only when the code does not follow the parts">
                      <TextInput value={form.sku_code} onChange={field('sku_code')}
                        placeholder={derivedSku || 'e.g. K58C3W795'} />
                    </Field> */}
                  </div>

                  {/* The picture, what it is a picture OF, and whether it
                      needs reshooting — one object, in that order.

                      The colour picker used to float above all this as a
                      full-width form field, drawn like Season and
                      Collection beside it and carrying no visible name. It
                      read as the colour this whole panel was about, and
                      was taken that way on first use: picking a colour was
                      expected to bring up that colour's Warehouse, since
                      every colour has one of its own. It changes a
                      picture and the yarns under it, nothing else, so it
                      now lives on the frame it changes and says what it
                      is picking. */}
                  <div className="photo-unit">
                    <div className="photo-pick">
                      <ImageIcon size={14} aria-hidden="true" />
                      <span className="photo-pick-word">Photo of</span>
                      {colorNames.length === 0
                        ? <span className="photo-pick-none">the garment</span>
                        : (
                          <select className="photo-pick-sel"
                            aria-label="Which colour’s photo to show"
                            value={activeColor}
                            onChange={(e) => setPreview(e.target.value)}>
                            {colorNames.map((n) => (
                              <option key={n} value={n}>{n}</option>
                            ))}
                          </select>
                        )}
                    </div>
                    <div className="style-photo">
                      {imgSrc ? (
                        <img src={imgSrc}
                          alt={activeColor
                            ? `${form.name || 'Style'} in ${activeColor}`
                            : (form.name || 'Style photo')} />
                      ) : (
                        <div className="placeholder">
                          <Shirt size={56} strokeWidth={1.4} />
                          {activeColor && !isMainColor
                            ? `No photo of ${activeColor} yet`
                            : 'No photo yet'}
                        </div>
                      )}
                      {/* The button says which photo it is about to replace.
                          "Change photo" on a pane that might be showing the
                          garment or one of fourteen colours is an invitation
                          to overwrite the wrong one. */}
                      {maySave && (
                        <button type="button" className="photo-btn"
                          disabled={!mayEditPhoto}
                          title={mayEditPhoto ? undefined : PANEL_LOCKED}
                          onClick={() => fileRef.current?.click()}>
                          <Camera size={16} />
                          {/* Named by the colour on screen. The first colour is
                              the garment's photo, so it says so rather than
                              pretending to be a second picture. */}
                          {' '}{hasShot ? 'Change' : 'Add'}
                          {' '}{activeColor && !isMainColor
                            ? `photo of ${activeColor}` : 'photo'}
                        </button>
                      )}
                      <input ref={fileRef} type="file" accept="image/*" hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          // The first colour and the garment are one picture,
                          // so it goes to styles.photo_url — the one the
                          // Matrix card and the printed sheet draw. Any other
                          // colour gets its own.
                          if (f && activeColor && !isMainColor) {
                            setPendingShots((was) => ({ ...was, [activeColor]: f }));
                          } else if (f) {
                            setPendingImage(f);
                          }
                          e.target.value = '';
                        }} />
                    </div>
                    {/* Above the picture it is about, and about THAT
                        picture: the garment's own when the first colour is
                        showing, that colour's otherwise — the same split the
                        upload button below makes.

                        Written the moment it is pressed, not on Save. It is
                        one flag for the photographer, the Matrix raises and
                        clears the garment's the same way, and a flag waiting
                        on a Save is a flag nobody else can see yet. */}
                    {(maySave || wantsShot) && (
                      <div className={`ed-shot${wantsShot ? ' on' : ''}`}>
                        <span className="ed-shot-text">
                          {wantsShot
                            ? <><Camera size={14} aria-hidden="true" /> NEED NEW PHOTO</>
                            : 'Needs a new photo?'}
                        </span>
                        {maySave && (
                          <button type="button" className="ed-shot-btn"
                            disabled={!mayEditPanel || !canFlag || flagging}
                            title={!mayEditPanel ? PANEL_LOCKED
                              : !canFlag
                              ? 'Save the style first — this colour has no row yet'
                              : (wantsShot
                                ? `Clear NEED NEW PHOTO on ${mainShot
                                  ? 'the garment\u2019s photo' : activeColor}`
                                : `Flag ${mainShot
                                  ? 'the garment\u2019s photo' : activeColor}`
                                  + ' for the photographer')}
                            onClick={() => flagPhoto(!wantsShot)}>
                            {wantsShot ? 'Clear' : 'Mark'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {activeCw && (
                    <ul className="cw-yarns">
                      {(activeCw.bom || []).filter((l) => l.yarn).map((l, i) => {
                        const hex = swatchFor(l.yarn);
                        return (
                          <li key={i}>
                            <span className={`cw-dot${hex ? '' : ' unknown'}`}
                              style={hex ? { background: hex } : undefined}
                              title={hex ? 'Approximate, from the name' : 'No colour matched'} />
                            <span className="cw-yarn">{l.yarn}</span>
                            <span className="cw-pct">
                              {l.percent === '' || l.percent == null
                                ? '' : `${roundFixed(l.percent, 1)}%`}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {matrixHref && (
                    <div className="ed-sheet-pick" ref={sheetPickRef}>
                      <button type="button"
                        className="btn-chip photo-matrix-link"
                        aria-expanded={sheetPick}
                        aria-haspopup="menu"
                        title="Open this style on one of the matrices"
                        onClick={() => setSheetPick((was) => !was)}>
                        <LayoutGrid size={15} /> Show in Matrix
                      </button>
                      {sheetPick && (
                        <div className="ed-sheet-menu" role="menu">
                          {sheetsOffered.map((m) => (
                            <button type="button" key={m.key} role="menuitem"
                              className="ed-sheet-go"
                              onClick={() => goToMatrix(m.key)}>
                              {m.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {imSheetHref && (
                    <button type="button" className="btn-chip photo-matrix-link"
                      title="Open this season's IM at this style"
                      onClick={goToImSheet}>
                      <Sheet size={15} /> Show in IM
                    </button>
                  )}
                  {/* Only for a style that exists: a new one has no past. */}
                  {id && <NameHistory rows={names} />}
                  {id && <EditHistory styleId={id} stamp={`${savedTimes}|${locked}`} />}
                  {/* Last on the panel, below everything the style IS, and
                      only once there is a style to remove. Worded as well
                      as drawn: a bin on its own at the foot of a column of
                      facts is a guess until it is pressed. */}
                  {/* Only the account whose job the style is. Not merely
                      disabled: a bin greyed out at the foot of a column is
                      an invitation to go looking for the way to press it,
                      and there is not one. */}
                  {id && mayEditPanel && (
                    <button type="button" className="btn-chip ed-trash"
                      onClick={() => setConfirmGone(true)}
                      title="Delete this style and everything on it">
                      <Trash2 size={15} /> Delete style
                    </button>
                  )}
                </div>

                {/* A <fieldset disabled> shuts every control inside it,
                    including ones added later — which a prop threaded
                    through a dozen fields would not. The same device the
                    sections use, pointed the other way.

                    Round the FORM only. The fold button, Show in Matrix and
                    the name history are reading and navigation, and a
                    person who may not rename a style may still want to see
                    where it sits. */}
                <fieldset className="style-form" disabled={!mayEditPanel}>
                  {!mayEditPanel && (
                    <div className={`sec-locked sec-locked-loose${locked ? ' is-style-lock' : ''}`}
                      title={locked ? STYLE_LOCKED : PANEL_LOCKED}>
                      <Lock size={12} aria-hidden="true" /> {locked ? 'Locked' : 'Read only'}
                    </div>
                  )}
                  {/* What the garment IS, before what it is called:
                      the tags that place it against earlier seasons, then
                      the season it is in, then its name.

                      The tags used to ride on the Style label's line.
                      There are two of them now — EXACT REPEAT and
                      ROLLOVER, with TBD beside them — and a row of chips
                      hanging off one field's label reads as a note about
                      that box rather than as the heading of the column
                      they actually describe. */}
                    <div className="ed-flags">
                      {/* Absent on a style whose only earlier season is
                          the one it rolled over from — ROLLOVER has
                          already said so, and in that case says it
                          better. */}
                      {(linked === null || repeatOf || !ranBefore.length) && (
                        <span className={`ed-flag${
                          linked === null ? ' is-waiting'
                            : repeatOf ? ' is-repeat' : ' is-new'}`}
                          title={linked === null
                            ? 'Looking at the seasons this garment ran in'
                            : sameHalf[0]
                              ? `Ran in ${sameHalf[0].season}, the same half`
                                + ' of the year as this one'
                              // The fallback: no season in its own half,
                              // so "most recently" is all that can be
                              // said truthfully.
                              : repeatOf
                                ? `Ran before, most recently in ${repeatOf.season}`
                                : 'No earlier season for this garment'}>
                          {linked === null ? '\u2014'
                            : repeatOf
                              ? `EXACT REPEAT \u00b7 ${repeatOf.season}`
                              : 'NEW'}
                        </span>
                      )}
                      {/* Second, because it names the nearer season and
                          the line reads oldest to newest. */}
                      {rolledFrom && (
                        <span className="ed-flag is-rollover"
                          title={`Carried over from ${rolledFrom.season},`
                            + ' the season straight before this one'}>
                          {`ROLLOVER \u00b7 ${rolledFrom.season}`}
                        </span>
                      )}
                      {tbdNames.length > 0 && (
                        <span className="ed-flag is-tbd"
                          title={`Still to decide: ${tbdNames.join(', ')}`}>
                          TBD
                        </span>
                      )}
                    </div>

                  <div className="editor-where editor-season">
                    <Field label="Season">
                      <Combo value={form.season} onChange={field('season')}
                        options={meta?.seasons.map((x) => x.code) || []}
                        placeholder="e.g. S27" />
                    </Field>
                  </div>

                  {/* The name. It is what everybody calls the garment
                      and what every other screen looks it up by; the code
                      that identifies it sits in the left column, beside
                      the photograph.

                      Plain "Style" while there is one name. The moment a
                      second one opens below it, this one needs saying
                      which warehouse it belongs to — the same pair as
                      Collection-000 / Collection-SY, read the same way.

                      The SY name is behind a tick box rather than an
                      always open field — on nearly every style the two
                      are the same, and an empty box inviting a second
                      name is an invitation to create one that then has
                      to be kept in step. The box sits UNDER the field,
                      small, where the field it opens will appear, so the
                      tick and the box it brings read as one movement
                      down the column. */}
                  <Field label={syNameOpen ? 'Style-000' : 'Style'}>
                    {/* Upper-cased as it is typed, like the colourway names and
                        the Matrix page's add-a-style box. Style names are the
                        key sales data is matched on, so one typed in lower case
                        is a second name for the same garment.

                        Nothing matches on the SY name. style_name stays the
                        key for sales, for linking a garment across seasons
                        and for the SKU. */}
                    {/* Yellow while it is still the temporary name ProtoTap gave
                        it, and until another one is typed. */}
                    <input ref={nameRef} value={form.name}
                      className={`input${tempName && form.name === tempName
                        ? ' is-temporary-name' : ''}`}
                      placeholder="e.g. MAUI CHUNKY CREW COTTON"
                      onChange={(e) => update({ name: e.target.value.toUpperCase() })} />
                    <CheckBox small className="field-switch"
                      label="Different SY name"
                      checked={syNameOpen} onChange={toggleSyName}
                      disabled={!sellsSy}
                      title={sellsSy
                        ? 'The name this style is listed under on the web'
                          + ' store, when it is not the one above'
                        : 'Not sold on SY \u2014 tick SY to set this'} />
                  </Field>


                  {syNameOpen && (
                    <Field label="Style-SY"
                      wanted={!form.style_name_sy
                        && 'Different SY name is ticked, so the store name'
                          + ' wants typing — or untick it'}>
                      <input className="input" value={form.style_name_sy}
                        placeholder={sellsSy ? 'e.g. MAUI CREW' : ''}
                        disabled={!sellsSy}
                        title={sellsSy ? undefined
                          : 'Not sold on SY \u2014 tick SY to set this'}
                        autoFocus={askedSyName && !form.style_name_sy}
                        onChange={(e) => update(
                          { style_name_sy: e.target.value.toUpperCase() })} />
                    </Field>
                  )}

                  {/* The two collections on one row, 000 on the left and
                      SY on the right, because they are the same question
                      asked of two channels and the answer is usually the
                      same. Read down the column they looked like two
                      unrelated fields with the season between them.

                      Collection-000 is the `collection` column — the line
                      sheet's filing, which is the 000 catalogue. Named for
                      the channel here so it pairs with the one beside it;
                      the column, the API and every other screen still say
                      `collection`. */}
                  <div className="editor-where">
                    <Field label="Collection-000" hint="Must be filled for salesforce purposes">
                      <Combo value={form.collection} onChange={field('collection')}
                        options={whsCollections}
                        tagOf={() => WHS_TAG}
                        placeholder="Pick or type new" />
                    </Field>
                    {/* The same garment is filed one way in the line sheet
                        and can sit somewhere else on the store. Empty means
                        nobody has said — not "the same as the one beside
                        it", which is why it is not seeded from it.

                        Shut on a style that is not sold on SY: there is no
                        store page for a garment that is not on the store.
                        Locked rather than hidden, the way the SY prices
                        are, so a name typed before the channel was ticked
                        comes straight back when it is. */}
                    <Field label="Collection-SY"
                      wanted={sellsSy && !form.collection_sy
                        && 'This style sells on SY, so it needs the'
                          + ' collection it sits in on the store'}>
                      <Combo value={form.collection_sy}
                        onChange={field('collection_sy')}
                        disabled={!sellsSy}
                        title={sellsSy
                          ? 'The collection this style sits in on the web store'
                          : 'Not sold on SY \u2014 tick SY to set this'}
                        options={syCollections}
                        tagOf={() => SY_TAG}
                        placeholder="Pick or type new" />
                    </Field>
                    {/* HALLOWEEN in FALL, SKI & SNOW in LUXE: the page of the
                        season summary it is counted on. Only where the season's
                        collection has pages inside it. */}
                    {smaller.length > 0 && (
                      <Field label="Smaller collection">
                        <Combo value={form.collection_part}
                          onChange={field('collection_part')}
                          options={smaller}
                          title="Where the season summary counts it. For two, put a comma between them."
                          placeholder="Pick one" />
                      </Field>
                    )}
                  </div>

                  {/* <Field label="Color" hint="First colorway — add more in the BOM section below">
                    <Combo value={primaryColor} onChange={setPrimaryColor}
                      options={meta?.colorNames || []} placeholder="e.g. BEAUJOLAIS" />
                  </Field> */}
                  {/* <div>
                    <div className="group-label">Sizes</div>
                    <div className="checks-row">
                      {(meta?.sizes || []).map((size) => (
                        <CheckBox key={size} label={size}
                          checked={form.sizes.some((x) => x.size === size)}
                          onChange={toggleSize(size)} />
                      ))}
                    </div>
                  </div> */}

                  <div>
                    <div className="group-label has-note">
                      Warehouse
                      {whsNote && (
                        <span className="group-note"
                          title={'Every colour has a warehouse of its own, on'
                            + ' the BOM below. Setting this one asks first,'
                            + ' then sets them all.'}>
                          {whsNote}
                        </span>
                      )}
                    </div>
                    <div className="checks-row">
                      {/* Drawn in the channel's own colour rather than as a
                          tick: red is SY and pink is 000 on every card and
                          every Matrix number, and this is where that fact is
                          set. */}
                      <CheckBox label="SY" tone="sy" checked={form.sell_sy}
                        onChange={(v) => askChannel('sy', v)} />
                      <CheckBox label="000" tone="whs" checked={form.sell_000}
                        onChange={(v) => askChannel('000', v)} />
                      {/* What the two boxes add up to, beside them rather
                          than in a field of its own below.

                          It had a label of its own, "Channel", which was
                          the last place in the app still calling this a
                          channel. With the boxes headed Warehouse, a
                          second label saying Warehouse would be the word
                          twice and anything else would be a third name
                          for one fact — so it has none, and the heading
                          covers the boxes and their sum together.

                          Read-only: it used to be a second way to set the
                          same thing, which meant the two could — and did —
                          disagree on the same garment. Derived at render
                          rather than read from the stored column, so it
                          always matches the boxes on screen. */}
                      <output
                        className={`chan-readout${
                          !form.sell_sy && !form.sell_000 ? ' is-wanted' : ''}`}
                        aria-live="polite"
                        title={!form.sell_sy && !form.sell_000
                          ? 'Nobody has said where this garment sells. The'
                            + ' colours, the sheets and the prices all follow it.'
                          : 'What the two boxes beside it add up to — the value'
                            + ' the IM and every sheet read'}>
                        {channelOf(form.sell_sy, form.sell_000) || 'Not set'}
                      </output>
                      {/* On the row with the warehouse boxes, not under
                          them. Where a garment is finished and which
                          warehouse it goes to are decided in one breath,
                          and on two rows they read as two subjects. */}
                      <label className="chan-finish">
                        <span className="chan-finish-word">Finishing</span>
                        <select className="input" value={form.finishing_location || ''}
                          onChange={(e) => askFinishing(e.target.value)}>
                          <option value="">Not set</option>
                          {/* What the letters stand for, not a gloss on
                              them: FAH is finishing AT HOME — homeworkers
                              finishing the garment — which "take home"
                              read as a perk rather than a place of work. */}
                          <option value="FAF">FAF — finishing at factory</option>
                          <option value="FAH">FAH — finishing at home</option>
                          <option value="BOTH">BOTH</option>
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* How far up the style is graded. Its own group rather
                      than a box on the Warehouse row: that row is where a
                      garment goes and how it is finished, and how big it
                      is made is a third subject.

                      The box says X/L and the column says no_xl, which is
                      the one place in this app a tick and its column mean
                      opposite things. The column is named for the note the
                      Pricing Matrix prints on the card — NO X/L — and the
                      note is the exception worth printing, while the tick
                      is the fact worth reading. Inverted here, in one
                      place, rather than in both of them.

                      It decides the sizes themselves since 14 Dec 2026:
                      "X/L only exist when the checkbox is ticked". Saving
                      it unticked takes the X/L row off the style, and
                      ticked puts one on, graded from S/M (repo.py,
                      _assign_sizes). No confirm step, because ticking it
                      again gives back what unticking took. */}
                  <div>
                    <div className="group-label">Sizes</div>
                    <div className="checks-row">
                      <CheckBox label="X/L" checked={!form.no_xl}
                        title={'Ticked: this style is made up to X/L.'
                          + ' Untick it and it stops at M/L: the X/L size is'
                          + ' taken off when you save, and the Pricing'
                          + ' Matrix card prints NO X/L.'}
                        onChange={(v) => update({ no_xl: !v })} />
                      {/* What the box adds up to, the way the warehouse
                          readout works: the sizes themselves, so nobody
                          has to know what the tick leaves out. */}
                      <output className="chan-readout" aria-live="polite"
                        title="The sizes this style is graded for">
                        {/* Read off the same list Packaging draws
                            its dimension columns from, so the two cannot
                            disagree about how many sizes there are. */}
                        {`${gradedSizes(form.no_xl)[0]} \u2013 `
                          + `${gradedSizes(form.no_xl).at(-1)}`}
                      </output>
                    </div>
                  </div>

                  <PastSeasons styleId={id ? Number(id) : null} styleName={form.name}
                    onRows={setLinked}
                    mayLink={maySave}
                    onToast={showToast}
                    onOpen={(other) => navigate(`/edit/${other}`)} />

                  <div className="price-row">
                    {/* <Field label="SY Price"><PriceInput value={form.sy_price} onChange={field('sy_price')} /></Field> */}
                    {/* <Field label="Sale Price"><PriceInput value={form.sy_sale_price} onChange={field('sy_sale_price')} /></Field> */}
                    {/* <Field label="000 Price"><PriceInput value={form.price_000} onChange={field('price_000')} /></Field> */}
                  </div>
                </fieldset>
                </>)}
              </section>

              {/* ---------- Right: section picker, and the costing input ---------- */}
              <div className="editor-side">
              {/* The tiles are the desk's way of choosing a section. In
                  Tablet View the dock does it, from the edge of the
                  screen, and two lists of the same nine would be two
                  places to look. */}
              {!tablet && (
              <section className="card card-pad" ref={tilesCard}>
                <h2 className="card-title">Select Section</h2>
                <div className="tiles" style={{ marginTop: 16 }} role="tablist" aria-label="Style sections">
                  {SECTIONS.map(({ key, label, icon: Icon }) => (
                    <button key={key} type="button" role="tab"
                      aria-selected={section === key}
                      className={`tile ${section === key ? 'active' : ''}${wanted.includes(key) ? ' is-wanted' : ''}`}
                      title={wanted.includes(key) ? WAITING : undefined}
                      onClick={() => pickSection(key)}>
                      <Icon size={30} strokeWidth={1.7} />
                      {label}
                    </button>
                  ))}
                </div>
              </section>
              )}
              {/* The few figures the cost is built from, under the tiles:
                  typed here, the breakdown in the Costing section follows. */}
              {costingCard && (
                <section className="card card-pad costing-input-card">
                  <fieldset className="sec-body" disabled={locked || !maySave}>
                    <CostingInput form={form} update={update} meta={meta} chain={shownChain}
                      live={!!liveChain} dirty={dirty} onSection={pickSection} />
                  </fieldset>
                </section>
              )}
              </div>
            </div>

            {/* ---------- Bottom: dynamic editor ---------- */}
            <section className="card card-pad section-card" ref={sectionCard}
              onKeyDown={tablet ? nextBox : undefined}
              onFocus={tablet ? hintNext : undefined}>
              {/* The BOM section opens with its own BOM | Blueprint tabs,
                  which are title-styled — a second "BOM" heading above them
                  said the same thing twice. */}
              {section !== 'bom' && (
                <h2 className="card-title">
                  {SECTIONS.find((s) => s.key === section).label}
                  {!mayEditSections && (
                    <span className={`sec-locked${locked ? ' is-style-lock' : ''}`}
                      title={locked ? STYLE_LOCKED
                        : SECTIONS_LOCKED}>
                      <Lock size={12} aria-hidden="true" /> {locked ? 'Locked' : 'Read only'}
                    </span>
                  )}
                </h2>
              )}
              {/* A <fieldset disabled> shuts every control inside it,
                  including ones added to a section later — which a prop
                  threaded through eight components would not. The server
                  drops these fields from the save as well
                  (auth.strip_sections): hiding a button is a courtesy,
                  not a control.

                  The chip goes on the heading rather than a line under
                  it, and the sentence lives in its tooltip. */}
              {/* The BOM is the one section this fieldset cannot shut
                  whole for the operator: a disabled fieldset shuts every
                  control inside it and nothing in it can be opened again,
                  and the colour names in it are the operator's to type
                  (10 Dec 2026). BomSection shuts the yarn lines with a
                  fieldset of its own. */}
              <fieldset className="sec-body" disabled={!mayEditSections && !bomOpen}>
                {section === 'bom' && locked && (
                  <div className="sec-locked sec-locked-loose is-style-lock" title={STYLE_LOCKED}>
                    <Lock size={12} aria-hidden="true" /> Locked
                  </div>
                )}
                {section === 'bom' && !mayEditSections && !locked && (
                  <div className="sec-locked sec-locked-loose"
                    title={bomOpen
                      ? 'The yarn lines are entered by the data entry and'
                        + ' checking accounts. You can name a colour, add'
                        + ' one and link it to a past one.'
                      : 'This part is filled in by the data entry and'
                        + ' checking accounts.'}>
                    <Lock size={12} aria-hidden="true" />
                    {bomOpen ? ' Yarn lines read only' : ' Read only'}
                  </div>
                )}
                <div style={{ marginTop: section === 'bom' ? 0 : 18 }}>
                  <Body {...sectionProps} />
                </div>
              </fieldset>
              {/* Every earlier style this one is like (SimilarStyles.jsx).
                  Outside the fieldset, so an account that may only read
                  can still look through the matches and open them; Use,
                  which writes the box, is only handed to one that may
                  edit. Matched on what is saved, so it waits for an id. */}
              {section === 'measurements' && id && (
                <SimilarStyles styleId={id}
                  stamp={[saved.name, saved.based_body, saved.matrix_construction].join('|')}
                  changed={['name', 'based_body', 'matrix_construction']
                    .some((k) => String(form[k] ?? '') !== String(saved[k] ?? ''))}
                  current={form.similar_style_past}
                  onUse={mayEditSections
                    ? (label) => update({ similar_style_past: label }) : null} />
              )}
              {/* The same, for the box: styles built like this one with
                  their pieces per box (SimilarPacking.jsx). Use copies them
                  into this style's sizes; nothing is saved until Save. */}
              {section === 'packaging' && id && (
                <SimilarPacking styleId={id}
                  stamp={[saved.based_body, saved.matrix_construction, saved.bottom_rib].join('|')}
                  changed={['based_body', 'matrix_construction', 'bottom_rib']
                    .some((k) => String(form[k] ?? '') !== String(saved[k] ?? ''))}
                  sizes={form.sizes}
                  onUse={mayEditSections
                    ? (pcs) => update({ sizes: applyPacking(form.sizes, pcs) }) : null}
                  onUndo={mayEditSections
                    ? (before) => update({ sizes: restorePacking(form.sizes, before) }) : null} />
              )}
            </section>
          </div>
        )}
      </main>

      {/* ---------- Tablet View: the dock ----------
          The sections and Save, fixed to the edge of the screen: along
          the bottom when the tablet is held upright, down the left side
          when it is on its side — the long edge either way, so the short
          one keeps its height for the figures (styles.css).

          The same nine in the same order as the tiles, which already
          begin with the four the data entry account works in. Save is
          last, and filled in only while there is something to save: a
          button that looks the same before and after is a button pressed
          twice to be sure. */}
      {tablet && !loading && (
        <nav className="dock" aria-label="Sections and save">
          <div className="dock-tabs" role="tablist" aria-label="Style sections">
            {SECTIONS.map(({ key, label, icon: Icon }) => (
              <button key={key} type="button" role="tab"
                aria-selected={section === key}
                className={`dock-tab${section === key ? ' on' : ''}${wanted.includes(key) ? ' is-wanted' : ''}`}
                title={wanted.includes(key) ? WAITING : undefined}
                onClick={() => openSection(key)}>
                <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
          {maySave && (
            <button type="button" className={`dock-save${dirty ? ' is-due' : ''}`}
              disabled={saving || locked}
              onClick={() => checkedSave()}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          )}
        </nav>
      )}

      <ConfirmDialog
        open={!!confirmDiscard}
        danger
        title="Leave without saving?"
        message="Everything you changed since the last save will be lost."
        confirmLabel="Discard changes"
        altLabel="Save changes"
        onAlt={saveAndLeave}
        busy={saving}
        onConfirm={() => { const to = confirmDiscard; setConfirmDiscard(false); leave(to); }}
        onCancel={() => setConfirmDiscard(false)}
      />

      {/* The exact changes, before they are saved (29 Dec 2026). */}
      {askSave && (
        <ConfirmDialog open wide
          title={`Save these changes to ${form.name}?`}
          message={askSave.rows.length === 1 ? '1 change' : `${askSave.rows.length} changes`}
          confirmLabel="Yes, save"
          cancelLabel="Go back"
          busy={saving}
          onConfirm={sayYes}
          onCancel={() => setAskSave(null)}>
          <ChangeList rows={askSave.rows} />
        </ConfirmDialog>
      )}

      {/* Warehouse and finishing both ask before they change anything.
          Nothing is written until the answer comes back, so Cancel leaves
          the boxes exactly as they were without having to put them back. */}
      <ConfirmDialog
        open={!!whsAsk}
        title={whsAsk?.title || ''}
        message={whsAsk?.message || ''}
        confirmLabel={whsAsk?.confirmLabel || 'Yes, continue'}
        cancelLabel="Leave it"
        onConfirm={applyWhs}
        onCancel={() => setAskWhs(null)}
      />

      {/* Unlocking (22 Dec 2026): "when the switch turns it back to editable
          there will be a pop up to ask if we are sure". */}
      <ConfirmDialog
        open={askUnlock}
        title={`Make ${form.name || 'this style'} editable?`}
        message={'It was locked'
          + (lock?.by ? ` by ${lock.by}` : '')
          + '. Once it is editable, anybody who can edit styles can change'
          + ' or delete its information again.'}
        confirmLabel="Yes, make it editable"
        cancelLabel="Keep it locked"
        busy={lockBusy}
        onConfirm={() => switchLock(false)}
        onCancel={() => setAskUnlock(false)}
      />

      <ConfirmDialog
        open={confirmGone}
        danger
        title={`Delete ${form.name || 'this style'}?`}
        message={'It leaves every sheet, with its colourways, sizes, sales and'
          + ' yarn lines, and is kept in CXL at the foot of the Matrix. It cannot'
          + ' be put back from there.'}
        confirmLabel="Delete it"
        cancelLabel="Keep it"
        busy={deleting}
        onConfirm={removeStyle}
        onCancel={() => setConfirmGone(false)}
      />

      <ConfirmDialog
        open={!!askClear}
        title="Photo saved"
        message={askClear
          ? `${shotNames(askClear.shots)} still flagged NEED NEW PHOTO.`
            + ' Take the flag off?'
          : ''}
        confirmLabel="Take it off"
        cancelLabel="Leave it up"
        onConfirm={clearAskedFlags}
        onCancel={() => setAskClear(null)}
      />
    </>
  );
}
