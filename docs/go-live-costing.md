# Go-live: Pricing Matrix, Costing, Margins, Spec & Pola on the VM

Rehearsed 2026-12-05 on a copy of the VM's database (pg_dump of reports-vm,
taken read-only) with this branch's code. Every step below ran there, in this
order, and the numbers in §6 are what it produced. Nothing was written to the
VM itself.

## 1. What goes live

The VM runs `feat/dev-environment` at `10e17f6` (v1.3a). This branch adds, on
top of it:

| commit | what |
|---|---|
| `2c02313` | Pricing Matrix (migration 0034_matrix_pricing). **Never reached the VM.** |
| `f3e0e3d` | Costing from IM MASTER, Costing input card (0038, 0039_costing) |
| `deee26f` | Margins board, Wholesale and Retail views |
| `4b19fcb` | Spec & Pola menu (0040_spec_sheets) |
| this prep | 0041_costing_reference; loaders fill every row of a same-name style |

No dependency, Dockerfile or compose changes since `10e17f6`. The merge into
`feat/dev-environment` is clean (checked 2026-12-05).

## 2. The key: how IM rows find a style

**Season + style name.** Not ids: the VM's ids are not the laptop's. The name
is compared upper-cased, with runs of spaces collapsed and `’` read as `'`;
the style's SY name is tried only when no style has that name. Anything else
(a missing space, a different word) is a different style, and the IM's row
is listed as "not in the app" and not created.

So a rename on either side breaks the link until both say the same thing.
Fix the name, re-run the loader: it fills blanks and is safe to repeat.

On the VM one garment can be listed under several collections (FALL and SALE,
ESSENTIALS and LUXE), one style row each, one product behind them: 107 extra
rows across S25–F27. The IM has one row for the garment, so the loaders now
give it to every row of that name (load_costing.py, backfill_pricing.py).
Rows of one name can still end up with different margins: each row keeps its
own channel, and SY ONLY has no wholesale margin.

## 3. What the VM lacks that costing needs

Found in the rehearsal; 0041 adds them where missing, and is a no-op on a
database that has them:

- **sizes**: the VM has only S/M (sort order 0). Without X/S, M/L, X/L the
  loader skips three of every four weights.
- **operations**: none of the fifteen seed_s27.py writes (CEK_POLA, LINK,
  QC_*, FINISHING, STEAM, …). Without them every operation's minutes are
  skipped ("unknown operation") and there are no standard minutes.

Do **not** run seed_s27.py on the VM: it also makes S27 the current season
and overwrites S27's rates.

## 4. The IM is the ground truth (decided 2026-12-05)

Every value the IM has is used as it is; the VM's own value gives way. In
practice:

- `load_costing.py` always runs with `--prefer-im`. Checked on the laptop's
  copy: a `--prefer-im` dry run there finds nothing to change (every column
  "same"), i.e. the app holds exactly what the IM says.
- The VM's S/M weights from MATRIX MASTER are replaced by the IM's finished
  weight on 142 styles, 36 by more than 0.02 kg; the line sheet will show the
  IM's number. List: `sm_weight_vm_vs_im.csv`.
- The four prices have one reader: load_costing.py's, which takes the column
  the season's margin uses (F25's "+ $2 surcharge" one) and the price most of
  a style's rows carry, leaving out +1 ladders. backfill_pricing.py now only
  fills a price where the app has none, so running it again cannot undo the
  costing load. It still writes FAF / FAH and NO X/L from the IM.
- What the IM leaves empty stays empty or is estimated (estimate_costing.py),
  marked as an estimate everywhere. Filling the IM and re-running the loader
  replaces the estimate.
- Channel is not in the IM (blank on every style), so it stays MATRIX MASTER's.

Where the IM itself is odd (one style with two prices, size grading off,
error cells, text in number cells, numbers typed over formulas …) it is
listed, not corrected: `IM_data_janggal_2026-12-05.xlsx`, next to the CSVs.

## 5. Still to decide before go-live

1. **IM styles with no VM style of that name**: 112 (93 of them costed).
   List: `im_styles_not_on_vm.csv`, sorted into
   - 2 same style, spelled differently: FLAG ROLLNECK COTTON vs FLAG ROLL
     NECK COTTON (S25, S27). Fix one side.
   - 3 IM rows named with a size (REMY CREW COTTON- S/M …), a sheet slip.
   - 54 with a similar name on the VM, mostly different styles (LOVE vs
     LOBSTER). Look, don't assume.
   - 53 not on the VM at all (not in MATRIX MASTER: Blue Phase, NFL crews,
     custom jerseys …). Nothing to do unless they should be.

Already decided, for the record: F25 wholesale takes the "+ $2 surcharge"
column (2026-12-04), so 205 VM rows move, e.g. 64 → 66.

The CSVs and the workbook are in `backend/import/golive-2026-12-05/`
(gitignored).

## 6. What the rehearsal produced

Per style at S/M, after every step:

