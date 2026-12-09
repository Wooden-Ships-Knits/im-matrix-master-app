# PDM — how to use it

**For the team at PT In Fashion.** Written 2026-12-03, against the app as it
stands that day.

PDM is the IM MASTER and Matrix Master workbooks, rebuilt as a website. One
row per style per season, with its colourways, yarn, weights and prices. The
same cards, the same blocks, the same printed sheet — but one copy of the
data, which everyone is looking at at the same time.

**There is a recorded walk through all of it** —
[`mockups/2026-12-03-pdm-walkthrough.mp4`](mockups/2026-12-03-pdm-walkthrough.mp4),
four minutes, no sound. Watch that once; read this when you want to find
something again.

> If something here does not match what is on your screen, the screen is
> right and this is out of date. Say so.

---

## 1. Getting in

**A username and a password, your own.** There are four kinds of account,
and which one you have decides what you can change:

| Account      | May change                                           |
| ------------ | ---------------------------------------------------- |
| **operator** | everything on a style except the eight sections      |
| **editor**   | that, and the sections — this is the entering job    |
| **checker**  | that, and confirming a figure somebody else entered  |
| **guest**    | nothing                                              |

The eight sections are the tiles down the style editor: Index Matrix, Yarn,
Operations, Packaging, Shipping, Costing, Pricing and the BOM. An operator
sees them and cannot type in them — the heading says **Read only** and the
boxes are dead. Everything else on the style — its name, season,
collections, warehouse, colours, the photo, the X/L grade — an operator
fills in like anybody else.

Ask whoever set the machine up for an account. Nobody shares one: the point
of them is that a confirmed figure can name the person who confirmed it.

**Continue as guest** gives a read-only Browse and nothing else, and lasts
twelve hours. It is for showing somebody the range without giving them an
account. The check is on the server, so a guest cannot change anything by
finding a hidden button.

Signing in lasts twelve hours, then asks again. The season you picked stays.

Two sites look identical:

- the one with a **red DEVELOPMENT band** across every page is for testing.
  Nothing in it is real.
- the one with **no band** is the real one.

If you are typing real work into a page with a red band, stop and move.
---

## 2. The front door

Pick a **season** first. Everything else is built one season at a time, and
nothing opens until a season is chosen. The season you pick follows you
from screen to screen, so the next sheet opens where you left this one.

Then the boards:

| | |
|---|---|
| **Matrices** | Master · SY-AV · Pricing · 000-AV · Shoot · Sales Historical · Playground |
| **Colour** | Color Board — a **separate app**, at color-board.pt-infashion.com |
| **Indexes** | Browse |

Two things worth knowing about this screen:

- **The search box finds boards by what they are for, not by their name.**
  Type `photos` and you get Shoot. Type `price` and you get Pricing. Type
  `av` and you get both availability sheets. You do not have to remember
  what a board is called.
- **Drag the cards into your own order.** It is remembered on your machine,
  for you only. A small reset appears on a section you have rearranged.

Some screens have no card on the front door — Add, Design, Checklist and
Report are hidden while the rebuild is being shown one screen at a time.
They all still work if you type the address, and the top band of every
other page still links to them.

**There is no Matrix link in the top band any more.** Come to it from the
front door, or — better — from the style itself: open a style and press
**Show in Matrix**. That lands on the right season, the right collection
and the right card. The band link did none of that; it dropped you
wherever the Matrix had been left, with nothing selected.

### The playground

Its own card in **Matrices**, last in the row. It was a panel above the
Matrix sheets until 7 Dec 2026, open or closed on every tab, sitting
between you and the sheet you came for. It is a board of its own now — the
one in that row that is not a sheet, which is what its drawing of loose
cards says.

**Under the board is the season's Matrix Master layout** — every style on
the sheet, grouped by collection and in the sheet's own order. Drag one up
onto the board, or just press it. A style already up is greyed where it
sits. Fold the layout away with the **Matrix Master** heading when the
board is what you want to look at.

Or search a style — any season, not just the one you are in — and click it
to put a card on the board. Drag the cards into whatever arrangement you
want. **S / M / L** sets how big they are drawn. The **×** on a card takes
it off the board, and **Clear** empties it. Double-click a card to open the
style.

**Nothing on the board changes anything.** Moving a card here does not move
it on a sheet, does not renumber anything and does not touch the style. That
is the point — it is where an arrangement gets worked out before it goes on
a sheet.

