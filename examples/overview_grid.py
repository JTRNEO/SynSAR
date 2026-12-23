"""A grid of worlds: optical image, SAR image, land cover, height and valid correspondences, one row per world.

    python examples/overview_grid.py --root SynSAR --ids small_00001 small_00002 large_001 --out overview.jpg

Needs Pillow 10.1 or newer. Every panel is resized to ``--size`` pixels.
"""
import argparse

import numpy as np
from PIL import Image, ImageDraw, ImageFont

import synsar_data as sd

COLUMNS = ("optical", "SAR", "land cover", "height", "valid correspondences")


def height_rgb(height):
    """Square-root scale on a dark-to-warm ramp."""
    t = sd.height_display(height).astype(np.float32) / 255.0
    ramp = np.array([(8, 13, 18), (48, 46, 94), (136, 58, 122), (224, 100, 84), (255, 200, 87), (255, 250, 220)], np.float32)
    x = t * (len(ramp) - 1)
    i = np.clip(np.floor(x).astype(int), 0, len(ramp) - 2)
    f = (x - i)[..., None]
    return (ramp[i] * (1 - f) + ramp[i + 1] * f).astype(np.uint8)


def panels(s):
    sar = sd.sar_display(s["sar"])
    return [s["opt"] if "opt" in s else s["opt_procedural"], np.repeat(sar[..., None], 3, -1), sd.colorize(s["label_map"]),
            height_rgb(s["height"]), sd.mask_overlay(sar, s["valid_sar"])]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--ids", nargs="+", required=True)
    ap.add_argument("--size", type=int, default=320)
    ap.add_argument("--out", default="overview.jpg")
    a = ap.parse_args()
    n, gap, head = a.size, 6, 30
    font = ImageFont.load_default(size=16)
    sheet = Image.new("RGB", (len(COLUMNS) * (n + gap) - gap, head + len(a.ids) * (n + gap) - gap), (255, 255, 255))
    draw = ImageDraw.Draw(sheet)
    for c, name in enumerate(COLUMNS):
        draw.text((c * (n + gap) + 4, 5), name, fill=(20, 20, 20), font=font)
    for r, world_id in enumerate(a.ids):
        s = sd.load(a.root, world_id, extensions=("npz", "json"))
        top = head + r * (n + gap)
        for c, img in enumerate(panels(s)):
            sheet.paste(Image.fromarray(img).resize((n, n), Image.LANCZOS if c in (0, 1, 4) else Image.NEAREST), (c * (n + gap), top))
        box = draw.textbbox((6, top + 5), world_id, font=font)
        draw.rectangle((box[0] - 4, box[1] - 3, box[2] + 4, box[3] + 3), fill=(0, 0, 0))
        draw.text((6, top + 5), world_id, fill=(255, 255, 255), font=font)
    sheet.save(a.out, quality=90)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
