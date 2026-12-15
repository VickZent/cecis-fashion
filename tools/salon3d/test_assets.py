import json
from pathlib import Path

from budget import DEFAULT_BUDGET, check_budget, inspect_glb

ASSETS = Path(__file__).parent / "assets"
C1 = ASSETS / "c1.glb"


def test_each_glb_within_budget():
    for f in sorted(ASSETS.glob("*.glb")):
        assert check_budget(inspect_glb(str(f)), DEFAULT_BUDGET) == [], f.name


def test_c1_exists():
    assert C1.exists()


def test_c1_has_mixamo_skeleton():
    r = inspect_glb(str(C1))
    assert r["bones"] >= 50
    assert "mixamorig:Hips" in r["bone_names"]
    assert "body" in r["meshes"]


LAYER_MESHES = {"body", "hair_long", "hair_short", "top_tirantes", "top_cuello", "bottom_falda", "shoes"}


def test_c1_has_all_layers():
    r = inspect_glb(str(C1))
    assert LAYER_MESHES <= set(r["meshes"]), sorted(LAYER_MESHES - set(r["meshes"]))


def test_c1_layer_materials():
    assert 5 <= inspect_glb(str(C1))["materials"] <= 6


def test_c1_has_three_animations():
    assert inspect_glb(str(C1))["animations"] == ["idle", "sit", "walk"]


def test_face_uv_centers_in_unit_square():
    uv = json.loads((ASSETS / "c1.face_uv.json").read_text(encoding="utf-8"))
    for key in ("eye_l", "eye_r", "brow_l", "brow_r", "mouth"):
        assert key in uv, key
        u, v = uv[key]
        assert 0 <= u <= 1 and 0 <= v <= 1, (key, uv[key])