**It is kept in your browser, not on the server.** It is still there after a
reload and after closing the laptop. It is **yours alone** — a colleague
opening the playground sees their own empty board, and clearing your browser
data clears it. One board per season. It does not print.

---

## 3. The Matrix screen

Five sheets of the same season, as tabs: **Matrix Master**, **Pricing
Matrix**, **SY-AV Matrix**, **000-AV Matrix**, **Shoot**. Sales Historical
is in the row with them but is its own screen, because it asks for a period
as well as a season.

### The bar across the top

The same bar on every sheet. Left to right along the second line:

- **what the cards carry** — on Matrix Master only: *Checklist*,
  *Attributes*, *Editing*. Turn **Editing** off and the sheet is a sheet:
  no pens, no remove buttons, nothing to knock. That is how to show it to
  somebody who should not be changing it.

  **Attributes** has a caret beside it. Open it and tick only the rows you
  want — gauge alone, or ply and yarn — and every card drops the rest. The
  caret then shows how many of the ten are on. **All** puts them back,
  **None** empties the block, and the choice is remembered in this browser
  and carried through to **Print**, where the page fits more rows of cards
  because each card is shorter.
- **the availability switch** — *Only the ones still to shoot* on Shoot,
  *Show colours with no channel recorded* on SY-AV and 000-AV.
- **the yarn chips** — `COTTON` `MERCER` `GRASSY`. None lit means all of
  them. They can be combined: light MERCER and GRASSY to see everything
  that is not the house cotton. Read off the style's **name** — see §7.
- **Filter…** — narrow by any attribute: every 1 Ply, every Raglan, both at
  once. Type at it rather than scrolling ninety yarn types. It is the same
  filter the Attributes grid uses, so the two views of Matrix Master never
  disagree about which styles are being looked at.
- **Find a style**, with a count beside it. While anything is narrowing the
  sheet the count reads "23 of 223" instead of "223 styles".
- **the season and the collection**, then **+** to add a season, then
  **Print**.

### Matrix Master

Two views: **Layout** (the cards, as they print) and **Attributes** (the
same styles as a table).

**Neither view types an attribute.** Weight, gauge, construction, base body,
sleeve, length, ply and yarn are read on both and entered in one place: the
style editor's **Index Matrix** section, one style at a time. On the
Attributes grid, click the style's name to go there. The sheet is for
arranging and reading; the same field editable on three screens is how it
came to be filled in differently on each.

The cards are in **collections**, in blocks, numbered down the block. Above
the first block is the **key** — what the colours and marks on a card mean.

**To rearrange a block, drag a card onto the card you want it to sit
before.** Only within its own collection: which collection a style belongs
to is data, not layout.

On each card, from the top:

| | |
|---|---|
| the number | the style's place in the block |
| **band**, with a star | click the bar to band the style, click again for the next colour, again to clear. **Hover a banded bar and a popup says what that band means this season** |
| **highlight** | click the bar under it to highlight, again for the next colour. **Hover it for what that colour means this season** |
| **NEED NEW PHOTO** | a flag you set, for a garment that has to be reshot. This one is the garment's own photograph — to flag one COLOUR, open the style and use the button above the picture |
| **two circles** | whether this garment sold on **SY** and on **WHS 000** — see §8 |
| the photograph | click to see it large, double-click to open the style, hover for **Add / Replace photo** |

### Getting from a style to a sheet

In the style editor, under the photograph, **Show in Matrix** asks which
one: **Matrix Master**, **Pricing Matrix**, **SY-AV Matrix**, **000-AV
Matrix** or **Shoot**. Pick one and it opens at that style — right season,
right collection, scrolled to the card.

A sheet the style has no row on is not in the list. A style sold 000-only
has no **SY-AV Matrix** to go to, so it is not offered one; the same the
other way round. The menu asks it the way the sheet does: the colour's own
warehouse decides, and a style that sells only one way lends that channel
to a colour nobody has filled in.

So a style sold both ways whose colours have no warehouse recorded is
offered neither availability sheet — those colours are not on either sheet
until **Show colours with no warehouse recorded** is ticked there. The
sheet can be wider than the menu, never narrower.

**Matrix Master**, **Pricing Matrix** and **Shoot** are always offered:
they carry every style. A style already photographed is still not among
the cards on Shoot, which is itself the answer.

