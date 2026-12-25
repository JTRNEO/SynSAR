"""Tests of the reader on a tiny dataset written to a temporary folder (no download needed).

    pip install pytest
    pytest tests
"""
import math
import csv
import io
import json
import tarfile

import numpy as np
import pytest

import synsar_data as sd

N = 16


def _world(world_id, subset="small", seed=0, first=None):
    rng = np.random.default_rng(seed)
    xx, yy = np.meshgrid(np.arange(N), np.arange(N))
    grid = np.stack([xx, yy], -1).astype(np.float32)                    # (x, y) of every pixel
    valid = np.ones((N, N), bool)
    valid[0, :] = False
    shift = np.array([2.0, 0.0], np.float32)                            # every SAR pixel shows a surface 2 px to the east
    valid_sar = valid & (grid[..., 0] + 2 <= N - 1)
    valid_opt = valid & (grid[..., 0] - 2 >= 0)
    arrays = {
        "sar": rng.gamma(1.0, 1.0, (N, N)).astype(np.float32),
        "opt": rng.integers(0, 255, (N, N, 3), dtype=np.uint8),
        "opt_procedural": rng.integers(0, 255, (N, N, 3), dtype=np.uint8),
        "label_map": rng.integers(1, 9, (N, N)).astype(np.uint8),
        "height": rng.uniform(0, 5, (N, N)).astype(np.float32),
        "flow_sar2opt": np.where(valid_sar[..., None], grid + shift, np.nan).astype(np.float32),
        "valid_sar": valid_sar,
        "flow_opt2sar": np.where(valid_opt[..., None], grid - shift, np.nan).astype(np.float32),
        "valid_opt": valid_opt,
        "mask_registration": valid_sar,
    }
    meta = {"id": world_id, "subset": subset, "extent_m": [8.0, 8.0], "pixels": [N, N], "pixel_spacing_m": 0.5,
            "sar": {"look_azimuth_deg": 90.0, "incidence_deg": 35.0}}
    if first:
        meta["first_observation"] = first
    return arrays, meta


def _write_shard(path, samples):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tarfile.open(path, "w") as tar:
        for world_id, arrays, meta in samples:
            buf = io.BytesIO()
            np.savez_compressed(buf, **arrays)
            for ext, data in (("npz", buf.getvalue()), ("json", json.dumps(meta).encode()), ("jpg", b"\xff\xd8preview")):
                if ext == "jpg" and meta["subset"] == "levels":
                    continue
                info = tarfile.TarInfo(f"{world_id}.{ext}")
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))


def _index_rows(root, subset, rel):
    rows = {}
    with tarfile.open(root / rel) as tar:
        for member in tar:
            world_id, ext = member.name.rsplit(".", 1)
            row = rows.setdefault(world_id, {"id": world_id, "subset": subset, "shard": rel})
            row[f"{ext}_offset"], row[f"{ext}_size"] = member.offset_data, member.size
    return list(rows.values())


