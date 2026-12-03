"""Tests for review batches (fake Salesforce, synthetic IM)."""
import fcntl
import json
import logging
import os
import shutil
import threading
import time
from datetime import datetime
from pathlib import Path

import pandas as pd
import pytest

from im2sf import batch as B
from im2sf import salesforce as S
from im2sf.__main__ import main
from im2sf.edits import EditError, index_products
from im2sf.upload import UploadLog
from test_build import label, product, sample_rows, season_file, status, write_im
from test_upload import FakeSF

STANDARD_BOOK = {"Id": "01s90000000I8B4AAK", "Name": "Standard Price Book", "IsActive": True, "IsStandard": True}


class BatchSF(FakeSF):
    """FakeSF that also knows Pricebook2 (lookup + create)."""

    def __init__(self, tables=None, **kw):
        super().__init__({"Pricebook2": [dict(STANDARD_BOOK)], **(tables or {})}, **kw)

    @property
    def Pricebook2(self):
        sf = self

        class Books:
            @staticmethod
            def create(data):
                sf.counter += 1
                new = {"Id": f"01sNEW{sf.counter}", "IsStandard": False, **data}
                sf.tables["Pricebook2"].append(new)
                sf.writes.append(("POST", "Pricebook2", data))
                return {"success": True, "id": new["Id"]}

        return Books()


@pytest.fixture(autouse=True)
def short_lock_wait(monkeypatch):
    """Tests that hold upload.lock on purpose expect a refusal; do not make each wait the real second."""
    monkeypatch.setattr(B, "LOCK_WAIT", 0.1)


@pytest.fixture(autouse=True)
def no_real_salesforce(monkeypatch):
    """The commands import salesforce.connect when they run; a test that forgets to fake it fails instead of logging in."""
    monkeypatch.setattr(S, "connect", lambda target: pytest.fail("test tried to connect to the real Salesforce"))


@pytest.fixture
def env(tmp_path):
    im = tmp_path / "F27 IM.xlsx"
    write_im(im, sample_rows())
    sf = BatchSF()
    return {"tmp": tmp_path, "im": im, "season": season_file(tmp_path), "sf": sf,
            "connect": lambda target: (sf, {"Name": "Test", "Id": "00D"}),
            "out": tmp_path / "out", "inbox": tmp_path / "Input"}


def make(env, minute=0, im=None, connect=None):
    return B.create_batch(env["season"], "sandbox", connect or env["connect"], input_path=im or env["im"],
                          output_root=env["out"], now=datetime(2026, 11, 12, 10, minute))


def assert_unlocked(batch_dir):
    """The create lock is free again (the lock file itself stays)."""
    with open(Path(batch_dir).parent / "create.lock", "a+") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)


def changed_rows():
    """The sample IM with one price changed, so the file content differs."""
    rows = sample_rows()
    rows[0] = {**rows[0], "WHLS LINE PRICE - USA": 99}
    return rows


def test_clean_im_gives_a_batch_ready_for_review_without_writing(env):
    d = make(env)
    meta = B.read_meta(d)
    assert meta["status"] == B.SIAP and meta["target"] == "sandbox" and meta["blocking"] == []
    assert meta["dry_run"]["insert"] == sum(len(s["step1"]) for s in B.load_templates(d).values())
    assert meta["dry_run"]["pricebooks_to_create"] == 3   # F27 Wholesale, F27 - Essentials, F27 - Fall
    assert (d / "dryrun_upload_log.xlsx").exists() and (d / "templates.pkl").exists()
    assert len(meta["input_sha256"]) == 64 and meta["input_file"].startswith("input - ")
    assert env["sf"].writes == []
    assert_unlocked(d)


def test_berat_finding_holds_the_batch(env):
    rows = sample_rows()
    rows.insert(1, product("ALIANA CARDI COTTON", "X/S", None, number=105))   # colour row without colour
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    meta = B.read_meta(make(env, im=bad))
    assert meta["status"] == B.DITAHAN and "KOLOM_WAJIB_KOSONG" in meta["blocking"]


def test_dry_run_failure_holds_the_batch_with_the_error(env):
    def broken(target):
        raise RuntimeError("login gagal")
    d = make(env, connect=broken)
    meta = B.read_meta(d)
    assert meta["status"] == B.DITAHAN and "login gagal" in meta["error"]
    assert "Traceback" in (d / "dryrun_error.txt").read_text(encoding="utf-8")
    assert (d / "templates.pkl").exists()
    assert_unlocked(d)


def test_missing_credential_error_names_the_key(env):
    def broken(target):
        raise KeyError("SF_SANDBOX_USERNAME")
    meta = B.read_meta(make(env, connect=broken))
    assert "KeyError('SF_SANDBOX_USERNAME')" in meta["error"]


def test_inactive_pricebook_holds_the_batch(env):
    old = {"Id": "01sOLD", "Name": "F27 Wholesale", "IsActive": False, "IsStandard": False}
    sf = BatchSF({"Pricebook2": [dict(STANDARD_BOOK), old]})
    meta = B.read_meta(make(env, connect=lambda target: (sf, {})))
    assert meta["status"] == B.DITAHAN and "PRICEBOOK" in meta["blocking"] and "F27 Wholesale" in meta["error"]
    assert sf.writes == []


def test_dry_run_uses_the_season_copy_inside_the_batch(env, monkeypatch):
    seen, real = [], B.ensure_pricebooks

    def spy(sf, season, apply=False):
        seen.append(season.path)
        return real(sf, season, apply)
    monkeypatch.setattr(B, "ensure_pricebooks", spy)
    d = make(env)
    assert seen == [d / env["season"].name]


def test_only_the_newest_open_batch_counts_older_ones_are_stale(env):
    old, new = make(env, 0), make(env, 5)
    listed = B.list_batches(new.parent)
    assert [b["id"] for b in listed] == [new.name, old.name]
    assert [b["status"] for b in listed] == [B.SIAP, B.USANG]
    assert B.latest_batch(new.parent) == new and B.batch_status(old) == B.USANG


def test_new_input_is_detected_by_content(env):
    root = env["out"] / "F27"
    env["inbox"].mkdir()
    assert not B.is_new_input(root, env["inbox"])               # nothing in Input/
    (env["inbox"] / "F27 IM.xlsx").write_bytes(env["im"].read_bytes())
    assert B.is_new_input(root, env["inbox"])                   # no batch yet
    make(env)
    assert not B.is_new_input(root, env["inbox"])               # same file as the batch
    write_im(env["inbox"] / "F27 IM.xlsx", changed_rows())
    assert B.is_new_input(root, env["inbox"])                   # same name, different content


def test_create_builds_from_the_newest_input_that_is_new_input_looks_at(env):
    inbox = env["inbox"]
    inbox.mkdir()
    newer, older = inbox / "F27 IM (1).xlsx", inbox / "F27 IM (2).xlsx"
    write_im(newer, changed_rows())
    write_im(older, sample_rows())
    os.utime(older, (1_000_000, 1_000_000))
    os.utime(newer, (2_000_000, 2_000_000))
    d = B.create_batch(env["season"], "sandbox", env["connect"], input_dir=inbox, output_root=env["out"],
                       now=datetime(2026, 11, 12, 10, 0))
    meta = B.read_meta(d)
    assert meta["status"] == B.SIAP
    assert meta["input_file"] == "input - F27 IM (1).xlsx" and meta["input_sha256"] == B.sha256(newer)
    assert not B.is_new_input(d.parent, inbox)                  # the timer does not make another batch


def test_failed_build_is_a_held_batch_that_does_not_look_new_again(env):
    empty = env["tmp"] / "empty"
    empty.mkdir()
    d = B.create_batch(env["season"], "sandbox", env["connect"], input_dir=empty, output_root=env["out"],
                       now=datetime(2026, 11, 12, 10, 0))
    meta = B.read_meta(d)
    assert meta["status"] == B.DITAHAN and "laporan_validasi.xlsx" in meta["error"]
    assert "Input/ harus berisi" in meta["error"] and "INPUT_TIDAK_JELAS" in meta["blocking"]
    assert meta["input_sha256"] is None and meta["input_file"] is None
    assert (d / "templates.pkl").exists() and B.load_templates(d) == {}
    assert not B.is_new_input(d.parent, empty)
    assert env["sf"].writes == []


def test_create_is_refused_while_another_one_runs(env):
    root = env["out"] / "F27"
    root.mkdir(parents=True)
    with open(root / "create.lock", "a+") as held:              # another create holds the lock
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with pytest.raises(B.BatchError, match="sedang dibuat"):
            make(env)
        assert [p.name for p in root.iterdir()] == ["create.lock"]  # no batch folder was made
    assert B.read_meta(make(env))["status"] == B.SIAP            # released: the next create works


def test_a_leftover_lock_file_does_not_block(env):
    root = env["out"] / "F27"
    root.mkdir(parents=True)
    (root / "create.lock").write_text("2026-11-12T09:00:00")    # left by a process that was killed
    assert B.read_meta(make(env))["status"] == B.SIAP


def test_the_reason_a_build_stopped_is_not_cut_off(env):
    rows = sample_rows()
    for size in ("X/S", "S/M", "M/L", "X/L"):                    # four row findings come before the fatal one
        rows.insert(1, product("ALIANA CARDI COTTON", size, None, number=105))
    rows.insert(len(rows) - 2, label("MYSTERY GROUP"))           # a header the season file does not know
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    meta = B.read_meta(make(env, im=bad))
    assert meta["status"] == B.DITAHAN and "HEADER_TIDAK_DIKENAL" in meta["blocking"]
    assert meta["error"].startswith("Header grup 'MYSTERY GROUP'") and "laporan_validasi.xlsx" in meta["error"]


def test_stop_reasons_lead_with_the_last_finding_and_drop_repeats():
    berat = [{"PESAN": m} for m in ("a", "b", "a", "c", "d")]
    assert B.stop_reasons(berat) == ["d", "a", "b"]
    assert B.stop_reasons([]) == []


def test_two_creates_in_the_same_second_each_record_their_own_input(env):
    other = env["tmp"] / "A other.xlsx"
    write_im(other, changed_rows())
    first, second = make(env), make(env, im=other)
    assert first == second                                      # same second, same folder
    meta = B.read_meta(second)
    assert meta["input_file"] == "input - A other.xlsx" and meta["input_sha256"] == B.sha256(other)


def test_default_target_follows_dotenv(monkeypatch, tmp_path):
    monkeypatch.setattr(S, "PROJECT_DIR", tmp_path)
    monkeypatch.delenv("IM2SF_TARGET", raising=False)
    assert S.default_target() == "sandbox"                      # no .env, no variable
    (tmp_path / ".env").write_text("IM2SF_TARGET=production\n")
    assert S.default_target() == "production"
    monkeypatch.setenv("IM2SF_TARGET", "sandbox")               # a long-running process still holds the old value
    assert S.default_target() == "production"                   # the file wins
    (tmp_path / ".env").write_text("IM2SF_TARGET=staging\n")
    with pytest.raises(S.TargetError, match="staging"):
        S.default_target()


def product_keys(d):
    s1 = next(iter(B.load_templates(d).values()))["step1"]
    return [f"{sku} | {family}" for sku, family in zip(s1["SKU__C"], s1["FAMILY"])]


def first_product(d):
    return product_keys(d)[0]


def test_edit_is_stored_with_the_im_value_and_logged(env):
    d = make(env)
    key = first_product(d)
    e = B.save_edit(d, "ppic@pt-infashion.com", "step2", "UnitPrice", key, "65")
    assert (e["field"], e["value"], e["im_value"], e["by"]) == ("price", 65, 70, "ppic@pt-infashion.com")
    assert B.load_edits(d) == [e]
    log = B.read_edit_log(d.parent)
    assert [(x["action"], x["before"], x["after"]) for x in log] == [("simpan", 70, 65)]


def test_saving_the_same_cell_again_replaces_and_saving_the_im_value_removes(env):
    d = make(env)
    key = first_product(d)
    B.save_edit(d, "a@x", "step2", "UnitPrice", key, 65)
    B.save_edit(d, "b@x", "step3", "UnitPrice", key, 66)          # same field "price"
    assert [(e["value"], e["by"]) for e in B.load_edits(d)] == [(66, "b@x")]
    assert B.save_edit(d, "b@x", "step2", "UnitPrice", key, 70) is None   # back to the IM value
    assert B.load_edits(d) == []
    assert [x["action"] for x in B.read_edit_log(d.parent)] == ["kembali ke IM", "simpan", "simpan"]


def test_saving_the_im_value_on_an_untouched_cell_changes_and_logs_nothing(env):
    d = make(env)
    assert B.save_edit(d, "a@x", "step2", "UnitPrice", first_product(d), 70) is None
    assert B.load_edits(d) == [] and B.read_edit_log(d.parent) == []
    assert not (d / "edits.json").exists() and not (d / "edit_log.jsonl").exists()
    # With an edit already stored, a no-op on another cell leaves both files exactly as they were.
    B.save_edit(d, "a@x", "step2", "UnitPrice", first_product(d), 65)
    before = {name: (d / name).read_bytes() for name in ("edits.json", "edit_log.jsonl")}
    color = B.load_templates(d)["ESSENTIALS"]["step4"].iloc[1]["COLOR__C"]
    assert B.save_edit(d, "a@x", "step4", "COLOR__C", product_keys(d)[1], color) is None
    assert {name: (d / name).read_bytes() for name in before} == before


