# SynSAR

**SynSAR: A Scene-Scale Physics-Based SAR Simulator and Dataset for Remote Sensing**

Jian Song, Hongruixuan Chen, Hao Zheng, Pengyu Dai, Yafei Ou, Yuzeng Chen, Songxiao Yang, Junjue Wang, Junshi Xia,
Ryo Natsuaki, Naoto Yokoya

RIKEN · The University of Tokyo · Institute of Science Tokyo

[Paper](https://arxiv.org/abs/2611.40899) · [Dataset](https://huggingface.co/datasets/JTRNEO/SynSAR) · [Project page](https://jtrneo.github.io/SynSAR/)

![Worlds of the SynSAR dataset](docs/assets/overview.jpg)

SynSAR is a synthetic dataset of very-high-resolution X-band SAR images with paired optical images, land cover maps, height
maps and dense SAR–optical correspondences. Every image is rendered by a physics-based SAR simulator from a procedural 3D
world, so the annotations come from the same scene geometry as the image and follow the radar's own geometry: layover,
foreshortening and shadow.

This repository holds the tools for reading and displaying the dataset. The training and evaluation code of the paper will
be added here.

## The dataset

| | Small worlds | Large worlds |
|---|---|---|
| World size | 154 m × 154 m | 512 m × 512 m |
| Worlds | 11,847 | 198 |
| Image size | 307 px at 0.5 m or 512 px at 0.3 m | 1024 px at 0.5 m or 1707 px at 0.3 m |
| Intended for | land cover mapping, height estimation | SAR–optical registration |

Each world has a SAR image, an optical image of another date, a land cover map (eight classes), a height map, the class
map in radar geometry, correspondences in both directions with validity, and auxiliary masks and object tables. The release
also contains the images of the seven simulation levels of the paper's controlled study, a second SAR observation of
1,800 worlds, and renderings of digital twins of 60 real tiles under the geometry of two satellite acquisitions. The format
is described in [docs/DATA_FORMAT.md](docs/DATA_FORMAT.md).

## Install

```bash
pip install git+https://github.com/JTRNEO/SynSAR
```

The reader needs numpy only. The examples use matplotlib and Pillow, and `synsar_data.torch_data` needs PyTorch.

## Download

The dataset is hosted on Hugging Face in tar shards of about 1 GB (82 GB in total).

```bash
pip install -U huggingface_hub

# everything except the tables of the dataset viewer
hf download JTRNEO/SynSAR --repo-type dataset --exclude "preview/*" --local-dir SynSAR

# or a part: the large worlds and the tables
hf download JTRNEO/SynSAR --repo-type dataset --include "large/*" --include "metadata/*" --include "SHA256SUMS" --local-dir SynSAR

python tools/verify_checksums.py --root SynSAR
```

| Folder | Content | Size |
|---|---|---|
| `small/` | 11,847 small worlds | 32.5 GB |
| `large/` | 198 large worlds | 5.3 GB |
| `second_observations/` | second observations of 1,800 small worlds | 5.2 GB |
| `levels/small/` | simulation levels of the 9,251 small training worlds | 31.8 GB |
| `levels/large/` | simulation levels of the 191 large training worlds | 6.4 GB |
| `twins/` | digital twins of 60 real tiles, two renderings each | 0.9 GB |
| `metadata/` | tables, split lists, byte index | 7 MB |
| `preview/` | tables of the dataset viewer (preview images and metadata); not needed for reading the data | 1.8 GB |

## Read

```python
import synsar_data as sd

root = "SynSAR"

# one world by id
world = sd.load(root, "large_001")
world.meta["sar"]                      # mode, polarization, incidence angle, look direction, ...
sar = world["sar"]                     # float32 intensity
opt = world["opt"]                     # uint8 RGB
labels, height = world["label_map"], world["height"]

# all worlds of a subset, or the training worlds of the paper
for world in sd.iter_subset(root, "small", ids=sd.read_split(root, "training_small")):
    x = sd.amplitude(world["sar"])     # amplitude with median 1
    ...

# a digital twin under one of its two acquisitions
twin = sd.load(root, "twin_14_A")

# one world straight from the Hub, without downloading a shard
world = sd.load_remote("JTRNEO/SynSAR", "small_00001")
```

Correspondences are stored as positions: `flow_sar2opt[r, c] = (x, y)` is the place in the optical image of the surface
that SAR pixel `(r, c)` shows, and `valid_sar` tells where such a place exists.

```python
world = sd.load(root, "large_001")
points_sar, points_opt = sd.sample_matches(world, 500)              # matched points on near-ground surfaces
optical_at_sar = sd.resample(world["opt"], world["flow_sar2opt"], world["valid_sar"])
pair = sd.crop_pair(world, top=256, left=256, size=512)             # the same window of both images, flow in crop coordinates
```

For training with PyTorch:

```python
import synsar_data as sd
from torch.utils.data import DataLoader
from synsar_data.torch_data import RandomCrop, WorldDataset

root = "SynSAR"

if __name__ == "__main__":
    data = WorldDataset(root, "small", sd.read_split(root, "training_small"),
                        arrays=("sar", "label_map", "height"), transform=RandomCrop(256))
    loader = DataLoader(data, batch_size=8, shuffle=True, num_workers=8)
    for samples in loader:
        ...                            # samples["sar"], samples["label_map"], samples["height"]: 8 × 256 × 256 each
```

A script needs the line `if __name__ == "__main__":` when `num_workers` is above 0 and the workers start as new processes
that import the script again: on macOS, on Windows, and on Linux from Python 3.14 on.

## Examples

```bash
# the main layers of a world
python examples/show_world.py --root SynSAR --id large_001 --out large_001.png

# matched points, and the optical image resampled to the SAR pixels
python examples/registration_pairs.py --root SynSAR --id large_001 --out pairs.png

# the seven simulation levels of a training world (needs levels/)
python examples/levels.py --root SynSAR --id small_11847 --out levels.png

# two observations of one world (needs second_observations/)
python examples/second_observation.py --root SynSAR --id small_00024 --out two.png

# one digital twin under its two acquisitions (needs twins/)
python examples/twins.py --root SynSAR --tile twin_14 --out twin.png

# a sheet of several worlds, like the figure at the top
python examples/overview_grid.py --root SynSAR --ids small_00001 large_001 --out grid.jpg
```

Each example reads only the shards of the worlds it draws.

![The layers of one world](docs/assets/show_world.jpg)

## License

The code in this repository is released under the [MIT license](LICENSE). The dataset is released under
[CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).

## Citation

```bibtex
@article{song2026synsar,
  title   = {SynSAR: A Scene-Scale Physics-Based SAR Simulator and Dataset for Remote Sensing},
  author  = {Song, Jian and Chen, Hongruixuan and Zheng, Hao and Dai, Pengyu and Ou, Yafei and Chen, Yuzeng and
             Yang, Songxiao and Wang, Junjue and Xia, Junshi and Natsuaki, Ryo and Yokoya, Naoto},
  journal = {arXiv preprint arXiv:2611.40899},
  year    = {2026}
}
```
