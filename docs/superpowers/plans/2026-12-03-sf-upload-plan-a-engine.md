# Salesforce upload in PDM — Plan A: the im2sf engine inside PDM's backend

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the UPLOADS FALL `im2sf` engine and its season files into PDM's backend, reading its settings from PDM's environment, with the upload hold and the two engine fixes, and its test suite green inside the backend container.

**Architecture:** Spec `docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md` §4.1, §6, §10, §11. The engine is copied as a package (`backend/im2sf/`) next to `backend/app/`; only salesforce.py, season.py, upload.py and pricebooks.py change, plus a new `hold.py`. No PDM router, table or screen yet (Plans B–D). Release 1 is split: A engine, B staff sign-in (dropped 2026-12-04, spec D3), C jobs + worker + `/api/sf`, D Browse UI.

**Tech Stack:** Python 3.11 (backend image), pandas 2.2.2, numpy 2.3.2, openpyxl 3.1.5, simple-salesforce 1.12.10, pytest, Docker Compose (dev).

**Rules for every task**
- Local only: branch `feat/sf-upload`, commits stay local, **no push**.
- **No Salesforce writes** (memory: no-salesforce-upload-yet). Tests use fakes; a test that logs in for real must fail.
- Source of the copy: `/Users/webadmin/Dzawil/UPLOADS FALL/IM_to_Salesforce` working tree (HEAD `0dc7e27` + its uncommitted changes), referred to as `UF`. UF itself is never modified.
- Commands run from `/Users/webadmin/Dzawil/im-matrix-master-app`. Tests run in the backend container:
  `docker compose exec -T backend python -m pytest tests/im2sf -q`

---

### Task 0: Branch from the upstream baseline

- [ ] **Step 1:** `git fetch origin && git switch -c feat/sf-upload origin/feat/dev-environment`
  Expected: `Switched to a new branch 'feat/sf-upload'`; `git log -1 --format=%h` prints `c6d808b`. The untracked
  `backend/scripts/backfill_bom_sf.py` and `docs/superpowers/` come along untouched.
- [ ] **Step 2:** `docker compose exec -T backend python -c "import app.main"` → no output, exit 0 (uvicorn
  `--reload` picks up c6d808b).

### Task 1: Copy the engine, its seasons and its dependencies

**Files:** Create `backend/im2sf/*.py` (copied), `backend/seasons/F27.json`, `backend/seasons/F27-SWATCH.json`,
`backend/im2sf/SOURCE.md`, `backend/requirements-dev.txt`, `backend/pytest.ini`; Modify `backend/requirements.txt`.

- [ ] **Step 1: Copy**
```bash
UF="/Users/webadmin/Dzawil/UPLOADS FALL/IM_to_Salesforce"
mkdir -p backend/im2sf backend/seasons backend/tests/im2sf/fixtures
cp "$UF"/im2sf/{__init__,__main__,batch,build,edits,pricebooks,reader,salesforce,samples,season,templates,upload,validation}.py backend/im2sf/
cp "$UF"/seasons/F27.json "$UF"/seasons/F27-SWATCH.json backend/seasons/
cp "$UF"/tests/{conftest,test_batch,test_build,test_edits,test_pricebooks,test_salesforce,test_upload}.py backend/tests/im2sf/
cp "$UF"/tests/fixtures/F26.json backend/tests/im2sf/fixtures/
```
- [ ] **Step 2: Record where it came from** — `backend/im2sf/SOURCE.md`:
```markdown
# Where this engine came from

Copied on 2026-12-03 from UPLOADS FALL (`IM_to_Salesforce`, branch `f27-reps-sample-swatch-prod`, HEAD `0dc7e27`
plus its uncommitted working tree: the chosen-product uploads and `status_produk.json` that production already
used). Spec: docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md.

Changed here, on purpose: salesforce.py (credentials from IM2SF_SF_*), season.py (IM2SF_SEASONS_DIR),
hold.py (new: the upload hold), upload.py and pricebooks.py (the hold; picklist case; numbers that do not fit a
field). Everything else is byte-identical to the source, so a build here equals a build there.
```
- [ ] **Step 3: Dependencies** — append to `backend/requirements.txt`, and change the simple-salesforce pin to 1.12.10:
```text
# The IM-to-Salesforce engine (backend/im2sf): the versions it was tested and run with in UPLOADS FALL
pandas==2.2.2
numpy==2.3.2
openpyxl==3.1.5
```
`backend/requirements-dev.txt`:
```text
-r requirements.txt
pytest==8.4.2
```
`backend/pytest.ini`:
```ini
[pytest]
testpaths = tests
markers =
    slow: reads the real F26 IM (about 15 s)
```
- [ ] **Step 4: Rebuild and install** —
  `docker compose build backend && docker compose up -d backend && docker compose exec -T backend pip install -q pytest==8.4.2`
  then `docker compose exec -T backend python -c "import im2sf.build, im2sf.batch; print('ok')"` → `ok`.
  (salesforce.py still imports dotenv until Task 3; `im2sf.batch` does not import it.)
