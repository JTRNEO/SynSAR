"""SAR-optical correspondences of one world: matched points, and the optical image brought to the SAR pixels.

    python examples/registration_pairs.py --root SynSAR --id large_001 --out pairs.png
"""
import argparse

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

import synsar_data as sd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--id", required=True)
    ap.add_argument("--points", type=int, default=40)
    ap.add_argument("--out", default="pairs.png")
    a = ap.parse_args()
    s = sd.load(a.root, a.id, extensions=("npz", "json"))
    opt = s["opt"] if "opt" in s else s["opt_procedural"]
    sar = sd.sar_display(s["sar"])
    p_sar, p_opt = sd.sample_matches(s, a.points, np.random.default_rng(0))                # near-ground pixels
    warped = sd.resample(opt, s["flow_sar2opt"], s["valid_sar"])                         # optical values at the SAR pixels
    err = sd.round_trip_error(s)
    print(f"{s.id}: valid SAR pixels {100 * s['valid_sar'].mean():.1f} %, registration mask {100 * s['mask_registration'].mean():.1f} %, "
          f"round trip median {np.median(err):.2f} px")

    w = sar.shape[1]
    fig, axes = plt.subplots(1, 2, figsize=(18, 6.4), constrained_layout=True, gridspec_kw={"width_ratios": [2, 1]})
    both = np.concatenate([np.repeat(sar[..., None], 3, -1), opt], axis=1)
    axes[0].imshow(both)
    for (xs, ys), (xo, yo) in zip(p_sar, p_opt):
        axes[0].plot([xs, xo + w], [ys, yo], lw=0.6, color="#FFC857")
    axes[0].scatter(p_sar[:, 0], p_sar[:, 1], s=8, color="#FFC857")
    axes[0].scatter(p_opt[:, 0] + w, p_opt[:, 1], s=8, color="#FFC857")
    axes[0].set_title("SAR | optical, with matched points of mask_registration")
    axes[1].imshow(warped)
    axes[1].set_title("optical image at the SAR pixels (black: no valid correspondence)")
    for ax in axes:
        ax.set_xticks([])
        ax.set_yticks([])
    fig.savefig(a.out, dpi=110)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
