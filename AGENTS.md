# SignBridge

Spec: `PLAN.md`. Splits: `SPLITS.md`.

| Task | Command |
| --- | --- |
| Install and run the page | `npm run setup` |
| Test | `python -m pytest -q` and `npm test` |
| Lint and types | `npm run check` |
| Get the data | `pip install -r requirements.txt`, then `python data/extract.py` (downloads 15 GB, keeps 30 MB, about 40 minutes) |
| Repeat every score | `python -m train.run`, then `python -m export.onnx_model` and `python -m eval.unknown` |
| Remake the shared examples | `python -m export.pairs` |
| Deploy | `npm run deploy`, or push to `main` once the GitHub secrets are set |

## Rules

- `train/normalise.py` and `web/src/normalise.ts` must give the same numbers. Change both, run `python -m export.pairs`, then both test sets.
- Nothing from the camera leaves the browser. `public/_headers` forbids it and `e2e/live.spec.ts` checks it. Never add another site to `connect-src`.
- Never commit videos or pictures of people. Only points.
- Call it word recognition, not translation. Never call the "new sessions" score a score for new people.
- Read the test part once, after training.
- Spend nothing: no card, trial or paid plan. Touch only the Worker named `signbridge`.
- Test first. Small commits. No keys in code, logs or git.
- Every number in the README comes from `results/`.
