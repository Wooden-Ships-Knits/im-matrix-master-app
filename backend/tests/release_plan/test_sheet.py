"""Reading the sheet, without the network: Google's answers are recorded."""
import pytest

from app.release_plan import sheet
from app.settings import settings

EMAIL, PROJECT = "pdm-photos@ppic-tools.iam.gserviceaccount.com", "ppic-tools"


def test_a_disabled_api_says_where_to_enable_it():
    body = {"error": {"code": 403, "status": "PERMISSION_DENIED",
                      "message": "Google Sheets API has not been used in project 123 before or it is disabled.",
                      "details": [{"reason": "SERVICE_DISABLED"}]}}
    assert sheet.explain(403, body, EMAIL, PROJECT) == "Enable the Google Sheets API in project ppic-tools"


def test_a_refusal_says_who_to_share_with():
    body = {"error": {"code": 403, "message": "The caller does not have permission",
                      "status": "PERMISSION_DENIED"}}
    assert sheet.explain(403, body, EMAIL, PROJECT) == f"The sheet is not shared with {EMAIL}"
    assert sheet.explain(404, {}, EMAIL, PROJECT) == f"The sheet is not shared with {EMAIL}"


def test_anything_else_is_passed_on():
    assert sheet.explain(500, {"error": {"message": "Internal error"}}, EMAIL, PROJECT) \
        == "Google Sheets answered 500: Internal error"


def test_the_key_falls_back_to_the_photos_key(monkeypatch):
    monkeypatch.setattr(settings, "release_plan_credentials", "")
    monkeypatch.setattr(settings, "gcs_credentials", "/app/credentials/pdm-photos.json")
    assert sheet.key_path() == "/app/credentials/pdm-photos.json"
    monkeypatch.setattr(settings, "release_plan_credentials", "/app/credentials/other.json")
    assert sheet.key_path() == "/app/credentials/other.json"


def test_no_key_is_503(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "release_plan_credentials", str(tmp_path / "missing.json"))
    with pytest.raises(sheet.SheetError) as err:
        sheet.read("abc")
    assert err.value.status == 503
    assert str(err.value) == "Release plan credentials are not set up"


class Resp:
    def __init__(self, status, body):
        self.status_code, self._body = status, body

    def json(self):
        return self._body


class Session:
    def __init__(self, *answers):
        self.answers, self.urls = list(answers), []

    def get(self, url, params=None, timeout=None):
        self.urls.append(url)
        return self.answers.pop(0)


def test_read_returns_a_snapshot(monkeypatch):
    meta = {"properties": {"title": "S27 RELEASE PLAN"},
            "sheets": [{"properties": {"sheetId": 1683751118, "title": "INDEX"}},
                       {"properties": {"sheetId": 910823523, "title": "TBD-ESS NEW"}}]}
    index = {"range": "INDEX!A1:E1000", "majorDimension": "ROWS",
             "values": [["STYLE", "RELEASE 1"], ["ALI SLOUCHY TOP COTTON", "TBD-ESS NEW"]]}
    s = Session(Resp(200, meta), Resp(200, index))
    monkeypatch.setattr(sheet, "_account", lambda: (s, EMAIL, PROJECT))
    assert sheet.read("abc") == {
        "title": "S27 RELEASE PLAN",
        "tabs": [{"gid": 1683751118, "title": "INDEX"}, {"gid": 910823523, "title": "TBD-ESS NEW"}],
        "index": index["values"]}
    assert s.urls[1].endswith("/abc/values/INDEX%21A1%3AE")


def test_read_explains_a_refusal(monkeypatch):
    s = Session(Resp(403, {"error": {"message": "The caller does not have permission"}}))
    monkeypatch.setattr(sheet, "_account", lambda: (s, EMAIL, PROJECT))
    with pytest.raises(sheet.SheetError) as err:
        sheet.read("abc")
    assert err.value.status == 502
    assert str(err.value) == f"The sheet is not shared with {EMAIL}"
