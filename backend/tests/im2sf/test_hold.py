"""The upload hold (spec §6, layer 3): with IM2SF_UPLOADS_ENABLED off, nothing can write to Salesforce;
dry-runs still work."""
import pytest

from im2sf import hold
from im2sf.pricebooks import MISSING, ensure_pricebooks
from im2sf.upload import UploadLog, send, upload
from test_upload import BOOKS, SEASON, FakeSF, templates

pytestmark = pytest.mark.hold


def test_off_unless_set(monkeypatch):
    assert hold.uploads_enabled() is False
    for value in ("true", "1", "yes", "on", "TRUE"):
        monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", value)
        assert hold.uploads_enabled() is True
    monkeypatch.setenv("IM2SF_UPLOADS_ENABLED", "false")
    assert hold.uploads_enabled() is False


def test_dry_run_still_plans_everything():
    sf = FakeSF()
    log = upload(sf, SEASON, templates(), BOOKS, apply=False)
    assert sf.writes == [] and len(log.rows) == 5


def test_apply_is_refused_before_anything_is_sent():
    sf = FakeSF()
    with pytest.raises(hold.UploadsDisabled, match="switched off"):
        upload(sf, SEASON, templates(), BOOKS, apply=True)
    assert sf.writes == []


def test_send_refuses_on_its_own():
    sf = FakeSF()
    with pytest.raises(hold.UploadsDisabled):
        send(sf, "Product2", "insert", [("C", "K", {"Name": "X"}, "")], "step1", UploadLog(apply=True))
    assert sf.writes == []


class Books:
    """An org with only the standard pricebook; records every create."""
    def __init__(self):
        self.created = []

    def query_all(self, soql):
        return {"records": [{"Id": SEASON.pricebooks["standard_id"], "Name": "Standard Price Book",
                             "IsActive": True, "IsStandard": True}]}

    @property
    def Pricebook2(self):
        books = self
        return type("P", (), {"create": staticmethod(
            lambda rec: books.created.append(rec) or {"success": True, "id": "01s"})})()


def test_missing_pricebooks_are_not_created():
    sf = Books()
    with pytest.raises(hold.UploadsDisabled):
        ensure_pricebooks(sf, SEASON, apply=True)
    assert sf.created == []
    assert all(r["status"] == MISSING for r in ensure_pricebooks(sf, SEASON, apply=False).rows[1:])