- [ ] **Step 5: Commit** — `git add backend/im2sf backend/seasons backend/tests/im2sf backend/requirements*.txt backend/pytest.ini && git commit -m "feat(im2sf): copy the UPLOADS FALL engine, seasons and tests into the backend"`

### Task 2: Seasons from `IM2SF_SEASONS_DIR`

**Files:** Modify `backend/im2sf/season.py:12`; Test `backend/tests/im2sf/test_season_dir.py`.

- [ ] **Step 1: Failing test**
```python
"""Season files come from IM2SF_SEASONS_DIR when it is set (PDM keeps them in backend/seasons)."""
import json
import importlib

import im2sf.season as S


def test_seasons_dir_follows_the_environment(monkeypatch, tmp_path):
    src = json.loads((S.SEASONS_DIR / "F27.json").read_text(encoding="utf-8"))
    (tmp_path / "F27.json").write_text(json.dumps(src), encoding="utf-8")
    monkeypatch.setenv("IM2SF_SEASONS_DIR", str(tmp_path))
    assert S.seasons_dir() == tmp_path
    assert S.load_season("F27").path == tmp_path / "F27.json"


def test_default_is_the_folder_next_to_the_package(monkeypatch):
    monkeypatch.delenv("IM2SF_SEASONS_DIR", raising=False)
    assert S.seasons_dir().name == "seasons" and (S.seasons_dir() / "F27.json").is_file()
```
- [ ] **Step 2:** run → FAIL (`seasons_dir` not defined).
- [ ] **Step 3: Implement** — in `season.py` replace line 12 and the lookup at line 88:
```python
import os
...
SEASONS_DIR = Path(__file__).resolve().parent.parent / "seasons"


def seasons_dir():
    """Where the season files are: IM2SF_SEASONS_DIR, else backend/seasons next to this package."""
    return Path(os.environ["IM2SF_SEASONS_DIR"]) if os.environ.get("IM2SF_SEASONS_DIR") else SEASONS_DIR
```
and in `load_season`: `path = seasons_dir() / f"{name_or_path}.json"`.
- [ ] **Step 4:** run → PASS. **Step 5:** commit `feat(im2sf): season files from IM2SF_SEASONS_DIR`.

### Task 3: Salesforce credentials from `IM2SF_SF_*`

**Files:** Replace `backend/im2sf/salesforce.py`; Modify `backend/tests/im2sf/test_salesforce.py`, `backend/tests/im2sf/test_batch.py` (the dotenv test).

