"""Season files come from IM2SF_SEASONS_DIR when it is set (PDM keeps them in backend/seasons)."""
import json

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
