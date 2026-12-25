# Next update — notes

From the 18 and 20 Dec 2026 meetings, sorted after talking them through on
22 and 23 Dec 2026.

When the meeting says "input it in IM" it means the old Excel flow. The app is
one database: the style editor, the Matrix and the IM Sheet all read the same
rows, so nothing has to "flow" from one to another.

## Excel catch-up: the live IM and Matrix files into the app (25 Dec 2026)

**Local: done. VM: not yet.** The team had kept editing the Excel files after
the last backfill. The local database now has those edits for S26, F26, S27
and F27.

### What changed
- 556 Matrix values on 178 styles: 374 read a row off, 50 in the wrong
  column, 29 typos, 100 changed on the sheets, 3 S27 length categories.
- 1,973 Lebar / Tinggi measurements (S/M) on 988 styles. There were none.
- S27 IM: new costing for Anchor Back V, Candy Canes and Ally Boyfriend V.
  The labour rate went from 37,606.74 to 45,317.92 IDR an hour (monthly wage
  4,066,229 to 4,900,000).
- F27 IM: Reegan Cable Crew Poodle re-costed. F26 IM: no changes.
- S27 Suzy V Cotton renamed Ally Boyfriend V Cotton; 11 names with "NAME FOR
  SY" inside them split into the style name and the SY name.

### Why the data was messy
- The first backfill read each value by its row label. In F26 the labels are
  often one row off, and the CUSTOM ORDER and YR pages have none. Read a card
  by what the value looks like (a gauge, a sleeve, a yarn), not by its label.
- Not every worksheet is a collection: `CXL` is cancelled styles, `SALE`
  mostly holds sale styles and some repeats, `GAME DAY (2)` is a copy.
- Colourways come from Salesforce, so sheet colours were not loaded. 15 styles
  have had different colours on the sheet since 1 Dec.

### Still to answer
1. Is the new S27 wage intended, and is it for F27 too? It puts 11 S27 styles
   below the 46.5% minimum wholesale margin (lowest: Sailing Zip Hoodie,
   44.5%). The F27 IM still has the old wage.
2. Delete S27 Cocktail O'Clock V and Champagne Please Crew (now only on
   `CXL`)? Suggested: yes. F27 keeps its own.
3. Delete the 3 S26 `GAME DAY (2)` styles? Suggested: yes, all repeats.
4. `SALE` in S25, F25 and S26: 154 styles, 49 also in another collection.
   Suggested: delete the 49, keep the 105 that are only in SALE.
5. Import S28 (98 styles) and F28 (19)? Suggested: wait for their IM.
6. The handwritten PDF corrections (`side/`, 10 S27 styles) differ from the
   sheet in places. The sheet was used.

### To run it on the VM
- Checked 25 Dec 2026: the VM still has the old value in all 556 places, with
  the same style ids, so the change list fits as it is. Check again first.
- Files, on the Mac Mini: `~/im-master-excel-update-2026-12-25/`. `apply.py`
  is a dry run unless given `--write`. Stage the three IM extracts first
  (`docs/go-live-costing.md`), and dump the VM database before writing.
- Undo for local: `~/im-master-local-before-excel-update-2026-12-25.dump`.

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
  printed; Join puts it back.
- **Sales Rep sheet (23 Dec 2026):** a Matrix sheet of the colours above
  the thin black line (the reps' colours, up to 2 per style), in Shoot's
  place. Shoot is hidden for now; it still opens at /matrix?sheet=shoot.
- **ProtoTap (25 Dec 2026):** opened by a button by the lock in the style
  editor. A flask tag shows on the Matrix card until it is Final.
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
