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


def test_a_sandbox_answering_for_production_is_refused(monkeypatch):
    for key in PROD:
        monkeypatch.setenv(key, "x")

    class Sandbox:
        def __init__(self, **kw):
            pass

        def query(self, soql):
            return {"records": [{"Id": "00D", "Name": "Wooden Ships Sandbox", "IsSandbox": True}]}

    monkeypatch.setattr(S, "Salesforce", Sandbox)
    with pytest.raises(S.TargetError, match="is sandbox"):
        S.connect("production")


def test_default_target_reads_the_environment(monkeypatch):
    monkeypatch.setenv("IM2SF_TARGET", "production")
    assert S.default_target() == "production"
    monkeypatch.setenv("IM2SF_TARGET", "elsewhere")
    with pytest.raises(S.TargetError):
        S.default_target()
    monkeypatch.delenv("IM2SF_TARGET")
    assert S.default_target() == "sandbox"
