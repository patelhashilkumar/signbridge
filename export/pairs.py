"""Saves 20 real sequences before and after cleaning, for the browser code to match. python -m export.pairs"""

import json
from pathlib import Path

import numpy as np

from train.normalise import normalise


def main() -> None:
    files = sorted(Path("data/landmarks").glob("*.npz"))
    picked = files[:: max(1, len(files) // 20)][:20]
    pairs = []
    for file in picked:
        z = np.load(file)
        clean = normalise(z["points"], z["mask"], float(z["aspect"]))
        pairs.append({"aspect": float(z["aspect"]), "xy": z["points"][:, :, :2].astype(float).round(5).tolist(),
                      "seen": z["mask"].astype(int).tolist(), "clean": None})
        # Clean the rounded numbers, which are the ones in the file.
        rounded = np.zeros_like(z["points"], dtype=float)
        rounded[:, :, :2] = np.array(pairs[-1]["xy"])
        clean = normalise(rounded, z["mask"], float(z["aspect"]))
        pairs[-1]["clean"] = clean.astype(float).round(5).tolist()
    Path("web/test/pairs.json").write_text(json.dumps(pairs), encoding="utf-8")
    print(len(pairs), "pairs,", Path("web/test/pairs.json").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
