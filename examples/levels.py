"""The seven simulation levels of one training world.

    python examples/levels.py --root SynSAR --id small_00079 --out levels.png

L0, L1, GS, Ld, L2 and L3 come from the level file (subset levels_small or levels_large); L4 is the array ``sar`` of the world.
All panels use one gray scale: decibels between the 1st and 99.6th percentiles of the L4 image.
"""
import argparse

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

import synsar_data as sd

NOTES = {"L0": "class means, map geometry", "L1": "class means, radar geometry", "GS": "class distributions, randomized",
         "Ld": "traced: distributed scattering", "L2": "+ coherent structural returns", "L3": "+ second bounce",
         "L4": "up to five bounces (sar)"}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--out", default="levels.png")
    a = ap.parse_args()
    kind = "large" if a.id.startswith("large") else "small"
    world = sd.load(a.root, a.id, kind, extensions=("npz", "json"))
    levels = sd.load(a.root, a.id, f"levels_{kind}", extensions=("npz", "json"))
    images = {name: levels[name] if name in levels else world["sar"] for name in ("L0", "L1", "GS", "Ld", "L2", "L3")}
    images["L4"] = world["sar"]
    lo, hi = np.percentile(sd.to_db(world["sar"]), [1.0, 99.6])
    fig, axes = plt.subplots(1, 7, figsize=(24.5, 4.0), constrained_layout=True)
    for ax, (name, img) in zip(axes, images.items()):
        ax.imshow(np.clip((sd.to_db(img) - lo) / (hi - lo), 0, 1), cmap="gray", vmin=0, vmax=1, interpolation="nearest")
        ax.set_title(f"{name}: {NOTES[name]}", fontsize=9)
        ax.set_xticks([])
        ax.set_yticks([])
    if levels.meta["traced_levels_identical"]:
        fig.suptitle(f"{a.id}: a natural world without buildings; Ld, L2, L3 and L4 are one image", fontsize=10)
    fig.savefig(a.out, dpi=110)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
