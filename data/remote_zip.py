"""Reads single files out of a large zip on a web server, without downloading the rest."""

import io
import time
from http.client import HTTPException
from urllib.request import Request, urlopen


class RemoteFile(io.RawIOBase):
    """A read-only file that fetches byte ranges when they are needed."""

    def __init__(self, url: str, chunk: int = 1 << 20):
        self.url, self.chunk, self.at = url, chunk, 0
        with self._open("bytes=0-0") as answer:
            self.size = int(answer.headers["Content-Range"].split("/")[1])
        self._block, self._start = b"", 0

    def _open(self, span: str):
        for attempt in range(6):
            try:
                return urlopen(Request(self.url, headers={"Range": span, "User-Agent": "dataset-fetch/1.0"}), timeout=60)
            except OSError:
                if attempt == 5:
                    raise
                time.sleep(5 * 2**attempt)
        raise AssertionError

    def seekable(self) -> bool:
        return True

    def readable(self) -> bool:
        return True

    def tell(self) -> int:
        return self.at

    def seek(self, offset: int, whence: int = 0) -> int:
        self.at = {0: 0, 1: self.at, 2: self.size}[whence] + offset
        return self.at

    def read(self, n: int = -1) -> bytes:
        n = self.size - self.at if n is None or n < 0 else min(n, self.size - self.at)
        if n <= 0:
            return b""
        if not self._start <= self.at <= self.at + n <= self._start + len(self._block):
            last = min(self.size, self.at + max(n, self.chunk)) - 1
            for attempt in range(6):
                try:
                    with self._open(f"bytes={self.at}-{last}") as answer:
                        self._block, self._start = answer.read(), self.at
                    if len(self._block) == last - self.at + 1:
                        break
                except (OSError, HTTPException):
                    pass
                time.sleep(3 * 2**attempt)
            else:
                raise OSError(f"could not read {self.url}")
        offset = self.at - self._start
        self.at += n
        return self._block[offset : offset + n]

