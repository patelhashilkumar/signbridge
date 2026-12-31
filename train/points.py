"""Which MediaPipe points are used, in this order: left hand 21, right hand 21, upper body 12, face 20."""

BODY = [0, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24, 7]  # nose, shoulders, elbows, wrists, index fingers, hips, ear
FACE = [61, 291, 0, 17, 13, 14, 78, 308,  # mouth
        70, 105, 107, 336, 334, 300,  # eyebrows
        33, 133, 362, 263,  # eye corners
        1, 152]  # nose tip and chin
POINTS = 21 + 21 + len(BODY) + len(FACE)
LEFT, RIGHT, BODY_AT, FACE_AT = 0, 21, 42, 42 + len(BODY)
LEFT_SHOULDER, RIGHT_SHOULDER = BODY_AT + 1, BODY_AT + 2
assert POINTS == 74

POSE_LEFT_WRIST, POSE_RIGHT_WRIST = 15, 16


def hand_slots(wrists: list[tuple[float, float]], left: tuple[float, float] | None,
               right: tuple[float, float] | None, labels: list[str]) -> list[int | None]:
    """Which slot (0 left, 1 right) each found hand belongs to, or None to drop it.

    The body model knows which wrist is which, so the nearest wrist decides. MediaPipe's own left/right label is
    only used when no body is visible. web/src/points.ts does exactly the same.
    """
    if left is None or right is None:
        guess = [0 if label == "Left" else 1 for label in labels]
        return [g if g not in guess[:i] else None for i, g in enumerate(guess)]

    def far(a, b):
        return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2

    if len(wrists) == 1:
        return [0 if far(wrists[0], left) <= far(wrists[0], right) else 1]
    if len(wrists) == 2:
        straight = far(wrists[0], left) + far(wrists[1], right)
        crossed = far(wrists[0], right) + far(wrists[1], left)
        return [0, 1] if straight <= crossed else [1, 0]
    return []