- [ ] **Step 1: Tests** — `test_salesforce.py` becomes:
```python
"""The Salesforce login guard (no network)."""
import pytest

import im2sf.salesforce as S

PROD = ("IM2SF_SF_USERNAME", "IM2SF_SF_PASSWORD", "IM2SF_SF_SECURITY_TOKEN")


def test_production_without_credentials_is_refused_before_any_login(monkeypatch):
    for key in PROD:
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(S, "Salesforce", lambda **kw: pytest.fail("must not try to log in"))
    with pytest.raises(S.TargetError, match="production"):
        S.connect("production")


def test_pdm_read_only_keys_are_never_used(monkeypatch):
    for key in PROD:
        monkeypatch.delenv(key, raising=False)
    for key in ("SALESFORCE_USERNAME", "SALESFORCE_PASSWORD", "SALESFORCE_SECURITY_TOKEN"):
        monkeypatch.setenv(key, "pdm-sales-fetch")
    monkeypatch.setattr(S, "Salesforce", lambda **kw: pytest.fail("used PDM's SALESFORCE_* keys"))
    with pytest.raises(S.TargetError):
        S.connect("production")


def test_production_logs_in_with_the_im2sf_keys_and_checks_the_org(monkeypatch):
    for key in PROD:
        monkeypatch.setenv(key, key.lower())
    seen = {}

    class Org:
        def __init__(self, **kw):
            seen.update(kw)

        def query(self, soql):
            return {"records": [{"Id": "00D", "Name": "Wooden Ships", "IsSandbox": False}]}

    monkeypatch.setattr(S, "Salesforce", Org)
    sf, org = S.connect("production")
    assert seen == {"username": "im2sf_sf_username", "password": "im2sf_sf_password",
                    "security_token": "im2sf_sf_security_token", "domain": S.PROD_DOMAIN}
    assert org["IsSandbox"] is False


def test_default_target_reads_the_environment(monkeypatch):
    monkeypatch.setenv("IM2SF_TARGET", "production")
    assert S.default_target() == "production"
    monkeypatch.setenv("IM2SF_TARGET", "elsewhere")
    with pytest.raises(S.TargetError):
        S.default_target()
    monkeypatch.delenv("IM2SF_TARGET")
    assert S.default_target() == "sandbox"
```
In `test_batch.py`, replace `test_default_target_follows_dotenv` (and remove its `PROJECT_DIR` monkeypatch) with:
```python
def test_default_target_follows_the_environment(monkeypatch):
    monkeypatch.setenv("IM2SF_TARGET", "production")
    assert S.default_target() == "production"
```
- [ ] **Step 2:** run `tests/im2sf/test_salesforce.py` → FAIL (dotenv import / old keys).
- [ ] **Step 3: Implement** — `backend/im2sf/salesforce.py`:
```python
"""Salesforce connection for the upload stage.

Credentials come from the environment (PDM's .env) and are never printed. They are not PDM's read-only
SALESFORCE_* keys, so turning on the sales fetch can never turn on uploads:
    IM2SF_SF_USERNAME / IM2SF_SF_PASSWORD / IM2SF_SF_SECURITY_TOKEN                   (production)
    IM2SF_SF_SANDBOX_USERNAME / _PASSWORD / _SECURITY_TOKEN, IM2SF_SF_SANDBOX_DOMAIN  (sandbox; domain default "test")
Logging in writes nothing; writing is guarded separately (hold.py).
"""
import os

from simple_salesforce import Salesforce

PROD_DOMAIN = "wooden-ships.my"
TARGETS = ("sandbox", "production")
PROD_KEYS = ("IM2SF_SF_USERNAME", "IM2SF_SF_PASSWORD", "IM2SF_SF_SECURITY_TOKEN")
SANDBOX_KEYS = ("IM2SF_SF_SANDBOX_USERNAME", "IM2SF_SF_SANDBOX_PASSWORD")


class TargetError(Exception):
    pass


def _require(keys, target):
    missing = [k for k in keys if not os.environ.get(k)]
    if missing:
        raise TargetError(f"No {target} login: {', '.join(missing)} not set")


def connect(target):
    """Log in to ``target`` and refuse to continue if the org is not what was asked for."""
    if target == "production":
        _require(PROD_KEYS, "production")
        sf = Salesforce(username=os.environ["IM2SF_SF_USERNAME"], password=os.environ["IM2SF_SF_PASSWORD"],
                        security_token=os.environ["IM2SF_SF_SECURITY_TOKEN"], domain=PROD_DOMAIN)
    elif target == "sandbox":
        _require(SANDBOX_KEYS, "sandbox")
        sf = Salesforce(username=os.environ["IM2SF_SF_SANDBOX_USERNAME"],
                        password=os.environ["IM2SF_SF_SANDBOX_PASSWORD"],
                        security_token=os.environ.get("IM2SF_SF_SANDBOX_SECURITY_TOKEN", ""),
                        domain=os.environ.get("IM2SF_SF_SANDBOX_DOMAIN", "test"))
    else:
        raise TargetError(f"Unknown target: {target} (choose {' / '.join(TARGETS)})")

    org = sf.query("SELECT Id, Name, IsSandbox FROM Organization")["records"][0]
    if org["IsSandbox"] != (target == "sandbox"):
        kind = "sandbox" if org["IsSandbox"] else "production"
        raise TargetError(f"Asked for {target}, but org {org['Name']} ({org['Id']}) is {kind}. Stopped.")
    return sf, org


def default_target():
    """IM2SF_TARGET, read on every call; sandbox when unset."""
    target = os.environ.get("IM2SF_TARGET") or "sandbox"
    if target not in TARGETS:
        raise TargetError(f"Unknown IM2SF_TARGET: {target} (choose {' / '.join(TARGETS)})")
    return target
```
- [ ] **Step 4:** run `tests/im2sf/test_salesforce.py tests/im2sf/test_batch.py -k "target or connect"` → PASS.
- [ ] **Step 5:** commit `feat(im2sf): Salesforce logins from IM2SF_SF_*, never PDM's read-only keys`.