def test_cancel_edit_is_logged(env):
    d = make(env)
    e = B.save_edit(d, "a@x", "step4", "COLOR__C", first_product(d), "JET BLACK")
    B.cancel_edit(d, "c@x", e["id"])
    assert B.load_edits(d) == []
    assert B.read_edit_log(d.parent, user="c@x")[0]["action"] == "batal"


def test_edits_are_refused_for_keys_unknown_products_and_stale_batches(env):
    d = make(env)
    with pytest.raises(EditError):
        B.save_edit(d, "a@x", "step1", "SKU__C", first_product(d), "X")
    with pytest.raises(EditError):
        B.save_edit(d, "a@x", "step2", "UnitPrice", "NOPE | F27 - ESSENTIALS", 60)
    make(env, 5)
    with pytest.raises(B.BatchError):
        B.save_edit(d, "a@x", "step2", "UnitPrice", first_product(d), 60)


def test_a_new_edit_is_checked_together_with_the_other_edits(env):
    d = make(env)
    a, b = product_keys(d)[:2]
    first = B.save_edit(d, "a@x", "step1", "NAME", a, "SHARED NAME")
    with pytest.raises(EditError, match="sudah dipakai"):          # fine alone, a clash with the first edit
        B.save_edit(d, "a@x", "step1", "NAME", b, "SHARED NAME")
    assert B.load_edits(d) == [first]
    assert [x["action"] for x in B.read_edit_log(d.parent)] == ["simpan"]
    # Renaming the first product again replaces its edit, so the name is free for the other one.
    B.save_edit(d, "a@x", "step1", "NAME", a, "OTHER NAME")
    B.save_edit(d, "a@x", "step1", "NAME", b, "SHARED NAME")
    assert sorted(e["value"] for e in B.load_edits(d)) == ["OTHER NAME", "SHARED NAME"]


def test_only_the_newest_batch_can_be_edited_even_when_its_status_is_editable(env):
    a = make(env, 0)
    stored = B.save_edit(a, "a@x", "step2", "UnitPrice", first_product(a), 65)
    B.write_meta(a, {**B.read_meta(a), "status": B.SEBAGIAN})
    assert B.batch_status(a) == B.SEBAGIAN and B.is_latest(a)       # editable while it is the newest
    b = make(env, 5)
    assert B.batch_status(a) == B.SEBAGIAN and not B.is_latest(a) and B.is_latest(b)
    with pytest.raises(B.BatchError, match="terbaru"):
        B.save_edit(a, "a@x", "step2", "UnitPrice", first_product(a), 60)
    with pytest.raises(B.BatchError, match="terbaru"):
        B.cancel_edit(a, "a@x", stored["id"])
    assert B.load_edits(a) == [stored] and len(B.read_edit_log(a.parent)) == 1


@pytest.mark.parametrize("status", [B.SEDANG, B.DIUPLOAD])
def test_a_batch_that_is_uploading_or_uploaded_cannot_be_edited(env, status):
    d = make(env)
    stored = B.save_edit(d, "a@x", "step2", "UnitPrice", first_product(d), 65)
    B.write_meta(d, {**B.read_meta(d), "status": status})
    with pytest.raises(B.BatchError, match=status):
        B.save_edit(d, "a@x", "step2", "UnitPrice", first_product(d), 60)
    with pytest.raises(B.BatchError, match=status):
        B.cancel_edit(d, "a@x", stored["id"])
    assert B.load_edits(d) == [stored]


def test_cancelling_an_unknown_edit_is_refused(env):
    d = make(env)
    with pytest.raises(B.BatchError, match="e9"):
        B.cancel_edit(d, "a@x", "e9")
    assert B.read_edit_log(d.parent) == []


def test_edit_log_filters_and_spans_batches(env):
    d1 = make(env, 0)
    B.save_edit(d1, "a@x", "step2", "UnitPrice", first_product(d1), 65)
    d2 = make(env, 5)
    B.save_edit(d2, "b@x", "step4", "COLOR__C", first_product(d2), "JET BLACK")
    log = B.read_edit_log(d2.parent)
    assert [x["batch"] for x in log] == [d2.name, d1.name]                    # newest first
    assert [x["field"] for x in B.read_edit_log(d2.parent, field="price")] == ["price"]
    assert [x["by"] for x in B.read_edit_log(d2.parent, batch=d1.name)] == ["a@x"]


def test_saves_wait_for_the_batch_lock_and_ids_stay_unique(env):
    d = make(env)
    key, finished, outcome = first_product(d), threading.Event(), []

    def save():
        outcome.append(B.save_edit(d, "a@x", "step2", "UnitPrice", key, 65))
        finished.set()

    writer = threading.Thread(target=save)
    with B.batch_lock(d):
        writer.start()
        assert not finished.wait(0.2)                       # blocked, not failed
        assert B.load_edits(d) == []
    assert finished.wait(5)
    writer.join(5)
    assert [e["by"] for e in outcome] == ["a@x"] and B.load_edits(d) == outcome
    assert B.save_edit(d, "b@x", "step3", "UnitPrice", key, 66)["id"] != outcome[0]["id"]


def test_batch_lock_and_create_lock_keep_their_own_behaviour(env, tmp_path):
    d = make(env)
    with B.batch_lock(d):
        pass
    with B.batch_lock(d):                                    # released again, and the file stays
        assert (d / "batch.lock").exists()
    with B.create_lock(tmp_path / "x" / "create.lock"):
        with pytest.raises(B.BatchError, match="sedang dibuat"):
            with B.create_lock(tmp_path / "x" / "create.lock"):
                pass


def shopify_only_product(d):
    """A product the IM sends to Shopify only: it has no Wholesale price row yet."""
    key = "K59Y2JW012-BLACK-X/S | F27 - FALL"
    assert key in index_products(B.load_templates(d))
    return key


def test_cancelling_a_name_edit_another_edit_depends_on_is_refused(env):
    d = make(env)
    a, b = product_keys(d)[:2]
    a_name = B.load_templates(d)["ESSENTIALS"]["step1"].iloc[0]["NAME"]
    first = B.save_edit(d, "a@x", "step1", "NAME", a, "RENAMED-BLACK-X/S")
    second = B.save_edit(d, "a@x", "step1", "NAME", b, a_name)         # takes the name a just gave up
    stored, logged = (d / "edits.json").read_bytes(), (d / "edit_log.jsonl").read_bytes()
    with pytest.raises(EditError, match="tidak bisa dibatalkan.*sudah dipakai.*batalkan dulu"):
        B.cancel_edit(d, "c@x", first["id"])
    assert ((d / "edits.json").read_bytes(), (d / "edit_log.jsonl").read_bytes()) == (stored, logged)
    B.save_edit(d, "a@x", "step4", "COLOR__C", product_keys(d)[2], "JET BLACK")   # the batch still takes edits
    B.cancel_edit(d, "c@x", second["id"])                                          # the dependent one first ...
    B.cancel_edit(d, "c@x", first["id"])                                           # ... then the original
    assert [e["field"] for e in B.load_edits(d)] == ["step4.COLOR__C"]


def test_cancelling_a_status_edit_that_adds_the_row_another_edit_changes_is_refused(env):
    d = make(env)
    key = shopify_only_product(d)
    with pytest.raises(EditError):                                      # no Wholesale row to edit yet
        B.save_edit(d, "a@x", "step3", "ISACTIVE", key, False, pricebook="F27 Wholesale")
    status = B.save_edit(d, "a@x", "step1", "DESCRIPTION", key, "000+Shopify")   # adds that row at upload
    row = B.save_edit(d, "a@x", "step3", "ISACTIVE", key, False, pricebook="F27 Wholesale")
    with pytest.raises(EditError, match="tidak bisa dibatalkan.*tidak ada.*batalkan dulu"):
        B.cancel_edit(d, "c@x", status["id"])
    assert [e["id"] for e in B.load_edits(d)] == [status["id"], row["id"]]
    assert [x["action"] for x in B.read_edit_log(d.parent)] == ["simpan", "simpan"]
    B.save_edit(d, "a@x", "step4", "COLOR__C", product_keys(d)[0], "JET BLACK")   # the batch still takes edits
    B.cancel_edit(d, "c@x", row["id"])
    B.cancel_edit(d, "c@x", status["id"])
    assert [e["field"] for e in B.load_edits(d)] == ["step4.COLOR__C"]


def test_saving_the_im_value_back_is_refused_when_another_edit_depends_on_the_edit(env):
    d = make(env)
    key = shopify_only_product(d)
    B.save_edit(d, "a@x", "step1", "DESCRIPTION", key, "000+Shopify")
    B.save_edit(d, "a@x", "step3", "ISACTIVE", key, False, pricebook="F27 Wholesale")
    with pytest.raises(EditError):
        B.save_edit(d, "a@x", "step1", "DESCRIPTION", key, "Shopify Only")     # the IM value again
    assert len(B.load_edits(d)) == 2 and len(B.read_edit_log(d.parent)) == 2


def test_every_log_entry_names_its_edit(env):
    d = make(env)
    key = first_product(d)
    e = B.save_edit(d, "a@x", "step2", "UnitPrice", key, 65)
    B.save_edit(d, "a@x", "step2", "UnitPrice", key, 70)                      # back to the IM: removes e
    f = B.save_edit(d, "a@x", "step2", "UnitPrice", key, 66)
    B.cancel_edit(d, "a@x", f["id"])
    assert [(x["action"], x["id"]) for x in B.read_edit_log(d.parent)] == [
        ("batal", f["id"]), ("simpan", f["id"]), ("kembali ke IM", e["id"]), ("simpan", e["id"])]


def test_edit_ids_are_not_reused_after_a_save_lost_its_log_line(env, monkeypatch):
    d = make(env)
    k1, k2, k3 = product_keys(d)[:3]

    def lost(*args, **kwargs):
        raise OSError("disk full")

    with monkeypatch.context() as patched:                              # edits.json written, log line not
        patched.setattr(B, "append_log", lost)
        with pytest.raises(OSError):
            B.save_edit(d, "a@x", "step4", "COLOR__C", k1, "JET BLACK")
    assert [e["id"] for e in B.load_edits(d)] == ["e1"] and B.read_edit_log(d.parent) == []
    second = B.save_edit(d, "a@x", "step4", "COLOR__C", k2, "JET BLACK")
    assert second["id"] == "e2"
    B.cancel_edit(d, "a@x", "e1")                                       # removes only e1
    assert [e["id"] for e in B.load_edits(d)] == ["e2"]
    B.cancel_edit(d, "a@x", "e2")
    assert B.save_edit(d, "a@x", "step4", "COLOR__C", k3, "JET BLACK")["id"] == "e3"   # the log remembers e2


def test_a_malformed_log_line_is_skipped_with_a_warning(env, caplog):
    d = make(env)
    k1, k2 = product_keys(d)[:2]
    B.save_edit(d, "a@x", "step2", "UnitPrice", k1, 65)
    with open(d / "edit_log.jsonl", "a", encoding="utf-8") as fh:
        fh.write("123\n")                                               # valid JSON, not an entry
        fh.write('{"at": "2026-11-12T10:00:00", "by": "a@x", "ac')       # a write cut short, no newline
    with caplog.at_level(logging.WARNING, logger="im2sf.batch"):
        assert [x["action"] for x in B.read_edit_log(d.parent)] == ["simpan"]
    assert caplog.text.count("edit_log.jsonl") == 2
    second = B.save_edit(d, "b@x", "step4", "COLOR__C", k2, "JET BLACK")
    assert second["id"] == "e2"
    assert [(x["by"], x["action"]) for x in B.read_edit_log(d.parent)] == [("b@x", "simpan"), ("a@x", "simpan")]


def test_a_value_with_a_unicode_line_separator_does_not_split_its_log_entry(env):
    d = make(env)
    B.save_edit(d, "a@x", "step4", "COLOR__C", first_product(d), "JET\u2028BLACK")
    assert [(x["action"], x["after"]) for x in B.read_edit_log(d.parent)] == [("simpan", "JET\u2028BLACK")]


def test_edits_on_something_that_is_not_a_batch_are_refused_without_touching_the_disk(env):
    d = make(env)
    for target in (d.parent / "NOPE", d.parent):                        # a missing folder, the season folder
        with pytest.raises(B.BatchError, match="tidak ada"):
            B.save_edit(target, "a@x", "step2", "UnitPrice", first_product(d), 60)
        with pytest.raises(B.BatchError, match="tidak ada"):
            B.cancel_edit(target, "a@x", "e1")
    assert not (d.parent / "NOPE").exists() and not (d.parent / "batch.lock").exists()


def test_the_batch_lock_gives_up_after_its_timeout(env):
    d = make(env)
    with B.batch_lock(d):                                               # not reentrant: a second take waits
        started = time.monotonic()
        with pytest.raises(B.BatchError, match="sedang dipakai"):
            with B.batch_lock(d, timeout=0.2):
                pass
        assert 0.2 <= time.monotonic() - started < 2
    with B.batch_lock(d, timeout=0.2):                                  # free again
        pass


