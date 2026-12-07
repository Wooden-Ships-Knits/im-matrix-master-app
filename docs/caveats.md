# PDM — Caveats

Things that could bite us. Assumptions not yet validated, platform limits,
data-quality and organisational risks.

---

## 1. Starting with an empty database

**Decided 2026-09-10.** No migration from the old SQLite app, no re-extraction
from `S27_IM_MASTER.xlsx`. The database starts empty and fills as people type.

This is a real simplification — no migration script, no legacy columns kept for
data we do not understand, no reconciliation. But it removes the only thing that
would otherwise test the schema for us, and that cost should be named:

- **Nothing pushes back on a wrong schema.** With 237 styles loaded, a field that
  cannot hold a real value fails immediately and loudly. With zero styles, it
  fails months later, on the style that finally needs it.
- **The awkward cases stay invisible.** The style with nine colorways, the one
  with a non-standard size run, the one where somebody put a note in a numeric
  cell. Those are exactly the styles that break a schema, and none of them will
  arrive on their own.
- **Volume behaviour is untested.** Search, list rendering, and the browse screen
  all behave differently at 300 styles than at 3.

**Mitigation, and it is not optional:** `strategy.md` Phase 2 requires 10–15 real
styles, entered through the API, chosen from the S27 Excel *because they are
awkward*. Read the Excel for the hard cases even though we are not importing it.
Phase 0 exit criterion 4 requires walking three real styles field-by-field
against the schema on paper.

**The unasked question:** starting empty is a good way to begin. Whether S27 is
**never** loaded, or loaded later once the schema has settled, is a different
decision and nobody has made it (`prd.md` open question 2). If the answer turns
out to be "never", then the old app and the Excel must stay readable somewhere
permanently, because that is where the history lives.

---

## 2. Two sources of truth

Until a cutover date exists and passes, style data lives in **both** the Excel
workbook and this app. That is the most dangerous period of the project.

- Someone updates a price in Excel. Someone else updates it in the app. Both are
  now wrong in different ways, and nothing reconciles them.
- The longer it runs, the more expensive it is to resolve, and the resolution is
  always manual.

**Mitigation:** Excel stays **authoritative** until Phase 4 passes. The app is
explicitly a pilot before that — anything entered in it is understood to be
re-enterable. Then a dated cutover, announced, after which Excel is read-only.

**A cutover date that has never been set is the single most likely way this
project ends up as a permanent half-migration.** It is in the `strategy.md`
parallel track for that reason.

---

## 3. Self-teaching reference lists cut both ways

A yarn typed once is offered next time. It is the most-valued behaviour of the
old app and it is also how a dropdown becomes a mess:

- Every typo becomes a permanent entry. `MERNIO 2/48` sits in the list forever,
  and the next person picks it because it is there.
- Two spellings of one yarn split the data. Searching for one misses the other,
  and no report will ever tell you.

**Mitigation:** normalized matching — case- and whitespace-insensitive, unique
index on the normalized key (`backend.md` §4). That catches casing and spacing,
which is most of it.

**It does not catch genuine misspellings**, and nothing automatic will. So:

- An admin screen to **merge** two reference values into one, re-pointing
  everything that references them. Not v1, but it will be needed — plan for it
  rather than being surprised.
- Never auto-delete unused values. Someone will type it again next season.

---

## 4. The schema rules are guesses

`logic.md` is explicit about this and it bears repeating here, because it is the
risk most likely to be forgotten once the doc has been read once.

Eleven rules are marked **UNCONFIRMED** (`logic.md` §6). They were derived from
the old app's schema and the Excel's column layout, not from anyone who makes
sweaters. Among them:

- Whether BOM percentages must total exactly 100 or tolerate rounding.
- Whether the same yarn can appear twice in one colorway.
- Whether style names are unique within a season.
- What currency each price is in.

**Enforcing a guessed rule is worse than enforcing nothing.** It blocks a
legitimate style at 4pm on a deadline, someone finds a workaround — a fake
colorway, a percentage fudged to make the total work — and the workaround becomes
permanent data. Then the constraint is *guaranteeing* wrong data.

**Do not implement any UNCONFIRMED rule until Phase 0 confirms it.** Where a
rule is genuinely uncertain, prefer a **warning** over a rejection.

---

## 5. Adoption

The Excel workbook is not good, but it is **fast for the people who know it**,
and it never says no. A form that validates is by definition slower than a cell
that accepts anything.

Specific ways this fails:

- The measurement grid is unusable with a mouse. Anyone entering a full size run
  will go back to Excel, and they will be right to (`frontend.md` §3).
- Paste from Excel does not work, so migrating a style by hand takes twenty
  minutes instead of two.
- A validation error appears with no indication of which section caused it, on a
  form that is four screens long.
- The app rejects a style at 4pm that Excel would have accepted (§4).

**Mitigation:** measure the Excel baseline **before** the app exists
(`strategy.md` §2 — it cannot be captured afterwards), and watch a real person
enter a real style in Phase 3. The places they hesitate are the backlog.

**If it is slower than Excel, it will not be used, and no amount of correctness
will compensate.**

---

## 6. Operational

### Backups

Two things must be backed up together: the Postgres database and the uploads
volume. A `pg_dump` alone restores styles with broken photo links.

The old app's backup story was "copy the .db file", which was at least simple. A
Postgres dump on a schedule is better but only if it is **tested**. Phase 4
requires a restore drill performed by someone who did not write the procedure.

**An untested backup is a belief.**

### Nobody but us can run it

