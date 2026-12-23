"""Reading the SynSAR shards: plain tar files in WebDataset layout, read with numpy and the standard library.

A world ``<id>`` is stored as ``<id>.npz`` (arrays), ``<id>.json`` (metadata) and ``<id>.jpg`` (preview) in one shard.
"""
from __future__ import annotations

import csv
import io
import json
import tarfile
from pathlib import Path
from typing import Iterable, Iterator

import numpy as np

SUBSET_DIRS = {
    "small": "small",
    "large": "large",
    "second_observations": "second_observations",
    "levels_small": "levels/small",
    "levels_large": "levels/large",
    "twins": "twins",
}


class Sample:
    """One world (or one level file, one second observation, or one rendering of a digital twin).

    ``sample.id``, ``sample.meta`` (dict), ``sample["sar"]`` (array, decoded on first access), ``sample.keys()``,
    ``sample.preview`` (JPEG bytes or None).
    """

    def __init__(self, world_id: str, members: dict):
        self.id = world_id
        self._members = members
        self._npz = None
        self._meta = None

    @property
    def meta(self) -> dict:
        if self._meta is None:
            self._meta = json.loads(self._members["json"])
        return self._meta

    @property
    def preview(self):
        return self._members.get("jpg")

    def _open(self):
        if self._npz is None:
            self._npz = np.load(io.BytesIO(self._members["npz"]), allow_pickle=False)
        return self._npz

    def keys(self) -> list:
        return list(self._open().files)

    def __contains__(self, name: str) -> bool:
        return name in self._open().files

    def __getitem__(self, name: str) -> np.ndarray:
        return self._open()[name]

    def get(self, name: str, default=None):
        return self[name] if name in self else default

    def arrays(self, names: Iterable[str] | None = None) -> dict:
        """The arrays as a dict (all of them, or the named ones)."""
        z = self._open()
        return {k: z[k] for k in (z.files if names is None else names)}

    def __repr__(self) -> str:
        return f"Sample({self.id!r})"


def iter_shard(path, extensions=("npz", "json", "jpg")) -> Iterator[Sample]:
    """All samples of one shard, in file order. ``extensions``: the members to read (skip "jpg" to save time)."""
    current, members = None, {}
    with tarfile.open(path) as tar:
        for member in tar:
            if not member.isfile():
                continue
            key, _, ext = member.name.rpartition(".")
            if key != current:
                if current is not None:
                    yield Sample(current, members)
                current, members = key, {}
            if ext in extensions:
                members[ext] = tar.extractfile(member).read()
    if current is not None:
        yield Sample(current, members)


def list_shards(root, subset: str = "small") -> list:
    """The shard files of a subset: small, large, second_observations, levels_small, levels_large or twins."""
    if subset not in SUBSET_DIRS:
        raise ValueError(f"unknown subset {subset!r}; one of {sorted(SUBSET_DIRS)}")
    files = sorted((Path(root) / SUBSET_DIRS[subset]).glob("*.tar"))
    if not files:
        raise FileNotFoundError(f"no shards of subset {subset!r} below {root}")
    return files


def iter_subset(root, subset: str = "small", ids: Iterable[str] | None = None, extensions=("npz", "json", "jpg")) -> Iterator[Sample]:
    """All samples of a subset, or those whose id is in ``ids``. Shards without a wanted id are skipped when the index
    (metadata/index.csv) is present."""
    wanted = None if ids is None else set(ids)
    shards = list_shards(root, subset)
    if wanted is not None:
        try:
            keep = {r["shard"] for r in read_index(root) if r["subset"] == subset and r["id"] in wanted}
            shards = [s for s in shards if s.relative_to(root).as_posix() in keep]
        except FileNotFoundError:
            pass
    for shard in shards:
        for sample in iter_shard(shard, extensions):
            if wanted is None or sample.id in wanted:
                yield sample


