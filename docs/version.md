# DEV DASHBOARD (formerly PDM) — Versions

Newest first. A version is cut when the project changes phase, not on a schedule.

**Current version: v1.6.**

---

> **A gap in this file.** It records v0.1 and then nothing until v1.1. The app
> was designed, built, loaded with real data and shown to the team in between,
> and none of that was written down here — read the git log for `v1.0`
> (2026-11-24) and the commits around it instead. v1.1 begins **after the two
> `hide features` commits** of 2026-11-26, the point at which the rebuild
> started being walked through with the team one screen at a time.

---

## v1.6 — DEV DASHBOARD, the IM Sheet, and a lock on a style

**2026-12-22** · after v1.5a (`e044842`) · the commits `82f6e3b` to
`dff0c41` (12–18 Dec) and the work of 19–22 Dec, committed as v1.6

PDM is renamed DEV DASHBOARD. The season can now be read and typed in
laid out like its IM MASTER workbook, and sent out to Excel and back. A
style can be locked so nobody edits or deletes it by accident.

> **How the meeting's words are read.** In the 20 Dec 2026 meeting, "input
> it in IM" and "it flows to the Matrix" mean the old Excel flow. The app is
> one database: the style editor, the Matrix and the IM Sheet read the same
> rows and are always in step. Requests to "sync" them were left out.
> What is still to do from that meeting is in `docs/next-update.md`.

### Added

**The IM Sheet** (`87359d6`, `0bb3b23`, `dff0c41`). A season laid out the
way its IM MASTER workbook is: one row for each size × colour, under the
workbook's own headings. A filter on every heading, a sort, a column
picker and CSV export. "Show in IM Sheet" on the style editor opens it at
that style.
- **Typing in it** (`0bb3b23`): the superadmin account double-clicks a
  stored cell and types. A worked-out figure (a cost, a margin) cannot be
  typed into. A style cell changes every row of the style, a size cell
  every colour of that size, and a colour cell every size of that colour.
- **Heading colours** (migration **0054**): click a heading to cycle
  Green, Yellow, Grey, Red, Blue, Pink, Black. Kept for each season and
  seen by the whole team.
- **Import** (22 Dec): the Excel round trip. Export, edit in Excel, then
  Import the .csv or .xlsx. Before anything is saved, a summary lists
  every cell that would change, with its old and new value. It is all
  saved together or not at all.
  - Export writes a ROW ID column last so each row can be found again.
    Without it, rows are matched by DESCRIPTION and WS TAG COLOR.
  - Formatting that Excel changes on its own ("$63.00" saved back as 63,
    "97.93%" as 0.9793) does not count as a change.
  - Left out and listed in the summary:
    - locked styles;
    - values a cell cannot take;
    - one cell given two values;
    - rows that are not in the season;
    - calculated columns.
  - Superadmin only, the same as typing. The .xlsx is read without a new
    library (`backend/app/sheet_file.py`).

**The superadmin account** (migration **0052**, `82f6e3b`). The fourth
account, the only one that types into the IM Sheet.

**Style lock** (migration **0055**). A switch on the style editor's
title bar, and the same switch at the top right of each Matrix card's
photo.
- **What a locked style refuses:** every change and deletion, whatever
  screen it comes from. This includes the style's colours, sizes,
  measurements, BOM, operations, links and photos. Database triggers do
  the refusing, so no screen can get round it. The answer is a 423 with
  "<STYLE> is locked. Unlock it in the style editor to change it."
- **What is still allowed:** moving the style on the Matrix and parking it.
- **Unlocking** asks first ("Make <STYLE> editable?"), on both screens.
- **Who:** the operator and superadmin accounts switch it. Everyone sees
  it, and the editor shows "Locked" on each section.
- **Copies:** a copy of a locked style starts unlocked.

**Add a new style from anywhere** (`fe9f581`): the front door's button is
also on the IM Sheet ("Add a new style to IM (Database)"). A new style
gets its sizes automatically.

**Parameter page** (`cab00af`): a season's constants, edited in one
place. Empty boxes show in yellow (`be4b96f`). **New season**, and
importing many styles at once from a past season.

**Rename from the Matrix**: an operator clicks a card's name to change
it. A locked style's name cannot be clicked.

**Checklist back on the front door**, beside Release Plan, cut to five
steps: POLA, SPEC, PB HAVE CHOSEN THE COLOR, HANGING SWATCH SPEC, HAVING
SWATCH KNIT. On the Matrix cards a step's chip is yellow until it is done
and grey once it is, and it can be clicked. The season list scrolls
instead of growing.

### Changed

- **Name:** PDM is **DEV DASHBOARD** in the bar, on the login page, in
  the tab title and on the API. In Tablet View the name stacks on two
  lines, so each bar stays on one line. The tab icon and home-screen
  icon are PT In Fashion's (`frontend/public/`).
- **Fields that set themselves** (`5dd7a8c`, `f067a58`, `fdadf4d`,
  `58740ef`): Construction, Tension, the hang tag, packing and the box
  are set automatically and can no longer be edited. Construction, Logo
  label, Details and Tension are gone from the yarn section and the IM
  Sheet (`c95773d`, `a322cf4`). The packed and box groups are gone from
  packaging (`0d2a790`).
- **X/S weight factor** defaults to 0.92, not 0.90 (migration **0053**,
  `40e55e2`).
- **Spec & Pola's button** is hidden from the front door, commented out
  in `boards.js` and not deleted. The page is still at `/#/spec`.

### Side tasks

`notebooks/delete_matrix_rows.py` takes the old IM, price, yarn and
attribute rows out of the S27 and F27 MATRIX MASTER Excel files, after
backing them up (`notebooks/README.md`).

### Tests

`frontend/test/sheet.test.mjs`, all passing. New sections:
- the style lock, in the editor and on a Matrix card;
- DEV DASHBOARD;
- the IM Sheet's Import, run against real rows and against a file Excel
  has rewritten.

The lock and the import were also run against the dev stack, through the
API and in a browser, using temporary accounts that were deleted
afterwards.

### Deploying

Run `alembic upgrade head` on the VM, which brings it to **0055** (the
style lock, plus whichever of 0052–0054 it does not have yet). Then
rebuild the frontend, so nginx serves the new name, the favicon and the
Import button.

### Still open

See `docs/next-update.md`. First come every similar-style match and a view
grouped by base body. Then the Playground's unfinished hanging-swatch
list, and the color board in about a month.

---

## v1.5a — Tablet View, and yellow that leads to the empty box

**2026-12-10** · base `ce9ed78` · Tablet View is `b79e0da` and the rest
is `1db3198`, except the yarn chips' fall order, the view switch on
every page, the operator's part of the BOM and — on 11 Dec — Actual
beside Target on Operations and its check, which came after that commit
and are in the working tree

> **Moved here, not rewritten.** Tablet View, the yellow buttons, the
> data entry account's four sections and the BOM's yarn lines were first
> written into v1.5, and commit `b79e0da` carries the first of them there.
> All of it came after the merge `ce9ed78`, which is where v1.5 ends, so it
> is this entry's. The words are the ones it was written in.

v1.5 gave the data entry account its sections. This is that account on
the device it works on — a Redmi Pad 2 Pro — and the yellow carried the
rest of the way to it: onto the button that opens a section with an empty
box in it, onto a colour with no yarn, and onto the two cells of the SKU
code that account types. All of it was asked for on 10 Dec 2026.

### Changed

**Tablet View, and a switch for it on the front door.** Asked for on
10 Dec: "currently is good for windows. but i think it's not optimized
for tablet user", for Dani, the data entry account, typing in the Index
Matrix, BOM, Yarn and Operations sections on a Redmi Pad 2 Pro — 12.1",
2560 x 1600, taken here as 1280 x 800 CSS pixels.

Measured before anything was drawn, as that account on an 820 x 1,180
touch screen held upright. The section to type in began **1,656px** down
the page, under a style card that account cannot edit. The band was 185px,
three lines of it. Boxes were set at 15.5px. On the BOM, 76 of the 87
things to press were under 44px. The front door was 1,670px tall.

So three things, on the front door and the style editor and nowhere else:

- **The work starts at the top.** The style card opens folded in Tablet
  View and its one line sticks to the top of the screen. The section now
  begins at **186px** and the band is one line, 65px.
- **The sections are at the edge of the screen.** A dock takes the place
  of the Select Section tiles: along the bottom when the tablet is
  upright, a 100px rail down the left when it is turned, with the four
  sections that account fills in first. Save is the last button in it and
  is filled only while there is unsaved work. The band's Save is not
  drawn, so there is one on the screen.
- **Fingers, not a pointer.** A box in a section is 52px tall at 17px.
  Nothing to press is under 44px but the two 40px colour-link buttons.
  Hover lifts are off. Enter goes to the next box and the keyboard's key
  says Next; a Combo keeps Enter for its list, and is scrolled up when
  touched until its list clears the keyboard and the dock.

The front door fits one screen both ways up — 1,170 of 1,170 upright and
700 of 700 turned — with all thirteen boards on it and the bar on one
line.

`view.js` is `season.js` again: a localStorage key, an attribute on
`<html>`, `useSyncExternalStore`. **Told beats guessed.** A kept choice
wins; with none, a coarse pointer is taken for a tablet, and nothing is
written, so the guess can still change. The fold follows the same rule:
with no kept choice the card is folded in Tablet View and open at the
desk.

**Windows View draws no attribute at all**, and every rule in the tablet
block begins `:root[data-view="tablet"]`, `.dock` or `.view-switch`. The
suite parses the block and fails on a rule that does not. Checked in the
browser as well: in Windows View on the same screen the section is still
at 1,656px, the tiles and the band's Save are there, and Enter does
nothing.

**Not changed: the Matrix sheets, Browse and the reports.** The rules that
fatten the corner of the band are scoped to the front door's bar and the
editor's band, so the Matrix bar keeps its 52px.

**A section with a yellow box in it has a yellow button.** Asked for on
10 Dec, with a picture of the dock: "if the yellow highlight exist in that
section, make the selection on that section got yellow highlight. apply
for tablet and windows version view." On the tiles and on the dock.

Only one section is drawn at a time, so the other eight have no boxes to
look at. `wants.js` works it out from the form instead: the plain keys a
section asks for, the yarn section's nine checked figures by whose turn
each is, and the boxes that are not one key — a measurement per size, a
name per colour, pieces per box per size, a price only where the style
sells. That makes it a mirror of what the sections paint, and a mirror
drifts, so the suite counts every `wanted=` and every MarkedField in the
section files and fails when one is added that `wants.js` does not know.

