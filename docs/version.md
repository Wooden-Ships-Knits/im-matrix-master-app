# PDM — Versions

Newest first. A version is cut when the project changes phase, not on a schedule.

---

> **A gap in this file.** It records v0.1 and then nothing until v1.1. The app
> was designed, built, loaded with real data and shown to the team in between,
> and none of that was written down here — read the git log for `v1.0`
> (2026-11-24) and the commits around it instead. v1.1 begins **after the two
> `hide features` commits** of 2026-11-26, the point at which the rebuild
> started being walked through with the team one screen at a time.

---

## v1.5 — four accounts, and Browse reads as the IM itself

**2026-12-07 to 2026-12-09** · base `5e10f10` · the attribute half is
`a5a1119` (merged as `86b80bc`); everything after the accounts is in the
working tree

> **This entry was opened as v1.3d**, for the attribute and playground work
> alone, and commit `8cfad21` still carries that name. It grew past a point
> release: the login, the four jobs and the three colours, the sheet view,
> the filters in the band and the column picker all landed under it. It is
> v1.5. There is no v1.4 — nothing in the repo ever called itself that, and
> none is invented here.

The same ten fields — weight, gauge, construction, printed, base body,
sleeve, length, ply, yarn — were editable in three places: the rows at the
foot of a Matrix card, the Attributes grid beside it, and the style editor.
Three homes for one field is three answers to the same question, and which
one you got depended on which screen you happened to be standing on. They
are now read on the sheet and typed in the editor, whose Matrix section is
renamed **Index Matrix**.

### Changed

**The card's attribute rows are text.** The inputs, the select on Length
category and the per-field editing metadata are gone — `attributesOf()`
returns a value and its swatch and nothing else, so there is no half-live
plumbing left to read as a field. Hovering a row says where it is typed.

**The Attributes grid is a table that reads.** 223 rows x 10 cells of
`<input>` became `<td>`, and the headings moved left over their values now
that nothing fills the column. The style name still links to the editor —
it is how you get to the typing — and the delete gate is untouched.

**The style editor's Matrix section is called Index Matrix**, on the tile
and on the heading.

**`Construction (Matrix)` is new, and had to be.** `matrix_construction`
is the stitch pattern the sheet prints — "Sido Bolong", "Jersey + Intarsia
+ Rib 2x1" — and is filled in on **758 of the 1,674 styles**. It is a
different column from `styles.construction`, the knit method, which is
`MACHINE KNIT` on all six styles that carry it and is what the editor's
existing "Construction" field writes. The card was the only place
`matrix_construction` could be entered, so blocking the card without
adding this field would have left the most-filled-in attribute in the
database with nowhere to go. `matrix_construction` joined `_OPTION_COLS`,
so the combo offers the 229 patterns already in use.

**The yarn datalist went with the inputs.** It existed for the card's Yarn
field alone: `Matrix.jsx` no longer fetches `/api/yarn/codes` on load, and
`SheetCard` no longer takes an `options` prop. The `colorway_tags` list
stays — the TAG field still uses it.

**The playground became a board of its own.** It had sat above the sheets
on every Matrix tab, open or closed, which put a scratch board between the
operator and the thing the page is for. It is now a card in the front
door's **Matrices** row, last, with a screen at `/playground` — the one
card in that row that is not a sheet, which is what its drawing of loose
tilted cards says. On its own page there is nothing to collapse out of the
way of, so `collapsible={false}` drops the chevron and the board is simply
open. Nothing about the board itself changed: same storage, same per-season
boards, same rule that nothing on it writes to a style.

It had been taking the Matrix screen's already-loaded styles to keep card
names and photos current. With no sheet beside it, it asks for the season
itself — but only when the board is open and has something on it, so an
empty board costs nothing. The first card on an empty board gets its
collection and colour count a moment after it lands.

The suite caught every roll-call this touched without being told: the band
inventory, the lazy-chunk count, the board list, the search synonyms and
the "every card names a drawing" check all failed until the playground was
added to each.

**The thin black rule runs straight across a row.** The red rule has lined
up since the card was built, by padding every main band in a row to the
most rows any of them needs. The black one could not be done that way, and
the reason is worth writing down: what throws it off is not how many rows
there are. It is the style's NAME wrapping to a third line — "STAR SLOUCHY
EMBROIDERED CREW COTTON" against "FLAG CREW COTTON" — which pushes
everything under it, rule included, 16px down. A colourway name wrapping
and a card with two sample colours do it too, and none of the three is a
row count.

So `levelrules.js` measures, in two places: the name is given a bottom
margin until every card's colour block starts at the same height, and the
sample band is padded until every card's is the same height. On S27, 5 of
21 rows had the rule at two heights, the worst by 15.8px. All 21 are level
now.

A MARGIN under the name, not padding: `.sheet-name` reserves two lines with
a min-height, and under border-box the padding was absorbed into that
reserve — a one-line name took the padding and did not move. That looked
like a flaky fix rather than a wrong one, which is the kind of thing worth
a pin of its own.

**Sold through is called Warehouse**, on the style and on each colour. The
team's own word for the two places a garment goes is the warehouse it
ships from, so the screen where that is set now says it. Only the label
changed: the columns are still `sell_sy`, `sell_000` and `whs_channel`,
and the read-only **Channel** beside it still says `BOTH` / `SY ONLY` /
`000 ONLY`.

**And the two boxes are square.** They had been circles, drawn that way to
look like the red and pink pens on a Matrix card. A circle is the shape a
browser gives a radio button, which is one of a set — and these two are
not: a garment can sell through both at once, which is the common case.
They keep the channel's own fill, which is the part that was worth
keeping, and take the same corner as every other checkbox in the app.

**A new style is already on the photographer's list.** It has no picture
of it, so `save_style` raises NEED NEW PHOTO on the row it has just
created. Only on creation, and only when the creating save brought
neither a flag nor a photo path of its own: running it on every save
would put a style back on the list each time somebody fixed a typo,
undoing a clear that was a decision. A season copy is unaffected —
`_IMPORT_SKIP` already held `needs_photo`, and the copy has its own
INSERT.

**And a photo arriving does not take the flag off.** A file landing is not
the same as somebody looking at the new picture and agreeing it is the
shot they wanted; a placeholder, a stand-in colour and the wrong garment
all arrive the same way. So a save that uploaded a photo onto a picture
still flagged asks — naming the pictures, "Take it off" or "Leave it up" —
and clears only what is confirmed. The prompt carries the style id with
it rather than reading the route, because the save it follows is the one
that created the style and the route has not been rewritten yet.
`ConfirmDialog` grew a `cancelLabel` for this: "Cancel" is the wrong word
for a button that leaves a flag up.

**And the boxes stand in one place down the column.** On the rep sample's
row they sat 500px further right than on every row below it. The head row
is a flex row, and `.cw-rep` carried `margin-left: auto` to put itself at
the far end — which takes the slack for everything after it too, and the
Warehouse boxes come after it. The push moved onto `.btn-remove`, which
every colourway row has, so the note and the boxes are both at that end
and the boxes line up whether the note is there or not. Measured: all five
rows of style 13 at x=1193.

**Different SY name moved under the Style box.** It had ridden on the
label's line, which put the switch above the box and the field it opens
below it — the tick and its consequence at opposite ends. Under the box
they read as one movement down the column: name, tick, SY name.
`CheckBox` takes a `className` for this, and `.field-switch` pulls it
back to its own width — a `.check` is a `<label>`, and a column child
stretches, so the whole empty strip beside it would have been a click
target. `Field`'s `aside` stays; other fields still use it.

**Collection is called Collection-000, and sits beside Collection-SY.**
They are the same question asked of two channels — where this garment is
filed on the line sheet, where it sits on the store — and the season was
standing between them, so they read as two unrelated fields. The season
now has the row above to itself, at the width of one of the two under it.
Label only: the column, the API, Browse, the Matrix bar and the import
all still say `collection`.

**"Line" is called Style.** The SKU caption for the style letter was the
workbook's word; the team's is Style, beside Style #.

**Every name goes in in upper case.** Two inputs had missed it — the
Matrix's add-a-style box and the BOM's colourway name. A style name is
the key sales data is matched on and a colourway name is the key the
Matrix, the photo routes and `save_style` all match a colour on, so one
typed in lower case is a second name for the same thing. Exactly one row
in the database is affected today (`test`, id 1674), which is why nobody
had hit it.

**Channel is gone from the interface.** Three places still said it after
the Warehouse rename: the editor's readout, the AV sheets' *show colours
with no channel recorded*, and the margins switch. Half the app saying
one word and half the other was worse than either. The readout lost its
label altogether and moved onto the row of boxes it reads — any label
would have been Warehouse twice on one screen, or a third name for one
fact. The internal comments moved with it: one word, not two.

**A bin, in two places, gated in both.** Deleting a style cascades
through eight tables, so neither is one press.

The editor has **Delete style** at the foot of the left panel, which is
where a style wrongly created is usually noticed — until now the only way
out was to go and find it on another screen. It opens a danger gate
naming what goes with it, and on success writes the form's own snapshot
back before navigating, so the unsaved-changes prompt does not ask about
work whose style no longer exists.

The Matrix Master layout has a bin fixed to the bottom-right corner —
the one corner nothing else is pinned to, with the TBD tray and legend
top-right and the toast bottom-centre. **Drag a card onto it** and the
same gate opens. It is drawn dashed and faded rather than as a button,
because it is a place to put something; pressing it deletes nothing and
says so. The drop reads `live.current.dragging` **before** clearing the
drag state, because the card's own `onDragEnd` fires straight after and
would have nulled it.

Both paths were driven end to end against the live database on throwaway
styles, which were then gone: 1,675 styles before and after.

**The playground grew a shelf: the Matrix Master layout, under the
board.** Until now the only way onto the board was to know a style's name
and type it. That is right for fetching one you already have in mind and
useless for what the board is actually for — looking at what the season
HAS and pulling pieces out of it.

The shelf is the same rows the board already fetches, grouped by
collection and in the sheet's own order (`/api/matrix` answers in
`matrix_order`, and a `Map` keeps that order rather than sorting afresh).
Parked styles are left out: the TBD tray is not part of the layout, and a
shelf holding both would say the two sit in one place when the point of
parking is that they do not.

**Drag a style up, or press it.** Not two names for one thing: a board of
forty is built by pressing, and a drag is for putting one style in one
place. Dropped on a card it lands in that card's place; dropped on bare
board it goes on the end. A style already up stays on the shelf, dimmed
and dashed, because a layout with holes in it is no longer the layout.

Two things this needed:

1. **The two drags are separate state.** `dragging` reorders the board,
   `picking` adds to it. One state for both would make a reorder of card A
   read as an add of whatever was last touched.
2. **A drop on a card stops at that card.** Without `stopPropagation` the
   board behind takes the same drop and appends — both handlers close over
   the same `cards`, so the later write wins and the place it was dropped
   is lost.

The fetch no longer waits for a card to be on the board. That guard was
right while this was a panel on the Matrix screen and wrong on a page
called Playground: an empty board is exactly when the shelf is wanted.

Drawn as a row of name pills with a 22px thumbnail, not as cards. At that
size a card's picture says nothing the thumbnail does not, and 223 of them
would be a second sheet competing with the board above it.

**The season pill changes the season.** It had been a link to the front
door — which is where a season is chosen, so changing season from a board
meant leaving the board, picking, and coming back to it. Pressing it now
opens a list of the seasons, named in full the way the pill names them,
with the one on screen marked. Picking goes through `writeSeason`, so the
whole app and the palette move together and there is no local copy to
drift.

The list is fetched when the pill is first pressed, not on mount: the tag
is on six screens and most visits never change season. It shuts on Escape
and on a press anywhere else — `mousedown` rather than `click`, because a
press that starts outside has already decided to leave, and waiting for
the release leaves the menu over whatever was aimed at.

The front door is still one press away on the wordmark beside it, and it
is still the only place a season can be ADDED. This list offers what
exists; making a new one is a different act and keeps its own place.

`margin-left: auto` moved from the pill to the box now wrapping it — the
same trap as the Rep Sample note: it is what holds the pill and the sign
out apart, and inside the new box it would push nothing.

**POODLE is a fourth yarn, and the only one the name can miss.** The chips
on the Matrix bar were COTTON / MERCER / GRASSY, all read off the style
name. Poodle is now a fourth chip and a fourth badge, read off the name
**or** `styles.yarn_type` — because of the nine poodle styles in the book,
eight say POODLE in the name and POW POW EMBROIDERED CREW CHUNKY says it
only in that column, as `YST+Poodle`. Two more are blends the other way
round (`POODLE + YST`), so the test is *mentions*, not *equals*.

`yarnOf(name, type)` takes the column as an optional second argument;
every caller already had the row. It is checked first, so a poodle cotton
would be a poodle — nothing in the book needs that yet, and it is the
reason the filter was asked for.

Verified against the live seasons: **F26 → 6, F27 → 3, S27 → 0**, which is
all nine and no others. POW POW is among the six.

**The yarn badges moved onto the Matrix Master card.** POODLE / MERCER /
GRASSY and CHUNKY / 1 PLY had been on the availability sheets only. They
now sit over the photograph on the Matrix card as well, drawn by the same
`.sy-badges` / `.sy-badge` classes and read by the same `yarnBadge()` and
`plyBadge()` — a badge that looked different on two screens would be read
as a different fact. `SheetCard.jsx` imports from `yarn.js` for the first
time; there is no second copy of the rule.

`.sheet-photo-add` is absolute bottom-centre too, so the badges fade out
while the frame is hovered rather than printing through the button.

Counted on the live seasons: F26 **187 GRASSY, 6 POODLE, 3 MERCER**, F27
**135 GRASSY, 3 POODLE**, matching the database and the chip counts.

The weight badge can differ from the **Ply** row below it — 14 CHUNKY
styles are recorded as 1 Ply. The badge is the weight the name claims; the
row is the ends count somebody typed. Both are wanted.

**Attributes is a list now, not a switch.** The ten rows at the foot of a
card were all or nothing, and ten rows is most of a card's height — so
somebody comparing gauges across a collection was reading nine rows they
did not want. The *Attributes* box keeps its old job and gains a caret;
behind it is one checkbox per row.

`CheckBoxMenu` in `ui.jsx` is the control: a `CheckBox` with a caret and a
panel, closing on a press outside or Escape, the same way the season pill
does. `picked` is **null** for all of them rather than the full list, so an
attribute added later shows up for everyone instead of being hidden from
every person who had ever opened the menu. Ticking the last one back on
collapses to null again.

The card takes `detailKeys` as a **comma string**, not an array: 300 cards
are memoised on a shallow compare, and an array rebuilt each render would
re-render the lot on every keystroke in the search box. Matrix joins it
once, in a `useMemo`.

The choice rides to the printer in the address as `rows=`, beside the two
switches that were already there — and `cardHeightMm` counts the rows
chosen instead of a fixed ten, so narrowing the block actually buys the
page what it should. At five columns, ten rows fits two rows of cards a
page and two rows fits three. The print toolbar carries the same menu, so
a sheet can be narrowed there too.

Every row unticked prints as `details=0`: one word for a block that is
off, rather than an empty list the address would have to tell apart from
an absent one. A stored choice and a link's `rows=` are both filtered
against the card's own keys, so a renamed attribute cannot leave somebody
with a sheet quietly missing a row.

**The five blank rows in the key are filled in, by the team, per season.**
LegendKey.jsx has carried this since it was written:

```js
// STILL TO SAY. Applied by hand, and the app records no meaning for
// them — only whoever marks them knows.
// { swatch: '#8D3AF6', label: 'Purple band', note: '' },
```

Five marks with no meaning recorded anywhere: the band, its star and the
three highlighter colours. They could never be filled in there. A line in
a source file is one meaning for every season there will ever be, and
`HIGHLIGHTS` says in its own comment that the bar "marks whatever the
collection is being worked through for this week".

So they come from the database now, per season. **0047_mark_notes** is
`(season_id, mark) → note`; `repo.MARK_KEYS` and `SheetCard.MARK_KEYS` both
build the same five keys off their own colour lists, so a second band
colour is one line at each end and never a list that drifted.

**Reading them: hover — and not only them.** The ask was the key under the
pointer rather than words written into every cell. So every mark the
Legend explains is hoverable, not just the two hand ones: the number cell,
each repeat circle, the ring round one, a colourway's pen, a yellow row,
the band, the highlight.

What pops up **is the legend row**. `MARK_LOOKUP` keys the LEGEND array by
a new `key` field, the card points at a key, and the popup draws that row's
own chip — round, crossed, ringed, filled from `palette.js` — and its own
words. There is no second copy of any text to drift.

`peekAt(...keys)` on the card hands back the two mouse handlers or nothing
at all, so a mark cannot be given the way in without the way out, and an
unmarked bar carries no listeners. Seven targets use it.

Two rules stop the popup saying nothing:

- **grey** is every colourway row until somebody marks it, so only the
  hand-applied yellow gets a line;
- an unexplained **hand** mark is dropped when another key on the same
  hover has words — unless none of them does, which is the thing worth
  saying, and it says so.

**The ring row draws the ring, and only the ring.** It had been a filled
000 dot with a cross and an orange ring round it, on the reasoning that a
filled dot is the only kind the card rings. That put two facts in one chip:
the fill and the cross are "sold 000 last season", which is its own row
three lines above, and the colour was arbitrary because the ring means the
same on either channel. On a ringed circle the popup now shows the dot's
row and then the ring's — which read as the first fact twice while the
ring row carried a fill.

One popup for the whole sheet, `position: fixed`, placed from the bar's
own rect: `.sheet-card` is `overflow: hidden`, so a popup drawn inside a
card is cut off at its column. `pointer-events: none`, or it would take
the hover that opened it and flicker. The handler is a `useCallback` with
no deps, because it goes to all 300 memoised cards.

The star rides on the band and is drawn on every banded card, so a line
for it would be on every one of them. The popup lists only the marks
somebody has explained — unless none of them is, which is the thing worth
saying.

**Writing them: the Legend.** It stays exactly where it was and gains a
**Marked by hand** section at the foot, one box per mark. Written on blur,
not per keystroke: it is one row of a table every card on the sheet reads
off. With Editing off the boxes are plain text and the key is a key.

