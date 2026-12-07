"""Fixtures for the Salesforce upload's jobs, worker and API (spec §11).

Nothing here may reach Salesforce or PDM's own data:
- a real Salesforce login fails the test; batches are made and dry-run against the engine tests' fake org;
- the jobs live in a scratch schema (im2sf_test) made from migrations 0038 and 0039's own statements, so the real
  im2sf_jobs is never read or written, and a worker under test can never pick up a real job;
- the batch store and the season files are in the test's tmp_path;
- uploads are switched off (IM2SF_UPLOADS_ENABLED unset) unless a test switches them on.
"""
import importlib.util
import sys
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace

import psycopg
import pytest
from psycopg_pool import ConnectionPool

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "im2sf"))   # the engine tests' helpers

from im2sf import batch as B  # noqa: E402
from im2sf import salesforce as S  # noqa: E402
from test_batch import BatchSF  # noqa: E402
from test_im2sf_build import sample_list, sample_rows, season_file, write_im  # noqa: E402

from app import db  # noqa: E402
from app.settings import settings  # noqa: E402

SCHEMA = "im2sf_test"
MIGRATIONS = Path(__file__).resolve().parents[2] / "migrations" / "versions"
# im2sf_jobs as the database has it: 0038 made it, 0039 widened its CHECKs for the reps samples.
JOBS_MIGRATIONS = ("0038_im2sf_jobs", "0039_im2sf_sample_part")


@pytest.fixture(scope="session")
def jobs_pool():
    """A pool on PDM's database whose search_path is the scratch schema, holding only im2sf_jobs."""
    statements = []
    for name in JOBS_MIGRATIONS:
        spec = importlib.util.spec_from_file_location(f"migration_{name}", MIGRATIONS / f"{name}.py")
        migration = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(migration)
        statements += migration.STATEMENTS
    with psycopg.connect(**settings.conninfo, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")
        conn.execute(f"CREATE SCHEMA {SCHEMA}")
        conn.execute(f"SET search_path TO {SCHEMA}")
        for statement in statements:
            conn.execute(statement)
    pool = ConnectionPool(kwargs={**settings.conninfo, "options": f"-c search_path={SCHEMA}"},
                          min_size=1, max_size=4, open=True)
    yield pool
    pool.close()
    with psycopg.connect(**settings.conninfo, autocommit=True) as conn:
        conn.execute(f"DROP SCHEMA IF EXISTS {SCHEMA} CASCADE")


@pytest.fixture(autouse=True)
def scratch_jobs(jobs_pool, monkeypatch):
    """Every test here runs on the scratch jobs table, emptied."""
    monkeypatch.setattr(db, "pool", jobs_pool)
    with jobs_pool.connection() as conn:
        conn.execute("TRUNCATE im2sf_jobs RESTART IDENTITY")


@pytest.fixture(autouse=True)
def no_real_salesforce(monkeypatch):
    """A real Salesforce login fails the test, and uploads are off unless a test switches them on."""
    import simple_salesforce

    def refuse(*a, **kw):
        pytest.fail("a test tried to log in to the real Salesforce")
    monkeypatch.setattr(simple_salesforce, "Salesforce", refuse)
    monkeypatch.setattr(S, "Salesforce", refuse)
    monkeypatch.delenv("IM2SF_UPLOADS_ENABLED", raising=False)


@pytest.fixture
def store(tmp_path, monkeypatch):
    """Season F27 (the engine tests' synthetic season, under F27's name) in a scratch seasons folder, an empty batch
    store, the synthetic IM, and the fake org as the Salesforce the worker logs in to."""
    seasons = tmp_path / "seasons"
    seasons.mkdir()
    season_file(seasons).rename(seasons / "F27.json")
    monkeypatch.setenv("IM2SF_SEASONS_DIR", str(seasons))
    monkeypatch.setenv("IM2SF_TARGET", "sandbox")
    monkeypatch.setattr(settings, "im2sf_data_dir", str(tmp_path / "data"))
    monkeypatch.setattr(B, "LOCK_WAIT", 0.1)
    sf = BatchSF()

    def connect(target):
        return sf, {"Name": "Test", "Id": "00D"}
    monkeypatch.setattr(S, "connect", connect)
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    return SimpleNamespace(sf=sf, connect=connect, im=im, root=tmp_path / "data" / "F27", tmp=tmp_path)


@pytest.fixture
def make_batch(store):
    """make_batch(minute, im=None): a batch made as the worker makes one (the engine's create_batch), dated
    2 Jan 2026 10:<minute> so that a batch the worker makes later is always newer."""
    def make(minute=0, im=None):
        return B.create_batch("F27", "sandbox", store.connect, input_path=im or store.im,
                              output_root=settings.im2sf_data_dir, now=datetime(2026, 1, 2, 10, minute),
                              created_by="operator")
    return make


@pytest.fixture
def samples(store):
    """samples(colours): the season's reps sample list in the batch store, where the sample_list job puts it
    (default: one sample, BOO CREW CHUNKY BLACK, in FALL SAMPLE). Batches made after it have reps samples."""
    def write(colours=(("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"]),)):
        store.root.mkdir(parents=True, exist_ok=True)
        return sample_list(store.root, list(colours), "daftar_sample.json")
    return write


def bearer(role):
    from app import auth
    return {"Authorization": f"Bearer {auth.issue(role)['token']}"}


@pytest.fixture
def operator():
    """PDM's API as an operator. No lifespan: the pool is the scratch one, already open."""
    from fastapi.testclient import TestClient

    from app import auth
    from app.main import app
    return TestClient(app, headers=bearer(auth.OPERATOR))


@pytest.fixture
def guest():
    from fastapi.testclient import TestClient

    from app import auth
    from app.main import app
    return TestClient(app, headers=bearer(auth.GUEST))
