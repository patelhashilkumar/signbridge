"""What happens with a sign that is not one of the 50? Trains on 40 words and shows the model the other 10.

python -m eval.unknown
"""

import json
from pathlib import Path

import numpy as np

from export.onnx_model import KIND, soften
from train import run
from train.dataset import label_of, load, official_split


def main() -> None:
    words = load()[3]
    facts = json.loads(Path("results/sureness.json").read_text(encoding="utf-8"))
    order = np.random.default_rng(0).permutation(words)
    known, unknown = [], []
    for group in np.split(order, 5):
        split = official_split()
        left_out = {n for part in split.values() for n in part if label_of(n) in group}
        parts = {"train": [n for n in split["train"] if n not in left_out], "val": [n for n in split["val"] if n not in left_out],
                 "test": [n for n in split["test"] if n not in left_out], "unknown": [n for n in split["test"] if n in left_out]}
        _, chance, _, _ = run.fit(KIND, parts, 0)
        known += list(soften(chance["test"], facts["temperature"]).max(1))
        unknown += list(soften(chance["unknown"], facts["temperature"]).max(1))
    out = {"threshold": facts["threshold"], "unknown_signs": len(unknown),
           "unknown_shown_as_a_word": round(float(np.mean(np.array(unknown) >= facts["threshold"])), 3),
           "known_shown_as_a_word": round(float(np.mean(np.array(known) >= facts["threshold"])), 3)}
    Path("results/unknown.json").write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main()