Unsaved work still stops you first, whichever sheet you pick — the sheets
read the database, so leaving without saving would open one that does not
have your change on it.
| **EXACT REPEAT** or **NEW** | whether this product ran in an earlier season |
| **TAG: C1** | how this style's colourways are named — `C1`, `C1/C2`, `C1 STRIPE` |
| the colourways | each in the pen its own history gives it — see below |
| the attribute rows | weight, gauge, construction, base body, sleeve, ply, yarn … — read here, typed in the style editor's **Index Matrix** section, and narrowed to a few by the caret beside **Attributes** |
| the checklist chips | IM, IM-P, Y%, P, S … — hover one for what it is |

### Hover any mark and the key comes to you

You do not have to open the **Legend** and find the row. Put the pointer on
a mark and that row appears under it — the same chip, the same words,
because it is the same row.

It works on everything the Legend explains:

| hover | and you get |
|---|---|
| the **number** | 000 only · SY only · Both channels |
| a **circle** above the photo | what it says about last season — and, on a ringed one, the ring's own line as well |
| a **colourway name** | the pen it is written in, and the yellow background if it has one |
| the **band** or the **highlight** | what your team decided it means this season — see below |

### What the hand marks mean

Everything above is worked out from the data, so its meaning is fixed and
written into the app. Five marks are not: the **band**, the **star** on it,
and the three **highlight** colours. Those mean whatever the team decided
this season — and until somebody writes it down, only the person who marked
the card can read it.

So write it down. Open the **Legend**, and at the foot is **Marked by
hand**: one box per mark. Type what it means this season and click away.
From then on, hovering that mark on any card shows your words.

Three things to know:

- **It is per season.** Purple in FALL 26 is not purple in FALL 27. Each
  season is written separately, and starts blank.
- **Everybody sees it.** It is saved on the server, not in your browser,
  so what you write is what the team reads.
- **Turn the Editing switch off** and the boxes become plain text — the
  Legend is a key again, not a form.

Hover a mark nobody has explained and the popup says so, rather than
showing nothing. That is the gap made visible, not a fault.

**The pens on a colourway name are not chosen, they are worked out.** Two
facts crossed, straight off the workbook's own key:

| | |
|---|---|
| **green** | a colour new to this garment |
| **black** | a colour it ran before |
| **bright pink** | new, and wholesale-only |
| **light pink** | a repeat, and wholesale-only |

A colour sold on SY and nowhere else lives **below the red rule**, where the
band it sits in already says so — which is why there is no SY pen. A pen you
apply by hand still wins, because you meant it.

**Dragging a colourway across the red rule changes what it sells on.** The
three bands are not just a layout — they are the channel:

| | |
|---|---|
| above the black rule | the sample colour | sells on 000 |
| between the two rules | the 000 list | sells on 000 |
| **below the red rule** | the SY-only list | SY, and nothing else |

So carry a colour **down** under the red rule and it becomes **SY only** —
it leaves 000-AV and appears on SY-AV. Carry one **up** and it stops being
SY-only: on a garment sold on 000 alone it becomes **000 only**, and on a
garment sold both ways it becomes **both**, so it stays on SY-AV as well as
joining 000-AV. Widening rather than narrowing is deliberate — a colour
quietly disappearing off a sheet because somebody moved a row on a
different sheet would read as a deletion. Narrow it afterwards in the style
editor if that is what you meant.

Moving a colour **between the sample band and the list below it** changes
nothing: both are above the red rule, so the colour has not changed sides.
Nothing else on the card moves either — only the colour you dragged.

**Both rules run straight across a row of cards**, so the sheet can be read
by running an eye along them. A card whose name takes a third line, or
whose colourway name wraps, or that has two sample colours, would otherwise
sit its rule 16px below its neighbour's. The slack is taken under the name
and above the rule. Move a card and the rules re-level, for the row it
leaves and the row it lands in — and again when the window is resized and
the cards rewrap into different rows.

The style editor's **BOM** section lists the colours flat, with no rules in
it, so the one above the black rule is marked **Rep Sample** at the end of
its row. It is a note, not a control: the band is set by dragging the row
on the Matrix card, and that is the only place it is set.

**To add a style**, use the empty slot at the end of a block. It belongs to
that collection and that season by virtue of where it was added, so neither
is asked for. Or **Import an existing style** — use this for a repeat.
Typing a repeat's name out again makes a *new* garment that happens to share
a name, and loses the link the sales report reads.

### Pricing Matrix

