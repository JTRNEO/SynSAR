"""The two SAR observations of one world.

    python examples/second_observation.py --root SynSAR --id small_02622 --out two_observations.png

``--id`` is a world listed in metadata/second_observations.csv (column first_observation).
"""
import argparse

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

import synsar_data as sd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--out", default="two_observations.png")
    a = ap.parse_args()
    first = sd.load(a.root, a.id, extensions=("npz", "json"))
    second = sd.load(a.root, a.id + "_obs2", extensions=("npz", "json"))
    fig, axes = plt.subplots(1, 3, figsize=(15, 5.3), constrained_layout=True)
    axes[0].imshow(first["opt"] if "opt" in first else first["opt_procedural"])
    axes[0].set_title("optical image")
    for ax, s, name in ((axes[1], first, "first observation"), (axes[2], second, "second observation")):
        ax.imshow(sd.sar_display(s["sar"]), cmap="gray", vmin=0, vmax=255)
        m, size = s.meta["sar"], s.meta["pixels"][0]
        dc, dr = sd.ground_range_unit(s.meta)
        ax.annotate("", xy=(0.14 * size + 0.1 * size * dc, 0.14 * size + 0.1 * size * dr),
                    xytext=(0.14 * size - 0.1 * size * dc, 0.14 * size - 0.1 * size * dr),
                    arrowprops=dict(arrowstyle="-|>", color="#FFC857", lw=2.0))
        ax.set_title(f"{name}: incidence {m['incidence_deg']:.1f} deg, {m['look_side']}-looking")
    for ax in axes:
        ax.set_xticks([])
        ax.set_yticks([])
    fig.savefig(a.out, dpi=110)
    print("wrote", a.out, "| land cover identical:", bool((first["label_map"] == second["label_map"]).all()))


if __name__ == "__main__":
    main()
