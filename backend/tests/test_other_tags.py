"""The tags under Other, as they are stored (repo.tag_list)."""
import pytest

from app import repo


def test_one_to_a_line_in_capitals():
    assert repo.tag_list(" fair  isle, Flag\nFLAG\n") == "FAIR ISLE\nFLAG"
    assert repo.tag_list(["car", " ", "boat"]) == "CAR\nBOAT"


def test_nothing_is_null():
    assert repo.tag_list(None) is None
    assert repo.tag_list(" ,\n") is None


def test_limits():
    with pytest.raises(ValueError):
        repo.tag_list([f"TAG {n}" for n in range(repo.TAGS_MAX + 1)])
    with pytest.raises(ValueError):
        repo.tag_list("X" * (repo.TAG_LONGEST + 1))