`docker compose up` is not an office skill. If the VM restarts and the stack does
not come back on its own, PDM is down until an engineer is available.

Mitigation: `restart: unless-stopped` on every service, and a one-page runbook in
the README covering start, stop, check, and restore. Written for someone who has
never used Docker.

### Single VM

No redundancy, and none is proposed — this is an internal tool and an afternoon
of downtime is survivable. Worth stating so nobody assumes otherwise.

---

## 7. Google Drive

This repo lives in a Google Drive shared drive. That is fine for documents and
actively hostile to a running application.

- **Bind mounts onto Drive are unreliable.** Drive's sync and file locking break
  containers in ways that are hard to diagnose. `ymal-project` hit this and the
  compose file carries the warning. Use **named volumes**, never bind mounts.
- **Develop from a local clone.** Run `git clone` somewhere local and work there.
  The VM likewise runs from a clone, not from Drive.
- **`node_modules`, `.venv` and `__pycache__` in a Drive folder** are thousands of
  files Drive tries to sync. Gitignored, but they still sync — another reason to
  work locally.
- **`.DS_Store` everywhere.** Gitignored (`github_SOP.md` §7).
- Drive is not a substitute for git history, and a Drive folder is not a backup
  of a database.

---

## 8. Postgres specifics

- **`numeric`, never `float`, for money and measurements.** Float arithmetic in a
  price column is a class of bug that surfaces as a customer-facing number that
  is one cent wrong and cannot be explained.
- **Password with special characters.** Passing the connection as a URL breaks
  when the password contains `/` or `@` — the host parses as the database name.
  Pass the parts separately (`backend.md` §9). This exact bug cost time in
  `ymal-project`.
- **Migrations from day one.** Adopting Alembic after data exists is a much worse
  day than adopting it now, while the database is empty.
- **Cascade deletes are permanent.** Deleting a style takes its colorways, BOM
  lines, sizes and measurements with it. That is correct behaviour and it is also
  one click. The confirm dialog must say what goes with it (`frontend.md` §4).

---

## 9. Scope creep, in the likely order it arrives

Each of these will be asked for, and each is reasonable. None is v1.

| Ask | Why it is bigger than it sounds |
|---|---|
| "Can it calculate cost from the BOM?" | Needs yarn prices we do not hold, plus wastage and labour. It is a costing system. A wrong number reaches a customer quote. |
| "Can it print a tech pack?" | A layout project with its own approval loop, not an export |
| "Can it push to Shopify?" | An integration, with its own field mapping and failure modes |
| "Can production see it too?" | Now it needs permissions, and permissions need identity |
| "Can it do last season too?" | That is the S27 import, deferred to Phase 5 |

The answer to all of them is the same: yes, after Phase 4, as its own phase with
its own exit criteria. Not folded into the current one.

---

## 10. The circle rings — what counts as a confirmed repeat

**Open. Raised 2026-10-02, deliberately not guessed at.**

The two circles above the photo on a Matrix card say this garment is a repeat
of the previous season, one circle per channel, filled from the past season's
`sell_sy` / `sell_000`. That part is settled and built.

They were originally built the wrong way round — filled from the *next*
season — and flipped in migration `0023_past_season_rings`. Note that
`repeats_next` and `next_season_loaded` still look forward and are untouched:
the Sales History verdict (repeating + sold over threshold) is a decision
about where a style is *going*, and reads them.

What a **ring** around a circle means is not settled:

| ring | intended meaning | blocked on |
|---|---|---|
| orange `#DE8344` | ran in the **two** previous seasons — F26 linked to both F25 and F24 | nothing; this one is computable today |
| yellow `#FFFF54` | ran before, but that past season is **not confirmed** — "it's there but not final yet" | **what makes a past season confirmed** |

Nothing derives either colour yet, and the ring stays hand-applied by clicking
the circle. Two rules in one control where only one of them is defined would
be worse than leaving both manual: the operator could not tell which rings the
app had set and which they had.

`past_seasons` is computed and returned on every Matrix row — the count of
earlier seasons this product ran in — and shown in the circles' tooltip, so
whoever is applying rings by hand can see it. It is what the orange rule would
read.

**To close this, decide what "confirmed" means.** Two candidates were put up
and neither was chosen:

- the linked past-season style has `status = 'draft'` — the column exists, the
  Matrix already filters drafts out, and nothing new would be needed. But all
  1,465 styles are `active` today, so nothing would ever be yellow until the
  team starts saving drafts.
- a flag on the season itself, signed off as a whole — closer to how a season
  actually gets finalised, but needs a new column and somewhere to set it.

---

## 11. The colourway bands are the two channels

The ruled colourway list on a Matrix card means something specific:

| band | what sits there |
|---|---|
| above the black rule | the sample colour — one, never more |
| between the rules | **WHS 000** colourways |
| below the red rule | **SY** colourways |

So a style's sell channel decides which bands it can use. `SY ONLY` closes the
middle band, `000 ONLY` closes the one below the red rule, `BOTH` opens both,
and a blank channel restricts nothing — 257 styles arrived without one and
locking their colourways away behind an unfilled field would be wrong.

A colour already sitting in a band its channel does not allow is **faded and
struck through, not removed**. It is really there, and somebody has to be able
to see it to drag it where it belongs. The add button in such a band is
disabled rather than hidden, because removing it would take a row out of the
band and the rules would stop lining up across the block.

### The pens each band offers

A pen means the same thing wherever it appears, so each band has its own pair
rather than one palette across the card:

