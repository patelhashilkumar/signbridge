"""How often no hand was found between the first and the last moment that one was. python -m eval.lost_hands

Needs data/landmarks from data/extract.py.
"""

import json
from pathlib import Path

import numpy as np

if __name__ == "__main__":
    lost = total = 0
    for path in Path("data/landmarks").glob("*.npz"):
        seen = np.load(path)["mask"][:, :42].any(axis=1)
        if seen.any():
            first, last = np.flatnonzero(seen)[[0, -1]]
            lost, total = lost + int((~seen[first : last + 1]).sum()), total + int(last - first + 1)
    out = {"frames": total, "without_a_hand": lost, "share": round(lost / total, 3)}
    Path("results/lost-hands.json").write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
    print(out)
