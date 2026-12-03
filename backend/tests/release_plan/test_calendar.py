"""The Marketing Calendar client, against answers shaped like marketing-calendar.md."""
import io
import json
import urllib.error
from datetime import date

import pytest

from app.release_plan import calendar
from app.settings import settings

BODY = {"generated_at": "2026-12-03T02:15:00Z", "date_time_zone": "America/New_York",
        "items": [
            {"id": "18342", "type": "blast", "unit": "retail", "channel": "email",
             "date": "2027-01-09", "end_date": None, "name": "V DAY BLAST", "collections": ["VDAY"],
             "tentative": True, "cancelled": False, "updated_at": "2026-11-30T08:41:12Z"},
            {"id": "18339", "type": "release", "unit": "retail", "channel": None,
             "date": "2027-01-09", "end_date": None,
             "name": "V DAY RELEASE / REPEATS AMERICANA RELEASE",
             "collections": ["VDAY", "AMERICANA"], "tentative": False, "cancelled": False,
             "updated_at": "2026-11-25T11:06:14Z"},
            {"id": "x", "type": "release", "date": "not a date"}]}


class Answer(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def test_only_release_and_sale_items_with_a_date():
    sale = {"id": "18401", "type": "sale", "date": "2027-02-20", "name": "SAS"}
    body = {**BODY, "items": BODY["items"] + [sale]}
    assert [i["id"] for i in calendar.releases(body)] == ["18339", "18401"]


def test_a_body_that_is_not_a_plan():
    with pytest.raises(calendar.CalendarError):
        calendar.releases({"error": {"code": "unauthorized"}})


def test_unset_url_is_not_configured(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "")
    assert not calendar.configured()
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com")
    assert calendar.configured()


def test_release_items_sends_the_token_and_range(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com/")
    monkeypatch.setattr(settings, "marketing_calendar_token", "tok")
    seen = {}

    def fake(req, timeout):
        seen["url"], seen["auth"] = req.full_url, req.get_header("Authorization")
        return Answer(json.dumps(BODY).encode())

    monkeypatch.setattr(calendar.urllib.request, "urlopen", fake)
    items = calendar.release_items(date(2027, 1, 2), date(2027, 6, 13))
    assert [i["id"] for i in items] == ["18339"]
    assert seen["url"] == "https://cal.example.com/api/v1/blast-plan?from=2027-01-02&to=2027-06-13"
    assert seen["auth"] == "Bearer tok"


def test_an_error_answer_becomes_a_calendar_error(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com")

    def fake(req, timeout):
        raise urllib.error.HTTPError(
            req.full_url, 401, "Unauthorized", {},
            io.BytesIO(b'{"error": {"code": "unauthorized", "message": "A valid token is required."}}'))

    monkeypatch.setattr(calendar.urllib.request, "urlopen", fake)
    with pytest.raises(calendar.CalendarError, match="answered 401: unauthorized"):
        calendar.release_items(date(2027, 1, 2), date(2027, 6, 13))


def test_no_answer_becomes_a_calendar_error(monkeypatch):
    monkeypatch.setattr(settings, "marketing_calendar_url", "https://cal.example.com")

    def fake(req, timeout):
        raise urllib.error.URLError("timed out")

    monkeypatch.setattr(calendar.urllib.request, "urlopen", fake)
    with pytest.raises(calendar.CalendarError, match="did not answer"):
        calendar.release_items(date(2027, 1, 2), date(2027, 6, 13))


@pytest.mark.parametrize("configured", [
    "https://cal.example.com",
    "https://cal.example.com/",
    "https://cal.example.com/api/v1/blast-plan",
    "https://cal.example.com/api/v1/blast-plan/",
])
def test_the_url_may_be_the_site_or_the_endpoint(monkeypatch, configured):
    monkeypatch.setattr(settings, "marketing_calendar_url", configured)
    assert calendar.endpoint() == "https://cal.example.com/api/v1/blast-plan"


def test_the_season_sheets_come_from_settings(monkeypatch):
    monkeypatch.setattr(settings, "release_plan_sheets", " s27:abc , F27:def ,junk, :x")
    assert settings.release_plan_sheet_map == {"S27": "abc", "F27": "def"}
