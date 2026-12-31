# How the videos are split

INCLUDE-50 has 958 videos of 50 words. It does not say who is signing in which video.

## 1. The standard split

The authors' own lists: 689 videos to train, 77 to choose the best epoch, 192 to test. Use this to compare with their paper. The same people, in the same clothes, are in all three parts, so it says little about new people.

## 2. New recording sessions

The videos were filmed in order, and people wear the same clothes for a whole session. So videos can be grouped by clothes:

1. For each video, the average colours of the upper and lower clothes were measured against the wall behind, from tiny 96 x 54 pictures that were only kept on my computer.
2. Videos with similar colours and close file numbers were joined into 23 groups. I looked at a sheet of pictures for every group. A few groups hold more than one outfit, which does no harm.
3. Groups with outfits that look alike were put together, in case the same clothes came back on another day.
4. This gives five rounds. In each one, the test videos show clothes that no training video shows. Every video is tested exactly once.

The groups are in [`data/sessions.json`](data/sessions.json), and `tests/test_splits.py` checks that no clothes are on both sides.

## What this does not show

**It is not a test on new people.** The dataset has far fewer signers than outfits, so many people appear again in other clothes. Telling who is who would mean comparing faces, and I chose not to do that. So the real score for a person the model has never seen is probably lower than the "new sessions" score. Only a test with new people can show it.

Some rounds also have few test videos for a word, because a session covers only some of the 50 words.

## Lost points

Between the first and the last moment a hand is seen, 12% of frames have no hand at all, mostly because fast hands are blurred. The model gets a mark for every missing point.