def test_saving_an_edits_own_value_again_changes_nothing(env):
    d = make(env)
    key = first_product(d)
    first = B.save_edit(d, "a@x", "step2", "UnitPrice", key, 65)
    before = {name: (d / name).read_bytes() for name in ("edits.json", "edit_log.jsonl")}
    assert B.save_edit(d, "b@x", "step3", "UnitPrice", key, "65") == first      # same id, same author
    assert {name: (d / name).read_bytes() for name in before} == before
    assert [x["action"] for x in B.read_edit_log(d.parent)] == ["simpan"]


def test_parallel_saves_of_different_cells_all_survive(env):
    d = make(env)
    keys, errors = product_keys(d)[:8], []
    start = threading.Barrier(len(keys))

    def save(i, key):
        try:
            start.wait(5)
            B.save_edit(d, f"u{i}@x", "step4", "COLOR__C", key, f"COLOR {i}")
        except Exception as exc:   # collected so the assertion below shows it
            errors.append(exc)

    threads = [threading.Thread(target=save, args=(i, k)) for i, k in enumerate(keys)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(30)
    assert errors == [] and not any(t.is_alive() for t in threads)
    edits, log = B.load_edits(d), B.read_edit_log(d.parent)
    assert sorted(e["key"] for e in edits) == sorted(keys)
    assert len({e["id"] for e in edits}) == len(keys)
    assert sorted(x["id"] for x in log) == sorted(e["id"] for e in edits)


def assert_upload_unlocked(batch_dir):
    """The season-wide upload lock is free again (the lock file itself stays)."""
    with open(Path(batch_dir).parent / "upload.lock", "a+") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)


def test_upload_sends_the_reviewed_data_with_edits_and_records_who(env):
    d = make(env)
    key = first_product(d)
    B.save_edit(d, "a@x", "step2", "UnitPrice", key, 65)
    meta = B.upload_batch(d, "uploader@x", env["connect"], input_dir=env["inbox"])
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["by"] == "uploader@x"
    assert meta["upload"]["edits"] == 1 and meta["upload"]["failed"] == 0 and meta["upload"]["step"] == "selesai"
    prices = [w[2]["UnitPrice"] for w in env["sf"].writes if w[1] == "PricebookEntry"
              and w[2].get("Product2Id") == env["sf"].tables["Product2"][0]["Id"]]
    assert prices and set(prices) == {65}
    assert sum(w[1] == "Pricebook2" for w in env["sf"].writes) == 3
    assert meta["upload"]["attempt"] == 1 and meta["upload"]["files"] == "upload_1"
    log = pd.read_excel(d / meta["upload"]["files"] / "upload_log.xlsx", sheet_name="Log")
    assert set(log.loc[log["DIEDIT"] == "ya", "KUNCI"].str.split(" \\| ").str[:2].str.join(" | ")) == {key}
    assert (d / "upload_1" / "payload_step1.json").exists() and not list(d.glob("upload_log*.xlsx"))
    assert [r["status"] for r in meta["upload"]["pricebooks"]].count("dibuat") == 3      # what the upload saw and made
    assert [r["status"] for r in meta["pricebooks"]].count("belum ada") == 3             # the dry-run view stays
    with pytest.raises(B.BatchError):
        B.save_edit(d, "a@x", "step2", "UnitPrice", key, 60)                # locked after upload
    assert B.read_meta(d) == meta                                           # what was returned is what is stored
    assert_upload_unlocked(d)


def test_upload_is_refused_for_held_stale_changed_or_newer_input(env):
    rows = sample_rows()
    rows.insert(1, product("ALIANA CARDI COTTON", "X/S", None, number=105))
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    held = make(env, 0, im=bad)
    with pytest.raises(B.BatchError, match="ditahan"):
        B.upload_batch(held, "u@x", env["connect"], input_dir=env["inbox"])
    old, new = make(env, 5), make(env, 6)
    with pytest.raises(B.BatchError, match="usang"):
        B.upload_batch(old, "u@x", env["connect"], input_dir=env["inbox"])
    env["inbox"].mkdir()
    (env["inbox"] / "other.xlsx").write_bytes(b"newer IM")
    with pytest.raises(B.BatchError, match="IM baru"):
        B.upload_batch(new, "u@x", env["connect"], input_dir=env["inbox"])
    (env["inbox"] / "other.xlsx").unlink()
    stored = new / B.read_meta(new)["input_file"]
    stored.write_bytes(stored.read_bytes() + b"x")
    with pytest.raises(B.BatchError, match="berubah"):
        B.upload_batch(new, "u@x", env["connect"], input_dir=env["inbox"])
    assert env["sf"].writes == []
    assert B.read_meta(new)["status"] == B.SIAP and B.read_meta(new)["upload"] == {}   # a refusal changes nothing


def test_only_one_upload_at_a_time_and_a_crash_can_be_resumed(env):
    d = make(env)
    with open(d.parent / "upload.lock", "a+") as held:                      # another upload holds the lock
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with pytest.raises(B.BatchError, match="sedang berjalan"):
            B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
        assert B.read_meta(d)["status"] == B.SIAP and env["sf"].writes == []
    assert (d.parent / "upload.lock").exists()                              # released; an unlocked file blocks nothing
    meta = B.read_meta(d)
    meta["status"] = B.SEDANG                                               # the process died half-way earlier
    B.write_meta(d, meta)
    assert B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])["status"] == B.DIUPLOAD
    assert_upload_unlocked(d)


def test_a_leftover_upload_lock_file_does_not_block(env):
    d = make(env)
    (d.parent / "upload.lock").write_text('{"pid": 1}')                     # left by a process that was killed
    assert B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])["status"] == B.DIUPLOAD


def test_a_crashed_upload_is_kept_in_the_history_when_it_is_resumed(env):
    d = make(env)
    crashed = {"by": "x@x", "started_at": "2026-11-12T10:01:00", "step": "2+3 Harga", "edits": 0}
    B.write_meta(d, {**B.read_meta(d), "status": B.SEDANG, "upload": crashed})
    meta = B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["by"] == "u@x" and meta["upload"]["attempt"] == 2
    assert meta["upload_history"] == [{**crashed, "error": B.INTERRUPTED, "interrupted": True}]


def test_failed_rows_leave_the_batch_partly_failed_and_it_can_be_uploaded_again(env):
    d = make(env)
    name = next(iter(B.load_templates(d).values()))["step1"].iloc[0]["NAME"]
    env["sf"].fail = {name}
    meta = B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert meta["status"] == B.SEBAGIAN and meta["upload"]["failed"] > 0
    assert "upload_history" not in meta and not (d / "upload_2").exists()
    env["sf"].fail = set()
    again = B.upload_batch(d, "v@x", env["connect"], input_dir=env["inbox"])
    assert again["status"] == B.DIUPLOAD and again["upload"]["by"] == "v@x" and again["upload"]["failed"] == 0
    assert len(again["upload_history"]) == 1                                # the first attempt stays on record
    first = again["upload_history"][0]
    assert first["by"] == "u@x" and first["failed"] > 0 and first["step"] == "selesai"
    assert (first["attempt"], first["files"], again["upload"]["files"]) == (1, "upload_1", "upload_2")
    old = pd.read_excel(d / first["files"] / "upload_log.xlsx", sheet_name="Log")
    latest = pd.read_excel(d / again["upload"]["files"] / "upload_log.xlsx", sheet_name="Log")
    assert (old["AKSI"] == "gagal").sum() == first["failed"] and (latest["AKSI"] == "gagal").sum() == 0


def gagal_rows(batch_dir, folder):
    log = pd.read_excel(Path(batch_dir) / folder / "upload_log.xlsx", sheet_name="Log")
    return int((log["AKSI"] == "gagal").sum())


def test_each_attempt_keeps_its_own_files_even_when_one_has_no_log(env):
    d = make(env)
    name = next(iter(B.load_templates(d).values()))["step1"].iloc[0]["NAME"]
    env["sf"].fail = {name}
    B.upload_batch(d, "a@x", env["connect"], input_dir=env["inbox"])         # 1: sent, one product refused

    def broken(target):
        raise RuntimeError("login gagal")
    with pytest.raises(B.BatchError, match="login gagal"):
        B.upload_batch(d, "b@x", broken, input_dir=env["inbox"])             # 2: never connected
    env["sf"].fail = set()
    meta = B.upload_batch(d, "c@x", env["connect"], input_dir=env["inbox"])  # 3: clean
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["files"] == "upload_3"
    assert [(h["attempt"], h["by"], h["files"]) for h in meta["upload_history"]] == [
        (1, "a@x", "upload_1"), (2, "b@x", "upload_2")]
    assert not list(d.glob("upload_log*.xlsx")) and not list(d.glob("payload_*.json"))
    assert not (d / "upload_error.txt").exists()
    assert gagal_rows(d, "upload_1") > 0 and gagal_rows(d, "upload_1") == meta["upload_history"][0]["failed"]
    assert sorted(p.name for p in (d / "upload_2").iterdir()) == ["upload_error.txt"]    # no log, no stale payloads
    assert "login gagal" in (d / "upload_2" / "upload_error.txt").read_text(encoding="utf-8")
    assert meta["upload_history"][1]["error"] == "RuntimeError('login gagal')"
    assert gagal_rows(d, "upload_3") == 0
    assert not (d / "upload_3" / "upload_error.txt").exists()
    for n in (1, 3):
        assert (d / f"upload_{n}" / "payload_step1.json").exists()


