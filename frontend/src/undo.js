/**
 * One undo stack, for the screen that is open.
 *
 * Most of this app writes the moment you let go: a card dropped in a new
 * place, a pen on a colourway name, a tab out of a cell. There is no Save to
 * think twice before, which is right — the team fills these sheets in all day
 * and a dialog per cell would be unusable — but it means a slip is silent,
 * and a card that has quietly moved three places is the kind of thing nobody
 * notices until the sheet is printed.
 *
 * So each of those writes also leaves behind the ONE call that puts it back,
 * and ⌘Z runs the newest one. This began on the availability sheets, where a
 * misdrag was the first slip anyone reported; it is the same stack, now read
 * by every screen that can describe its own opposite.
 *
 * Three decisions worth keeping:
 *
 * **In memory, and only for this visit.** It is an "oops", not a history. A
 * stack that survived a reload would offer to undo something the person
 * stopped thinking about hours ago, and a stack kept on the server would be
 * a second opinion about the order for everyone else.
 *
 * **Thrown away when the screen changes.** A step belongs to what was on
 * screen when it happened. Pressing ⌘Z on the colour table must not reorder
 * a matrix block the person left ten minutes ago, so navigating, or changing
 * sheet, season or collection, empties the stack rather than carrying it.
 *
 * **One step is one request.** Nothing here replays a sequence or diffs two
 * states: a step is a label and a function that makes one call with the
 * value that was there before. What cannot be put back by one call — a
 * deleted style, a deleted colourway, an uploaded photo — records no step,
 * and ⌘Z then does nothing rather than something approximate.
 */

// The same depth the availability sheets have always had. Deep enough for a
// run of cell edits, shallow enough that the oldest entry is still something
// the person remembers doing.
export const LIMIT = 20;

let steps = [];
// What has been taken back and could be put forward again. Emptied by the
// next thing somebody does, the way every undo stack does it: once the
// history has forked, the branch nobody took is not worth keeping.
let undone = [];
const listeners = new Set();

let view = { steps, undone };

const tell = () => {
  // One object, so useSyncExternalStore sees one identity for one change
  // and a screen reading both lists does not render twice.
  view = { steps, undone };
  for (const fn of listeners) fn();
};

/** For useSyncExternalStore: the identity changes when either list does. */
export const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const snapshot = () => view;

/**
 * Remember what just happened, and the one call that takes it back.
 *
 * `label` is read out in the toast and on the button, so it names the thing
 * rather than the action: "the move in BEACH", "the pen on OATMEAL". `meta`
 * is for a screen that draws its own button and needs to know where the step
 * belongs (the matrix shows Undo on the block the move happened in).
 */
export function record(label, undo, meta = null, tag = null, redo = null) {
  if (typeof undo !== 'function') return;
  steps = [...steps.slice(1 - LIMIT), { label, undo, meta, tag, redo }];
  // Doing something new is the end of the road not taken.
  undone = [];
  tell();
}

/**
 * Record, unless the step on top is the same `tag` — then widen that one.
 *
 * This is how typing is one step instead of forty. A form field records on
 * every keystroke, and all of them carry the tag of the field: the first
 * keystroke’s step is the one kept, because it is the only one that goes
 * back to what the field said before the person started typing. Moving to
 * another field is another tag, so it starts a step of its own.
 */
export function recordOnce(tag, label, undo, meta = null, redo = null) {
  const last = top();
  if (tag && last && last.tag === tag) {
    // The OLDEST undo and the NEWEST redo: back goes to before the typing
    // started, forward comes to the last letter typed.
    steps = [...steps.slice(0, -1), { ...last, label, redo }];
    undone = [];
    tell();
    return;
  }
  record(label, undo, meta, tag, redo);
}

/** The newest step, or null. */
export const top = () => (steps.length ? steps[steps.length - 1] : null);
export const depth = () => steps.length;
/** The newest step that was taken back, or null. */
export const nextUp = () => (undone.length ? undone[undone.length - 1] : null);
export const ahead = () => undone.length;

/**
 * Take back the newest step and return its label, or null if there was none.
 *
 * Taken off the stack before it runs, not after: a step whose request fails
 * has already been reported by the screen that owns it, and leaving it on
 * would make ⌘Z retry a call the server has refused once.
 */
export async function undoLast() {
  const step = top();
  if (!step) return null;
  steps = steps.slice(0, -1);
  // Only a step that knows how to go forward again is worth keeping: one
  // that does not would be a Redo button that does nothing when pressed.
  if (typeof step.redo === 'function') undone = [...undone.slice(1 - LIMIT), step];
  tell();
  await step.undo();
  return step.label;
}

/**
 * Put the newest taken-back step forward again, and return its label.
 *
 * The same shape as undoLast, and for the same reasons: off its list
 * before it runs, and back onto the undo stack so it can be taken back
 * once more. A step with no redo never reaches this list at all.
 */
export async function redoLast() {
  const step = nextUp();
  if (!step) return null;
  undone = undone.slice(0, -1);
  steps = [...steps.slice(1 - LIMIT), step];
  tell();
  await step.redo();
  return step.label;
}

/** Forget everything. The screen changed, or the stack's screen reloaded. */
export function forget() {
  if (!steps.length && !undone.length) return;
  steps = [];
  undone = [];
  tell();
}

/**
 * Whether ⌘Z should be left to the browser instead.
 *
 * A field has its own undo and it is the one being asked for: inside a text
 * box, ⌘Z means "take back what I just typed here", not "take back the cell
 * I filled in before this one". Once focus leaves the field, this stack's
 * step for that field is what ⌘Z reaches.
 */
export function typing(el) {
  if (!el) return false;
  if (el.isContentEditable === true) return true;
  const tag = el.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
  // A box with nothing typed in it holds no undo. Clicking a colourway
  // name puts the caret in a field and changes nothing, and ⌘Z there was
  // doing nothing at all — the browser had no edit to take back and this
  // stack had stood aside for it. Compared against the value the field was
  // rendered with, so a field put back by hand counts as untouched too.
  if (el.value !== undefined && el.defaultValue !== undefined) {
    return el.value !== el.defaultValue;
  }
  return true;
}

/** Whether this keystroke is the undo chord. */
export function isUndoChord(e) {
  if (!e || typeof e.key !== 'string') return false;
  if (e.key.toLowerCase() !== 'z') return false;
  if (e.shiftKey || e.altKey) return false;
  return !!(e.metaKey || e.ctrlKey);
}

/**
 * And the redo chord: ⇧⌘Z, or ctrl-Y.
 *
 * Both, because the two platforms disagree and the team uses both. ⌥ is
 * excluded from each: it is how the other characters on a key are typed,
 * and a chord that fires on one of them fires while somebody is writing.
 */
export function isRedoChord(e) {
  if (!e || typeof e.key !== 'string') return false;
  if (e.altKey) return false;
  const key = e.key.toLowerCase();
  if (key === 'z') return !!e.shiftKey && !!(e.metaKey || e.ctrlKey);
  if (key === 'y') return !!e.ctrlKey && !e.shiftKey;
  return false;
}
