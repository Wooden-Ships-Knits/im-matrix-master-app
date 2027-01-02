# Next update — notes

From the 18 and 20 Dec 2026 meetings, sorted after talking them through on
22 and 23 Dec 2026.

When the meeting says "input it in IM" it means the old Excel flow. The app is
one database: the style editor, the Matrix and the IM Sheet all read the same
rows, so nothing has to "flow" from one to another.

## The VM has the local database (26 Dec 2026)

The local database replaced the VM's, so the packets, the 25 Dec Excel update,
the SKUs and the CUSTOM ORDER removal are live. Any "not on the VM yet" note
below written before this is out of date. Brought over from the VM first: spec
sheets, the S28 Rihanna Chunky Cardi, a header colour. Left behind: three
REEGAN / REGAN test styles in F27.

- Undo: the old database is still on the VM as `im_master_before_20261226`, and
  on the Mac Mini as `~/im-master-vm-before-local-push-2026-12-26.dump`.
  Delete the one on the VM once nobody needs it.

## Excel catch-up: the live IM and Matrix files into the app (25 Dec 2026)

**Local: done. VM: done 26 Dec 2026.** The team had kept editing the Excel files after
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
4. **Answered 30 Dec 2026: remove SALE and YR, all of them** (the team was only
   trying things out). Done locally with `python -m scripts.remove_yr_sale --apply`;
   and on the VM the same day. What it was:
   `SALE` in S25, F25 and S26: 154 styles, 49 also in another collection.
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

## Packet 2 for F27 and S27, and the TBD marks (2 Jan 2027)

**Local: done. VM: not yet.** From `side/F27-paket-PLM 2` and `side/S27-paket-PLM 2`
(31 Dec 2026). They differ from the 26 Dec packets in 58 values; no style or colour
was missing from the app, and the base bodies were already the same.

- Checklist ticked: Champagne Please Crew, Reegan Cable Crew Poodle, Snowflake
  Trio, Thankful Multi. Taken off: Taos Snowflake (the packet took it back).
- Timed embro / stamp minutes on 8 styles. Reegan finishing: FAF for SY, FAH for 000.
- **TBD** (`styles.photo_tbd`, the yellow word on the photo) on 18 F27 and 6 S27
  styles. The packet has no TBD per style, so it was read from the live files: the
  "TBD SY" label on the card in the Matrix Master, and in the IM three styles with
  "TBD for SY" on every colour they sell on Shopify (Tree Farm, Flag Crew Cotton,
  Xavier Button Cardi).

Left as they were:
- Sam V Chunky pricing weight: the packet says 0 (the IM formula is broken there).
- 14 values the packet took back because the IM rows now disagree (Reegan, Avalon
  Top X/L, Shamrock Striped X/S). Its own suggestion is what the app has.
- TBD on one colour only: S27 Heart Crew Lightweight FIRST BLUSH/CHERRY PASTILLE,
  Newport 3/4 Sleeve BLUSH CHAMPAGNE/BREAKER WHITE, Maui V Chunky SUN GLOW. The app
  has no TBD per colour.
- Colours named "TBD" (not chosen yet), not added: F27 Suzy Cropped V, Ally Boyfriend
  V, Ansel V, Kristy Cropped; S27 Lucie V, Shirt Tail V, Ali Slouchy, Cocoon Wrap
  Cardi, Key West Anchor and the three number jerseys.
- 8 more F27 styles say "TBD SY" in the Shoot Matrix only: Believe Pullover, Ella
  Striped Crew, Football Back Cardi, Heart Back Cardi, Santa's Favorite, Star
  Raglan, Thankful, Thankful Multi.

To run it on the VM: `~/im-master-packet-2-2027-01-02/apply.py` on the Mac Mini, in the
backend container. It finds styles by name and is a dry run unless given `--write`.
Undo for local: `local-before.dump` in the same folder.

## ProtoTap base bodies follow the IM gauge (2 Jan 2027)

**Local: done. VM: after the next deploy, no data to load.** The list compares
the main machine of the IM code with the main machine picked; trims no longer
count. Nine styles with a base body have no IM code, and use the Matrix gauge.

To ask Novi: code 8 is read as 3GP and 9 as 3BP (most styles fit, not all).
Change them in `CODE_MACHINES`, `backend/app/prototap.py`.

## F27 and S27 packets into the app (26 Dec 2026)

**Local: done. VM: done 26 Dec 2026.** From `side/F27-paket-PLM` and
`side/S27-paket-PLM`, in two passes on the same day:

