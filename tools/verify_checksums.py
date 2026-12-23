"""Compare the downloaded files with SHA256SUMS.

    python tools/verify_checksums.py --root SynSAR

Files that were not downloaded are listed as missing and do not count as errors.
"""
import argparse
import hashlib
from pathlib import Path


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 22), b""):
            h.update(block)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    a = ap.parse_args()
    root = Path(a.root)
    ok = missing = bad = 0
    for line in (root / "SHA256SUMS").read_text().splitlines():
        digest, name = line.split("  ", 1)
        path = root / name
        if not path.exists():
            missing += 1
        elif sha256(path) == digest:
            ok += 1
        else:
            bad += 1
            print("MISMATCH", name)
    print(f"{ok} files verified, {missing} not downloaded, {bad} mismatches")
    raise SystemExit(1 if bad else 0)


if __name__ == "__main__":
    main()
