/**
 * Who is using the app, for as long as the browser remembers.
 *
 * The token is opaque here: it is signed by the server with the password, so
 * the page cannot mint one and cannot read anything out of it that the server
 * did not put there. The role is kept alongside only so the UI knows what to
 * show — every actual refusal happens at the API.
 *
 * Which is the point: hiding a button is a courtesy, not a control. A guest
 * who finds the Matrix screen anyway gets a 403 from the server rather than a
 * silent failure.
 */
const KEY = 'im-master:session';

/**
 * Fired when the server rejects the token we are holding.
 *
 * The session is read once when the app mounts, so a tab left open past the
 * expiry goes on showing the operator's screens while every write comes back
 * 401 — which reads as "the delete button is broken", not "sign in again".
 * This is how the app finds out it has been signed out.
 */
export const SESSION_EXPIRED = 'im-master:session-expired';

export const readSession = () => {
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed?.token || !parsed?.role) return null;
    // username rides along for the screens that show who is signed in.
    // A guest has none; the server sends an empty string.
    // Expired sessions are dropped here so the app asks again rather than
    // sending a token every call just to be told it is stale.
    if (parsed.expires && parsed.expires * 1000 < Date.now()) return null;
    return parsed;
  } catch { return null; }
};

export const writeSession = (session) => {
  try {
    if (session) window.localStorage.setItem(KEY, JSON.stringify(session));
    else window.localStorage.removeItem(KEY);
  } catch { /* a session that cannot be remembered still works for this tab */ }
};

/**
 * What each role may do, mirroring backend/app/auth.py.
 *
 * Mirrored, not authoritative. Every refusal that matters happens at the
 * API; these decide what the screen offers, so nobody is handed a box that
 * will throw their typing away with a 403. The two lists have to be kept in
 * step and frontend/test/sheet.test.mjs fails if they drift.
 *
 * 'superadmin' is in every one of them, since 12 Dec 2026: "super admin
 * that has access to all. so it's like the role before we apply to this
 * role thing." It has no rule of its own — nothing below asks whether the
 * account IS the superadmin, only whether it is in the list — so it is
 * all three jobs by being named in all of them, and a list added later
 * that leaves it out is the one place it would be shut out.
 */
export const WRITERS = ['operator', 'editor', 'checker', 'superadmin'];
// Operator is not here. Filling the editor's sections in is the entering
// and checking job; operator does everything else.
export const SECTION_WRITERS = ['editor', 'checker', 'superadmin'];
export const CONFIRMERS = ['checker', 'superadmin'];
// And the mirror, since 9 Dec 2026: the style PANEL is the operator's.
// What the garment IS — its name, its season, its collections, its
// warehouse, its sizes, its photograph, its code, the seasons it is linked
// to, and whether it exists at all. Editor and checker fill the sections
// in and read the rest.
export const PANEL_WRITERS = ['operator', 'superadmin'];
// And arranging the MATRIX sheets, since 10 Dec 2026: the cards' order,
// the pens and highlighters, the colourway bands, the notes in the
// legend, the availability columns. Everybody READS the sheets — an
// editor filling in a style's figures has to find it on one first.
//
// Its own list rather than PANEL_WRITERS reused: the style card is one
// job and arranging the book is another, and they happen to agree today.
export const MATRIX_WRITERS = ['operator', 'superadmin'];
// And the release plan, since 10 Dec 2026: its dates, its notes, its
// board and the photographs on it. Everybody reads it — when a garment
// goes out is what the rest of the work is timed against.
export const PLAN_WRITERS = ['operator', 'superadmin'];
// And ADDING a style from the front door, since 12 Dec 2026: the "Add a
// new style to IM (Database)" button on the home bar. "only Checker and
// superadmin can click that for now."
//
// Beside PANEL_WRITERS, not instead of it — the operator still makes a
// style by adding a card on the Matrix. This list is who gets the button
// and an open style card on the page it leads to.
export const STYLE_ADDERS = ['checker', 'superadmin'];
// And TYPING INTO THE IM SHEET, since 14 Dec 2026: "i expect they can
// input data from here but only by the Super admin role that is able to
// do that." One account, and a list like the others — the sheet reaches
// every section of every style from one screen, so it is the account that
// is already every job. Everybody still reads the sheet.
export const SHEET_WRITERS = ['superadmin'];
// And CHANGING THE PARAMETERS, the constants a season is costed with
// (pages/Parameter.jsx). One figure there moves every style in the season.
// Everybody still reads them.
export const PARAMETER_WRITERS = ['superadmin'];