Two things have to read at once: where you are, and where the yellow is.
The button you are on keeps its slab. On the tiles a lit one is yellow,
and the one you are on stays dark with the yellow as ink and a frame. On
the dock's dark cloth it is the other way up: a lit tab is yellow ink and
an outline, and the tab you are in is the yellow slab.

**The data entry account types in four sections and reads five.** Asked
for in the same message: "Editor dont have to input anything in Shipping,
Costing, Pricing, Salesforce Sync, Pacakging. so make it disable and view
only." `canEditSection` asks about the section that is open rather than
about sections, and the fieldset, the Read only chip and the yellow all
follow it. The Costing section's typing is in a card beside the section,
outside that fieldset, so the card is shut with it.

On the server `strip_sections` takes twenty keys out of an editor's save —
`EDITOR_READS`, what those five own and none of the editor's four writes —
the way the sections are taken out of an operator's. The checking account
is not narrowed: it was not asked for.

**And the yellow had two leaks, which the buttons found.** A Combo's box
in a shut section stayed yellow, because the rule that greys a shut box
reached only a field's direct child. And the three prices the Pricing
section asks for had never been yellow at all: `PriceInput` wraps its box
with the $, so the same direct-child selector walked past it. Both showed
up as a button and a section disagreeing, in the browser, and both are
fixed in the stylesheet. The first one changes what the operator sees:
Shipping drew three yellow boxes for an account that cannot type in
them, and now draws none.

Checked in a browser as all three accounts, in both views, on one style:
for each of the nine sections the button is yellow exactly when a box in
it is drawn yellow. For the data entry account the five have no box that
can be typed in and no yellow, and the four are as they were. For the
operator nothing is lit.

**A colour's yarn lines are entered, then checked.** Asked for on 10 Dec,
on a picture of two colours with no yarn: "for the BOM section when the
Colorways has no yarn line, mark it as Yellow. when entered, it goes
white. then later for checker, it goes yellow." The Yarn section's rule,
on a list instead of a box.

One state for the colour's whole list, not one per line: a BOM is right or
wrong as a list, and 60/40 is not two figures somebody can check one at a
time. `bomState` in `wants.js` works it out, and the BOM section draws
from that same function — so this part of `wants.js` is not a mirror, and
the section's button and its boxes cannot disagree.

- **None entered** has no box to paint, so the yellow goes on the
  **+ yarn line** button. A line drawn with no yarn picked is yellow on
  its yarn box, and the button hands the yellow on.
- **Entered** is white for the data entry account and yellow, every box
  of the list, for the checking one, with Confirm on the list's heading.
- **Confirmed** is grey for everybody. The colour's card is already the
  app's grey, so a checked list sinks into it and keeps its outline.

The mark is a row in `field_marks` like any other: section `bom`, the
colour's name as the field, and the list as text for the value — each
line's yarn, percentage, ends and part, in slot order. So a line edited
since the check no longer matches it and wants a look again, with nothing
on the save path having to notice. `"60"`, `"60.0"` and `60` are one
answer and a yarn's case is not an edit, or a list would read as changed
because it had been reloaded. `MARKABLE_SECTIONS` gained `bom`; nothing
else on the server moved.

**And a yarn's part of the garment was being lost.** `toForm` built each
yarn line from four keys and `component` was not one of them, so a style
opened again read every yarn as "Whole garment", and the next Save wrote
that over the part the Blueprint tab had stored. Found because a check
taken on a list with parts on it would have read as edited at the next
reload. No yarn line exists in the local database, so nothing here was
lost to it; the live one should be looked at.

Checked in a browser on a style with two colours and no yarn: the data
entry account in both views, the checking account, the operator. Yellow
button, yellow box, white once a yarn is in, the BOM's own button
following each step; for the checker yellow, Confirm, grey, then yellow
again after a figure is changed, and a yes taken back. The confirm was
answered in the browser, so no mark was written.

**Gauge and Content are yellow while they are empty.** Asked for on
10 Dec, on a picture of the folded line with a red box round its third
and fourth cells: "also highlight yellow this when empty … so Gauce and
Content in SKU". Two cells and two rules, because they are entered the
same way and finished differently. Content is entered by the data entry
account and confirmed by the checking one, so it has the sections' turns:
yellow empty, white once entered, yellow again for the checker, grey
once confirmed. The gauge is entered and never confirmed, so it has two
colours — yellow while it is empty and the reader's to type, plain once
it is in. `cellState` would have kept it yellow for the checker for ever,
which is why the gauge has a line of its own (`gaugeState`) rather than
borrowing content's. Drawn in both drawings of the code, the folded line
and the block on the open card. The operator is asked for neither: the
cells are not that account's.

This turns round something v1.5 decided on purpose — "the gauge and the
style number ask for nothing: empty on 1,674 styles each". The gauge asks
now. The style number still does not; it was not in the red box.

**Content takes typing, and Save keeps what was typed.** Asked for in the
same message: "content also editable by the editor". The account was
already allowed. What shut the cell was the data: `save_style` looked a
code up in `content_codes` and wrote NULL when it was not there, the
table has 0 rows, and so the cell was a read chip that said why on hover
— v1.5's "one of the three cannot be filled in at all". Save learns the
code now (`get_or_create`, in upper case) and the cell is a box, list or
no list. The list it offers is the codes people have typed.

