"""Small random changes to training sequences, all on the GPU, a batch at a time."""

import torch

from train.points import BODY_AT, FACE_AT, POINTS

# Where each point goes in a mirror: hands swap, and left and right of the body and face swap.
_body = [0, 2, 1, 4, 3, 6, 5, 8, 7, 10, 9, 11]
_face = [1, 0, 2, 3, 4, 5, 7, 6, 13, 12, 11, 10, 9, 8, 17, 16, 15, 14, 18, 19]
MIRROR = [*range(21, 42), *range(21), *(BODY_AT + i for i in _body), *(FACE_AT + i for i in _face)]
assert sorted(MIRROR) == list(range(POINTS))


def stretch_time(x: torch.Tensor, amount: float = 0.25) -> torch.Tensor:
    """Plays each sequence with an uneven speed and slightly different start and end."""
    batch, time = x.shape[:2]
    line = torch.linspace(0, 1, time, device=x.device).expand(batch, -1)
    start = torch.rand(batch, 1, device=x.device) * 0.1
    end = 1 - torch.rand(batch, 1, device=x.device) * 0.1
    bend = 1 + (torch.rand(batch, 1, device=x.device) * 2 - 1) * amount
    at = (start + line**bend * (end - start)) * (time - 1)
    low = at.floor().long().clamp(max=time - 1)
    high = (low + 1).clamp(max=time - 1)
    rows = torch.arange(batch, device=x.device)[:, None]
    a, b, part = x[rows, low], x[rows, high], (at - low)[..., None, None]
    seen_a, seen_b = a[..., 2:], b[..., 2:]
    share = torch.where(seen_a * seen_b > 0, part, (part >= 0.5).float())
    out = a * (1 - share) + b * share
    return torch.cat([out[..., :2] * (out[..., 2:] > 0.5), (out[..., 2:] > 0.5).float()], -1)


def augment(x: torch.Tensor, mirror: float = 0.0) -> torch.Tensor:
    batch, device = len(x), x.device
    x = stretch_time(x)
    if mirror:
        flip = torch.rand(batch, device=device) < mirror
        other = x[:, :, MIRROR] * torch.tensor([-1.0, 1.0, 1.0], device=device)
        x = torch.where(flip[:, None, None, None], other, x)
    seen = x[..., 2:]
    angle = (torch.rand(batch, device=device) * 2 - 1) * 0.2  # about 11 degrees
    size = 1 + (torch.rand(batch, 2, device=device) * 2 - 1) * 0.15
    cos, sin = angle.cos(), angle.sin()
    turn = torch.stack([torch.stack([cos, -sin], -1), torch.stack([sin, cos], -1)], -2) * size[:, None]
    xy = torch.einsum("btpd,bed->btpe", x[..., :2], turn)
    xy = xy + torch.randn(batch, 1, 1, 2, device=device) * 0.05 + torch.randn_like(xy) * 0.01
    # Cameras lose points: drop a whole hand for a moment, the face now and then, and single points.
    keep = (torch.rand(*seen.shape[:3], 1, device=device) > 0.03).float()
    time = torch.arange(x.shape[1], device=device)[None]
    for part in (slice(0, 21), slice(21, 42)):
        start = torch.randint(0, x.shape[1], (batch, 1), device=device)
        length = torch.randint(0, 10, (batch, 1), device=device)
        lost = (time >= start) & (time < start + length)
        keep[:, :, part] *= (~lost).float()[:, :, None, None]
    keep[:, :, FACE_AT:] *= (torch.rand(batch, 1, 1, 1, device=device) > 0.15).float()
    seen = seen * keep
    return torch.cat([xy * seen, seen], -1)