1. **Blanks filled** on 428 styles: style number, content code, gauge digit,
   care label, total ends, colour sequence, CC marker, WHS code, production
   knit minutes, finishing details, similar-style price note, time test
   results (F27), checklist ticks, 185 colours (169 are F27 SY-only), and the
   ends of the yarns.
2. **Differences replaced** on 181 styles, after the user said "the packet is
   source of truth": WHS (94 styles, 116 colours), S27 pieces per box, yarn
   percentages, ply, the band a colour sits in, six S27 colour names, the yarn
   of Hayes Raglan Rollneck DARK DUSK, and the sizes and weights of Key West
   Crew, Cory Ribbed Hoodie, Remy Crew and Ali Slouchy.

Left as the app had it, on purpose:
- Pieces per box 21.5 in the packet (Ella Striped V and Lobster Roll, M/L):
  the app keeps 21. The IM needs a whole number.
- Gauge text (the app's says more: 3BI, Stamp, Embro), card and colour order,
  photos, two notes that say more here, and the packets' review rows
  (tab `Perlu ditinjau`).

To check in the IM: the yarn percentages of 14 F27 colours do not add up to
100 (99.4 to 101.0): Merry & Bright, Merry Cocktail, Merry Everything Crew,
Mistletoe & Mimosas (both), Noel Tree Crew Cotton, Vintage Voyage.

- Files, on the Mac Mini: `~/im-master-plm-packets-2026-12-26/`. Run
  `apply.py`, `apply2.py`, `apply3.py` in that order, each with its own
  `.json`; each is a dry run unless given `--write`. The lists use local
  ids: rebuild them for the VM.
- Undo for local: `~/im-master-local-before-packet-conflicts-2026-12-26.dump`
  (before pass 2) or `~/im-master-local-before-plm-packets-2026-12-26.dump`
  (before both).

## S25, S26 and F26 packets into the app (26 Dec 2026)

**Local: done. VM: done 26 Dec 2026.** From `side/S25-paket-PLM`, `side/S26-paket-PLM`
and `side/F26-paket-PLM`, by the same rule: the packet is the source of truth.

1. **Added**: 7 S25 TRANSITION styles the app never had (Bisous Crew, Bows Tee,
   Eloise Henley Top, Heart Tee, Love 3/4 Sleeve V, Love Zip Hoodie, Shelley V),
   178 more colours, 40 S25 colour names corrected.
2. **Blanks filled** on 763 styles: 5,072 yarn lines (these seasons had
   none), style number, content code, gauge digit, care label, total ends,
   colour sequence, CC marker, WHS code, knit minutes, finishing details,
   similar-style price note, sales rep colours, checklist ticks.
3. **Differences replaced** on 175 styles: WHS (86 styles, 174 colours), the band
   93 colours sit in, S25 pieces per box (4 styles), the S25 WHLS price of Lake
   Life Top (46) and Pocket Full of Sunshine Crew (45.75), both now 61, eight
   S/M measurements (four S26, two F26 styles), one based body and one yarn type.

Left as the app had it: gauge text (29), colorway tag where the app's says more
(35), photos, card order, Cropped Desertscape S26 (stays in SALE), and Starry Top
S25 in M/L and X/L (the packet has pieces per box but no weight).

Not in the packets, so still blank: the yarns of 374 colours in normal
collections (35 styles have none at all), and everything in SALE, YR,
CUSTOM ORDER and GAME DAY (2). 355 yarn lines have no number in Ends.

To check in the IM: recipes that do not add up to 100: S25 C'est La Vie Crew
(100.8), Regatta V SUNLIGHT (100.8); S26 Maui Tipped Chunky V (99.0); F26 Merry
Everything Crew (101.0), Thankful Crew (99.4).

The 7 new styles' photos are uploaded to the shared online storage
(`uploads/s25/`, 26 Dec 2026, approved by the user).

- Files, on the Mac Mini: `~/im-master-plm-packets-2026-12-26/S25-S26-F26/`
  (`applyA.py` then `applyB.py`; `conflicts.csv` lists every difference with
  the old value). The lists use local ids: rebuild them for the VM.
- Undo for local: `~/im-master-local-before-s25-s26-f26-packets-2026-12-26.dump`

## F25 packet into the app (26 Dec 2026)

**Local: done. VM: done 26 Dec 2026.** From `side/F25-paket-PLM`, by the same rule.

1. **Added**: the first page of ESSENTIALS COTTON, which was never imported: 16
   styles the app did not have, plus the Essentials cards of Miles Cropped Crew
   and Cider House (until now only in FALL). They stand first in the
   collection. Box sizes are from the F25 IM. Also 62 colours, mostly on styles
   that are in two collections, and Greta Crew's CEMENT/PURE SNOW MARL is now
   CEMENT/PURE SNOW.
2. **Blanks filled** on 249 styles, 1,343 yarn lines among them.
3. **Differences replaced** on 68 styles: WHS (41 styles, 63 colours) and the
   band 53 colours sit in. Weights and prices already matched.

Left as the app had it: photos, Inez Striped Raglan Crew M/L (the packet says 12.5
pieces per box, the app keeps 12), and Camo Skull Crew X/S (pieces per box but no
weight). Four colours whose WHS the packet leaves open also stay as they were.

Not in the packet, so still blank: the yarns of 205 colours in normal
collections (24 styles have none at all; the packet's tab `Perlu ditinjau`
holds 61 back) and everything in SALE, YR and CUSTOM ORDER.

To decide: three names are used by two different styles in the IM: Purl-Knit
Game Day Chunky Crew (639 and 095), Wonderful Christmas Crew (747 and 635) and
Merry Chunky Crew Cotton (640 and 633). The packet holds back what differs.

The 16 new styles have no photo yet (`side/F25-paket-PLM/foto-F25`).

- Files, on the Mac Mini: `~/im-master-plm-packets-2026-12-26/F25/`.
- Undo for local: `~/im-master-local-before-f25-packet-2026-12-26.dump`

## Blank SKUs outside the packets (26 Dec 2026)

**Local: done. VM: done 26 Dec 2026.** The packets leave out CUSTOM ORDER, SALE, YR and
GAME DAY (2), so those cards had no SKU.

- Style number, content code and gauge digit filled from the season's IM on 281
  styles of S25, F25, S26 and F26, only where the IM has one clear answer.
- 56 of the cards left out of the packets have a twin in a normal collection of
  the same season with the same style number: their blank garment fields
  (construction, printed, base body, bottom, distressed, sleeves, length, ply,
  yarn, gauge text) are copied from it.
- 27 styles still have no number: the IM has two numbers for the name, or none,
  or no single content code and gauge. Listed per season in
  `~/im-master-plm-packets-2026-12-26/SKU/*.txt`.
- Undo for local: `~/im-master-local-before-sku-fill-2026-12-26.dump`

## CUSTOM ORDER removed (26 Dec 2026)

**Local: done. VM: done 26 Dec 2026.** The packets do not have it, and the user said to
follow the packets, so the CUSTOM ORDER collection of S25, F25, S26 and F26 is
gone: 38 styles. Do not import it again.

- The sales of four of them were moved to the style's card in a normal
  collection: Fly Eagles Fly F26, Eryn Cardigan F26 and S26, Lobster Roll S26.
  Four Eryn colours are not on that card (F26 BREAKER WHITE and SANDSTONE, S26
  BLACK and CHOCOLATE ALE): their sales are kept on the style without a colour.
- 28 of the 38 were nowhere else in the same season (Go Birds!, Phillies, Aloha
  V, Cabbage Key and others).
- SALE, YR and GAME DAY (2) are not in the packets either; they are still in the
  app, waiting for a decision.
- Undo for local:
  `~/im-master-local-before-custom-order-removal-2026-12-26.dump`. Script:
  `~/im-master-plm-packets-2026-12-26/remove_custom_order.py`.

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
- **Discuss with PB** (the note was SEND TO PB until 30 Dec 2026): Wayan uses it to track styles sent to PB for a decision on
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
  place. (Shoot came back on 2 Jan 2027, as the workbook has it.)
- **ProtoTap (25 Dec 2026):** opened by a button by the lock in the style
  editor. A flask tag shows on the Matrix card until it is Final.
- **Diagram card (23 Dec 2026):** the design sheets (/design, where C1 and
  C2 are dragged onto the garment) are back on the Design row.
- **Time Test card:** on the home page's Design row since 23 Dec 2026; it
  opens timetest.pt-infashion.com (its front page, since 26 Dec 2026).
- **Not ours or not needed (18 Dec meeting):** the website sleeve tag
  (product pages), read-only weight and similar style on the Matrix (done
  another way), provisional measurements and a required temporary name
  (covered by roles), the alphabetical binder list (the IM Sheet sorts A to Z).
- **Excel round trip:** the IM Sheet's Import button reads its own Export file
  back. It lists every cell that would change before anything is saved.