Three things keep that from making a mess. The code is put in upper case
as it is typed (`setContentCode`), not only as it is stored, because a
"c" confirmed and read back as "C" would be an edit nobody made. The
costing preview runs the same save on every pause in typing and rolls it
back, so a code half typed is not learned — only one that was saved. And
`seed_s27.py` writes the book's eleven codes `ON CONFLICT (code) DO
UPDATE`, so the real list will fill a learned code in rather than collide
with it. Until then a learned code has no duty category, which is what
the style had with no code at all.

**Only a code can be confirmed.** The check mark beside Content was
offered to the checker on every saved style, an empty cell included —
unseen, because the cell could never be filled. It is offered once there
is a code, and a mark left against an empty value no longer counts: an
empty cell with a yes on it would be grey, and empty is the one thing the
cell is asking for.

**The yellow is on the box, not on the cell round it.** `.strip-mark`
painted both. Nobody had seen it drawn — content was never asked for
while there was no list — and the first time it was, it was a yellow
square with a rounded box inside it, and on the open card it took the
caption with it. The box alone is painted now, in the yellow and in the
checked grey. "Entered" and "empty" have no rule at all, which is what
plain means.

**And no grey letter in an empty cell.** Asked for as soon as the yellow
was on screen: "let's not put place holder there … like C and number 3 in
the Content Gauce". The placeholders were what said which cell was which
on the folded line, and on a yellow box they read as a code somebody had
typed. An empty cell is yellow and blank. Its place in the six says what
it is, its tooltip does, and on the open card the caption under it. The
style number keeps its 795: it was not asked about, and it is not yellow.

**The yarn chips stand in a fall season's order.** Asked for on 10 Dec,
after `1db3198`, with a picture of the Matrix bar reading COTTON MERCER
GRASSY POODLE: "for season that starts with F, the order should be Grassy
Cotton Poodle Mercer". It was one list for every season. `yarn.js` now
holds a second, `YARN_KINDS_FALL`, and `yarnKindsFor(season)` picks
between them on the first letter of the season's code; the bar asks it
with the season already on screen. The four chips are the same four and
each does what it did. A fall season's collections have been filed grassy
first and mercer last since 5 Dec (`collections.js`), so the bar now reads
the way the sheet under it does.

Only fall was asked for, so only fall moved. A spring season still reads
COTTON MERCER GRASSY POODLE.

**The view switch is on every page.** Asked for on 10 Dec, after
`1db3198`: "put the Swtich Windows View / Tablet View on every page". It
was on the front door alone, which meant leaving a style to change how
the style was drawn. Every screen behind the door already shares one
thing — the band's right-hand corner, `BandRight`, with undo, redo and
who is signed in — so the switch went into that, and a screen built
later has it without being told. In the corner it is the two pictures
and no words (`ViewSwitch compact`): the name is on each half for a
reader and a hover. The front door keeps the worded one where it was
drawn on the screenshot that asked for it, and passes
`viewSwitch={false}` so its corner does not draw a second. Fourteen
screens and the guest's Browse; the sign-in screen has no band and no
switch. On the print sheet's bar, which is light, the colours turn
round: the half in force is filled with the pine.

Pressing it redraws the page it is on. The route does not change and
neither does anything typed: a figure entered in the Index Matrix is
still in its box in the other view.

**What pays for it is the long wordmark, under 1600px.** The corner is
92px wider and the band's first row gives that up — on every line it
wraps to, which is the cost of a corner lifted out of the flow. At 1440px
the Checklist's and Design's navigation took a second line and the
editor's band a third. The stylesheet already had the rule for this —
the abbreviation survives on its own once the band needs its width, at
860px — so the line moved to 1600 for the screens behind the door: PDM
without PRODUCT DATA MANAGEMENT. Measured, the editor's row needs 1582px
to hold the long form on one line. The front door is unchanged at every
width. The result is that from 1280px up no band is taller than it was,
and nine are shorter — the editor's is one line at 1366 and 1440 where it
was two.

**The corner's room is the corner's real width now.** The first row kept
230px clear, which was the corner with a short name in it. Signed in as
the operator the corner is 234, and the last thing in the row sat 4px
under the undo pill: the search on the front door, the season on Margins
and Spec. It was found by the check that presses the switch on every
screen, and it predates the switch. The numbers are sums now, for the
longest of the four names, with 8px clear: 334 behind the door, 242 on
it, and in Tablet View 256 on the door and 356 on the editor.

**And the editor's search gives.** `Go to style…` was a fixed 236px in
Tablet View, and with the switch beside it the band held upright went
from one line to two. It grows from 124px now, as the front door's
search does, and the band is one line at 800px with Discard 8px clear of
the corner. The same in Windows View on a window under 900px, where the
band had gone from 188px to 256. A small basis that grows, not a wide
one that shrinks: a wrapping row moves a box to the next line before it
squeezes it.

**The operator names the colours on the BOM.** Asked for on 10 Dec, with
the two colour names and `+ Add color` framed in red: "so operator can
edit colorway name but can't input/add yarn line. Operator can also Add
new color way and do link here." The section is open to the operator and
the yarn under each colour is shut — a fieldset of its own inside each
colour's card, and one round the Blueprint tab's rows — because a shut
fieldset cannot have one box inside it opened again. The chip reads
**Yarn lines read only**. `canNameColorways` in `session.js` says who;
`yarnsShut` is what the section is told. The data entry and checking
accounts see what they saw.

**What was not framed is still shut for the operator.** Remove on a
stored colour, because its yarn lines would go with it, and each
colour's two Warehouse boxes. Both say why on a hover. A colour added in
the same sitting can be taken back: it has nothing stored. It is drawn
without the empty yarn line the other accounts get, so it reads like the
colours above it.

**The BOM button is yellow for the operator while a colour has no
name**, and for nothing else. It is the one box in the nine sections
that account may type in, so it is the one thing `sectionWants` asks it
for.

**A colour renamed in the BOM box keeps what it had.** Found on the way,
and true for the data entry account before today: a save deletes the
colours and writes them again, putting back by NAME what the form never
carried. A renamed colour matched nothing, so it came back without its
photograph, its pen, its band and its channel, its hand-made links were
left on the old name, and no rename was recorded. Run on a real style
and rolled back: a sample colour with a photo came back a main colour
with none. The form now sends `was` — the name each colour was loaded
under — and `write_style` reads it as a rename only where it cannot be
anything else: the old name is a stored colour, the new one is not, no
other row still has the old name, and no other row has claimed it. The
rename is written down the way the Matrix's is, and the check on the
colour's yarn list now follows a rename too, from either screen.

**An operator's save keeps the yarn lines as they are stored.**
`keep_yarns`, asked for by the two save routes for any account that does
not fill the sections in. The lines are read before the colours are
cleared and written back to each colour, renamed or not; the payload's
own `bom` is not read. Until now only the dead boxes kept an operator
from the yarn — and an operator's screen left open while the lines were
being entered would have saved the old ones back over them.

**Operations has two figures to an operation: Actual and Target.** Asked
for on 11 Dec: "make two columns on each parts. name it Actual and
Target. the flow is the team set the actual target first then later in
time testing they will input it." Target is the figure the section
always held — the style's own minutes, or the season's standard — and
the labour cost goes on following it. Actual is new: typed in after the
time test, empty until then, and read by nothing that costs. A caption
over each column; Actual on the left and Target on the right, in the
order they were named.

**The actuals are a table of their own** (`style_operation_actuals`,
migration 0051), not a column beside the target. The costing view reads
the EXISTENCE of a row in `style_operations` as "this style has minutes
of its own, do not use the estimate". A row made only to hold an actual
would have moved the price of every style costed from an estimate the
moment one operation was timed. Run and rolled back: with an estimate in
place, timing an operation changes no cost row, and a row in
`style_operations` does.

**A save that does not mention an actual leaves it.** The targets are
replaced as a list, because a row left out there means "the standard".
The actuals are written row by row, and only where the row carries
`actual_minutes`: a screen open since before the column existed, and the
IM backfill that sends a code and its minutes, cannot wipe a time test.
Blank takes one operation's figure away. 0 is kept, as a figure.

**The grid is counted, not "as many as fit".** A caption can be written
once per column only if the number of columns is known: four from
1440px, three from 1100, two from 760, one below; in Tablet View three
from 1240px, two from 780 (the Redmi held upright) and one below. The
section writes four caption rows as the grid's first items, and each rule
that narrows the grid hides the ones it has no column for.

**The boxes are two digits wide.** Asked for on 11 Dec: "the input box
takes so much space. please adjust optimally for 2 digits number input."
72px, and 88 in Tablet View, down from 108 and 150, with no spinner. That
is what made room for the extra column. A cleared Target shows the
standard as a bare grey figure, `22`, where it said `22 standard`.

**Enter goes down the column.** The two columns are filled weeks apart,
so Enter in a Target goes to the next operation's Target and in an
Actual to the next Actual, in both views. The editor's own Enter stands
down for it, as it does for a Combo.

**The totals say which they are.** `Target 88.00 min of operations` and
the bold total, as before. Under it, once anything is timed, `Actual
61.50 min of operations, 3 of 9 timed`: the actual total is of what has
been timed so far, so it says how much of the style that is. The
arithmetic is in `ops.js`, apart from the markup, so the test runs it.

**And no box says "not used".** Asked for the same day, with the two
columns on screen: "remove the placeholder 'not used' text." A Target
with no standard behind it is an empty box. One that has a standard
still shows it in grey when it is cleared.

**The Actual is entered, then checked.** Asked for the same day: "when
empty is yellow. when it fills by role editor, it goes white. then the
checker/reviewer screen is yellow to do the confirmation." The Yarn
section's rule, a box per operation. An empty Actual is yellow only on
an operation the style uses — a Target or a standard above 0 — so Sosok,
Foil and the other operations a garment never sees stay white. Typed, it
is white for the data entry account and yellow for the checking one,
which confirms it with the shield beside the box; confirmed, it is grey
for everybody. A time edited after it was confirmed is yellow again. The
confirmation goes in `field_marks` under `operations`, keyed by the
operation's code (`MARKABLE_SECTIONS` on the server); the Target is not
marked. The rule is `actualState` in `ops.js`, and the Operations button
on the tiles and the dock reads the same function, so the two cannot
disagree.

**Under the name, how far from the Target.** Asked for with it: longer
than the Target "needs review", shorter is "faster" and green. With the
minutes, as chosen: `4 min over, review` in red, `2 min faster` in green,
against the style's own Target or the standard while it is empty.
Nothing on the Target, and nothing where there is no Target to compare
with. Once the time is confirmed the review has happened, and the red
line keeps only `4 min over`.

### Tests

**3,348 assertions, all passing.** 1,437 mutants, 1,437 caught. v1.5
ended at 2,724 and 879. After Tablet View it was 2,852 and 962, after the
yellow buttons 2,978 and 1,038, after the BOM's yarn lines 3,025 and
1,078, after the SKU's two cells 3,067 and 1,154, after the yarn chips
3,084 and 1,177, after the view switch 3,161 and 1,233, after the
operator's BOM 3,222 and 1,313, after Actual beside Target 3,283 and
1,399. Mutants are reverted from an in-memory
copy of the file, never from git. The last 166 ran on a scratch copy of
the repo instead, so the working tree was not written and neither dev
server reloaded on a broken file.

Tablet View brought 129 of those assertions and 83 of the mutants. The
suite counted 2,723 on `feat/dev-environment` before them, one under the
2,724 recorded on `fix/multi`; where the one went was not traced. Run
rather than read: which view a device gets, with and without a kept
choice; the store against a stubbed `window`; how far a box has to move
for its list; the fold's default; and Enter, walked across fake boxes
including a Combo that had already taken it. Read: every selector in the
tablet block, the rail's 100px against the page's 100px, and that there
is one Save on the screen in either view.

And in a browser, as the data entry account with a touch screen at
800 x 1,170 and 1,280 x 700: 81 checks, all passing. The one Save it
presses is stopped before it leaves the browser, so nothing was written
to the database.

The yellow buttons and the editor's four brought 126 assertions and 76
mutants. `wants.js` is run, not read: one box emptied at a time for every
plain key, a size left unmeasured, the last row winning, a figure
confirmed and then edited, a check filed under another section, and each
of the three accounts that must never be lit. The server's list is read
against the section files, both ways: nothing the four sections write is
in it, and everything in it is something a read-only section would have
written. And a second browser run, as the data entry, checking and
operator accounts in both views: 134 checks, all passing (130 until the
BOM's yarn lines began to ask), with every request that is not a read
stopped in the browser.

The BOM's yarn lines brought 47 assertions and 40 mutants. The text a
list is confirmed at is run through every way two readings of one list
can differ and every way two lists can look alike; the four states are
run for all four accounts, including the stale mark on an empty list and
the colour with no name. A third browser run, on a style with two colours
and no yarn: 40 checks, all passing.

The SKU cells brought 42 assertions and 76 mutants. The two rules are
lifted out of the editor's source and run, not read: the gauge's for
every pairing of empty and allowed, content's for all four roles against
an empty cell, an entered one, a confirmed one, a code edited since, a
yes on nothing and a yes filed under another section. What the box writes
is run too, against a stand-in for `field`. Fifteen older pins were
turned round or re-aimed, each with the date and the sentence that asked
for it — they had been holding the cell shut, and the gauge plain, on
purpose.

The save itself was run, on the real code and the real database:
`write_style` on two styles inside one transaction that was then rolled
back. A code the table had never seen was kept, trimmed and in upper
case; a second style typing it another way got the same row; a blank
cleared one style's code and not the other's; a save that did not mention
the code left it alone. 14 checks, and the table had 0 rows again
afterwards. The costing preview was asked for one style with a learned
code and without: the same figures, and nothing learned.

And a fourth browser run: 144 checks, all passing. The data entry account
in Windows View and in Tablet View both ways up, on the folded line and
on the open card; the checking account on both, through a yes, an edit,
the code put back and the yes taken off; the operator on both. The check
mark was answered in the browser and every other write refused there. The
guest is not in the run: that account is sent to Browse and never reaches
the editor.

The yarn chips' fall order brought 17 assertions and 23 mutants: the
order itself, every fall and spring season in the book, a code typed
small or with a space round it, a code with an F that is not its first
letter, no season at all, and that the first list was not edited to make
the second. One older pin was turned round — it held the bar to the one
list. In a browser, 69 checks: all eight seasons as the operator, the
data entry account in both views and both ways up, and the checking
account; a season arriving by link over a remembered spring one; and the
chips pressed in the new order, 187 grassy styles of F26's 316, 190 with
mercer lit as well, 316 again with none. Every write was refused in the
browser.

The view switch on every page brought 77 assertions and 56 mutants. Every
screen in the pages folder draws the corner whole and none turns the
switch off; every route is one of those screens; the door draws its own
and no second; the sign-in screen has neither. The room kept clear is
checked as a sum, not only as a number. Six older pins were turned round
or re-aimed: four that spelled the corner `<BandRight />` on the front
door, the 230, and the switch's class.

In a browser, 2,333 checks, all passing: all fifteen screens as the
operator at 1440, 1280, the tablet on its side and upright; as the data
entry account in both views; as the checking account; and Browse as a
guest. On each: one switch and only one, the right form in the right
place, nothing lying over either half, nothing under the corner; the
other half pressed, the page redrawn on the same route, the choice kept
and carried to the next page opened, and pressed back. A figure typed
into the Index Matrix on the tablet is still there in Windows View and
back again. Every write was refused in the browser.

The bands were measured before and after rather than looked at: every
screen at thirteen widths from 820px to 1920, and at the tablet's two
sizes in Tablet View. From 1280px up, 120 measured: nine shorter, 110
the same, one taller — the print sheet's bar at 1366. Below that, in
Windows View, nine of 75 are a line taller (item 16). In Tablet View
held upright the Checklist, Design and Margins are a line taller; the
front door and the editor are as they were. The five earlier browser
runs still pass: 81, 134, 40, 144 and 69.

The operator's part of the BOM brought 61 assertions and 80 mutants.
Eight older pins were turned round rather than deleted: the section's
fieldset, the Warehouse boxes' rule, `save_style`, and the operator's
place among the accounts that are never asked. Where a control stands is
pinned as the rule itself — shut if and only if it is written between a
yarn fieldset's opening and its closing — and the mutants that move a
fieldset's edge above the name, past `+ Add color`, or short of
`+ yarn line` are caught by position alone.

On the server, 44 checks against a real style in one transaction that is
rolled back. An operator's save with no lines, or with different ones,
changes no stored line. A renamed colour keeps its lines, photograph,
band and place, its check and its hand-made link, and is recorded once.
A colour the operator adds has no lines whatever the save carried. Two
rows cannot both have been one colour; a rename onto a colour that
exists, and a `was` that names nothing stored, are read by name. The
section accounts save as they did and gain the rename. Seventeen mutants
of the save, run on a copy of the server's code inside the container so
the running server never loaded one: fifteen caught, and the two that
survived each got a check. With three for the routes it is twenty of
twenty. The counts at the end are read on a fresh connection: nothing
was kept.

In a browser, 232 checks, all passing. The operator in Windows View and
on the tablet both ways round: a name typed, a colour added, named and
taken back, a past colour linked and unlinked against a stubbed history,
every yarn control, stored Remove and Warehouse box dead, the Yarn and
Index Matrix sections shut as before — and the Save that follows read
off the wire: three colours, the renamed one saying what it was, the new
one saying `null`. Then the data entry and checking accounts, for whom
nothing is shut that was not. The six earlier runs still pass: 2,333,
81, 134, 40, 144 and 69.

Actual beside Target brought 61 assertions and 86 mutants. The totals
are run, not read: an actual never added to a target, 0 counted as
timed, an operation timed without a target counted, one the style does
not use not waiting. Each rule that narrows the grid is pinned with the
captions it hides, and a caption's width with its box's. 83 of the
first 85 were caught; the two that survived — the grey hint's wording,
and arithmetic creeping back into the markup — each got a pin.

On the server, 35 checks against a real style in one transaction that is
rolled back: an actual typed, read back, corrected, blanked and zeroed;
a row without the key, an empty list and no list each leaving every
actual; an operation with no target timed and still not used; another
style's figure not read onto this one; the whole-style save; the delete
summary; and no cost row moved at any step, with and without an estimate
in place. Thirteen mutants of the save and the load, on a copy of the
server's code inside the container: thirteen caught. The counts at the
end are read on a fresh connection: nothing was kept.

In a browser, 234 checks, all passing. The data entry account at ten
sizes — each side of every breakpoint, in both views — with every box
measured under its own caption, no name under a box, nothing leaving the
card and no name narrower than 150px. At four of them the totals, the
changed flag, Enter down each column and off the last box, and the Save
read off the wire: every operation with both figures, a blank where
nothing was timed, and no box saying "not used". A timed style read
back, with its 0 shown as 0. Both
boxes shut for the operator and open for the checking account. Every
write was refused in the browser.

The Actual's check brought 60 assertions and 38 mutants. Whose turn it
is, run for every account: empty and in use, empty and not used, typed,
confirmed, confirmed at another figure, emptied, a mark filed under
another section or another operation, and `30.00` from the server
reading as the `30` that was confirmed. The gap is run too: over, faster,
on the target, no target, to two places. 37 of the first 38 were
caught; the one that survived — an operation on the standard not
counted as waiting to be timed — got a pin. On the server, 12 checks in
a transaction that is rolled back: a confirm under `operations` stored,
moved to a new figure, taken off, sent through the route as the screen
sends it, and a section the server does not know answered 400. In a
browser, 127 checks: the data entry account at four sizes, the checking
account at three — confirming, taking it back, editing a confirmed
time — and a confirmed time as the operator and the data entry account
see it. The 234 earlier Operations checks were run again and caught one
thing: the Actual box had been given the class of the Actual total's
line, and is now `ops-actual-box`.

**The seven earlier browser runs were not run again for this change.**
The scratch folder that held them was cleared overnight; Playwright and
the test sessions were rebuilt, the older scripts were not. Outside the
Operations section this change is one key in `toForm` and rules that
begin `.ops-`.

### Still open

Everything listed under v1.5, except its note 6 — the block it calls shut
was opened on 9 Dec, and Content with it today. And from this work:

1. **Tablet View has not been on the tablet.** Everything above was
   measured in a desktop browser with a touch screen switched on, at the
   size the Redmi Pad 2 Pro is taken to be. A desktop browser has no
   on-screen keyboard, so the part that lifts a Combo clear of it is
   checked against the dock and against arithmetic, not against a
   keyboard. The 1280 x 800 is from the panel's 2560 x 1600 at a pixel
   ratio of 2, which is the usual one and is not confirmed.
2. **Tablet View stops at the editor.** The Matrix sheets, Browse and the
   reports are drawn as they are at a desk. They are for reading on a
   tablet, not for the job it was asked for.
3. **The folded style line nests a `<div>` in a `<p>`.** React says so in
   the console in development. It was there before Tablet View, it draws
   correctly, and the strip's markup is pinned, so it was left.
4. **The Distressed list offers style and colour names** — "Anchor
   striped Crew", "AVIATOR BLUE". The same wrong-column typing as the
   Matrix construction in note 2 under v1.5, seen while testing the Index Matrix.
5. **Only the checking account can now type a price, a carton or a
   tariff code.** The operator fills in no section and the data entry
   account reads those five, so Packaging, Shipping, Costing and Pricing
   have one account that can enter them. That is what was asked; whether
   it is who should be entering them is a question for the team.
6. **Two figures of the five are held by the screen alone.** Pieces per
   box and the pre-component weight are saved inside the `sizes` rows,
   and the data entry account's own sections write those rows — the S/M
   weight on the Index Matrix, the grading on Yarn. The server cannot
   take `sizes` out of that account's save without taking its own work
   with it. Carrying the two columns forward per size in `write_style`
   is what would close it.
7. **A shut Costing section probably cannot switch finishing.** The
   FAF / FAH tabs are buttons inside the fieldset, and a shut fieldset
   shuts every button in it — which would have been true for the
   operator since the accounts landed, and now for the data entry
   account too. Reasoned, not seen: no style in the local database has
   two finishings, so the tabs are not drawn here. The section has
   nothing to type in; leaving its fieldset open is the fix if they turn
   out to be dead.
8. **The style card still shows a yellow Collection-SY to an account
   that cannot type in it.** The same leak as the Combo in a shut
   section, on the card's own fieldset. Not touched: the ask was about
   the sections.
9. **A colour's check is filed under its name.** Rename a colour and its
   yarn lines want checking again, and the old mark stays in the table
   under the old name. It is how `colorway_links` is keyed and for the
   same reason — `write_style` deletes and re-inserts the colourway rows,
   so an id does not outlive a save.
10. **Only the BOM tab draws the three colours.** The Blueprint tab shows
    the same lines one part at a time and paints none of them, so a list
    is entered or confirmed from the BOM tab.
11. **A code learned from typing has no duty category.** `seed_s27.py`
    holds the book's eleven, each with its family and its duty category,
    and this database has none of them. Until the list is loaded a style
    with a typed code costs out exactly as it did with none. Who keeps
    that list is not decided.
12. **A mistyped code stays on the list.** `CPEE`, saved, is a code from
    then on and is offered to every style after. Nothing in the app takes
    one off and nothing limits what a code may look like. The checker's
    yes is the guard, and it is on the style, not on the list.
13. **On the folded line, Content and Gauge say what they are only on
    hover.** Without the grey C and 3 an empty one is a blank yellow box,
    known by its place in the six, and a tablet has no hover. The open
    card has the captions. It is what was asked; it is listed because
    Tablet View starts with the card folded.
14. **A code reads in the case it was typed until the box is left.** The
    Combo draws what is being typed. What is kept is in capitals from the
    first key, and the box shows that as soon as it closes.
15. **A spring season's chips were not asked about.** They read COTTON
    MERCER GRASSY POODLE, as every season did. If spring is meant to
    mirror fall — cotton first, mercer last — it is one more list in
    `yarn.js`.
16. **On a window under 1200px some bands are a line taller for the
    switch.** The Matrix from 1180 down, Sales from 1024, Browse at 900,
    the Checklist and Design at 820 — and those two and Margins on the
    tablet held upright. The corner is out of the flow, so the room it
    keeps is kept on every line a band wraps to; a wider corner costs
    each of them. Nothing overlaps and nothing scrolls sideways. A corner
    that reserved its width on the first line only would undo it.
17. **Behind the door the wordmark is PDM alone under 1600px.** That is
    what paid for the switch from 1280 up. It was not asked for; it was
    the alternative to a taller band on the Checklist, Design and the
    editor. One media query in `styles.css` puts it back.
18. **On the print sheet's bar the signed-in name is white on white.**
    Seen while checking the switch there, and older than it: the chip is
    drawn for the pine band and that bar is light. Undo, redo and now the
    switch have a light-bar rule; the name has none.
19. **Remove on a stored colour, and a colour's two Warehouse boxes, are
    shut for the operator by the screen alone.** Neither was framed, so
    neither was opened; the server would still take both from an
    operator's save, as it would before today. If they are meant to be
    the operator's it is two conditions in `BomSection.jsx`; if they are
    meant to be held, the save has to refuse them.
20. **A colour the operator adds to a style sold on both channels has no
    channel until a section account ticks one.** The style card counts
    it — "1 of 3 colours not set" — and the operator cannot settle it
    from the BOM.
21. **A tab open since before this deploy sends no `was`.** Its renames
    are read as they always were — a colour removed and another added —
    and a new name from an operator's old tab carries its yarn lines
    through. It ends when the tab is reloaded.
22. **The labour cost follows Target, also once an operation has been
    timed.** It was not asked for either way. If a timed figure is meant
    to replace its target in the costing it is one COALESCE in the view,
    in a new migration — and a decision that prices move when a time test
    is typed in.
23. **A style copied into another season starts untimed.** Its targets
    are carried. The actuals are the record of a test on that season's
    style and are not.
24. **The Operations button is lit on every style until it is timed.**
    Asked for: an empty Actual on an operation in use is yellow, and the
    time test comes weeks after the target, so for those weeks the
    button says so on every style that has an operation in use.
25. **Tab still goes across.** Enter goes down a column; Tab goes Actual,
    Target, Actual, in the order the boxes are written.

---

## v1.5 — four accounts, and Browse reads as the IM itself

**2026-12-07 to 2026-12-10** · base `5e10f10` · the attribute half is
`a5a1119` (merged as `86b80bc`); everything after the accounts came in
with the merge `ce9ed78`, which is where this entry ends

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

**Indexes is called Misc.** The row holds a release plan, a margin board
and a Salesforce list now, and not one of them is an index of anything.
The export and the key the card order is stored under keep the old name:
renaming either throws away the order every person has already dragged
their cards into, which is a real cost for a word written in one place.

**Salesforce Sync is a board of its own, beside them.** Asked for on
9 Dec, interface only. It lists the STYLES of the season the way Browse
does — season pill, name, how many colours — with a tick on each, for
saying which garments belong in the shop at all. The editor’s tile is the
other half of the same question, one style at a time, in variants.

**Every row says which channel it sells on, in colour.** Asked for on
9 Dec: SY red, 000 pink, BOTH black, on the style’s warehouse beside its
name and on each colour’s own channel. A colour reads through
`effectiveChannel`, so a colour of a one-channel garment reads as that
channel while its own column is still empty — which is the state most of
the 3,582 colourways are in. Nothing said is said in words rather than
drawn as BOTH; empty is not an answer.

The red is `--chan-sy` as it stands. The pink is NOT `--chan-000`:
#ED70F8 is a fill behind black text on the cards, and as small bold
capitals on white it is about 2:1 — a word you hunt for rather than read.
It is that pink darkened until it carries itself, and the weight does half
the work, the way the pens do.

**SY-AV and 000-AV pick what sells where**, beside Sample. On S27: SY-AV
leaves 114 of the 223 styles, 000-AV 166. A colour on BOTH is picked by
either, because it sells on both. The three buttons turned out to be one
piece of work asked three questions — keep what passes, drop what does
not, drop the styles left with nothing — so there is one `pickOnly` and
three one-line questions over it.

**Sample picks the rep run in one press.** Every colour in the top band
and nothing else, with the styles that have none left out altogether — a
ticked style with every colour struck through is one going nowhere while it
looks like it is. On S27 it comes to 164 of the 223 styles, one colour
each. The sample run is a different job from the season and the band on the
card already says which colours it is; picking them by hand is two hundred
clicks.

It cost All its old meaning. All picked the styles, which was right while a
style was the only thing with a tick; after Sample it would have handed
back 223 styles with most of their colours still struck through, which
reads as a broken button. All means everything of these styles now, colours
included.

**And every colour has a tick of its own**, so a garment can go with three
of its five colours. Held as exceptions again, keyed by the style AND the
colour: BREAKER WHITE is on forty garments and leaving it out of one is not
leaving it out of the rest. The style’s tick is the master switch — while
a style is left out its colour ticks are disabled rather than merely
unticked, because a control that changes nothing is worse than one that is
plainly not available, and the ticks say why on hover. Ticking the style
back brings its own exceptions with it.

**Double-clicking a name opens the style**, on the Salesforce list and on
Browse’s card list both. Asked for on 9 Dec. One click for the colours, two
for the garment — the same pair as a card on the Matrix Master layout, so
the hand already knows it. On Browse a guest gets neither the handler nor
the hint, for the same reason the pencil is not drawn for them. The two clicks of a
double click toggle the row open and shut on the way, which is a flicker
nobody sees because the page changes underneath it.

**Two hand pens, and they work everywhere.** Asked for on 9 Dec. The pens
used to depend on the band — red and blue below the red rule, purple
between the rules — which left the middle band unable to say "do not sell
this on SY" at all, about colours that sell on SY like any other. Red and
blue are offered in every band now, and they are the only two: both say the
same KIND of thing, and both take the colour off SY-AV while leaving it on
the Master card in that pen.

**Purple left the hand pens**, for the same reason magenta did on 2 Dec: a
fact the data already holds must not also be something somebody paints on.
"Year round" follows from the rollover rule. It stays in COLORWAY_MARKS
because the server still accepts a row carrying it, and `penOf` draws a
hand pen only where its band offers one — so a stored purple falls back to
what the data says rather than painting a name nobody can repaint. One row
in the whole book carries a hand pen at all, and it is blue, so nothing on
any sheet changed colour.

**A sample is the S/M, and its code says so.** Asked for on 9 Dec. The
mark is offered on a rep colour in that size alone — a sample is a garment
to be carried and shown rather than a size run — and a marked variant
draws its code with `-S` after the size: BREAKER WHITE-S/M-S. The screen
shows the code that would go rather than one a reader has to finish in
their head. Both the size and the suffix are named in `sku.js`, because
each is a decision rather than a fact about the data: when either changes,
it changes once.

**And the editor’s section caught up.** It was built before any of this
and still had All and None alone: no Sample button and no mark, on the
screen where somebody is actually looking at one garment. It has both now,
the same model and the same component — marks empty until Sample lights
them, All and None putting them out. A variant carries `rep` from its
colourway’s band, read once in `variantsOf` rather than looked up again by
each screen that lists variants.

**Rep Sample is a switch, and its own one.** Asked for on 9 Dec: green
with white letters when it is on. Whether a colour goes at all and whether
it goes as the rep’s sample are two questions, and the answers come apart —
a colour can be sent without being the sample, and the sample of a garment
nobody is sending this season is still the sample. So the mark has a list
of its own and the tick cannot move it.

The list holds what IS a sample, which is the opposite of the ticks and
right for the opposite reason: a tick absent means "going, like everything
else", and a mark absent means "nobody has said this is the sample". The
marks therefore start off, and the only thing that lights them is
**Sample** — the button that means the rep run. All, None, SY-AV and 000-AV
put every mark out as they move the ticks: they are not saying "this is the
rep run", and a mark left lit from a press before them would be the page
saying it for them. One function moves the marks for all five buttons, so
there is one place where that rule lives.

Which colours ARE rep samples is not editable here: that is the band they
sit in on the Matrix Master card, a fact about the garment.

Written down for whoever builds the connection: **a rep sample’s SKU goes
to Salesforce with `-S` on the end.** It is on the page, on the mark’s own
hover, and in usage.md — three places somebody might be standing.

**The release plan went with it.** Asked for in the same breath on 10 Dec
2026. All eleven routes that change it take `require_plan_writer`,
counted off the router like the Matrix's nine — including the photo
upload, which takes a multipart form and would have been missed by a
gate added to the JSON routes alone. `PLAN_WRITERS` is a third list
beside the other two: three jobs that belong to one account today, and
three lines to change rather than one that moves all of them.

The board is the interesting half. Its blocks already drew their notes as
text with no `onNote`, and could not reorder their colours with no
`onReorder`, because the PRINT sheet needed exactly that — so the
read-only board is the print sheet's own behaviour, on screen, with the
bar and the layout left alone. Withholding `onDragStart` is what stops a
MOVE: every drop reads a drag that started here, so no drag start means
no place and no remove either. Print goes too, because printing records
that it was printed.

**Shortcuts, on the front door — built and taken back out the same day.**
Asked for on 10 Dec: "add a Short Cut section in home page. the team can
move their most use widget there." Built as a row at the top that took a
card from any of the four under it, held per browser like the card order,
with a × on each card to take it off. Reverted within the hour: "dragging
is useless because some widget are out of the screen."

Which is the thing to answer before trying again. The front door is
taller than the screen — four rows of cards under a band and a season
panel — so dragging a card from the bottom row to a row at the top is a
drag past the edge of the window, and the browser will not scroll for a
drag it is already carrying. A pin has to be something pressed ON the
card where it stands, not somewhere the card has to be carried to.

Taking it out put the "within a section only" rule back to one line: it
was the only place that rule did not apply.

**And so is the Matrix.** Asked for on 10 Dec 2026: "for Editor they can
go to Matrices Page but can't make an edit. Operator job is to work on in
the Matrices." Reading the sheets stays everybody's — they are how the
team sees the season, and an editor filling a style's figures in has to
find it on a sheet first.

All nine routes that change a sheet take `require_matrix_writer`, counted
off the router rather than listed in a pin, so a tenth cannot arrive
without one. No GET was given it: a gate on the sheet itself would take
the Matrix away from the people it is drawn for.

`MATRIX_WRITERS` is its own list rather than `PANEL_WRITERS` reused. The
two are the same today and they are two decisions — the style card is one
job, arranging the book is another — so "editors may rearrange the
Matrix" is one line to change rather than a question about what else
moves with it. There is a mutant for collapsing them.

On screen it is done by handing the cards NOTHING rather than by a flag
they check. A card draws a handle because it was given something to call,
so a proxy object of nulls draws the sheet with no handles at all —
including handles added to the card later, which a flag threaded through
twenty props would not cover. `onOpen` is the exception and stays:
opening a style is reading, and the editor is where their own job is.
Dragging has nothing on screen to withhold, so it is withheld at
`dragFor`. The Editing switch, the add slot, the parked tray and the
Matrix-Master-order button go with it, and an empty season says who fills
it rather than offering a box that answers 403.

Checked in the browser under all three accounts: 914 draggable elements
for the operator and **0** for the other two, no add slot, no Editing
switch. And against the live routes, with a token minted per role: six
different writes, 403 for editor and checker on every one, 200 on the
read for all four roles including guest.

**The style card is the operator's, and only the operator's.** Asked for
on 9 Dec: "this part can only be edited by the operator. block an edit for
editor and checker." The split was half-built. `strip_sections` had taken
the sections off an operator since the accounts landed, and nothing had
ever been taken off anybody else — so an editor could rename a style, move
its season, retick its warehouse, replace its photograph and delete it
outright, which is everything the panel exists for.

`strip_panel` is the mirror, and it is named by what is LEFT OVER rather
than by a second list: the panel is everything the sections do not own, so
a column added to the card tomorrow is covered without anybody remembering
`auth.py`. Taken out of the save rather than refused, the way
`strip_sections` already worked — `write_style` reads an absent key as
"leave this as it was", so an editor saving the Index Matrix still saves
it and the name comes back exactly as it was. `colorways` is kept, or the
BOM section would go with the panel.

Four things have no section half to let through and are refused outright
instead: **making** a style, **deleting** one, its **photograph**, and the
**seasons it is linked to**. Deleting was the worst of them — until today
any signed-in account could do it, which made the most destructive thing
in the app the least guarded, and the Attributes grid on the Matrix was a
second door to it.

**And `write_style` had a hole the strip walked straight into.** Four
things were written on EVERY save whatever the payload held: the season,
the collection, the status and the name check. That broke the contract the
rest of the function keeps — a key the client did not send is left alone —
and nothing had ever omitted them, so nothing had ever shown it. The first
editor save after `strip_panel` landed would have **emptied the season off
the style it was only trying to enter a measurement on**, dropped its
collection and marked it a draft, which takes it off every sheet. All four
now ask whether this is a creation first. There is a pin apiece.

Checked by minting a token per role from the app's own signer and running
the real routes: an editor's save carrying a rename, a season move, an
unticked SY box, two collections and a draft flag came back 200 with the
style **byte-identical** — and its section field written.

**None of the SKU code's three typed cells is the card's.** Asked for
later the same day, in two goes: "CONTENT can be edited by Editor and
confirmed by Checker. for STYLE # it only can be edited by Checker", then
"CONTENT and GAUGE can be editted by Editor". They sit on the style card
but they are the book's own numbering rather than what the garment is, so
the operator fills in the card and types no part of the code on it.

`gauge_code` is the single character inside the code (`styles.gauge`). It
is NOT `gauge`, which is the Index Matrix's GG machine
(`styles.gauge_detail`) — two different columns, both in SECTION_FIELDS
now, both the data entry account's, and a pin that cannot tell them apart
would pass with either one dropped.

Content and the gauge join `SECTION_FIELDS` — entered by the data entry account,
confirmed by the checking one, which is the sections' own pattern on a
cell that is not in a section. It confirms into the same `field_marks`
table the Yarn section uses, under a second markable section, `sku`: a
second table would be a second answer to "has anybody checked this". The
cell carries the sections' four states, so yellow there means what yellow
means everywhere else.

The style number needed a rule of its own. It is not the operator's and
not the editor's, so it is neither panel nor section: `CHECKER_FIELDS`,
and a third strip that runs after the other two and takes back what they
let through. Three rules in three functions rather than two conditions in
one comprehension, which is how a field ends up belonging to nobody.

**The block stopped being shut for everyone.** It carried a note saying
only Novi sets the code and that the rights model to allow it did not
exist — "PDM has roles, not per-field permissions". It has them now, for
these three cells, so the note is gone and each cell says whose it is
instead. `.sku-block.is-locked` was renamed `.is-code`: the rules under it
were always about the drawing, and a class called is-locked on a block
somebody can type in is a lie. The grey moved to `:disabled`, because on
every input it also greyed the cells the account OWNS.

Content is still shut for everybody while `content_codes` is empty, and it
is drawn plain rather than yellow while it is: a box asking for something
Save will drop is worse than one that says nothing.

**The yellow went everywhere, which is what was asked.** It had landed
on three fields of the style card; the ask was "apply the yellow
highlight cell for empty part in every part of the Style editor page …
apply the logic to all case", and the Index Matrix — eight measurement
boxes, white — was the answer to whether three was enough.

Every section asks now. One `ask(value, why)` in components/ui.jsx,
because six sections ask the same question of a different key and six
copies of "what is empty" is six chances to disagree. It hands back the
REASON rather than `true`, so the box says on hover what is waiting for
it, and **0 is an answer**: a carton 0 cm deep is wrong, but it is not
unanswered, and painting it would be the app arguing with the typist.

`NumberInput` carries the class itself now, for boxes with no field round
them — the Index Matrix measures a garment in a table and a `<td>` is not
a field, and neither is the label round pieces-per-box. The class is
merged after `{...rest}` rather than hard-coded before it, which is what
let a caller knock `input` off entirely.

The three yellows were given ONE declaration while this landed.
`.field.marked.is-wanted` (a section figure nobody has checked),
`.field.is-wanted` (a field the screen is asking for) and
`.input.is-wanted` (a lone box) each keep their own selector, because
they mark three different things — but the colour is written once, so it
cannot drift between them.

**What it is NOT asked of**, each because an empty one is an answer:
**Notes** anywhere (nobody is waiting on a note), the **Sale Price** (a
garment with none is not on sale), and a **price for a channel the style
does not sell on** (that box is shut, and a shut box keeps the grey). The
content code stays out for the older reason: its table is empty, so the
box would be asking for something Save then drops.

Measured the same day, and it is why this reads as a backlog rather than
a rash: `style_measurements` holds **0 rows for 1,675 styles**;
`pcs_per_box` 0 of 834 size rows; `hs_code`, `duty_category`, `hang_tag`,
every box figure and every price 0 of 1,675; the packing fields 10 of
1,675; `similar_style_past` 110. Those columns came across from the
workbook empty, and until today nothing on the screen said so.

**The browser found what the build could not.** `PricingSection` called
`ask` without importing it — `npm run build` is clean on an undefined
global, and the section died on open with "ask is not defined". There is
a pin per section now that a file calling `ask` must import it.

**Four rows on the front door.** Asked for on 9 Dec: **Colour became
Design** and took **Spec & Pola** with it, and **Release Plan** got a row
of its own called **Planning**. Misc. keeps the three that really are
miscellaneous — Browse, Margins and the Salesforce list.

Spec & Pola was never a list you work THROUGH, which is what the Misc.
row started as; it belongs beside the other screen where somebody decides
what the garment is. A row of one is worth having when the row is a KIND:
the release plan sat between a style list and a margin board, which said
nothing about it, and the next thing anybody asks the app about dates now
has somewhere to go.

Design is the one row that mixes a board inside PDM with one outside it,
so the card is drawn from what the board carries — `href` leaves the app,
`page` does not — rather than being written out twice. The storage key
was renamed with the row, unlike `indexes`, which keeps its old name
because people have dragged four cards into an order under it: this row
held ONE card, so there was no order to throw away, and a row called
Design whose code says `colour` is a trap for whoever reads it next.

**The pen now shuts the colour's own SY box.** Asked for on 9 Dec: blue
means discontinued for SY and red means held for SY, so the colourway's
Warehouse pair in the editor cannot go on offering SY. The sheet had
behaved that way since 5 Dec — SY-AV drops the colour on the mark — and
the editor still drew the tick, which was the editor contradicting the
sheet about the same garment.

Drawn off, never written off. `sell` is still the stored channel and is
what both boxes do their arithmetic on, so rubbing the pen out brings the
colour back exactly as it was — and it is how the server already reads
it: `_colour_filter` drops the colour on the MARK and leaves
`whs_channel` alone. Checked end to end on style 619, the one row in the
book that carries a hand pen: the editor draws SY off and shut, and a
Save with nothing changed leaves pen, channel, band and order
byte-identical.

The pen had to reach the editor first. `mark` is the Matrix card's own
column and the style load had never sent it; it goes down beside `zone`
and is read-only for the same reason — `write_style` puts the stored one
back whatever the payload carries, so no save from this screen can
repaint a colour.

**Said in words, not only in a shut box.** The row names the pen beside
the Warehouse boxes, in the colour the card writes it in. It sat out on
the head row with Rep Sample first, which pushed the Warehouse pair onto
a line of its own — on the one kind of row that most wants reading in a
glance — so it moved inside the Warehouse group.

**And the Salesforce list's SY-AV button obeys it too.** The button is
named after the sheet; picking a colour the sheet drops would send
Salesforce a variant it calls unavailable. 000-AV is untouched, because a
colour stopped for SY still goes to wholesale. `stoppedForSy` is one
function in `systop.js` now, read by the editor, the Salesforce list and
the Matrix sheet alike — the sheet had been naming the two pens itself.

**Yellow reached the style card.** Asked for on 9 Dec: mark the empty
boxes that matter. The eight sections already had the colour and it
already meant *this one is your turn*, so the card borrows the meaning
rather than inventing a second one — same yellow, same place (inside the
box, not behind the label), and a hover that says why this one is asking.
The two rules are written separately, `.field.marked.is-wanted` for the
sections and `.field.is-wanted` for the card, so neither reaches into the
other’s markup.

Three cases, and all three are a box that is empty **while something else
on screen has made it matter**: Collection-SY on a style ticked for SY,
Style-SY once *Different SY name* is ticked, and the Warehouse sum when
neither box is. The last is a readout rather than a field, so the colour
goes on the word.

**It is deliberately not applied to everything.** The ask was "apply the
logic to all case", and the data says that cannot mean every field.
Counted on the live database the same day: `finishing_location` is empty
on **1,675 of 1,675** styles, `gauge` on 1,674, `style_number` on 1,674,
`collection_sy` on **878 of the 878** that sell on SY, and `collection_id`
is set on all of them. Switching on the first three paints every card
yellow in four places at once, which is a report about the import rather
than a question anybody standing on that card can answer — and a colour
that is always on says nothing. The content code is worse: its table is
empty, so a yellow box would be asking for something Save then drops.

**And the warehouse one marks nothing yet, by the data's own shape.**
`styles.sell_sy` and `styles.sell_000` are `NOT NULL DEFAULT true`, so
"nobody has said" has no way to be stored: every one of the 1,675 reads as
at least one channel. The 188 rows whose `whs_channel` text is empty are
the ones the import never placed — and their flags still say BOTH, because
that is what the default said for them. So the yellow on the sum fires on
a state somebody creates while looking at it, untick both and the garment
is off everywhere, rather than on a backlog. Marking those 188 would mean
reading the empty `whs_channel` instead of the flags, which is a decision
about what the blank means and is Luthfi's to make.

The three that landed are the ones where the answer is both wanted and
available to the person looking: a backlog of 878, a tick somebody just
made, and 188 styles nobody has placed. The rest are listed here so the
decision is a decision and not an oversight, and any of them is one prop
away if the answer is "paint it anyway".

**A style opens to its colours**, one row each, and a colour in the top
band of the Matrix Master card — above the thin black rule — is marked
**Rep Sample**. That band is the sample the rep carries rather than a
colour the shop sells, which is the one thing worth saying about a variant
before anybody decides what goes. `zoneOf` is read from SheetCard.jsx, the
file that decides which band a colour is drawn in, so the page and the card
cannot disagree.

It changed where the rows come from: `api.matrix` rather than the style
list, because those rows carry the colourways AND the band each sits in.
They arrive in the running order the team arranged, which is right on a
sheet and wrong on a list you are hunting a garment in, so the page sorts
by name — the same reason Browse is alphabetical.

What is held is which styles are left OUT, so a style that arrives in the
season tomorrow is in the list without anybody ticking it. All and None act
on what the search is showing rather than on the season: a button that
quietly picked the rows the search was hiding would be the worst kind of
tidy. Nothing is stored anywhere — not in the browser and not on the
server — and the page says so beside the disabled button.

**Salesforce Sync in the editor: the screen, before the connection.** Asked for on
9 Dec, interface only. A tenth tile in the style editor lists the style's
variants — a variant is a colour in a size, which is what a shop sells and
what Salesforce calls one — with the code each would carry and a tick per
row. Nothing is sent: the page says so at the top, and the Send button is
disabled with the reason on it rather than left to be found by pressing.
Built this way round on purpose, so the team can argue about which variants
belong in the shop before an account that can write to it is wired up.

It needed the style code out of StyleEditor.jsx, where it had been six
inline parts. `frontend/src/sku.js` holds the order, the all-six-or-nothing
rule (`concat` skips a NULL and hands back K58W, which reads as a code and
is not one — the same rule is in `repo.sheet_rows`), and the variant code
built from it. Two screens, one answer to "what is this garment called".

**And the four index cards have four pictures.** They shared the magnifier
on the reasoning that they are all look-ups, which is true and useless:
four identical icons in a row of four is a row with no icons at all, and
the eye reads the words instead — which is what the picture was there to
save it doing. The release plan is a calendar, the margins a percentage,
Spec & Pola a drafting compass, and Browse keeps the magnifier, being the
one that really is a search.

**« folds the style card out of the way.** Asked for on 9 Dec. Eight
sections of a garment are typed under that card and the card is most of a
screen tall — photograph, SKU, warehouse, finishing, sizes, linked seasons
— none of which is being looked at while somebody enters measurements.
Folded it is one line: the season, the name and the SKU. Measured on a
1600px screen: the card goes 814px to 49px and the section starts 584px
higher up.

**And the SKU on that line is six cells, typed at last.** `styles.sku_code` has been a
column with no way in since the editor was built — the card draws the six
parts it would be made of, and the comment beside them said "read-only here
until the accounts that may change it are built". They are built, so it is
open to the two accounts that enter data, the editor and the checker;
everybody else reads it. It matters because the derived code needs the
content, the gauge and the style number, and not one of the 1,675 styles
has all three: until somebody could type it, every SKU on every screen was
a dash. Drawn as the six cells the code is made of rather than one box: three of
them are the season’s and a single field would ask somebody to retype what
the app already knows. Each is sized to its answer — one letter, one digit,
three digits — because an `<input>` left alone is twenty characters wide
and the typed cells were wider than the chips beside them put together.
Written through `update`, so they are fields like any other — Save, the
unsaved-work prompt and ⌘Z all see them.

**And one of the three cannot be filled in at all.** `save_style` looks a
content code up in `content_codes` and writes NULL when it finds nothing,
and that table has **0 rows** — so the Content cell would have taken typing
and dropped it on Save. It is drawn as a read chip until there are codes to
pick from, with the reason on hover. This is also the answer to something
recorded here on 9 Dec and left as a curiosity: 0 of 1,675 styles have a
complete SKU. Content is the part no style can have.

**The yellow moved inside the box.** The three colours went on the whole
field — label, hint and all — on the reasoning that a yellow box under a
black label reads as an error. Asked for the other way round on 9 Dec, and
the other way round is better: the thing that wants filling in is the box,
and a tint behind the label coloured the question rather than the answer.
It is `#FFFF00` now rather than a wash, and a disabled box keeps the app’s
grey — a box nobody can type in is not asking for anything.