def test_a_partial_log_is_saved_when_the_upload_stops_after_the_first_step(env):
    d = make(env)
    real, calls = env["sf"].restful, []

    def cut_after_step_1(*args, **kwargs):
        calls.append(1)
        if len(calls) > 1:
            raise RuntimeError("koneksi putus")
        return real(*args, **kwargs)
    env["sf"].restful = cut_after_step_1
    with pytest.raises(B.BatchError, match="koneksi putus"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert meta["status"] == B.SEBAGIAN and meta["upload"]["step"] == "2+3 Harga"
    log = pd.read_excel(d / "upload_1" / "upload_log.xlsx", sheet_name="Log")      # what Product2 got before the stop
    assert len(log) == 16 and set(log["AKSI"]) == {"insert"} and set(log["STEP"]) == {"1 Product2"}
    assert (d / "upload_1" / "payload_step1.json").exists() and (d / "upload_1" / "payload_step2.json").exists()
    assert "koneksi putus" in (d / "upload_1" / "upload_error.txt").read_text(encoding="utf-8")


def test_a_partial_log_that_cannot_be_saved_does_not_hide_the_upload_error(env, monkeypatch):
    d = make(env)

    def cut(*args, **kwargs):
        raise RuntimeError("koneksi putus")

    def full(self, run_dir, prefix=""):
        raise OSError("disk full")
    env["sf"].restful = cut
    monkeypatch.setattr(UploadLog, "save", full)
    with pytest.raises(B.BatchError, match="koneksi putus"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert meta["status"] == B.SEBAGIAN and "koneksi putus" in meta["upload"]["error"]
    assert "disk full" in meta["upload"]["log_error"]


def test_the_outcome_is_stored_even_when_the_log_cannot_be_saved(env, monkeypatch):
    d = make(env)

    def full(self, run_dir, prefix=""):
        raise OSError("disk full")
    monkeypatch.setattr(UploadLog, "save", full)
    with pytest.raises(B.BatchError, match="Upload selesai tapi log gagal disimpan.*disk full"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["step"] == "selesai" and meta["upload"]["failed"] == 0
    assert sum(c["JUMLAH"] for c in meta["upload"]["counts"]) > 0 and "disk full" in meta["upload"]["log_error"]
    assert env["sf"].tables["Product2"] and B.batch_status(d) == B.DIUPLOAD   # the write happened and is on record
    assert_upload_unlocked(d)


def test_connection_error_before_writing_keeps_the_batch_open(env):
    d = make(env)
    key = first_product(d)

    def broken(target):
        raise RuntimeError("login gagal")
    with pytest.raises(B.BatchError, match="login gagal"):
        B.upload_batch(d, "u@x", broken, input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert meta["status"] == B.SIAP and "login gagal" in meta["upload"]["error"]
    assert meta["upload"]["error"] == "RuntimeError('login gagal')" and meta["upload"]["by"] == "u@x"
    assert meta["upload"]["files"] == "upload_1"
    assert "Traceback" in (d / "upload_1" / "upload_error.txt").read_text(encoding="utf-8")
    assert not (d / "upload_1" / "upload_log.xlsx").exists() and not (d / "upload_error.txt").exists()
    assert env["sf"].writes == []
    assert_upload_unlocked(d)
    assert B.save_edit(d, "a@x", "step2", "UnitPrice", key, 65)             # still open for edits ...
    assert B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])["status"] == B.DIUPLOAD   # ... and upload


def test_connection_error_after_a_crashed_upload_leaves_it_partly_failed(env):
    d = make(env)
    crashed = {"by": "x@x", "step": "2+3 Harga"}                            # that attempt may already have written
    B.write_meta(d, {**B.read_meta(d), "status": B.SEDANG, "upload": crashed})

    def broken(target):
        raise RuntimeError("login gagal")
    with pytest.raises(B.BatchError, match="login gagal"):
        B.upload_batch(d, "u@x", broken, input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert meta["status"] == B.SEBAGIAN
    assert meta["upload_history"] == [{**crashed, "error": B.INTERRUPTED, "interrupted": True}]
    assert B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])["status"] == B.DIUPLOAD


def test_an_error_after_the_first_step_leaves_the_batch_partly_failed(env):
    d = make(env)

    def cut(*args, **kwargs):
        raise RuntimeError("koneksi putus")
    env["sf"].restful = cut                                                 # the first insert already fails
    with pytest.raises(B.BatchError, match="koneksi putus"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert meta["status"] == B.SEBAGIAN and meta["upload"]["step"] == "1 Product2"
    assert "koneksi putus" in meta["upload"]["error"] and (d / "upload_1" / "upload_error.txt").exists()
    assert_upload_unlocked(d)


def test_a_failure_before_the_first_step_is_not_counted_as_written(env, monkeypatch):
    d = make(env)
    env["sf"].tables["Pricebook2"] += [{"Id": f"01s{n}", "Name": n, "IsActive": True, "IsStandard": False}
                                       for n in ("F27 Wholesale", "F27 - Essentials", "F27 - Fall")]   # nothing to create

    def boom(*args, **kwargs):
        raise RuntimeError("putus sebelum mulai")
    monkeypatch.setattr(B, "upload", boom)                                  # never calls on_step
    with pytest.raises(B.BatchError, match="putus sebelum mulai"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert B.read_meta(d)["status"] == B.SIAP and env["sf"].writes == []


def test_pricebooks_created_before_a_failure_count_as_written(env, monkeypatch):
    d = make(env)

    def boom(*args, **kwargs):
        raise RuntimeError("putus sebelum mulai")
    monkeypatch.setattr(B, "upload", boom)                                  # fails before its first step ...
    with pytest.raises(B.BatchError, match="putus sebelum mulai"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert [w[1] for w in env["sf"].writes] == ["Pricebook2"] * 3           # ... but three pricebooks were created
    assert B.read_meta(d)["status"] == B.SEBAGIAN


def old_wholesale(sf, others=()):
    sf.tables["Pricebook2"] += [{"Id": "01sOLD", "Name": "F27 Wholesale", "IsActive": False, "IsStandard": False},
                                *({"Id": f"01s{n}", "Name": n, "IsActive": True, "IsStandard": False} for n in others)]


def test_a_pricebook_that_cannot_be_used_stops_the_upload_before_any_write(env):
    d = make(env)
    old_wholesale(env["sf"], others=("F27 - Essentials", "F27 - Fall"))     # nothing is left to create
    with pytest.raises(B.BatchError, match="Pricebook belum siap.*F27 Wholesale"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert env["sf"].writes == [] and meta["status"] == B.SIAP
    assert {r["pricebook"]: r["status"] for r in meta["upload"]["pricebooks"]}["F27 Wholesale"] == "ada, tidak aktif"


def test_a_pricebook_created_before_the_stop_counts_as_written(env):
    d = make(env)
    old_wholesale(env["sf"])                                                # the other two get created, then it stops
    with pytest.raises(B.BatchError, match="Pricebook belum siap"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert sum(w[1] == "Pricebook2" for w in env["sf"].writes) == 2
    assert B.read_meta(d)["status"] == B.SEBAGIAN


def test_only_the_newest_batch_can_be_uploaded_even_when_its_status_is_uploadable(env):
    a = make(env, 0)
    B.write_meta(a, {**B.read_meta(a), "status": B.SEBAGIAN})
    b = make(env, 5)
    with pytest.raises(B.BatchError, match="usang"):
        B.upload_batch(a, "u@x", env["connect"], input_dir=env["inbox"])
    assert env["sf"].writes == [] and B.read_meta(a)["status"] == B.SEBAGIAN and B.is_latest(b)


def test_an_uploaded_batch_cannot_be_uploaded_again(env):
    d = make(env)
    B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    writes = len(env["sf"].writes)
    with pytest.raises(B.BatchError, match="diupload"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert len(env["sf"].writes) == writes


def test_edits_cannot_slip_in_once_the_upload_has_started(env, monkeypatch):
    d = make(env)
    key = first_product(d)
    seen = {}

    def fake_upload(sf, season, templates, pricebook_ids, apply=False, on_step=None, log=None):
        on_step("1 Product2")
        seen["meta"] = B.read_meta(d)                                       # what the dashboard sees now
        with pytest.raises(B.BatchError, match=B.SEDANG):                   # the batch lock is free, the status says no
            B.save_edit(d, "a@x", "step2", "UnitPrice", key, 60)
        return log
    monkeypatch.setattr(B, "upload", fake_upload)
    meta = B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert seen["meta"]["status"] == B.SEDANG and seen["meta"]["upload"]["step"] == "1 Product2"
    assert meta["status"] == B.DIUPLOAD and B.load_edits(d) == [] and B.read_edit_log(d.parent) == []


def test_the_upload_goes_to_the_target_recorded_in_the_batch(env):
    targets = []

    def connect(target):
        targets.append(target)
        return env["sf"], {}
    d = B.create_batch(env["season"], "production", connect, input_path=env["im"], output_root=env["out"],
                       now=datetime(2026, 11, 12, 10, 0))
    B.upload_batch(d, "u@x", connect, input_dir=env["inbox"])
    assert targets == ["production", "production"]                          # the dry-run target, not a default


def test_upload_of_something_that_is_not_a_batch_is_refused_without_touching_the_disk(env):
    d = make(env)
    before = sorted(p.name for p in d.parent.iterdir())
    for target in (d.parent / "NOPE", d.parent, env["tmp"] / "missing" / "NOPE"):
        with pytest.raises(B.BatchError, match="tidak ada"):
            B.upload_batch(target, "u@x", env["connect"], input_dir=env["inbox"])
    assert sorted(p.name for p in d.parent.iterdir()) == before and not (env["tmp"] / "missing").exists()


def test_edits_of_the_last_uploaded_batch_missing_from_the_new_im_are_listed(env):
    d1 = make(env, 0)
    key = first_product(d1)
    B.save_edit(d1, "a@x", "step2", "UnitPrice", key, 65)
    B.upload_batch(d1, "u@x", env["connect"], input_dir=env["inbox"])
    d2 = make(env, 5)                                                       # same IM: price is still 70
    missing = B.edits_not_in_im(d2.parent)
    assert [(m["batch"], m["key"], m["value"], m["im_value_now"]) for m in missing] == [(d1.name, key, 65, 70)]


def test_edits_not_in_im_is_empty_without_an_uploaded_batch_or_when_the_im_has_the_value(env):
    assert B.edits_not_in_im(env["out"] / "F27") == []                      # no batches at all
    d1 = make(env, 0)
    key = first_product(d1)
    B.save_edit(d1, "a@x", "step2", "UnitPrice", key, 65)
    assert B.edits_not_in_im(d1.parent) == []                               # nothing uploaded yet
    B.upload_batch(d1, "u@x", env["connect"], input_dir=env["inbox"])
    assert B.edits_not_in_im(d1.parent) == []                               # the newest batch is the uploaded one
    new_im = env["tmp"] / "F27 IM v2.xlsx"
    rows = sample_rows()
    rows[0] = {**rows[0], "WHLS LINE PRICE - USA": 65}                      # the new IM already says 65
    write_im(new_im, rows)
    d2 = make(env, 5, im=new_im)
    assert B.edits_not_in_im(d2.parent) == []


def test_a_crashed_upload_that_a_newer_batch_replaced_becomes_partly_failed_and_is_watched(env):
    d1 = make(env, 0)
    key = first_product(d1)
    B.save_edit(d1, "a@x", "step2", "UnitPrice", key, 65)
    # The upload of d1 dies halfway (the process is killed): batch.json says sedang_upload, nobody holds the lock.
    B.write_meta(d1, {**B.read_meta(d1), "status": B.SEDANG, "upload": {"by": "u@x", "step": "2+3 Harga", "edits": 1}})
    assert B.batch_status(d1) == B.SEDANG
    d2 = make(env, 5)                                                       # a new IM arrives: this create reconciles d1
    meta = B.read_meta(d1)
    assert meta["status"] == B.SEBAGIAN and meta["upload"]["interrupted"] is True
    assert meta["upload"]["error"] == B.INTERRUPTED and meta["upload"]["by"] == "u@x"
    assert B.batch_status(d1) == B.SEBAGIAN and B.read_meta(d2)["status"] == B.SIAP
    missing = B.edits_not_in_im(d2.parent)
    assert [(m["batch"], m["key"], m["value"], m["im_value_now"]) for m in missing] == [(d1.name, key, 65, 70)]
    with pytest.raises(B.BatchError, match="usang"):                       # it is old now; the new batch carries on
        B.upload_batch(d1, "u@x", env["connect"], input_dir=env["inbox"])


def test_edits_not_in_im_also_watches_a_batch_that_is_still_marked_as_uploading(env):
    d1 = make(env, 0)
    key = first_product(d1)
    B.save_edit(d1, "a@x", "step2", "UnitPrice", key, 65)
    d2 = make(env, 5)
    B.write_meta(d1, {**B.read_meta(d1), "status": B.SEDANG, "upload": {"by": "u@x"}})   # not yet reconciled
    assert [m["key"] for m in B.edits_not_in_im(d2.parent)] == [key]


def test_a_stale_uploading_status_on_the_newest_batch_is_resumed(env):
    d = make(env)
    B.save_edit(d, "a@x", "step2", "UnitPrice", first_product(d), 65)
    B.write_meta(d, {**B.read_meta(d), "status": B.SEDANG, "upload": {"by": "x@x", "step": "2+3 Harga", "attempt": 1,
                                                                      "files": "upload_1", "edits": 1}})
    meta = B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["attempt"] == 2 and meta["upload"]["files"] == "upload_2"
    (history,) = meta["upload_history"]
    assert history["by"] == "x@x" and history["interrupted"] is True and history["error"] == B.INTERRUPTED
    assert history["step"] == "2+3 Harga" and history["files"] == "upload_1"


def test_upload_running_follows_the_lock(env):
    root = env["out"] / "F27"
    assert not B.upload_running(root)                                       # no folder, no lock file
    d = make(env)
    assert (root / "upload.lock").exists() and not B.upload_running(root)   # a leftover file is not a running upload
    seen = []

    def spy(*args, **kwargs):
        seen.append(B.upload_running(root))
        raise RuntimeError("stop")
    with pytest.raises(B.BatchError):
        with pytest.MonkeyPatch.context() as patched:
            patched.setattr(B, "upload", spy)
            B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert seen == [True] and not B.upload_running(root)                    # busy during the upload, free after it
    with open(root / "upload.lock", "a+") as held:
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        assert B.upload_running(root)
    assert not B.upload_running(root)


def test_a_create_is_refused_while_an_upload_runs(env):
    root = env["out"] / "F27"
    root.mkdir(parents=True)
    with open(root / "upload.lock", "a+") as held:                          # an upload is writing to Salesforce
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        with pytest.raises(B.BatchError, match="Upload sedang berjalan"):
            make(env)
        assert sorted(p.name for p in root.iterdir()) == ["create.lock", "upload.lock"]   # no batch folder was made
        assert env["sf"].writes == []
    d = make(env)                                                           # released: the next create works
    assert B.read_meta(d)["status"] == B.SIAP
    assert_unlocked(d)
    assert_upload_unlocked(d)


def hold_briefly(path, seconds):
    """Hold the flock on ``path`` for ``seconds`` from a thread (a probe, or a short upload)."""
    held = threading.Event()

    def hold():
        with open(path, "a+") as fh:
            fcntl.flock(fh, fcntl.LOCK_EX | fcntl.LOCK_NB)
            held.set()
            time.sleep(seconds)
    thread = threading.Thread(target=hold)
    thread.start()
    assert held.wait(2)
    return thread


def test_a_create_and_an_upload_wait_a_moment_for_a_lock_that_is_only_held_briefly(env, monkeypatch):
    monkeypatch.setattr(B, "LOCK_WAIT", 2.0)
    d1 = make(env, 0)
    thread = hold_briefly(d1.parent / "upload.lock", 0.3)                    # e.g. an upload_running() probe
    d2 = make(env, 5)                                                       # waited instead of refusing
    thread.join()
    assert B.read_meta(d2)["status"] == B.SIAP
    thread = hold_briefly(d1.parent / "upload.lock", 0.3)
    meta = B.upload_batch(d2, "u@x", env["connect"], input_dir=env["inbox"])
    thread.join()
    assert meta["status"] == B.DIUPLOAD


def test_an_upload_is_refused_while_a_create_runs(env, monkeypatch):
    d1 = make(env, 0)
    seen, real = [], B.build_and_dry_run

    def create_in_progress(*args, **kwargs):
        with pytest.raises(B.BatchError, match="sedang berjalan") as refused:
            B.upload_batch(d1, "u@x", env["connect"], input_dir=env["inbox"])
        seen.append(str(refused.value))
        assert B.upload_running(d1.parent)
        return real(*args, **kwargs)
    monkeypatch.setattr(B, "build_and_dry_run", create_in_progress)
    d2 = make(env, 5)
    assert len(seen) == 1 and "pembuatan batch" in seen[0] and env["sf"].writes == []
    assert B.read_meta(d1)["status"] == B.SIAP and B.read_meta(d2)["status"] == B.SIAP
    assert not B.upload_running(d1.parent)


def test_edits_that_cannot_be_applied_stop_the_upload_before_anything_changes(env):
    d = make(env)
    (d / "edits.json").write_text('[{"id": "e1", "key": "NOPE | F27", "field": "price", "pricebook": "Standard",'
                                  ' "value": 5, "im_value": 1}]', encoding="utf-8")
    def files():   # the lock files are created by locking and hold no state
        return {p.name: p.read_bytes() for p in d.iterdir() if p.is_file() and p.suffix != ".lock"}
    before = files()
    with pytest.raises(EditError):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert files() == before and sorted(p.name for p in d.iterdir() if p.is_dir()) == ["Step_1", "Step_2", "Step_3", "Step_4"]
    assert B.read_meta(d)["status"] == B.SIAP and B.read_meta(d)["upload"] == {} and env["sf"].writes == []
    assert not (d / "upload_1").exists()
    assert_upload_unlocked(d)


def test_a_missing_copy_of_the_im_is_a_batch_error(env):
    d = make(env)
    (d / B.read_meta(d)["input_file"]).unlink()
    with pytest.raises(B.BatchError, match="File IM"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert B.read_meta(d)["status"] == B.SIAP and env["sf"].writes == []
    d2 = make(env, 5)
    B.write_meta(d2, {**B.read_meta(d2), "input_file": None})               # no copy recorded at all
    with pytest.raises(B.BatchError, match="File IM"):
        B.upload_batch(d2, "u@x", env["connect"], input_dir=env["inbox"])


def test_the_given_time_is_used_for_the_start_and_the_end(env):
    d = make(env)
    meta = B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"], now=datetime(2026, 11, 12, 11, 30))
    assert meta["upload"]["started_at"] == meta["upload"]["finished_at"] == "2026-11-12T11:30:00"
    d2 = make(env, 5)

    def broken(target):
        raise RuntimeError("login gagal")
    with pytest.raises(B.BatchError):
        B.upload_batch(d2, "u@x", broken, input_dir=env["inbox"], now=datetime(2026, 11, 12, 12, 0))
    assert B.read_meta(d2)["upload"]["finished_at"] == "2026-11-12T12:00:00"


class FlakyBooks(BatchSF):
    """BatchSF whose pricebook creation works once and then raises (simple_salesforce raises on HTTP errors)."""

    creates = 0

    @property
    def Pricebook2(self):
        sf, real = self, super().Pricebook2

        class Books:
            @staticmethod
            def create(data):
                sf.creates += 1
                if sf.creates > 1:
                    raise RuntimeError("timeout")
                return real.create(data)

        return Books()


def test_a_pricebook_create_that_raises_leaves_the_batch_partly_failed(env):
    sf = FlakyBooks()
    connect = lambda target: (sf, {})   # noqa: E731
    d = make(env, connect=connect)
    assert B.read_meta(d)["status"] == B.SIAP                               # the dry-run creates nothing
    with pytest.raises(B.BatchError, match="Pricebook belum siap.*gagal dibuat"):
        B.upload_batch(d, "u@x", connect, input_dir=env["inbox"])
    meta = B.read_meta(d)
    assert meta["status"] == B.SEBAGIAN                                     # the first pricebook was created
    statuses = [r["status"] for r in meta["upload"]["pricebooks"] if r["pricebook"] != "Standard Price Book"]
    assert statuses == ["dibuat", "gagal dibuat", "gagal dibuat"]
    assert "timeout" in meta["upload"]["pricebooks"][2]["note"]
    assert sum(w[1] == "Pricebook2" for w in sf.writes) == 1 and not sf.tables.get("Product2")


# ---- retry of a failed dry run -------------------------------------------------------------------------------

def broken_connect(target):
    raise RuntimeError("Salesforce sedang maintenance")


def test_a_failed_dry_run_is_marked_and_a_good_one_is_not(env):
    held = make(env, 0, connect=broken_connect)
    assert B.read_meta(held)["dry_run_failed"] is True
    assert B.read_meta(make(env, 5))["dry_run_failed"] is False


def test_a_failed_dry_run_is_retried_in_the_same_folder(env):
    d = make(env, connect=broken_connect)
    before = B.read_meta(d)
    assert before["status"] == B.DITAHAN and before["dry_run"] == {} and "maintenance" in before["error"]
    assert "Traceback" in (d / "dryrun_error.txt").read_text(encoding="utf-8")
    meta = B.retry_dry_run(d, env["connect"], now=datetime(2026, 11, 12, 11, 0))
    assert meta == B.read_meta(d)
    assert meta["status"] == B.SIAP and meta["error"] is None and meta["blocking"] == []
    assert meta["dry_run_failed"] is False and meta["dry_run_retried_at"] == "2026-11-12T11:00:00"
    assert meta["dry_run"]["insert"] == sum(len(s["step1"]) for s in B.load_templates(d).values())
    assert meta["dry_run"]["pricebooks_to_create"] == 3 and len(meta["pricebooks"]) == 4
    assert (d / "dryrun_upload_log.xlsx").exists() and (d / "dryrun_payload_step1.json").exists()
    assert not (d / "dryrun_error.txt").exists()                            # the old traceback is no longer true
    assert [b["id"] for b in B.list_batches(d.parent)] == [d.name]          # same folder, no new batch
    assert env["sf"].writes == [] and B.latest_batch(d.parent) == d
    assert_unlocked(d)
    assert_upload_unlocked(d)
    with B.batch_lock(d, timeout=0):                                        # the batch lock is free again
        pass


def test_a_retry_uses_the_batch_target_and_its_season_copy(env, monkeypatch):
    d = make(env, connect=broken_connect)
    B.write_meta(d, {**B.read_meta(d), "target": "production"})
    targets, seen, real = [], [], B.ensure_pricebooks
    monkeypatch.setattr(B, "ensure_pricebooks", lambda sf, season, apply=False: (seen.append(season.path), real(sf, season, apply))[1])

    def connect(target):
        targets.append(target)
        return env["connect"](target)
    B.retry_dry_run(d, connect)
    assert targets == ["production"] and seen == [d / env["season"].name]


def test_a_retry_that_fails_again_keeps_the_batch_held_and_retryable(env):
    d = make(env, connect=broken_connect)

    def other_error(target):
        raise ConnectionError("timeout lagi")
    meta = B.retry_dry_run(d, other_error)
    assert meta["status"] == B.DITAHAN and meta["dry_run_failed"] is True and "timeout lagi" in meta["error"]
    assert "timeout lagi" in (d / "dryrun_error.txt").read_text(encoding="utf-8")
    assert B.read_meta(d) == meta and len(B.list_batches(d.parent)) == 1
    assert B.retry_dry_run(d, env["connect"])["status"] == B.SIAP           # and a later try can still succeed


def test_a_retry_keeps_the_build_findings_and_recomputes_only_the_pricebook_one(env):
    rows = sample_rows()
    rows.insert(1, product("ALIANA CARDI COTTON", "X/S", None, number=105))   # colour row without colour
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    d = make(env, im=bad, connect=broken_connect)
    assert B.read_meta(d)["blocking"] == ["KOLOM_WAJIB_KOSONG"]
    meta = B.retry_dry_run(d, env["connect"])
    assert meta["status"] == B.DITAHAN and meta["blocking"] == ["KOLOM_WAJIB_KOSONG"] and meta["error"] is None
    assert meta["dry_run_failed"] is False and meta["dry_run"]["insert"] > 0
    old = {"Id": "01sOLD", "Name": "F27 Wholesale", "IsActive": False, "IsStandard": False}
    inactive = BatchSF({"Pricebook2": [dict(STANDARD_BOOK), old]})
    d2 = make(env, 5, connect=broken_connect)
    meta = B.retry_dry_run(d2, lambda target: (inactive, {}))
    assert meta["status"] == B.DITAHAN and meta["blocking"] == ["PRICEBOOK"] and "F27 Wholesale" in meta["error"]
    assert meta["dry_run_failed"] is False and inactive.writes == []


def test_only_a_newest_batch_with_a_failed_dry_run_is_retried(env):
    rows = sample_rows()
    rows.insert(1, product("ALIANA CARDI COTTON", "X/S", None, number=105))
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    held = make(env, 0, im=bad)                                              # held for BERAT, its dry run worked
    with pytest.raises(B.BatchError, match="tidak perlu"):
        B.retry_dry_run(held, env["connect"])
    ready = make(env, 5)
    with pytest.raises(B.BatchError, match="tidak perlu"):
        B.retry_dry_run(ready, env["connect"])
    failed_old = make(env, 10, connect=broken_connect)
    make(env, 15)                                                            # a newer batch: the failed one is stale
    with pytest.raises(B.BatchError, match="terbaru"):
        B.retry_dry_run(failed_old, env["connect"])
    assert B.read_meta(failed_old)["dry_run_failed"] is True and B.read_meta(held)["status"] == B.DITAHAN
    with pytest.raises(B.BatchError, match="tidak ada"):
        B.retry_dry_run(env["out"] / "F27" / "NOPE", env["connect"])


def test_a_retry_is_refused_while_a_create_or_an_upload_runs(env):
    d = make(env, connect=broken_connect)
    for lock in ("create.lock", "upload.lock"):
        with open(d.parent / lock, "a+") as held:
            fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with pytest.raises(B.BatchError):
                B.retry_dry_run(d, env["connect"])
        assert B.read_meta(d)["dry_run_failed"] is True and env["sf"].writes == []
    assert B.retry_dry_run(d, env["connect"])["status"] == B.SIAP


def test_an_edit_waits_for_a_retry_and_a_retried_batch_can_be_uploaded(env):
    d = make(env, connect=broken_connect)
    key = first_product(d)
    B.save_edit(d, "a@x", "step2", "UnitPrice", key, 60)                    # a held batch can be edited
    B.retry_dry_run(d, env["connect"])
    assert len(B.load_edits(d)) == 1
    assert B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])["status"] == B.DIUPLOAD


# ---- the batch and upload-batch commands ---------------------------------------------------------------------

def cli(env, *args):
    """Run a command against the test's folders only (never the real Output/ or Input/)."""
    return main([*args, "--season", str(env["season"]), "--output", str(env["out"]), "--input-dir", str(env["inbox"])])


def put_in_inbox(env, source=None, name="F27 IM.xlsx"):
    env["inbox"].mkdir(exist_ok=True)
    shutil.copy2(source or env["im"], env["inbox"] / name)


@pytest.fixture
def fake_sf(env, monkeypatch):
    """Whatever the commands connect to is the test's fake Salesforce."""
    monkeypatch.setattr(S, "connect", env["connect"])
    monkeypatch.setattr(S, "default_target", lambda: "sandbox")
    return env["sf"]


def test_upload_batch_command_needs_explicit_confirmation(env, capsys):
    code = main(["upload-batch", "--season", str(env["season"]), "--batch", "2026-11-12_100000", "--user", "u@x",
                 "--output", str(env["out"]), "--input-dir", str(env["inbox"])])
    assert code == 2 and "--yes" in capsys.readouterr().out
    assert not env["out"].exists()


def test_batch_command_skips_when_there_is_no_new_im(env, fake_sf, monkeypatch, capsys):
    make(env)
    put_in_inbox(env)                                                       # the IM that was already built
    monkeypatch.setattr(S, "connect", lambda target: pytest.fail("must not connect"))
    assert cli(env, "batch", "--target", "sandbox") == 0
    assert "Tidak ada IM baru" in capsys.readouterr().out
    assert len(B.list_batches(env["out"] / "F27")) == 1


def test_batch_command_makes_a_batch_from_a_new_im(env, fake_sf, capsys):
    put_in_inbox(env)
    assert cli(env, "batch", "--target", "sandbox") == 0
    out = capsys.readouterr().out
    [batch] = B.list_batches(env["out"] / "F27")
    assert batch["status"] == B.SIAP and batch["target"] == "sandbox" and batch["input_file"] == "input - F27 IM.xlsx"
    assert batch["id"] in out and "siap_review" in out and "sandbox" in out and fake_sf.writes == []


def test_batch_command_force_and_input_make_a_batch_even_for_the_same_im(env, fake_sf, monkeypatch, capsys):
    real, minutes = B.create_batch, iter(range(1, 10))      # batch folders are named by the second: give each its own
    monkeypatch.setattr(B, "create_batch", lambda *a, **k: real(*a, now=datetime(2026, 11, 12, 10, next(minutes)), **k))
    put_in_inbox(env)
    assert cli(env, "batch", "--target", "sandbox") == 0
    assert cli(env, "batch", "--target", "sandbox") == 0
    assert "Tidak ada IM baru" in capsys.readouterr().out.splitlines()[-1] and len(B.list_batches(env["out"] / "F27")) == 1
    assert cli(env, "batch", "--target", "sandbox", "--force") == 0
    assert cli(env, "batch", "--target", "sandbox", "--input", str(env["im"])) == 0
    assert len(B.list_batches(env["out"] / "F27")) == 3


def test_batch_command_uses_the_default_target_and_reports_a_bad_one(env, fake_sf, monkeypatch, capsys):
    put_in_inbox(env)
    targets = []
    monkeypatch.setattr(S, "default_target", lambda: "production")
    monkeypatch.setattr(S, "connect", lambda target: (targets.append(target), env["connect"](target))[1])
    assert cli(env, "batch") == 0 and targets == ["production"]
    assert B.list_batches(env["out"] / "F27")[0]["target"] == "production"

    def bad():
        raise S.TargetError("IM2SF_TARGET tidak dikenal: x")
    monkeypatch.setattr(S, "default_target", bad)
    capsys.readouterr()
    assert cli(env, "batch", "--force") == 2
    assert "GAGAL" in capsys.readouterr().out and len(B.list_batches(env["out"] / "F27")) == 1


def test_batch_command_with_an_unknown_season_is_a_usage_error(env, capsys):
    assert main(["batch", "--season", "NOPE", "--output", str(env["out"]), "--input-dir", str(env["inbox"])]) == 2
    assert "GAGAL" in capsys.readouterr().out


def test_batch_command_exit_code_is_1_for_a_held_batch(env, fake_sf, capsys):
    rows = sample_rows()
    rows.insert(1, product("ALIANA CARDI COTTON", "X/S", None, number=105))
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    put_in_inbox(env, bad)
    assert cli(env, "batch", "--target", "sandbox") == 1
    out = capsys.readouterr().out
    assert "ditahan" in out and "KOLOM_WAJIB_KOSONG" in out


def test_batch_command_skips_quietly_when_another_run_is_busy(env, fake_sf, monkeypatch, capsys):
    put_in_inbox(env)

    def busy(*args, **kwargs):
        raise B.BatchError("Batch sedang dibuat, tunggu sebentar")
    monkeypatch.setattr(B, "create_batch", busy)
    assert cli(env, "batch", "--target", "sandbox") == 0                    # the timer must not see a failure
    assert "Dilewati: Batch sedang dibuat" in capsys.readouterr().out


def test_batch_command_skips_for_a_real_running_upload(env, fake_sf, capsys):
    put_in_inbox(env)
    root = env["out"] / "F27"
    root.mkdir(parents=True)
    with open(root / "upload.lock", "a+") as held:
        fcntl.flock(held, fcntl.LOCK_EX | fcntl.LOCK_NB)
        assert cli(env, "batch", "--target", "sandbox") == 0
    assert "Dilewati: Upload sedang berjalan" in capsys.readouterr().out and B.list_batches(root) == []


def test_batch_command_reports_an_unexpected_error_and_keeps_the_traceback(env, fake_sf, monkeypatch, capsys):
    put_in_inbox(env)

    def boom(*args, **kwargs):
        raise RuntimeError("disk penuh")
    monkeypatch.setattr(B, "create_batch", boom)
    assert cli(env, "batch", "--target", "sandbox") == 1
    captured = capsys.readouterr()
    assert "GAGAL" in captured.out and "disk penuh" in captured.out
    assert "Traceback" in captured.err and "RuntimeError: disk penuh" in captured.err


def test_batch_command_retries_a_failed_dry_run_when_there_is_no_new_im(env, fake_sf, monkeypatch, capsys):
    put_in_inbox(env)
    monkeypatch.setattr(S, "connect", broken_connect)                       # maintenance window
    assert cli(env, "batch", "--target", "sandbox") == 1
    [batch] = B.list_batches(env["out"] / "F27")
    assert batch["status"] == B.DITAHAN and batch["dry_run_failed"]
    capsys.readouterr()
    calls, real = [], B.retry_dry_run
    monkeypatch.setattr(B, "retry_dry_run", lambda *a, **k: (calls.append(a[0].name), real(*a, **k))[1])
    monkeypatch.setattr(S, "connect", broken_connect)
    assert cli(env, "batch", "--target", "sandbox") == 1                    # still down: held, retryable, same folder
    assert calls == [batch["id"]] and "Dry-run gagal" in capsys.readouterr().out
    monkeypatch.setattr(S, "connect", env["connect"])                       # back up
    assert cli(env, "batch", "--target", "sandbox") == 0
    out = capsys.readouterr().out
    assert calls == [batch["id"]] * 2 and "siap_review" in out and batch["id"] in out
    [after] = B.list_batches(env["out"] / "F27")                            # still one batch
    assert after["id"] == batch["id"] and after["status"] == B.SIAP
    assert cli(env, "batch", "--target", "sandbox") == 0 and len(calls) == 2   # nothing left to retry
    assert "Tidak ada IM baru" in capsys.readouterr().out


def test_batch_command_does_not_retry_a_batch_held_for_other_reasons(env, fake_sf, monkeypatch, capsys):
    rows = sample_rows()
    rows.insert(1, product("ALIANA CARDI COTTON", "X/S", None, number=105))
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    put_in_inbox(env, bad)
    assert cli(env, "batch", "--target", "sandbox") == 1
    monkeypatch.setattr(B, "retry_dry_run", lambda *a, **k: pytest.fail("must not retry"))
    capsys.readouterr()
    assert cli(env, "batch", "--target", "sandbox") == 0
    assert "Tidak ada IM baru" in capsys.readouterr().out


def test_batch_command_retry_that_cannot_start_is_skipped_quietly(env, fake_sf, monkeypatch, capsys):
    put_in_inbox(env)
    monkeypatch.setattr(S, "connect", broken_connect)
    cli(env, "batch", "--target", "sandbox")

    def busy(*args, **kwargs):
        raise B.BatchError("Upload sedang berjalan")
    monkeypatch.setattr(B, "retry_dry_run", busy)
    capsys.readouterr()
    assert cli(env, "batch", "--target", "sandbox") == 0
    assert "Dilewati: Upload sedang berjalan" in capsys.readouterr().out


def test_upload_batch_command_uploads_a_reviewed_batch(env, fake_sf, capsys):
    d = make(env)
    code = cli(env, "upload-batch", "--batch", d.name, "--user", "ppic@x", "--yes")
    out = capsys.readouterr().out
    assert code == 0 and f"Batch {d.name} (produk utama): diupload" in out and "target sandbox" in out and "gagal 0" in out
    assert str(d / "upload_1" / "upload_log.xlsx") in out and (d / "upload_1" / "upload_log.xlsx").exists()
    meta = B.read_meta(d)
    assert meta["status"] == B.DIUPLOAD and meta["upload"]["by"] == "ppic@x" and fake_sf.writes


def test_upload_batch_command_refusals_and_errors_exit_1(env, fake_sf, capsys):
    held = make(env, 0, connect=broken_connect)                             # held: not uploadable
    assert cli(env, "upload-batch", "--batch", held.name, "--user", "u@x", "--yes") == 1
    assert "GAGAL" in capsys.readouterr().out and fake_sf.writes == []
    assert cli(env, "upload-batch", "--batch", "NOPE", "--user", "u@x", "--yes") == 1
    assert "GAGAL" in capsys.readouterr().out

    d = make(env, 5)
    (d / "edits.json").write_text('[{"id": "e1", "key": "NOPE | F27", "field": "price", "pricebook": "Standard",'
                                  ' "value": 5, "im_value": 1}]', encoding="utf-8")
    assert cli(env, "upload-batch", "--batch", d.name, "--user", "u@x", "--yes") == 1   # an EditError, not a traceback
    assert "GAGAL" in capsys.readouterr().out and fake_sf.writes == []
    assert B.read_meta(d)["status"] == B.SIAP


def test_upload_batch_command_looks_for_a_newer_im_in_the_given_input_folder(env, fake_sf, capsys):
    d = make(env)
    put_in_inbox(env, name="newer.xlsx")
    write_im(env["inbox"] / "newer.xlsx", changed_rows())
    assert cli(env, "upload-batch", "--batch", d.name, "--user", "u@x", "--yes") == 1
    assert "IM baru" in capsys.readouterr().out and fake_sf.writes == []


def test_upload_batch_command_exit_code_is_1_for_a_partly_failed_upload(env, fake_sf, monkeypatch, capsys):
    d = make(env)
    meta = {**B.read_meta(d), "status": B.SEBAGIAN, "upload": {"files": "upload_1", "failed": 2}}
    monkeypatch.setattr(B, "upload_batch", lambda *a, **k: meta)
    assert cli(env, "upload-batch", "--batch", d.name, "--user", "u@x", "--yes") == 1
    assert "sebagian_gagal" in capsys.readouterr().out


def test_upload_batch_command_sends_only_the_samples_with_bagian_sample(env, fake_sf, capsys):
    with_sample_list(env)
    d = make(env)
    code = cli(env, "upload-batch", "--batch", d.name, "--user", "ppic@x", "--yes", "--bagian", "sample")
    out = capsys.readouterr().out
    assert code == 0 and f"Batch {d.name} (reps sample FALL SAMPLE): diupload" in out and "upload_sample_1" in out
    meta = B.read_meta(d)
    assert meta["status"] == B.SIAP and meta["sample"]["status"] == B.DIUPLOAD


def test_upload_batch_command_sends_the_chosen_sample_collections(env, fake_sf, capsys):
    d = two_groups(env)
    code = cli(env, "upload-batch", "--batch", d.name, "--user", "ppic@x", "--yes", "--bagian", "sample",
               "--collection", "ESSENTIALS")
    out = capsys.readouterr().out
    assert code == 0 and "(reps sample ESSENTIALS SAMPLE): diupload" in out
    assert skus_written(env["sf"]) == ["K59Y2W105-BLACK-S/M-S"]
    assert B.read_meta(d)["sample"]["status"] == B.BELUM   # FALL SAMPLE is not sent yet
    code = cli(env, "upload-batch", "--batch", d.name, "--user", "ppic@x", "--yes", "--collection", "FALL")
    assert code == 1 and "hanya untuk reps sample" in capsys.readouterr().out


def held_batch(env):
    """A sandbox batch held by one bad product (ALIANA CARDI COTTON-BLACK-X/S: two prices for one NAME)."""
    rows = sample_rows()
    rows[:0] = [product("ALIANA CARDI COTTON", "X/S", "BLACK", number=105, price=99),
                status("ALIANA CARDI COTTON", "X/S", "BOTH WHS", number=105)]
    bad = env["tmp"] / "held.xlsx"
    write_im(bad, rows)
    d = make(env, im=bad)
    assert B.read_meta(d)["status"] == B.DITAHAN
    return d


def test_sandbox_trial_sends_only_products_without_berat_and_keeps_the_batch_held(env):
    d = held_batch(env)
    bad = "ALIANA CARDI COTTON-BLACK-X/S"
    good = next(n for n in B.load_templates(d)["FALL"]["step1"]["NAME"])
    B.save_edit(d, "a@x", "step1", "STYLE__C", first_product(d), "EDITED")
    preview = B.trial_preview(d)
    assert preview["skipped"] >= 1 and preview["sent"] > 0
    meta = B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"], trial=True)
    assert meta["status"] == B.DITAHAN and meta["upload"]["trial"] and meta["upload"]["failed"] == 0
    assert meta["upload"]["sent"] == preview["sent"] and meta["upload"]["skipped"] == preview["skipped"]
    sent = {w[2].get("Name") for w in env["sf"].writes if w[1] == "Product2"}
    assert bad not in sent and good in sent
    skipped = pd.read_excel(d / "upload_1" / "produk_dilewati.xlsx")
    assert bad in set(skipped["NAME"])
    with pytest.raises(B.BatchError, match="ditahan"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])        # still no real upload
    B.save_edit(d, "a@x", "step1", "STYLE__C", first_product(d), "AGAIN")       # and still editable


def test_trial_is_refused_for_production_and_for_a_batch_that_is_not_held(env):
    ready = make(env)
    with pytest.raises(B.BatchError, match="upload biasa"):
        B.upload_batch(ready, "u@x", env["connect"], input_dir=env["inbox"], trial=True)
    d = held_batch(env)
    meta = B.read_meta(d)
    B.write_meta(d, {**meta, "target": "production"})
    with pytest.raises(B.BatchError, match="sandbox"):
        B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"], trial=True)
    assert not [w for w in env["sf"].writes if w[1] == "Product2"]


def test_created_by_is_recorded_and_upload_without_input_dir_ignores_input(env):
    d = B.create_batch(env["season"], "sandbox", env["connect"], input_path=env["im"], output_root=env["out"],
                       now=datetime(2026, 11, 12, 10, 0), created_by="ppic@x")
    assert B.read_meta(d)["created_by"] == "ppic@x"
    assert B.read_meta(make(env, 1)).get("created_by") is None
    latest = B.latest_batch(env["out"] / "F27")
    env["inbox"].mkdir()
    (env["inbox"] / "other.xlsx").write_bytes(b"newer IM")
    B.check_uploadable(latest, B.read_meta(latest), None)        # the dashboard does not look at Input/
    with pytest.raises(B.BatchError, match="IM baru"):
        B.check_uploadable(latest, B.read_meta(latest), env["inbox"])
    assert B.upload_batch(latest, "u@x", env["connect"])["status"] == B.DIUPLOAD


# ---- reps samples: uploaded separately from the main products ------------------------------------------------

def with_sample_list(env, colours=(("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"]),)):
    """The season's sample list next to the batches, as the dashboard stores it."""
    from test_build import sample_list
    folder = env["out"] / "F27"
    folder.mkdir(parents=True, exist_ok=True)
    return sample_list(folder, list(colours), "daftar_sample.json")


def skus_written(sf):
    return [w[2].get("SKU__c") for w in sf.writes if w[1] == "Product2" and w[0] == "POST"]


def test_main_upload_sends_no_samples_and_the_sample_upload_only_samples(env):
    with_sample_list(env)
    d = make(env)
    meta = B.read_meta(d)
    assert meta["samples_file"] == "daftar_sample.json" and (d / "daftar_sample.json").is_file()
    assert meta["sample"]["status"] == B.BELUM
    assert meta["dry_run_sample"]["insert"] == 1 and meta["dry_run"]["insert"] == 16

    meta = B.upload_batch(d, "u@x", env["connect"], input_dir=env["inbox"])
    assert meta["status"] == B.DIUPLOAD and meta["sample"]["status"] == B.BELUM
    main_skus = skus_written(env["sf"])
    assert main_skus and not any(s.endswith("-S") for s in main_skus)

    meta = B.upload_batch(d, "s@x", env["connect"], part=B.SAMPLE)
    assert meta["status"] == B.DIUPLOAD   # the main record is untouched
    sample = meta["sample"]
    assert sample["status"] == B.DIUPLOAD and sample["upload"]["by"] == "s@x"
    assert sample["upload"]["files"] == "upload_sample_1" and sample["upload"]["sent"] == 1
    new = skus_written(env["sf"])[len(main_skus):]
    assert new == ["K59Y2JW012-BLACK-S/M-S"]
    assert (d / "upload_sample_1" / "upload_log.xlsx").is_file()
    assert meta["upload"]["files"] == "upload_1"   # the main attempt keeps its own record

    again = B.upload_batch(d, "s@x", env["connect"], part=B.SAMPLE)   # a second time: updates, no new product
    assert again["sample"]["upload"]["attempt"] == 2 and len(again["sample"]["history"]) == 1
    assert skus_written(env["sf"])[len(main_skus) + 1:] == []


def held_by(env, bad_style, bad_color, colours):
    """A batch held by one bad S/M product (two prices for one NAME), with a sample list."""
    with_sample_list(env, colours)
    from test_build import set_yarns
    rows = sample_rows()
    rows[:0] = [product(bad_style, "S/M", bad_color, number=105, price=99, whs="BOTH"),
                status(bad_style, "S/M", "BOTH WHS", number=105)]
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])
    bad = env["tmp"] / "bad.xlsx"
    write_im(bad, rows)
    d = make(env, im=bad)
    assert B.read_meta(d)["status"] == B.DITAHAN
    return d


def test_samples_are_held_while_one_of_them_belongs_to_a_product_with_berat(env):
    d = held_by(env, "ALIANA CARDI COTTON", "BLACK",
                [("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"]),
                 ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])])
    meta = B.read_meta(d)
    # 19 Nov 2026: held per group, so the batch is not ditahan while FALL SAMPLE can still go
    assert meta["sample"]["status"] == B.BELUM and meta["sample"]["held"] == 1
    preview = B.sample_preview(d)
    assert (preview["total"], preview["held"]) == (2, 1)
    assert preview["held_list"] == [{"COLLECTION": "ESSENTIALS SAMPLE", "NAME": "ALIANA CARDI COTTON-BLACK-S/M",
                                     "KESALAHAN": "PRODUK_GANDA_BEDA_NILAI"}]
    with pytest.raises(B.BatchError, match="Reps sample ditahan: 1 sample"):   # every group, without a choice
        B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE)
    assert not skus_written(env["sf"])        # nothing goes, not even the clean BOO sample


