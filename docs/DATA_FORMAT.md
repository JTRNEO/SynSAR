# The format of the SynSAR dataset

## What a world contains

All rasters of a world share one north-up grid. SAR-derived layers keep the displacement that radar imaging gives to
everything off the geocoding surface; land cover and height stay at their map positions.

| Product | Arrays | Meaning |
|---|---|---|
| SAR image | `sar` | detected, look-averaged intensity (linear, not dB), geocoded on a 30 m DEM or on a plane at the mean terrain height |
| Optical image | `opt`, `opt_procedural` | rendered at another date and orthorectified on the 30 m DEM; elevated objects lean in off-nadir views. Two renderings of the same view, see [Optical images](#optical-images) |
| Land cover map | `label_map` | class of the top static surface at each map position, eight classes |
| Height map | `height` | height of the top static surface above the terrain (m) |
| Radar-geometry class map | `label_sar_dom` | class with the strongest expected return in each SAR pixel, or 0 for no return above the noise floor |
| SAR → optical correspondence | `flow_sar2opt`, `valid_sar` | per SAR pixel: optical position of the same surface, with validity |
| Optical → SAR correspondence | `flow_opt2sar`, `valid_opt` | per optical pixel: SAR position of the same surface, with validity |
| Registration training masks | `mask_registration`, `mask_registration_opt` | valid correspondences on surfaces at most 1 m high (the pixels that supervised the matchers in the paper) |
| No-return map | `mask_no_return` | SAR pixels whose expected scene power is below the thermal noise floor |
| Auxiliary masks | `mask_layover`, `mask_shadow`, `mask_occl_opt`, `mask_transient`, `mask_changed`, `mask_transient_opt`, `mask_radar_occluded_opt`, `mask_geocode_degenerate` | layover or mixed return, radar shadow, hidden from the optical view, transient objects, change between the two dates |
| Optical-view labels | `view_label`, `view_obj`, `view_inst`, `view_height`, `view_steep` | what each optical pixel shows: class, object, building instance, height, facade flag |
| Object tables | `vobj_*`, `vinst_*` | one row per visible object and per building instance |

Land cover classes: `1` bareland, `2` rangeland, `3` developed space, `4` road, `5` tree, `6` water, `7` agriculture land,
`8` building.

## Files

```
small/small-000000.tar … small-000032.tar                  11,847 small worlds
large/large-000000.tar … large-000005.tar                  198 large worlds
second_observations/second-observations-000000.tar …         second observations of 1,800 small worlds
levels/small/levels-small-000000.tar …                       simulation levels of the 9,251 small training worlds
levels/large/levels-large-000000.tar …                       simulation levels of the 191 large training worlds
twins/twins-000000.tar                                       digital twins of 60 real tiles, two renderings each
metadata/worlds.csv                                          one row per world: shard, acquisition, roles, class shares
metadata/second_observations.csv                             one row per second observation
metadata/twins.csv                                           one row per twin rendering
metadata/splits/training_small.txt                           the 9,251 small worlds used for training in the paper
metadata/splits/monitor_small.txt                            107 small worlds held out to monitor training
metadata/splits/training_large.txt                           the 191 large worlds used for training in the paper
metadata/index.csv                                           one row per file: shard and byte ranges of its members
SHA256SUMS                                                   checksums of the shards and of the files in metadata/
preview/*.parquet                                            the table of the dataset viewer: preview image and metadata
```

The shards are plain tar files in [WebDataset](https://github.com/webdataset/webdataset) layout, about 1 GB each. A world
`<id>` has three members:

| Member | Content |
|---|---|
| `<id>.npz` | all arrays (numpy, compressed, no pickle) |
| `<id>.json` | metadata |
| `<id>.jpg` | preview: optical image and SAR image side by side |

World ids are `small_00001` … `small_11847` and `large_001` … `large_198`; the order of the ids carries no meaning.
The file of a second observation is `<id>_obs2`; the renderings of a digital twin are `twin_01_A`, `twin_01_B` … `twin_60_B`.

The dataset viewer on this page shows `preview/`: one row per world with its preview image and the columns of
`metadata/worlds.csv` (second observations and twins: the columns of their tables). The arrays are in the shards; read
them with the loader, with the `webdataset` library, or with the few lines below. `metadata/index.csv` gives the byte
range of every member, so that a single world can be read with a seek, or fetched with an HTTP range request, without its
shard.

## Quick start

```bash
pip install -U huggingface_hub numpy
hf download JTRNEO/SynSAR --repo-type dataset --include "large/*" --include "metadata/*" --local-dir SynSAR
```

```python
import io, json, tarfile
import numpy as np

with tarfile.open("SynSAR/large/large-000000.tar") as tar:
    sample = {}
    for member in tar:
        world_id, ext = member.name.rsplit(".", 1)
        if sample and sample["id"] != world_id:
            break                                   # first world only
        sample["id"] = world_id
        sample[ext] = tar.extractfile(member).read()

arrays = np.load(io.BytesIO(sample["npz"]))
meta = json.loads(sample["json"])
sar, opt, labels, height = arrays["sar"], arrays["opt"], arrays["label_map"], arrays["height"]

amplitude = np.sqrt(sar)
amplitude /= np.median(amplitude[amplitude > 0])    # amplitude with median 1
```

The loader (https://github.com/JTRNEO/SynSAR) iterates over shards, looks worlds up by id, draws SAR images, class maps
and correspondences, and wraps the dataset for PyTorch.

## Conventions

**Grid.** `S × S` pixels, north up. Pixel `(row, col)` is centered at `x = (col + 0.5) · d − E/2` east and
`y = E/2 − (row + 0.5) · d` north of the world center, with `d` the pixel spacing (`pixel_spacing_m`) and `E` the world
size (`extent_m`, 153.6 m or 512 m). The spacing is 0.3 m when the ground resolution of the acquisition is at most 0.35 m
and 0.5 m otherwise.

**SAR image.** `sar` is a linear intensity (radar brightness, the mean of the detected looks) with speckle. For display
or as a network input, take the amplitude or the decibel value and normalize it by a robust statistic of the image, as in
the example above.

**Correspondences.** `flow_sar2opt[r, c] = (x, y)` is the position in the optical image, in pixels with `x` along
columns and `y` along rows and pixel centers at integer coordinates, of the surface that SAR pixel `(r, c)` shows. It is
an absolute position, not an offset, and NaN where `valid_sar` is false. `flow_opt2sar` and `valid_opt` are the same in
the other direction; at the image border a position in `flow_opt2sar` can lie up to one pixel outside the SAR image. A
correspondence is valid when visibility and the radar response support an unambiguous association with one scene
element: at a SAR pixel with a return above the noise floor, one object must hold at least 90 % of the expected power,
the power-weighted scatterer height must agree with the optically visible surface height within 1.5 m plus 15 % of that
height, and the optical surface points that map to the pixel must spread by at most 1 m in height and one optical pixel
(rms) in position. A pixel below the noise floor is judged by the geometric criteria alone. Layover and mixed returns,
radar shadow, surfaces hidden in the optical view and pixels touched by transient objects (vehicles) at either date are
never valid. Validity therefore means that an unambiguous geometric correspondence exists, not that the SAR image shows
a detectable return there.

**Displacement direction.** `look_azimuth_deg` is the azimuth, clockwise from north, of the horizontal line of sight from
the radar to the scene. Ground range is counted perpendicular to the flight direction: its azimuth `a` is the look azimuth
turned by the angle `d` with `sin d = sin(squint_deg) / sin(incidence_deg)`, `a = look_azimuth_deg + d` for right-looking
and `a = look_azimuth_deg − d` for left-looking images, so the two agree only without squint. In image coordinates the
ground-range direction away from the radar is `(d_col, d_row) = (sin a, −cos a)`; `synsar_data.ground_range_unit`
returns it. A surface above the geocoding surface appears displaced toward the radar along this direction.

**Heights.** `height` is the height above the terrain of the top surface at the pixel center, counting walls, fences,
tree crowns and other vegetation canopies but not vehicles. The terrain itself is not part of the release.

**Two dates.** The SAR image and the optical image show the same static scene at two dates (`days_optical_before_sar`).
Transient objects (vehicles) and the state of the surface, such as crops, can differ between them; `mask_changed` marks map
pixels whose surface differs. `label_map` and `height` describe the SAR date.

## Arrays in detail

`S` is the image size. All 2-D arrays are on the common grid.

| Array | Type | Content |
|---|---|---|
| `sar` | float32 (S, S) | SAR intensity, linear |
| `opt` | uint8 (S, S, 3) | optical image, textured rendering (RGB) |
| `opt_procedural` | uint8 (S, S, 3) | optical image of the same view, rendered from material colors without image textures |
| `label_map` | uint8 (S, S) | land cover class 1–8 in the map frame; vehicles, free-standing walls and fences take the class of the ground below |
| `height` | float32 (S, S) | height above the terrain (m) |
| `label_sar_dom` | uint8 (S, S) | class 1–8 that returns most of the expected power of the SAR pixel; 0 = no return above the noise floor |
| `flow_sar2opt` | float32 (S, S, 2) | optical position `(x, y)` of each SAR pixel; NaN where invalid |
| `valid_sar` | bool (S, S) | the SAR pixel has a valid correspondence |
| `flow_opt2sar` | float32 (S, S, 2) | SAR position `(x, y)` of each optical pixel; NaN where invalid |
| `valid_opt` | bool (S, S) | the optical pixel has a valid correspondence |
| `mask_registration` | bool (S, S) | `valid_sar` and the matched optical pixel has a map-grid height of at most 1 m |
| `mask_registration_opt` | bool (S, S) | `valid_opt` and the pixel has a map-grid height of at most 1 m |
| `mask_no_return` | bool (S, S) | SAR pixel whose expected scene power is below the thermal noise floor (equal to `label_sar_dom == 0`) |
| `mask_layover` | bool (S, S) | SAR pixel that mixes surfaces at different heights or of several classes |
| `mask_shadow` | bool (S, S) | SAR pixel in radar shadow: no visible surface and no return |
| `mask_occl_opt` | bool (S, S) | SAR pixel whose surface is not visible in the optical image |
| `mask_transient` | bool (S, S) | SAR pixel touched by a transient object of either date |
| `mask_geocode_degenerate` | bool (S, S) | SAR pixel where the geocoding on the DEM is close to singular (steep slopes facing the radar); all false with plane geocoding |
| `mask_changed` | bool (S, S) | map pixel whose surface differs between the two dates |
| `mask_transient_opt` | bool (S, S) | optical pixel touched by a transient object of either date |
| `mask_radar_occluded_opt` | bool (S, S) | optical pixel whose surface the radar does not see |
| `view_label` | uint8 (S, S) | class 1–8 of the surface seen by the optical pixel (a visible facade is building); 0 = no surface |
| `view_obj` | int32 (S, S) | object id of that surface, a row of the object table; −1 = no surface |
| `view_inst` | int32 (S, S) | building instance id where `view_label` is 8, else 0; roof and facades of one building share the id |
| `view_height` | float32 (S, S) | height of the visible point above the ground surface at its map position (m): 0 on the ground, the height of the wall point on a facade; negative where the point lies below that surface, mostly on steep ground faces seen from the side; NaN where undefined |
| `view_steep` | bool (S, S) | the visible surface is steeper than 75° (facades: `view_steep & (view_label == 8)`) |

**Object table** (`vobj_*`, one entry per object visible in the optical image): `vobj_id` (the value in `view_obj`),
`vobj_group`, `vobj_kind`, `vobj_sub`, `vobj_cls`, `vobj_name` (integer codes; the words are listed in the metadata under
`object_tables`, for example group `building`, kind `chimney`, class `developed/parking`), `vobj_job` (index of the building
part the object belongs to, −1 for other objects), `vobj_inst` (building instance id, 0 for other objects), `vobj_label`
(class 1–8), `vobj_n_px` and `vobj_n_px_steep` (visible pixels, and those on steep surfaces), `vobj_h_mean`, `vobj_h_p50`,
`vobj_h_p95`, `vobj_h_max` (statistics of `view_height` over the object's pixels, m; NaN for the 0.03 % of objects whose
visible pixels all have an undefined `view_height`).

**Instance table** (`vinst_*`, one entry per building instance visible in the optical image): `vinst_id` (the value in
`view_inst`), `vinst_n_px`, `vinst_n_px_steep` (visible pixels, and those on facades), `vinst_n_objects_visible`,
`vinst_n_jobs_visible` (visible objects and building parts), `vinst_footprint_m2` (footprint area),
`vinst_world_height_m` (design height of the building), `vinst_roof_n_px_nadir`, `vinst_roof_h_p50`, `vinst_roof_h_max`
(pixels and height of the main roof in the map frame; the heights are NaN where it has no pixel), `vinst_h_mean`,
`vinst_h_p50`, `vinst_h_p95`, `vinst_h_max` (statistics of `view_height` over the instance's pixels, m),
`vinst_n_world_entries` (entries of the building in the building list of the world) and `vinst_in_scene` (1 if there is
such an entry; for the 0.8 % of instances without one, `vinst_footprint_m2` and `vinst_world_height_m` are NaN). Three
bookkeeping columns carry no further information: `vinst_n_px_on_building_objects` equals `vinst_n_px`, and
`vinst_n_px_world_panoptic` and `vinst_n_px_footprint` are 0 in every row.

## Metadata

`<id>.json`, and the same fields as columns of `metadata/worlds.csv`:

| Field | Content |
|---|---|
| `id`, `subset` | world id; `small`, `large`, `second_observations` or `twins` (level files: `levels`, see [Simulation levels](#simulation-levels)) |
| `extent_m`, `pixels`, `pixel_spacing_m` | world size in meters `[east–west, north–south]`, image size `[rows, columns]`, pixel spacing in meters |
| `sar.mode` | `umbra_spotlight`, `capella_spotlight` or `capella_stripmap` |
| `sar.polarization` | `HH` or `VV` |
| `sar.look_side` | `right` or `left` |
| `sar.incidence_deg` | incidence angle from the vertical at the scene center |
| `sar.look_azimuth_deg` | azimuth of the line of sight from the radar to the scene, clockwise from north |
| `sar.squint_deg` | squint angle, positive looking forward |
| `sar.slant_range_m` | slant range to the scene center |
| `sar.ground_resolution_m` | ground resolution of the product configuration |
| `sar.azimuth_looks` | number of azimuth looks |
| `sar.nesz_db` | noise-equivalent sigma nought of the acquisition (dB) |
| `sar.geocoding` | `dem` (30 m DEM) or `plane` (plane at the mean terrain height) |
| `optical.off_nadir_deg`, `optical.view_azimuth_deg` | view of the optical image (0 = nadir) |
| `optical.sun_elevation_deg`, `optical.sun_azimuth_deg` | sun position of the optical image |
| `days_optical_before_sar` | days between the optical date and the SAR date |
| `has_buildings` | the land cover map contains the building class |
| `land_cover_share` | share of the classes 1–8 in the land cover map |
| `roles.training`, `roles.monitor` | use in the paper's experiments (below) |
| `has_textured_optical` | the world has the array `opt` |
| `object_tables` | the words of the codes in the object table |

`metadata/worlds.csv` has one row per world with these fields as columns. Nested fields are joined with an underscore
(`sar_incidence_deg`, `role_training`), `extent_m` and `pixels` are single numbers because every world is square, and the
class shares are the columns `share_bareland` … `share_building`. The table adds `shard` (the tar file of the world),
`has_levels`, `traced_levels_identical` and `has_second_observation`. `metadata/second_observations.csv` has the same
columns for the second observations, with `first_observation` in place of the roles.

`ground_resolution_m` and `nesz_db` are settings of the simulated acquisition, not measurements on the image.

## Use in the paper

The paper trains land cover and height models on 9,251 small worlds (`roles.training`; one spotlight mode, VV, incidence
angles of 22–50°) and registration models on 191 large worlds. The matchers were supervised on the pixels of
`mask_registration`: across the 191 large training worlds these are 38.1 % of the SAR pixels, and 37.0 % of them are
below the noise floor. A further 107 small worlds of the same kind were held out to monitor training (`roles.monitor`).
The other 2,489 small worlds have other acquisitions (other modes, HH polarization, or incidence angles outside 22–50°)
and are not in the paper's training sets; seven large worlds were set aside at generation time. All evaluation in the
paper is on real data, which is not part of this dataset.

| | Small worlds, training | Large worlds, training |
|---|---|---|
| Worlds | 9,251 | 191 |
| Mode | Umbra spotlight | Umbra spotlight: 139, Capella spotlight: 41, Capella stripmap: 11 |
| Polarization | VV | VV: 143, HH: 48 |
| Incidence angle, 5th–95th percentile | 24–50° | 20–54° |
| Ground resolution, 5th–95th percentile | 0.25–1.0 m | 0.3–1.4 m |
| Pixel spacing 0.5 m / 0.3 m | 6,526 / 2,725 | 159 / 32 |

## Simulation levels

`levels/` holds the images of the six lower simulation levels of the paper's controlled study for every training world;
the seventh level, L4, is the array `sar` of the world itself.

| Level | Image |
|---|---|
| `L0` | class-mean intensities in map geometry: no layover, foreshortening or shadow |
| `L1` | radar projection: the dominant-return class of each pixel, including no return, with the mean intensity of that class |
| `GS` | the same radar-geometry class map with the intensity distribution of each class, values randomized within each class |
| `Ld` | ray traced, distributed scattering only |
| `L2` | adds coherent structural returns from facets and thin cylinders |
| `L3` | adds second-bounce reflections |
| L4 = `sar` | up to five bounces: the full simulator |

L0, L1 and GS are constructed from the class statistics of the Ld image. Speckle is present at every level. A level file
`<id>.npz` holds the arrays `L0`, `L1`, `GS`, `Ld`, `L2`, `L3` (float32 intensities on the grid of the world),
`label_sar_dom_Ld` (the radar-geometry class map of the Ld image, which L1 and GS use) and `L0_flow_to_opt`, `L0_valid`:
L0 is an image in map geometry, so it has its own correspondence to the optical image. The levels L1 to L3 and GS share the
correspondences of the world. In 671 small worlds without buildings and with predominantly natural land cover, Ld, L2, L3
and L4 are one image: their level files hold `L0`, `L1`, `GS` and the correspondence of L0 only, `sar` stands for the four
traced levels, and `label_sar_dom` is the class map of L1 and GS (`traced_levels_identical` is true).

The `<id>.json` of a level file holds `id` (the id of the world), `subset` (`levels`), `world_subset` (`small` or `large`),
`pixels`, `pixel_spacing_m`, `levels` (the level images in the file) and `traced_levels_identical`; the acquisition and the
scene are described in the metadata of the world. The loader and `metadata/index.csv` call the two groups of level files
`levels_small` and `levels_large`.

## Second observations

`second_observations/` holds a second SAR observation of 1,800 small training worlds: another VV spotlight acquisition
with the same pixel spacing and an incidence angle that differs from the first by 10–28°; in about half of them the
radar looks from the other side. The scene, the land cover map, the height map and the optical images are those of the
first observation and are repeated in the file, so that it can be used on its own; the SAR image and everything derived
from the acquisition (radar-geometry class map, correspondences, SAR-side masks) are new. `first_observation` names the
world.

## Digital twins

`twins/` holds the renderings that the paper compares with observed SAR images: digital twins of 60 tiles in Amsterdam
(256 m × 256 m, 512 × 512 px at 0.5 m), each rendered under the geometry of two Umbra acquisitions of the area, A and B,
which look from opposite directions at about 46° incidence. A twin takes its buildings from 3DBAG, its land cover from the
Dutch large-scale topographic map (BGT) and its trees from AHN4, on flat terrain with default materials.
From 3DBAG, a building takes its footprint, a single height and a flat-or-slanted roof label; roof geometry, facades and
smaller objects are sampled procedurally with the same rules as in the synthetic worlds.

| | Acquisition A | Acquisition B |
|---|---|---|
| Umbra collect | `6e9656e6-cdd9-4459-90a1-21f76c23bfb5` | `5b65b87e-caa8-420f-8f9a-67b068110ae2` |
| Satellite, start (UTC) | `UMBRA_06`, 2023-12-02 09:49 | `UMBRA_04`, 2023-02-16 20:03 |
| Incidence angle | 46.2° | 45.8° |
| Look side, look azimuth | right, 76° | left, 248° |
| Ground resolution, azimuth looks | 0.51 m, 2 | 0.46 m, 1 |
| Polarization | VV | VV |

A rendering `twin_NN_A` or `twin_NN_B` holds `sar`, `label_map`, `height`, `label_sar_dom`, `mask_layover` and
`mask_shadow` as defined above, and the six lower simulation levels of the same twin and acquisition (`L0`, `L1`, `GS`,
`Ld`, `L2`, `L3` and `label_sar_dom_Ld`, see [Simulation levels](#simulation-levels)). There is no optical image and no
correspondence, and the preview shows the SAR image alone. The land cover map and the height map of a tile are the same
in its two renderings.

The metadata has the fields of a world that apply (`sar.*`, `extent_m`, `pixels`, `pixel_spacing_m`, `has_buildings`,
`land_cover_share`), names the level images of the file in `levels`, and adds `tile` (`twin_01` … `twin_60`),
`acquisition` (`A` or `B`), the position of the tile (`crs`, EPSG:32631, and `bounds`: west, south, east and north in
meters; `look_azimuth_deg` is counted from the grid north of this system) and `umbra` (collect, satellite and start time
of the acquisition whose geometry is simulated). `metadata/twins.csv` has one row per rendering.

The observed images are not part of this dataset. Both collects are published in the
[Umbra Open Data Program](https://registry.opendata.aws/umbra-open-data/) (CC BY 4.0). The twins are derived from
[3DBAG](https://docs.3dbag.nl/en/copyright/) (© 3DBAG by tudelft3d and 3DGI, CC BY 4.0; changes: one height and a roof
label per building, procedural detail added), [BGT](https://api.pdok.nl/lv/bgt/ogc/v1) (from the PDOK service, which
states CC0 1.0) and [AHN4](https://data.overheid.nl/en/dataset/36461-actueel-hoogtebestand-nederland-dsm--ahn4-) (CC0 1.0).

## Optical images

Each world has two renderings of the same optical view. `opt` is the textured rendering used in the paper's experiments.
`opt_procedural` renders the same scene and view from material colors and shading alone, without image textures. They share
the geometry, the labels and the correspondences. One world, `small_09688`, has no `opt` (`has_textured_optical` is false).

## Scope and limitations

- The images are detected intensities. The phase of distributed returns is random, so the data do not support
  interferometry, and no complex images are provided.
- One polarization per image (HH or VV); there are no dual-polarization pairs.
- The worlds are synthetic and procedural; they do not depict real places. Only the digital twins model real places:
  60 tiles, built from public geodata with procedural detail.
- Heights are relative to the terrain, and the terrain model is not included.
- The world size in the metadata (153.6 m, 512 m) and the image extent differ by up to one pixel (307 px × 0.5 m = 153.5 m,
  1707 px × 0.3 m = 512.1 m).
- Correspondences are exact for the simulated geometry. The forward and inverse fields agree to a median of 0.36 pixels
  (optical to SAR and back through the nearest SAR pixel), which reflects pixel discretization.