The button itself was 30x26 with a 16px chevron and read as a smudge — it
is the one control on that card that is only a picture, so it has to carry
itself. 40x34 with a 22px chevron, in the ink the rest of the card is
written in.

And the arrow sat off centre in it, which turned out not to be the arrow:
`.style-panel > :first-child` is the rule that divides the picture column
from the form, and the fold button had become the card’s first child — so
the button took the 22px of padding (squashing the chevron left) and the
picture column quietly lost its dividing line. The column is `.style-ident`
now and the rule names it. A rule written for whatever comes first follows
whatever is put there.

It took a second change to be worth anything. A 49px strip beside the
480px Select Section card left the section exactly where it was, so folded
the editor is one column and the nine tiles are drawn small, in a line.
Above 2300px, where the editor is three columns and `.editor-grid` is
dissolved into them, the strip spans the row instead and the tiles and the
section share what is under it — otherwise folding bought a 1100px column
of nothing.

**The band says who is signed in, and the way out moved inside it.**
Asked for on 9 Dec. It was a Sign out button on five of the thirteen
screens, which answers "how do I get out" and not "who am I" — the
question the moment there are four accounts instead of one shared
password. An editor and a checker are handed the same screen and may do
different things to it, and the first thing somebody does when a field
will not take typing is wonder who the app thinks they are. The name is
the control now, on every screen with a band, with the role on the hover
and in the menu. A guest reads **Guest**.