### Task 4: The upload hold

**Files:** Create `backend/im2sf/hold.py`, `backend/tests/im2sf/test_hold.py`; Modify `backend/im2sf/upload.py`
(`send`, `upload`), `backend/im2sf/pricebooks.py` (`ensure_pricebooks`), `backend/tests/im2sf/conftest.py`.

- [ ] **Step 1: conftest** — existing tests write to *fake* orgs with `apply=True`; they run with the hold lifted,
and no test may ever log in for real:
```python
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))   # test modules import each other (test_batch, test_build)


def pytest_configure(config):
    config.addinivalue_line("markers", "slow: reads the real F26 IM (about 15 s)")
    config.addinivalue_line("markers", "hold: runs with the upload hold in place (IM2SF_UPLOADS_ENABLED unset)")


@pytest.fixture(autouse=True)
def fake_orgs_only(monkeypatch, request):
    """Every test talks to fakes: a real login fails the test. Uploads are allowed against the fakes unless the
    test is marked `hold`."""
    import simple_salesforce
    import im2sf.salesforce as S

    def refuse(*a, **kw):
        pytest.fail("a test tried to log in to the real Salesforce")
    monkeypatch.setattr(simple_salesforce, "Salesforce", refuse)
    monkeypatch.setattr(S, "Salesforce", refuse)
    if request.node.get_closest_marker("hold"):
        monkeypatch.delenv("IM2SF_UPLOADS_ENABLED", raising=False)
    else:
        monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "true")
```
(`test_salesforce.py` tests that patch `S.Salesforce` themselves still work: their own monkeypatch runs after.)
- [ ] **Step 2: Failing tests** — `test_hold.py`:
```python
"""The upload hold (spec §6, layer 3): with IM2SF_UPLOADS_ENABLED off, nothing can write to Salesforce;
dry-runs still work."""
import pytest

from im2sf import hold
from im2sf.pricebooks import ensure_pricebooks, MISSING
from im2sf.upload import upload
from test_upload import BOOKS, SEASON, FakeSF, templates

pytestmark = pytest.mark.hold


def test_off_unless_set(monkeypatch):
    assert hold.uploads_enabled() is False
    for value in ("true", "1", "yes", "on", "TRUE"):
        monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", value)
        assert hold.uploads_enabled() is True
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "false")
    assert hold.uploads_enabled() is False


def test_dry_run_still_plans_everything():
    sf = FakeSF()
    log = upload(sf, SEASON, templates(), BOOKS, apply=False)
    assert sf.writes == [] and len(log.rows) == 5


def test_apply_is_refused_before_anything_is_sent():
    sf = FakeSF()
    with pytest.raises(hold.UploadsDisabled, match="switched off"):
        upload(sf, SEASON, templates(), BOOKS, apply=True)
    assert sf.writes == []


def test_send_refuses_on_its_own():
    from im2sf.upload import UploadLog, send
    sf = FakeSF()
    with pytest.raises(hold.UploadsDisabled):
        send(sf, "Product2", "insert", [("C", "K", {"Name": "X"}, "")], "step1", UploadLog(apply=True))
    assert sf.writes == []


class Books:
    def __init__(self):
        self.created = []

    def query_all(self, soql):
        return {"records": [{"Id": SEASON.pricebooks["standard_id"], "Name": "Standard Price Book",
                             "IsActive": True, "IsStandard": True}]}

    @property
    def Pricebook2(self):
        books = self
        return type("P", (), {"create": staticmethod(lambda rec: books.created.append(rec) or {"success": True, "id": "01s"})})()


def test_missing_pricebooks_are_not_created():
    sf = Books()
    with pytest.raises(hold.UploadsDisabled):
        ensure_pricebooks(sf, SEASON, apply=True)
    assert sf.created == []
    assert all(r["status"] == MISSING for r in ensure_pricebooks(sf, SEASON, apply=False).rows[1:])
```
- [ ] **Step 3:** run `tests/im2sf/test_hold.py` → FAIL (`im2sf.hold` missing).
- [ ] **Step 4: Implement** — `backend/im2sf/hold.py`:
```python
"""The upload hold (PDM spec §6, layer 3): the last line before anything is written to Salesforce.

Off unless IM2SF_UPLOADS_ENABLED is true, read on every call. The API and the worker check it too; this layer
holds even if they are wrong. Logging in and reading (dry-runs) are not affected.
"""
import os


class UploadsDisabled(Exception):
    pass


def uploads_enabled():
    return os.environ.get("IM2SF_UPLOADS_ENABLED", "").strip().lower() in ("1", "true", "yes", "on")


def check_uploads_enabled():
    if not uploads_enabled():
        raise UploadsDisabled("Uploads to Salesforce are switched off (IM2SF_UPLOADS_ENABLED is not true)")
```
In `upload.py`: `from .hold import check_uploads_enabled`; in `send()` just before
`method = "POST" if op == "insert" else "PATCH"` add `check_uploads_enabled()`; as the first line of `upload()`
add `if apply: check_uploads_enabled()`. In `pricebooks.py`: `from .hold import check_uploads_enabled` and at the
start of `ensure_pricebooks` add `if apply: check_uploads_enabled()`.
- [ ] **Step 5:** run `tests/im2sf/test_hold.py tests/im2sf/test_upload.py tests/im2sf/test_pricebooks.py` → PASS.
- [ ] **Step 6:** commit `feat(im2sf): the upload hold — no Salesforce write unless IM2SF_UPLOADS_ENABLED`.

