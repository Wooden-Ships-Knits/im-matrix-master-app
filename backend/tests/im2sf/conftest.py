import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))   # the test modules import each other (test_batch, test_im2sf_build)


def pytest_configure(config):
    config.addinivalue_line("markers", "slow: reads the real F26 IM (about 15 s)")
    config.addinivalue_line("markers", "hold: runs with the upload hold in place (IM2SF_UPLOADS_ENABLED unset)")


@pytest.fixture(autouse=True)
def fake_orgs_only(monkeypatch, request):
    """Every test talks to fakes: a real Salesforce login fails the test. Uploads are allowed against the fakes,
    unless the test is marked `hold`."""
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