| band | pens a click walks through |
|---|---|
| above the black rule (sample) | all four |
| between the rules (WHS 000) | **pink**, then **purple** |
| below the red rule (SY) | **red**, then **blue** |

Underneath is the base, which is not chosen: **black** when the colour ran in
an earlier season, **green** when it is new to this garment.

A mark the band does not offer — a red name dragged up from the SY band into
the 000 band — is **kept but not drawn**, and the base shows instead. Dragging
it back brings the red with it. Clearing the mark on the move would be the
simpler rule but it destroys what somebody deliberately set; the server still
accepts all four, because they are all legitimate pens and which band a colour
is in is not its business.

**A colour sold through one channel only, on a style that sells through both,
is a convention rather than a rule the app enforces:** it goes in the middle
band written in the pink pen if it is 000-only, or below the red rule if it is
SY-only. `style_colorways.whs_channel` exists and would let this be derived,
but it is blank on all 3,580 rows, so there is nothing to derive it from. If
that column is ever populated the pink could become automatic the way green
did for a new colour.

### The TAG line

Under the repeat line each column of the layout sheet carries a short code —
`TAG: C1`, `TAG: C1/C2`, `TAG: C1 STRIPE`. It says how many yarn colours the
names below it are naming, which is the difference between a colourway called
`BLUE GLEN/CASHEW` and a two-colour garment whose colours are `BLUE GLEN` and
`CASHEW`. Read wrong, it is the wrong number of yarns ordered.

Stored as free text on the style (`styles.colorway_tag`), upper-cased by the
server. The field **offers** a list and **accepts** anything: five schemes are
suggested and filtered as it is typed, and a sixth can be typed straight in.
Deliberately open, for the same reason the Yarn field is — the scheme somebody
needs is the one that is not on the list yet, and a field that refuses it
sends them to the notes, where nothing can read it.

The list grows by itself (`repo.colorway_tags`): the seed, then every tag any
style already carries, so one person typing `C1/C2 STRIPE` puts it on
everybody's list. **That is the only way the vocabulary grows — there is no
second source to read it from.**

### Where the five came from

The team gave C1, C1/C2, C1/C2/C3, C1 MARL and C1 STRIPE. The imported data
agrees with all five and adds nothing, which is worth recording because it
means the list is short by evidence rather than by omission:

| | |
|---|---|
| Splitting 3,580 colourway names on `/` | 1 colour on 1,848, 2 on 1,610, 3 on 122, **4 on none** |
| Qualifier words in style names | STRIPE 106, MARL 28, JACQUARD 1, INTARSIA 0, OMBRE 0 |

So `C1/C2/C3` is the ceiling because the data has no fourth colour, and MARL
and STRIPE are the qualifiers because they are the only two that exist.

What the counts do NOT settle is whether the qualifiers combine with the
colour counts — 62 STRIPE styles have two-colour names and 22 have three, so
`C1/C2 STRIPE` is very likely real. It is not in the seed list because nobody
has said it is a tag; the day someone types it, it is on the list.

### Nothing to backfill from

**Every style starts blank.** The TAG row is not in the IM MASTER workbooks —
all five were searched and the string `TAG:` appears in none of them. What
those workbooks do have is `C1 ENDS` … `C9 ENDS`, which is a different thing:
yarn components in a colourway's bill of materials, not the garment's colour
scheme.

The tags live in the separate layout workbook the Matrix screen was drawn
from, which this project has never imported — nor has anything else from that
sheet, including the running order. So the tags get typed, 1,466 of them, or
a reader for that second workbook gets written.

---

## 12. Importing a style into a new season

Most of a new season's sheet is the last one's. The add slot on the Layout
tab offers **Import an existing style** beside typing a name: pick any style
from any season and the copy lands in this collection.

**The copy and the link are one action, and there is no way to do the first
without the second.** The link is what `related_styles` reads, what the
circle rings are derived from, and what makes a sales line for last season's
name merge with this season's. It is also the step that gets forgotten when a
repeat is typed out by hand — which is the whole reason this exists.

### Sharing the product IS the link

The copy takes the source's `product_id` at insert rather than being created
and then passed to `link_styles`. Two reasons:

- `related_styles` joins on `product_id`. Sharing it is not a step towards
  being linked; it is what being linked means.
- `link_styles` merges two products into one, and its merge moves
  `product_identifiers` across but **not** `product_colorways`. Creating a
  product and then merging it away would orphan the colour identities the
  sales matcher reads — invisibly, since every row still exists.

`_ensure_product` runs on the source first, so a source with no product does
not fail the way the manual link does ("Both styles need a product first").

### What carries, and what does not

The rule is: the **garment** carries, the **season's working state** does not.

| carries | does not |
|---|---|
| name (renameable on import), style number, TAG, photo | checklist ticks, notes |
| colourways, their band, and each one's yarns, %, ends | pen colours, highlights |
| sizes and weights, measurements, trims | position on the sheet, parked flag |
| operations and minutes | prices of every kind |
| the attribute block — gauge, body, construction, sleeve, packing, … | sales |

The style number is kept, not reissued: 239 of the 267 linked products in the
data carry one number across every season, and the copy is the same garment.

Prices are the one judgement call in that table. They are renegotiated every
season, and a carried price looks exactly like a set one on the card — there
is no way for the person reading it to tell. So they start empty.

### The deny-list, and what it costs

`_IMPORT_SKIP` names what is *not* copied; everything else on `styles` is,
read from `information_schema` at run time. That way a spec column added
later is copied without anyone remembering to add it.