The same styles, the same blocks, the same numbers as the layout sheet,
showing prices instead of attributes. Numbered the same on purpose: a price
is looked up by where the garment sits on the sheet, and two sheets numbered
differently would mean counting columns twice.

### SY-AV and 000-AV

**One picture per colour, not per garment.** Matrix Master shows a garment;
these show what is actually available to sell on a channel, which is a
colour. Columns are styles, rows are that style's colours on this channel,
alphabetical down the column.

The same colour can be on **both** sheets. They are not two halves of one
list — they ask the same question of two channels.

**The numbers are these sheets' own**: 1, 2, 3 down what is actually drawn.
Not the Matrix Master's, which on a sheet showing 23 of a collection's 68
styles would number them 1, 2, 4, 10, 16 — the Master's numbers with holes
in, which nobody can read a column by.

**They can be rearranged, and by default they follow Matrix Master.**

- **Drag a card by its number strip** — the grip appears when you hover it.
  Not by the picture: the picture opens on a click and the style on a
  double-click, and a draggable frame would start a drag out of both.
- Dragging renumbers **every style in that collection**, not just the ones
  currently on screen. Styles hidden by a filter keep their place.
- The block head then says **· arranged**, and offers **Matrix Master
  order** to put the whole block back. Back to *following* it, not to a copy
  of today's numbers — so a block you have reset keeps following the Master
  as the Master changes.
- **Undo**: ⌘Z (Ctrl+Z on Windows), or the Undo button on the block the last
  move happened in. Twenty deep. It is an "oops", not a history — it is
  forgotten when you change sheet, season or collection, and when you close
  the page.

**Photos.** Hover a frame for **Add photo**, or **Replace** where that
colour already has one of its own. The first colour of a style shows the
style's photograph until it is given one.

**Asking for a photograph.** Open the style and use the **Mark** button
above the picture. It is about the picture on screen, so pick the colour
in the dropdown first — the first colour is the garment's own photograph,
and marking that one is the same **NEED NEW PHOTO** flag the Matrix Master
card shows. It is written the moment you press it; there is no Save.

**A new style starts flagged.** It has no picture of it yet, so it is on
the list from the moment you save it — nobody has to remember to press
Mark. When a save then puts a photo on a picture that is still flagged,
the editor asks whether to take the flag off, naming the pictures. It
never takes it off by itself: a file arriving is not the same as somebody
looking at the new picture and agreeing it is the shot they wanted.

A flagged colour then carries a red **NEED NEW PHOTO** band across the top
of its picture here and on **000-AV**. Not on **Shoot** — that sheet is
already the list of colours with no photograph at all.

**Discontinued and held colours are not on SY-AV.** Pencil a colourway
**blue** on its Matrix Master card and it is discontinued for SY; **red**
and it is on hold for SY. Either one takes it off this sheet, and off what
any other system pulls from PDM for SY — which is the point of the mark.
**The name on SY-AV is the store's.** Tick **Different SY name** in the
style editor and type the name the garment is listed under on the web
store, and SY-AV shows that instead of the line-sheet name. **000-AV,
Shoot and Matrix Master keep the line-sheet name** — and so does the
tooltip on every sheet, because that name is the key the workbook and
the sales report are both read by, and there has to be a way back to it.
Leave the box unticked and nothing changes, which is all but one style
today.

**Show held and discontinued** brings them back, written in their own pen,
so a hold can be released. SY only: a colour stopped for SY may still sell
on 000, so **000-AV keeps it** and so does **Shoot**, because it still has
to be photographed.

**Show colours with no channel recorded** lets in the colours nobody has
said sell here. Every imported colourway is in that state until the
channels are filled in, so a sheet that looks empty is usually unfilled
rather than broken.

### Shoot

The same layout, listing the colours with **no photograph of their own**.
It keeps the **Matrix Master's** numbers, because it is a list of work and
the photographer carries the number back to the Master card to find the
garment. For the same reason it cannot be rearranged — a card dragged into
a place its number denies would be the sheet arguing with itself.

Untick *Only the ones still to shoot* to see all of them.

### Sales Historical

Its own screen. Give it a **sales period**, an **SY threshold**, a **000
wholesale threshold** and your name, and press **Run**. Past runs are filed
below, each with print, export and delete.

---

## 4. Browse

**The filters are in the band**: the season, the collection, and a box to
find a style by name. There is no Search button and nothing to press —
picking from either list searches at once, and typing searches when you
stop typing. Enter does not wait.

