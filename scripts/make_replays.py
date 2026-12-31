"""One real recording for each word, as points only, for the replay on the home page.

Picks the recording closest to the average of its word. Writes 24 frames x 74 points x (x, y) as 16-bit numbers,
in thousandths of a shoulder width. -32768 means "not seen". Source: INCLUDE by AI4Bharat, CC BY 4.0.
"""

import json
from pathlib import Path

import numpy as np

from train.dataset import load

EVERY = 2
ROOT = Path(__file__).parent.parent
_, x, y, words = load()
picked = []
for label in range(len(words)):
    rows = x[y == label]
    seen = rows[..., 2:]
    average = (rows[..., :2] * seen).sum(0) / np.maximum(seen.sum(0), 1)
    far = (((rows[..., :2] - average) ** 2) * seen).sum((1, 2, 3)) / seen.sum((1, 2, 3))
    hands = rows[:, :, :42, 2].reshape(len(rows), 48, 2, 21).max(-1).mean((1, 2))
    best = rows[np.argmin(far - 0.5 * hands)]
    clip = np.where(best[..., 2:] > 0, np.clip(best[..., :2] * 1000, -32000, 32000), -32768)
    picked.append(clip[::EVERY].astype("<i2"))
out = np.stack(picked)
(ROOT / "public/model/replays.bin").write_bytes(out.tobytes())
info = json.loads((ROOT / "public/model/info.json").read_text())
assert info["words"] == words
print(out.shape, out.nbytes)
