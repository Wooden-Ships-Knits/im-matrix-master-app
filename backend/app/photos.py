"""Where a style photo is kept, and how a browser gets at it.

Two stores, one address. A photo is always `/uploads/<name>` to the
database, the API and the React client; this module decides what that
path means:

- **a bucket**, when `GCS_BUCKET` is set. The file lives in Cloud
  Storage and `/uploads/<name>` answers with a redirect to a signed
  link, so the browser fetches the bytes from Google rather than
  through the VM.
- **the uploads volume**, when it is not. Unchanged behaviour, and
  what a developer gets without any credentials at all.

Keeping the stored path the same in both is the whole point: there is
no migration to run, no column to rewrite, and switching a machine
between the two is one line in its .env.

WHY SIGNED AND NOT PUBLIC
The app is behind a password. A public bucket is not: next season's
garment photos would be one guessed URL away from anyone, and this is
a company whose range is the product. A signed link is good for an
hour (SIGNED_FOR), which is long enough to read a sheet of 300 cards
and short enough that a copied URL is not a key to the archive.

THE SIGNING IDENTITY
Signing needs a private key, not just permission to read: a service
account's own JSON, pointed at by `GCS_CREDENTIALS`. The compute
identity a VM runs as cannot sign a URL by itself without being given
the token-creator role over its own account, which is more moving
parts than a key file this app already has a gitignored home for
(`credentials/`).
"""
from datetime import timedelta
from functools import lru_cache
from pathlib import Path

from .settings import settings

# How long a link lives. Long enough to read a sheet; short enough that
# one copied out of a browser's network tab stops working the same day.
SIGNED_FOR = timedelta(hours=1)

# Everything lands under one prefix, so the archive of workbook
# originals can share the bucket without the two ever being confused.
PREFIX = "uploads"


def on_gcs() -> bool:
    """Is this machine keeping photos in the bucket?"""
    return bool(settings.gcs_bucket)


@lru_cache(maxsize=1)
def _bucket():
    """The bucket, made once. Imported lazily so a machine with no
    bucket configured does not need the library installed at all."""
    from google.cloud import storage  # noqa: PLC0415

    client = (storage.Client.from_service_account_json(settings.gcs_credentials)
              if settings.gcs_credentials else storage.Client())
    return client.bucket(settings.gcs_bucket)


def put(name: str, data: bytes, content_type: str = "image/jpeg") -> None:
    """Store one photo under its name, wherever photos go here."""
    if on_gcs():
        _bucket().blob(f"{PREFIX}/{name}").upload_from_string(
            data, content_type=content_type)
        return
    # parents of the FILE, not just the folder: a name can carry a
    # path — "s27/colours/maui-v_khaki.jpg" — and on a bucket machine
    # that is just a longer key, so it has to be a real folder here.
    out = Path(settings.upload_dir) / name
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)


def get(name: str) -> bytes | None:
    """One photo's own bytes, or None when there is no such file."""
    if on_gcs():
        blob = _bucket().blob(f"{PREFIX}/{name}")
        return blob.download_as_bytes() if blob.exists() else None
    root = Path(settings.upload_dir).resolve()
    path = (root / name).resolve()
    return path.read_bytes() if path.is_relative_to(root) and path.is_file() else None


def names(folder: str) -> list[str]:
    """Every photo directly under a folder — 's27/colours/' — as the names
    /uploads/<name> serves. From the bucket when there is one, otherwise
    from the uploads volume; an absent folder is an empty list.

    The release plan reads its colour photos this way: they are named for
    the style and colour (release_plan/view.py), not recorded in the
    database.
    """
    folder = folder.strip("/") + "/"
    if on_gcs():
        return [b.name.removeprefix(f"{PREFIX}/")
                for b in _bucket().list_blobs(prefix=f"{PREFIX}/{folder}")
                if "/" not in b.name.removeprefix(f"{PREFIX}/{folder}")]
    path = Path(settings.upload_dir) / folder
    if not path.is_dir():
        return []
    return sorted(folder + p.name for p in path.iterdir() if p.is_file())


def link(name: str) -> str | None:
    """A URL the browser can fetch this photo from, or None on disk.

    None means "not in the bucket" — the caller serves the file
    itself, which is what the local stack does.
    """
    if not on_gcs():
        return None
    return _bucket().blob(f"{PREFIX}/{name}").generate_signed_url(
        version="v4", expiration=SIGNED_FOR, method="GET")
