"""Draw the main layers of one world.

    python examples/show_world.py --root SynSAR --id large_001 --out large_001.png

Needs matplotlib. ``--root`` is the folder of the downloaded dataset (with metadata/index.csv and the shard of the world).
"""
import argparse

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

import synsar_data as sd


def arrow(ax, meta, size):
    """An arrow along ground range, away from the radar."""
    dc, dr = sd.ground_range_unit(meta)
    x0, y0, n = 0.12 * size, 0.12 * size, 0.09 * size
    ax.annotate("", xy=(x0 + n * dc, y0 + n * dr), xytext=(x0 - n * dc, y0 - n * dr),
                arrowprops=dict(arrowstyle="-|>", color="#FFC857", lw=2.0))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--subset", default=None)
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    s = sd.load(a.root, a.id, a.subset, extensions=("npz", "json"))
    m = s.meta
    size = m["pixels"][0]
    sar = sd.sar_display(s["sar"])
    disp = sd.range_displacement_m(s)
    lim = max(1.0, float(np.nanpercentile(np.abs(disp), 99.5)))
    cmap = plt.get_cmap("RdBu_r").copy()
    cmap.set_bad("#b8b8b8")
    panels = [
        ("optical image (opt)" if "opt" in s else "optical image (opt_procedural)", s["opt"] if "opt" in s else s["opt_procedural"], {}),
        ("SAR image (sar), dB stretch", sar, dict(cmap="gray", vmin=0, vmax=255)),
        ("land cover (label_map)", sd.colorize(s["label_map"]), {}),
        ("height (height), square-root scale", sd.height_display(s["height"]), dict(cmap="magma", vmin=0, vmax=255)),
        ("radar-geometry classes (label_sar_dom)", sd.colorize(s["label_sar_dom"]), {}),
        ("valid correspondences (valid_sar)", sd.mask_overlay(sar, s["valid_sar"]), {}),
        ("registration mask (mask_registration)", sd.mask_overlay(sar, s["mask_registration"], color=(102, 204, 255)), {}),
        ("displacement along range (m); gray: no valid correspondence", disp, dict(cmap=cmap, vmin=-lim, vmax=lim)),
    ]
    fig, axes = plt.subplots(2, 4, figsize=(18, 9.4), constrained_layout=True)
    for ax, (title, img, kw) in zip(axes.ravel(), panels):
        im = ax.imshow(img, interpolation="nearest", **kw)
        ax.set_title(title, fontsize=10)
        ax.set_xticks([])
        ax.set_yticks([])
        if title.startswith("displacement"):
            fig.colorbar(im, ax=ax, fraction=0.046, pad=0.02)
    arrow(axes[0, 1], m, size)
    fig.suptitle(f"{m['id']}   {m['sar']['mode']}  {m['sar']['polarization']}  incidence {m['sar']['incidence_deg']:.1f} deg  "
                 f"{m['sar']['look_side']}-looking   {size} px at {m['pixel_spacing_m']} m   (arrow: ground range, away from the radar)",
                 fontsize=11)
    out = a.out or f"{a.id}.png"
    fig.savefig(out, dpi=110)
    print("wrote", out)


if __name__ == "__main__":
    main()
