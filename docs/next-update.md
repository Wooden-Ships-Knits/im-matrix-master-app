# Next update — notes

From the 18 and 20 Dec 2026 meetings, sorted after talking them through on
22 and 23 Dec 2026.

When the meeting says "input it in IM" it means the old Excel flow. The app is
one database: the style editor, the Matrix and the IM Sheet all read the same
rows, so nothing has to "flow" from one to another.

## Top priority for the next update

### Pieces per box from similar styles: built 23 Dec 2026
- Under the Packaging section (the box): every style that shares this one's
  base body or construction and has its pieces per box filled in, with its
  pieces per box for each size. The bottom rib counts as well when both
  styles have it filled in. Every season counts, this one included.
- "Must share" chips narrow the list. Use copies that style's pieces per box
  into this style's sizes; nothing is saved until Save. A size the match has
  no figure for is named and left as it was.

### Similar styles and base body: built 23 Dec 2026
- **Every similar-style match.** In the style editor, under the Index Matrix:
  every earlier-season style that shares the base body, construction or an
  icon, best first, with what it shares, a zipper or buttons one has and the
  other hasn't, and its WHS, retail and sale prices. "Must share" chips
  narrow the list; Use puts a match in "Similar style from past season".
  Icons are read from the style name (there is no icon field).
- **Grouped by base body.** A Base Bodies page, on the home page's Design
  row: every style grouped by base body across the seasons, with a search
  ("raglan") and a season filter. One body written several ways ("STC",
  "STC Cotton", "STC - 1 cm") is one group.

## Also to do

### Color board (later)
- Postponed. It may be needed in about a month, for the next palette.

## Keep in mind
- **Unfinished hanging swatches (not now):** when it is wanted, it is a
  filter on the Checklist's HANGING SWATCH SPEC tick (done or not done),
  showing style and collection names. No new list.
- **Send to PB:** Wayan uses it to track styles sent to PB for a decision on
  sampling; the PB note holds design instructions, such as adding an anchor.
  Nothing to build for now.

## Still being decided
- **Status label:** add a "status" tracking label.

## Done or not needed
- **Temporary names (yellow until approved):** covered by roles.
- **Batch name editing:** dropped.
- **Staged checklist reviews and reminders:** already in the app.
- **Long-sleeve default for the website sleeve tag:** understood.
- **The style lock:** built. A switch in the style editor and on each Matrix
  card stops a style being edited or deleted.
- **Protect row labels:** covered by the style lock. Every field of a locked
  style, its name included, is refused by the database until it is unlocked.
- **Name lock:** covered by the style lock (see above).
- **Split a Matrix card (23 Dec 2026):** a style with two reps' colours has
  a Split button at the foot of its photo. It becomes two cards, 20-A (the
  first reps' colour and everything below the line) and 20-B (the second
  reps' colour, on its own photo if it has one). Saved for everyone and
  printed; Join puts it back. Needs migration 0056 on the VM.
- **Sales Rep sheet (23 Dec 2026):** a Matrix sheet of the colours above
  the thin black line (the reps' colours, up to 2 per style), in Shoot's
  place. Shoot is hidden for now; it still opens at /matrix?sheet=shoot.
- **Diagram card (23 Dec 2026):** the design sheets (/design, where C1 and
  C2 are dragged onto the garment) are back on the Design row.
- **Time Test card:** on the home page's Design row since 23 Dec 2026; it
  opens timetest.pt-infashion.com/dash/pick-time.
- **Not ours or not needed (18 Dec meeting):** the website sleeve tag
  (product pages), read-only weight and similar style on the Matrix (done
  another way), provisional measurements and a required temporary name
  (covered by roles), the alphabetical binder list (the IM Sheet sorts A to Z).
- **Excel round trip:** the IM Sheet's Import button reads its own Export file
  back. It lists every cell that would change before anything is saved.