| season | styles | costed | all real | uses estimates | WHLS margin | retail margin |
|---|---|---|---|---|---|---|
| S25 | 322 | 320 | 214 | 106 | 236 | 313 |
| F25 | 310 | 310 | 229 | 81 | 240 | 303 |
| S26 | 294 | 292 | 237 | 55 | 244 | 277 |
| F26 | 316 | 316 | 280 | 36 | 255 | 310 |
| S27 | 223 | 223 | 209 | 14 | 182 | 223 |
| F27 | 207 | 207 | 206 | 1 | 207 | 207 |

S28 (2 styles) has no IM and stays empty. A WHLS margin is missing mostly on
SY ONLY styles, which have none by design. S26 has 9 styles with no retail
price that no pattern fills (AUDREY / CARA / DANA CREW CHUNKY …).

App = Excel (check_costing.py): S25 92.6%, F25 88.2%, S26 93.6%, F26 92.7%,
S27 98.0%, F27 96.7% of comparable rows, the same as on the laptop. The rest
are the sheet's own slips (rates from another workbook, numbers typed over
formulas, sizes that disagree), listed on the Data checks page.

## 7. Steps

How the VM runs it (checked 2026-12-05): checkout
`/home/ai_automation/im-matrix-master-app`, API `127.0.0.1:8180`.

- **backend** is built from `docker-compose.yml` alone: the code is baked
  into the image, so `git pull` does not change it; it needs a rebuild.
  APP_DEV=true comes from `.env`.
- **web** is the dev overlay's Vite with `./frontend` bind-mounted, so the
  frontend changes the moment `git pull` lands.
- `.env` is `root:ai-automation 640` and ai_automation is not in that group,
  so `docker compose` needs `sudo` (passwordless there). `docker exec` and
  `docker cp` work without it.
- `/app/import` is the named volume `imports`; `backend/import/` on the host
  is root's and not mounted into the backend.

**0. Fresh IM files.** The bundle `backend/import/im_costing-20261204/` was
extracted from the workbooks copied on 2026-12-04 (S27 from the 9 Nov copy).
If a workbook changed since, copy it to the repo root and re-extract on the
laptop: `/usr/bin/python3 backend/scripts/extract_im_costing.py --all`.

**1. Back up the VM database** (on the VM):

```
docker exec im-matrix-master-app-db-1 sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > ~/pdm_before_costing_$(date +%F).dump
```

**2. Merge and deploy.** PR `feat/dika/specs` → `feat/dev-environment`, then
on the VM:

```
git pull origin feat/dev-environment
sudo docker compose up -d --build --no-deps backend
```

Same file the backend runs from now; `--no-deps` leaves db (created from both files) and web alone. The
frontend is already on the new code from the pull; its new pages answer 404
until the backend is back, a minute or so. The backend runs `alembic upgrade head` when it starts (0034_matrix_pricing,
0038–0041). Check: `docker exec im-matrix-master-app-db-1 psql -U im_master -d im_master -tAc "select version_num from alembic_version"`
→ `0041_costing_reference`.

**3. Pricing Matrix** — FAF / FAH, NO X/L, and prices where none yet (from the laptop, which has the workbooks, through a
tunnel; the VM's team password, read from the container rather than typed):

```
ssh -N -L 18180:127.0.0.1:8180 reports-vm &
export IM_MASTER_API=http://localhost:18180
export APP_PASSWORD="$(ssh reports-vm docker exec im-matrix-master-app-backend-1 printenv APP_PASSWORD)"
/usr/bin/python3 backend/scripts/backfill_pricing.py --all --dry-run
/usr/bin/python3 backend/scripts/backfill_pricing.py --all
```

Rehearsal (before prices became fill-only, so a little higher than now):
S25 312 rows updated, F25 263, S26 255, F26 311, S27 214, F27 207.

**4. Stage the IM extract.** Copy the bundle into the backend's `/app/import`
volume, then stage it:

```
scp -r backend/import/im_costing-20261204 reports-vm:~/
ssh reports-vm 'docker cp ~/im_costing-20261204 im-matrix-master-app-backend-1:/app/import/ && rm -r ~/im_costing-20261204'
for s in S25 F25 S26 F26 S27 F27; do
  docker exec im-matrix-master-app-backend-1 python scripts/stage_import.py \
    /app/import/im_costing-20261204 --source im_costing_$s
done
```

**5. Load costing**, dry run first and read it (differences listed per
column, with examples):

```
B=im-matrix-master-app-backend-1
ALL="--season S25 --season F25 --season S26 --season F26 --season S27 --season F27"
docker exec $B python scripts/load_costing.py $ALL --prefer-im
docker exec $B python scripts/load_costing.py $ALL --prefer-im --write
```

There must be no `unknown operation` in the dry run; if there is, 0041 did
not run. Without `--prefer-im` the VM's own values stay where they differ
(§4).

**6. Estimate the gaps**:

```
docker exec $B python scripts/estimate_costing.py          # backtest + plan
docker exec $B python scripts/estimate_costing.py --write
```

Rehearsal: 6,117 estimates, 217 review items.

**7. Check**: `docker exec $B python scripts/check_costing.py`, the
percentages should match §6. Then open Pricing Matrix, Costing, Margins
(Wholesale and Retail) and Spec & Pola for a season or two.

## 8. Rollback

0039 has no automatic downgrade. Restore the step 1 dump into the database,
put the checkout back on `10e17f6`, then `sudo docker compose up -d --build --no-deps
backend`.