Verified against the live database and put back afterwards: 1,675 styles,
no bands, no highlights, no notes.

**One door to the Matrix, and it asks which one.** The band carried a
Matrix link on five screens and the editor carried **Show in Matrix** —
two doors to the same room, and the link was the worse one: it dropped you
at whatever season the Matrix had last been left on, with nothing
selected. The link is gone from all five bands; `Ruler` went with it from
four of them, and stays in StyleEditor for the Index Matrix tile.

The button is a menu now. Six matrices read the same styles, so "show me
this one" has six answers and picking Matrix Master for everybody was a
guess. `MATRIX_SHEETS` is the Matrix's own five, and a pin checks every
key against `SHEETS` in Matrix.jsx — an option the Matrix would refuse
opens the fallback sheet silently, which is the worst way for this to
fail. Sales Historical is not offered: it wants a period as well as a
season, so there is nothing to open it AT.

Matrix Master travels as no `sheet=` at all, the same rule the Matrix
writes its own address by. Unsaved work still prompts through `leaveTo`,
whichever sheet was picked.

**And it only offers a sheet the style is on.** "When the style doesn't
sell in that channel, ie in SY, the SY-AV Matrix shouldn't be an option
there." The menu listed all five whatever the style was, so picking SY-AV
for a 000-only style opened a sheet with nothing of that style on it.

The two availability sheets now carry `av: 'sy'` / `av: '000'` and are
offered only when some colourway of the style goes to that channel. The
question is the sheet's own — `effectiveChannel` then `sellsOnSy` /
`sellsOn000`, out of channel.js, which is where `_colour_filter` in
repo.py gets it too — asked of what is **saved**, like the addresses
beside it.

It answers the sheet's default view. A colour with no warehouse recorded
counts for neither channel, which is what the sheet does until **Show
colours with no warehouse recorded** is ticked, so the sheet can be wider
than the menu and never narrower. Held and discontinued colours are not
asked about at all: the SY sheet hides them by default too, but hiding
the sheet would take away the only way back to them.

The editor had a pin saying it must never mention `effectiveChannel` —
the editor is the only thing that sends colourways, and an inherited
value saved as though the colour had stated it is a lie in the column.
That pin is now narrower rather than gone: no line that mentions it may
write `whs_channel:`, and the save function may not mention it at all.
Both halves were mutation-tested on their own.

Checked in the browser against live styles 295 (000 ONLY, one colour —
four options, no SY-AV) and 296 (BOTH, five colours — all five).

**Eight of Paola's 5 Dec list, in the editor and the collection
dropdowns.** The notes were read back point by point and these were the
ones that needed no further decision.

*The panel was re-ordered.* The style name opens the form — it is what
everybody calls the garment — and the SKU code moved again, to the head
of the LEFT column above the colour-tag dropdown. The code and the
colour tag identify the garment; the form beside them is what is being
filled in. The repeat and TBD flags came off their own row and ride on
the Style label's line through `Field`'s `aside`, which already existed
for exactly this: a row above the field would have been a second heading
over it. The SY-name switch stays UNDER the box, where the field it
opens appears.

*The code block shut.* "Sensitive technical details will be
credential-restricted so that only Novi can type there." The rights are
not built, and cannot be — PDM has roles, not
per-field permissions. So the block is read-only for everybody, which is
the safe half of the decision and the half that can be built today. One
sentence, `CODE_LOCK`, sits on all three fields so they cannot drift
into giving different reasons.

*Warehouse and finishing became one row, and both ask first.* Finishing
had its own grid under the boxes, which read as a second subject. It now
sits in `.checks-row` with them. Every one of the five controls goes
through `askChannel` / `askFinishing`: the click only records what was
asked for, and nothing is written until the prompt is answered — so
Cancel has nothing to undo. The warehouse prompt says the colourways
follow, because `cascadeChannel` moves them and the sheet is where that
would otherwise be discovered.

*Style becomes Style-000 when a second name opens.* Paola asked for the
pair rather than a new field: with one name the label is plain **Style**,
and the moment **Different SY name** is ticked it becomes Style-000 over
Style-SY — the same shape as Collection-000 / Collection-SY.

*The repeat and TBD flags came to the editor.* Worked out from the rows
PastSeasons already fetches, handed up rather than fetched a second time:
two fetches could disagree, and the flag disagreeing with the list under
it is the one thing neither may do. A repeat is an **earlier** season,
not merely a linked one — the same rule `last_season` uses on the card.
Checked against the server's own SQL on styles 44 (F25) and 296 (S26):
both agree.

*Linked seasons fold at three.* Style 44 runs in ten seasons; nine rows
pushed everything under them off the screen.

*The collection dropdowns split in two.* They shared one list, so the
store's names — BLOSSOM, AMERICANA — sat among SPRING 1 and SPRING 2
with nothing to tell them apart. Collection-000 now offers the line
sheet's own collections tagged **O-**, Collection-SY the store's tagged
**SY-**. There is no collections table for the store side, so
`_sy_collections_by_season` reads the names off the styles that use them:
a name becomes an option the moment somebody types it, the same way a new
season's first collection appears. The tag is drawn beside the option and
never joins the value — picking "O-FALL" would file the style under a
collection that does not exist, and a mutant that did exactly that is
caught.

*And both lists lead with the season's yarn.* `orderCollections` lifts
grassy in a fall season, cotton in a spring one, and sinks mercer in
either — mercer first, so a hypothetical MERCER GRASSY sinks rather than
leads. Nothing else is re-sorted: `sort` is stable by specification, so
the sheet's own filing order comes through.

**And then the frame.** `.page` caps every screen at 1440px, which suits
a list; the editor is three columns of content and at 1440 a 2200px
screen was a third empty on either side, with the form column running at
357px — which is why finishing would not fit beside the warehouse boxes.
From 1500px up the editor's cap is 1840 and the tiles column stops
taking half the frame: nine tiles want about 600px, the style card can
use the rest. The form column goes 357 → 782 at 2200, and finishing sits
on the warehouse row after all.

The rule above 2300px gave the style card 700px — *less* than it now has
at 2200, so the picker fell back onto a second line as the screen got
wider. Its minimum is 1100 now, and the card never shrinks as the screen
grows. Measured at 1366, 1500, 1800, 2200 and 2560.

**The locked code block shrank to a third of its height, and to one
row.** 138px to 83. A field nobody can click into needs no room to be
clicked into: the six segments are drawn at the height of the CAT and
SEASON chips, which were always read rather than filled in.

The wrap took two goes. Style # is `flex: 1 1 auto` so a live row fills
its card, and that is what pushed the other five down; pinning it to a
fixed width fixed the wide screens and left the narrow ones wrapping.
The answer is that six form fields cannot be squeezed but six chips can:
locked, the row is `nowrap` and every segment is `flex: 1 1 0`, so they
shrink together instead of one dropping below the rest. One row from
1280px up, measured, with nothing spilling.

The six captions are what the row spends its width on, so the photo
column went 280 → 300: at 280 CONTENT lost its last letter. The twenty
pixels come off a form column that has them to spare.

**`data-style-id` went onto the price card and the AV group.** It is what
`?style=` scrolls to, and only `SheetCard` had it — so picking SY-AV
opened the right sheet and left you to find the style yourself. Checked on
F26: all five sheets now land on the card. A 000-only style is still
absent from SY-AV, which is the sheet answering correctly.

**Each colour is now linked to the colour it was.** Asked for on 8 Dec.
Linked seasons says which styles are one garment; nothing said which
*colours* are one colour. The first cut of this was a REPEAT pill — the
answer, with no way to argue with it — and the ask that followed was to
make it the Linked seasons panel one level down: a row per earlier season,
link and unlink on each, automatic when the names match.

Beside each colourway, one row per earlier season that ran that colour: the
season chip, the colour's name there, an unlink button. `+ Link a past
colour` offers the colours of the seasons linked above, and nothing else —
a colour can only be linked into the garment's own past.

**The matches are still not stored.** `colorway_links` (migration 0048)
holds only what somebody said by hand: `linked = true`, these two are the
same colour whatever they are called; `linked = false`, these two are not,
whatever they are called. A colour nobody has ruled on has no row at all,
which is almost all of them, and is answered by its name — `matrix_rows`'
own rule, so a colour cannot be a repeat on the sheet and new in the
editor. The table is an override list, not a copy of the answer.

Unlinking therefore means two different things, and does two different
things. On a row the names matched it writes the no. On a row somebody
linked by hand it deletes the ruling, which puts the pair back to being
answered by its names. Sending `false` for both would leave a style unable
to go back.

**Keyed by name, not by a `style_colorways` id.** `write_style` clears a
style's colourway rows and writes them again on every save, so an id would
not survive one — a link keyed on it would break the first time anybody
pressed Save. Names are unique per style, which makes them usable; the cost
is that a rename would orphan the rulings, so `_record_rename` carries them
across, keeping the ones already sitting under the new name.

Checked end to end against F27: the automatic rows still agree with the
sheet on all 207 styles. Linking BLACK on F27 to S27's DARKEST INDIGO, then
undoing it, leaves `colorway_links` empty — nothing was left behind.

The list goes between Remove and the Warehouse boxes, which is where the
row had space. That broke an older arrangement: the auto margin that sends
the boxes to the far end was on Remove, so a row carrying a list pushed by
less than a row without one and the boxes stepped in and out down the
column. It now rides on an empty span every row carries, after everything
that varies. Measured at 1500px: five colourways, one of them with no
links, all five box groups at the same x.

**The Index Matrix drew one measurement column on every style in the
database.** Its columns came off `form.sizes` — the weights table — and
all 834 rows in `style_sizes` are S/M, which is the shape the import
left rather than a statement that 834 garments are made in one size. So
every style showed `S/M (cm)` and nothing else, and the note above an
empty grid told the operator to "tick the sizes this style comes in (top
panel) first" — a panel commented out of `StyleEditor.jsx` some time
ago. There was no way to get a second column.

The X/L box answers this question properly, so the grid now reads it.
New in `grading.js`:

```js
export const gradedSizes = (noXl) => (
  noXl ? SIZE_ORDER.filter((s) => s !== 'X/L') : [...SIZE_ORDER]);
```

X/L by name, not `slice(0, -1)`, so a size added to the order later is
not lopped off instead. A fresh array each call, because `SIZE_ORDER` is
shared and a caller that sorted what it got would reorder every size in
the app. The readout beside the X/L box reads the same list rather than
spelling the sizes out a second time, so the editor cannot say
`X/S – M/L` over a grid with an X/L column in it.

`style_measurements` is empty — 0 rows on 0 styles — so nothing was
displaced. Checked end to end on 296: four columns with the box ticked,
three without, 48 / 50 / 52 / 54 typed across the row, saved, reloaded,
all four still there. The rows were deleted afterwards and the table is
back to empty.

Unticking X/L after measurements exist drops the X/L figures the next
time any value on the grid is edited. Right — the garment is not made in
that size — but silent. Nothing is at risk while the table is empty;
worth a confirm step once it is not.

**ROLLOVER, beside EXACT REPEAT.** A style carried straight over from
the season before now says so. The seasons table runs S25, F25, S26,
F26 … on consecutive numbers, so an **odd** gap crosses from one half of
the year to the other and an even one does not — the whole test is
`(myNumber - r.season_number) % 2`, and a season added later falls in
line with it without being parsed.

The two are different facts and 151 styles carry both, so they are two
chips rather than one chip with two words:

| | |
|---|---|
| `EXACT REPEAT · F26` | the same garment in the same half of the year |
| `ROLLOVER · S27` | carried over from the season straight before |

Of the 523 styles that ran before: **151** show both, **220** only
EXACT REPEAT, **151** only ROLLOVER, **1** neither.

Two decisions behind it. **A crossing season further back is not a
rollover** — a garment that ran S25 and nothing until F26 was off the
line in between, which is a re-introduction. That is 19 styles that a
looser rule would have called rollovers. And **EXACT REPEAT stands down**
when ROLLOVER is the whole answer, so those 151 rollover-only styles do
not print the same season twice under two words. It was that looser
reading — any earlier season at all — that put `EXACT REPEAT · S27` on
F-season styles and prompted this.

The 1 style with neither is FLAG CREW CHUNKY on F26, which ran in S25:
crossing, but three steps back. It ran before, so the chip names S25
rather than leaving the line empty, which would read as a style nobody
had looked up yet.

**Not changed: the Matrix card.** `SheetCard.jsx` still prints NEW or
EXACT REPEAT off `last_season`, which is the looser reading. The card is
what the printed sheet shows, so splitting it is a separate decision.

**A control now looks like what it does, on the style editor.** The box
at the top of the left column was a view switch — it picks which colour's
photo the pane shows — drawn as a full-width form field, in the same
frame as Season and Collection beside it, and it was the only control on
the card with no name on it. The first person to use the editor read it
as the colour the whole panel was about and expected Warehouse to follow
it. Four changes, none of which move a field:

* **The picker, the picture and the reshoot flag share one border**, in
  that order, and the strip says `Photo of` and the colour. The control
  now sits on the only thing it changes. A style with no colours reads
  "Photo of the garment" rather than a disabled box saying "No
  colourways yet".
* **A rule divides the picture column from the form.** One card held
  both with nothing between them, which is what let the picker read as a
  heading over the fields to its right.
* **The Warehouse heading counts the colours** — `4 of 5 colours differ`,
  `all 5 colours match`, `5 colours, none set`. The style's warehouse and
  a colour's are drawn alike and the style's cascades to the colours;
  `askChannel` has always said so, but only after the click. Unset is
  kept apart from agreeing, since most imported colours are unset and
  "all 5 match" would be a lie about them.
* **`BOTH` and `X/S – X/L` are no longer chips.** They had a border, a
  fill and a radius — this app's drawing of something you press — and
  neither responds to one. They are weighted text now, with a hairline
  before them so the row reads as adding up to them.

Also: the BOM's first colourway said **Colorways**, plural, as if it
headed the lot of them, while the cards under it started at 2. It is
`Colorway 1`.

**The editor says how far up a style is graded.** A **Sizes** group with
one tick, **X/L**, and a readout that spells out the grade: `X/S – X/L`
ticked, `X/S – M/L` not. It is its own group rather than a third box on
the Warehouse row, which is about where a garment goes and how it is
finished.

It writes `styles.no_xl`, which has existed since 0034 and had no way in
— the Pricing Matrix card has been reading it to print **NO X/L** all
along, off a column nothing could set. The column is named for the note,
and the box is named for the fact, so the two are flipped in one place:
`checked={!form.no_xl}` reading, `update({ no_xl: !v })` writing. Pinned
as two separate assertions, because inverting one and not the other looks
right on screen until somebody presses Save.

All 1,675 styles read `false`, so the box starts ticked everywhere and
nothing on any card changes until somebody unticks one. Checked on 296
end to end: untick, Save, reload — the readout holds at `X/S – M/L`,
the column reads `t`, and the card prints `NO X/L`. Set back to `false`
afterwards; no style is left off the default.

**The filters moved into the band, and the Query card is gone.** Asked for
on 9 Dec. It was a panel the width of the screen with a heading, four
labelled fields and a Search button, sitting above the thing it filtered;
the page now opens on the list itself, 158px higher up. Season, Collection
and a *Find a style* box, no labels over them — "All seasons" and "All
collections" are what the lists say when they are not set, and a label
above each would be three more words saying what the box already says.

**Colour and the Search button went with it.** There is nothing to press:
a list searches on pick, and the box searches 350ms after the last
keystroke, or on Enter. The timer reads the filters through a ref rather
than through its closure — a search fired 350ms after a keystroke has to
carry the season picked 100ms ago, and a captured one would quietly undo
it.

**Collection is a new filter, and it is on all three answers.** The cards,
the sheet and the CSV take `collection` and filter `col.name`, so what
downloads is still what is on the screen. The list offered is the season's
own (`collections_by_season`) because a collection belongs to a season;
changing the season empties the box rather than leaving S27's BEACH
standing over F26. S27 BEACH is 43 styles and 102 rows.

**Browse reads as a spreadsheet when the switch is on.** Asked for on 9 Dec.
The accordion answers "which styles are there"; this answers "what do they say".
One row per colour, 24 columns beside the style, the style's own figures
repeated down its colours the way the IM writes them — 696 rows for S27's
223 styles. The switch is in the band and the choice is remembered per
browser.

**It keeps every style the count line names.** `export_rows`, which the CSV
uses, joins sizes and colourways inner — right for a CSV of priced SKUs, and
wrong under a heading that says how many styles were found: in S27 it drops
9 of 223, six with no size row and five with no colour. `sheet_rows` joins
them left and gathers the sizes in a LATERAL beside the row rather than
multiplying it.

**One row per colour, so a figure that belongs to a SIZE arrives folded.**
Weight, pieces per box and everything costing derives from them come back as
a low and a high; equal ends print one number, different ends print a range.
An X/S and an X/L of the same garment do not weigh the same, and a range
says so. Every style has exactly one size row today, so every one of them
prints a single figure.

**The SKU is the editor's rule, not concat's.** `concat()` skips a NULL
part and hands back `K58W`, which reads as a code and is not one. The column
is all six parts or empty, the way `derivedSku` in the editor already was —
and it is empty on all 1,675 styles, because none of them has content, gauge
and a style number. 14 of the 24 columns are empty everywhere for the same
kind of reason; their headings are drawn faded rather than hidden, because
the column belongs there and a column of dashes with no explanation reads as
a fault.

**`.page-wide` lifts the 1440px cap, on Browse alone.** A form wants a
column width; 24 columns inside a 1440px box on a wide monitor is a third of
the desk left empty and the sheet scrolling anyway.

Two things cost real time, both worth writing down:

1. **`.sheet` was taken.** It is the A4 printed sheet — `display: flex`,
   297mm wide — so the new table's heading and body laid out as two
   separate flex items and the headings sat over the wrong figures. Every
   class is `.sheetview` now, and a pin says the table is not called
   `.sheet`.
2. **A sticky `th` is held inside its own row box.** It looks pinned until
   you scroll past the first screenful, then slips away. The stickiness is
   on `thead`.

And one self-inflicted: **`$$` in a `String.replace` REPLACEMENT means one
literal `$`**, so a scripted edit silently ate the dollar sign out of
`fmt$` — and then ate it again out of the fix. Caught by the pin that says
`$48` is money. Scripted edits to this repository should use
`split(old).join(new)`.

**Columns picks what the sheet draws.** Asked for on 9 Dec, by way of a
screenshot of the HR workbook's *Tampilan*. 24 columns is the whole IM and
most days somebody is reading four. The button sits on the count line, with
the sheet's own switch and the export beside it, and only when there is a
sheet to narrow; it says how many are drawn, *Columns 6 of 24*.

The panel groups the 24 the way the IM reads — what it is, where it is
made, the garment, what it sells for, what it costs to land, how it ships —
each group with its own All and None, and a box that finds a column by
name. **Select these** and **Clear these** act on what the box is showing,
not on all 24, so typing *duty* and pressing Clear these drops the two duty
columns and leaves the rest alone.

**Nothing picked means every column, and that is not the same as a list of
all 24.** `null` is stored by removing the key, and picking the last one
back settles to `null` again. A list naming today's 24 would hide the 25th
from everybody who had ever opened the panel — which is exactly the bug a
remembered choice invites. `ColumnFilter`, on the Matrix board, already read
`null` that way; the picker borrows its parts (`.colf-find`, `.colf-bar`,
`.colf-link`, `.colf-tick`, `.colf-n`) rather than growing a second set of
them, and adds two columns of its own because 24 names in one list is taller
than the screen.

The order is the sheet's, however the ticks were pressed: `settle` filters
the declared keys by the chosen ones, not the other way round, so a column
put back lands where it belongs. Style is not in the panel — it is what the
row is about, and 696 rows with no name on them is not a sheet — so it is
drawn as a fixed row, ticked and refused.

**Four accounts, and a figure that goes grey once somebody has checked it.**
Asked for on 8 Dec. Until now there was ONE password and two roles: whoever
typed it was "operator", whoever did not was a guest. That keeps people out;
it cannot say who did anything, which is why `done_by` on the checklist is
typed in by hand. A confirmation that cannot name the person who gave it is
worth very little, so the accounts had to come first.

`users` (migration **0049**) holds a name, a role, and a PBKDF2-HMAC-SHA256
digest over 200,000 rounds with 16 random bytes of salt, written
`pbkdf2_sha256$<rounds>$<salt>$<hash>`. The rounds live in the string, so
raising the cost later does not strand the rows already written. The stdlib
and no new dependency.

**No password is in the repository, and none is in the migration.** The table
is created empty; `backend/scripts/seed_users.py` writes the rows, taking each
password from a prompt or an environment variable it pops as it reads. A hash
of these passwords committed anywhere would be worth no more than the words
themselves — they are short and would fall to a wordlist in seconds.

The four jobs, and the one place that decides what each may do
(`backend/app/auth.py`):

| role     | may change                                        |
| -------- | ------------------------------------------------- |
| operator | everything on a style but the eight sections      |
| editor   | that, and the sections — the entering job         |
| checker  | that, and confirming what was entered             |
| guest    | nothing                                           |

`frontend/src/session.js` holds the same three lists so the screen knows what
to offer. Two copies on purpose — one is a courtesy, one is the control — and
the suite fails if they drift apart.

**The sections are shut a whole section at a time.** `<fieldset disabled>`
around the body of the card, not a prop on each box, so nothing is left
typeable by having been missed; the heading says **Read only**. And
`auth.strip_sections` takes those 46 keys out of an operator's payload on the
way in, so the screen being right is not the only thing standing there.

**`field_marks` (migration 0050) stores the VALUE that was confirmed**, not
merely that a confirmation happened. So a figure edited afterwards stops being
confirmed with nothing watching the save path: the question is "does the field
still say what was approved", which is one comparison and no hook. `value` is
NOT NULL and `confirmed_by` references `users(username)` — the first thing in
this app that can say who did something.

An override list, the same shape as `colorway_links`: almost every field has no
row, and nothing has to be written when a style is first filled in.

**Yellow means it is your turn.** One rule, four views:

```
                empty    entered   confirmed
  editor        yellow   white     grey
  checker       yellow   yellow    grey
  operator      white    white     grey
  guest         white    white     grey
