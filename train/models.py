import math

import torch
from torch import nn

from train.normalise import FRAMES
from train.points import POINTS


class Features(nn.Module):
    """Positions, whether each point was seen, and how far each point moved since the frame before."""

    size = POINTS * 5

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        xy, seen = x[..., :2], x[..., 2:]
        both = seen[:, 1:] * seen[:, :-1]
        step = (xy[:, 1:] - xy[:, :-1]) * both * 5
        step = torch.cat([torch.zeros_like(step[:, :1]), step], 1)
        return torch.cat([xy, seen, step], -1).flatten(2)


class Gru(nn.Module):
    """The simple model."""

    def __init__(self, words: int, size: int = 96):
        super().__init__()
        self.features = Features()
        self.inward = nn.Sequential(nn.Linear(Features.size, size), nn.LayerNorm(size), nn.ReLU(), nn.Dropout(0.3))
        self.gru = nn.GRU(size, size, batch_first=True, bidirectional=True)
        self.out = nn.Sequential(nn.Dropout(0.4), nn.Linear(size * 2, words))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.out(self.gru(self.inward(self.features(x)))[0].mean(1))


class Block(nn.Module):
    """A plain transformer layer, written out so that it exports cleanly to ONNX."""

    def __init__(self, size: int, heads: int, drop: float):
        super().__init__()
        self.heads = heads
        self.first, self.second = nn.LayerNorm(size), nn.LayerNorm(size)
        self.ask, self.back = nn.Linear(size, size * 3), nn.Linear(size, size)
        self.wide = nn.Sequential(nn.Linear(size, size * 2), nn.GELU(), nn.Dropout(drop), nn.Linear(size * 2, size))
        self.drop = nn.Dropout(drop)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        batch, time, size = x.shape
        q, k, v = self.ask(self.first(x)).reshape(batch, time, 3, self.heads, size // self.heads).permute(2, 0, 3, 1, 4).unbind(0)
        weight = self.drop((q @ k.transpose(-2, -1) / math.sqrt(size // self.heads)).softmax(-1))
        x = x + self.drop(self.back((weight @ v).transpose(1, 2).reshape(batch, time, size)))
        return x + self.drop(self.wide(self.second(x)))


class Transformer(nn.Module):
    def __init__(self, words: int, size: int = 160, layers: int = 3, heads: int = 4, drop: float = 0.25):
        super().__init__()
        self.features = Features()
        self.inward = nn.Sequential(nn.Linear(Features.size, size), nn.LayerNorm(size))
        self.smooth = nn.Conv1d(size, size, 5, padding=2, groups=size)
        self.place = nn.Parameter(torch.randn(1, FRAMES, size) * 0.02)
        self.blocks = nn.Sequential(*[Block(size, heads, drop) for _ in range(layers)])
        self.out = nn.Sequential(nn.LayerNorm(size), nn.Dropout(0.4), nn.Linear(size, words))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.inward(self.features(x))
        x = x + self.smooth(x.transpose(1, 2)).transpose(1, 2) + self.place
        return self.out(self.blocks(x).mean(1))


MODELS = {"gru": Gru, "transformer": Transformer}