def test_a_berat_finding_on_a_product_without_a_sample_does_not_hold_the_samples(env):
    d = held_by(env, "ALIANA CARDI COTTON", "BLACK", [("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"])])
    meta = B.read_meta(d)
    assert meta["sample"]["status"] == B.BELUM and meta["sample"]["held"] == 0
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE)
    assert meta["status"] == B.DITAHAN and meta["sample"]["status"] == B.DIUPLOAD   # main products still wait
    assert meta["sample"]["upload"]["sent"] == 1
    assert skus_written(env["sf"]) == ["K59Y2JW012-BLACK-S/M-S"]
    with pytest.raises(B.BatchError, match="ditahan"):
        B.upload_batch(d, "u@x", env["connect"])


def test_sample_upload_is_refused_without_samples_stale_or_while_another_runs(env):
    d = make(env)   # no sample list
    with pytest.raises(B.BatchError, match="Tidak ada reps sample"):
        B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE)
    assert B.read_meta(d)["sample"]["status"] == B.BELUM
    with_sample_list(env)
    old, new = make(env, 5), make(env, 6)
    with pytest.raises(B.BatchError, match="usang"):
        B.upload_batch(old, "u@x", env["connect"], part=B.SAMPLE)
    with pytest.raises(B.BatchError, match="Uji coba"):
        B.upload_batch(new, "u@x", env["connect"], trial=True, part=B.SAMPLE)
    meta = B.read_meta(new)
    B.write_meta(new, {**meta, "sample": {**meta["sample"], "status": B.SEDANG}})
    with pytest.raises(B.BatchError, match="sample"):   # no edit while the samples are being sent
        B.save_edit(new, "a@x", "step1", "STYLE__C", first_product(new), "X")
    with pytest.raises(B.BatchError, match="sedang"):    # and no second upload of either part
        B.check_uploadable(new, B.read_meta(new))
    with pytest.raises(B.BatchError, match="sedang"):
        B.check_sample_uploadable(new, B.read_meta(new))
    assert not skus_written(env["sf"])