The cost is the other direction: **a new per-season column has to be added to
`_IMPORT_SKIP`, or it will be copied.** That trade is deliberate — most of
the 85 columns describe what the garment is, and a wrong copy is visible on
the card and editable, where a missing copy is invisible.

The checklist is not on the list because nothing copies it: there is no
`INSERT INTO style_steps` in the import at all. A test asserts that absence,
since ticks carried from last season would claim work nobody has done.

---

## 13. The Pricing Matrix

A second sheet over the same season and collection, switched beside the
Matrix Master heading. Same blocks, same styles, same two running sequences
for the card numbers — a price is looked up by where the garment sits on the
sheet, and two sheets numbered differently would mean counting columns twice.

### What `F27 MATRIX PRICING.xlsx` could and could not say

The file is the layout, and **it is empty of prices**. All five sheets, one
per collection, are ruled and styled and carry 159 numeric cells between
them — every one of which is a card index number. Not one price.

So the shape is known and the content is not:

| established | still open |
|---|---|
| one column per style, twelve to a block | which price is on which row |
| index row → photo (12 rows) → name (2 lines) → 8 rows of 30pt | what the second "FAF / FAH" row is for |
| two of those 8 rows set at 16pt, the largest font in the block | whether the note row is per-style or per-block |
| both 16pt rows read `FAF / FAH`; one row reads `NO X/L` | |
| titles alternate "MATRIX PRICING" and "000 PRICE MATRIX" | |
| long collections split "(PAGE 1 OF 2)" | |

`FAF / FAH` is the finishing location: the column exists and holds FAF on
413 styles, FAH on 308 and BOTH on 283.

The title saying "000 PRICE MATRIX" is worth noting against the data:
`price_000` is **empty on all 1,466 styles**, as are `sy_retail_price_usd`,
`sy_mark_up` and `final_sale_price_usd`. The only prices the import actually
carries are `whls_retail_price_usd` (91%) and `whls_line_price_usd` (74%).
Whatever the rows turn out to be, three of the seven price columns have never
held anything.

### The rows are data

`PRICING_ROWS` in `frontend/src/sections/PriceCard.jsx` is the stack, top to
bottom, and the card renders from it. Settling what the rows are is editing
that list — not the card, not the CSS, not the query.

### Settled, 1 Dec 2026 — and backfilled from IM

The blank template could not say which price sits on which row; PB's filled
sheets can, and the price-matrix project had already read them (its
`docs/DEFINITIONS.md` §1.1 and §7, checked against S27 and F27 sheets):

| row | what PB writes | column | IM header |
|---|---|---|---|
| FAF / FAH | circles a side — finishing for **000** | `finishing_000` | FINAL FINISHING CATEGORY |
| WHS | the wholesale price | `whls_line_price_usd` | WHLS LINE PRICE (S25, S26) · WHLS LINE PRICE - USA (F25, F26, F27) |
| FAF / FAH | circles a side — finishing for **SY** | `finishing_sy` | FINAL FINISHING CATEGORY |
| NO X/L | printed by the team, not written | `no_xl` | DO NOT SELL IN SY … ("NO X/L", "NO XL - HEAVY") |
| Retail | the retail price | `whls_retail_price_usd` | FINAL RETAIL PRICE (the first; `resolve_retail`) |
| Sale | sale price — **Sample** in S27 | `final_sale_price_usd` / `final_sample_price_usd` | FINAL SALE PRICE (F26, F27) · FINAL SAMPLE PRICE (S27) |

So the two `FAF / FAH` lines are not prices and not the same fact twice:
row 1 is the 000 channel and row 2 is SY (BR-21). The IM writes them as
`FAH-000`, `FAF-SY`, `FAH-000 & FAF-SY`, or a plain side when both rows were
marked alike — `sheet.finishing_by_channel` reads all of them. S25 and F25
write `FAF & FAH` with no channel, which is BOTH on both lines.
`finishing_location` is untouched: it is how the style was **costed**,
from the DESCRIPTION suffix, and before PB decides an F27 style is costed
both ways.

`price_000` left the card. It is empty on every style in every season and
no IM column was ever found for it.

**Backfill.** `backend/scripts/backfill_pricing.py --all` reads each
season's IM MASTER with the import's own reader and PATCHes only these
columns. It never blanks a value the IM lacks, so it is safe to re-run, and
it lists IM styles the app does not have rather than creating them.

Two F27 traps the import now handles: `WHLS LINE PRICE - USA` and `FINAL
RETAIL PRICE` each sit on two populated columns, the second block being the
IM team's own formulas (price-matrix `protect_columns`). The first is the
record (`Sheet.leftmost`, `resolve_retail`).

---

## 14. The Design sheets

`/design`, reached from the Design tile. One sheet per style, as the workbook
keeps them: the knit slots down the side, the colourways across, the photo
beneath.

```
                 ALMOND BUTTER/HUSKY BEIGE   SILVER DEW/FRIGID GRAY
    C1 PLY       2                           2
    C1           YST ALMOND BUTTER - 872     YST SILVER DEW - 968
    C2 PLY       2                           2
    C2           YST HUSKY BEIGE - 506       YST FRIGID GRAY - 871
    TAG COLOR    ALMOND BUTTER/HUSKY BEIGE   SILVER DEW/FRIGID GRAY
```

Nothing new is stored. Every part of it was already in the database:

| sheet | column |
|---|---|
| `C1`, `C2`, `C3` | `colorway_yarns.slot` |
| the yarn | `yarn_colors.name` through `yarn_color_id` |
| **PLY** | `colorway_yarns.ends` |
| TAG COLOR | `style_colorways.ws_tag_color` |
| the title | the same `style_code` concat the Matrix uses |

