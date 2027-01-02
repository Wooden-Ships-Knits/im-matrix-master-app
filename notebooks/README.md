# notebooks — the import scripts

Gitignored (see `.gitignore`), because what they read is business data
and what they write is a database you can rebuild from the workbooks.

## Matrix Master → PDM, in two steps

The workbooks are on the Drive, which the backend container cannot see;
the database is in the container, which the host cannot reach. So:

```sh
# 1. on the host: workbook -> JSON + photos (notebooks/out/)
notebooks/run.sh read_matrix.py \
  "/Users/woodenship/Library/CloudStorage/GoogleDrive-web@pt-infashion.com/Shared drives/PTIF SERVER/Collection/27 FALL/MATRIX/F27 MATRIX MASTER.xlsx" F27

# 2. in the container: JSON -> database, oldest season FIRST
docker compose -f docker-compose.yml -f docker-compose.dev.yml \
  exec -T backend python /app/source/notebooks/load_matrix.py S26 F26 S27 F27

# …or the style, its collection, its order and its photo, and nothing
# else, which is how S25 and F25 came in:
docker compose -f docker-compose.yml -f docker-compose.dev.yml \
  exec -T backend python /app/source/notebooks/load_matrix.py S25 F25 --names
```

Oldest first because a style is tied to a product by its name, and that
is what makes the later season say EXACT REPEAT.

**It adds; it does not sync.** Running step 2 twice gives you every
style twice. To start over, truncate every table but `alembic_version`
and clear `/app/data/uploads`.

`run.sh` exists because the host python has no openpyxl and cannot
bootstrap pip in this sandbox: the library is installed with
`pip3 install --target "$LIBS" openpyxl` and put on `PYTHONPATH`. `$LIBS`
defaults to the session scratchpad, which a reboot clears — set it to
somewhere durable and re-run the pip line if it goes missing.

`probe_matrix.py` prints the top-left corner of a sheet, which is how
the parser was written and how to start when a workbook changes shape.

## What is loaded today (1 Dec 2026)

| season | styles | photos | colourways | attributes | how |
|---|---|---|---|---|---|
| S25 | 322 | 322 | 860 | — | `--names` + Salesforce |
| F25 | 310 | 309 | 782 | — | `--names` + Salesforce |
| S26 | 294 | 289 | 810 | yes | full |
| F26 | 316 | 316 | 907 | yes | full |
| S27 | 223 | 223 | 691 | yes | full |
| F27 | 207 | 207 | 551 | yes | full |

1,672 styles, 1,664 photos (118MB in the uploads volume), 4,601
colourways. Every colourway is Salesforce's — see the last section.

The 25 seasons came in with `--names`: they are here for the garment
history rather than to be worked on. 126 of S26's styles and 118 of
F26's now have a run in a 25 season behind them, which is what makes
EXACT REPEAT true and gives a sale a style to land on.

## What comes across, and what does not

Across: the style, its collection and season, the photo, the colourway
list and the tag, and the attribute rows — GG, construction, printed,
base body, bottom type, bottom rib, distressed, sleeve category, sleeve
length, length category, ply, yarn, weight, similar style.

Not across, and why:

- **The workflow chips** (IM, IM-P, Y%, P, S, C-PB, C-IM, SW-S, SW-R).
  Every card carries the same text; what says DONE is the fill colour,
  and the colours are not read. Needs the stylesheet, which S26's file
  will not even parse (`apply_stylesheet` is stubbed out in
  read_matrix.py).
- **The colourway pens and bands.** Same reason: new/repeat/000-only is
  the font colour, and which band a colour sits in is a cell border.
- **Width and length in cm.** Parsed into the JSON, but `styles` has no
  column for them (see docs/matrix-master.md §6).
- **A colour listed twice on one card** is stored once: the table has a
  unique key on (style, colour), which is also why bands cannot repeat
  a colour today.

## Colourways and channels, from Salesforce

```sh
docker compose -f docker-compose.yml -f docker-compose.dev.yml \
  exec -T backend python /app/source/notebooks/salesforce_colorways.py S26 F26 S27 F27
```