```

Nobody is shown a colour they cannot act on, so the operator and the guest are
never nagged. Grey is the same for everyone because it is a fact about the
figure rather than about who is looking.

Wired on **Yarn** only, nine fields, by the user's choice: one section to try
the flow on before it is repeated eight times. Gauge is deliberately left plain
— it is read off the Matrix screen, so there would be nothing here to confirm.

Checked end to end in the browser on style 296: the editor sees yellow on the
empty fields and white on the filled ones; the checker sees yellow on all nine
and two Confirm buttons; confirming Tension turns it grey for the checker and,
on reload, for the editor too; the editor then edits Tension and it goes white
for her and yellow for the checker again, with nothing having been told to
un-confirm it. The style was restored afterwards — Tension back to `LIHAT
POLA`, the test's mark deleted, five colourways and the empty measurements
table untouched.

**Two gates were written the old way first, and both would have hurt.**
`main.py` asked `role != OPERATOR` on every write, which 403s every save by
the editor and the checker; `App.jsx` asked `isOperator(session)`, which sends
them to the guest screen. Both now ask the three-role question. Pinned in both
directions — the right question present and the old one absent — because the
mistake reads as correct code.

**And `strip_sections` was briefly destructive.** `write_style` deletes and
re-inserts the child tables, and an ABSENT payload key meant "wipe", not
"leave alone" — so taking `sizes` out of an operator's save would have emptied
that style's size table. `operations` was already guarded; the other three are
now. Nothing was lost (the style used in testing has no size row, and the
global count is unchanged), but an operator save on any of the 834 styles that
has one would have done it. For the same reason `SECTION_COLORWAY_FIELDS` is
deliberately **empty**: a colourway row is deleted and written again on every
save and its BOM lines hang off that row, so dropping `bom` would delete the
yarn lines rather than leave them alone. The BOM section is held by the screen
alone, listed under *Still open*.

**The shared app password still works, as the operator**, so a browser left
open before the accounts arrived is not locked out mid-season and the deploy
need not be timed. It is a way in with no name on it, which is the thing the
accounts exist to end — take it out once everybody has signed in with their
own.

**Saving a style failed with a 500, and the cause was a bad merge.**
Every Save on a style whose colours already existed came back
"Request failed (500)"; the backend log had
`duplicate key value violates unique constraint
style_colorways_style_id_ws_tag_color_key`, "Key (style_id,
ws_tag_color)=(296, BLACK/VERDIGRIS) already exists".

The payload was never wrong — five distinct names, checked by code point
— which is why it read as an editor bug. `write_style` in
`backend/app/repo.py` held a copy of its own SELECT-kept / DELETE /
re-INSERT section *inside* the per-colourway loop. The first colour's
turn wrote all five rows, the second colour's turn hit the row the first
one had just made. Nothing in the editor could avoid it: any style with
two or more colourways was unsaveable.

`git log -S` dates it to merge `49ff781`, 'Merge branch
feat/dev-environment into feat/fix-multi'. `aee8d27`, the commit before
it, has one `DELETE FROM style_colorways`; every commit from the merge on
has two. The duplicate region is spliced out; the loop is back to INSERT
the row, carry the columns the editor never had, then the BOM.

Checked on style 296 before and after a save that now returns 200: the
five colourway rows are byte-identical — channels BOTH / 000 ONLY / SY
ONLY ×3, zones, marks, `photo_url` and `needs_photo` all intact. Nothing
was saved while the bug was live, so no style carries damage from it.

Eight pins now hold the shape: one DELETE and one colourway loop in
`write_style`, nothing inside that loop deleting or re-reading, and the
three pieces that belong in it at the loop's own depth. Restoring the
pre-fix file fails six of them.

### Not changed

Everything else the card writes. `onEdit` is overloaded — band, highlight,
NEED NEW PHOTO, the note and the colourway tag all go through it — so the
attribute block was made read-only on its own rather than by withholding
the prop, and there is a pin per key to say so. Dragging a card to reorder
a block, dragging a colourway across the rules, the pens and the Editing
switch are all as they were.

### Tests

**2,055 assertions, all passing.** 514 mutants, 514 caught. Mutants are
reverted from an in-memory copy of the file, never from git.

Sheet view brought 37 of those assertions and 23 of the mutants: the cell
functions read live out of Browse.jsx, the left joins, the SKU rule, and
both sticky axes. The band filters brought 30 and 20, the collection
filter pinned in all three queries at once. The Columns picker brought 23
and 19: that every column is in one of the six sections and none of them is
empty, both halves of the `null` reading, the order a column comes back in,
and that the heading row and the body are drawn from the one narrowed list.

Two of those mutants were wrong before they were right. **A renamed section
*label* survived**, because the pins read the section key and the label is
only what the panel prints — the mutant that bites is moving a column's
key, or emptying a section by moving its columns elsewhere. And
**`colf-find` matched three times** in the picker (`colf-find-input`,
`colf-find-clear`), so a one-off rename left the substring in place and the
pin green; the mutant renames every `colf-` at once.

The accounts brought 75 of those assertions and 58 of the mutants, including
the full four-by-three colour table read live out of `session.js`, both
halves of each gate, the three presence-guarded DELETEs, and that every field
the Yarn section offers to confirm is one the server counts as the section’s
own.

Six things the runs turned up that the assertions had not:

1. **A pin on `onEdit(s, 'needs_photo'` stayed green** when one of the two
   calls was cut, because there are two — one each way. It names both now.
2. **A `"matrix_construction",` anchor matched twice**: the column list and
   the new option entry. A bad mutant, not a gap, but it would have read as
   one.
3. **`new RegExp(`'?${id}'?:`)` matched prose.** The check that every card's
   drawing exists was satisfied by the words "The playground:" in a comment
   above the art, so renaming the drawing itself passed. Anchored to the
   start of a line.
4. **The colour pins named the classes, not the colours.** `.is-wanted`
   appears twice in the stylesheet — the fill, and the input border under it
   — so renaming the rule that draws yellow left the selector present and the
   pin green. They read the `background` value now, and one of them says the
   three fills are three different colours.
5. **A bound passed where a count was wanted.** `SECTION_FIELDS` longer than
   30 survives a key being quietly dropped from the list, which is exactly the
   change that hands an operator a box she should not have. It is counted: 46.
6. **A pin against committed hashes matched the migration’s own docstring**,
   which documents the hash format on purpose. Narrowed to a hash with real
   rounds in it.
7. **`indexOf` read "not there" as "first".** The pin that `/rows` is
   declared before `/{style_id}` compared two indexes, and a renamed route
   gives −1, which is less than every index. It checks the route exists
   first.
8. **A `cut` ran past the function it was reading.** The slice for
   `export_rows` ended at `related_styles`, and `sheet_rows` sits between
   them — so the pin that the CSV filters on the collection was satisfied
   by the SHEET's clause, and survived the clause being cut out of the CSV.
   It ends at the next function now.
9. **Two pins named the whole shape of an object.** `useState({ season, q,
   color, size })` spelled out, to say Browse starts at the chosen season;
   adding a collection to that object broke a pin about something else
   entirely. They match the season and leave the rest alone.

### Still open

Everything listed under v1.3c, unchanged. Two notes from this work:

1. **758 styles' Matrix construction was only ever enterable from the
   card.** Nothing was lost — the field was always saved — but no one
   could have reached it from the editor before today.
2. **The Matrix construction column has colour names in it.** Among the
   229 distinct values are `BLACK/VERDIGRIS`, `KHAKI/BREAKER WHITE` and a
   dozen more that are plainly colourways typed into the wrong column of
   the workbook. They are offered as suggestions like everything else.
3. **The app password is the key every token is signed with, and it is
   committed.** `settings.py` carries `app_password = "operator123"` as its
   default (commit `dc13272`, before this work) and `.env` does not set
   `APP_PASSWORD`, so that default is what is running. It signs the HMAC on
   every session token — including a checker's — and `/login` still accepts it
   on its own as the operator. Anybody who can read this repository can
   therefore mint a token for any role and confirm figures under any name,
   which is the one thing the accounts were added to make impossible. The fix
   is one line in `.env`: a long random `APP_PASSWORD`, then restart the
   backend. Every token in circulation dies with the change, so everyone signs
   in again once — which is the whole cost.
4. **The four passwords were chosen in chat and are short.** They are stored
   only as PBKDF2 digests and appear in no file in the repository, but they
   are guessable and were typed where they could be read. Change them with
   `seed_users.py` once the team has signed in; the floor in the seeder is 6
   characters only because these are, and should be raised with them.
5. **The BOM section is held by the screen alone.** The other seven are shut
   twice over — dead boxes, and `strip_sections` on the way in. On the BOM
   only the screen stops an operator, for the reason above
   `SECTION_COLORWAY_FIELDS`: a colourway row is deleted and written again on
   every save, so dropping `bom` from the payload would delete the yarn lines.
   Carrying the prior lines forward by colourway name — the way `photo_url`
   and the band already are in `write_style`'s `kept` — is what closes it.
6. **The Content / Gauge / Style # block is still shut for everyone.** It is
   Novi's, and the note in usage.md says it stays shut "until the app can tell
   Novi's account from anybody else's". It can now. Giving her an account and
   opening the block to it is a small piece of work that this makes possible.

---

## v1.3c — the bands mean something, and the sheets become a worklist

**2026-12-05** · base `10e17f6` · working tree, not yet committed

> **This entry absorbs v1.3a and v1.3b.** Neither was written up here.
> `149a353` (the AV sheets' own order, the yarn and weight badges) and
> `10e17f6` (which calls itself v1.3a in its own message — TBD highlighting
> and NEED NEW PHOTO) are both recorded below, alongside the uncommitted
> work. There is no v1.3b anywhere in the repo and none is invented here.

One thread runs through all of it: **the Matrix card's three bands stopped
being a layout and became the data.** The sheets have always drawn a thin
black rule under the sample colour and a red rule above the SY-only list,
and the app has always read those positions — but nothing ever wrote them.
A colour could sit under the red rule, which is headed SY-ONLY, while its
channel said it sold to wholesale, and the card would draw the
contradiction without comment.

Three things came out of fixing that. Dragging a row across the red rule
now sets what it sells on. The SY-only sheet stopped listing colours the
team had marked as stopped. And **a bug that had been flattening all three
bands on every save** turned up, which is the single most important line in
this entry.

Around it, the availability sheets picked up the things that make them
usable as a day's work rather than a printout: their own running order, a
flag for the photographer, highlighting for colours nobody has settled, and
a scratch board to arrange cards on.

### Added

**The band a colourway sits in is the channel it sells on.** Carry a row
under the red rule and it becomes **SY ONLY**; carry one up and it stops
being SY-only. Downward is read straight off the data — all 1,347
colourways stored below the rule are SY ONLY, without one exception.
Upward the band cannot say on its own: 2,281 colours above the rule are
000 ONLY and 783 are BOTH. So the style answers what it can (a 000-only
garment has nowhere else to put it) and `OUT_OF_SY` answers the rest,
which is **BOTH** — widening rather than narrowing, because a row
disappearing off SY-AV after somebody moved it on the Matrix reads as a
deletion and not as a move. One word to flip, in `repo.py` and
`channel.js`, pinned so the two cannot drift.

Only colours that actually **cross** the rule are touched. The whole list
arrives on every drag, so applying the rule to all of it would have
rewritten every colour on the card the first time one moved. Band and
channel are written in the same statement, because a band and a channel
that disagree is the one state the card cannot draw.

**Discontinued and held colours come off SY-AV.** The workbook's blue pen
means "discontinued colour for SY" and the red "hold colour for SY", and
until now both were decoration: the card wrote the name in that colour and
nothing else happened. The SY sheet now drops them, and so does anything
reading `/api/styles/matrix?channel=sy` — which is the point, since the
availability list is where another system learns what is available.
**000-AV and Shoot keep them**, because a colour stopped for SY may still
sell on 000 and still has to be photographed. A **Show held and
discontinued** box brings them back, written in their own pen, so a hold
can be released; without it the colour vanishes from the only sheet that
would have shown it. No new column — `style_colorways.mark` already held
exactly these two words.

**NEED NEW PHOTO, per colour** (migration `0037`). A small button above the
picture in the style editor, and a red band across the top of the frame on
SY-AV and 000-AV. The flag follows the picture: the first colourway's photo
*is* the style's, so its flag is `styles.needs_photo` and every other
colour's is `style_colorways.needs_photo`. One flag per picture, never two.

**TBD highlighting on the AV sheets** (`tbd.js`). A colour nobody has
settled on is written into the *name* in the workbook, in three shapes —
`TBD`, `DARKEST INDIGO TBD`, `TBD YELLOW/BREAKER WHITE` — so it is matched
as a word, not as a whole name. The same test the colour table already
applies to a yarn status, deliberately in step.

**The AV sheets arrange themselves** (migration `0036`, `avorder.js`). They
still open in the Matrix Master's order, which is the running order the
team agreed on, but the cards can be dragged per sheet. A block is either
wholly placed or wholly inherited — sorting three placed cards against
sixty-five unplaced ones puts the three on top and calls the rest "last",
which is not what dragging one card meant.

**Yarn and weight badges, read off the name** (`yarn.js`). "MATEO MOCK NECK
CHUNKY COTTON" is a chunky cotton and the only place that fact lives is in
those words, so the sheet reads them rather than asking for a column
nobody would fill in twice.

**A playground on the Matrix** (`playground.js`, `Playground.jsx`). A
collapsible scratch board above the sheets: search any season, drop a style
on, push the cards around. Kept in `localStorage`, one board per season,
private to the browser, and it does not print. All the storage is in one
file, so moving it to a shared table later is that file plus an API call.

**Rep Sample in the style editor.** The editor lists colours flat, with no
rules in it, so the one above the black rule is now marked at the end of
its row — faded, and a note rather than a control. 493 styles have no
sample colour and 163 have two or more (the card caps it at one; the
database never did), and both read correctly.

**SY-AV shows the name the store sells it under.** `style_name_sy` has
been stored and editable since v1.3 and nothing read it. Tick **Different
SY name** and SY-AV now draws that name; 000-AV, Shoot and Matrix Master
keep the line-sheet name, and so does the tooltip everywhere, because
that name is the key the workbook and the sales report are read by.

The API **sends both and swaps neither** — every matrix row carries `name`
and `name_sy`. A response whose `name` meant something different on
`?channel=sy` would break a syncing system with nothing on screen to show
it, so the choice is the reader's: `name_sy` where there is one, `name`
otherwise. Blast gets the field; whether it uses it is on Blast's side,
and this repo still cannot see which endpoint it reads.

### Changed

**The orange ring goes on a filled circle only.** It says the garment ran
in both of the two previous same-half seasons, and it used to be drawn on
both circles on the reasoning that this is a property of the garment rather
than of one channel. On screen that came out as a ring round an *empty*
circle — and an empty circle is the card saying the garment did not sell on
that channel, so a ring round it reads as a mark on that. Nothing is lost:
of the 81 ringed styles, 39 have both circles filled and 42 have one, and
**none has both empty**. The tooltip and the legend key followed it; the key
had been drawing a ring round a white dot the sheet will now never produce.

### Fixed

**Pressing Save in the editor was flattening all three bands.** This is the
important one. `save_style` deletes every colourway row and re-inserts it,
restoring from a `kept` map what the editor never had. `zone` was read into
that map and **never written back**, so the insert took the column default
and every colour landed in `main`. Proved on style 13 before fixing: a
style with a sample colour, two main colours and two under the red rule
came back from one Save with all five in `main` — no sample colour, no SY
list, and the channels that are now wired to those bands silently detached
from them. Nothing in the editor displayed the band, which is why it had
survived this long. `load_style` now sends the band, the form carries it
read-only, and the restore writes it back.

**`NULL NOT IN (...)` is NULL**, which a `WHERE` reads as false. The SY
filter had to be `coalesce(cw.mark, '') NOT IN (...)` or the sheet came
back empty, because every one of the 4,601 colourways is unmarked.

**A miscount in four comments.** The figure for "colours above the red rule
that are 000 ONLY" was written as 1,701 in `repo.py`, `channel.js`,
`caveats.md` and the test suite. 1,701 is the count on 000-only *styles*;
the figure above the rule is **2,281**. Corrected everywhere. The rule
itself never read either number — they are there to say why it is shaped
as it is — so no behaviour changed.

### Tests

**1,314 assertions, all passing.** Every new rule was mutation-tested: 14/14
caught on the band-to-channel work, 12/12 on Rep Sample and the save fix,
5/5 on the ring, 15/15 on the SY-stopped filter, 18/18 on the playground.
Mutants are reverted from an in-memory copy of the file, never from git.

Three things the mutation runs turned up that the assertions had not:

1. **`JSON.stringify(-Infinity)` is the string `"null"`**, so the `is()`
   helper passed an assertion that wanted `null` and got `-Infinity` —
   exactly what a divide-by-zero guard exists to prevent. Fixed with a
   `shown()` helper that stringifies the non-finite numbers as themselves.
2. **A mutant can hit the wrong line.** `margin-left: auto;` appears 21
   times in `styles.css`; the one aimed at `.cw-rep` edited the first
   occurrence instead and reported a false gap. Anchored to the block.
3. **A pin that cannot fail.** A check that `window.localStorage` appeared
   in the playground widget was satisfied by two unrelated switches.
   Replaced with a count of which keys are allowed.

### Still open

1. **Which endpoint does Blast pull?** `blast-planner` is a standing read
   token that may GET any `/api/` path, so there is nothing in this repo
   that says which one it reads. If it is `/api/styles/matrix?channel=sy`
   the held-and-discontinued filter already covers it, and `name_sy` is
   already on every row it receives — but it has to be told to prefer it,
   which is a change on Blast's side, not here. If it reads something
   else, that endpoint needs both.
2. **Dragging a colour up out of the SY band gives it BOTH.** Deliberate
   and argued above, but it is a judgement rather than a reading of the
   data, and it is one word to change.
3. **Styles saved in the editor before 5 Dec have had their bands
   flattened.** The fix stops it happening again; it does not restore what
   was lost. Anything with every colour in `main` and no sample colour is a
   candidate, and the workbook is the only place to check it against.
4. **Open decisions on the sheets:** should the NEED NEW PHOTO band and the
   TBD highlight also show on Shoot; should the GRASSY badge be white as
   asked or dark as the workbook draws it; should the badges appear on
   Matrix Master as well as the AV sheets; should the playground hold full
   Matrix cards rather than photo and name, and is 60 the right cap.
5. **The VM has none of this**, and needs `git pull` plus
   `alembic upgrade head` for migrations `0036` and `0037`.
6. **The exposed read token still needs rotating** — carried from v1.3 and
   unchanged.
7. **Prices and season rates have never been loaded.** All 1,674 styles have
   null for every price and `season_rates` has zero rows, so nothing can be
   costed. A price comparison and a margin block were built against this
   and then reverted on 5 Dec, because there is no data for them to show.
8. Carried from v1.3 and unchanged: **no sales and no BOM data**, **S25 and
   F25 have no attributes**, **68 styles have no colourways**, and **there
   is no production site** — only `dev-plm-master`.

---

## v1.3 — the store's own names, and a sheet that fits the screen

**2026-12-03** · base `0a3d469` (v1.2c) · `c6d808b`, `f6d89b8`, `05d886c`

Three threads, and they are not related except by the week they
happened in. **The API stopped answering strangers** — it had been
serving every GET in full, prices and sales included, to anyone who
asked. **The sheets got a filter and a shape of their own** — one
attribute filter over all six instead of one, and the two availability
sheets stopped borrowing Matrix Master's numbering, its ordering and
its scrollbar. And **a garment got the names it is sold under on the
web store**, which the line sheet has never had a place for.

Alongside them, S27's **variant photographs** came out of a second
workbook — the SY-AV MATRIX, which nobody had read before — and into
the bucket.

### Added

**A read-only API token, and every GET behind one.** `guard_api`
replaces `guard_writes` in `main.py`: a request to `/api/*` without a
bearer token is 401, with two exceptions and only two — `/api/auth/*`,
or there would be no way to sign in, and `GET /api/health`, which the
dev banner reads before anybody has. Three kinds of token now, all sent
the same way:

| | |
|---|---|
| operator | `POST /api/auth/login`, the team password. Reads and writes. |
| guest | `POST /api/auth/guest`, no password. Reads; every write 403. |
| read-only | an entry in `READ_TOKENS`, for another system that syncs. Reads; every write 403. Never expires. |

A read token is a `<label>:<secret>` line in `.env`, revoked by deleting
the line. **Deleting it is not enough on its own:** compose does not
recreate a container when the *contents* of an `env_file` change, so it
is `up -d --force-recreate backend`, never `restart`. `docs/api.md` is
generated from the running schema — 72 endpoints — and says all of this
at the top.

**A photo viewer, in two stages.** A click on a garment opens the photo
over the sheet; a click on *that* fills the screen and the wheel zooms,
holding whatever is under the pointer. Escape steps back one stage
rather than closing the lot. The wheel listener is attached by hand,
because React registers `wheel` passively and a passive listener cannot
call `preventDefault` — so the page scrolled behind the zoom.

**Double-clicking a style's name opens its editor**, which the photo
beside it already did. A single click on the name still does nothing,
so selecting text to copy it is unchanged.

**The colourway pens, read off the workbook's own legend.** Rows 2–6 of
every printed page carry it, and it settles a question that had been
answered from memory: **pink is `000 ONLY COLOR`, not SY-only.** There
is no SY pen at all — SY-only colours sit below the red rule and are
marked by *where they are*, not by their ink. Green is `NEW COLOR`,
black `REPEAT`, light pink `000 REPEAT`; red, purple and blue stay hand
pens. The light pink is `#E27FD5`: the workbook's own `FF99FF` reads at
1.5:1 against white and a first try at `#F6B3F0` at 1.66:1, neither of
which is a name you read so much as one you infer.

**A colour settings panel in the legend** — 19 adjustable colours in six
groups, kept per browser. Every hex that used to live in three files now
lives in `palette.js`, which is what the darkening above proved was
needed: the three copies had already drifted.

**An attribute filter on every sheet.** It was Matrix Master's alone,
so SY-AV, 000-AV, Shoot and Sales Historical had the whole season or
nothing. The rules moved to `attrs.js`, the bar to `AttrFilter.jsx`, and
Sales Historical — which is its own page — got the same bar and a find
box to go with it.

**Typed at, not scrolled through.** `Suggest.jsx` is a closed-list
typeahead: you type, and what you are typing towards is listed under
your hand. Arrows walk it, Enter takes it, Escape puts the chosen label
back. Typing alone never commits, so `ragln` narrows to nothing visible
rather than quietly emptying the sheet. It is the deliberate opposite of
`Combo` beside it, which invents values for the editor's free-text
fields.

**Equal to, or Contains.** Two different questions, and `attrs.js`
stores them as two different shapes: `['1 PLY']` is a set, `{has:
'cotton'}` is a question. Contains is kept as a predicate rather than
expanded to today's matching values, because "every yarn with cotton in
it" has to keep meaning that when a style arrives next month in a cotton
nobody has used yet. Ticks cannot draw that, so a column held by a
fragment is named in the grid's own funnel with a way to take it off.

**Collection-SY** (migration `0034`) and **Style-SY** (`0035`). The
store writes for a shopper and the line sheet for a buyer, so the same
garment can sit in a different collection and be listed under a
different name. Both are free text, not a second link into
`collections`: that table is the season's own pages, and a store name
typed into it would appear in the Matrix and in every collection picker
as a page nobody made. **Nothing matches on either** — `style_name` and
`collection_id` stay the keys for sales, for linking a garment across
seasons, and for the SKU.

Both lock shut on a style that is not sold on SY, the way the SY prices
already do: there is no store listing for a garment nobody can buy
there. Locked, never hidden — a name typed before the channel was ticked
comes straight back when it is. Style-SY sits behind a small tick box on
the Style label's own line, because on nearly every style the two names
are the same and an open box inviting a second one is an invitation to
create something that then has to be kept in step.

**S27's variant photographs — 179 of them.** The Matrix Master draws one
picture per garment; the **SY-AV MATRIX** draws one per *colour*, and
nobody had read it. Its pictures are not anchored to cells at all —
they are stacked inside nested groups, positioned in the group's own
coordinate space — so the geometry is ignored and the **label** is read
instead: every picture is grouped with a text box saying
`MAUI V CHUNKY COTTON BLEACH DENIM`. Style and colour run together with
no separator, so the split is done with the season's own style names,
longest first, and the remainder has to be a colour that style actually
runs in.

Three scripts, in the pattern `read_matrix.py` already set: `read_sy_av.py`
on the host (where the Drive is), `load_sy_photos.py` in the container
(where the database and the bucket credentials are), and
`link_colour_photos.py` for every *other* machine — one bucket serves
them all, so a second machine is only missing the column saying where
the bytes are. It works that out from the names rather than from a file
copied across.

Four judgements in the matching, each worth re-reading when a count
looks wrong:

- **Reversed pairs match.** S27's BEACH V COTTON is `BREAKER WHITE/KHAKI`
  in the database and `KHAKI/BREAKER WHITE` in the workbook. Only when
  exactly one stored colour reverses to it.
- **The CXL page's photographs still land**, on 21 colourways. It is
  self-validating: a photo only attaches when the colourway exists, and
  colourways come from Salesforce.
- **Thumbnails are refused** under 200px. Thirteen were uploaded before
  this rule existed — one of them 39px — and taken back out of the
  bucket and the database. Blown up to fill a cell they are worse than
  the empty shirt, which at least reads as "none yet".
- **276 pictures carry no label** and are left alone; 126 of those are
  GAME DAY's personalised jerseys, where one label covers nine
  front-and-back pictures.

### Changed

**The two availability sheets stopped borrowing Matrix Master.** They
showed its numbers, which meant a sheet drawing 23 of a collection's 68
styles numbered them `1, 2, 4, 10, 11, 16` — its sequence with holes
where a style does not sell on this channel. They count what they draw
now, as plain integers; the Master's second `S1, S2` sequence for
web-only styles marks nothing out on a sheet where every style is on SY.
Shoot keeps the Master's, because it is a list of work carried back to
the Master card.

**Their colours read alphabetically.** The stored order is the card's
bands — sample colour, then sold, then SY-only below the red rule — and
those bands are drawn on the card, not here. All it did on these sheets
was put the sample colour on top and leave the rest looking unsorted.

**And they wrap instead of scrolling sideways.** A collection of 43
styles ran off the right of the screen and had to be dragged, which is a
scrollbar inside a card on a page that already scrolls. A style of more
than four colours now runs on into the next column under one number,
shared out **evenly** — five colours go `3 + 2`, not `4 + 1`, and ten go
`4 + 3 + 3`, not `4 + 4 + 2` (`lanes.js`).

The grid is a real CSS grid rather than wrapping flex, which is what
lets each row carry a thin rule: wrapped flex rows exist only as a
result, nothing can be said about one, and since every style in a row is
a different height a border on each would have come out as ticks at nine
different heights.

**Sales Historical's header matches the other five.** It had the season
and the collection on the first line beside the tabs, making it the only
sheet whose bar was a different shape. Two lines now, in the same order
— find, season, collection, print — and Print moved up out of the form,
where sitting beside Run it read as a second way to run the report.

**The availability switch moved into the bar**, out of a full-width card
below it that held a single tick box. Same 70px of page the search cost
before it moved up on 1 Dec.

**`notebooks/` is tracked.** `.gitignore` had the whole folder, so none
of those scripts reached the VM by `git pull` — they went over by `scp`,
which is item 5 of v1.2c's *Still open*. The rule is now
`notebooks/out/`, which is the gigabyte of extracted workbook media it
was really there for. Twelve files, 112 KB, no secrets.

### Fixed

**`/uploads/` served only one folder deep.** The guard on that route
allowed `s27/foo.jpg` and refused `s27/colours/foo.jpg`, so all 179
variant photographs came back 404 while the bytes sat in the bucket and
the rows pointed straight at them. One character — `?` to `*`. The guard
still refuses `..`, a leading slash, a double slash and anything outside
the characters a slug is made of; it is now tested by *running* the
regex, because reading one tells you very little about what it allows.

**A nested name had nowhere to land without a bucket.** `photos.put`
made the uploads folder but not the parents of the file inside it, so
the same path that worked in Cloud Storage would have failed on a
machine keeping photos on a volume.

**Magenta stopped being a hand pen.** It was offered in the sample and
main bands (`ZONE_PENS`), and it is now *derived* — a new colour on a
000-only style is magenta because of what the colour is, not because
somebody clicked until it went pink. The bands offer red, purple and
blue; the click no longer walks through a mark the rule sets itself.

### Tests

**1,041 assertions**, from a file that went 3,105 lines to 3,986. Every
new pin was mutation-verified: the rule it guards was broken on purpose,
the suite run, and the change reverted — and each one was expected to
fail, so a pin that passed anyway was a pin that said nothing.

The groups worth naming:

- **the closed API** — a guarded path is the whole three-line condition,
  not just `startswith("/api/")`, which passed with an inline exemption
  smuggled in;
- **the pen rule**, behavioural rather than textual, over a module built
  from `channel.js` and two slices of `SheetCard.jsx`;
- **the palette**, with `window` and `document` stubbed before importing
  it;
- **`attrs.js` and `lanes.js` imported outright** rather than read out of
  a page — they are plain JS, so the rules are run instead of matched.
  `spread` is checked for every count from 1 to 40: never over the cap,
  never an empty column, nothing lost, order never disturbed;
- **the `/uploads/` guard**, executed against nine paths.

Four traps in the test file itself, all of which cost time and all of
which will happen again:

1. **A crashed run looks exactly like a clean one under `grep`.** Three
   times a renamed const or a moved `cut()` marker threw before the
   first assertion; `grep -c '^ok'` reported a healthy number and the
   exit code was the only thing that said otherwise. Check the tail.
2. **`cut(text, from, to)` searches `to` from index 0**, not from
   `from`. `cut(editor, '<Field label="Collection-SY">', '</Field>')`
   throws, because the first `</Field>` is dozens of fields earlier.
3. **A pin that counts characters between two bits of markup fails on a
   reindent.** One did, when cells moved a level deeper into a column.
   Rewritten to read with the whitespace collapsed.
4. **A mutation can silently edit the wrong line.** `border-bottom: 1px
   solid var(--border);` appears twice in `styles.css`; the mutation
   meant for `.sy-group` hit the other one and reported a false gap.

One mutation was *correctly* not caught: an early return in `spread` is
a shortcut the loop below reproduces, identical for every count from 1
to 60. Noted in the code rather than pinned.

### Still open

1. **The VM has none of this.** It is running v1.2c's code, which is why
   its `/uploads/s27/colours/` 404s. `git pull`, restart the backend —
   which applies migrations `0034` and `0035` on start — then
   `link_colour_photos.py S27 --go` to set its 179 rows. The bytes are
   already there; one bucket serves both machines.
2. **512 of S27's 691 colourways still have no photograph.** The
   workbook does not have one for them. The other five seasons have no
   variant photographs at all — their SY-AV workbooks have not been
   read.
3. **A photo added by hand is invisible to the other machine.** The
   bytes go to the shared bucket, but `photo_url` is written only on the
   machine that received the upload. There is no sync.
4. **The exposed read token needs rotating.** One was pasted into a chat
   window on 2 Dec and must be treated as burned —
   `openssl rand -hex 24`, `READ_TOKENS=blast-planner:<new>`, then
   `up -d --force-recreate backend`.
5. **F27 comes out 98% pink** on the pen rule, because Salesforce has not
   flagged the season for Shopify yet, so every colour reads as 000-only.
   Either restrict the pink to two-channel styles or re-run
   `salesforce_colorways.py` once F27 is on the store.
6. Carried from v1.2c and unchanged: **no sales and no BOM data**, **S25
   and F25 have no attributes**, **68 styles have no colourways**, **the
   colour-encoded workbook data is still only on paper**, and **there is
   no production site** — only `dev-plm-master`.

---

## v1.2c — real data, and the photos leave the building

**2026-12-02** · base `661a6b0` · commit hash to be filled in

The app stopped being a shape with sample rows in it. Six seasons of
real garments came in from the Matrix Master workbooks, their colours
and channels from Salesforce, and their photos moved out of the
container they were sitting in and into Cloud Storage. The database
and the pictures are on the VM; the dev site shows them.

> The version file's numbering ran behind its tags: the section below
> this one is headed v1.1e and was cut as v1.2 and v1.2a. Left as it
> is rather than renamed, because that is what those commits say.

### Added

**Six seasons of styles, from the workbooks.** S25, F25, S26, F26,
S27 and F27 — **1,672 styles, 1,666 photos**. The 26 and 27 seasons
came in whole (attributes, tag, colourways); S25 and F25 came in as
names, photos and sheet order alone (`--names`), because they are
here for the garment history rather than to be worked on. It shows:
126 of S26's styles and 118 of F26's now have an earlier run behind
them, which is what makes EXACT REPEAT true and gives a sale a style
to land on.

Four shapes in those sheets each cost a rewrite of the parser, and
each is worth knowing because the next workbook will do them again:

- a card too wide for its column is **split in two**, `15A` / `15B`,
  and merged back into one style here;
- a page can run **two numbering schemes at once** — S26's ESSENTIALS
  goes `27 28 … 36 S1 S2 … S6`, the S-run being the web-store-only
  cards — and S27's GAME DAY numbers its nine `S1 - A`, `S1 -B`;
- **a page is a title plus a number row**, never a number row alone:
  a line of colour codes like `BJ 035` matches "numbers" on its own
  and cuts a real page in half;
- under the colour list some pages carry a **row of counts** (3 5 3 1
  3) labelled out in column 22, which read as colourways from every
  anchor the parser had — 2,300 false colours, until a colour had to
  contain a letter.

**Colourways and channels, from Salesforce** — **4,601 across the six
seasons**, each with a channel and a band, and every style's own
channel rolled up from its colours. The colour is the second-from-last
segment of `SKU__c`; SY is `Shopify__c = 'Y'`; 000 is a price-book
entry in `<SEASON> Wholesale`; the sample colour is the SKU ending
`-S`. Two judgements worth re-reading when the numbers look odd: a
**sample counts for no channel** (F27's samples carry `Shopify__c =
'Y'` while the garments beside them carry nothing — counting them
would put the range on the store a season early), and a **swatch does
count for wholesale**, since it is how a colour enters the book before
there is a garment to ship.

**Photos in Cloud Storage, served by signed link.** `GCS_BUCKET` set,
and `/uploads/<name>` answers 307 to a one-hour signed URL from
`gs://ptif-pdm-photos`; unset, the app keeps serving the volume as
before (`app/photos.py`). The stored path never changes, so there was
no column to rewrite and a machine without credentials still works.
Signed rather than public because the app is behind a password and a
public bucket is not: next season's range would be one guessed URL
away. The signing identity is its own service account with
objectAdmin on that bucket alone.

**The photos have names now.** `f27/voyage-vintage-crew-chunky_red-
paprika-kale-green-marled.jpg` — season folder, style, and the colour
the **sample** was knitted in. The season is a folder because 277 of
the 1,666 would otherwise have overwritten each other
(`crop-boyfriend-crew-cotton` has run in nine seasons); 663 styles
have no `-S` SKU and are named for the style alone; the 48 pairs that
share a name inside one season carry the style id. The workbook
originals stay under `originals/` as the archive, 1.19GB of them.

**The VM has all of it** — 1,672 styles, 4,601 colourways, 1,666
photos, every `photo_url` resolving, served at
`dev-plm-master.pt-infashion.com`. Restoring a dump over an existing
schema failed 226 times before the obvious fix: `DROP SCHEMA public
CASCADE` first, then restore whole. Only the seasons had survived the
first attempt.

### Changed

**The AV sheets are filtered in SQL, not in the browser.** `SY-AV` and
`000-AV` ask `/api/styles/matrix?channel=sy|000`; the colourway arrays
come back narrowed and the card draws what it is handed. The rule — a
colour is on a channel when its OWN channel says so, and a silent
colour inherits the style's only where the style sells one way — is
the same sentence in `_colour_filter` (repo.py) as in `avColorways`
(channel.js), and the two were run against each other over **6,688
style/sheet pairs across six seasons: 0 disagreements**, before the
client-side filter was removed.

The costs are the ones that were predicted out loud: the sheet is part
of the question now, so changing tab is a fetch rather than a filter,
and a channel edited on an AV sheet re-asks quietly, because the
colour just changed may no longer belong on the sheet it was changed
on. What is bought is a rule that something other than a browser can
use.

### Still open

1. **No sales and no BOM.** `style_sales` is empty, so Sales
   Historical has nothing to show; `colorway_yarns` is empty, so the
   Design page's Color Sequence & Diagram draws blank slots.
2. **S25 and F25 have no attributes.** Parsed and waiting in
   `notebooks/out/*.json`.
3. **68 styles have no colourways** — mostly workbook names carrying a
   second name inside them, `HIP HARE CREW COTTON (NAME FOR SY: …)`,
   which cannot match a Salesforce `Style__c`.
4. **The colour-encoded workbook data is still only on paper**: the
   workflow chips, the colourway pens, band membership beyond the
   sample band. All of it is fill and font colour, and S25's and S26's
   stylesheets will not even parse (`apply_stylesheet` is stubbed out
   in the reader).
5. **The VM runs hand-copied files.** `photos.py`, `main.py`,
   `settings.py`, `routers/uploads.py`, `routers/styles.py`,
   `repo.py`, `requirements.txt`, both compose files,
   `frontend/src/pages/Matrix.jsx` and `notebooks/rename_photos.py`
   went over by scp. A commit and a pull there settles it.
6. **There is no production site** — only `dev-plm-master`. A live one
   is nginx pointing a second hostname at the profile-gated `nginx`
   service.

---

## v1.1e — the sheet gets the screen

**2026-12-01** · base `98f9d13` · commit hash to be filled in

From the boss, having opened F26: *"when I go in — half the screen is
taken up by headers… non-productive uses that I don't want… between a
vertical loss of 50% and a horizontal loss of 50%, the widgets are only
getting 25% of the usable space."* Correct, and worth quoting in full,
because every item below is one of its consequences.

It was **the front door** she was describing — read as the Matrix at
first, and fixed there before the mistake came back. The Matrix had the
same furniture and keeps the same treatment; the front door is the one
the note was about.

### Changed

**The front door opens with one bar** — and this is the page the note
was about. The arithmetic on a 1920×1080 screen: a 96px band, a 280px
season panel and 44px of padding, about **420px before the first
card**, which is 47% of the height; and the boards sat in an 880px
column, 46% of the width. Half and half, which is where the 25% came
from.

- The band, the panel and the search are one line: the name, the
  season, the search, the way out. About 52px.
- The panel's one fact was which season, in 2.6rem type. The picker
  says it in the bar and names it in full — FALL 27, not F27 — so the
  fact is still on screen and the page starts with the boards.
- The sections run the full width. 880px is a reading measure, right
  for a column of text and wrong for a wall of cards; on a 1920px
  screen it left 54% of the glass empty.
- The search box printed its placeholder over its own magnifier for
  an afternoon: the icon is drawn over the field and the field's
  32px of left padding comes from `input.home-find-input` (0,1,1),
  which the bar's own `.home-bar .input` padding (0,2,0) outweighed.
  Fixed by claiming the room at the bar's own specificity. Moving a
  control onto the dark bar means re-checking every rule that sized
  it, not just the ones that coloured it.
- The footer went: it put the name of the company under a page whose
  top line carries it. So did `.season-hero` and the `--hero-*` tokens
  — the season's weight is in the band now, which every screen wears,
  rather than in one box on the front door.

**The Matrix opens with one bar too.** The wordmark, the six sheets, the two
views, the search, the season, the collection and Print are a single
sticky dark line. They were a 75px band, a 230px card of labelled
pickers and a tab row under it — about **300px of furniture above the
first garment**, now about 52px, or 95px when the bar wraps on a
narrower screen.

- No labels on the pickers. A select showing `F26` over the word
  "Season" spends a line naming what the value already says; the title
  carries it for anyone who wants it spelled out.
- The search was a card of its own holding one field — "Find a style"
  written above a box whose placeholder said it again. It is in the bar.
- Sticky rather than fixed, so the grid needs no space reserved for it,
  and static below 900px where the bar is four blocks that each want a
  line.

**And the page runs the full width of the glass** (`.page-wide`): no
1440px cap and 16px of side padding. That cap is right for a page of
text — past about 90 characters a line is hard to track back from — and
wrong for a grid of 160px cards, where every 160px thrown away is a
garment somebody has to scroll for. On a 1920px monitor the grid gains
about 480px, three more columns.

**Layout is the first tab, and the one you land on.** It is what the
team opens the Matrix for; Attributes is the filling-in job and is now
asked for, in the bar or with `?tab=grid`. The address carries
`tab=grid` rather than `tab=layout`, since what has to survive a reload
is the tab that is *not* the default.

**The front door opens on a season** rather than on a question — the
third from the top of the list. The newest codes are made before the
work reaches them (F28 and S28 exist while F27 is being filled in), so
the newest season is the least likely to be wanted and the third is the
one in hand. Fewer than three: the oldest there is. Only when nothing
has been chosen — a season picked on purpose outlives a page load —
and without the colour fade, since there is nothing to fade from on a
page that has just appeared (`writeSeason(code, { fade: false })`).

**The list is newest-first**, which is the order the server sends. It
was being reversed on the way in, which put S25 at the top and the
season in hand eight rows down.

**The floating panels move.** The tray and the key hover over the sheet
so the drop target and the meaning of a colour are where the eye
already is; the cost is that they sit on top of cards, and which cards
depends on the collection, the screen and the day. `FloatStack` gives
them a grip: drag to place, double-click to put back, remembered per
page in `localStorage`. A grip of its own rather than dragging by the
panel headers, which are already the buttons that open and shut them —
a header that drags *and* toggles has to guess which was meant from how
far the pointer moved. A window made smaller drags the stack back into
view, because a panel off the glass cannot be dragged back.

**The TBD tray is hidden**, and **the key moved into the page** above
the sheet. The tray held styles with no block yet, one short drag from
one; there is nothing parked in the seasons being worked on, so it was
a panel over the cards saying "nothing here". It is commented out, not
removed — the parked styles still load.

The key hovered so it would be beside the card being read. What it was
actually beside was whichever cards it covered. In the page it covers
nothing, takes the full width — where the keys fall into as many
columns as fit rather than the two that fitted in a 520px panel — and
starts **shut**, a bar the height of its own title, because a key open
by default pushes the sheet down to explain marks nobody has asked
about yet.

**And the key itself was mostly white space.** Written flat — a
heading, then the keys under it — it was drawn flat: every heading a
line, every key a line in a column as wide as the longest label. At
full width that made thirty keys into fourteen rows with the page
empty to the right of them.

Grouping the keys under their heading and running them across the row
halved it and was still half empty: a section of three keys used a
quarter of the width and the rest of the row was nothing. So the
sections are **poured into two or three columns** (`columns: 400px 3`),
which uses both directions at once.

Multi-column rather than a grid, because grid rows align: one tall
section would hold every other column open to its own height, which is
the empty space again. `break-inside: avoid` keeps a section whole, and
the bands under "Colourway font colour" are rendered inside their
section rather than after it — "3 · BELOW THE RED RULE" alone at the
top of the next column names a part of a sheet the reader has lost
track of. Chips 15px rather than 18px, rules between sections instead
of under every heading.

With nothing left floating, `FloatStack` and its grip are gone, one day
old. The `.float-stack` rules stay for whenever the tray comes back; the
drag is in the history if a floating widget ever returns.

**Checklist and Attributes are switches on the Layout tab**, as they
have always been on the printed sheet (where the second is still
labelled "Details" — the switch is the same, the word is not yet). The chips (IM, IM-P, Y%, P, S …) and
the ten attribute rows are what make a card tall, and a sheet being
read for its arrangement needs neither — but the screen drew every
chip and every empty attribute row of 36 cards whatever the job was.

- A third switch, **Editing**, puts away the handles rather than a
  block: the pen, the highlighter and remove on every colourway, and
  the + that adds one. Off, the sheet is the sheet — which is how it
  is read, and how it is shown to somebody who should not be changing
  it. It works by handing the card nothing to call rather than by
  drawing a second kind of card, so there is one card, not two.
  Dragging to rearrange stays: it has nothing on screen to hide.
- On the bar's second line, at the left — the space a wrapped row was
  leaving empty. The bar is written as two rows now rather than one
  left to wrap: a wrapped row puts its tail wherever the width happens
  to end it, so the switches trailed the tabs on one screen and led
  the season on the next.
- Only on Layout. The Attributes tab *is* the details, and a switch to
  hide them there would empty the page.
- Per browser (`im-master:mx-blocks`): it is how one person likes to
  look at the sheet, not something to send anybody in a link.
- **The print link carries the choice**, so a sheet set up with the
  chips off prints with the chips off. The printed sheet has read
  `checklist=0` / `details=0` since it was built; nothing on screen
  used to send them.

**S25 and F25 are in too**, as names and photos only (`--names`):
322 and 310 styles, 631 photos, no colourways and no attributes. They
are there for the garment history rather than to be worked on — 126 of
S26's styles and 118 of F26's now have a run in a 25 season behind
them, which is what makes EXACT REPEAT true and gives a sale a style
to land on. Their colourways came from Salesforce the same afternoon:
860 for S25, 782 for F25, which puts **4,601 colourways across six
seasons**, every one of them Salesforce's.

**A colourway row is grey until somebody marks it.** Yellow was the
row nobody had touched, which was right while every colour had been
typed in by hand and none of them was final. 2,959 colourways arrived
from Salesforce in one go and the app became a wall of highlighter
saying "not final yet" about every colour in the database. Grey is the
row as it arrives now and yellow is the mark somebody applies, which
is what a highlighter is for. One line — `DEFAULT_COLORWAY_HIGHLIGHT`
— plus the two keys in the legend, which say which is which; nothing
is stored on a row either way.

**A note that is a paragraph folds to one line**, with *see more*
beside it. One of F27's reads "So pls make this update: once there
were OTHER new FALL colors…" for three sentences; on a 160px card that
is three times the height of the photo above it, and every card in
that row grows to match. Past about two lines (`LONG_NOTE = 64`) the
card keeps one clipped line and the whole thing opens beside the card
— the same place the editor writes notes, for the same reason: there
is no room on the card and the card clips what overflows it. It opens
the other way round for the last column, measured when it opens, since
which column a card is in is the browser's decision.

**On paper nothing is folded.** There is nothing to click on a printed
sheet, and a note cut off mid-sentence there is worse than a tall card.

**The sheet can be narrowed to one attribute**, from the bar: pick
Sleeve category, pick Raglan, and the Layout blocks and the count
follow. Two selects rather than a box to type in — the values are a
closed list the season already has, and a typed "ragln" finds nothing
while looking like an empty season.

**Several at once**: Add filter puts another attribute and answer
beside the first, so 1 Ply AND Raglan AND Cropped is one reading of
the sheet rather than three. An attribute already being asked about is
not offered again — two slots on one column would fight, the second
winning silently — and changing a slot's attribute drops the question
it used to ask. The button only appears once the last slot is
answering something, because a row of empty pickers is a row of
nothing.

It writes the **same `colFilters` the Attributes grid has always had**,
and the Layout tab now reads them too. They were the grid's alone
before, which was defensible while the filter lived inside the grid
and indefensible the moment it moved to the bar over both: a sheet
narrowed to 1 Ply that goes back to 313 cards when you switch tab is
two filters wearing one name. "Any" removes the filter rather than
matching nothing, and Clear says how many columns the grid has set
when it is more than this one.

**The boards can be dragged into an order**, per browser. The running
order of a collection is a decision the team makes together and lives
on the style; which door you reach for first is personal, so this one
is `localStorage` (`im-master:home-order`, labels per section) and
nobody finds their front door rearranged because somebody tidied
theirs.

- **Within a section.** Dragging Shoot into Indexes would make the
  headings lie, and the headings are what the sections are for.
- **Not while the search is narrowing them.** A drop two places along
  in a filtered list lands somewhere else once the box is cleared, so
  the cards simply are not draggable until the box is empty.
- A board added to the app after an order was saved sorts to the end
  rather than vanishing: the order is a preference about a set that
  keeps changing under it.
- A section that has been moved grows a **Reset** beside its heading,
  and only that section — a reset on an untouched one is a button that
  does nothing, and one button for the page would drop an order the
  person is not looking at.

**Sales Historical wears the same bar.** It is one of the six sheets,
so it carries the row that gets between them, and the two pickers that
say which styles — the season and the collection. What stays on the
page is the part that is this screen's own question: over which weeks,
and above what. Its sheet runs the full width too.

### Still open

1. **None of this was seen in a browser.** There is no headless browser
   on this machine, so the bar, the full-width grid and the drag are
   verified by the build, the pins and the arithmetic above, not by eye.

---

## v1.1d — one season, chosen once

**2026-11-30** · base `98f9d13` · commit hash to be filled in

The boss's note on the dashboard asked for a season filter at the top
"instead of each page". This is that, taken at its word: the season is
asked for once, at the front door, and every screen behind it opens in
that season. The app also puts the season's colours on, so there is never
a question which one is on screen.

### Added

**The front door is a season gate.** `/` now opens on a panel asking which
season, and nothing else — the cards are not drawn until one is chosen.
They were all links to screens that would only have asked the same
question on arrival.

- Remembered in `localStorage` (`im-master:season`), not in React state at
  the top. The pages are separate chunks reached by their own addresses,
  and a reload on `/matrix` has to land in the same season as the tab that
  opened it.
- Changing it anywhere changes it everywhere, in the same tab and in the
  others — two tabs on two seasons in two palettes is exactly the
  confusion this removes. `useSeason()` subscribes through
  `useSyncExternalStore`, and the `storage` event carries it between tabs.
- The Matrix card also carries `?season=` in its address, so it is a link
  somebody can send.

**The app wears the season.** A season code is `S` or `F` and two digits,
so the first letter is all it takes. `S` is spring — sage, cream, deep
forest; `F` is fall — oatmeal, terracotta, mocha. Both are from the
references the team picked.

- **Nothing here is structural.** Each season is a block of token
  overrides on `:root[data-season="…"]`: `--bg`, `--band-dark`,
  `--green-deep`, `--accent-rgb`, `--tan`, `--border`, `--inset`. Screens
  written months ago follow the season without being touched, and screens
  written tomorrow follow it by using the tokens like everything else.
- Which only works while the tinted rules *read* the token. Ten rules
  mixed the old green by hand as `rgba(47, 107, 92, …)` — a literal green
  left behind would have stayed green in a fall season, on one control.
  They now read `rgba(var(--accent-rgb), …)`, and the test fails if a
  literal comes back.
- The attribute goes on `<html>`, not on a wrapper, so the page
  background and the print sheet are inside it too. Applied in a *layout*
  effect in `App.jsx`: an ordinary effect paints after the first frame,
  which is a flash of the wrong season on every page load.
- No season chosen means no attribute and no palette. Not a default — a
  season code nobody planned for must not be given a palette at random.

**The season changes with a fade.** The whole app repaints, and that is
worth watching rather than blinking — half a second, background, border,
text and shadow. One broad rule on `*`, which is only affordable because
it hangs off `data-season-shift`, an attribute `season.js` puts on for
460ms and takes off again: a permanent transition on every element is paid
for on every hover of every cell of a sheet with a few thousand of them.
A page load does not fade — there is nothing to fade from — and neither
does choosing the season that is already chosen. `prefers-reduced-motion`
turns it off.

**The 000-AV Matrix**, the fourth sheet. SY-AV asked of the other
channel: what is available to sell to wholesale, one picture per colour.
One body serves both — written twice they drift, and a fix to the photo
frame would land on one sheet and not the other. `avColorways(row, which)`
in `channel.js` is the only difference between them, and `syColorways` is
now that function asked for SY.

- **A colour sold BOTH ways is on both sheets.** They are not two halves
  of one list, and an exclusive split would quietly empty 000-AV of
  everything that also sells on SY.
- A colour of a wholesale-only garment is on it without anybody having
  filled the column in — the same inheritance the SY sheet uses.

**The Shoot sheet**, the fifth, and the sixth card. Every colour of the
season in a frame, opening on the ones with no photograph — which is what
makes it a list of work rather than a gallery. It is the AV body again
with no channel in it: a garment is photographed in a colour whoever it
is going to be sold to, so `avColorways(row, 'all')` takes the lot. The
filter uses the same `colorwayPhoto` rule the frame itself draws by, so
what is listed is exactly what comes up empty, and the frames upload the
same way. Today that is 1,466 of 1,467 styles.

**The front door has sections, and the matrices are the first.** Master,
SY-AV, Pricing, 000-AV, Sales Historical and Shoot are cards under one
heading rather than one card called *Matrix* with the sheets hidden
behind it — which was the
boss's objection to the old dashboard: the name says the cabinet, not what
is in it. Each card lands on its sheet (`?sheet=`), and switching between
them on the page is still a click rather than a page load. Three to a
row, in a grid rather than a wrapping flex line, so a card in a row of
one is as wide as a card in a row of three and the columns line up down
the page. Colour is the second section, holding Color Board. A name and a picture of the sheet
on each card and nothing else.

**Sales Historical is the fifth card** in Matrices, and the Report screen
is now that and nothing else. It was the general report desk — any kind
of report, named and carried through draft, submitted and approved — and
only one kind was ever run. The Matrix Master form beside it had already
been commented out, which left a tab bar over one tab and a *Kind* picker
with one answer.

- The page makes and lists `sales history` runs only. Reports of other
  kinds filed before this are still in the table; they are simply not on
  this screen.
- **The season is picked on the form**, as on the Matrix, and holds no
  local copy — choosing one there moves the whole app. The *period* is
  this screen's own question: a season's sales are asked about over
  whatever weeks are being looked at, which is why it keeps a screen
  rather than becoming a sixth tab.
- A run is still a report: the same trail of who prepared it and who
  approved it, and the same held filters rather than a frozen copy of the
  rows, so opening one shows the figures as they are now.
- It keeps its own screen rather than becoming a fifth tab on the Matrix,
  because it asks for a period as well as a season — a form, not a tab.
- `MatrixSalesHistory.jsx` is no longer rendered. Its search box had been
  commented out, so the panel drew nothing; the file is still there for
  whenever the lookup comes back.

**A search box on the front door**, at the right above the sections. It
narrows the cards rather than searching the data — the boards are what is
being chosen between, and there are seven of them, not seven thousand.

- **It matches words that are not on the cards.** Each board carries a
  `find` line in `boards.js`: "photos" reaches Shoot, "price" reaches
  Pricing, "swatches" reaches Color Board. The cards themselves stay a
  name and a picture.
- Two words narrow rather than widen — every keystroke bringing more back
  is the opposite of searching — and both spellings of colour work.
- **Enter opens the board when only one is left.** On three matches it
  does nothing, because picking one would be a guess.
- A section with no matches is not drawn; no matches at all says so.
- The board list moved out of `Home.jsx` into `boards.js`, with the
  colour app's address, so the card and the Enter key cannot send you to
  two different places.

**Browse is back on the front door**, under a heading of its own,
Indexes. It is not a matrix — the matrices are what you work in, Browse
is how you find the one style you are after — so it is a section rather
than a seventh card in Matrices. It is a board like the others
(`INDEXES` in `boards.js`), which means the search box finds it: "browse"
of course, but also "lookup" and "index".

**Browse opens in the chosen season.** It used to open on every season
at once, which is right for "find me that style from two years ago" and
wrong the other ninety-nine times, when the style is in the season being
worked on. All seasons is still one pick away. The season is read on the
way in rather than followed, so a filter cannot move under a search in
progress — and picking a different season here moves the whole app to
it, so going on to the Matrix does not land you back in the one you just
left. Choosing "All seasons" widens the search without changing the
season — but it does take the season's colours off: a list spanning
every season under one season's palette is the page contradicting
itself, so the app drops to the neutral colours the front door wears
before a season is picked. Only the paint; the season is still chosen,
and leaving Browse puts it straight back on. Browse is the one screen
allowed to be outside a season, so it is the only one that says so.

**Sales Historical shows the sheet.** It used to take a click on
Preview to see a single figure: the form filed a report, and the print
layout was where you found out what it said. The cards are on the page
now, under the form — the same `SheetCard` the Matrix Master draws and
the printer prints, one block per collection, the sold quantities per
colourway and channel with a total.

The numbers follow the period. Change the dates and the sheet re-asks,
debounced by 300ms because a date field reports every half-typed year
on its way to a real one. The figures that are up stay up, greyed,
while the next ones come: blanking the sheet on every keystroke would
mean typing a period over an empty page, which is the Preview click
again. A Run puts what it fetched on screen without a reload.

The repeat colouring moved to `SheetCard.jsx` as `repeatVerdict` and
the printed sheet now marks with that one rather than a copy of its
own, so a card cannot be green here and plain on paper. The test suite
reads it from its new home — and did not say so for a few minutes,
because a slice that cannot find its marker throws rather than failing,
and a `grep FAIL` over a crashed run looks exactly like a clean one.

**A key, floating over the sales sheet**, the same panel the Matrix
has (`LegendKey` takes its rows as a prop now; the layout sheet's stay
the default). Different sheet, different marks: no circles and no
sample band here, and two the layout sheet does not have — the frame
round the photo is SY and the highlight behind the name is WHS 000.

The three colours are listed under both surfaces rather than once with
a note: the colour says what, the surface says which channel, so one
list teaches half of it. Drawn as the card draws them, a ring for the
frame and a fill for the highlight, and pinned against `--mark-*` in
styles.css — a key that disagrees with the card is worse than no key.
The colourway pens are the Matrix's own rows, `BAND_PENS` and the
three hand pens, read from the same arrays rather than copied — the
pink pair included, which the first version dropped. Same colourway,
same pens: a name written in red on one sheet and black on the other
would read as two different things. Listed once rather than split into
bands, because the sales card has no bands, only a table. The pink pair
still describes the workbook rather than the screen, exactly as it does
on the Matrix — see the note under `LEGEND`.

The number's colours are in there too, which is overdue: the channel
pills came off the cards on 30 Nov because the number already says it,
and nothing said what the number says.

**The collection filter is a field now.** The first thing the sheet did
on screen was show nothing: the scope is seeded from the last filed
run, so a report filed against AMERICANA was filtering every later
season to nothing with no field on the page to say so. A filter nobody
can see is a broken page. It is a picker beside the season, listing
that season's collections, and a collection the new season does not
have is dropped rather than kept — the same rule the Matrix has had.

Empty means two things on this page, so it says which: nothing in the
season, or a window nobody has pulled yet. "Preview the sheet" is
"Print" now — the sheet is already here; what the print route adds is
A4 pages, page numbers and the key.

**The status pills are gone from Sales Historical** — All, draft,
submitted, approved, rejected. Nobody here sends a sales sheet for
approval, so four of the five always matched nothing and the fifth was
every row. The list is asked for once now rather than on every pill,
and `.rep-filters` and `.btn-chip.on` went with them, the second having
had no other user.

The workflow underneath is still there: each row carries its status, and
Send for approval / Approve / Send back still set it. Say the word and
that goes too — it reaches the API and the reports table, so it is a
bigger pull than the pills were.

**A Sign out button**, at the right of the front door's band and of
Browse's. There was no way out before: the session is kept in the
browser and lasts twelve hours, so somebody who clicked "Continue as
guest" once was a guest for the rest of the day, with the password
screen unreachable short of clearing site data. That is why it is on
Browse as well — a guest never sees the front door.

Signing out is this browser forgetting its token. Nothing is revoked
server-side because nothing is stored there: the token is signed, not
kept, and it expires on its own. It travels the same wire as an expired
token (`SESSION_EXPIRED`), so there is one path back to the login
screen rather than two. **The chosen season is not cleared** — it is how
the team works, not who they are. No confirmation either: it costs a
password to undo, and the screens holding unsaved work do not show the
button.

**And its band is the wordmark now**, the same as the Matrix and Sales
Historical: the front door is how you get from one board to another, so
the five links that put the whole app in the band of a screen one click
in are commented out with the rest. The routes still work.

The nav-band test had quietly stopped checking any of this: it read the
band with a regex, and a commented-out `<Link>` still looks like a link
to a regex, so every band hidden since 26 Nov was still "linking to
every other page". It strips the comments now, and the four pages with
deliberately bare bands state what they have left.

**The cards show a miniature of the sheet rather than an icon**
(`SheetThumb.jsx`): rows of Matrix cards with their two rules, a grid of
colour photos, a photo beside a money table, a table of sold quantities.
The shapes tell them apart faster than icons did. Drawn, not rendered
from data — the front door has to open instantly, and a real preview
would mean fetching a season before anything could be painted, then
showing near-empty boxes for a season nobody has filled in. The trade is
that a redesigned sheet has to have its miniature told, which is why they
are blocks and rules and nothing that pretends to be content.

### Changed

- **The season pickers are gone from the checklist and the design
  sheets**, which asked the question the front door already asked. Their
  bands now *say* which season instead, as a link back to the front door
  — a page that states the season without offering a way to change it
  sends people hunting for the picker that used to be there.
- **The Matrix kept its picker.** That is where seasons are compared — a
  sheet is read against last year's — and going out to the front door and
  back to do it is three clicks for one question. It holds no season of
  its own: picking there writes the app's, so the next screen opens where
  this one was left, and the band does not say it a second time.
- **Adding a season moved to the front door** with the picker it stood
  beside: that panel is the only screen that lists the seasons now, so it
  is the only one that can make one. Same `^[SF]\d{2}$` check, same
  landing in the season just made. Adding a *collection* stayed on the
  Matrix — a collection belongs to a season, and that is the screen where
  a season's blocks are worked on.
- **A new style still starts in the chosen season.**
- **The sales sheet's channel pill is gone.** It sat under every photo
  saying `000 ONLY` / `SY ONLY` / `BOTH`, while the number above the
  photo was already coloured by the same channel — the same fact twice,
  and the pill cost a row of height on a card that has to fit A4. The key
  now points at the number, and says what an uncoloured one means: BOTH,
  or nobody filled it in. BOTH was the one thing the pill said that the
  number does not, and the Matrix card had already made that choice
  deliberately — colouring the ordinary case would leave only the blanks
  unmarked.
- **Add is gone from the front door and from every band.** A style is
  added from inside the sheet it will sit in — `AddStyle`, on the Matrix
  Master grid, where the season and the collection are already decided.
  `/new` is untouched and still opens if you type it.
- **Sales Historical's band is down to the wordmark.** The
  row of sheets at the top of the page is how you get to the other
  matrices from there; the five band links put the whole app back in
  front of you one click in, which is what the Matrix hid them for.
- **A link still wins, and is adopted.** `/matrix?season=F29` opens F29
  whatever the app is set to — a link is somebody pointing at a particular
  sheet. It is written to the app's season rather than held on the page,
  so the band and the sheet cannot end up saying two different things.
- **A new style's season is checked against the list** before it is used.
  A code remembered from months ago may since have been deleted, and the
  editor would have carried a season with no row behind it.
- `SEASON_NAMES` in `PrintSheet.jsx` now reads `SEASON_WORD` from the new
  `season.js` instead of keeping its own copy of the same two words.

### Still open

1. **One page still has a season field, on purpose.** Browse searches
   across every season. Sales Historical lost its own and follows the app
   like the rest.
2. **A screen opened with no season chosen** says so and points at the
   main menu. That is only reachable by typing an address — the front door
   draws no cards until a season is picked.
3. ~~The hand-copied backend files~~ — **closed 1 Dec 2026.** The image
   was rebuilt (`up -d --build backend`) and `repo.py` in the container
   now matches the host byte for byte. Worth knowing for next time: in
   the dev stack it could not have drifted anyway, because
   docker-compose.dev.yml bind-mounts `./backend` over `/app`. The copies
   were drifting because that run was the production stack.
4. **Name both compose files in development.** `docker compose up -d
   --build backend` on its own is the production stack: it recreates the
   backend without `APP_DEV` (no DEVELOPMENT band), without `--reload`,
   and without the source bind mount. The dev stack is
   `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
   --build backend`. The "orphan container" warning the short form prints
   is the Vite container, which only the dev file declares — **never
   answer it with `--remove-orphans`**, which deletes the dev frontend
   on :5174.
5. Everything else v1.1c left open: Checklist and Design still hidden
   (Browse and Sales Historical came back on 30 Nov and 1 Dec); the pens
   not drawn from the channel; nothing imported into `whs_channel`; the
   five unexplained legend keys.

---

## v1.1c — the SY-AV sheet, and a photo per colour

**2026-11-28** · base `3bb336f` · commit hash to be filled in

Another letter rather than v1.2. It is still the walkthrough: two things
that were hidden come back, and the sheet the team asked for next gets
built. The next whole number is for the next phase — rename this if the new
sheet feels like one.

### Added

**The SY-AV Matrix**, a third sheet beside Matrix Master and Pricing Matrix.
The Master sheet shows a garment; this shows what is available to sell on
SY, which is a *colour*. Columns are styles, in the Master sheet's own order
and numbering, so a column here is the same column there; down each column
are that style's SY colours, one framed photo each.

- **The colour's own channel decides, not the style's.** A garment sold both
  ways can have one colour that only goes to wholesale, and that colour is
  not on SY. `SY ONLY` and `BOTH` are on the sheet; `000 ONLY` is not.
- **A colour with no channel recorded is left off by default**, because
  nobody has said it sells on SY. That is every one of the 3,582 imported
  colourways, so a tick box shows them — and the sheet labels each one
  *channel not set* rather than passing silence off as an answer. Without
  the box the sheet opens empty and reads as broken rather than unfilled.
- Read-only except for the photos. Everything else about a colour is edited
  where it is edited — the Matrix card and the style editor — and a third
  place to change it would be a third place to disagree.
- The columns scroll sideways. A season runs to sixty styles and no screen
  is sixty columns wide. Every cell is the same height, so the rows line up
  across the sheet without any cell knowing about its neighbours.

**A photo per colourway.** `style_colorways.photo_url` (migration
`0033_colorway_photo`), beside `styles.photo_url` and not instead of it.

- **The main photo is the first colourway's photo.** That is the colour the
  team shoots, so for that one colour the style's picture is not a stand-in,
  it is the answer — it shows on the SY-AV sheet and in the editor when the
  first colour is picked. Every other colour shows its own or shows none: a
  picture of the garment in BREAKER WHITE says nothing about KHAKI.
  (`colorwayPhoto`, in the new `photo.js`.)
- **First means first in the STYLE's list**, not first on the sheet drawing
  it. The SY-AV sheet filters to the colours sold on SY, and if the first
  colourway is 000-only then the colour at the top of that sheet is the
  second one — which the main photo is not of.
- The Add / Replace button says what it will do to the **colour**, not what
  is on screen. The first colour shows the garment's photo and still has
  none of its own, so it reads *Add photo*.
- Uploaded from two places, as asked: click a frame on the SY-AV sheet, or
  pick the colour from the dropdown above the photo in the style editor.
- Same uploads volume, same resize, same immutable random name as a style
  photo — the two routes now share one `_store` helper so they cannot drift.
- **The colour travels as a query parameter, not a path segment.**
  "KHAKI/BREAKER WHITE" is an ordinary colourway name, and a `%2F` inside a
  path is normalised or refused by proxies and servers before any route
  sees it. Tested against a real slash-bearing colourway.
- Named, not numbered: `save_style` deletes and re-inserts the colourway
  rows on every save, so an id the browser held would be stale by the time
  it uploaded. For the same reason `photo_url` is **carried** across that
  rewrite and never read from the payload — the editor has no field for it,
  and a save that took it from the form would blank every colourway photo
  the moment an older client saved.
- `matrix_rows` gains `colorway_photos` and `colorway_channels`, both
  colour → value maps with the unset colours simply absent.

### Changed

- **Narrowing a style to one channel takes its colours with it.** Tick the
  style down to SY ONLY or 000 ONLY and every colourway is set to the same
  thing — every colour of an SY-only garment sells on SY, and ticking that
  out fourteen times by hand is how a column stays empty.
  - **Widening back to BOTH does not blanket them with BOTH.** BOTH is not
    a fact about a colour just because it is one about the garment. It puts
    back what each colour was before the narrowing, so a misclick costs
    nothing. Clearing both boxes restores too: "nobody has said" is as
    un-single-channel as BOTH is.
  - A colour edited **by hand after** the narrowing keeps that edit. Only
    colours still holding exactly what the cascade gave them are put back —
    a typed answer outranks a remembered one.
  - Narrowing twice keeps the **first** memory. SY ONLY, then 000 ONLY,
    then BOTH lands on what was there before any of it.
  - The memory lives in the open editor, not the database, and a save or
    loading another style drops it. Nothing records what a colour's channel
    used to be, and keeping it across styles would widen one style's
    colours against another's.
  - The rule is `cascadeChannel` in `channel.js`, pure and keyed by
    colourway name. The editor calls it **outside** the state updater: it
    returns a memo to keep, and an updater that writes a ref runs twice
    under StrictMode — the second pass would see the memory spent and hand
    back the unrestored list, so widening would silently do nothing in
    development.
  - **This is what will finally fill `whs_channel`** for colours somebody
    touches. For the rest, see below.
- **A colour of a one-channel style now READS as that channel**, without
  anything being written. The cascade only fires when somebody clicks the
  style's boxes, which does nothing for the 3,582 colourways already in the
  database under styles that were already SY ONLY — and nobody is going to
  open 301 styles to click a box confirming what the style already says.
  - `effectiveChannel` in `channel.js`: a blank colour inherits a SY ONLY
    or 000 ONLY style's channel, because there is nowhere else for it to
    go. A style on BOTH, or with no channel, settles nothing — those leave
    the question genuinely open. A colour that states its own channel keeps
    it, contradiction and all.
  - The editor's boxes and the SY-AV sheet both read it, so the **702
    colours of the 301 SY-only styles are on that sheet already**, without
    the toggle and without a backfill.
  - **It is a reading, not a write.** The column stays blank until somebody
    clicks. Pinned both ways: the editor never sends an inherited value as
    though the colour had stated it, and the server has no fallback either.
  - On a one-channel style **both** colourway boxes are now fixed, not just
    the barred one — there is no exception a colour could be, and a tick
    that springs straight back is worse than one that cannot be clicked.
    A disabled box that is ON keeps its full weight; fading a ticked box
    would read as "off and unavailable", the opposite of what it means.
- **Every photo frame now behaves the same way.** Double-click opens the
  style; hovering brings up an **Add photo** button. The Matrix card
  already worked like this — the Pricing Matrix card had the double-click
  but no way to add a picture, and the SY-AV cell had neither: the whole
  frame was the file picker, so a single click anywhere on a photo threw up
  a dialog nobody asked for.
  - The Pricing Matrix uploads the **style's** photo — the same
    `styles.photo_url` the Matrix card and the printed sheet draw, through
    the same route. Not a third way in.
  - The SY-AV cell uploads that **colour's** photo, as before.
  - Both buttons appear on hover **and on keyboard focus**: a control that
    exists only under a pointer cannot be reached by tab. Neither prints.
  - `.pmx-photo-add` and `.sy-add` are their own classes rather than reuses
    of the Matrix card's `.sheet-photo-add` — the card's frame is twice the
    size and its button is sized for it. The shared look is written once so
    the two small ones cannot drift.
  - The pill clips inside its frame rather than pushing out of it: the
    Pricing Matrix runs twelve cards across a page, so the narrowest frame
    is about 118px.
  - **Every file input is hidden with the `hidden` attribute**, not with a
    class. One hidden only by the project stylesheet renders as the native
    "Choose File | No file chosen" across the middle of the photo the
    moment that stylesheet is late, missing or overridden — which is what
    the Pricing Matrix did on its first outing, because the dev server's
    watcher had missed the CSS. `hidden` is the browser's own
    `display: none` and needs nothing loaded. Pinned across all four files
    that have one.
- **Color Board is back on the front door**, as the third card — renamed
  from Color Table, and pointing at **color-board.pt-infashion.com** rather
  than at PDM's own `/colors` screen. The colour work lives in its own app
  for now.
  - An `<a href>`, not a router `<Link>`. A `<Link>` aimed at an address
    the router does not own goes nowhere at all, silently.
  - Same tab: it is a destination, not something looked up beside what you
    were doing, and the front door has no unsaved work to come back to.
  - `/colors` is untouched and still opens if you type it. The card is
    simply not the way there any more.
- **Pricing Matrix is no longer hidden.** The tab and the line under it are
  back; the route always worked. Nothing else was hidden on that screen.
- **On the Pricing Matrix, LINE is now WHS, and a SALE row sits under
  RETAIL.** The row was called Line while the column behind it is
  `whls_line_price_usd` and the style editor's Pricing section calls the
  same figure Wholesale — two names for one number on two screens is how
  somebody types it into both.
  - SALE needed no new column and no migration: `final_sale_price_usd`
    already exists, `matrix_rows` already selects it, the editor already
    edits it as *Sale Price*, and `_MATRIX_MONEY` already lets the sheet
    write it. It had simply never been on the sheet, next to the retail
    price it is marked down from. Empty on all 1,467 styles so far.
- **The finishing picker says what FAF and FAH stand for.** Finishing at
  factory and finishing at home. It read "FAH — take home", which sounds
  like a perk rather than like where the work is done. The 0006 migration
  had it right all along; only the screen was wrong, and a test now holds
  the two in step.
- **In the style editor, the dropdown above the photo now picks the photo.**
  It already chose which colourway's yarns to show; it now also chooses
  which picture the pane draws, and the button says which one it is about
  to replace — "Change photo of AZURE SLATE", not "Change photo".
  - **There is no separate "Main photo" entry.** The dropdown is a list of
    colours and nothing else, because the garment's photo IS the first
    colour's. Picking the first colour reads and **writes**
    `styles.photo_url` — the picture the Matrix card and the printed sheet
    draw — rather than making a second one in the colourway column that
    would silently cover it. Only a colour that is not the first gets a
    photo of its own.
  - The first colour is the default, so the yarn list under the dropdown
    shows on open exactly as it always did.
  - Colourway photos upload **after** the save, not on pick: a colour typed
    in this sitting has no row to attach to until the save creates it.
- **One long colourway list no longer stretches a whole collection.** The
  main band is padded so the red rule under it is straight; the figure used
  to be the tallest band in the *block*, so a style with fourteen colourways
  left every card in its collection with a column of blank rows — rows above
  it included, which that style is nowhere near and never seen beside.
  - It is now the tallest band in the **grid row**, which is the only place
    the rule has to be straight: the cards you can see side by side.
  - That needs the column count, and the track is `repeat(auto-fill,
    minmax(160px, 1fr))` — the browser's decision, not the stylesheet's. A
    new `SheetGrid` reads it off the laid-out element (`getComputedStyle`'s
    `grid-template-columns` resolves to one entry per column) and watches it
    with a `ResizeObserver`.
  - **So the rule re-aligns when the grid rewraps.** That is the trade, and
    it is the right way round: a rule straight across a row you can see
    beats one straight across a collection you have to scroll. The old code
    chose the other way on purpose, and the comment saying so is replaced.
  - The observer watches the grid's box, so taller cards fire it too.
    Setting state only on a *changed* count is what keeps that from looping.
  - Before the first measurement every card asks for its own height and none
    is padded — the safe thing to draw for one frame.
- `sheet` in the URL now carries whichever sheet is not the default, rather
  than naming `pricing`, so all three can be linked to.

### Deleted

Nothing.

### Not done

**No ply or CHUNKY chip on the SY-AV cells.** The workbook puts one on every
picture, and it looks derived from the style name — CHUNKY if the name says
chunky, otherwise "1 PLY". The app has `styles.ply`, and it is **null on
1,463 of 1,467 styles**, so a chip drawn from the data would be blank almost
everywhere, and a chip drawn from the name would be a guess baked into the
sheet. Say which it should be and it is a few lines.

### Tests

9 under *the red rule lines up with the row, not the collection*:
`rowMainRows` groups a block of five into rows of three and of two and takes
the tallest in each, treats a width wider than the block as the old
whole-block figure, pads nothing before the grid has been measured, and does
not trip on an empty block. Plus four on the wiring — Matrix works out no
per-collection figure any more, each card gets its own row's, the count is
measured rather than assumed, and an unchanged count sets no state.
Mutation-tested by taking the tallest in the block again and by dropping the
unmeasured guard — three pins failed.

14 under *SY-AV shows a colour, not a garment*: the filter keeps SY ONLY and
BOTH and drops 000 ONLY, the toggle adds only what is UNSAID and never what
was ruled out, an all-unset sheet is empty by default, the page offers three
sheets with master left out of the URL, the Pricing tab is back, the upload
route keeps the colour out of the path and the client encodes it into the
query, and a save carries `photo_url` over without ever reading it from the
payload. Mutation-tested by making the filter accept any stated channel and
by dropping `photo_url` from the save's carry-over — five pins failed.

11 under *the main photo is the first colour's photo*: the first colour
falls back to the garment's picture and no other colour does, a colour's
own always wins, a style with no photo gives nothing away, the sheet asks
the style's own list rather than its filtered column, and Add vs Replace is
decided by the colour's own photo. Four more on the editor: it offers no
separate main photo, it knows which colour the garment's picture is of,
only a colour that is not the first gets one of its own, and the first
writes the style photo instead. Mutation-tested three ways — letting every
colour borrow the garment's, taking "first" from the sheet instead of the
style, and letting the first colour make a second picture.

4 under *a hidden file input is hidden by the browser*: every file input
in the app carries the attribute, not just a class.

12 under *every photo frame behaves the same way*: all three frames open
the style on a double-click and carry their own add button, the SY-AV frame
is no longer the file picker itself, both new buttons show on hover and on
focus, neither prints, and the pricing card uploads the style photo rather
than inventing a route. Mutation-tested by giving the pricing button the
Matrix card's class.

5 under *the front door*: the colour app's address is written once, the
card is an anchor rather than a router Link, it says Color Board, nothing
on the page still points at the built-in screen, and `/colors` is still
routed. Mutation-tested by making it a `<Link>`.

12 under *a colour of a one-channel style inherits it*: the inheritance
fires for SY ONLY and 000 ONLY and for neither BOTH nor unset, a colour's
own word always wins, the SY-AV sheet reads it the same way, nothing is
written on either side of the wire, and the settled box is fixed rather
than offering a choice that is not there. Mutation-tested by letting BOTH
leak through the inheritance and by making the settled box clickable again.

16 under *narrowing a style takes its colours with it*: the cascade sets
every colour and remembers each one exactly, widening to BOTH or to nothing
restores rather than blankets, a hand edit after the narrowing survives
(including when it happens to match what the restore would write), a second
narrowing keeps the first memory, widening with nothing outstanding does not
even rebuild the list, a style with no colourways is not an error, a colour
added during the narrowing goes back to nothing said, and the editor
cascades outside the state updater. Mutation-tested three ways — blanketing
on widen, letting the second narrowing overwrite the memory, and restoring
over hand edits — nine pins failed between them.

10 under the pricing sheet's existing block: the stack reads FAF/FAH, WHS,
Retail, Sale, FAF/FAH, NO X/L in that order, nothing still says Line, Sale
is the column the editor calls Sale Price, and **every money row's key is
one `_MATRIX_MONEY` accepts** — a row on this card is editable, so a key
the server would not take is a blur that silently fails. Mutation-tested by
giving the Sale row a plausible-but-wrong key, which the cross-check caught.
Three of the ten are the finishing picker: it spells both letters out, it
says the same as the migration that made the column, and no "take home"
survives anywhere it is drawn.

One existing pin was updated rather than added: the URL assertion named
`pricing`, and there are three sheets now.

**542 passing in all**, `npx vite build` clean.

The backend was exercised against the live database on a scratch style:
a photo attaches to a named colour, a colour the style has not got is
refused, `load_style` returns it and leaves the other colour alone, it
survives a save that never mentions it, and `matrix_rows` hands the sheet
both maps with unset colours left out. The real HTTP route was then run
against a real colourway whose name contains a slash — upload 200, file
served 200, a bad colour 404. Scratch style deleted, test photo deleted,
all 3,582 colourways back to no photo.

### Still open

1. **The backend container is running hand-copied files** — `repo.py`,
   `uploads.py` and the new migration went in with `docker compose cp`.
   The migration is **already applied to the database** and stays applied;
   the Python does not survive a recreate. Run
   `docker compose up -d --build backend`.
2. **Browse, Report, Checklist and Design are still hidden** on the home
   page and in the top band, and so is the band's own Color Table link —
   only the home-page card came back, and it goes to the separate app, not
   to `/colors`. Pricing Matrix was unhidden in full.
3. Everything v1.1b left open: the pens not yet drawn from the channel,
   nothing imported into `whs_channel` (which is also what the SY-AV filter
   needs), the five unexplained legend keys, and the v1.1 carry-overs.

---

## v1.1b — channels on the colourway, and a sheet you can strip down

**2026-11-28** · base `9b39985` · commit hash to be filled in

A letter rather than v1.2, because nothing here changes what the project is
doing: it is the same screen-at-a-time walkthrough v1.1 began, two days
further on. The next whole number is for the next phase.

v1.1 ended with the colourway pens specified but half of them undrawable:
the legend said pink meant "new colour, 000 only" and the app had nowhere to
record that a colour was 000-only. The bulk of this version gives that fact
a home, and the rest is what the walkthrough turned up along the way — two
switches on the print toolbar, a one-channel card that no longer draws a
half it cannot use, and a layout gap that turned out to be a real bug.

### Added

**A channel on each colourway**, in the style editor's BOM section beside
Remove: two tick boxes, SY and 000, in the channel's own colours. A garment
sold on both channels can still have one colour that only goes to wholesale —
which is exactly what the pink pens on the Matrix card mean.

- **A box the style does not sell through is shut, not merely faded.** A
  colour cannot go where the garment does not. A style with no channel
  recorded bars nothing, because most rows are in that state and shutting
  every box on all of them would make the control look broken.
- A disabled box still shows its stored value, so a style narrowed to one
  channel after its colours were set reads as the contradiction it is rather
  than quietly losing what it said.
- A colour just typed in starts with **no channel**, not with both ticked.
  "Nobody has said" is the truth about it; BOTH is an answer nobody gave.

**Checklist and Details switches on the print toolbar**, beside the style
count. Either one unticked takes that block off every card on the sheet: the
prepared-steps chips, and the attribute rows at the foot. Both on by default,
and off is carried in the URL (`?checklist=0`, `?details=0`) rather than in
React state — the toolbar is `display: none` when printing, so a sheet set up
a particular way has to be a link.

- The row estimate is told about it. `cardHeightMm` drops the blocks it is
  not printing, so the "needs more rows than fit" warning stops budgeting
  for ten attribute rows that are switched off and telling the operator to
  halve a page that would have fitted.
- `SheetCard` gained a `details` prop, defaulting to on. The checklist needed
  nothing new: it already draws nothing for an empty `steps`.

**What three of the four hand pens mean**, as a *Misc* block at the foot of
the legend's Colourway font colour section:

| pen | meaning |
| --- | --- |
| blue | Discontinued colour for SY |
| purple | Year round colour |
| red | Hold colour for SY |

- Nothing derives these — someone picks them by clicking a colourway name —
  so the legend is the only record of what they mean. The same four
  meanings are written above `COLORWAY_MARKS` in `SheetCard.jsx`, where the
  pens are applied, and a test pins the two to stay in step.
- They match where the card already offers them (`ZONE_PENS`): purple
  between the rules, red and blue below the red rule — and two of the three
  are about SY, which is the band under the red rule. That agreement is
  evidence the model is right, not a coincidence worth leaving unremarked.
- **Magenta stays out of Misc.** It is the pink in the band grid — "new
  colour, 000 only" — so it answers the same two questions as the
  green/black base rather than saying something extra. All four hand pens
  are now accounted for.
- The legend writes the hexes out by hand rather than reading them from the
  stylesheet, so a pin compares each Misc swatch against `--pen-*` in
  `styles.css`. A pen recoloured there and not here would leave the key
  describing a colour the card no longer draws.

**`frontend/src/channel.js`** (new). `channelOf`, `channelParts` and
`styleAllows` — one vocabulary for the style, the colourway and the card. The
words "BOTH" / "SY ONLY" / "000 ONLY" are now written out in three places
(this file, `SheetCard.jsx`, `repo.py`), and the tests compare the three lists
rather than trusting them.

### Changed

- **`style_colorways.whs_channel` is now written by the editor.** It had been
  carried over blindly on every save — `save_style` deletes and re-inserts the
  colourway rows, and restored the old value because "the editor never had"
  it. It does now. A payload that omits the key still means "leave it alone",
  so a client that does not know the field cannot blank it; an empty string
  means "nobody has said", which is a real answer and not the same as BOTH.
  A value outside the vocabulary is refused rather than stored.
- `load_style` returns each colourway's `whs_channel`.
- `CheckBox` takes `disabled` and `title`.
- The legend's keys were rewritten with the team several times: the pens are
  set out band by band, no key names its own colour, sections are ruled off,
  the panel is 520px with the keys in two columns, the repeat rings are drawn
  as rings rather than fills, and a yellow ring was added for "not sure it is
  a repeat".
- **Bands 1 and 2 share one heading.** They take an identical set of four
  pens, and printing the set twice invited the reader to hunt for a
  difference that is not there — and left two lists to keep in step the next
  time a pen changes. A heading can now carry `also`, a second band name
  under the first with an "&" between them.
- **A black X now sits inside every filled repeat dot**, on the card and in
  the legend — the mark the Matrix Master workbook puts there. Drawn as two
  percentage-sized bars so it scales with the dot, which is 9px on the printed
  sheet, 12px on the Matrix screen and 7px in a one-row block.
- **A one-channel card no longer has a half it cannot use.** An SY-only style
  used to draw all three bands and strike out the colours above the red rule.
  It now draws one band — the SY-ONLY list — with no sample band, no 000 list
  and no black rule above it. A 000-only style loses the band below the red
  rule, and keeps its sample colour: the sample band and the 000 list are the
  same half of the card, not a third thing.
  - **The colours are folded, not dropped.** `byZone` hands a hidden band's
    colours to the band standing in its place, so they read under the red
    rule instead of disappearing. This is not optional: of the **301 styles
    marked SY ONLY, not one has a colour below the red rule** — the bands
    were filled in before the channel was, so hiding without folding would
    have emptied 301 cards.
  - The fold is a reading, not a migration. `style_colorways.zone` is left
    alone, so a style put back on both channels reads as it always did.
  - `mainRowCount` returns 0 for a card that does not draw its main band, so
    an SY-only style no longer makes every other card in its block pad out
    blank rows for a band nobody sees.

### Fixed

**The gap under the sample colour.** `.sheet-colours` has `flex-grow: 1` so
the colour list absorbs the card's free space and the blocks below it sit at
the bottom, lining up across a row. That rule was written when the list was
one `<ul>`. It is three now, and three growing flex children *share* the free
space — so a short card opened a gap under the sample colour and another
under the band between the rules, in the middle of the list where they read
as mistakes rather than as slack. Only the last band drawn grows now, which
puts the space under the whole list where there is nothing to look at. This
was on the Matrix screen as well as the printed sheet; taking Details off
just made it impossible to miss.

### Deleted

Nothing.

### Tests

13 new assertions in `frontend/test/sheet.test.mjs` under *a colourway has a
channel of its own*: the three vocabularies agree, empty is not BOTH,
`channelParts` is the exact inverse of `channelOf` for all four combinations,
and `styleAllows` shuts the right box. Two were mutation-tested — dropping a
word from the server's list, and making an unset style shut both boxes — and
both pins failed as they should.

12 more under *the sheet can leave blocks off the card*: the toolbar offers
both boxes, both default to on, off goes to the URL, the card is handed an
empty step list and a `details` prop, and switching a block off makes
`cardHeightMm` smaller and `rowsThatFit` no smaller. Mutation-tested by
un-telling `cardHeightMm` about the blocks, by defaulting Checklist to off,
and by ungating the attribute rows — four pins failed between them.

16 more under *an SY-only card has no 000 half*: `allowsZone` and `showsZone`
part company exactly on the sample band of an SY-only style; the fold moves
every colour under the red rule in alphabetical order and leaves
`colorway_zones` untouched; the same style on BOTH reads as three bands
again; the 000-only mirror folds the other way and keeps its sample colour;
and `mainRowCount` is 0 for a band that is not drawn. Mutation-tested by
switching the fold off and by folding into the wrong band — three pins failed
each time.

3 more under *only one colourway band takes the slack*: a band does not grow
on its own account, the last one drawn does, and the colourway list is the
only `<ul>` on the card — which is the assumption `:last-of-type` rests on,
and a second kind of list would quietly steal the slack back. Mutation-tested
by restoring `flex-grow: 1` on every band.

7 more under *the legend says what the hand pens mean*: Misc carries exactly
the three non-grid pens in that order, each swatch equals the matching
`--pen-*` in `styles.css`, magenta is in the grid rather than in Misc,
`SheetCard.jsx` records the same meanings, and bands 1 and 2 are one heading
with the four pens written once. Mutation-tested by nudging a hex by one
digit and by splitting the heading back in two — four pins failed.

Total for this version: **51 new assertions**, 449 passing in all,
`node frontend/test/sheet.test.mjs` green, `npx vite build` clean.

The backend was exercised against the live database through the real
`save_style` / `load_style` path on a scratch style, since no unit harness
reaches it: a new style saves and reads back each colour's channel, an edited
one is written, an emptied one is cleared, an omitted key does not blank it,
and a word outside the vocabulary is refused. The scratch style was deleted
and all 3,582 colourways are back to a null channel.

### Still open

1. **The pens still are not drawn from the channel.** The data is now
   capturable, but `penOf()` in `SheetCard.jsx` still offers four hand pens
   with no recorded meaning (magenta, purple, red, blue) instead of deriving
   green / black / pink / light pink from *new-or-repeat* × *000-only*. There
   is no light pink pen at all. That is the remaining half of the legend.
2. **Nothing has been imported into the new column** — all 3,582 colourways
   still have a null channel, so the facts have to be typed in or imported
   before the pens could show anything.
3. **The backend container is running a hand-copied `repo.py`.** It was pushed
   in with `docker compose cp` to test, and survives a restart but not a
   recreate. Run `docker compose up -d --build backend` to bake it in.
4. **Browse and Report are still hidden on the front door.** Unhiding them
   was asked for and is not in this commit — it is uncommenting two blocks in
   `Home.jsx`, but the same `a44b14e` also hid things in `Matrix.jsx`,
   `StyleEditor.jsx`, `repo.py` and `yarn_names.py`, and pinned the hiding in
   the tests, so what else sits behind those two words has to be read first.
5. **Five legend keys still have no meaning recorded** — the three
   highlighter-bar colours (green, amber, blue) and the purple band with its
   star. The four colourway pens are no longer among them. The rows are
   commented out at the foot of `LEGEND`, ready to fill in.
6. Carried over from v1.1: `APP_PASSWORD` on the VM, the username question,
   the surplus `.xlsx`, the other pages' band links, and what "Done" means on
   the checklist.

---

## v1.1 — the team walkthrough

**2026-11-27** · commit `9b39985` · base `07ce3cc`

The phase this cuts: the app stopped being built for the people building it
and started being shown to the people who will use it. v1.0 was the whole
surface; the two `hide features` commits narrowed what the front door offers;
this version makes the two screens that are still showing — **Matrix Master
Layout** and **Matrix Master Attributes** — stand on their own in front of
someone who has never seen them.

### Where it starts

The boundary is `07ce3cc`. The two commits named `hide features`, immediately
before it, did this, and are **not** part of v1.1:

| Commit | What it hid |
|---|---|
| `a44b14e` | Five of seven home cards; the band links on Matrix and the style editor; the Pricing Matrix tab. Also fixed the doubled yarn label (`YST YST RED PAPRIKA - 893 - 893`) and removed the unused `yarn_label()` helper. |
| `07ce3cc` | The database name and reset warning in the DEVELOPMENT banner. |

Nothing there was deleted — every route still works, and every hidden block is
commented out in place with the date and the reason.

### Added

**A Legend on the Matrix Master Layout tab** — `frontend/src/sections/LegendKey.jsx`
(new, 153 lines). A second floating panel under the TBD tray, saying what the
colours and marks on a card mean. Collapsible, remembered per browser, hidden
when printing.

Its contents are one array, `LEGEND`, written by hand — nothing is read from
the database. 17 keys are filled in, all of them read off the card code and
`styles.css`:

| Group | Keys |
|---|---|
| The number | pink = 000 only · red = SY only · white = both |
| Above the photo | the two repeat circles, filled / hollow / orange-ringed, and "no circles = not a repeat" |
| Colourways | the three bands and their rules · yellow vs grey row · green vs black name |
| At the foot | filled vs outlined step chip |

**Column filters on the Matrix Master Attributes grid** —
`frontend/src/components/ColumnFilter.jsx` (new, 205 lines). The funnel the
workbook has, on every column header: sort A→Z / Z→A, a search box over the
values, and a tick list of every distinct value. `(Blank)` is a real, tickable
value, because "which styles still have no Construction" is what this grid gets
asked most.

Behaviour worth knowing, all of it deliberate:

- Filtering one column narrows the choices offered in the next, as Excel does —
  but a value a column already keeps stays in its own list, so nothing can be
  ticked off and then be impossible to tick back on.
- Unticking the last value returns the column to **no filter**, not to a list
  that happens to name every value. A style added tomorrow appears without
  anyone clearing anything.
- Sorting and filtering belong to the Attributes grid alone. The Layout tab
  keeps the arrangement the team saved.
- A bar above the grid says how many styles are showing and how many columns
  are filtering, with one **Clear filters** button — with thirteen columns
  scrolling sideways, the column doing the filtering is usually off screen.

**`PDM FEATURE CHECKLIST.gs`** (new, 237 lines, project root). A Google Apps
Script that builds the team's feature checklist as a native Google Sheet —
64 features across six apps, a Status dropdown, the Features cell greying on
Done and staying yellow otherwise, and a Progress tab counting each block. Run
once against the sheet; it rebuilds both tabs from scratch, so it is not to be
re-run after PICs are filled in.

The live sheet is `14nGCueDTUQ6zSL7paNVj9Mz6JZdML2uhBtTAPGEY_ZU`. It has since
been edited by hand: PICs assigned, **Color Table renamed to Yarn Automation**,
and the repeated App names cleared so each shows once per block. The Progress
tab was rewritten to count by row range rather than by App name, because
clearing those names broke the `COUNTIFS` the script generates. **The script
and the live sheet have diverged — the sheet is the real artefact.**

### Changed

- **The TBD tray no longer positions itself.** `.tbd-tray` lost its own
  `position: fixed` / `top` / `right` / `z-index` and now sits in a new
  `.float-stack`, a fixed column holding both hovering widgets. The tray's
  height changes as styles are parked, so anything pinned under it by its own
  `top` would overlap it or leave a hole. Add a third widget by putting it in
  the stack; nothing needs measuring.
- **`compare` and `cellText` were lifted out of the `Matrix` component** to
  module scope and exported, so the drift pins can import the real functions
  instead of copies of them.
- `frontend/src/styles.css` — +229 / −10. `.float-stack`, `.legend-*`,
  `.colf-*`. All three hidden when printing.
- `frontend/src/pages/Matrix.jsx` — +160 / −19.

### Fixed

- **Z→A sorting put blanks first.** The sort direction was applied by negating
  the comparator, which flipped the blanks-last rule along with everything
  else. A blank is the absence of an answer, not the smallest one, so it
  belongs last whichever way the answers run. The direction is now applied
  inside `compare`. Found by a test written against the new code, before it
  reached anyone.

### Deleted

Nothing. No file, route, column or behaviour was removed in v1.1.

### Tests

`frontend/test/sheet.test.mjs` — +40 lines, four new pins under
*the Attributes grid sorts the way a spreadsheet does*:

- A→Z reads the numbers inside the words (`3GG` before `12GG`)
- Z→A reverses them
- A→Z puts blanks last
- **and Z→A puts them last too, not first** — the pin for the bug above

Each was mutation-tested: the exact original negation was reintroduced and the
blanks pin failed on it. The pins import the real `format.js`, because a
`toFixed()` stand-in rounded `0.2435` down to `0,243` — which is the very thing
`roundFixed` exists to get right, so a pin built on the stub would have
asserted the bug. Full suite passes.

### Still open

1. **Five legend keys have no meaning recorded** — the three highlighter-bar
   colours, and the purple band with its star. They are applied by hand and
   the app stores no meaning for them, so only the person marking them can
   say. They sit commented out at the foot of `LEGEND`.
2. **The colourway name pens are specified but not implemented.** The meanings
   were given on 2026-11-28 and written into `LEGEND`: green = new colour,
   black = repeat (SY + 000), pink = new but 000 only, light pink = repeat but
   000 only; below the red rule, green and black only, since that band is
   SY-ONLY by position. Two facts crossed, not four unrelated pens.

   Green and black already work — `penOf()` derives them from `new_colorways`.
   **Pink and light pink are not drawn at all.** The app instead offers four
   hand pens with no recorded meaning (magenta, purple, red, blue, two per
   band), and the "000 only" half of the rule has nowhere to live:
   `style_colorways.whs_channel` and `.sell_restriction` exist for it and are
   **empty on all 3,582 rows**. Making the screen match the legend means
   deriving the pen from the two facts and importing or capturing 000-only.
   Only 7 hand marks exist in the whole database, so changing the palette
   costs almost nothing.
3. **`APP_PASSWORD` on the VM** — the team was given `admin123`. Unless the
   VM's `.env` says so, that password does not work.
4. **No username field exists.** The login takes one shared password. Whether
   to add a real `admin` box, or go straight to company-domain sign-in, is
   undecided.
5. **`PDM FEATURE CHECKLIST.xlsx` is still in the project root**, superseded by
   the Google Sheet and kept only as a backup.
6. **Band links on the other pages still point everywhere** — Browse,
   Checklist, Report, Color Table and Design were not narrowed the way Matrix
   and the style editor were.
7. **What "Done" means on the checklist** — built, or usable with real data.
   Several IM Master rows are marked Done while the measurements, trims,
   photos, the eleven Matrix attribute columns and the S25–F26 season rates
   are all still empty.

---

## v0.1 — design complete, nothing built

**2026-09-21** · commit `c3ac3a8` · 21 commits · 16 documents · 4,794 lines

The state of the project **before testing the plan**. Everything here is design
and the evidence behind it. **No database, no code, no data has been created.**

### What v0.1 rests on

Four full seasons were profiled with one method, plus the embedded F25 price
sheet and the Matrix Master workbook:

| | F25 | S26 | F26 | S27 |
|---|---|---|---|---|
| Season number | 55 | 56 | 57 | 58 |
| Header row | 61 | 57 | 54 | 57 |
| Columns | 259 | 254 | 236 | 255 |
| Styles | 325 | 270 | 311 | 222 |
| **Formula columns** | 94 | **88** | **88** | **88** |

Everything below was measured in those files, not assumed.

### What was established

- **The model is stable.** Exactly 88 calculated columns, three seasons running.
- **The calculation chain is fully decoded** — every cost, duty, freight, landed
  cost and margin, back to ~35 rate cells.
- **Rates change occasionally, not every season** — labour 32,687 → 35,061 →
  35,061 → 37,607; exchange rate held three seasons then moved.
- **Column letters are unusable.** 247 of 254 headers moved inside S27 in three
  months. Header text is nearly stable.
- **Collections live in banner rows**, not a column, and close the block above.
- **`season_number` = 2 × YY + 4 (Spring) / + 5 (Fall)** — verified on four seasons.
- **The SKU is generated and embeds the season**, so the same style has a
  different SKU every season.
- **Identity drifts in every direction** — names renamed, numbers reused,
  48–60% of a carried style's colour tags do not survive the season.
- **Substitutions are scoped to a style**, and are almost never recorded: one
  instance (`YCA INDIGO - 860 (INDIA SEA SUB)`) in four seasons.
- **F26 lost the size column.** Three of four seasons record it; F26 alone doesn't.

### Decisions taken

| # | Decision | Where |
|---|---|---|
| 1 | **Store inputs, calculate the rest** — the 88 formula columns become a view | `schema.md` §1 |
| 2 | Every table keyed on its **own identity id**; no business value is a key | `schema.md` §4.0 |
| 3 | **Wholesale and SY are separate price tracks**, both required | `schema.md` §4.3 |
| 4 | `season_number`, `code` and `name` are **generated** from type + year | `schema.md` §4.1.1 |
| 5 | **19 tables, 5 views, ~190 columns** | `schema.md` §11 |
| 6 | Empty-box weight: **match the sheet first**, fix it as a visible change | `schema.md` §8 |
| 7 | Material cost: **one price per style**, for parity with the sheet | `schema.md` §8 |
| 8 | Substitution: **one "Sub to" field** now; notice/event model deferred | `identity.md` §6 |
| 9 | **Keep the existing React front end**; replace Node/SQLite with Postgres + FastAPI | — |
| 10 | The **Salesforce feed is the first deliverable** — no entry screens needed | `schema.md` §10 |
| 11 | **Operator** runs the IM and the Matrix, so the app becomes where they work and exports the same outputs | — |

### Still open

1. **Who sets prices** — Operator, or does it hand off (the Matrix legend says
   price problems go to Bu Novi)?
2. **Which integration model**, pending the user review — app as the source, or
   app alongside the sheet.
3. When a colour is substituted mid-season, does the **old tag stay sellable**?
4. **How far back to link products** — S26 onward, or the archive back to 2006.
5. Host and port for deployment.
6. What `sub group` means — the one field with no evidence anywhere.

### Deliberately not in v0.1

- No migration, no schema created, no data loaded.
- No adoption document — it waits on the user review.
- The substitution notice/event model — deferred to one field.
- Any import of S26 / F26 / S27.

### The documents

| Document | Lines | What it is |
|---|---|---|
| `prd.md` | 213 | Why, who for, what's in and out |
| `strategy.md` | 228 | Phases with checkable exit criteria |
| `schema.md` | 930 | **The schema** — tables, columns, calculations, open decisions |
| `identity.md` | 286 | Why a stable key is the point; substitution |
| `season-drift.md` | 205 | What changes between four seasons |
| `columns.md` | 509 | The original column-by-column profile |
| `matrix-master.md` | 208 | The range review, and how it fits |
| `plan.md` | 404 | The first build plan |
| `backend.md` | 269 | Stack, layout, API surface, deployment |
| `frontend.md` | 156 | Screens and interaction rules |
| `flow.md` | 194 | Where each kind of correctness is enforced |
| `logic.md` | 202 | Domain rules, with the unconfirmed ones marked |
| `config-contract.md` | 326 | The earlier v1 contract — superseded by `schema.md` |
| `caveats.md` | 222 | Risks and unvalidated assumptions |
| `github_SOP.md` | 262 | Branch model and secrets |
| `memory.md` | 180 | Checkpoint log |

`flow.drawio` holds the flow as a diagram.

### What v0.2 should contain

1. **The FastAPI skeleton** answering the seven endpoints `api.js` already calls,
   so the existing React screens run against Python.
2. **The Alembic migration** for the 19 tables.
3. **The golden test** — 20 real styles computed and diffed against the sheet's
   own values, to the cent. Nothing depends on the calculations until it passes.
