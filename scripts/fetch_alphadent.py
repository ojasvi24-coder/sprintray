"""Fetch a small sample of AlphaDent (Apache-2.0) intraoral photos from the 4.9 GB remote zip
using HTTP range requests, without downloading the whole archive.
Usage: python scripts/fetch_alphadent.py <out_dir> [count]
Source: https://huggingface.co/datasets/ZFTurbo/AlphaDent  (cite: Sosnin et al., arXiv 2507.22512)
"""
import io, random, sys, urllib.request, zipfile

URL = "https://huggingface.co/datasets/ZFTurbo/AlphaDent/resolve/main/AlphaDent.zip"

class RemoteFile(io.RawIOBase):
    def __init__(self, url):
        r = urllib.request.urlopen(urllib.request.Request(url, method="HEAD"))
        self.url, self.size, self.pos = r.geturl(), int(r.headers["Content-Length"]), 0
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos
    def read(self, n=-1):
        if n < 0: n = self.size - self.pos
        end = min(self.pos + n, self.size) - 1
        if end < self.pos: return b""
        req = urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{end}"})
        data = urllib.request.urlopen(req).read()
        self.pos += len(data)
        return data
    def readinto(self, b):
        d = self.read(len(b)); b[:len(d)] = d; return len(d)

out = sys.argv[1]; count = int(sys.argv[2]) if len(sys.argv) > 2 else 12
z = zipfile.ZipFile(io.BufferedReader(RemoteFile(URL), 1 << 20))
names = [n for n in z.namelist() if n.lower().endswith(".jpg")]
print(f"{len(names)} jpg entries in archive; sampling {count}")
random.Random(7).shuffle(names)
for n in names[:count]:
    path = z.extract(n, out)
    print("got", n, z.getinfo(n).file_size // 1024, "KB")
