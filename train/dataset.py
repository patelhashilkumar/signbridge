"""Loads the cleaned sequences and the splits."""

import json
from functools import lru_cache
from pathlib import Path

import numpy as np

from train.normalise import normalise

LISTS = Path("data/lists")
LANDMARKS = Path("data/landmarks")
CACHE = Path("data/clean.npz")


def label_of(name: str) -> str:
    """"Animals/1. Dog/MVI_1.MOV" -> "Dog"."""
    word = name.split("/")[1].split(". ", 1)[1].strip()
    word = {"big large": "big / large", "small little": "small / little"}.get(word, word)
    return word[0].upper() + word[1:]


def file_of(name: str) -> Path:
    return LANDMARKS / (name.replace("/", "__").rsplit(".", 1)[0] + ".npz")


def official_split() -> dict[str, list[str]]:
    return {s: sorted({x.strip() for x in (LISTS / f"{s}.txt").read_text(encoding="utf-8").splitlines() if x.strip()})
            for s in ("train", "val", "test")}


def session_rounds() -> list[dict[str, list[str]]]:
    """Five rounds. In each, the test videos show clothes that no training video shows. See SPLITS.md."""
    rounds = json.loads(Path("data/sessions.json").read_text(encoding="utf-8"))
    return [{"train": [n for n, s in rounds.items() if s["round"] != i], "test": [n for n, s in rounds.items() if s["round"] == i]} for i in range(5)]


@lru_cache(1)
def load() -> tuple[dict[str, int], np.ndarray, np.ndarray, list[str]]:
    """Name -> row, sequences (N, 48, 74, 3), labels, and the words in label order."""
    names = sorted(n for part in official_split().values() for n in part)
    words = sorted({label_of(n) for n in names})
    if not CACHE.exists():
        kept, rows = [], []
        for name in names:
            if not file_of(name).exists():
                continue
            z = np.load(file_of(name))
            clean = normalise(z["points"], z["mask"], float(z["aspect"])) if len(z["points"]) else None
            if clean is not None:
                kept.append(name)
                rows.append(clean)
        np.savez_compressed(CACHE, names=np.array(kept), x=np.array(rows, np.float32))
    saved = np.load(CACHE)
    index = {str(n): i for i, n in enumerate(saved["names"])}
    return index, saved["x"], np.array([words.index(label_of(n)) for n in index]), words
