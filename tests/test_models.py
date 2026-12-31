import torch

from train.augment import MIRROR, augment
from train.models import MODELS


def sequences(batch=4):
    x = torch.randn(batch, 48, 74, 3)
    x[..., 2] = (torch.rand(batch, 48, 74) > 0.2).float()
    x[..., :2] *= x[..., 2:]
    return x


def test_models_are_small_and_give_a_score_for_each_word():
    for make in MODELS.values():
        model = make(50)
        assert model(sequences()).shape == (4, 50)
        assert sum(p.numel() for p in model.parameters()) < 1_000_000


def test_changes_keep_missing_points_at_zero():
    out = augment(sequences(), mirror=0.5)
    assert out.shape == (4, 48, 74, 3)
    assert set(out[..., 2].unique().tolist()) <= {0.0, 1.0}
    assert (out[..., :2][out[..., 2] == 0] == 0).all()


def test_a_mirror_of_a_mirror_is_the_original():
    x = sequences()
    assert torch.equal(x[:, :, MIRROR][:, :, MIRROR], x)
