# PDM — how to use it

**For the team at PT In Fashion.** Written 2026-12-03 and kept up since.
This is the app at **v1.5a**, 10 December 2026.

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

**A username and a password, your own.** There are five kinds of account,
and which one you have decides what you can change:

| Account        | In one line                                          |
| -------------- | ---------------------------------------------------- |
| **operator**   | the style itself — what the garment IS               |
| **editor**     | the eight sections — the figures about it            |
| **checker**    | that, and confirming a figure somebody else entered  |
| **superadmin** | all three of those at once                           |
| **guest**      | nothing — reads every page                           |

**superadmin** (12 Dec 2026) is not a fourth job. It is the operator, the
editor and the checker in one account — what the single shared password was
before the accounts arrived, with a name on it. Wherever this guide says
something is the operator's, or the editor's and the checker's, a superadmin
may do it too.

The style editor has two halves and they belong to different jobs.

**The style card** on the left is the operator's: the name, the season, the
two collections, the warehouse boxes, the finishing, the sizes, the
photograph, the linked seasons, and whether the style exists at all. An
editor and a checker see it, and the form is shut with a **Read only** chip
on it.

**The eight sections** — Index Matrix, Yarn, Operations, Packaging,
Shipping, Costing, Pricing and the BOM — are the editor's and the
checker's. An operator sees them and cannot type in them, with the same
chip the other way round.

One thing in them is the operator's as well: **the colours on the BOM**.
An operator can type a colour's name there, press **+ Add color**, and
link or unlink a past colour. The yarn lines under each colour stay
shut, and the chip says **Yarn lines read only**.

**The Matrix sheets are the operator's too.** Everybody reads them — they
are how the team sees the season, and you have to find a style on a sheet
before you can go and fill it in. Arranging them is the operator's job: the
running order, the pens and highlighters, the colourway bands, the notes in
the legend, the availability columns, adding a style and removing one. An
editor and a checker see the sheet with no handles on it at all.

**And so is the release plan.** Everybody reads it — when a garment goes
out is what the rest of the work is timed against. Keeping it is the
operator's job: the dates, the notes, the board, the photographs on it,
and the sync. An editor and a checker see the plan with the notes as text
and nothing to drag.

**None of the SKU code's three typed cells is the operator's**, because
the code is the book's own numbering rather than what the garment is:

| Cell | Typed by |
| --- | --- |
| **Content** | the **editor**, and confirmed by the **checker** |
| **Gauge** | the **editor** |
| **Style #** | the **checker**, alone |

Cat, Season and Style come from the season and nobody types them. So the
operator fills in the card and types no part of the code on it.

Content is confirmed the same way a Yarn figure is: the cell goes yellow
when it is your turn, the checker presses the badge on its corner, and it
goes grey. Edit it afterwards and the confirmation drops — what was
approved was that value, not that box.

**Content and Gauge are yellow while they are empty**, for the two accounts
that type them. Gauge goes white once it is in and stays white: nobody
confirms a gauge.

### Who may do what

| | operator | editor | checker | superadmin | guest |
|---|---|---|---|---|---|
| Read every board and sheet | ✓ | ✓ | ✓ | ✓ | ✓ |
| Make a style · delete one | ✓ | — | — | ✓ | — |
| The style card, and its photo | ✓ | — | — | ✓ | — |
| Link a past season | ✓ | — | — | ✓ | — |
| SKU — Content · Gauge | — | ✓ | ✓ | ✓ | — |
| SKU — Style # | — | — | ✓ | ✓ | — |
| All nine sections of the style editor | — | ✓ | ✓ | ✓ | — |
| Fill in ProtoTap, and mark one Final | — | ✓ | ✓ | ✓ | — |
| BOM — name a colour · add one · link a past one | ✓ | ✓ | ✓ | ✓ | — |
| Confirm a figure (yellow → grey) | — | — | ✓ | ✓ | — |
| **Arrange the Matrix** — order, pens, bands, notes, AV columns | ✓ | — | — | ✓ | — |
| Read the Matrix sheets, and print them | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Keep the release plan** — dates, notes, the board, its photos | ✓ | — | — | ✓ | — |
| Read the release plan | ✓ | ✓ | ✓ | ✓ | ✓ |
| Spec & Pola · Checklist · Reports · Salesforce list | ✓ | ✓ | ✓ | ✓ | read only |
| Color Sequence labels · Colors · a new season or collection | ✓ | ✓ | ✓ | ✓ | read only |
| Download the Photo Station app | ✓ | ✓ | ✓ | ✓ | — |
| Connect a computer's Photo Station | ✓ | ✓ | ✓ | ✓ | — |
| Change own password | ✓ | ✓ | ✓ | ✓ | — |
| Create or change other accounts | — | — | — | — | — |

Accounts are made with `seed_users.py` on the machine, not in the app —
a superadmin's included, and a superadmin cannot make one either:

    docker compose exec backend python -m scripts.seed_users <name> superadmin

A superadmin may enter a figure and then confirm it, so on that account the
second pair of eyes the checker exists for is the same pair. Give it to as
few people as will do.

Every refusal is on the **server**. A button that is not drawn is a
courtesy; a request that gets round it is answered 403.

Ask whoever set the machine up for an account. Nobody shares one: the point
of them is that a confirmed figure can name the person who confirmed it.

**Continue as guest** opens every page and changes nothing, and lasts
twelve hours (30 Dec 2026; before that it was Browse alone). Where the others
have undo and redo, a guest reads "View only", and the buttons that
save, add, tick or delete are not there. The check is on the server too, so a
guest cannot change anything by finding a hidden button.

It asks for no password. Whoever can reach the address can read everything
in the app this way, prices and sales figures included.

Signing in lasts twelve hours, then asks again. The season you picked stays.

Two sites look identical:

- the one with a **red DEVELOPMENT band** across every page is for testing.
  Nothing in it is real.
- the one with **no band** is the real one.

If you are typing real work into a page with a red band, stop and move.
---

### The season summary

**The Summary card on the front page, under Matrices, opens the season
summary.** It is the SUMMARY MASTER workbook counted from the app's own rows, so it is as up to
date as the Matrix: the season you are on against the same season one and two
years before (F27, F26, F25), **000 - AV** on one side and **SY - AV** on the
other. Picking another season in it does not move the app there.

