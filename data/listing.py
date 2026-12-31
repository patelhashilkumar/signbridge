"""Lists every INCLUDE video with its checksum: from Zenodo (the original) and from a faster copy of the same files.

A video is only taken from the copy when its size and checksum are the same as the original's.
"""

import json
import sys
import time
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from remote_zip import RemoteFile

LISTS = Path("data/lists")
MIRROR = "https://huggingface.co/datasets/34data/include-50/resolve/main/"
ZENODO = "https://zenodo.org/api/records/4010759"
ARCHIVES = 44


def read(url: str) -> list:
    for attempt in range(5):
        try:
            return [[i.filename, i.CRC, i.file_size, i.compress_size, url]
                    for i in zipfile.ZipFile(RemoteFile(url)).infolist() if not i.is_dir()]
        except Exception as error:  # noqa: BLE001 - the network fails in many ways
            print("retry", url.split("/")[-2], type(error).__name__, flush=True)
            time.sleep(10 * (attempt + 1))
    raise RuntimeError(url)


def saved(name: str, urls: list[str], workers: int) -> list:
    path = LISTS / name
    known = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    with ThreadPoolExecutor(workers) as pool:
        for url, rows in zip([u for u in urls if u not in known], pool.map(read, [u for u in urls if u not in known]), strict=True):
            known[url] = rows
            path.write_text(json.dumps(known), encoding="utf-8")
    return [row for rows in known.values() for row in rows]


def index(wanted: list[str]) -> dict[str, list]:
    """Wanted name -> [url, name inside the zip, size to fetch]."""
    path = LISTS / "zenodo.json"
    zips = list(json.loads(path.read_text(encoding="utf-8"))) if path.exists() else []
    if len(zips) < ARCHIVES:
        record = json.load(urllib.request.urlopen(ZENODO, timeout=60))
        zips = [f["links"]["self"] for f in record["files"] if f["key"].endswith(".zip")]
    originals = saved("zenodo.json", zips, 4)
    copies = {(crc, size): (url, name, packed)
              for name, crc, size, packed, url in saved("mirror.json", [f"{MIRROR}include-50_000{i}.zip" for i in range(1, 9)], 4)}
    # The official lists say .MOV for every video, but some files end in .MP4.
    by_stem = {row[0].rsplit(".", 1)[0]: row for row in originals}
    found, from_copy = {}, 0
    for name in wanted:
        row = by_stem.get(name.rsplit(".", 1)[0])
        if row is None:
            continue
        inside, crc, size, packed, url = row
        if (crc, size) in copies:
            url, inside, packed = copies[crc, size]
            from_copy += 1
        found[name] = [url, inside, packed]
    print(f"{len(found)} of {len(wanted)} found, {from_copy} from the copy", flush=True)
    return found
