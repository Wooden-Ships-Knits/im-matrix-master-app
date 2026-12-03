"""Tests for the Salesforce login guard (no network)."""
import pytest

import im2sf.salesforce as S


def test_production_without_credentials_is_refused_before_any_login(monkeypatch, tmp_path):
    """Removing the production lines from .env switches production off (double protection, 16 Nov 2026)."""
    monkeypatch.setattr(S, "PROJECT_DIR", tmp_path)   # an empty folder: no .env to load
    for key in ("SALESFORCE_USERNAME", "SALESFORCE_PASSWORD", "SALESFORCE_SECURITY_TOKEN"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(S, "Salesforce", lambda **kw: pytest.fail("must not try to log in"))
    with pytest.raises(S.TargetError, match="production"):
        S.connect("production")
