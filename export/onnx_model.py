"""Trains the model that is shipped on every video, sets how sure it must be, and writes it for the browser.

python -m export.onnx_model
"""

import json
from pathlib import Path

import numpy as np
import onnxruntime
import torch

from train.dataset import load, session_rounds
from train.run import SEEDS, fit

KIND, WANTED_RIGHT = "transformer", 0.9


def soften(chance: np.ndarray, temperature: float) -> np.ndarray:
    scores = np.log(np.clip(chance, 1e-12, 1)) / temperature
    scores = np.exp(scores - scores.max(1, keepdims=True))
    return scores / scores.sum(1, keepdims=True)


def choose(rows: np.ndarray) -> tuple[float, float]:
    """The temperature that fits best, and how sure the model must be so that 9 in 10 shown words are right."""
    truth, chance = rows[:, 0].astype(int), rows[:, 1:]
    losses = {t: -np.log(soften(chance, t)[np.arange(len(truth)), truth] + 1e-12).mean() for t in np.arange(0.4, 3.01, 0.05)}
    temperature = min(losses, key=losses.get)
    sure, right = soften(chance, temperature).max(1), chance.argmax(1) == truth
    threshold = next((t for t in np.arange(0.3, 0.99, 0.01) if right[sure >= t].mean() >= WANTED_RIGHT), 0.95)
    return round(float(temperature), 2), round(float(threshold), 2)


def sureness() -> dict:
    """Chosen on the videos of new sessions. The two shares are honest: each round uses limits chosen on the other four."""
    saved = np.load("train/runs/chances.npz")
    rounds = [np.concatenate([saved[f"new_sessions/{KIND}/{seed}/{r}"] for seed in SEEDS]) for r in range(5)]
    shown, right = [], []
    for r, rows in enumerate(rounds):
        temperature, threshold = choose(np.concatenate([other for o, other in enumerate(rounds) if o != r]))
        shown.append(soften(rows[:, 1:], temperature).max(1) >= threshold)
        right.append(rows[:, 1:].argmax(1) == rows[:, 0])
    shown, right = np.concatenate(shown), np.concatenate(right)
    temperature, threshold = choose(np.concatenate(rounds))
    return {"temperature": temperature, "threshold": threshold,
            "words_shown": round(float(shown.mean()), 3), "right_when_shown": round(float(right[shown].mean()), 3)}


def main() -> None:
    x, _, words = load()[1:]
    everything = {"train": [n for part in session_rounds()[0].values() for n in part]}
    everything["test"] = everything["train"][:50]
    model, _, _, _ = fit(KIND, everything, 0)
    model.eval()
    out = Path("public/model")
    out.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(model, torch.tensor(x[:1]), out / "signs.onnx", input_names=["frames"], output_names=["scores"], opset_version=17, dynamo=False)
    facts = sureness()
    (out / "info.json").write_text(json.dumps({"words": words, "temperature": facts["temperature"], "threshold": facts["threshold"]}, ensure_ascii=False), encoding="utf-8")
    Path("results/sureness.json").write_text(json.dumps(facts, indent=1) + "\n", encoding="utf-8")

    # Fifty samples for the browser code to repeat.
    picked = np.arange(0, len(x), len(x) // 50)[:50]
    with torch.no_grad():
        ours = model(torch.tensor(x[picked])).numpy()
    session = onnxruntime.InferenceSession(out / "signs.onnx")
    theirs = np.concatenate([session.run(None, {"frames": x[i : i + 1]})[0] for i in picked])
    assert np.abs(ours - theirs).max() < 1e-3
    np.concatenate([x[picked].ravel(), ours.ravel()]).astype("<f4").tofile("web/test/samples.bin")
    print(facts, f"{(out / 'signs.onnx').stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