@pytest.fixture(scope="module")
def root(tmp_path_factory):
    root = tmp_path_factory.mktemp("synsar")
    a1, m1 = _world("small_00001", seed=1)
    a2, m2 = _world("small_00002", seed=2)
    a3, m3 = _world("small_00003", seed=3)
    _write_shard(root / "small/small-000000.tar", [("small_00001", a1, m1), ("small_00002", a2, m2)])
    _write_shard(root / "small/small-000001.tar", [("small_00003", a3, m3)])
    ao, mo = _world("small_00001_obs2", "second_observations", seed=4, first="small_00001")
    _write_shard(root / "second_observations/second-observations-000000.tar", [("small_00001_obs2", ao, mo)])
    levels = {"L0": a1["sar"] * 2, "L1": a1["sar"] * 3}
    _write_shard(root / "levels/small/levels-small-000000.tar", [("small_00001", levels, {"id": "small_00001", "subset": "levels"})])
    twins = []
    for acq, azimuth in (("A", 76.0), ("B", 248.0)):
        at, mt = _world(f"twin_01_{acq}", "twins", seed=5)              # the same map layers, another SAR image
        twin = {"sar": at["sar"] * (1.0 if acq == "A" else 2.0), "label_map": at["label_map"], "height": at["height"], "L0": at["sar"]}
        mt.update(tile="twin_01", acquisition=acq, sar={"look_azimuth_deg": azimuth, "incidence_deg": 46.0})
        twins.append((f"twin_01_{acq}", twin, mt))
    _write_shard(root / "twins/twins-000000.tar", twins)
    rows = (_index_rows(root, "small", "small/small-000000.tar") + _index_rows(root, "small", "small/small-000001.tar")
            + _index_rows(root, "second_observations", "second_observations/second-observations-000000.tar")
            + _index_rows(root, "levels_small", "levels/small/levels-small-000000.tar")
            + _index_rows(root, "twins", "twins/twins-000000.tar"))
    (root / "metadata/splits").mkdir(parents=True)
    fields = ["id", "subset", "shard", "npz_offset", "npz_size", "json_offset", "json_size", "jpg_offset", "jpg_size"]
    with open(root / "metadata/index.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)
    with open(root / "metadata/worlds.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "subset", "pixels", "pixel_spacing_m", "role_training", "role_monitor"])
        w.writerow(["small_00001", "small", N, 0.5, "true", "false"])
        w.writerow(["small_00002", "small", N, 0.5, "false", ""])
    (root / "metadata/splits/training_small.txt").write_text("small_00001\nsmall_00003\n")
    return root


def test_load_by_id(root):
    world = sd.load(root, "small_00001")
    assert world.id == "small_00001" and world.meta["subset"] == "small"
    assert world["sar"].shape == (N, N) and world["sar"].dtype == np.float32
    assert "opt" in world and "L0" not in world
    assert world.preview.startswith(b"\xff\xd8")
    assert sorted(world.arrays(["sar", "height"])) == ["height", "sar"]


def test_twins(root):
    a, b = sd.load(root, "twin_01_A"), sd.load(root, "twin_01_B")
    assert a.meta["tile"] == b.meta["tile"] == "twin_01" and (a.meta["acquisition"], b.meta["acquisition"]) == ("A", "B")
    assert np.array_equal(a["label_map"], b["label_map"]) and not np.array_equal(a["sar"], b["sar"])
    assert "L0" in a and "opt" not in a
    assert [s.id for s in sd.iter_subset(root, "twins", extensions=("json",))] == ["twin_01_A", "twin_01_B"]
    ua, ub = sd.ground_range_unit(a.meta), sd.ground_range_unit(b.meta)
    assert ua[0] * ub[0] + ua[1] * ub[1] < -0.9                          # the two acquisitions look from opposite directions


def test_levels_and_second_observation(root):
    levels = sd.load(root, "small_00001", "levels_small")
    assert levels.keys() == ["L0", "L1"] and levels.preview is None
    np.testing.assert_array_equal(levels["L0"], sd.load(root, "small_00001")["sar"] * 2)
    second = sd.load(root, "small_00001_obs2")
    assert second.meta["first_observation"] == "small_00001"


def test_unknown_id(root):
    with pytest.raises(KeyError):
        sd.load(root, "small_99999")
    with pytest.raises(KeyError):
        sd.load(root, "small_00002", "levels_small")
    with pytest.raises(ValueError):
        sd.list_shards(root, "medium")


def test_iteration(root):
    assert [s.id for s in sd.iter_subset(root, "small")] == ["small_00001", "small_00002", "small_00003"]
    ids = sd.read_split(root, "training_small")
    assert [s.id for s in sd.iter_subset(root, "small", ids=ids, extensions=("npz",))] == ids
    assert [s.id for s in sd.iter_shard(sd.list_shards(root, "small")[1])] == ["small_00003"]


def test_tables(root):
    table = sd.read_table(root)
    assert table[0] == {"id": "small_00001", "subset": "small", "pixels": N, "pixel_spacing_m": 0.5, "role_training": True,
                        "role_monitor": False}
    assert table[1]["role_monitor"] is None
    assert len(sd.read_index(root)) == 7                               # three worlds, one second observation, one level file, two twin renderings


def test_geometry(root):
    world = sd.load(root, "small_00001")
    d_col, d_row = sd.ground_range_unit(world.meta)                    # the radar looks east
    assert d_col == pytest.approx(1.0) and d_row == pytest.approx(0.0, abs=1e-12)
    offset = sd.offset_sar_to_optical(world)
    np.testing.assert_allclose(offset[world["valid_sar"]], np.tile([2.0, 0.0], (int(world["valid_sar"].sum()), 1)))
    disp = sd.range_displacement_m(world)
    np.testing.assert_allclose(disp[world["valid_sar"]], 1.0)          # 2 px of 0.5 m, away from the radar
    assert np.isnan(disp[~world["valid_sar"]]).all()
    assert sd.round_trip_error(world).max() == 0.0


def test_ground_range_with_squint():
    sar = {"look_azimuth_deg": 90.0, "incidence_deg": 30.0, "squint_deg": 0.0, "look_side": "right"}
    assert sd.ground_range_unit({"sar": sar}) == pytest.approx((1.0, 0.0), abs=1e-12)
    d = math.asin(math.sin(math.radians(15.0)) / math.sin(math.radians(30.0)))            # 31.2 degrees
    right = sd.ground_range_unit({"sar": dict(sar, squint_deg=15.0)})                      # turned clockwise: toward the south
    left = sd.ground_range_unit({"sar": dict(sar, squint_deg=15.0, look_side="left")})     # counterclockwise: toward the north
    assert right == pytest.approx((math.cos(d), math.sin(d))) and left == pytest.approx((math.cos(d), -math.sin(d)))
    assert sd.ground_range_unit({"sar": dict(sar, squint_deg=-15.0)}) == pytest.approx(left)


def test_matches_and_resampling(root):
    world = sd.load(root, "small_00001")
    p_sar, p_opt = sd.sample_matches(world, 50, np.random.default_rng(0))
    assert p_sar.shape == (50, 2) and p_opt.shape == (50, 2)
    np.testing.assert_allclose(p_opt - p_sar, np.tile([2.0, 0.0], (50, 1)))
    warped = sd.resample(world["opt"], world["flow_sar2opt"], world["valid_sar"])
    valid = world["valid_sar"]
    np.testing.assert_array_equal(warped[valid], np.roll(world["opt"], -2, axis=1)[valid])
    assert (warped[~valid] == 0).all()
    nearest = sd.resample(world["label_map"], world["flow_sar2opt"], world["valid_sar"], order=0)
    np.testing.assert_array_equal(nearest[valid], np.roll(world["label_map"], -2, axis=1)[valid])


def test_crop_pair(root):
    world = sd.load(root, "small_00001")
    pair = sd.crop_pair(world, top=4, left=4, size=8)
    assert pair["sar"].shape == (8, 8) and pair["opt"].shape == (8, 8, 3) and pair["flow"].shape == (8, 8, 2)
    assert pair["valid"][:, :6].all() and not pair["valid"][:, 6:].any()        # the last two columns map outside the crop
    np.testing.assert_allclose(pair["flow"][0, 0], [2.0, 0.0])
    assert np.isnan(pair["flow"][~pair["valid"]]).all()
    for top, left, size in ((N - 7, 0, 8), (0, N - 7, 8), (-1, 0, 8), (0, 0, N + 1)):     # windows that leave the image
        with pytest.raises(ValueError):
            sd.crop_pair(world, top=top, left=left, size=size)


def test_display(root):
    sar = sd.load(root, "small_00001")["sar"]
    amp = sd.amplitude(sar)
    assert np.median(amp[amp > 0]) == pytest.approx(1.0)
    assert sd.sar_display(sar).dtype == np.uint8 and sd.amplitude_to_dn(sar).dtype == np.uint8
    assert sd.colorize(np.array([[0, 8]], np.uint8)).tolist() == [[[0, 0, 0], [222, 31, 7]]]
    assert sd.height_display(np.array([[0.0, 4.0]], np.float32)).tolist() == [[0, 255]]
    assert sd.mask_overlay(np.zeros((2, 2), np.uint8), np.eye(2, dtype=bool)).shape == (2, 2, 3)


def test_torch_dataset(root):
    torch = pytest.importorskip("torch")
    from synsar_data.torch_data import RandomCrop, WorldDataset

    data = WorldDataset(root, "small", sd.read_split(root, "training_small"), arrays=("sar", "label_map", "height"),
                        transform=RandomCrop(8))
    assert len(data) == 2
    item = data[0]
    assert item["sar"].shape[-2:] == (8, 8) and item["label_map"].shape[-2:] == (8, 8)
    assert isinstance(item["sar"], torch.Tensor)
    with pytest.raises(KeyError):
        WorldDataset(root, "small", ["small_99999"])


class CropPlaces:
    """for the next test: item ``i`` tells which window of a 512 x 512 image it got"""

    def __init__(self, crop):
        self.crop = crop

    def __len__(self):
        return 16

    def __getitem__(self, i):
        return int(self.crop({"place": np.arange(512 * 512).reshape(512, 512)})["place"][0, 0])


def test_random_crop_in_workers():
    torch = pytest.importorskip("torch")
    from synsar_data.torch_data import RandomCrop

    loader = torch.utils.data.DataLoader(CropPlaces(RandomCrop(8)), batch_size=1, num_workers=2)
    torch.manual_seed(5)
    first, second = [int(x) for x in loader], [int(x) for x in loader]
    assert len(set(first)) == 16 and set(first) != set(second)          # every worker and every epoch draws its own windows
    torch.manual_seed(5)
    assert [int(x) for x in loader] == first