// And WHICH sections, since 10 Dec 2026: "Editor dont have to input
// anything in Shipping, Costing, Pricing, Salesforce Sync, Pacakging. so
// make it disable and view only." The data entry account fills in the
// four that say what the garment is made of and how long it takes, and
// reads the other five. The checking account is not narrowed: it was not
// asked for, and somebody still has to be able to type a price.
//
// One part of Packaging is that account's too: the dimensions and the S/M
// weight, which moved there from the Index Matrix on 25 Dec 2026
// (StyleEditor, sizesOpen).
export const EDITOR_SECTIONS = ['measurements', 'bom', 'yarn', 'operations'];

/** May change anything outside the editor's sections. */
export const canWrite = (session) => WRITERS.includes(session?.role);
/** May change the data inside them. */
export const canEditSections = (session) => SECTION_WRITERS.includes(session?.role);
/** May change the data inside THIS one. */
export const canEditSection = (session, key) => (
  canEditSections(session)
  && (session.role !== 'editor' || EDITOR_SECTIONS.includes(key)));
/**
 * May NAME a colour, add one, and link it to a colour of a past season.
 *
 * Asked for on 10 Dec 2026, with the BOM section's colour names and its
 * "+ Add color" framed in red: "all the frame that I put, the Operator has
 * Access to. so operator can edit colorway name but can't input/add yarn
 * line. Operator can also Add new color way and do link here."
 *
 * So the colour LIST is two jobs' work: the operator's, because which
 * colours a garment comes in is what the garment is, and the accounts
 * that fill the BOM section in, as it always was. The yarn lines under a
 * colour stay the section accounts' alone (canEditSection, 'bom').
 */
export const canNameColorways = (session) => (
  canEditPanel(session) || canEditSection(session, 'bom'));
/** May confirm a figure somebody else entered. */
export const canConfirm = (session) => CONFIRMERS.includes(session?.role);
/** May change the style itself, as opposed to the figures about it. */
export const canEditPanel = (session) => PANEL_WRITERS.includes(session?.role);
/** May arrange the Matrix sheets. Everybody may read them. */
export const canEditMatrix = (session) => MATRIX_WRITERS.includes(session?.role);
/** May keep the release plan. Everybody may read it. */
export const canEditPlan = (session) => PLAN_WRITERS.includes(session?.role);
/** May add a style from the front door. */
export const canAddStyle = (session) => STYLE_ADDERS.includes(session?.role);
/** May type into the IM Sheet. Everybody may read it. */
export const canEditSheet = (session) => SHEET_WRITERS.includes(session?.role);
/** May change a season's constants. Everybody may read them. */
export const canEditParameters = (session) => PARAMETER_WRITERS.includes(session?.role);

/**
 * Yellow means it is YOUR turn.
 *
 * An empty box is the enterer's turn; a filled one nobody has confirmed is
 * the checker's. Nobody else can act on either, so nobody else is nagged —
 * operator and guest see plain white until a field is confirmed, and grey
 * after. One rule, five views:
 *
 *                 empty    entered   confirmed
 *   editor        yellow   white     grey
 *   checker       yellow   yellow    grey
 *   superadmin    yellow   yellow    grey
 *   operator      white    white     grey
 *   guest         white    white     grey
 *
 * A superadmin reads as the checker does, because both turns are that
 * account's: it may enter the figure and it may confirm it.
 *
 * Grey is the same for everyone because it is a fact about the data rather
 * than about who is looking: this figure has been checked.
 */
export const cellState = (session, { filled, confirmed }) => {
  if (confirmed) return 'confirmed';
  if (!filled) return canEditSections(session) ? 'wanted' : 'empty';
  return canConfirm(session) ? 'wanted' : 'entered';
};

/**
 * Sign out, on purpose.
 *
 * The same ending as an expired token, so it travels the same wire: the
 * app is already listening for SESSION_EXPIRED to put the login screen
 * back, and a second path to the same place is a second path to get
 * wrong. The difference is only in who decided.
 *
 * Nothing is revoked server-side, because there is nothing to revoke —
 * the token is signed, not stored, and it dies on its own twelve hours
 * in. Signing out is this browser forgetting it.
 *
 * The chosen season stays. It is how the team works, not who they are,
 * and making the next person pick it again would be a small theft.
 */
export const signOut = () => {
  writeSession(null);
  window.dispatchEvent(new Event(SESSION_EXPIRED));
};