### Task 5: Picklist values as Salesforce spells them (fix 1)

**Files:** Modify `backend/im2sf/upload.py` (`Fields.data`); Test `backend/tests/im2sf/test_upload_fixes.py`.

- [ ] **Step 1: Failing test** (`test_upload_fixes.py`):
```python
"""Spec §10: picklist case, and numbers that do not fit their field."""
from im2sf.upload import APD_OBJECT, upload
from test_upload import BOOKS, DESCRIBE, SEASON, FakeSF, existing_tables, f, templates


def picklist(name, values):
    return dict(f(name, "picklist"), picklistValues=[{"value": v, "active": True} for v in values])


def test_a_picklist_value_in_another_case_is_not_an_update():
    # Salesforce keeps 'Machine Knit'; the IM writes 'MACHINE KNIT'. Every re-run PATCHed ~3,000 APD records.
    describe = {**DESCRIBE, APD_OBJECT: DESCRIBE[APD_OBJECT] + [picklist("Construction__c", ["Machine Knit", "Hand Knit"])]}
    t = templates()
    t["ESSENTIALS"]["step4"]["CONSTRUCTION__C"] = "MACHINE KNIT"
    tables = existing_tables()
    tables[APD_OBJECT][0]["Construction__c"] = "Machine Knit"
    log = upload(FakeSF(tables, describe=describe), SEASON, t, BOOKS, apply=False)
    assert ("4 Additional Product Info", "sama") in [(r["STEP"], r["AKSI"]) for r in log.rows]


def test_a_new_record_gets_the_picklist_spelling():
    describe = {**DESCRIBE, APD_OBJECT: DESCRIBE[APD_OBJECT] + [picklist("Construction__c", ["Machine Knit"])]}
    t = templates()
    t["ESSENTIALS"]["step4"]["CONSTRUCTION__C"] = "MACHINE KNIT"
    sf = FakeSF(describe=describe)
    upload(sf, SEASON, t, BOOKS, apply=True)
    assert [w[2]["Construction__c"] for w in sf.writes if w[1] == APD_OBJECT] == ["Machine Knit"]
```
(If `STEP4_COLUMNS` lacks `CONSTRUCTION__C`, the test sets it on the frame directly as above; `Fields` reads any
column the frame has that the object describes.)
- [ ] **Step 2:** run → FAIL (action is `akan update`).
- [ ] **Step 3: Implement** — in `Fields.data`, before the number branch:
```python
            if isinstance(v, str) and f["type"] in ("picklist", "multipicklist") and f.get("picklistValues"):
                spelled = {p["value"].lower(): p["value"] for p in f["picklistValues"] if p.get("active", True)}
                parts = [spelled.get(p.strip().lower(), p.strip()) for p in v.split(";")]
                v = ";".join(parts) if f["type"] == "multipicklist" else parts[0] if len(parts) == 1 else v
```
- [ ] **Step 4:** run → PASS (+ `tests/im2sf/test_upload.py`). **Step 5:** commit `fix(im2sf): picklist values sent as Salesforce spells them`.