def test_an_interrupted_sample_upload_becomes_partly_failed(env):
    with_sample_list(env)
    d = make(env)
    meta = B.read_meta(d)
    B.write_meta(d, {**meta, "sample": {"status": B.SEDANG, "upload": {"attempt": 1, "files": "upload_sample_1"},
                                         "history": []}})
    B.mark_interrupted(d.parent)
    meta = B.read_meta(d)
    assert meta["sample"]["status"] == B.SEBAGIAN and meta["sample"]["upload"]["interrupted"]
    assert meta["status"] == B.SIAP
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE)   # and it can be sent again
    assert meta["sample"]["status"] == B.DIUPLOAD and meta["sample"]["upload"]["attempt"] == 2


# ---- reps samples per collection (user, 19 Nov 2026) -----------------------------------------------------------

TWO_GROUPS = [("FALL", "BOO CREW CHUNKY", "YST BLACK", ["YST BLACK"]),
              ("ESSENTIALS COTTON", "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])]
BOO_SAMPLE, ALIANA_SAMPLE = "K59Y2JW012-BLACK-S/M-S", "ALIANA CARDI COTTON-BLACK-S/M"


def two_groups(env):
    """A clean batch with one sample in FALL SAMPLE (BOO) and one in ESSENTIALS SAMPLE (ALIANA)."""
    from test_build import set_yarns
    with_sample_list(env, TWO_GROUPS)
    rows = sample_rows()
    set_yarns(rows, "ALIANA CARDI COTTON", "BLACK", ["YCA BLACK - 1"])
    im = env["tmp"] / "two.xlsx"
    write_im(im, rows)
    return make(env, im=im)


def test_a_clean_sample_collection_goes_while_another_is_held(env):
    d = held_by(env, "ALIANA CARDI COTTON", "BLACK", TWO_GROUPS)
    meta = B.read_meta(d)
    assert meta["sample"]["status"] == B.BELUM and meta["sample"]["held"] == 1   # FALL can still go
    with pytest.raises(B.BatchError, match="ESSENTIALS SAMPLE"):
        B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["ESSENTIALS"])
    with pytest.raises(B.BatchError, match="Reps sample ditahan"):   # no choice: every group, as before
        B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE)
    with pytest.raises(B.BatchError, match="tidak ada"):
        B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["LUXE"])
    assert not skus_written(env["sf"])
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["fall sample"])
    assert skus_written(env["sf"]) == [BOO_SAMPLE]
    sample = meta["sample"]
    assert sample["upload"]["collections"] == ["FALL SAMPLE"] and sample["upload"]["sent"] == 1
    assert sample["collections"]["FALL SAMPLE"]["status"] == B.DIUPLOAD
    assert "ESSENTIALS SAMPLE" not in sample["collections"]
    assert sample["status"] == B.BELUM            # ESSENTIALS is not sent yet