**A collection belongs to a season**, so the list offers that season's own.
Changing the season empties the collection box rather than leaving a name
in it that the new season has never used. With **All seasons** picked the
list offers every collection name there has been, and matches it wherever
it was used.

**Export CSV downloads what is on the screen** — the same season, the same
collection, the same name search.


The list of every style in the season, to look one up. Search by style name
or by colourway, open it, or delete it.

**Delete removes the style and all of its colourways, BOM lines and
measurements, and cannot be undone.** It asks first, and it is the one
thing in PDM that no undo reaches.

---

## 4b. Sheet view

**The switch is in the band, beside the wordmark.** On, the list of cards
becomes a spreadsheet: one row per colour, every column the IM carries, the
style's own figures repeated down its colours the way the workbook writes
them. Off, the cards come back. It stays where you left it, in this browser.

**The style column and the heading row stay put** while you read across, so
a row at the far right still says which garment it is. The style name is a
link — press it to open the editor.

**The count line says both numbers**: *223 styles found · 696 rows*. There
are more rows than styles because a style with five colours is five rows.

**A column with nothing in it anywhere has a faded heading.** Nothing is
hidden — the column is in the workbook and an empty one is a real answer —
but a column of dashes with no explanation reads as a fault. Today 14 of
the 24 are faded: the prices, and everything costing works out from them,
are not in the database yet (§9).

**Columns** is on the count line, beside Export CSV, and only when the
sheet is on. It is the workbook's *Tampilan*: tick the columns you want to
read and the rest leave the frame. The 24 are grouped the way the IM reads
— what it is, where it is made, the garment, what it sells for, what it
costs to land, how it ships — each group with **All** and **None**, and the
box at the top finds a column by name. **Select these** and **Clear these**
act on what the box is showing, so *duty* then Clear these drops both duty
columns and nothing else. The button says how many are drawn — *Columns 6
of 24* — and the choice stays where you left it, in this browser. Style is
not in the list: it is what the row is about.

Export CSV downloads the same filtered styles. It is not the same shape —
it is one row per style, size and colourway, and it leaves out a style with
no size row or no colour. The sheet keeps every style the count line names.

---

## 5. Printing

**Print** is in the bar on every sheet. It opens the sheet laid out for
paper, with the same cards in the same arrangement — which is the point of
arranging them on screen.

Things that are on the screen but never on the paper: the drag grips, the
hover buttons, the Undo and Matrix Master order buttons. Things that are on
both: the bands, the highlights, the pens, the yarn and weight badges.

---

## 5b. The style editor

**The style name opens the form.** It is what everybody calls the
garment and what every other screen looks it up by.

**Back is in the band, beside Save.** It goes where you came from —
Browse, the Matrix, another style — and asks first if there is unsaved
work.

**The picture, the colour it is of, and the reshoot flag are one block.**
The strip across the top says **Photo of** and the colour it is showing;
change it and the picture below changes, along with the yarns under the
block. It changes nothing else. It used to be a plain box floating above
the picture, drawn like Season and Collection and carrying no label, and
it was read as "the colour this whole panel is about" — picking a colour
was expected to bring up that colour's Warehouse. Everything to the right
of the rule belongs to the style, whatever colour the picture is showing.

**The SKU code is top of the left column, above the picture, and
nobody can type in it.** The code and the colour tag are what identify
the garment; the form beside them is what is being filled in. Content,
Gauge and Style # are Novi's, and until the app can tell Novi's account
from anybody else's the block is shut for everyone. The code still shows
on every style.

**Flags on the Style label's line.** **EXACT REPEAT · F25** means the
garment ran before **in the same half of the year** — F27 from F26, S27
from S26 — and names that season. **ROLLOVER · S27** means it was
carried straight over from the season before this one, which crosses the
halves. They are different facts and a style can carry both: 151 do.
**NEW** means it never ran.

A crossing season further back is neither. A garment that ran in S25 and
nothing until F26 was off the line in between, so it is a
re-introduction, not a rollover; the repeat flag names the season it did
run in rather than leaving the line blank. One style is in that state
today. A season linked *forward* does not count —
something that has not run yet is not a repeat of anything, which is the
rule Matrix Master uses too. **TBD** appears beside them when the style
name or any colour is still undecided; hover it to see which.

