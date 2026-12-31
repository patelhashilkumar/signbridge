"""Downloads each INCLUDE-50 video, keeps its landmarks, and deletes the video.

python data/extract.py            continues where it stopped
"""

import os
import sys
import tempfile
import threading
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np

sys.path[:0] = [str(Path(__file__).parent), str(Path(__file__).parent.parent)]
from listing import index as build_index
from remote_zip import RemoteFile

OUT = Path("data/landmarks")
MODELS = Path("web/public/models")
WIDTH = 640
DOWNLOADS, WORKERS = 6, 4


def wanted() -> list[str]:
    return sorted({line.strip() for s in ("train", "val", "test") for line in open(f"data/lists/{s}.txt", encoding="utf-8")})


def out_path(name: str) -> Path:
    return OUT / (name.replace("/", "__").rsplit(".", 1)[0] + ".npz")


_local = threading.local()


def download(name: str, url: str, inside: str, size: int, folder: str) -> str:
    if not hasattr(_local, "zips"):
        _local.zips = {}
    if url not in _local.zips:
        _local.zips[url] = zipfile.ZipFile(RemoteFile(url))
    opened = _local.zips[url]
    opened.fp.chunk = size + 65536
    path = os.path.join(folder, name.replace("/", "__"))
    with open(path, "wb") as file:
        file.write(opened.read(inside))  # also checks the checksum
    return path


def landmarks(path: str, name: str) -> tuple[str, int]:
    import cv2
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions, vision

    from train.points import BODY, FACE, POINTS, POSE_LEFT_WRIST, POSE_RIGHT_WRIST, hand_slots

    def setup(name: str) -> dict:
        return {"base_options": BaseOptions(model_asset_path=str(MODELS / f"{name}.task")),
                "running_mode": vision.RunningMode.VIDEO}

    video = cv2.VideoCapture(path)
    fps = video.get(cv2.CAP_PROP_FPS) or 25
    frames, masks, looks = [], [], []
    with (vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(**setup("hand"), num_hands=2)) as hands,
          vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(**setup("pose"))) as body,
          vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(**setup("face"))) as face):
        i = 0
        while True:
            ok, image = video.read()
            if not ok:
                break
            height, width = image.shape[:2]
            image = cv2.resize(image, (WIDTH, round(WIDTH * height / width)), interpolation=cv2.INTER_AREA)
            rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            picture, when = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), round(i * 1000 / fps)
            hand, pose, head = (m.detect_for_video(picture, when) for m in (hands, body, face))
            points, mask = np.zeros((POINTS, 3), np.float32), np.zeros(POINTS, bool)

            def put(at: int, marks, keep, points=points, mask=mask) -> None:
                for n, k in enumerate(keep):
                    points[at + n], mask[at + n] = (marks[k].x, marks[k].y, marks[k].z), True

            joints = pose.pose_landmarks[0] if pose.pose_landmarks else None
            ends = [(joints[k].x, joints[k].y) if joints else None for k in (POSE_LEFT_WRIST, POSE_RIGHT_WRIST)]
            slots = hand_slots([(h[0].x, h[0].y) for h in hand.hand_landmarks], *ends,
                               [h[0].category_name for h in hand.handedness])
            for slot, marks in zip(slots, hand.hand_landmarks, strict=True):
                if slot is not None:
                    put(slot * 21, marks, range(21))
            if joints:
                put(42, joints, BODY)
            if head.face_landmarks:
                put(42 + len(BODY), head.face_landmarks[0], FACE)
            frames.append(points)
            masks.append(mask)
            if i % 15 == 0 and mask[43] and mask[44]:
                looks.append(cv2.resize(rgb, (96, 54), interpolation=cv2.INTER_AREA))
            i += 1
    video.release()
    aspect = width / height if frames else 1.0
    target = out_path(name)
    target.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(target, points=np.array(frames), mask=np.array(masks), fps=fps, aspect=aspect)
    # Tiny pictures, used only on this computer to group videos by clothing. Never committed.
    looks_dir = Path("data/private_looks")
    looks_dir.mkdir(exist_ok=True)
    np.save(looks_dir / target.stem, np.array(looks[:8], np.uint8))
    os.remove(path)
    return name, len(frames)


def main() -> None:
    index = build_index(wanted())
    todo = [n for n in wanted() if not out_path(n).exists() and n in index]
    print(f"{len(wanted())} wanted, {len(index)} found, {len(todo)} to do", flush=True)
    start, done = time.time(), 0
    room = threading.Semaphore(DOWNLOADS + 6)  # keeps only a few videos on disk
    with tempfile.TemporaryDirectory() as folder, ProcessPoolExecutor(WORKERS) as work, ThreadPoolExecutor(DOWNLOADS) as net:

        def one(name: str):
            room.acquire()
            try:
                return work.submit(landmarks, download(name, *index[name], folder), name).result()
            finally:
                room.release()

        for job in as_completed([net.submit(one, n) for n in todo]):
            try:
                job.result()
                done += 1
            except Exception as error:  # noqa: BLE001 - one bad video must not stop the rest
                print("FAILED", type(error).__name__, str(error)[:200], flush=True)
            if done % 20 == 0:
                print(f"{done}/{len(todo)} in {time.time() - start:.0f}s", flush=True)


if __name__ == "__main__":
    main()
