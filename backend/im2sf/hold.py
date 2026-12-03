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
