"""One cleaning step for training and for the browser. web/src/normalise.ts must give the same numbers.

In:  points (T, 74, 3) as MediaPipe gives them (0 to 1 across the picture), mask (T, 74), and width / height.
Out: (48, 74, 3): x, y in shoulder widths from the middle of the shoulders, and 1 where the point was seen.
MediaPipe's depth (z) is a rough guess from one camera, so it is left out.
"""

import numpy as np

from train.points import LEFT_SHOULDER, POINTS, RIGHT_SHOULDER

FRAMES = 48
HANDS = 42


def normalise(points: np.ndarray, mask: np.ndarray, aspect: float) -> np.ndarray | None:
    """None when no hand or no shoulders were seen."""
    points, mask = np.asarray(points, np.float64), np.asarray(mask, bool)
    seen = np.flatnonzero(mask[:, :HANDS].any(axis=1))
    if len(seen) == 0:
        return None
    points, mask = points[seen[0] : seen[-1] + 1], mask[seen[0] : seen[-1] + 1]
    xy = points[:, :, :2] * np.array([aspect, 1.0])  # so that one step is as long across as it is down

    both = mask[:, LEFT_SHOULDER] & mask[:, RIGHT_SHOULDER]
    if not both.any():
        return None
    left, right = xy[both, LEFT_SHOULDER], xy[both, RIGHT_SHOULDER]
    centre = ((left + right) / 2).mean(axis=0)
    width = np.hypot(*(left - right).T).mean()
    if width < 1e-6:
        return None
    xy = (xy - centre) / width

    out = np.zeros((FRAMES, POINTS, 3))
    last = len(xy) - 1
    for i in range(FRAMES):
        at = i * last / (FRAMES - 1)
        a = min(int(np.floor(at)), last)
        b = min(a + 1, last)
        part = at - a
        for p in range(POINTS):
            if mask[a, p] and mask[b, p]:
                out[i, p, :2] = xy[a, p] * (1 - part) + xy[b, p] * part
            elif mask[a, p] and part < 0.5:
                out[i, p, :2] = xy[a, p]
            elif mask[b, p] and part >= 0.5:
                out[i, p, :2] = xy[b, p]
            else:
                continue
            out[i, p, 2] = 1
    return out.astype(np.float32)
