"""Unpack shards into one folder per subset with the three files of every world (<id>.npz, <id>.json, <id>.jpg).

    python tools/extract_worlds.py --root SynSAR --subset large --out SynSAR_files

Not needed for the loader, which reads the shards directly.
"""
import argparse
import tarfile
from pathlib import Path

from synsar_data import list_shards


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--subset", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    out = Path(a.out) / a.subset
    out.mkdir(parents=True, exist_ok=True)
    n = 0
    for shard in list_shards(a.root, a.subset):
        with tarfile.open(shard) as tar:
            for member in tar:
                name = Path(member.name).name                      # flat names only: nothing is written outside the folder
                if member.isfile() and name == member.name and not name.startswith("."):
                    (out / name).write_bytes(tar.extractfile(member).read())
                    n += 1
    print(f"{n} files in {out}")


if __name__ == "__main__":
    main()
