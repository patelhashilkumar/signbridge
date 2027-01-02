<div align="center">

<a href="https://signbridge.your-people.workers.dev"><img src="docs/demo.gif" width="800" alt="A flat drawn person signs words from real recordings, with the word in huge letters on both sides"></a>

# SignBridge

**Shows the word for 50 signs of Indian Sign Language, using your camera. The video never leaves your browser.**

<a href="https://signbridge.your-people.workers.dev"><img alt="Open the live site" src="https://img.shields.io/badge/live_site-open-12a06f?style=for-the-badge"></a>

<a href="https://github.com/patelhashilkumar/signbridge/actions/workflows/ci-deploy.yml"><img alt="Tests" src="https://github.com/patelhashilkumar/signbridge/actions/workflows/ci-deploy.yml/badge.svg"></a>
<img alt="model: 2.8 MB transformer" src="https://img.shields.io/badge/model-2.8%20MB%20transformer-12a06f">
<img alt="privacy: video stays on the device" src="https://img.shields.io/badge/privacy-video%20stays%20on%20the%20device-12a06f">
<img alt="tests: 15 + 16" src="https://img.shields.io/badge/tests-15%20%2B%2016-12a06f">
<img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-555">

<a href="#results">Results</a> &nbsp;•&nbsp; <a href="#how-it-works">How it works</a> &nbsp;•&nbsp; <a href="#what-fails">What fails</a> &nbsp;•&nbsp; <a href="#run-it">Run it</a>

</div>

| **98.3%** | **84.3%** | **54%** |
| :---: | :---: | :---: |
| on the usual test (the paper reports 94.5%) | on recording sessions it had never seen | of unknown signs are wrongly shown as a word |

On the site you can also pick any of the 50 words and see it signed, replayed from a real recording.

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
| Speed on my laptop, while it was also training and still looking for faces | 23 to 29 pictures a second |

How sure the model must be was chosen on four rounds of sessions and scored on the fifth. Sources: [`sureness.json`](results/sureness.json), [`unknown.json`](results/unknown.json), [`browser.json`](results/browser.json), [`lost-hands.json`](results/lost-hands.json).

## How it works

<img src="docs/how.svg" alt="The camera picture becomes 54 points, which are scaled and given to a small model. It shows a word, or says that it is not sure.">

- **Points, not pictures.** They are small and fast, and they hide the face. The model has room for 20 face points too, but they are always empty (see the bug below).
- **One cleaning step, written twice.** Python trains and TypeScript runs live. A small difference between the two is the usual reason a model works in a notebook and fails in an app, so a test compares them on 20 real videos (within 0.0001) and compares the model's scores on 50 samples.
- **Checked end to end.** 20 sign videos were played three times each into the live page's camera in Chrome: 58 of 60 were right. The shipped model had trained on these videos, so this checks the browser code, not the model. It also missed a serious bug, which is described next.
- **Nothing can be sent.** The browser is told to block every other site, and a test watches the network while the camera runs. After loading, there are no requests at all.

## A bug that my own check could not see

The page used to look for a face as well, and to give 20 face points to the model. In the training videos people stand far from the camera, so the face finder found almost nothing: **the model had never seen a face**. At a normal webcam distance it would have been given one all the time.

| The same 958 recordings, shipped model | Right |
| --- | --- |
| Without face points | 100% |
| With a face added in a natural place | **22%** |

The model was trained on these recordings, so only the gap means something ([`face-points.json`](results/face-points.json), repeat it with `python -m eval.face_points`). My end-to-end check had played dataset videos, which have no face either, so it passed. I found this while drawing the signer for the home page: the face had no points. The page no longer looks for faces, and a test keeps it so. It has still not been tried by a real person at a webcam in a measured test.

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

## Where things are

| Folder | What is in it |
| --- | --- |
| [`train/`](train) | The models, the cleaning step and the splits |
| [`eval/`](eval) | Tests in the browser and on unknown signs |
| [`web/`](web) | The page, the camera and the signer |
| [`data/`](data) | Points only, no videos |
| [`results/`](results) | Every number in this file |

<details>
<summary><b>Changes from the plan</b></summary>

- The new-people test needs at least five people who agree to be recorded, so its row is empty.
- INCLUDE does not name its signers. The second row is split by clothes and is not called a split by person.
- Plain TypeScript in place of React, and the CPU in place of WebGPU: the model is so small that it does not matter.
- The points are shared here and not on Hugging Face.

</details>

## Credits

Data: [INCLUDE](https://zenodo.org/records/4010759) by Advaith Sridhar, Rohith Gandhi Ganesan, Pratyush Kumar and Mitesh Khapra (AI4Bharat, 2020), CC BY 4.0. The points in `data/clean.npz` are made from their videos. Points: Google [MediaPipe](https://ai.google.dev/edge/mediapipe) (Apache 2.0). Code: MIT. Fonts: Tanker and General Sans by Indian Type Foundry, from [Fontshare](https://www.fontshare.com) (free, but not to be passed on, so `npm run fonts` fetches them). The signer is a flat drawing in dark clothes, as interpreters wear, so that the hands stand out. It is moved by the recorded points in [`web/src/signer.ts`](web/src/signer.ts). Movement: [Motion](https://motion.dev) and smooth scrolling by [Lenis](https://github.com/darkroomengineering/lenis) (both MIT).

---

**More projects:** [FundFacts](https://github.com/patelhashilkumar/fundfacts) · [ModelGate](https://github.com/patelhashilkumar/modelgate) · [OrderTuner](https://github.com/patelhashilkumar/ordertuner) · [BolSeva](https://github.com/patelhashilkumar/bolseva) · [DemandOps](https://github.com/patelhashilkumar/demandops) · [InjectLab](https://github.com/patelhashilkumar/injectlab)