**Warehouse and Finishing are one group.** SY, 000, what they add up to,
and where the garment is finished. Clicking any of them asks first:
nothing is written until you answer, so *Leave it* leaves the boxes
exactly as they were. The warehouse prompt says what it will do to the
colours, because they follow the style.

**The Warehouse heading counts the colours.** *4 of 5 colours differ*,
*all 5 colours match*, *5 colours, none set* — each colour has a
warehouse of its own on the BOM, and this says where they stand before
you touch anything.

**The Index Matrix has a column per size.** X/S, S/M, M/L and X/L, or
X/S to M/L when the X/L box is unticked — it follows that box, so the
columns and the readout beside it always agree. It used to read the
weights table instead, where every style in the database has one row
(S/M), so every style showed a single column.

**Sizes is one tick: X/L.** Ticked, the style is made up to X/L, and the
readout beside it says **X/S – X/L**. Untick it and the style stops at
M/L — the readout says **X/S – M/L**, and the Pricing Matrix card
starts printing **NO X/L** on that style. It is the same fact written two
ways: the editor says how far the style goes, the card prints the
exception, and they read one column. Nothing is asked before it is
written, because unlike the warehouse boxes it cascades to nothing.

Every style in the database is currently made to X/L, so the box starts
ticked on all of them.

**Yellow means it is your turn, on the Yarn section.** Each figure on it
is drawn in one of three states:

- **yellow** — somebody has to do something, and that somebody is you.
  Entering, an empty box is yellow. Checking, a box with something in it
  that nobody has confirmed is yellow.
- **white** — nothing is being asked of you. The same box reads white to
  anyone who cannot act on it, so an operator and a guest are never nagged.
- **grey** — checked. A **Checked** chip beside it names who confirmed it.

A checker gets a **Confirm** button on every filled figure; pressing it
turns the box grey for everybody. Pressing it again on a grey box takes
the confirmation off.

**Editing a confirmed figure un-confirms it.** What was stored is the
value that was approved, so changing the figure makes it yellow again for
the checker without anybody having to remember to un-tick anything. Change
it back to exactly what was confirmed and it goes grey again — nothing was
forgotten, the approval simply applies to that answer.

Gauge is not one of these. It is read off the Matrix screen, not typed
here, so there is nothing on this screen to confirm.

The other seven sections have no colours on them yet. Yarn is first so the
flow can be tried on one section before it is repeated eight times.

**One name or two.** Tick **Different SY name** and the box above becomes
**Style-000**, with **Style-SY** under it — the same pair as
Collection-000 and Collection-SY. Untick it and it goes back to plain
**Style**.

**The two collection lists are separate.** Collection-000 offers the line
sheet's own collections, tagged **O-**; Collection-SY offers the names
already used on the store, tagged **SY-**. They used to share one list,
which buried a store name like BLOSSOM among SPRING 1 and SPRING 2. The
store has no collection table of its own, so a name becomes an option the
moment somebody uses it — type it in the first time.

Both lists lead with the season's yarn: **grassy** first in a fall
season, **cotton** first in a spring one, and **mercer** always last.
Everything else keeps the order the sheet files it in.

**Linked seasons fold at three.** A garment that ran six seasons shows
three and a line saying how many more; click it to see them all.

**Each colour is linked to the colour it was, on the BOM.** Beside a
colourway, one row per earlier season of the garment that ran that colour:
the season, and what the colour is called there. It is Linked seasons one
level down, and it works the same way.

The rows fill themselves in. A colour of an earlier season with the same
name is that colour — which is right nearly always, and is the same rule
the Matrix uses to decide whether to write a colour in green. Nothing is
stored for a match; it is worked out each time, so the sheet and the editor
cannot drift apart.

Two things you can say by hand, for the times the names are wrong:

* **Unlink a row** when it is not the same colour. On a row the names
  matched, that records a no — the colour reads as new from then on. On a
  row you linked yourself, it just takes the link away.
* **Link a past colour** when a colour ran before under another name. It
  offers the colours of the seasons linked above and nothing else, so a
  colour can only be linked to the garment's own past.

A link you made survives a rename. Renaming the colour in the box above
carries it across.

---

## 6. What lives somewhere else

- **Colour work** — the Color Board, its own app at
  color-board.pt-infashion.com. PDM has an older colour screen of its own
  at `/colors` which still works, but the card on the front door goes to
  the new app.
- **The workbooks** are still in the project folder. They are what PDM was
  loaded from, not what it writes back to. **Editing a workbook does not
  change PDM**, and nothing PDM does changes a workbook.