### Task 6: Numbers that do not fit their field are skipped, not failed (fix 2)

**Files:** Modify `backend/im2sf/upload.py` (`Fields`, the three `planned.append` sites); Test `test_upload_fixes.py`.

- [ ] **Step 1: Failing test** (append):
```python
def test_a_number_too_big_for_its_field_is_skipped_in_the_dry_run():
    # The sandbox trial lost 24 APD rows: Packing Volume 1.34855248686517E10 does not fit Number(16, 2).
    describe = {**DESCRIBE, APD_OBJECT: DESCRIBE[APD_OBJECT] + [dict(f("Packing_Volume__c", "double", 2), precision=16)]}
    t = templates()
    t["ESSENTIALS"]["step4"]["PACKING_VOLUME__C"] = 1.34855248686517e10 * 1e6
    sf = FakeSF(describe=describe)
    log = upload(sf, SEASON, t, BOOKS, apply=False)
    step4 = [r["AKSI"] for r in log.rows if r["STEP"].startswith("4")]
    assert len(step4) == 1 and step4[0].startswith("dilewati (angka di luar batas field")
    assert "Packing_Volume__c" in step4[0]


def test_a_number_that_fits_is_sent():
    describe = {**DESCRIBE, APD_OBJECT: DESCRIBE[APD_OBJECT] + [dict(f("Packing_Volume__c", "double", 2), precision=16)]}
    t = templates()
    t["ESSENTIALS"]["step4"]["PACKING_VOLUME__C"] = 1.34855248686517e10
    log = upload(FakeSF(describe=describe), SEASON, t, BOOKS, apply=False)
    assert [r["AKSI"] for r in log.rows if r["STEP"].startswith("4")] == ["akan insert"]
```
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement** — add to `Fields`:
```python
    def too_big(self, row):
        """'Api=value (max n digits before the point)' for each number that cannot fit its field (precision minus
        scale digits before the decimal point, or digits for an integer field); describe without precision: no check."""
        out = []
        for col, api in self.columns:
            v, f = py(row[col]), self.meta[api]
            if not is_number(v):
                continue
            if f["type"] in ("double", "currency", "percent") and f.get("precision"):
                room = f["precision"] - (f.get("scale") or 0)
            elif f["type"] == "int" and f.get("digits"):
                room = f["digits"]
            else:
                continue
            if abs(round(v, f.get("scale") or 0)) >= 10 ** room:
                out.append(f"{api}={v} (max {room} digits before the point)")
        return out
```
and at each of the three planning sites (`upload_products` before `planned.append(...)`, `upload_prices` in the
`else:` branch before `found = ...`, `upload_details` in the `else:` branch):
```python
        bad = fields.too_big(row)
        if bad:
            log.add(step, collection, key, f"dilewati (angka di luar batas field: {'; '.join(bad)})")
            continue
```
(in `upload_products` the step is `"step1"`; in `upload_details` `"step4"`; in `upload_prices` use the loop's `step`;
in `upload_prices` and `upload_details` restructure the `else:` as `elif bad := fields.too_big(row): log.add(...)`
followed by `else:` so the loop still continues to the next row.)
- [ ] **Step 4:** run → PASS, plus the whole `tests/im2sf/test_upload.py`. **Step 5:** commit `fix(im2sf): skip and report numbers that do not fit their Salesforce field`.