It is in the band’s top right CORNER, not at the end of a row: the band
wraps — the style editor’s is three lines at 1100px — and an auto margin
put the chip on whichever line the wrap happened to leave it, which on the
editor was a line of its own with nothing else on it. It is lifted out of
the flow, the first row keeps 150px clear so nothing runs under it, and it
measures 20px from the right edge on all thirteen screens at 1100, 1280,
1600 and 2000px.

**And you can change your own password**, which until now meant asking for
`seed_users.py` to be run again. `POST /api/auth/password` asks for the
current one as well as the new one — a session is twelve hours long and
lives in a browser, so an unattended screen was enough to take an account
over, and this is the one call that would let whoever found it keep the
account. The session survives the change: tokens are signed with the app's
own key, not with the password, so nobody is signed out by changing theirs.

Two refusals that had to be written down rather than assumed. A **guest**
has no account to change. And the **shared app password**, which still
signs in as "operator" with no row behind it, is refused too — writing one
would quietly turn a way in that everybody shares into somebody's own
account. `set_password` leaves the role alone (this is not promotion) and
touches active accounts only, so an account that has been turned off
cannot be typed back into. The six-character floor moved into
`users.MIN_PASSWORD`, which the seeder now reads as well, so the form and
the script cannot drift into two different rules.