def _typed(value: str):
    if value in ("true", "false"):
        return value == "true"
    if value == "":
        return None
    for cast in (int, float):
        try:
            return cast(value)
        except ValueError:
            pass
    return value


def read_table(root, name: str = "worlds") -> list:
    """metadata/<name>.csv as a list of dicts with typed values (worlds, second_observations, twins or index)."""
    with open(Path(root) / "metadata" / f"{name}.csv", newline="") as f:
        return [{k: _typed(v) for k, v in row.items()} for row in csv.DictReader(f)]


def read_split(root, name: str) -> list:
    """The ids of metadata/splits/<name>.txt: training_small, monitor_small or training_large."""
    return (Path(root) / "metadata" / "splits" / f"{name}.txt").read_text().split()


_INDEX_CACHE: dict = {}
_LOOKUP_CACHE: dict = {}


def read_index(root) -> list:
    """metadata/index.csv: for every file of every subset its shard and the byte ranges of its members."""
    key = str(Path(root).resolve())
    if key not in _INDEX_CACHE:
        _INDEX_CACHE[key] = read_table(root, "index")
    return _INDEX_CACHE[key]


def _lookup(root, world_id: str, subset: str | None):
    """The index row of a file. Without ``subset``: the world itself (or the second observation, or the twin rendering),
    never its level file."""
    key = str(Path(root).resolve())
    if key not in _LOOKUP_CACHE:
        _LOOKUP_CACHE[key] = {(r["subset"], r["id"]): r for r in read_index(root)}
    table = _LOOKUP_CACHE[key]
    subsets = (subset,) if subset is not None else ("small", "large", "second_observations", "twins")
    for name in subsets:
        if (name, world_id) in table:
            return table[name, world_id]
    raise KeyError(f"{world_id!r} is not in the index" + (f" of subset {subset!r}" if subset else ""))


def load(root, world_id: str, subset: str | None = None, extensions=("npz", "json", "jpg")) -> Sample:
    """One file by id, read directly from its place in the shard.

    Without ``subset`` this is the world itself, a second observation, which has its own id (``small_02622_obs2``), or a
    rendering of a digital twin (``twin_01_A``).
    The level file of a training world has the id of the world: read it with ``subset="levels_small"`` or
    ``subset="levels_large"``.
    """
    row = _lookup(root, world_id, subset)
    members = {}
    with open(Path(root) / row["shard"], "rb") as f:
        for ext in extensions:
            if row.get(f"{ext}_size") is not None:
                f.seek(row[f"{ext}_offset"])
                members[ext] = f.read(row[f"{ext}_size"])
    return Sample(world_id, members)


def load_remote(repo_id: str, world_id: str, subset: str | None = None, extensions=("npz", "json", "jpg"), revision: str = "main",
                index_root=None, token=None) -> Sample:
    """One file by id, read from the Hugging Face Hub with HTTP range requests: no shard is downloaded.

    Needs ``huggingface_hub``. ``index_root``: a local folder that holds metadata/index.csv; by default the index is
    downloaded once and cached. ``token``: passed on to huggingface_hub (by default the stored login, if there is one).
    """
    from huggingface_hub import HfFileSystem, hf_hub_download

    if index_root is None:
        index_path = hf_hub_download(repo_id, "metadata/index.csv", repo_type="dataset", revision=revision, token=token)
        index_root = Path(index_path).parent.parent
    row = _lookup(index_root, world_id, subset)
    members = {}
    with HfFileSystem(token=token).open(f"datasets/{repo_id}/{row['shard']}", "rb", revision=revision) as f:
        for ext in extensions:
            size = row.get(f"{ext}_size")
            if size is None:
                continue
            f.seek(row[f"{ext}_offset"])
            data = f.read(size)
            if len(data) != size:
                raise IOError(f"{world_id}.{ext}: got {len(data)} bytes, expected {size}")
            members[ext] = data
    return Sample(world_id, members)