def test_sample_collections_have_their_own_status_and_the_whole_is_done_when_all_are(env):
    d = two_groups(env)
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["ESSENTIALS"])
    assert meta["sample"]["status"] == B.BELUM
    assert list(meta["sample"]["collections"]) == ["ESSENTIALS SAMPLE"]
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["FALL"])
    assert meta["sample"]["status"] == B.DIUPLOAD
    assert {c: r["status"] for c, r in meta["sample"]["collections"].items()} == {
        "ESSENTIALS SAMPLE": B.DIUPLOAD, "FALL SAMPLE": B.DIUPLOAD}
    assert meta["sample"]["collections"]["FALL SAMPLE"]["attempt"] == 2
    again = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["FALL"])   # sent again
    assert again["sample"]["upload"]["attempt"] == 3 and again["sample"]["status"] == B.DIUPLOAD


def test_a_failed_sample_collection_is_partly_failed_and_so_is_the_whole(env):
    d = two_groups(env)
    env["sf"].fail.add(ALIANA_SAMPLE)
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE)   # both groups, ALIANA is refused
    groups = {c: r["status"] for c, r in meta["sample"]["collections"].items()}
    assert groups == {"FALL SAMPLE": B.DIUPLOAD, "ESSENTIALS SAMPLE": B.SEBAGIAN}
    assert meta["sample"]["status"] == B.SEBAGIAN
    env["sf"].fail.clear()
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["ESSENTIALS"])
    assert meta["sample"]["status"] == B.DIUPLOAD


def test_an_interrupted_sample_collection_upload_marks_its_collections(env):
    d = two_groups(env)
    meta = B.read_meta(d)
    B.write_meta(d, {**meta, "sample": {"status": B.SEDANG, "upload": {"attempt": 1, "files": "upload_sample_1",
                                                                         "collections": ["FALL SAMPLE"]},
                                         "history": []}})
    B.mark_interrupted(d.parent)
    sample = B.read_meta(d)["sample"]
    assert sample["status"] == B.SEBAGIAN and sample["collections"]["FALL SAMPLE"]["status"] == B.SEBAGIAN


def test_sample_preview_lists_each_collection(env):
    d = held_by(env, "ALIANA CARDI COTTON", "BLACK", TWO_GROUPS)
    rows = {r["collection"]: r for r in B.sample_preview(d)["collections"]}
    assert rows["FALL SAMPLE"] == {"collection": "FALL SAMPLE", "total": 1, "held": 0, "insert": 1, "update": 0,
                                   "status": B.BELUM, "finished_at": None}
    assert rows["ESSENTIALS SAMPLE"]["held"] == 1
    B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["FALL"])
    rows = {r["collection"]: r for r in B.sample_preview(d)["collections"]}
    assert rows["FALL SAMPLE"]["status"] == B.DIUPLOAD and rows["FALL SAMPLE"]["finished_at"]


def test_a_collection_choice_is_only_for_the_samples(env):
    d = two_groups(env)
    with pytest.raises(B.BatchError, match="reps sample"):
        B.upload_batch(d, "u@x", env["connect"], collections=["FALL"])


# ---- Essentials reps samples per Family: Cotton and Grassy apart (user, 19 Nov 2026) ---------------------------

def split_batch(env, bad=False):
    """A batch whose samples are ALIANA (ESSENTIALS COTTON), BRYCE (ESSENTIALS GRASSY) and JACK (FALL).
    ``bad``: ALIANA BLACK S/M has two prices, so its product has a BERAT finding."""
    from test_build import ESSENTIALS_SPLIT_SAMPLES, essentials_split_rows, essentials_split_season
    env["season"] = essentials_split_season(env["tmp"])
    with_sample_list(env, ESSENTIALS_SPLIT_SAMPLES)
    rows = essentials_split_rows()
    if bad:
        rows[:0] = [product("ALIANA CARDI COTTON", "S/M", "BLACK", number=105, price=99, whs="BOTH"),
                    status("ALIANA CARDI COTTON", "S/M", "BOTH WHS", number=105)]
    im = env["tmp"] / "split.xlsx"
    write_im(im, rows)
    return make(env, im=im)


def test_essentials_samples_are_chosen_per_family(env):
    d = split_batch(env)
    groups = [r["collection"] for r in B.sample_preview(d)["collections"]]
    assert groups == ["ESSENTIALS COTTON SAMPLE", "ESSENTIALS GRASSY SAMPLE", "FALL SAMPLE"]
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["essentials grassy"])
    assert meta["sample"]["upload"]["collections"] == ["ESSENTIALS GRASSY SAMPLE"]
    assert skus_written(env["sf"]) == ["K59Y2W106-NAVY-S/M-S"]
    assert meta["sample"]["status"] == B.BELUM
    # The collection name alone still means all of it: both Essentials groups.
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["ESSENTIALS"])
    assert meta["sample"]["upload"]["collections"] == ["ESSENTIALS COTTON SAMPLE", "ESSENTIALS GRASSY SAMPLE"]


