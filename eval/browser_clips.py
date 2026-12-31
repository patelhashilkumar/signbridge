"""Downloads a few test videos and turns them into fake-camera films for eval/browser.mjs. They stay on this computer."""

import sys
import zipfile
from pathlib import Path

import cv2

sys.path[:0] = ["data", "."]
from listing import index
from remote_zip import RemoteFile

from train.dataset import label_of, official_split

OUT = Path("eval/clips")


def main() -> None:
    OUT.mkdir(exist_ok=True)
    seen: set[str] = set()
    for name, (url, inside, size) in index(official_split()["test"]).items():
        if label_of(name) in seen or len(seen) >= 20 or "huggingface" not in url:  # the copy is much faster
            continue
        seen.add(label_of(name))
        target = OUT / f"{label_of(name).replace(' / ', '_').replace(' ', '_')}.mjpeg"
        if target.exists():
            continue
        zipped = zipfile.ZipFile(RemoteFile(url))
        zipped.fp.chunk = size + 65536
        temporary = OUT / "video.tmp"
        temporary.write_bytes(zipped.read(inside))
        video, frames = cv2.VideoCapture(str(temporary)), []
        while (got := video.read())[0]:
            frames.append(cv2.imencode(".jpg", cv2.resize(got[1], (640, 360), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 92])[1].tobytes())
        video.release()
        temporary.unlink()
        target.write_bytes(b"".join(frames))
        print(target.name, len(frames), flush=True)


if __name__ == "__main__":
    main()