### Task 7: The whole ported suite green

- [ ] **Step 1:** `docker compose exec -T backend python -m pytest tests/im2sf -q`
  Expected: all pass; the F26 regression and the template-folder tests are reported as skipped.
- [ ] **Step 2:** fix only what the move broke (paths that assumed the UF project root, e.g. `PROJECT / "ex"`):
  such tests must skip, not fail, when their file is absent. Commit `test(im2sf): the ported suite runs in the backend container`.

### Task 8: Parity with the UPLOADS FALL build

**Files:** Create `backend/tests/im2sf/test_parity.py`.

- [ ] **Step 1: Test** (skipped unless the UF batch is mounted):
```python
"""Spec §11: the same IM, built here, gives exactly the templates UPLOADS FALL built (batch 2026-11-23_155233).
Run with the batch mounted at /parity:
  docker compose run --rm -v "<UF>/Output/F27/2026-11-23_155233:/parity:ro" backend python -m pytest tests/im2sf/test_parity.py
"""
from pathlib import Path

import pandas as pd
import pytest

from im2sf.build import build

BATCH = Path("/parity")
pytestmark = pytest.mark.skipif(not (BATCH / "templates.pkl").exists(), reason="UF batch not mounted at /parity")


def test_same_im_same_templates(tmp_path):
    im = next(BATCH.glob("input - *.xlsx"))
    result = build(BATCH / "F27.json", im, output_root=tmp_path, samples_path=BATCH / "daftar_sample.json")
    theirs = pd.read_pickle(BATCH / "templates.pkl")
    assert sorted(result.templates) == sorted(theirs)
    for collection, steps in theirs.items():
        for step, frame in steps.items():
            pd.testing.assert_frame_equal(result.templates[collection][step], frame, check_dtype=True)
```
- [ ] **Step 2:** run it with the mount (command in the docstring) → PASS. **Step 3:** commit `test(im2sf): parity with the UPLOADS FALL build of the F27 IM`.

### Task 9: Document the settings

**Files:** Modify `.env.example`.

- [ ] **Step 1:** append:
```bash
# ── IM → Salesforce upload (backend/im2sf; spec docs/superpowers/specs/2026-12-02-sf-upload-in-pdm-design.md) ──
# Uploads stay OFF until someone decides otherwise. Dry-runs (read only) work without it.
IM2SF_UPLOADS_ENABLED=false
# sandbox | production — where batches dry-run (and, once enabled, upload)
IM2SF_TARGET=production
# Never the SALESFORCE_* keys above: those are PDM's read-only sales fetch.
IM2SF_SF_USERNAME=
IM2SF_SF_PASSWORD=
IM2SF_SF_SECURITY_TOKEN=
IM2SF_SF_SANDBOX_USERNAME=
IM2SF_SF_SANDBOX_PASSWORD=
IM2SF_SF_SANDBOX_SECURITY_TOKEN=
IM2SF_SF_SANDBOX_DOMAIN=test
```
- [ ] **Step 2:** commit `docs(env): IM→Salesforce settings, uploads off`.
