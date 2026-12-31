import json
from pathlib import Path

from train.dataset import label_of, official_split, session_rounds


def test_no_clothes_appear_in_both_parts_of_a_round():
    sessions = json.loads(Path("data/sessions.json").read_text(encoding="utf-8"))
    tested = []
    for split in session_rounds():
        clothes = {part: {sessions[n]["clothes"] for n in names} for part, names in split.items()}
        assert not clothes["train"] & clothes["test"]
        assert {label_of(n) for n in split["train"]} >= {label_of(n) for n in split["test"]}
        tested += split["test"]
    assert sorted(tested) == sorted(sessions)  # every video is tested exactly once


def test_the_official_split_is_complete_and_does_not_overlap():
    split = official_split()
    names = [n for part in split.values() for n in part]
    assert len(names) == len(set(names)) == 958
    assert len({label_of(n) for n in names}) == 50
