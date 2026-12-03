"""Salesforce connection for the upload stage.

Credentials come from .env and are never printed:
    SALESFORCE_USERNAME / SALESFORCE_PASSWORD / SALESFORCE_SECURITY_TOKEN   (production)
    SF_SANDBOX_USERNAME / SF_SANDBOX_PASSWORD / SF_SANDBOX_SECURITY_TOKEN   (sandbox)
    SF_SANDBOX_DOMAIN   optional, default "test"
"""
import os
from pathlib import Path

from dotenv import dotenv_values, load_dotenv
from simple_salesforce import Salesforce

PROJECT_DIR = Path(__file__).resolve().parent.parent
PROD_DOMAIN = "wooden-ships.my"
TARGETS = ("sandbox", "production")
PROD_KEYS = ("SALESFORCE_USERNAME", "SALESFORCE_PASSWORD", "SALESFORCE_SECURITY_TOKEN")


class TargetError(Exception):
    pass


def connect(target):
    """Log in to ``target`` and refuse to continue if the org is not what was asked for."""
    load_dotenv(PROJECT_DIR / ".env")
    if target == "production":
        # No production login in .env = production switched off (keep only the sandbox lines on test machines).
        missing = [k for k in PROD_KEYS if not os.environ.get(k)]
        if missing:
            raise TargetError(f"Upload ke production dimatikan: {', '.join(missing)} tidak ada di .env")
        sf = Salesforce(
            username=os.environ["SALESFORCE_USERNAME"],
            password=os.environ["SALESFORCE_PASSWORD"],
            security_token=os.environ["SALESFORCE_SECURITY_TOKEN"],
            domain=PROD_DOMAIN,
        )
    elif target == "sandbox":
        sf = Salesforce(
            username=os.environ["SF_SANDBOX_USERNAME"],
            password=os.environ["SF_SANDBOX_PASSWORD"],
            security_token=os.environ.get("SF_SANDBOX_SECURITY_TOKEN", ""),
            domain=os.environ.get("SF_SANDBOX_DOMAIN", "test"),
        )
    else:
        raise TargetError(f"Target tidak dikenal: {target} (pilih {' / '.join(TARGETS)})")

    org = sf.query("SELECT Id, Name, IsSandbox FROM Organization")["records"][0]
    if org["IsSandbox"] != (target == "sandbox"):
        kind = "sandbox" if org["IsSandbox"] else "production"
        raise TargetError(f"Diminta {target}, tapi org {org['Name']} ({org['Id']}) adalah {kind}. Berhenti.")
    return sf, org


def default_target():
    """Target set on the machine (IM2SF_TARGET in .env): sandbox during the trial, then production.

    .env is read on every call, so a running dashboard follows an edit without a restart
    (load_dotenv would not override a variable that is already set).
    """
    target = dotenv_values(PROJECT_DIR / ".env").get("IM2SF_TARGET") or os.environ.get("IM2SF_TARGET") or "sandbox"
    if target not in TARGETS:
        raise TargetError(f"IM2SF_TARGET tidak dikenal: {target} (pilih {' / '.join(TARGETS)})")
    return target