**Undo and redo got buttons, and redo got built.** Asked for on 9 Dec: the
stack had been reachable by chord alone since it was made, which answers
"how do I undo that" for the person who already knows and nobody else. Two
arrows in the band’s right-hand corner, on every screen, each off when
there is nothing for it to do and each naming on hover what it would take
back or put forward. A button that greys out says the half a keystroke
cannot: that there is nothing to take back.

Redo had been left out on purpose — "an oops, not a history" — and a Redo
button that is always off is not an answer, so every step learned the way
forward as well as the way back. `undone` is the road not taken: emptied by
the next thing anybody does, as every undo stack does it. A step with no
redo never reaches it, because a button that does nothing when pressed is
worse than one that is off. Coalesced typing keeps the OLDEST way back and
the NEWEST way forward, so ⌘Z goes to before the word and ⇧⌘Z returns to
its last letter.

The corner is one element now (`BandRight`) holding the arrows and the
account chip: two things pinned to one corner by two rules is two rules to
keep in step. The band’s top row keeps 230px clear rather than 150.

The first drawing of the pair was wrong and was said so: 32x30 buttons with
a 7px radius, which read as decoration — smaller than everything around
them, in a language nothing else on the band speaks. They are a pill now,
42x34 each, bordered and sized like the name beside them, with one hairline
between the two ends so the pair reads as one control. 16px of air before
the name, because the tools and who you are are different things.

