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
