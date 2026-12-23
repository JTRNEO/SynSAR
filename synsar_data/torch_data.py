"""A PyTorch dataset over the worlds of one subset (random access through metadata/index.csv).

    from synsar_data.torch_data import WorldDataset, RandomCrop
    ids = synsar_data.read_split(root, "training_small")
    data = WorldDataset(root, "small", ids, arrays=("sar", "label_map", "height"), transform=RandomCrop(256))
    loader = torch.utils.data.DataLoader(data, batch_size=8, shuffle=True, num_workers=8)
"""
from __future__ import annotations

import numpy as np
import torch

from .display import amplitude
from .shards import load, read_index


class RandomCrop:
    """One random window of ``size`` pixels from every 2-D array of an item; smaller images are padded.

    Padded pixels get ``pad_label`` in integer arrays and NaN in float arrays, and False in the array ``inside``.
    For arrays on the common grid only: the correspondence fields hold positions and need ``synsar_data.crop_pair``.
    """

    def __init__(self, size: int, pad_label: int = 255, seed: int | None = None):
        self.size, self.pad_label = size, pad_label
        self.rng = np.random.default_rng(seed)

    def __call__(self, item: dict) -> dict:
        n = self.size
        h, w = next(v for v in item.values() if isinstance(v, np.ndarray) and v.ndim >= 2).shape[:2]
        top = int(self.rng.integers(0, max(h - n, 0) + 1))
        left = int(self.rng.integers(0, max(w - n, 0) + 1))
        out = {}
        for k, v in item.items():
            if not (isinstance(v, np.ndarray) and v.ndim >= 2):
                out[k] = v
                continue
            c = v[top:top + n, left:left + n]
            if c.shape[0] < n or c.shape[1] < n:
                fill = np.nan if np.issubdtype(v.dtype, np.floating) else (False if v.dtype == bool else self.pad_label)
                full = np.full((n, n) + v.shape[2:], fill, v.dtype)
                full[:c.shape[0], :c.shape[1]] = c
                c = full
            out[k] = c
        inside = np.zeros((n, n), bool)
        inside[:min(h - top, n), :min(w - left, n)] = True
        out["inside"] = inside
        return out


class WorldDataset(torch.utils.data.Dataset):
    """Worlds of one subset as dicts of tensors.

    ``arrays``: the arrays to load. ``sar`` is returned as an amplitude normalized by its median when ``normalize_sar`` is
    true. ``transform`` gets and returns a dict of numpy arrays (plus ``id``) before the conversion to tensors.
    """

    def __init__(self, root, subset: str = "small", ids=None, arrays=("sar", "label_map", "height"), transform=None,
                 normalize_sar: bool = True):
        known = [r["id"] for r in read_index(root) if r["subset"] == subset]
        if ids is None:
            self.ids = known
        else:
            missing = set(ids) - set(known)
            if missing:
                raise KeyError(f"{len(missing)} ids are not in subset {subset!r}, for example {sorted(missing)[:3]}")
            self.ids = list(ids)
        self.root, self.subset, self.arrays, self.transform, self.normalize_sar = root, subset, tuple(arrays), transform, normalize_sar

    def __len__(self) -> int:
        return len(self.ids)

    def __getitem__(self, i: int) -> dict:
        sample = load(self.root, self.ids[i], self.subset, extensions=("npz",))
        item = {name: sample[name] for name in self.arrays}
        if self.normalize_sar and "sar" in item:
            item["sar"] = amplitude(item["sar"]).astype(np.float32)
        item["id"] = self.ids[i]
        if self.transform is not None:
            item = self.transform(item)
        return {k: torch.from_numpy(np.ascontiguousarray(v)) if isinstance(v, np.ndarray) else v for k, v in item.items()}
