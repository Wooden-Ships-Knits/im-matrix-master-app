"""Listing a photo folder, from the bucket or from the uploads volume."""
from types import SimpleNamespace

from app import photos
from app.settings import settings


def test_names_from_the_volume(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "gcs_bucket", "")
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path))
    (tmp_path / "s27" / "colours").mkdir(parents=True)
    (tmp_path / "s27" / "colours" / "beach-v-cotton_khaki.jpg").write_bytes(b"x")
    (tmp_path / "s27" / "main.jpg").write_bytes(b"x")
    assert photos.names("s27/colours/") == ["s27/colours/beach-v-cotton_khaki.jpg"]
    assert photos.names("f99/colours") == []


def test_names_from_the_bucket(monkeypatch):
    seen = {}

    class Bucket:
        def list_blobs(self, prefix):
            seen["prefix"] = prefix
            return [SimpleNamespace(name="uploads/s27/colours/beach-v-cotton_khaki.jpg"),
                    SimpleNamespace(name="uploads/s27/colours/old/beach-v-cotton_red.jpg")]

    monkeypatch.setattr(settings, "gcs_bucket", "ptif-pdm-photos")
    monkeypatch.setattr(photos, "_bucket", lambda: Bucket())
    assert photos.names("s27/colours") == ["s27/colours/beach-v-cotton_khaki.jpg"]
    assert seen["prefix"] == "uploads/s27/colours/"