The blocks are the workbook's, in its order: FALL and LUXE are the sums of the
smaller collections under them (HALLOWEEN, COZY, SKI & SNOW…), SPRING ONE and
SPRING TWO likewise, and the **Grand total** is last. S26 and S25 had other
names (TRANSITION, SPRING DAYS) and are read into this spring's blocks, as the
workbook does. A collection it has no block for (a spring's GAME DAY) comes
after them. **SALE and YR are left out**, of the grand total too. Press a name to open or close its rows, or **Open all**. The number
beside a name is its styles, and under it:

| Row | What it counts |
|---|---|
| Repeat, New | a style that ran in an earlier season, and one that did not |
| Grassy / Poodle, Cotton / Mercer, Mixed yarns | the yarns on the style; the name when none is typed in |
| Pullover, Vest, Tank, Tee, Cardigan | the name, then the sleeve. A zip hoodie, a jacket and a blazer are cardigans, a shell is a tank |
| Styles, SKU not in other collections | a style standing in two collections counted once, in the upper one. In the grand total these are Unique styles and Unique SKU |
| All SKU, Average SKU per style | the colours sold on that side |

A style sold both ways is counted on both sides. A dash is something the app
cannot know: it starts at S25, so there is no F24, and nobody can say what in
S25 or F25 was a repeat.

**Which smaller collection a style is in** is on its page in the style editor:
**Smaller collection** for 000 (it shows when the collection has any) and
**Collection-SY** for the store. For two, put a comma between them. F25 to S27
were filled in from the matrix workbooks. A new style with none is in the FALL
or LUXE total and under none of its parts.

### Who you are signed in as

**Your name is in the top right corner of the band, on every screen and
at every width.** It is the
answer to "why will this field not let me type" — an editor and a checker
see the same screen and may do different things to it, and the name says
which you are. Hovering it says the role as well.

Press it for:

- **Change password** — your own. It asks for your current one first: a
  session is twelve hours long and lives in the browser, so a screen you
  walked away from would otherwise be enough for somebody to take the
  account over. You stay signed in afterwards.
- **Sign out.** No confirmation — it costs a password to undo, and the
  screens that hold unsaved work ask before they let you leave anyway.

A guest sees **Guest** and the way out, and nothing about passwords: a
guest session has no account behind it to change.

If you signed in with the old shared password rather than a name of your
own, there is no account there either — the menu says so rather than
quietly making one.

---

## 2. The front door

Pick a **season** first. Everything else is built one season at a time, and
nothing opens until a season is chosen. The season you pick follows you
from screen to screen, so the next sheet opens where you left this one.

Then the boards:

| | |
|---|---|
| **Matrices** | Master · SY-AV · Rep Color · Placement · Line Sheet · Shoot Matrix · Pricing · Historical · Playground |
| **Design** | Yarn — a **separate app**, at color-board.pt-infashion.com · Spec & Pola |
| **HD Automations** | Photo Station — the photo app for Mac and Windows: a page with the downloads, what the app is for and how to install it |
| **IM** | IM · Parameter · Salesforce Sync · Release Plan · Master Data |

The rows are about what a board is FOR. **Design** is where somebody
decides what the garment is — the yarn it is knitted from and the spec and
pola it is cut to. **IM** is the workbook, what it is costed with, and
where a style goes from there, in the order the team gave on 29 Dec 2026.
Line Sheet is a place kept: not built yet.

Browse, Margins and Tracking Admin lost their cards the same day. Their
pages still open at `/browse`, `/margins` and `/checklist`. If you had
dragged a row into an order of your own, press **Reset** beside its heading
to see the new one.

Two things worth knowing about this screen:

- **The search box finds boards by what they are for, not by their name.**
  Type `photos` and you get Shoot Matrix. Type `price` and you get Pricing. Type
  `av` and you get both availability sheets. You do not have to remember
  what a board is called.
- **Drag the cards into your own order.** It is remembered on your machine,
  for you only. A small reset appears on a section you have rearranged.

**Windows View and Tablet View** are the two halves of the switch in the
bar, between the season and the search box. Windows View is the app as it
is at a desk. Tablet View is the same app set out for a finger: this
screen fits on one page whichever way the tablet is held, and the style
editor is rearranged for typing figures in (section 5b). A tablet opens in
Tablet View by itself the first time. After that the app keeps whichever
one you pressed, on that device only. The Matrix sheets, Browse and the
reports are the same in both.

**The same switch is on every other screen**, as two small pictures in
the top right corner beside undo and redo: a monitor for Windows View, a
tablet for Tablet View. The one in force is filled in. Pressing the other
redraws the screen you are on — you stay on the same style, and anything
you have typed stays in its box.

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

**Every card carries its place in the board** — 1, 2, 3 — on a strip above
the picture, where the Matrix Master draws its own card numbers. Move a
card and they all renumber at once. It is the position on this board and
nothing else: no style is numbered and no sheet is touched.

**Print** puts the board on paper as it stands, numbers and all. The bar,
the layout underneath and the handles on the cards are left off; what
prints is the arrangement, which is the thing being discussed.

**Nothing on the board changes anything.** Moving a card here does not move
it on a sheet, does not renumber anything and does not touch the style. That
is the point — it is where an arrangement gets worked out before it goes on
a sheet.

**It is kept in your browser, not on the server.** It is still there after a
reload and after closing the laptop. It is **yours alone** — a colleague
opening the playground sees their own empty board, and clearing your browser
data clears it. One board per season.

---

## 3. The Matrix screen

Six sheets of the same season, as tabs: **Matrix Master**, **Pricing
Matrix**, **SY-AV Matrix**, **Rep Color**, **Placement**, **Shoot Matrix**. Sales Historical
is in the row with them but is its own screen, because it asks for a period
as well as a season.

### The bar across the top

The same bar on every sheet. Left to right along the second line:

- **what the cards carry** — on Matrix Master only: *Tracking
  Admin* (P, S, C-PB and the two hanging swatches), *Attributes*, *Notes*,
  *Editing*. Turn **Editing** off and the sheet is a
  sheet: no pens, no remove buttons, nothing to knock. That is how to show
  it to somebody who should not be changing it.

  **Notes** is the strip under each photograph — *DISCUSS WITH PB* and the rest.
  It is drawn on every card whether or not that style has a note, because
  taking it off the empty ones would leave the names in a row sitting at
  different heights. On a sheet where a handful of styles carry a note,
  untick it and every card loses a line.

  **Attributes** has a caret beside it. Open it and tick only the rows you
  want — Armhole, Other, Tinggi, Lebar, Similar styles — and every card drops the rest. The
  caret then shows how many of the five are on. **All** puts them back,
  **None** empties the block, and the choice is remembered in this browser
  and carried through to **Print**, where the page fits more rows of cards
  because each card is shorter.
- **the availability switch** — *Show colours with no channel recorded* on
  SY-AV and 000-AV.
- **Yarn** — `COTTON` `MERCER` `GRASSY` `POODLE`; in a fall season `GRASSY`
  `COTTON` `POODLE` `MERCER`. Nothing ticked means all of them. Read off the
  style's **name** — see §7.
- **Warehouse** — *SY - Only*, *000 - Only*, *SY - AV*, *000 - AV*.
  *Only* is that warehouse and no other;
  *AV* (available) also has the styles both of them sell. It asks about the
  style, not its colours.
- **Categories** — cardigans, crewnecks, V-necks, button, full zip and so
  on, read off the style's name. **Collars is red because it is not accurate
  yet**: a collared cardigan whose name does not say so is missing from it.
  **Other** opens a box for a word of your own, such as *poncho*: it shows
  every style with that word in its name. Left empty, Other is the styles
  that fit none of the categories.
- **New / Repeat** — the word on the card: *NEW* is the styles that did not
  run in any earlier season, *REPEAT* the ones marked EXACT REPEAT, also when
  they come back with a new colour. Nothing ticked means both.
- **Other** — the tags on the Other row of the cards: tick *FLAG* and every
  style with that tag stays, whatever its name says. *(Blank)* is the styles
  with no tag yet.
- **Gauge, construction and every other attribute** are filtered on the
  Attributes grid. A column you narrow there shows here too, as a pill you
  can change or clear.
- **Find a style**, with a count beside it. While anything is narrowing the
  sheet the count reads "23 of 223" instead of "223 styles".
- **the season and the collection**, then **+** to add a season, then
  **Print**.

### Matrix Master

Two views: **Layout** (the cards, as they print) and **Attributes** (the
same styles as a table).

**Neither view types an attribute, except Other.** Gauge, construction, base
body, armhole, length, ply and yarn are read on both and entered in one place: the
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
Matrix**, **Placement** or **Shoot Matrix**. Pick one and it opens at that style — right season,
right collection, scrolled to the card.

A sheet the style has no row on is not in the list. A style sold 000-only
has no **SY-AV Matrix** to go to, so it is not offered one; the same the
other way round. The menu asks it the way the sheet does: the colour's own
warehouse decides, and a style that sells only one way lends that channel
to a colour nobody has filled in.

So a style sold both ways whose colours have no warehouse recorded is
offered neither availability sheet — those colours are not on either sheet
until each colour is given a warehouse on the style's BOM.

**Matrix Master**, **Pricing Matrix** and **Shoot Matrix** are always offered:
they carry every style.

Unsaved work still stops you first, whichever sheet you pick — the sheets
read the database, so leaving without saving would open one that does not
have your change on it.
| **EXACT REPEAT** or **NEW** | whether this product ran in an earlier season |
| **TAG: C1** | how this style's colourways are named — `C1`, `C1/C2`, `C1 STRIPE`. One too long for its place is cut short, and **See more** opens the whole of it |
| the colourways | each in the pen its own history gives it — see below |
| the attribute rows | Armhole, Other, Tinggi and Lebar at S/M, and the similar styles. Gauge, construction, base body, length category, ply and yarn are on the **Attributes** tab. All but Other are typed in the style editor, and narrowed to a few by the caret beside **Attributes** |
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
written into the app. Four marks are not: the purple **star band** and the
three **highlight** colours. Those mean whatever the team decided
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

**To change several styles at once**, press **Bulk edit** and press the cards
you want. Then choose what to do. Each choice lists the styles by name and
asks before anything happens.

- **Repeat** copies them into another season. Prices, ticks and notes are
  not copied. A repeated style is yellow on the Matrix and on the IM until
  somebody approves it.
- **Move to season** takes the styles themselves to another season, with
  everything on them. They keep their collection, go to the end of it, and
  come off the old season's release plan.
- **Delete** takes them off every sheet and puts them in CXL, where each can
  be restored.

A style the other season has already is left alone, and so is a locked one
when you move or delete. Moving and deleting are for the accounts that may
delete a style.

**To lock a whole season**, press **Season lock**. It says how many styles
are locked and how many have no Tag yet. Nothing locks by itself, and a
locked style opens again on its card.

### Cropping a photo

Click a photo to open it, then press **Crop** at its bottom right corner.
The frame has the shape of the card, so what you see in it is what the card
will show.

- **Drag** the photo to move it. **Zoom** with the slider, the mouse wheel
  or two fingers. Zooming out leaves white around the garment.
- **Save crop** changes the photo everywhere the style shows it.
- **The original is kept.** Open Crop again to adjust it, or press **Whole
  photo** and save to take the crop off. **Undo** works too.

It is for the accounts that may add a photo, and a locked style has no Crop
button. A colour with a photo of its own is cropped on its own.

### A wider frame for a front and back photo

Press the camera at the bottom right of a photo on Matrix Master and tick
**Extend**. The card becomes two columns wide, on the screen and on the
printed sheet. **Crop** then uses the wide frame too, so the two garments
can be made to fill it. Untick it to go back. Rep Color and Placement have a
button for it on the style itself.

A wide card that does not fit at the end of a row starts the next one. The
other sheets keep their own frame, and show the whole photo inside it.

### Placement

One picture per style, for arranging the line sheet by dragging the boxes.
A style with two reps' colours gets a second picture only when the second
colour has a photo of its own.

**It is the Matrix Master's order.** Moving a style here moves it there too.
Read the rows from left to right and top to bottom and you have the order
of the Matrix.

**Each row holds up to eight, and you choose how many.** Press **+** or
**−** at the end of a row. The styles that no longer fit go on to the next
row. The Matrix Master does not follow the row sizes, only the order.

- **Drop a style on another one** and it takes that place. The rows keep
  their sizes.
- **Drop it on "Put it here"** at the end of a shorter row and that row gets
  one more, while the row it came from gets one less.

**The button in the corner of a box extends it.** The box becomes two places
wide, so a photo of a front and a back shows its sweaters as big as the
others. Press it again to go back. A row has eight places: when it is full,
the page asks you to reduce the number of the row first. Seven styles with
one of them extended is a full row. This is the same setting as **Extend** on
the Matrix card, so the card there changes too.

The row sizes are per collection, everybody sees the same ones, and **Undo**
takes the last change back. They are hidden while a search or a filter is
on.

**The two circles above a picture mark a repeat**, the same ones as on the
Matrix card: the left one is SY, the right one is 000, and a filled one
means it sold there in the same season a year before. No circles means it
did not run then. A Fall style that comes from Spring has none.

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
  move happened in. The same ⌘Z as everywhere else now — §4c — so it also
  reaches the cell, the pen and the rename you did before the drag.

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
of its picture here, on **000-AV** and on the **Shoot Matrix**.

**Discontinued and held colours are not on SY-AV.** Pencil a colourway
**blue** on its Matrix Master card and it is discontinued for SY; **red**
and it is on hold for SY. Either one takes it off this sheet, and off what
any other system pulls from PDM for SY — which is the point of the mark.
The colour stays on the Matrix Master card in that pen, so the sheet the
team works on says what happened to it while the sheet of what is for sale
simply stops showing it.

**Those two are the only pens you apply by hand**, and they work on any
colourway, in any band of the card. The **A** beside a name walks through
them: red, blue, then back to the colour the data gives it. Purple — year
round — came off the hand pens on 9 Dec: it follows from the rollover rule
rather than from somebody painting it.

**And the colour's own SY box follows the pen.** In the style editor, a
colourway pencilled blue or red has its **SY** tick taken off and shut,
with the pen named beside it — *Discontinued for SY*, *Held for SY* — in
the colour it is written in on the card. Its **000** box is untouched: a
colour held for SY still goes to wholesale, which is the whole reason the
two are separate boxes.

Nothing is written when that happens. The colour's stored channel is left
exactly as it was, so rubbing the pen out on the Matrix card brings the
tick straight back. The pen is changed on that card and nowhere else.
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

**Rep Color has two views, Images and Text.** Images shows a photo of every
colour, with the style's name once over them and the colour's name under each.
Text shows one photo of the style, its name, its Tag and its colour
names from A to Z, with no yarn on it. Both read the same data, so neither
has to be updated by hand.

In both, the **Rep Sample** comes first, over a thin black line, and two of
them sit side by side. It is the colour above the black line on the Matrix
Master card; move it there and Rep Color follows.

**The button in the corner of a style extends its photos** in Images. Each
photo becomes two columns wide, so a front and a back show as big as the other
sweaters. Press it again to go back. This is the same setting as **Extend** on
the Matrix card, so the card and the Placement box change too.

### Shoot Matrix

Back since 2 - January - 2027, laid out as the Excel: a style to a column, a
picture for every colour, and how each is to be photographed drawn on it. The
key at the top says what each mark means. A pink ring is a quick shoot, a blue
ring a regular one. The letters are who wears it: **H**olly, **I**lene,
**M**ieke, **A**nastasia, with **Q** for a quick shot. Blue letters are for
another season; a second, yellow letter is a reshoot.

- **Mark a picture:** press it, pick the shoot, the models and the marks, type
  a note if there is one, press **Save**. Undo takes it back. Only the people
  who arrange the Matrix can; for everybody else a press opens the photo.
- **Find the work:** the **Shoot**, **Model** and **Marks** filters. *Nothing
  planned yet*, *No photo yet* and *Need new photo* are in there.
- **Print** prints this sheet: A4 on its side, 14 styles across, each
  collection on its own page with the key.

It keeps the **Matrix Master's** numbers, so a picture can be carried back to
its card. For the same reason it cannot be rearranged here. A plan belongs to
its season: it is not copied when a style repeats.

The Fall 27 and Spring 27 marks came from the two Shoot Matrix workbooks. On
another database, load them once with `python -m scripts.load_shoot_marks`,
which only says what it would do, and then with `--apply`.

### Sales Historical

Its own screen. Give it a **sales period**, an **SY threshold**, a **000
wholesale threshold** and your name, and press **Run**. Past runs are filed
below, each with print, export and delete.

---

Dates are written with the month by name, such as 01 - July - 2026. Press
one to open the calendar, or type over it.

### Margins in red on the IM

On **IM**, a WHLS margin or a retail margin turns red when it is below the
season's lowest. The lowest is set on **Parameter**, under **Margin
threshold**, one figure for WHLS and one for retail. A season with none
filled in colours nothing. Hold the pointer over a red cell to see the
exact margin and the threshold: 46.49% reads 46.5% in the cell, and is still
below 46.5%. The Excel download keeps the
highlights: red margins, the heading colours and yellow temporary names. A
CSV cannot hold colours.

### Master Data

The season's tab of the **MASTER DATA PLANNING** spreadsheet, one row per
style and colour. You cannot type here: type in the spreadsheet. The page
reads it again every three minutes. **Refresh** reads it now, and **Open the
spreadsheet** goes to it.

It has two views. The buttons at the top left switch between them.

- **Spreadsheet** looks like the spreadsheet: the same columns, order and
  colours. Dates are written in full. Click a cell to read all of it in the
  line above. Each heading has a funnel to filter and sort. **Columns**
  chooses what is drawn, and starts with the ones the spreadsheet shows. Tick
  **No length or width** for the styles still missing one at S/M.
- **Advanced** shows each style with its photo and its colours. Every colour
  says if it is on the site, when it is released, its stock, and how far its
  video, colour correcting, full-price and sale work is. Press a number at
  the top, or a month, to see only those. Press a colour to see everything
  the spreadsheet says about it.

**Late** means the target date has passed and there is no actual date yet.

**Export** downloads the rows on the screen, as Excel or CSV.

F26 and S27 come from the spreadsheet. The other seasons have no tab in this
layout, so they show what the app itself holds: codes, colours, prices,
sizes, weights and base body, with a missing length or width in yellow.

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

**Delete takes the style off every sheet and puts it in CXL**, with all of
its colourways, BOM lines, measurements and sales. It asks first. Undo does
not reach it; Restore does.

**CXL (Cancel) is the trash bin**, the last block of its season's Matrix
layout: the photo, name, collection and colours of each deleted style, the
day it was deleted and by whom. It is there however it was deleted, from the
bin, the style editor, bulk edit or this list. It starts on 29 December
2026: what was deleted before that was not kept.

**Restore** puts a style back in its collection, in its old place, with
everything it had. The accounts that may delete a style may restore one. A
style is not restored when its collection has one of the same name again,
and the styles deleted with YR and SALE stay in CXL.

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

**Every heading has a funnel**, the way the workbook does. Press it to
sort the sheet A → Z or Z → A on that column, search the values in it, and
tick the ones to keep. **Select these** and **Clear these** act on what the
search is showing. **Show all in this column** takes the filter off.

- **What a column offers is what its cells SAY**, not what the row holds
  underneath — WT KG offers *0,244*, the figure on the screen.
- **(Blank) is a real choice.** The dash in a cell is a blank here, and
  "which colours still have no warehouse" is a question this sheet is asked.
- **Narrowing one column narrows the next**, as a spreadsheet does: pick
  BEACH in Collection and Colorway then offers only BEACH's colours.
- **The count line says both numbers** while a funnel is on — *52 rows of
  696* — so rows never look like they have quietly gone missing.
- **Hiding a column with the Columns button clears its funnel.** A filter
  on a column nobody can see is a filter nobody can find.
- **Export CSV is the sheet.** In sheet view the button downloads exactly
  what is in front of you: these columns, these rows, in this order, with
  the text the cells show. Filter to four rows and you get four rows.
  Switch the sheet off and the same button goes back to the server's CSV —
  one row per style, size and colourway, every column — which is a
  different question and still the right one for the card list.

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

Export CSV, in sheet view, downloads the sheet itself. With the sheet off
it is the server's own CSV instead: one row per style, size and colourway,
which is not the same shape and leaves out a style with no size row or no
colour. The sheet keeps every style the count line names.

---

**Double-click a style name to open it.** One click opens the colours
under it, two open the style in the editor — the same pair as a card on the
Matrix Master layout. The pencil at the right of the row does the same
thing for the hand that would rather press a button. A guest has an eye in
its place, and opens the style to read it.

---

## 4c. Taking something back

**The two arrows in the top right corner** undo and redo, on every screen.
Each is off when there is nothing for it to do, and hovering says what it
would take back or put forward — *Undo the pen on OATMEAL*. **⌘Z** does the
same thing (Ctrl+Z on Windows), and **⇧⌘Z** or **Ctrl+Y** goes forward
again. A toast says what happened: *Undone — the pen on OATMEAL*.

It reaches:

| where | what it takes back |
| --- | --- |
| Matrix Master, SY-AV, 000-AV | a card dragged to a new place, a block put back to the Matrix Master order, a cell, a pen or highlighter on a colourway name, a colourway renamed, a colourway dragged into another band, a note written in the Legend |
| the style editor | a field you have changed and not yet saved, a figure you confirmed as checker, the NEED NEW PHOTO flag |
| the design sheet | the markers on a garment |

**Inside a text box it is the box's own undo**, which is the one you are
asking for while the caret is still in there — it takes back what you
typed, letter by letter. Leave the field and ⌘Z takes back the whole
change to it instead. Typing is one step, not one per letter.

**A box you have not typed in does not hold it.** Clicking a colourway
name to read it puts the caret in a field and changes nothing, and ⌘Z
there went nowhere: the browser had no edit to take back and PDM had
stood aside for it. Now it takes back the pen you clicked a moment
earlier, which is what you meant.

**Twenty deep, and only for this visit.** It is an "oops", not a history.
The list is emptied when you move to another screen, when you change sheet,
season or collection, when you save in the style editor, and when you close
the page — a ⌘Z that reached back to this morning would be undoing
something nobody is thinking about any more.

**It does not reach a delete.** Removing a style, removing a colourway and
uploading a photograph are not one request away from being back, so nothing
is recorded for them and ⌘Z does nothing. Deleting still asks first.

**Redo goes as far forward as you came back**, and no further: doing
anything new ends the road you did not take, which is how every undo stack
works. A step that cannot be put forward again is never offered — the Redo
button stays off rather than doing nothing when pressed. The Spec & Pola
drawing board keeps its own undo and redo, which it has had since it was
built.

---

## 4d. Ask Claude

**Ask**, bottom right on every page. Type a question in English or Indonesian
and Claude answers from the app's own data: "which S27 styles have no weight
yet", "what else uses this yarn", "how many pieces did it sell". It knows the
season you chose and the style you have open, so "this style" works.

**It can prepare changes, and it cannot save them.** Say "set the ends to 2 and
S/M to 0.25 kg". It shows a list of what was and what will be. **Save** stores
it, **No** does not. Nothing is stored before Save. The save is yours: only
what your account may change, and it is in the style's edit history under your
name, marked Assistant. A page that was already open shows it after a refresh.

It does not delete, rename, move, lock, order, change photos, Parameters or the
release plan. Do those in the app.

Each person sees only their own chats. Guests do not have the button. The
clock at the top opens earlier chats.

**Model**, under the box you type in, has every Claude model the app's key can
use: the newest of each kind on top, the older versions below. It is Claude's
own list, so a new version shows up by itself. You start on Haiku 5.5, which
costs the least. When an answer is not good enough, choose another and ask
again, also in the middle of a chat. Your choice stays on that computer until
you choose another.

| Model | Use it for | One question costs about |
|---|---|---|
| Haiku 5.5 | looking up, counting, small edits | 0.1 cent |
| Sonnet 5.6 | combining many things, edits on many styles, advice | 1.5 cents |
| Opus 5.6 | big decisions, or when Sonnet is not good enough | 3 cents |
| Fable 5.2 | when Opus is not good enough either | 6 cents, worked out from its price |

The first question after five quiet minutes costs about double. An older version
costs as much as the newest of its kind, or more.

Tried on 31 December 2026 with real questions about S25 to S27. All three were
right on the same nine. Haiku then got 23 questions, three times each, and was
right on all 69. In the rounds before that it once miscounted the new styles,
twice misspelled a style's name and once linked the wrong style. The app now
tells it which styles are new, and puts such a link right by itself. All 15
models on the list that day took the app's questions, one after the other in
the same chat.

A model that has just come out says "cost not known yet": add its price to
`PRICES` in `backend/app/assistant/models.py`. The one everybody starts on is
`START` in the same file. Ask a new one the same questions before you move it.

It can be wrong. Read the list before you press Save, and open the style when a
figure matters.

**The graph** is the map Claude finds its way with: which style has which
colours, which colour is knitted with which yarn. Open it from the start of the
chat, **See the map Claude uses**, or at `#/graph`. It shows the season you
chose. Press a shape or a name to see what it is linked to, drag to move, use
the wheel or two fingers to zoom, and press a kind at the top to hide it. The
bigger the shape, the more links. Shapes that lie together belong together: in
F26 the cotton and the grassy styles make two separate groups.

It is not stored in any file or table. The server makes it from the database
(`backend/app/assistant/graph.py`), keeps it in memory, and reads the database
again when it is more than 15 seconds old. All seasons together it has about
5,600 things and 29,500 links. Claude uses it to find a thing and what belongs
to it, and goes through the tables to count, compare and find what is missing.

**Setting it up.** The Claude plan can pay for it: Max, Ultra and Team plans
include API credits every month (Max: $100). The plan's own login may not be
put in an app, so the app uses an API key.

1. On claude.ai, open Settings > Billing > API credits and press
   **Link organization**. On a Team plan an owner does this, under
   Organization settings. Choose the organization with care: a plan links to
   one, and only Anthropic's support can change it.
2. In that organization, make a key at `platform.claude.com/keys/api-keys`.
3. Put it in `.env` as `ANTHROPIC_API_KEY` and recreate the backend.

When the month's credit is used up the chat stops until the next month. Nothing
more is billed unless somebody buys credit. The credit does not pay for Claude
Code, and what is left of it does not carry over.

What it reads to answer is sent to Anthropic. What it is told about the data is
in `backend/app/assistant/skill.md`: change that file to teach it something.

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

**« folds the card away.** The button is in the top right corner of the
style card. Pressed, the whole card — the picture, the warehouse boxes,
the sizes — becomes one line: the season, the style name and the **SKU**,
which is all you need to know you are on the right garment.

**The SKU on that line is the six cells it is made of** — category, season
number, content, gauge, style letter, style number — in the same order as
the block on the open card. The first, second and fifth come from the
season and are read by everybody. **Content, gauge and the style number
are typed**, by the data entry and checking accounts, the two that fill the
sections in. They save with the rest of the form, so Save, the
unsaved-work prompt and ⌘Z treat them as ordinary fields.

**Content and Gauge are yellow until they are typed.** Both are boxes for
the data entry and checking accounts, on the folded line and on the open
card. An empty one is yellow and blank — there is no grey letter in it
suggesting an answer.

- **Content** takes any code: type `C`, `CPE`, `Y`. It is kept in capitals
  however it was typed. The list under the box is the codes that have been
  typed before, so the first person to use a code types it and everybody
  after can pick it. Once it is in, it is white for the data entry account
  and still yellow for the checker, who presses the badge on its corner;
  then it is grey for everybody. The badge is there once there is a code
  to confirm.
- **Gauge** goes white as soon as it is in.

**The style's name can be typed on the folded line too,** by the operator,
without opening the card. It is the same box as Style on the open card, so
Save and undo treat it the same. Everybody else reads it there, and so does
the operator on a locked style.

**While the card is folded,** the section tiles
become a single row under it and the section you are filling in moves up
into the room. **»** brings it back. Nothing is lost by folding: it changes
what is on screen, not what the style is, and the choice is remembered in
this browser.

**One Save, and it leaves the status alone.** The band had Save and Save
draft; the green Save went on 9 Dec to make room for undo and redo. What is
left saves the style as it is — a draft stays a draft, an active style
stays active. Nothing about a garment changes because somebody pressed
Save. (There is no longer a way to park an active style as a draft from
this screen.)

**Back is in the band, beside Save.** It goes where you came from —
Browse, the Matrix, another style — and asks first if there is unsaved
work.

**A yellow box is asking you a question.** The same yellow the eight
sections use, and it means the same thing there: this one is your turn.
On the style card it marks a box that is **empty while something else on
screen has made it matter**. Hover it and it says which:

- **Collection-SY**, when the style is ticked for SY. A garment on the
  store sits in a collection there; 878 of the 878 styles that sell on SY
  have none yet. A style that is not sold on SY is not asked — there is no
  store page for it, and its box is locked anyway.
- **Style-SY**, as soon as *Different SY name* is ticked. The tick is the
  question; untick it and the yellow goes with the field.
- **The Warehouse line**, when neither SY nor 000 is ticked. It is not a
  box to type in, so the word itself carries the colour. No style in the
  book is stored that way — both boxes start ticked — so this one appears
  when *you* have just unticked both, which turns the garment off
  everywhere. The colours, the sheets and the prices all follow it.

**And every section asks the same way.** Open Packaging and all eight
dimension boxes are yellow, because not one style in the book has been
measured. The pieces per box and Pricing read almost entirely yellow
for the same reason — those columns came across from the workbook empty.
That is the backlog drawn rather than described: fill a box and its yellow
goes as you type.

**Shipping has only the note to type.** The rest is filled in by the app,
since 25 Dec 2026, and cannot be changed there or on the IM Sheet:

- *Ship via* and *Special customer order instructions* are the same on
  every style.
- *Hang tag* follows the season, Spring or Fall.
- *Duty category* follows the first letter of the content code: C or A is
  345, Y or P is 446. A style with no content code yet uses its yarn:
  Cotton Acrylic and Small Cotton are 345, New Grassy and Poodle are 446.
- *HS code* follows the duty category: 345 is 6110.20.2020, 446 is
  6110.30.1520.

With no content code and no yarn, or a yarn the app has no rule for, the
duty category and the HS code stay empty and the box says what is missing.
A style keeps the duty category it already has until its content code or
its yarn is changed.

**A section with a yellow box in it has a yellow button.** So you can see
which of the nine still want something without opening each one. In
Windows View the tile is yellow; the tile you are on stays dark and its
name turns yellow. In Tablet View the dock tab is outlined in yellow, and
the tab you are in is filled yellow. Fill the last yellow box in a section
and its button goes back to plain as you type. It is the same rule as the
boxes: yellow means it is **your** turn, so two accounts looking at one
style can see different buttons lit.

**On the BOM, a colour's yarn lines are entered and then checked.** A
colour with no yarn line has a yellow **+ yarn line** button. Press it and
the new line's yarn box is yellow until a yarn is picked. Once a yarn is
in, the line is white for the data entry account — its part is done — and
every box of that colour's list turns yellow for the checking account,
with **Confirm** beside *Yarns / BOM*. Confirmed, the list goes grey for
everybody and says who checked it. Change a yarn, a percentage, the ends
or the part afterwards and it is yellow for the checker again: what was
confirmed is the list as it read at the time. The colour is confirmed
under its name, and a rename takes the check with it: they are the same
lines.

**The data entry account types in all nine sections,** as the checking
account does, since 26 Dec 2026. Before that it only read Packaging,
Shipping, Costing, Pricing and Salesforce Sync. It still does not arrange
the Matrix sheets, confirm a figure, or change the style card.

**The operator names the colours on the BOM and leaves the yarn alone.**
The name box, **+ Add color** and the past-colour links work for the
operator as they do for the data entry account. **+ yarn line**, the yarn
rows, **Remove** on a colour that is already saved and the colour's
Warehouse boxes are faded and do nothing; hover over Remove or a
Warehouse box and it says who does that. A colour you have just added
can be removed again until you save. A colour with no name turns the BOM
button yellow. Renaming a colour here — for any account — keeps its
photograph, its pen and band on the Matrix, its links, its yarn lines
and their check, and the rename is recorded as it is on the Matrix.

**On Operations each operation has one box: its minutes.** Leave it empty
for the season's standard, type the style's own, or type 0 where the
operation is not used. The labour cost follows it. **Enter** goes to the
next operation. What an operation took when it was timed is on the Time
Testing page and not here.

**The time test weighs the garment too.** What it weighed stands as
Actual on the line of the finished weight, under Pieces per Box. The style stays costed on the weight in the box until somebody
presses **Use**, which types the Actual in; then save.

Three things are deliberately **not** asked, because an empty one is an
answer rather than a gap:

- **Notes**, anywhere. Nobody is waiting on a note.
- **Sale Price**. A garment with none is a garment that is not on sale.
- **A price for a channel the style does not sell on.** That box is shut
  already, and a shut box keeps the app's grey — the yellow means *you*
  can answer this.

The SKU's **Style #** is a fourth. **Content** and **Gauge** beside it
are asked for: both are yellow while they are empty.

**The picture, the colour it is of, and the reshoot flag are one block.**
The strip across the top says **Photo of** and the colour it is showing;
change it and the picture below changes, along with the yarns under the
block. It changes nothing else. It used to be a plain box floating above
the picture, drawn like Season and Collection and carrying no label, and
it was read as "the colour this whole panel is about" — picking a colour
was expected to bring up that colour's Warehouse. Everything to the right
of the rule belongs to the style, whatever colour the picture is showing.

**The SKU code is top of the left column, above the picture.** The code
and the colour tag are what identify the garment; the form beside them is
what is being filled in. Content and Gauge are typed by the data entry
and checking accounts, and Style # by the checking account alone — the
table in section 1 says who. The code shows on every style, whoever is
looking.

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

**The dimensions on Packaging have a column per size.** X/S, S/M, M/L and X/L, or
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

**A colour takes no number.** BLUSH CHAMPAGNE 2 is BLUSH CHAMPAGNE in a
similar yarn, so typing it gives BLUSH CHAMPAGNE, and what sells under the
number is counted there too. The numbered colours that were on the styles
were merged the same way on 29 Dec 2026, and the base kept its own yarns.

There are two Salesforce screens, and they ask different questions.
**Salesforce Sync**, on the front door under **IM**, lists the STYLES of
the season — the same rows as Browse, with a tick on each — for saying
which garments belong in the shop at all. Find narrows the list, and All,
None and Sample act on what the search is showing, not on the whole season.

**Sample**, **SY-AV** and **000-AV** each pick one answer in a press, and
leave everything else out:

| button | picks |
| --- | --- |
| **Sample** | every **Rep Sample** colour — the rep run, which is a different job from the season |
| **SY-AV** | every colour that sells on SY, minus the ones a pen has stopped |
| **000-AV** | every colour that sells on 000 |

A colour pencilled blue or red on its Matrix card is **not** picked by
SY-AV, the same way the SY-AV sheet does not show it: the button is named
after that sheet, and sending Salesforce a variant the sheet calls
unavailable is the one thing it must not do. Its channel still reads SY
ONLY or BOTH on the row, because that IS its channel — hover it and the
row says which pen is holding it back. 000-AV is untouched.

A colour on **BOTH** is picked by either of the last two, because it sells
on both. A style left with nothing is unticked altogether, rather than
sitting there ticked with every colour struck through. **All** puts
everything back, colours included.

**Each row says which channel it sells on**: the style's warehouse beside
its name, and each colour's own channel beside the colour. **SY in red,
000 in pink, BOTH in black.** A colour of a one-channel garment reads as
that channel even where nobody has filled its own column in — there is
nowhere else for it to go. Where nobody has said at all, it says so in
words: empty is not the same as BOTH.

**Press a style and it opens to its colours**, one row each, **and each
colour has a tick of its own** — so a garment can go with three of its five
colours. A colour that sits in the top band of the Matrix Master card —
above the thin black line — carries a **Rep Sample** button.

**That button is its own switch, not a second face of the tick.** Green
with white letters means the colour goes as the rep’s sample; pressed again
it goes as an ordinary colour. The tick beside it answers a different
question — whether the colour goes at all — and the two move
independently.

**It starts off, and only Sample turns it on.** Nothing is a sample until
somebody says so. **Sample** in the bar says so for a whole season at once:
every rep sample picked, and every mark lit. **All**, **None**, **SY-AV**
and **000-AV** put every mark out again — they are not the rep run, and a
mark still lit from a press before them would say they were.

**A rep sample’s SKU will carry `-S` on the end** when it goes to
Salesforce. That is why the mark is worth setting now, before the
connection exists.

**The style's tick is the master switch.** Leave a style out and its colour
ticks go grey and stop working, because a garment nobody is sending has no
colours to send. Tick it back and the colours you had left out are still
left out. The count line says both numbers — *223 of 223 styles picked · 1
colour left out* — and the colour number only appears when there is one.

The style's tick is beside the row rather than in it, so leaving a style
out does not also open it. **Double-click the name to open the style** in
the editor — the same pair as a card on the Matrix Master layout: one click
for the colours, two for the garment.
Nothing is stored: a choice kept before anybody has agreed what it means is
a choice that will be wrong.

**Salesforce Sync** in the style editor is the other half: the tenth tile,
after the eight that say what the garment is. It has the same three
buttons — **All**, **None** and **Sample** — and the same **Rep Sample**
mark, asked of one garment instead of a season.

**A sample is the S/M.** The mark is offered on a rep colour in that size
only: the same colour in a bigger size is an ordinary variant, which can
still be sent — it just is not the sample. **Marked, the variant code
gains `-S` after the size** — *BREAKER WHITE-S/M-S* — so what is on the
screen is what Salesforce would be told. It lists the style's **variants** — every colour in every size
it is graded to — with the code each would carry, and a tick for the ones
that belong in the shop. **All** and **None** pick the lot or clear it.

**Nothing is sent anywhere yet.** The screen is built and the connection is
not, which the page says at the top and the Send button says on hover. It
is here so the list can be argued about before anything can write to
Salesforce. A style with no SKU is told why its variants have no names.

### Before a style is saved

**Save shows what will change**: each figure as it was and as it will be.
Press **Yes, save** to save or **Go back** to keep editing. When nothing
changed, it does not ask. **Edit history** on the style lists every change
with who made it and when.

### Other: tags for what the name does not say

A style can be a Fair Isle, or have a flag or a car on it, without its name
saying so. On Matrix Master, press the **Other** row of its card (**+ Other**
while it is empty), over Tinggi. Pick the tags, or type a new one, and press
**Save**. A tag typed once is offered on every style after that. The style
editor has the same list under Index Matrix. Then use the **Other** filter on
the bar to see every style with a tag.

The row is pressed by the accounts that arrange the Matrix, while **Editing**
is on. A locked style keeps its tags until it is unlocked.

**Armhole** is what was called Sleeve category: inset, drop, raglan. Sleeve
length (long, short) is not on the cards any more, since the name says it.

### A new collection in ProtoTap

Press **+** beside Collection and type its name, or type it in the box and
press **+ Add**. It is added to that season when you press **Input**. The
**X** goes back to the list.

### Similar styles

A style can name several similar styles from earlier seasons, in ProtoTap or
under Index Matrix. Search in the box and tick as many as you need, up to 20;
each one joins the list over the box, and the **X** beside it takes it out.
Several words can be in any order: "crew F26" finds the crews of Fall 26. A
name that is not offered can be typed and added. Save when the list is done.

On ProtoTap, **Suggest** beside the box finds the past styles closest to what
is on the form, saved or not: base body first, then the motif in the name,
yarn, gauge, armhole, and Lebar and Tinggi within 2 cm. Each says what it
shares. Tick any, or none, and press **Done**.

They show on the Matrix card (switch the row on under Attributes) and in the
**Similar style** column of the IM, all in one cell: "F26 CHUNKY CREW COTTON,
F25 SERBIA CREW COTTON". Hold the pointer over the cell to read a long list. They are yellow until a checker presses
**Approve**.

### In Tablet View

Press **Tablet View** — on the front door, or the tablet picture in the
top right corner of any screen — and the editor is set out for
typing with a finger. It was made for the data entry account on a 12-inch
tablet, and for the four sections that account fills in first: Index
Matrix, BOM, Yarn and Operations.

- **The style card starts folded**, as its one line, and that line stays
  at the top of the screen while you scroll, so the garment is always
  named. « and » still work, and once you press either the app keeps your
  choice.
- **The sections are in a dock on the long edge** — along the bottom when
  the tablet is upright, down the left side when it is turned. It takes
  the place of the Select Section tiles. Pressing a section opens it at
  its top.
- **Save is the last button in the dock.** It is filled in white when
  there is something to save and is an outline when there is not. The
  band's own Save is not drawn, so there is one Save on the screen.
  Discard stays in the band, away from it.
- **Enter goes to the next box**, and the keyboard's own key says Next. In
  a box with a list — a yarn, a construction — Enter picks from the list
  first, as it always has. On the last box of a section it puts the
  keyboard away. On Operations it stays in its column: Target to the next
  Target, Actual to the next Actual.
- **The boxes are taller and the figures bigger**, and a box with a list
  moves up the screen when you touch it, so the list is not behind the
  keyboard.

Nothing about the style changes with the view: the same boxes, the same
yellow, the same Save. Press **Windows View** — the monitor in the top
right corner, or the switch on the front door — and the editor is exactly
as it was.

---

**Ticking a step on a tablet asks first**, such as "Are you sure P (Pola) is
done?", and then says what was saved.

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

A style still under its **ProtoTap** name is the exception: the name was
made up for the time being, so the badge and the chips read the **Yarn**
picked on ProtoTap (GRASSY, COTTON, MERCER or POODLE, kept in the style's
yarn column as `YST`, `YCA`, `YAC` or `YP`). With none picked there is no badge.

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

Things that are empty rather than broken, as of 10 December 2026:

- **Yarn prices per style.** One style is linked to a material, so anything
  downstream of raw material cost comes back blank. Weights, labour, admin,
  duty and freight all calculate.
- **Season rates for S25, F25, S26 and F26.** None are seeded, so costing
  returns nothing for those four seasons however complete the style is.
  S27 onward is fine.
- **Most of the Matrix attribute columns.** Never imported, so many cards
  print with mostly blank rows. Fill them in on the style editor's
  **Index Matrix** section, and the weight under **Packaging**.
- **Measurements and trims.** Both tables exist and both are empty.
- **Two things on the BOM are held by the screen alone.** The other seven
  sections are shut for an operator twice over: the boxes are dead, and the
  server drops those fields from the save even if something sends them
  anyway. On the BOM the yarn lines are held twice over too, since 10 Dec:
  an operator's save keeps them as they are stored. Removing a saved colour
  and ticking a colour's Warehouse boxes are stopped by the screen and not
  by the server. Nothing reaches it from the app; it is listed because the
  rest does not depend on that being true.
- **Checked-and-grey is on Yarn and on the BOM's yarn lines only.** The
  other sections draw yellow for an empty box and have nothing to confirm
  yet.
- **A new yarn may have no duty category.** The app knows four yarns
  (see Shipping, above). For any other, enter the content code, or report
  the yarn so its rule can be added.
- **A content code typed wrongly and saved stays on the list.** Nothing
  on the screen takes a code off. Report it and it is removed by hand.
- **Tablet View has not been on the tablet yet.** It was checked in a
  desktop browser set to the size of the Redmi Pad 2 Pro's screen, and a
  desktop browser has no on-screen keyboard. Whether a list clears the
  keyboard, and whether the screen really is the 1280 x 800 it was drawn
  for, is still to be seen on the device.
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