def test_a_held_essentials_family_does_not_hold_the_other_one(env):
    d = split_batch(env, bad=True)
    assert B.read_meta(d)["sample"]["status"] == B.BELUM
    preview = B.sample_preview(d)
    assert preview["held_list"] == [{"COLLECTION": "ESSENTIALS COTTON SAMPLE", "NAME": "ALIANA CARDI COTTON-BLACK-S/M",
                                     "KESALAHAN": "PRODUK_GANDA_BEDA_NILAI"}]
    assert {r["collection"]: r["held"] for r in preview["collections"]} == {
        "ESSENTIALS COTTON SAMPLE": 1, "ESSENTIALS GRASSY SAMPLE": 0, "FALL SAMPLE": 0}
    with pytest.raises(B.BatchError, match="ESSENTIALS COTTON SAMPLE"):
        B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["ESSENTIALS"])
    assert not skus_written(env["sf"])
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["ESSENTIALS GRASSY", "FALL"])
    assert set(meta["sample"]["collections"]) == {"ESSENTIALS GRASSY SAMPLE", "FALL SAMPLE"}


def test_swatch_batches_live_apart_and_a_wip_season_is_not_uploaded(env):
    from test_build import swatch_season
    d = B.create_batch(swatch_season(env["tmp"]), "sandbox", env["connect"], input_path=env["im"],
                       output_root=env["out"], now=datetime(2026, 11, 16, 10, 0))
    assert d.parent.name == "F27 SWATCH"
    meta = B.read_meta(d)
    assert meta["status"] == B.SIAP and meta["dry_run"]["insert"] == 4   # 4 swatches: style + colour
    with pytest.raises(B.BatchError, match="WIP"):
        B.upload_batch(d, "u@x", env["connect"])
    assert B.read_meta(d)["status"] == B.SIAP
    assert not [w for w in env["sf"].writes if w[1] == "Product2"]


def test_a_wip_season_can_only_be_tried_on_sandbox(env):
    """WIP (swatches, 16 Nov 2026): no real upload, but a sandbox trial; the batch keeps its status."""
    from test_build import swatch_season
    d = B.create_batch(swatch_season(env["tmp"]), "sandbox", env["connect"], input_path=env["im"],
                       output_root=env["out"], now=datetime(2026, 11, 16, 10, 0))
    assert B.read_meta(d)["status"] == B.SIAP
    meta = B.upload_batch(d, "u@x", env["connect"], trial=True)
    assert meta["upload"]["trial"] and meta["upload"]["sent"] == 4
    assert meta["status"] == B.SIAP   # a trial never counts as the batch's upload
    assert [w for w in env["sf"].writes if w[1] == "Product2"]
    prod = B.create_batch(swatch_season(env["tmp"]), "production", env["connect"], input_path=env["im"],
                          output_root=env["out"], now=datetime(2026, 11, 16, 11, 0))
    with pytest.raises(B.BatchError, match="sandbox"):
        B.upload_batch(prod, "u@x", env["connect"], trial=True)


# ---- chosen products: upload per product with checkboxes (user, 20 Nov 2026) -----------------------------------

def keys_of(d, part=None):
    """Product key -> (collection, SKU, NAME) of a batch; ``part`` UTAMA or SAMPLE keeps one part."""
    index = index_products(B.load_templates(d))
    out = {}
    for key, p in index.items():
        if part is not None and B.is_sample(p["collection"]) != (part == B.SAMPLE):
            continue
        row = B.load_templates(d)[p["collection"]]["step1"].loc[p["step1"]]
        out[key] = (p["collection"], row["SKU__C"], row["NAME"])
    return out


def test_chosen_products_go_while_the_batch_is_held(env):
    d = held_by(env, "ALIANA CARDI COTTON", "BLACK", TWO_GROUPS)
    held = B.held_keys(d)
    clean = [k for k in keys_of(d, B.UTAMA) if k not in held]
    chosen = clean[:2]
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=chosen)
    assert sorted(skus_written(env["sf"])) == sorted(keys_of(d)[k][1] for k in chosen)
    assert meta["status"] == B.DITAHAN                 # the batch as a whole is not uploaded
    record = meta["pilihan"]
    assert record["status"] == B.DIUPLOAD and record["upload"]["by"] == "u@x"
    assert record["upload"]["files"] == "upload_pilihan_1" and record["upload"]["sent"] == 2
    assert record["upload"]["failed"] == 0 and record["upload"]["step"] == "selesai"
    assert (d / "upload_pilihan_1" / "upload_log.xlsx").is_file()
    assert B.chosen_keys_of(d, record["upload"]) == chosen
    status = B.product_statuses(d)
    assert {k: status[k]["status"] for k in chosen} == {k: "diupload" for k in chosen}
    assert status[chosen[0]]["files"] == "upload_pilihan_1" and status[chosen[0]]["by"] == "u@x"
    assert not set(status) - set(chosen)
    assert meta["sample"]["status"] == B.BELUM        # the samples keep their own record
    assert_upload_unlocked(d)


def test_a_product_with_a_berat_finding_cannot_be_chosen_nor_its_sample(env):
    d = held_by(env, "ALIANA CARDI COTTON", "BLACK", TWO_GROUPS)
    held = B.held_keys(d)
    names = {keys_of(d)[k][2] for k in held}
    assert names == {"ALIANA CARDI COTTON-BLACK-S/M"}          # the product and its sample
    assert {B.is_sample(keys_of(d)[k][0]) for k in held} == {True, False}
    clean = next(k for k in keys_of(d, B.UTAMA) if k not in held)
    for bad in held:
        with pytest.raises(B.BatchError, match="bermasalah berat"):
            B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=[clean, bad])
    assert not skus_written(env["sf"]) and "pilihan" not in B.read_meta(d)


def test_a_choice_must_name_products_of_the_batch(env):
    d = make(env)
    key = first_product(d)
    with pytest.raises(B.BatchError, match="tidak ada"):
        B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=[key, "X | Y"])
    with pytest.raises(B.BatchError, match="Pilih"):
        B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=[])
    with pytest.raises(B.BatchError, match="Pilih"):
        B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN)
    with pytest.raises(B.BatchError, match="hanya untuk upload terpilih"):
        B.upload_batch(d, "u@x", env["connect"], keys=[key])
    with pytest.raises(B.BatchError, match="Uji coba"):
        B.upload_batch(d, "u@x", env["connect"], trial=True, part=B.PILIHAN, keys=[key])
    with pytest.raises(B.BatchError, match="reps sample"):
        B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=[key], collections=["FALL"])
    assert not env["sf"].writes


def test_a_chosen_product_is_sent_once_with_its_edits(env):
    d = make(env)
    key = first_product(d)
    B.save_edit(d, "a@x", "step2", "UnitPrice", key, 65)
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=[key, key])
    assert meta["pilihan"]["upload"]["sent"] == 1 and meta["pilihan"]["upload"]["edits"] == 1
    assert skus_written(env["sf"]) == [keys_of(d)[key][1]]
    prices = {w[2]["UnitPrice"] for w in env["sf"].writes if w[1] == "PricebookEntry"}
    assert prices == {65}
    assert meta["status"] == B.SIAP                    # still open: the rest is not sent
    B.save_edit(d, "a@x", "step2", "UnitPrice", key, 66)   # and still editable


def test_a_failed_chosen_product_is_marked_and_can_be_sent_again(env):
    d = make(env)
    first, second = product_keys(d)[:2]
    env["sf"].fail = {keys_of(d)[first][2]}
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=[first, second])
    assert meta["pilihan"]["status"] == B.SEBAGIAN and meta["pilihan"]["upload"]["failed"] > 0
    status = B.product_statuses(d)
    assert (status[first]["status"], status[second]["status"]) == ("gagal", "diupload")
    env["sf"].fail = set()
    meta = B.upload_batch(d, "v@x", env["connect"], part=B.PILIHAN, keys=[first])
    assert meta["pilihan"]["status"] == B.DIUPLOAD and meta["pilihan"]["upload"]["attempt"] == 2
    assert len(meta["pilihan"]["history"]) == 1
    status = B.product_statuses(d)
    assert status[first] | {"at": None} == {"status": "diupload", "files": "upload_pilihan_2", "by": "v@x", "at": None}


def test_a_stop_after_writing_marks_every_chosen_product_failed(env, monkeypatch):
    d = make(env)
    chosen = product_keys(d)[:2]

    def broken(sf, season, templates, ids, apply, on_step, log):
        on_step("1 Product2")
        raise RuntimeError("koneksi putus")
    monkeypatch.setattr(B, "upload", broken)
    with pytest.raises(B.BatchError, match="koneksi putus"):
        B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=chosen)
    meta = B.read_meta(d)
    assert meta["pilihan"]["status"] == B.SEBAGIAN and "koneksi putus" in meta["pilihan"]["upload"]["error"]
    assert {B.product_statuses(d)[k]["status"] for k in chosen} == {"gagal"}
    assert meta["status"] == B.SIAP


def test_a_stop_before_writing_changes_no_product_status(env):
    d = make(env)
    chosen = product_keys(d)[:1]

    def no_connection(target):
        raise RuntimeError("login gagal")
    with pytest.raises(B.BatchError, match="login gagal"):
        B.upload_batch(d, "u@x", no_connection, part=B.PILIHAN, keys=chosen)
    meta = B.read_meta(d)
    assert meta["pilihan"]["status"] == B.BELUM and B.product_statuses(d) == {}


def test_an_interrupted_chosen_upload_marks_its_products(env):
    d = make(env)
    chosen = product_keys(d)[:2]
    folder = d / "upload_pilihan_1"
    folder.mkdir()
    (folder / B.CHOSEN_FILE).write_text(json.dumps(chosen))
    meta = B.read_meta(d)
    B.write_meta(d, {**meta, "pilihan": {"status": B.SEDANG, "history": [],
                                         "upload": {"attempt": 1, "files": "upload_pilihan_1", "by": "u@x"}}})
    with pytest.raises(B.BatchError, match="terpilih sedang berjalan"):
        B.check_uploadable(d, B.read_meta(d))
    with pytest.raises(B.BatchError, match="sedang berjalan"):
        B.save_edit(d, "a@x", "step2", "UnitPrice", chosen[0], 65)
    B.mark_interrupted(d.parent)
    meta = B.read_meta(d)
    assert meta["pilihan"]["status"] == B.SEBAGIAN and meta["pilihan"]["upload"]["interrupted"]
    assert {B.product_statuses(d)[k]["status"] for k in chosen} == {"terputus"}
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=chosen)   # and they can go again
    assert meta["pilihan"]["status"] == B.DIUPLOAD and meta["pilihan"]["upload"]["attempt"] == 2


def test_a_chosen_upload_waits_for_the_other_uploads_and_they_for_it(env):
    """The checks the dashboard runs before it starts an upload (the upload lock does the rest)."""
    d = two_groups(env)
    meta = B.read_meta(d)
    sample_running = {**meta, "sample": {"status": B.SEDANG, "upload": {}, "history": []}}
    with pytest.raises(B.BatchError, match="sedang berjalan"):
        B.check_pilihan_uploadable(d, sample_running, product_keys(d)[:1])
    chosen_running = {**meta, "pilihan": {"status": B.SEDANG, "upload": {}, "history": []}}
    with pytest.raises(B.BatchError, match="sedang berjalan"):
        B.check_sample_uploadable(d, chosen_running)
    with pytest.raises(B.BatchError, match="terpilih sedang berjalan"):
        B.check_uploadable(d, chosen_running)
    assert B.running_part(chosen_running) == B.PILIHAN and B.running_part(meta) is None


def test_samples_can_be_chosen_one_by_one(env):
    d = two_groups(env)
    samples = keys_of(d, B.SAMPLE)
    boo = next(k for k, (_, sku, _) in samples.items() if sku == BOO_SAMPLE)
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.PILIHAN, keys=[boo])
    assert skus_written(env["sf"]) == [BOO_SAMPLE]
    assert meta["sample"]["status"] == B.BELUM and meta["status"] == B.SIAP
    assert B.product_statuses(d)[boo]["status"] == "diupload"


def test_every_official_upload_records_the_status_of_its_products(env):
    d = two_groups(env)
    B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE, collections=["FALL"])
    status = B.product_statuses(d)
    assert set(status) == {k for k, (c, _, _) in keys_of(d, B.SAMPLE).items() if c == "FALL SAMPLE"}
    assert next(iter(status.values()))["files"] == "upload_sample_1"
    B.upload_batch(d, "u@x", env["connect"])
    status = B.product_statuses(d)
    assert all(status[k]["status"] == "diupload" and status[k]["files"] == "upload_1" for k in keys_of(d, B.UTAMA))


def test_a_trial_records_no_product_status(env):
    d = held_by(env, "ALIANA CARDI COTTON", "BLACK", TWO_GROUPS)
    B.upload_batch(d, "u@x", env["connect"], trial=True)
    assert B.product_statuses(d) == {}


def test_product_status_can_be_filled_from_an_earlier_log(env):
    d = two_groups(env)
    meta = B.upload_batch(d, "u@x", env["connect"], part=B.SAMPLE)
    (d / B.PRODUCT_STATUS_FILE).unlink()                    # an upload made before the status file existed
    B.record_from_log(d, meta["sample"]["upload"])
    assert set(B.product_statuses(d)) == set(keys_of(d, B.SAMPLE))
