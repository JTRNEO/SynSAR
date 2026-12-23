"""Geometry helpers: look direction, displacement, resampling by the correspondence fields, match sampling.

Conventions (see docs/DATA_FORMAT.md): images are north up; ``flow_sar2opt[r, c] = (x, y)`` is the optical position
(x along columns, y along rows, pixel centers at integers) of the surface shown by SAR pixel (r, c).
"""
from __future__ import annotations

import math

import numpy as np


def ground_range_unit(meta: dict) -> tuple:
    """Unit vector (d_col, d_row) of the ground-range direction in the image, pointing away from the radar.

    Ground range is counted perpendicular to the flight direction, and a surface above the geocoding surface is
    displaced against this vector. With squint it is turned from the horizontal line of sight (``look_azimuth_deg``)
    by the angle d with sin d = sin(squint) / sin(incidence): clockwise for right-looking images with positive
    squint, counterclockwise for left-looking ones.
    """
    sar = meta["sar"]
    a = math.radians(sar["look_azimuth_deg"])
    squint = sar.get("squint_deg") or 0.0
    if squint:
        d = math.asin(max(-1.0, min(1.0, math.sin(math.radians(squint)) / math.sin(math.radians(sar["incidence_deg"])))))
        a += d if sar["look_side"] == "right" else -d
    return math.sin(a), -math.cos(a)


def pixel_grid(shape) -> np.ndarray:
    """(H, W, 2) array of the pixel positions (x, y)."""
    yy, xx = np.mgrid[0:shape[0], 0:shape[1]]
    return np.stack([xx, yy], axis=-1).astype(np.float32)


def offset_sar_to_optical(sample) -> np.ndarray:
    """(S, S, 2) offset in pixels from each SAR pixel to its optical position (NaN where invalid)."""
    flow = sample["flow_sar2opt"]
    return flow - pixel_grid(flow.shape[:2])


def range_displacement_m(sample) -> np.ndarray:
    """(S, S) displacement in meters along ground range from each SAR pixel to its optical position (NaN where invalid).

    Positive: the optical position lies farther from the radar, i.e. the surface is imaged toward the radar, as for
    everything above the geocoding surface.
    """
    u = np.asarray(ground_range_unit(sample.meta), np.float32)
    return (offset_sar_to_optical(sample) @ u) * float(sample.meta["pixel_spacing_m"])


def resample(image: np.ndarray, positions: np.ndarray, valid: np.ndarray | None = None, order: int = 1, fill=0) -> np.ndarray:
    """Values of ``image`` at ``positions`` (..., 2) = (x, y); bilinear (order 1) or nearest (order 0).

    ``resample(sample["opt"], sample["flow_sar2opt"], sample["valid_sar"])`` brings the optical image to the SAR pixels;
    ``resample(sample["sar"], sample["flow_opt2sar"], sample["valid_opt"])`` brings the SAR image to the optical pixels.
    """
    h, w = image.shape[:2]
    pos = np.nan_to_num(positions.astype(np.float64), nan=-1.0e6)
    x, y = pos[..., 0], pos[..., 1]
    inside = (x >= 0) & (x <= w - 1) & (y >= 0) & (y <= h - 1)
    if valid is not None:
        inside &= valid
    if order == 0:
        xi, yi = np.clip(np.rint(x), 0, w - 1).astype(np.int64), np.clip(np.rint(y), 0, h - 1).astype(np.int64)
        out = image[yi, xi]
    else:
        x0, y0 = np.clip(np.floor(x), 0, w - 2).astype(np.int64), np.clip(np.floor(y), 0, h - 2).astype(np.int64)
        fx, fy = np.clip(x - x0, 0.0, 1.0), np.clip(y - y0, 0.0, 1.0)
        if image.ndim == 3:
            fx, fy = fx[..., None], fy[..., None]
        img = image.astype(np.float64)
        out = (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy)
               + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)
        if np.issubdtype(image.dtype, np.integer):
            out = np.rint(out)
        out = out.astype(image.dtype)
    out = np.array(out, copy=True)
    out[~inside] = fill
    return out


def sample_matches(sample, n: int, rng: np.random.Generator | None = None, mask: str = "mask_registration"):
    """``n`` point pairs drawn from a validity mask: (points in the SAR image, points in the optical image), each (n, 2)
    as (x, y). ``mask``: ``mask_registration`` (the near-ground pixels that supervised the matchers in the paper) or
    ``valid_sar`` (all valid correspondences)."""
    rng = np.random.default_rng() if rng is None else rng
    rows, cols = np.nonzero(sample[mask])
    if rows.size == 0:
        return np.zeros((0, 2), np.float32), np.zeros((0, 2), np.float32)
    pick = rng.choice(rows.size, size=min(n, rows.size), replace=False)
    r, c = rows[pick], cols[pick]
    return np.stack([c, r], axis=-1).astype(np.float32), sample["flow_sar2opt"][r, c].astype(np.float32)


def round_trip_error(sample) -> np.ndarray:
    """Per valid optical pixel: distance in pixels after going to the SAR image and back through the nearest SAR pixel."""
    f_o2s, f_s2o, v_o, v_s = sample["flow_opt2sar"], sample["flow_sar2opt"], sample["valid_opt"], sample["valid_sar"]
    rows, cols = np.nonzero(v_o)
    q = np.rint(f_o2s[rows, cols]).astype(np.int64)
    h, w = v_s.shape
    ok = (q[:, 0] >= 0) & (q[:, 0] < w) & (q[:, 1] >= 0) & (q[:, 1] < h)
    ok[ok] &= v_s[q[ok, 1], q[ok, 0]]
    back = f_s2o[q[ok, 1], q[ok, 0]]
    return np.hypot(back[:, 0] - cols[ok], back[:, 1] - rows[ok])


def crop_pair(sample, top: int, left: int, size: int, mask: str = "valid_sar") -> dict:
    """The same window cut from the SAR image and from the optical image, with the correspondence expressed in the window.

    Returns ``sar``, ``opt`` (the textured image, or the procedural one where the world has none), ``flow`` (S, S, 2: position
    in the optical crop of each pixel of the SAR crop, NaN where there is none) and ``valid`` (the mask, restricted to
    correspondences that end inside the optical crop). The window must lie inside the image.
    """
    rows, cols = sample["sar"].shape
    if size < 1 or top < 0 or left < 0 or top + size > rows or left + size > cols:
        raise ValueError(f"a window of {size} pixels at row {top}, column {left} leaves the image of {rows} x {cols} pixels")
    sl = (slice(top, top + size), slice(left, left + size))
    flow = sample["flow_sar2opt"][sl] - np.array([left, top], np.float32)
    valid = sample[mask][sl].copy()
    with np.errstate(invalid="ignore"):
        inside = (flow[..., 0] >= 0) & (flow[..., 0] <= size - 1) & (flow[..., 1] >= 0) & (flow[..., 1] <= size - 1)
    valid &= inside
    flow = np.where(valid[..., None], flow, np.nan).astype(np.float32)
    opt = sample["opt"] if "opt" in sample else sample["opt_procedural"]
    return {"sar": sample["sar"][sl], "opt": opt[sl], "flow": flow, "valid": valid}
