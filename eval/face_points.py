"""What happens when the live camera sees a face, although no training video had any face points?

A face is placed on every recording in a natural position (from the nose, in shoulder widths) and scored with the
shipped model. The recordings were also used for training, so only the difference between the rows means something.
"""

import json
from pathlib import Path

import numpy as np
import onnxruntime as ort

from train.dataset import load
from train.points import BODY_AT, FACE_AT

# x, y from the nose for each point in train.points.FACE, for a face about 0.45 shoulder widths wide.
PLACES = np.array([[-.08, .13], [.08, .13], [0, .10], [0, .17], [0, .13], [0, .135], [-.06, .13], [.06, .13],
                   [-.17, -.18], [-.11, -.21], [-.05, -.18], [.05, -.18], [.11, -.21], [.17, -.18],
                   [-.14, -.11], [-.05, -.11], [.05, -.11], [.14, -.11], [0, 0], [0, .28]], np.float32)
_, x, y, words = load()
session = ort.InferenceSession("public/model/signs.onnx")
info = json.loads(Path("public/model/info.json").read_text(encoding="utf-8"))


def score(frames: np.ndarray) -> dict:
    scores = np.concatenate([session.run(None, {"frames": one[None].astype(np.float32)})[0] for one in frames])
    scaled = scores / info["temperature"]
    p = np.exp(scaled - scaled.max(1, keepdims=True))
    p /= p.sum(1, keepdims=True)
    shown = p.max(1) >= info["threshold"]
    right = p.argmax(1) == y
    return {"right": round(float(right.mean()), 3), "shown": round(float(shown.mean()), 3),
            "right_when_shown": round(float(right[shown].mean()), 3)}


with_face = x.copy()
with_face[:, :, FACE_AT:, :2] = x[:, :, BODY_AT:BODY_AT + 1, :2] + PLACES
with_face[:, :, FACE_AT:, 2] = 1
out = {"videos": len(x), "face_points_seen_in_training": round(float(x[:, :, FACE_AT:, 2].mean()), 5),
       "without_face_points": score(x), "with_face_points": score(with_face)}
Path("results/face-points.json").write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
print(json.dumps(out, indent=1))