**PLY, ENDS and `ends` are three names for one number** — how many strands
are held together. The workbook's column is `C1 ENDS`, the design sheet calls
it `C1 PLY`. `styles.ply` is a different column, filled on 4 styles of 1,467,
and is not this.

### Why it is a page and not a panel

The style editor's BOM section shows one colourway's bill of materials at a
time. Nothing in the app could show that C2 is HUSKY BEIGE in one colourway
and FRIGID GRAY in another — and reading across that row is the whole job. It
is what catches a slot nobody changed when a colourway was copied.

Read-only for the same reason the editor keeps the add-a-line and
remove-a-line controls: a second place to edit the same thing is a second
place to get it wrong.

### Trims show up in the C rows

25 of the 251 cells in F26 · COTTON are not yarn. `XBP 729 2 CM-DARK ROAST`
is a button sitting in C3 with PLY 3, which on an unmarked sheet reads as
three strands of yarn rather than three buttons.

So a cell says whether it is a trim, by name prefix — the only signal that
separates them, since trims sit in slots 2 to 11 mixed in with yarns (§13,
`yarn-split.md` §5). The flag is **display only**; nothing writes it, and it
does not pre-empt the open question of where trims should live.

### Placing the slot markers

Beside the photo is a tray holding one label per slot the style uses — C1 and
C2 for MERRY CREW CHUNKY, because those are the rows its bill of materials
comes to. Drag one onto the part of the garment that uses it; drag it off
again to put it back. That is the workbook's C1 and C2 arrows, which live in
its drawing layer and have never been imported.

Stored on `styles.design_marks` as `{"1": {"x": 0.34, "y": 0.22}}` — a jsonb
map rather than a table, because it is presentation: a handful of coordinates
per style, always read and written with the sheet, never joined to or
filtered on.

**The coordinates are fractions of the photo, 0 to 1, not pixels.** The sheet
is read on screen and printed on paper at different sizes, and a pixel offset
that sat on the yoke in the browser would be somewhere else on the page.

Three decisions worth keeping:

- **The whole map is written, not one marker.** Dragging C2 somewhere new is
  one change to an arrangement of five labels, and sending the arrangement
  avoids a merge nobody would get right with two sheets open.
- **Off the photo means unplaced**, so there is no separate remove to find.
  One gesture does both.
- **An out-of-range position is clamped, not refused.** A drag that ends a
  pixel past the edge is a drag to the edge; failing the save would lose the
  whole arrangement over something nobody can see.

A marker is drawn only for a slot the style actually has, so a stale entry —
C9 on a style that now has two yarns — draws nothing and the two real labels
still appear in the tray.

---

## 15. The blueprint: a yarn line belongs to a part

A pullover is not knitted from one yarn in one place. The body can be a 2-ply
cotton while the collar, cuffs and hem are a rib in something else, and the
bill of materials could only say "this colourway uses these yarns" — never
which went where. The team read it off the drawing instead.

The BOM section now has two tabs over **one list of lines**:

| tab | shows |
|---|---|
| **BOM** | every yarn of a colourway, each row saying which part it is for |
| **Blueprint** | a flat pullover; pick a part and edit that part's yarns |

Neither holds anything of its own. The Blueprint filters the colourway's own
`bom` array and edits the same line the BOM tab shows, so the two cannot
disagree.

### NULL means the whole garment

`colorway_yarns.component` is nullable with **no default**. All 8,465
imported lines are NULL, and that is the honest reading: nobody has ever
split one. A default of `'body'` would have claimed 8,465 decisions that were
never made. Lines left that way stay on the BOM tab and are counted against
no part; the Blueprint says how many there are rather than hiding them.

### Two lists that have to agree

`GARMENT_PARTS` in `repo.py` is what the server will store.
`PARTS` in `Blueprint.jsx` is what has a shape to point at. A part on one and
not the other is either unsaveable or unselectable, so a test compares them
directly — not a copy of the list, the lists themselves.

`neck · body · sleeve · cuff · hem`

Deliberately not a lookup table. The parts of a pullover are a short fixed
vocabulary that belongs to the drawing, and a row somebody added to a table
would be a part nothing on screen could select.

### The drawing

Drawn as SVG paths rather than loaded as an image, because it has to be
clickable part by part. Both sleeves are one part and both cuffs are one
part: a garment has a sleeve yarn, not a left-sleeve yarn. The collar is an
ellipse with a hole, and the hole is deaf to the pointer so clicking the gap
still picks the collar around it. A part that already has yarn on it is
shaded, so the drawing says what has been done before anything is selected.

---

## 16. The load

A 53-agent adversarial audit (2026-11-18) confirmed 22 performance and
stability findings; all but a handful of low-impact ones are fixed and each
fix is pinned by a drift test. The invariants worth knowing when editing:

- **API JSON is gzipped** (FastAPI middleware, level 6 — measured) and nginx
  gzips the static files. The season Matrix went 455KB → 27KB on the wire.
- **Photos are immutable and cached for a year** — every upload gets a fresh
  random name — and are **resized to 1200px JPEG on the way in**
  (uploads.py). A small upright JPEG passes through byte-identical.
- **/api/meta is one scan of styles** (27 `SELECT DISTINCT` scans before)
  behind an ETag: navigations revalidate with a 0-byte 304.
- **matrix_rows** lost five fields nothing reads and runs its ±2-season
  probes as laterals; the endpoint's JSON was byte-diffed against the
  pre-change capture, 313 rows identical.
