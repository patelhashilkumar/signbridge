# SignBridge

Shows the word for 50 signs of Indian Sign Language, using your camera. The video never leaves your browser.

**Live:** https://signbridge.your-people.workers.dev (no login)

![The page in points-only mode, showing the word Monday](docs/screenshot.png)

This is **word recognition, not translation**. Indian Sign Language has its own grammar, and one sign at a time is not a conversation.

## Results

| Test | Simple model (GRU) | Transformer |
| --- | --- | --- |
| Standard INCLUDE-50 split (the paper reports 94.5%) | 90.8% ± 1.1 | **98.3% ± 0.3** |
| New recording sessions (clothes never seen in training) | 71.8% ± 0.2 | **84.3% ± 1.1** |
| New people | not tested yet | not tested yet |

Average and spread of three seeds. The first row has 192 test videos. The second has all 958, each tested by a model that never saw that session. Source: [`results/training.json`](results/training.json).

**The gap between the two rows is the real result.** In the standard split, the same people in the same clothes are in training and in the test, so 98% looks finished. On sessions it has not seen, the same model gets about 1 in 6 signs wrong. For new people it is probably lower still. [SPLITS.md](SPLITS.md) explains how the sessions were found without comparing faces, and what this does not prove.

| Showing a word or "Not sure" | |
| --- | --- |
| Words shown, when the sign is one of the 50 (new sessions) | 88% |
| Right, when a word is shown (new sessions) | 90% |
| **A sign outside the 50 is wrongly shown as a word** | **54%** |
| Speed on my laptop, while it was also training | 23 to 29 pictures a second |

How sure the model must be was chosen on four rounds of sessions and scored on the fifth. Sources: [`sureness.json`](results/sureness.json), [`unknown.json`](results/unknown.json), [`browser.json`](results/browser.json), [`lost-hands.json`](results/lost-hands.json).

## How it works

```text
camera > 74 points for hands, body and face (MediaPipe) > move and scale to the shoulders > 48 frames
   > small transformer (2.8 MB, ONNX) > a word, or "Not sure"
```

- **Points, not pictures.** They are small and fast, and they hide the face.
- **One cleaning step, written twice.** Python trains and TypeScript runs live. A small difference between the two is the usual reason a model works in a notebook and fails in an app, so a test compares them on 20 real videos (within 0.0001) and compares the model's scores on 50 samples.
- **Checked end to end.** 20 sign videos were played three times each into the live page's camera in Chrome: 58 of 60 were right. The shipped model had trained on these videos, so this checks the browser code, not the model.
- **Nothing can be sent.** The browser is told to block every other site, and a test watches the network while the camera runs. After loading, there are no requests at all.

## What fails

1. **Signs it does not know.** It was trained on 50 words and nothing else, so 54% of other signs are shown as one of the 50. It needs examples of "something else" in training.
2. **"Good" and "Good morning".** In new sessions the simple model swapped them 89 times, and the transformer took "Good morning" for "Good" 15 times.
3. **"White" taken for "I"**, 17 times in new sessions, the transformer's most common mistake. Fast hands are part of the problem: in 12% of frames no hand is found at all.

Not tested: left-handed signers, dim light, two people in view, and words shown by accident when nobody is signing.

## Run it

You need Node 24.

```bash
npm run setup                 # the page
pip install -r requirements.txt
python -m train.run           # repeat every score, about 25 minutes on a laptop GPU
```

The cleaned points are in this repository, so training needs no download. The other commands are in [AGENTS.md](AGENTS.md).

## Changes from the plan

- The new-people test needs at least five people who agree to be recorded, so its row is empty.
- INCLUDE does not name its signers. The second row is split by clothes and is not called a split by person.
- Plain TypeScript in place of React, and the CPU in place of WebGPU: the model is so small that it does not matter.
- The points are shared here and not on Hugging Face.

## Credits

Data: [INCLUDE](https://zenodo.org/records/4010759) by Advaith Sridhar, Rohith Gandhi Ganesan, Pratyush Kumar and Mitesh Khapra (AI4Bharat, 2020), CC BY 4.0. The points in `data/clean.npz` are made from their videos. Points: Google [MediaPipe](https://ai.google.dev/edge/mediapipe) (Apache 2.0). Code: MIT.
