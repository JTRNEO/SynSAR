"""Display helpers for SAR images, class maps and heights."""
from __future__ import annotations

import numpy as np

CLASS_NAMES = ("none", "bareland", "rangeland", "developed space", "road", "tree", "water", "agriculture land", "building")
# colors of the eight classes (index = class id; 0 = none / no return)
CLASS_COLORS = np.array(
    [(0, 0, 0), (128, 0, 0), (0, 255, 36), (148, 148, 148), (255, 255, 255), (34, 97, 38), (0, 69, 255), (75, 181, 73), (222, 31, 7)],
    np.uint8,
)


def amplitude(sar: np.ndarray) -> np.ndarray:
    """Amplitude normalized by its median over the positive pixels (NaN -> 0)."""
    a = np.sqrt(np.clip(np.nan_to_num(sar, nan=0.0), 0.0, None))
    positive = a[a > 0]
    return a / np.median(positive) if positive.size else a


def to_db(sar: np.ndarray, floor: float = 1e-12) -> np.ndarray:
    """Intensity in decibels."""
    return 10.0 * np.log10(np.maximum(np.nan_to_num(sar, nan=floor), floor))


def sar_display(sar: np.ndarray, low: float = 1.0, high: float = 99.6) -> np.ndarray:
    """8-bit gray image: decibels, stretched between two percentiles of the image."""
    ok = np.isfinite(sar) & (sar > 0)
    if not ok.any():
        return np.zeros(sar.shape, np.uint8)
    db = to_db(sar)
    lo, hi = np.percentile(db[ok], [low, high])
    g = np.clip((np.where(ok, db, lo) - lo) / max(hi - lo, 1e-9), 0.0, 1.0)
    return (g * 255.0 + 0.5).astype(np.uint8)


def amplitude_to_dn(sar: np.ndarray) -> np.ndarray:
    """The 8-bit conversion of the paper's land cover and height experiments: DN = clip(38.9 + 61.9 ln x, 0, 255) with x the
    amplitude normalized by its median."""
    x = amplitude(sar)
    dn = 38.9 + 61.9 * np.log(np.maximum(x, 1e-6))
    return np.clip(dn, 0.0, 255.0).astype(np.uint8)


def colorize(labels: np.ndarray) -> np.ndarray:
    """RGB image of a class map (label_map, label_sar_dom or view_label)."""
    return CLASS_COLORS[np.minimum(labels, len(CLASS_COLORS) - 1)]


def height_display(height: np.ndarray, vmax: float | None = None) -> np.ndarray:
    """8-bit gray image of a height map on a square-root scale."""
    h = np.clip(np.nan_to_num(height, nan=0.0), 0.0, None)
    top = float(h.max()) if vmax is None else float(vmax)
    return (np.sqrt(h / max(top, 1e-6)).clip(0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)


def mask_overlay(gray: np.ndarray, mask: np.ndarray, color=(255, 200, 87), alpha: float = 0.55) -> np.ndarray:
    """RGB image: a gray image with a mask blended in."""
    rgb = np.repeat(gray[..., None], 3, axis=-1).astype(np.float32)
    rgb[mask] = (1.0 - alpha) * rgb[mask] + alpha * np.asarray(color, np.float32)
    return rgb.astype(np.uint8)