- **Stale responses are no-ops everywhere**: season loads, cell saves (per
  row), the editor's style load, the design sheets, the link search. The
  editor race could previously SAVE style A's data onto style B.
- **One interaction re-renders one card.** SheetCard / PriceCard /
  DesignSheet / the attribute rows are memoised; the Matrix hands them
  identity-stable proxies that delegate to the current render's handlers —
  wrapping the handlers themselves in useCallback would have frozen
  refresh() over the first season (the audit's verifier caught this).
- **Every page is its own chunk**; Login is eager. A tab that outlives a
  redeploy gets one automatic reload (the flag re-arms on success) and a
  worded error with a Reload button after that, never a white page.

Deferred as low-impact, unverified: list_styles' per-style colorway count,
pool min_size, the editor's serialized costing/name fetches, photo-preview
object URLs never revoked, DevBanner's health ping in production, Inter
shipping all unicode subsets, no favicon.

---

## 17. The Color Table

The swatch board (`/colors`, migration 0028): the season's yarn colours under
team-named palettes, two kilos-available numbers per swatch, hover for the
styles knitted with it, click for the panel that edits the board's own facts.

- **The board owns two columns and nothing else** — `palette_id` and `hex`
  on `yarn_colors` (`_COLOR_FIELDS`). It owned the four qty columns too
  until 0031 moved the kilos into `yarn_stock_lines`, where the file that
  states them is named: a stated figure and a typed figure must not share
  a column, or an import wipes the typing (§18). The names still belong to
  the BOM import; renaming a colour here would silently detach it from
  every bill of materials that typed it.
- **The swatch colour is typed in by a person.** "YST ARTIC FOX - 507"
  carries no colour a machine could derive, so every swatch is grey until
  somebody sets a hex in the panel. The kilos are the opposite: nobody
  types them, and NULL means the loaded file says nothing about that
  colour, which renders as a dash and is different from 0.
- **The board is a whitelist: a name must open with a material prefix**
  (`_YARN_MATERIALS`: YY, YST, YCA, YAC, YTX, YP, BJ — the team's rule,
  and the YARN ANALYSIS sheets are named after the same list). Trims fail
  it, and so do the import's stray rows: `CANCEL RELEASE`, `HOLD RELEASE`,
  `TBD`, `ELASTIC90 …`, `BENANG JAHIT`, `OBRAS SESUAI WARNA TOPI`. Those
  16 rows stay in `yarn_colors` — every one of them carries real BOM lines
  (58 in all; HOLD RELEASE alone has 28), so deleting them would silently
  edit real styles' BOMs. The yarn split (`yarn-split.md`) is where they
  get reclassified. `ST GEMSTONE PINE - 910` is also hidden by the rule —
  almost certainly a YST typo, back on the board when the merge renames it.
- **Palettes can be made, not yet renamed or deleted.** Creating one is
  idempotent (`ON CONFLICT`), so two people typing "Open Color" get one
  group. Deleting would be `ON DELETE SET NULL` — the colours fall back to
  Unsorted — but no one asked yet and an un-deletable group costs nothing.
- **The quantities come from YARN ANALYSIS, by script.** The workbook's own
  AV template defines the numbers (net available with / without SY
  projection), and the physical board writes each as a pair — so each chip
  reads `3 months / full season`, four workbook columns (`AV 3 MONTHS …` and
  `AV FULL SEASON …` of both variants). BJ has no sheet in the workbook, so
  BJ swatches honestly show a dash.
  Since 0031 they arrive through the import pipeline in §18, which
  places 352 of the workbook's 1210 colour rows on our 394 board yarns.
  The page names the file, its stock date and the day it was read, because
  a board of stated figures that does not say where they were stated is a
  rumour.
- **Dragging a swatch onto a section re-palettes it** — native HTML5 drag,
  which is a mouse gesture: touch and keyboard users do the same thing with
  the panel's palette select, which stays for exactly that reason. The
  board header (title, legend, Palette dropdown) is sticky, so the only
  navigation a 400-swatch board has rides along with the scroll.
- **The hover list is fetched per colour and cached per visit.** For a
  workhorse like YCA BREAKER WHITE that list is 660 styles (~40KB once);
  the card shows ten and says how many more.
- **StrictMode taught a lesson here**: a `useRef(true)` live-flag that is
  only set at creation is false after dev's mount-unmount-mount, and every
  fetch result gets dropped — the page showed "Loading the board…" for
  ever while the network tab showed a 200. The flag is re-armed inside the
  effect body, and the test suite pins that.

## 18. The yarn import pipeline

Migration 0031 and `backend/scripts/{extract_yarn_analysis,stage_import,
load_yarn_stock,yarn_sync}.py`. The shape is the ERP project's
(`database-manangement-erp`, `erp/db/load` + `erp/app/builder`), ported to
our tables — they read the same workbook, so reading it two different ways
was the drift worth closing. Full account: `docs/yarn-pipeline.md`.

- **Four stages, each with one job.** Extract (read-only, writes JSON
  lines + a meta with sha256) → stage (one `import_batches` row, raw rows
  kept under `sheet!row_no`) → load (`yarn_stock_lines`, one row per yarn
  per batch) → the board reads `v_yarn_stock_latest`. `yarn_sync.py` runs
  all of it; the stages stay separate because their failures are separate.
- **A staged batch changes nothing.** Readers take the newest *loaded*
  batch (`latest_import_batch`), so a half-done import, or one of a file
  PPIC has not finished, leaves the board exactly as it was.
- **Re-reading the same file is a no-op**, by sha256. That is what makes
  "run it again" safe to tell anyone.
- **The resolver refuses to guess** (`app/yarn_names.py`): a confirmed
  alias, then the written text, then prefix + code *with the colour name
  agreeing*. A code that is ours under another name is a question, not a
  match — the Nov 10 file has four (PPIC's 087 is BLUE BIRD, ours is
  CORNISH BLUE), and that rule is what stops one yarn becoming two.
- **A code has to look like a code**: digits with at most one letter. BJ
  sewing thread is the exception — six of its 37 rows are written by
  colour alone, and no code is coming for them, so BJ parses name-only.
- **Only a row with kilos becomes a question.** The workbook is PPIC's
  whole catalogue (1210 colours); our table is what the BOM has used. 820
  rows place on nothing, 99 of them hold stock — those are the queue, and
  the other 721 are simply not our business. A code-name conflict asks
  with zero stock, because it is about identity.
- **Answering teaches the resolver.** The Color Table's "to check" dialog
  writes a `yarn_aliases` row and places that row's figures at once; the
  next import needs no human. Dismissing closes the question without
  teaching anything, for a colour we genuinely do not stock.
- **The workbook is never opened by the browser or the host.** Homebrew
  Python's `pyexpat` is broken on this machine, so all parsing runs in the
  backend container, which sees the workbook through a read-only mount:
  `${YARN_ANALYSIS_DIR:-.}:/app/source:ro`. Point `YARN_ANALYSIS_DIR` at
  the Drive folder and the extractor picks the newest file itself. This
  replaced copying an 8MB xlsx into `backend/` before every run.
- **Which file is authoritative is a rule, not a habit.** PPIC starts next
  month's file by copying this one and adding an empty ON HAND column, so
  a file whose newest ON HAND column holds under half the previous
  column's kilos is passed over and the reason is written into the batch
  notes. COPY/TEST/BACKUP/FREEZE names are never read.
- **The list ends at Grand Total.** YCA keeps a loose `YCA RAW WHITE
  Total` below its pivot; rows down there are scratch and never load.

## 19. Colour decisions: subs, proposals and CSAT

Migration 0032, the second half of the ERP's Color Board
(`erp/app/color_board_api.py`) ported onto our tables. 0031 made the board
state what PPIC's file says; this is what the team wants to do about it.

- **Three readings of one board.** Palette (the groups the team dragged
  together), O4 status and season palette — the last two straight out of
  YARN ANALYSIS: 101 Overstock, 26 Obsolete, and CORE PERMANENT / CORE
  PERMANENT GD / REGULAR / SELL OUT / "?" per season. Dragging is off in
  PPIC's two views, because those groups are not ours to rearrange.
- **A sub stays inside the yarn type.** YST and YY are one yarn in two
  counts, YP and YTX likewise; everything else is refused by the server and
  never offered by the page (`_YARN_GROUP`, `yarnGroup`).
- **Nothing here touches the BOM or the figures.** A proposal is a
  suggestion about a colourway, written in its own table with the labels
  spelled out; `colorway_yarns` is written by the style editor and by
  nothing in this layer.
- **Nothing is deleted.** open → replaced / withdrawn, with `closed_at` and
  `closed_by`, because "why did we stop proposing that" is asked months
  later. One open change per pair, and per colourway + yarn, enforced by a
  partial unique index rather than by whoever writes the next endpoint.
- **The kilos are typed, not derived.** The ERP computes them from the
  order book times kg-per-piece; PDM has neither an order book nor a
  per-garment weight, so `kg` is stated by the person proposing and the
  AV-after figures move only for the changes that carry one. A proposal
  without kilos is still a record of the intent.
- **The sign convention is the feature.** A sub adds kilos to the short
  colour and takes them off the colour standing in; a swap frees the yarn
  it replaces. Flip either and every figure on the board lies — pinned in
  the test suite for that reason.
- **Substitutes come from PPIC's prose, matched by name.** 145 yarns carry
  POTENTIAL SUBS / COLOR LOOK SIMILAR notes; 80 of them name at least one
  colour we actually hold (GRAY and GREY are normalised, since both
  spellings are in use on both sides). The rest are listed as "also named,
  not ours" rather than dropped, or the note looks unread. No colour
  distance, no nearest-hex cleverness: only one of 394 swatches has a hex.
- **CSAT** (the team's name for the ERP's playground) is a shared desk:
  positions only, x stored as a share of the page width, saved by itself
  700ms after a drag. Page 1 is cleared, never deleted.

## 20. The band a colourway sits in

The card's three bands — sample above the thin black rule, the 000 list
between the rules, the SY list below the red one — are stored as
`style_colorways.zone`, and they are the channel, not a layout. So dragging
a row across the red rule writes `whs_channel` with it (`channel_for_zone`),
in the same statement, because a band and a channel that disagree is the one
state the card cannot draw.

- **Only crossings are written.** The whole list arrives on every drag, so
  applying the rule to all of it would rewrite every colour on the card the
  first time one moved — and of the colours above the rule, 2,281 are
  000 ONLY and 783 are BOTH. Sliding between the sample band and the list
  below it is not a crossing.
- **Down is read off the data, up is a decision.** Every one of the 1,347
  colourways below the rule is SY ONLY, so downward is not a guess. Upward,
  a 000-only garment has nowhere else to put the colour; a garment sold both
  ways gets `OUT_OF_SY`, which is BOTH. Widening rather than narrowing,
  because a row vanishing off SY-AV after somebody moved it on the Matrix
  reads as a deletion, not a move.
- **`save_style` used to flatten all three bands.** The band was read into
  the `kept` map and never written back, so the re-insert took the column
  default and one press of Save in the editor put every colour of the style
  in 'main' — no sample colour, no SY list. Fixed 5 Dec 2026, and pinned.
  Nothing in the editor displayed the band, which is why it survived this
  long; the editor now shows **Rep Sample** against the sample colour, and
  `load_style` sends the band so it can.
- **The sample band holds one colour on the card, and more in the data.**
  `ZONE_LIMIT` stops a second being dropped there, but it was never
  enforced in the database and the import did not honour it: 163 styles
  have two or more, and 493 have none. Both read correctly — the label
  appears on each one, or on none.

## 21. Two names for one garment

`styles.style_name` is the line sheet's name and the key everything is
matched on — sales, season links, the SKU. `styles.style_name_sy`
(migration 0035) is what the web store lists it under, and is null for all
but one of the 1,674 styles today.

- **The API sends both and swaps neither.** Every row of
  `/api/styles/matrix` carries `name` (always `style_name`) and `name_sy`
  (the store's, or null). A response whose `name` quietly meant something
  different on `?channel=sy` would break a syncing system in a way nothing
  on screen would show, so the choice is the reader's to make. The rule is
  `nameOn` in `SheetCard.jsx`: on SY, the store name where there is one.
- **A system syncing this endpoint should read `name_sy` and fall back to
  `name`.** Blast is the one that matters and this repo cannot see it —
  `blast-planner` is a standing read token that may GET any `/api/` path,
  so which endpoint it reads is not recorded anywhere here.
- **Only SY-AV swaps on screen.** 000-AV is wholesale and Shoot is a
  photographer's list; both want the name the rest of the company uses.
  The line-sheet name stays in the tooltip on all three.
- **The AV sheets are not drawn by `SheetCard`.** They are Matrix.jsx's
  own `.sy-cell` layout, and `SheetCard` draws only Matrix Master and
  Pricing — both of which are the line sheet. A change meant for an AV
  sheet that is made on the card changes nothing; this one was, at first.

## 22. One home for an attribute

The ten rows at the foot of a Matrix card, the Attributes grid beside them
and the style editor's **Index Matrix** section were three editable copies
of the same ten fields. On 7 Dec 2026 the first two became read-only and the
section was renamed from "Matrix" to "Index Matrix".

- **The card and the grid read; neither writes.** `attributesOf()` in
  `SheetCard.jsx` returns a value and its swatch and nothing else — the
  keys the inputs used (`field`, `choices`, `shown`, `parse`, `suffix`,
  `options`, `inherited`) are gone, so there is no half-live plumbing left
  to be mistaken for a field. The grid's cells are `<td class="mx-read">`.
- **Everything else on the card still writes.** `onEdit` is overloaded —
  it also carries the band, the highlight, NEED NEW PHOTO, the note and the
  colourway tag — so the block had to be made read-only on its own rather
  than by withholding the prop. There is a pin per key.
- **`matrix_construction` had no field anywhere else.** It is the stitch
  pattern the sheet prints ("Sido Bolong", "Jersey + Intarsia + Rib 2x1")
  and is set on 758 of the 1,674 styles. `styles.construction` is a
  different column — the knit method, `MACHINE KNIT`, set on 6 — and is
  what the editor's "Construction" field writes. Blocking the card without
  adding **Construction (Matrix)** to the Index Matrix section would have
  left 758 styles' most-filled-in attribute unenterable. It was added in
  the same change, with `matrix_construction` joining `_OPTION_COLS` so the
  combo offers what is already in use.
- **The yarn datalist went with the inputs.** It existed for the card's
  Yarn field alone, so `Matrix.jsx` no longer fetches `/api/yarn/codes` on
  load and `SheetCard` no longer takes an `options` prop. The
  `colorway_tags` datalist stays — the TAG field still uses it.

## 23. Open

- No cutover date, no data owner (§2). Both are `strategy.md` parallel-track items.
- The Phase 0 checklist (`logic.md` §6) — eleven unconfirmed rules.
- Whether anything downstream reads the Excel today: a costing sheet, a macro, a
  report. Each is an integration requirement that appears the day Excel stops
  being updated, and none of them is visible from here.
- Host and port for deployment (`config-contract.md` §7).
- **What makes a past-season repeat "confirmed"** (§10). Until it is decided,
  the circle rings stay hand-applied and neither colour is derived.
- **Where the colourway TAG codes come from** (§11). They are not in the IM
  MASTER workbooks, so either the layout workbook gets an importer or the team
  types every one. Nothing else from that workbook has been imported either,
  which makes this one case of a bigger gap rather than a field on its own.
- **Whether a qualifier can combine with a colour count** — `C1/C2 STRIPE`
  and the like (§11). The data says it probably can; nobody has confirmed it,
  so it is not seeded, only typeable.
- **What the eight rows of the Pricing Matrix hold** (§13). The F27 template
  is blank, so the layout is known and the content is not. `PRICING_ROWS`
  carries a placeholder until somebody says.
- **Whether `1708` and `1708 B` are one `YCA BLACK B`** — 84 of the 104 BOM
  lines in the yarn merge wait on it (`yarn-split.md` §4).
- **Whether trims belong in the BOM or in `style_trims`** — 39% of
  `yarn_colors` is zips, stamps and buttons, and `style_trims` has no writer
  at all (`yarn-split.md` §5).