---

## 7. The yarn and the weight

On the availability sheets **and on the Matrix Master card** each
photograph carries up to two badges:

| the style says | yarn | weight |
|---|---|---|
| `POODLE`, in the name **or** the yarn column | **POODLE** | CHUNKY or 1 PLY |
| `MERCER` in the name | **MERCER** | *(nothing)* |
| `COTTON` in the name | *(nothing)* | CHUNKY or 1 PLY |
| none of those | **GRASSY** | CHUNKY or 1 PLY |

**CHUNKY** where the name says so, **1 PLY** where it does not. Poodle is
checked first, so a poodle cotton is a poodle.

All of it is read off the **style name**, with one exception: **poodle is
also read off the yarn column** on the style's Index Matrix. Of the nine
poodle styles in the book, eight say POODLE in the name and POW POW
EMBROIDERED CREW CHUNKY says it only in that column, as `YST+Poodle`. The
test is *mentions* poodle, so `POODLE + YST` counts too.

Otherwise there is no field for any of this and nothing to fill in — which
means **the way to change a badge is usually to change the name**. If a
style is wrongly badged, its name is wrong.

Cotton is not written on the card because it is about two thirds of every
style there is, and a badge on nearly every photograph would stop the other
two standing out. A mercer carries no weight because mercer comes one way.

The chips on the bar filter by exactly the same rule.

On a Matrix Master card the badges step out of sight while the pointer is
over the photograph, because that is where the **Add photo** button appears.

The weight badge and the **Ply** row at the foot of the card are not the
same fact and are allowed to differ. The badge is the weight the name
claims; the row is the ends count the team typed. Fourteen CHUNKY styles
are recorded as 1 Ply, which is an ordinary thing for a chunky yarn to be.

---

## 8. Two marks that are allowed to disagree

A card can say **EXACT REPEAT** and show **no circles**, and that is not a
fault in the drawing. They answer different questions:

- **EXACT REPEAT** — this product ran in **any** earlier season.
- **the circles** — it sold on SY / on WHS 000 in **the same half of the
  year, one year back**. S27's predecessor by that rule is S26, not F26.

So a style that ran in F26 but not S26 is a repeat with nothing to draw.
Across S27 that is 23 styles of 223.

**The orange ring** round a circle says the garment ran in **both** of the
two previous same-half seasons — F26 wants F25 and F24. It is drawn on a
**filled** circle only. An empty circle says the garment did not sell on
that channel, and a ring round it would read as a mark on that. Nothing is
hidden by this: of the 81 ringed styles, 39 have both circles filled and 42
have one, and none has both empty. Hover the row to see how many earlier
seasons it ran in either way.

**This is under review** — see `mockups/README.md`. Nothing has been changed
pending a decision on which rule the circles should follow.

---

## 9. Known gaps

Things that are empty rather than broken, as of 9 December 2026:

- **Yarn prices per style.** One style is linked to a material, so anything
  downstream of raw material cost comes back blank. Weights, labour, admin,
  duty and freight all calculate.
- **Season rates for S25, F25, S26 and F26.** None are seeded, so costing
  returns nothing for those four seasons however complete the style is.
  S27 onward is fine.
- **Most of the Matrix attribute columns.** Never imported, so many cards
  print with mostly blank rows. Fill them in on the style editor's
  **Index Matrix** section.
- **Measurements and trims.** Both tables exist and both are empty.
- **The BOM is held by the screen alone.** The other seven sections are
  shut for an operator twice over: the boxes are dead, and the server drops
  those fields from the save even if something sends them anyway. On the BOM
  only the first of those is true — adding, renaming or removing a colour and
  its yarn lines is stopped by the screen and not yet by the server. Nothing
  reaches it from the app; it is listed because the other seven do not depend
  on that being true.
- **The colours are on Yarn only.** The other seven sections draw no yellow,
  white or grey yet.
- **Photographs.** Being filled in. A frame with a shirt outline in it has
  no photograph yet; a frame with alt text in it means the photos are not
  reaching your machine, which is a different problem — report that one.

---

## Where to read further

| | |
|---|---|
| `mockups/README.md` | where the sheets get their look from, picture by picture |
| `../README.md` | running it, rebuilding it, the ports |
| `matrix-master.md` | what the Matrix Master workbook is, and what it holds |
| `caveats.md` | what will bite |
| `version.md` | what changed, and when |