`--dry` prints what it would do and writes nothing. **It replaces**:
every colourway of the season's styles is deleted first, so it can be
run again whenever Salesforce moves — and anything hand-set on a
colourway (a pen, a highlight, a photo) goes with it.

| season | colourways | sample band | both | 000 only | SY only | no channel |
|---|---|---|---|---|---|---|
| S25 | 860 | 258 | 282 | 288 | 281 | 9 |
| F25 | 782 | 168 | 161 | 284 | 332 | 5 |
| S26 | 810 | 188 | 135 | 392 | 281 | 2 |
| F26 | 907 | 243 | 100 | 503 | 300 | 4 |
| S27 | 691 | 170 | 104 | 426 | 161 | 0 |
| F27 | 551 | 159 | 1 | 388 | 0 | 162 |

### Where each fact comes from

- **the colour** — the second-from-last segment of `SKU__c`, read from
  the right because a style may contain a hyphen while a colour and a
  size never do.
- **sold on SY** — `Shopify__c = 'Y'` on a sellable product.
- **sold on 000** — a price-book entry in `<SEASON> Wholesale`. The
  per-collection books ("F27 Sweaters - Luxe") are line sheets, not a
  channel.
- **the sample colour** — a SKU ending `-S` after the size. A bare "S"
  is never a size (they are S/M, M/L, X/L, X/S).
- **the style's channel** — the roll-up of its colours.

### Four SKU shapes

```
K57C2W700-MYKONOS/BREAKER WHITE-S/M           a garment
K59Y2W903-PURE SNOW/CANDY CORN-S/M-S          its sample
K57Y4W663-NITSCHKE-66-B-KALE GREEN/GOLD-M/L   a personalised jersey
SWATCH59C2JW001-BLACK/CHOCOLATE ALE MARL      a hanging swatch
```

A swatch counts towards the wholesale channel — it is how a colour is
sold into the book before there is a garment to ship, and on F27 it is
the only product most colours have. A **sample does not count towards
any channel**: F27's samples carry `Shopify__c = 'Y'` while the
garments beside them carry nothing, and counting them would put the
whole range on the web store a season early.

## Deleting rows from a Matrix Master (21 Dec 2026)

A side task, not part of the import: `delete_matrix_rows.py` takes rows
out of the workbooks themselves, by the label at the end of each row —
IM, IM PRICE, YARN %, ENTER COLOR IN IM, CONSTRUCTION, PRINTED, BOTTOM
TYPE, BOTTOM RIB, DISTRESSED, SLEEVE LENGTH, LENGTH CATEGORY, PLY, YARN,
WEIGHT, GG (MACHINE), SIMILAR STYLE FROM PAST SEASON.

```sh
M="/Users/solitude/Library/CloudStorage/GoogleDrive-web@pt-infashion.com/Shared drives/PTIF SERVER/Collection"
# look first: which rows, per sheet
notebooks/run.sh delete_matrix_rows.py "$M/27 FALL/MATRIX/F27 MATRIX MASTER.xlsx" "$M/27 SPRING/MATRIX/S27 MATRIX MASTER.xlsx"
# then do it: backup, delete, check, save
notebooks/run.sh delete_matrix_rows.py "$M/27 FALL/MATRIX/F27 MATRIX MASTER.xlsx" "$M/27 SPRING/MATRIX/S27 MATRIX MASTER.xlsx" --apply
```

Microsoft Excel does the deleting, driven by AppleScript, because
openpyxl throws the photographs away when it saves. Each master is
first copied beside itself as `<name> BACK UP <dd-mm-yyyy> <hhmm>.xlsx`;
copying that back is the undo. The script's docstring says how a row is
chosen and what is checked before the master is replaced.

These are the rows `read_matrix.py` reads construction, printed, bottom,
distressed, sleeve length, length category, ply, yarn, weight, gauge and
the similar past style from, so a
master run through this no longer gives the importer those attributes.
