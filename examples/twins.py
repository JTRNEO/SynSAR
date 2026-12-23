"""One digital twin under the geometry of its two acquisitions.

    python examples/twins.py --root SynSAR --tile twin_14 --out twin.png

Needs twins/. The land cover and the height map of a tile are the same for both acquisitions; the two SAR images differ in
look direction. Each arrow points along ground range, away from the radar.
"""
import argparse

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

import synsar_data as sd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--tile", default="twin_14")
    ap.add_argument("--out", default="twin.png")
    a = ap.parse_args()
    obs = {acq: sd.load(a.root, f"{a.tile}_{acq}", extensions=("npz", "json")) for acq in ("A", "B")}
    fig, axes = plt.subplots(1, 4, figsize=(20, 5.3), constrained_layout=True)
    axes[0].imshow(sd.colorize(obs["A"]["label_map"]), interpolation="nearest")
    axes[0].set_title("land cover")
    axes[1].imshow(sd.height_display(obs["A"]["height"]), cmap="gray", vmin=0, vmax=255)
    axes[1].set_title(f"height (maximum {float(obs['A']['height'].max()):.0f} m)")
    for ax, acq in zip(axes[2:], ("A", "B")):
        s = obs[acq]
        ax.imshow(sd.sar_display(s["sar"]), cmap="gray", vmin=0, vmax=255)
        m, size = s.meta["sar"], s.meta["pixels"][0]
        dc, dr = sd.ground_range_unit(s.meta)
        ax.annotate("", xy=(0.14 * size + 0.1 * size * dc, 0.14 * size + 0.1 * size * dr),
                    xytext=(0.14 * size - 0.1 * size * dc, 0.14 * size - 0.1 * size * dr),
                    arrowprops=dict(arrowstyle="-|>", color="#FFC857", lw=2.0))
        ax.set_title(f"acquisition {acq}: incidence {m['incidence_deg']:.1f} deg, {m['look_side']}-looking")
    for ax in axes:
        ax.set_xticks([])
        ax.set_yticks([])
    fig.savefig(a.out, dpi=110)
    print("wrote", a.out, "| land cover identical:", bool((obs["A"]["label_map"] == obs["B"]["label_map"]).all()))


if __name__ == "__main__":
    main()
