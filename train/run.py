"""Trains both models on both splits with three seeds. python -m train.run        about 25 minutes on a laptop GPU"""

import argparse
import json
import time
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from torch import nn

from train.augment import augment
from train.dataset import load, official_split, session_rounds
from train.models import MODELS

SEEDS = (0, 1, 2)


def fit(kind: str, split: dict[str, list[str]], seed: int, epochs: int = 100, mirror: float = 0.3, device: str | None = None):
    """Returns the model and its scores. With a "val" part, that picks the epoch. Without one, the last epoch is used."""
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")
    torch.manual_seed(seed)
    index, x, y, words = load()
    parts = {}
    for name, files in split.items():
        rows = [index[f] for f in files if f in index]
        parts[name] = (torch.tensor(x[rows], device=device), torch.tensor(y[rows], device=device), [f for f in files if f in index])
    train_x, train_y, _ = parts["train"]
    model = MODELS[kind](len(words)).to(device)
    adam = torch.optim.AdamW(model.parameters(), lr=1.5e-3, weight_decay=0.05)
    batch = 64
    steps = epochs * max(1, len(train_x) // batch)
    plan = torch.optim.lr_scheduler.OneCycleLR(adam, 1.5e-3, total_steps=steps, pct_start=0.15)
    loss_of = nn.CrossEntropyLoss(label_smoothing=0.1)
    best, kept = -1.0, None
    for epoch in range(epochs):
        model.train()
        order = torch.randperm(len(train_x), device=device)
        for i in range(max(1, len(train_x) // batch)):
            rows = order[i * batch : (i + 1) * batch]
            adam.zero_grad(set_to_none=True)
            loss_of(model(augment(train_x[rows], mirror)), train_y[rows]).backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            adam.step()
            plan.step()
        if "val" in parts and (epoch % 3 == 2 or epoch == epochs - 1):
            # The validation part picks the epoch. The test part is only read once, below.
            model.eval()
            with torch.no_grad():
                val_x, val_y, _ = parts["val"]
                scores = model(val_x)
                value = (scores.argmax(1) == val_y).float().mean().item() - nn.functional.cross_entropy(scores, val_y).item() * 0.01
            if value > best:
                best, kept = value, {k: v.detach().clone() for k, v in model.state_dict().items()}
    if kept:
        model.load_state_dict(kept)
    model.eval()
    with torch.no_grad():
        chance = {name: model(part[0]).softmax(1).cpu().numpy() for name, part in parts.items()}
    truth = {name: part[1].cpu().numpy() for name, part in parts.items()}
    return model.cpu(), chance, truth, {name: part[2] for name, part in parts.items()}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=100)
    args = parser.parse_args()
    words = load()[3]
    # In the standard split, the same people in the same clothes are in training and test.
    splits = {"standard": [official_split()], "new_sessions": session_rounds()}
    out = {"words": len(words), "seeds": len(SEEDS), "epochs": args.epochs, "scores": {}}
    Path("results").mkdir(exist_ok=True)
    kept = {}
    for split_name, rounds in splits.items():
        for kind in MODELS:
            started, right, confused = time.time(), [], Counter()
            for seed in SEEDS:
                hits, count = 0, 0
                for number, split in enumerate(rounds):
                    _model, chance, truth, _files = fit(kind, split, seed, args.epochs)
                    guess = chance["test"].argmax(1)
                    hits, count = hits + int((guess == truth["test"]).sum()), count + len(guess)
                    confused.update((words[t], words[g]) for t, g in zip(truth["test"], guess, strict=True) if t != g)
                    kept[f"{split_name}/{kind}/{seed}/{number}"] = np.concatenate([truth["test"][:, None], chance["test"]], 1)
                right.append(hits / count)
            out["scores"][f"{split_name}/{kind}"] = {
                "tested": count, "accuracy": round(float(np.mean(right)), 4), "spread": round(float(np.std(right)), 4), "each_seed": [round(r, 4) for r in right],
                "most_confused": [{"sign": a, "taken_for": b, "times": n} for (a, b), n in confused.most_common(8)]}
            print(split_name, kind, out["scores"][f"{split_name}/{kind}"]["each_seed"], f"{time.time() - started:.0f}s", flush=True)
            Path("results/training.json").write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
            Path("train/runs").mkdir(exist_ok=True)
            np.savez_compressed("train/runs/chances.npz", **kept)


if __name__ == "__main__":
    main()