**And the band has one Save.** The green Save chip went with the same
change. `save(false)` wrote "active" and `save(true)` wrote "draft", so
leaving only Save draft — which is what "remove the Save button" would have
meant literally — would have taken every style somebody saved off the
Matrix sheets, which filter drafts out. The one that is left keeps the
style’s own status instead of deciding one. Parking an active style as a
draft is no longer offered on that screen; nothing else changed.

**⌘Z, on every screen that can name its own opposite.** Asked for on
9 Dec. Most of this app writes the moment you let go — a card dropped in a
new place, a pen on a colourway name, a tab out of a cell. That is right
for sheets the team fills in all day and it means a slip is silent: a card
that has quietly moved three places is the kind of thing nobody notices
until the sheet is printed.

The availability sheets had had their own ⌘Z since 5 Dec, twenty deep and
bound to the window. `frontend/src/undo.js` is that stack, lifted out of
the page: a step is a label and **one function that makes one call with the
value that was there before**. Nothing replays a sequence and nothing diffs
two states.

What records one: a cell on the matrix grid, the Matrix Master order, a
block reset, the pen, the highlighter, a colourway renamed, a colourway
dragged into another band, a note in the Legend, the design sheet's
markers, the reshoot flag, a checker's yes, and every field in the style
editor. What records nothing, on purpose: deleting
a style, deleting a colourway, uploading a photograph. One step is one
request, and a deleted style is not one request away from being back — so
⌘Z does nothing there rather than something approximate.

**Three rules it rests on.** It is in memory and only for this visit: a
stack that survived a reload would offer to undo something the person
stopped thinking about hours ago, and one kept on the server would be a
second opinion about the order for everyone else. It is thrown away when
the screen changes, so ⌘Z on the colour table cannot reorder a matrix block
somebody left ten minutes ago. And it stands back while the caret is in a
box — a text field has its own undo and that is the one being asked for.
Leave the field and the stack has the whole change to it, as one step: the
form tags each step by field, so eight keystrokes are one ⌘Z and not eight.

**And a box nobody has typed in holds no undo.** Standing aside for a
focused field is right while somebody is typing in it and wrong the moment
they are not: clicking a colourway name to read it puts the caret in an
input and changes nothing, so ⌘Z went to a browser with no edit to take
back and PDM had already stepped away from it. The pen pressed a second
earlier — the thing being asked for — was unreachable. `typing()` compares
the field's value against the one it was rendered with, so an untouched box
is not typing. Found by pressing ⌘Z the way the sheet is actually used,
not by reading the rule.

