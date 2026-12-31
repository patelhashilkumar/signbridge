import numpy as np
import pytest

from train.normalise import FRAMES, normalise
from train.points import POINTS, hand_slots

RNG = np.random.default_rng(0)


def sequence(frames=30):
    points = RNG.uniform(0.2, 0.8, (1, POINTS, 3)) + np.cumsum(RNG.normal(0, 0.005, (frames, POINTS, 3)), axis=0)
    points[:, 43, :2], points[:, 44, :2] = [0.6, 0.5], [0.4, 0.5]
    return points, np.ones((frames, POINTS), bool)


def test_moving_closer_or_sideways_changes_nothing():
    points, mask = sequence()
    same = normalise(points, mask, 1.78)
    assert same.shape == (FRAMES, POINTS, 3)
    closer = 0.5 + (points - 0.5) * 1.7
    aside = points + np.array([0.13, -0.05, 0])
    assert np.allclose(same, normalise(closer, mask, 1.78), atol=1e-5)
    assert np.allclose(same, normalise(aside, mask, 1.78), atol=1e-5)


def test_the_picture_shape_does_not_matter():
    points, mask = sequence()
    wide = points * np.array([0.5, 1, 1])  # the same scene in a picture that is twice as wide
    assert np.allclose(normalise(points, mask, 1.0), normalise(wide, mask, 2.0), atol=1e-5)


def test_a_missing_hand_is_zeros_and_marked():
    points, mask = sequence()
    mask[:, :21] = False
    out = normalise(points, mask, 1.0)
    assert (out[:, :21] == 0).all()
    assert (out[:, 21:42, 2] == 1).all()


def test_only_the_part_with_a_hand_is_used():
    points, mask = sequence()
    longer = np.concatenate([points[:1]] * 9 + [points] + [points[-1:]] * 5)
    rest = np.concatenate([mask[:1]] * 9 + [mask] + [mask[-1:]] * 5)
    rest[:9, :42] = rest[-5:, :42] = False
    assert np.allclose(normalise(points, mask, 1.0), normalise(longer, rest, 1.0), atol=1e-5)


def test_nothing_to_use_gives_none():
    points, mask = sequence()
    no_hands = mask.copy()
    no_hands[:, :42] = False
    no_body = mask.copy()
    no_body[:, 43] = False
    assert normalise(points, no_hands, 1.0) is None
    assert normalise(points, no_body, 1.0) is None


@pytest.mark.parametrize(("wrists", "expected"), [
    ([(0.9, 0.5)], [0]), ([(0.1, 0.5)], [1]), ([(0.1, 0.5), (0.9, 0.5)], [1, 0]), ([], [])])
def test_hands_go_to_the_nearest_wrist(wrists, expected):
    assert hand_slots(wrists, (0.8, 0.5), (0.2, 0.5), ["Left"] * len(wrists)) == expected


def test_without_a_body_the_label_decides():
    assert hand_slots([(0, 0), (1, 1)], None, None, ["Right", "Left"]) == [1, 0]
    assert hand_slots([(0, 0), (1, 1)], None, None, ["Left", "Left"]) == [0, None]