Two things fell out of building it. **A save empties the editor's stack**
rather than offering to put a saved field back, which would dirty the form
again behind a figure somebody else may already have read. And **every
writer took a `track` argument** — the undo of a cell calls the same
writer that wrote it, with the old value, and must not record a step of its
own or ⌘Z sits there toggling one cell for ever.

**The playground numbers its cards, and prints.** Asked for on 9 Dec. The
board is where a running order gets worked out, and a running order with
nothing to read it by is a row of pictures: every card now carries its
place — 1, 2, 3 — on a strip above the picture, where the Matrix Master
draws its own. Above and not on it: a number over the garment covers the
thing the board is there to look at. They renumber as a card moves. It is the
position on this board and nothing else; no style is numbered.

**Print** is beside the size chips and prints what is on screen rather than
opening a sheet of its own — the board IS the arrangement being discussed,
and a second rendering of it is a second thing to keep in step. One rule
had to change for it: `@media print { .pg { display: none } }`, from when
the board was a panel above the Matrix sheets and must not print on
somebody else's paper. It is `.pg:not(.is-page)` now, and the page marks
itself.

**And the note strip has a switch.** Asked for on 9 Dec. The yellow line
under each photograph — *SEND TO PB* and the rest — is drawn on every card
whether or not that style has a note, because taking it off the empty ones
would leave the names in a row sitting at different heights. On a sheet
where six styles in two hundred carry one, that is a line of card height
on every card for nothing. **Notes** joins Checklist, Attributes and
Editing in the bar, on by default, remembered in this browser.

**And a funnel on every heading of it.** Asked for on 9 Dec, as "like a
spreadsheet" — which is exactly what it is: the sheet view IS the workbook,
and the workbook has an autofilter on every column. The Matrix grid has had
one since the bands went on, so this is `ColumnFilter` again rather than a
second one to keep in step: the same sort, the same search, the same ticks,
the same `null` meaning all of them.

What had to be generalised is where the text comes from. The grid reads a
row's columns; the sheet reads a row through the cell functions that DRAW
it — WT KG is two numbers folded into *0,244 – 0,310*, the prices are
formatted, and a filter built on the stored value would offer values that
appear nowhere on the screen being filtered. `passesFilters` and
`valuesFor` take a `textOf` now, defaulting to the grid's own reading, so
the grid is untouched. The sheet's reading also maps the dash to blank: a
list offering "—" beside "(Blank)" is two names for one answer.

Three decisions worth keeping. **The count line says both numbers** while a
funnel is on (*52 rows of 696*), because a count that quietly changed reads
as rows having gone missing. **Hiding a column clears its funnel**, since a
filter nobody can see is a filter nobody can find and the row count would
be short for no reason the screen gives. And **the style column has one
too** — it is the column always drawn, and "show me these four garments" is
a question the sheet gets asked.

One thing it cost: `.colf-panel` inherited its colour from whatever it
hangs off. It is drawn in a fixed layer but it is still a child of the
`<th>`, and the sheet view's header is white on deep green — so every value
in the list was white on white, legible only by its tick. The panel carries
its own colour now.

**And Export CSV follows them.** Asked for straight after. The server
cannot answer this one: the funnels narrow by what a cell SAYS, so a server
doing the same would need a second copy of how every column draws, wrong
the first time one changed. So in sheet view the sheet downloads itself —
`frontend/src/csv.js`, the columns left on screen, the rows the funnels
left in them, in the order they were sorted. Comma separated, CRLF ended,
quoted only where a field needs it, which is what Python’s writer does on
the server; the ranges this sheet is full of carry commas, so most of them
are quoted. With the sheet off the button is the server’s link again, and
the two questions — "what am I looking at" and "every row of every style"
— stay apart under one word.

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

**2,724 assertions, all passing.** 879 mutants, 879 caught. It was 2,756
and 909 until Shortcuts was reverted on the day it was built, and the 32
assertions and 30 mutants about it went with the row. Mutants are reverted
from an in-memory copy of the file, never from git.

Sheet view brought 37 of those assertions and 23 of the mutants: the cell
functions read live out of Browse.jsx, the left joins, the SKU rule, and
both sticky axes. The band filters brought 30 and 20, the collection
filter pinned in all three queries at once. The Columns picker brought 23
and 19: that every column is in one of the six sections and none of them is
empty, both halves of the `null` reading, the order a column comes back in,
and that the heading row and the body are drawn from the one narrowed list.

The sheet's funnels brought 24 and 16, and the download 16 and 10 — the
quoting rules are run rather than read, including the two that cost a file
its shape: an unquoted comma splits a row in two, and an undoubled quote
swallows the rest of the line. Eight of the funnel ones are run too:
`passesFilters` and `valuesFor` are pure, so the second reading is
exercised against the real functions with a cell function of its own.

The account menu brought 35 of those assertions and 22 of the mutants,
including both halves of every refusal on the server and a list of the
thirteen screens with a band, so a fourteenth cannot arrive without one.

⌘Z brought 81 of those assertions and 41 of the mutants, and redo 35 more
assertions and 10 mutants — run against the module, including the two that
decide whether a button lies: a step with no way forward must not reach the
redo list, and a redo whose request fails must come off it all the same. The stack is
plain JavaScript with no JSX and nothing from the DOM, so unlike almost
everything else in this file it is imported and RUN rather than read: the
depth, the order steps come back in, the coalescing, and that a step whose
request fails is still taken off the stack. The rest are read — a pin per
write that records, and a pin per delete that does not.

Two of those mutants were wrong before they were right. **A renamed section
*label* survived**, because the pins read the section key and the label is
only what the panel prints — the mutant that bites is moving a column's
key, or emptying a section by moving its columns elsewhere. And
**`colf-find` matched three times** in the picker (`colf-find-input`,
`colf-find-clear`), so a one-off rename left the substring in place and the
pin green; the mutant renames every `colf-` at once.

And ⌘Z turned up the same trap twice more. **A slice ran past its
function** again: "deleteStyle records nothing" was satisfied by
`resetOrder`'s step, which sits right under it — a character count is not
a function, and the slice ends at the next `const` now. And
**`print-color-adjust: exact` appears nine times** in the stylesheet, so
the pin that the board's numbers survive a printer with backgrounds off was
green whatever happened to the rule it was about. It is anchored to
`.pg-no` itself.

The release plan and Shortcuts brought 55 of those assertions and 30 of
the mutants; the Shortcuts half of both went out with the revert the same
day, three of the four gaps below with it. Four of those mutants were gaps rather than confirmations,
and three of them are the same mistake: **a pin that found the wrong one
of two.** `onDragStart={readOnly ? null` is written twice on the release
board — once for the library, once for a block — so a loop that checked
every withheld handler by name was green with blocks still draggable
between releases. It is pinned per site and counted. The other two were
the two halves of the Shortcuts drop rule, pinned as one. The fourth:
`boardByLabel` matching a PREFIX passed every test, because every case
used a whole label — `boardByLabel('Mast')` has to give nothing.

Arranging the Matrix brought 27 of those assertions and 21 of the
mutants, and the two halves of the style screen 83 and 34. Five of those mutants were gaps, not confirmations:

1. **The uploads pin matched the wrong route.** Both upload signatures end
   `image: UploadFile = File(...)`, so the pin on the GARMENT's photo was
   green with that route handed back to anybody who can save. Sliced per
   route, and counted, so a third upload route cannot arrive without a gate.
2-5. **`write_style`'s four unconditional writes had no pin at all** — the
   season, the collection, the status and the name check. They are the ones
   that would have quietly emptied a style.

And two more were green before they were right. **A gate's DIRECTION was
unpinned**: `if who["role"] in PANEL_WRITERS` reads almost identically to
`not in` and lets in exactly whom it was built to stop, so all three gates
are pinned on the `not in` now. And **the SKU strip is drawn twice** — the
folded one-line version and the open block — so a pin that found either
confirm button was one the other could be opened behind. It is counted: 2.

The yellow going everywhere brought 67 of those assertions and 19 of the
mutants, and the front door's four rows 23 and 8. `ask` is pure, so it is
RUN rather than read — Node cannot import a `.jsx` file, so the one line
is sliced out of the real one with `cut` and evaluated, which is the
difference between pinning the app and pinning a hand-written twin. The
cases that matter are `0` (an answer) against `''`, `null` and
`undefined` (not one).

Half the rest are about what is NOT asked: a mutant that makes Notes ask,
or drops `sellsSy &&` off the retail price, has to fail. The nine Index
Matrix attributes are pinned to carry a reason EACH, because they are
drawn in a loop and a loop with one reason for nine fields says nothing.

**The browser caught a crash the build and the pins both missed.**
`PricingSection` called `ask` without importing it; `npm run build`
passes on an undefined global and no pin named Pricing in the list of
files that read the helper. Both are fixed, and the second pin is now
"a section that calls `ask` cannot fail to import it", which is the shape
of the bug rather than the instance of it.

The pen shutting the SY box brought 31 of those assertions and 24 of the
mutants. `stoppedForSy` is pure, so it is imported and RUN — including
against `''`, `null` and `undefined`, which is the state of all but one of
the 3,582 colourways and where a careless rule would shut every SY box in
the book. The rest are read: that only the SY box hears the pen, that the
tick comes off AND the box refuses the click, that nothing the pen says
reaches `whs_channel`, and that 000-AV on the Salesforce list is left
alone.

One of those pins was green before it was right. **`SY_STOPPED_LABEL[stopped]`
is in the shut box's title as well as on the row**, so the pin that the
row says which pen it is survived the visible words being replaced with
"SY". It is anchored to the span's own closing tag, and the hover has a
pin of its own. A second one named the class without the guard that draws
it, and passed with the note switched off altogether.

The yellow brought 23 of those assertions and 22 of the mutants. Half of
them are about what is NOT painted: a mutant that adds `is-wanted` to the
gauge cell, to the style number, to the content chip or to the finishing
select has to fail, or the measurement above is a comment rather than a
rule. The count of askers on the card is pinned at two fields and one
readout, so a fourth cannot arrive without someone opening this entry.
Two more are about the pair of CSS rules: dropping the `>` from
`.field.is-wanted > .input` reaches into every nested field, and merging
the card’s rule with the sections’ lets either break the other.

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
