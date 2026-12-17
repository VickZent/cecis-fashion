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


def test_face_uv_fills_the_texture():
    # La cara es una proyeccion frontal que llena la textura: los rasgos caen bien adentro y 1 dm mide al menos 0.35 de UV
    # (con la UV de MakeHuman eran 0.108: los ojos salian de unos 18 px y la cara parecia plana).
    uv = json.loads((ASSETS / "c1.face_uv.json").read_text(encoding="utf-8"))
    for key in ("eye_l", "eye_r", "brow_l", "brow_r", "mouth", "nose"):
        assert key in uv, key
        u, v = uv[key]
        assert 0.05 <= u <= 0.95 and 0.05 <= v <= 0.95, (key, uv[key])
    assert uv["uv_per_dm_side"] >= 0.35 and uv["uv_per_dm_up"] >= 0.35
    assert uv["up"] == [0, -1]


def test_hair_layers_are_single_uv_mapped_shells():
    # El cabello es un cascaron propio (una primitiva, con UV para la textura de mechones), no un casquete recortado del cuerpo.
    from budget import _read_json_chunk
    gltf = _read_json_chunk(C1.read_bytes())
    mats = [m["name"] for m in gltf["materials"]]
    for name in ("hair_long", "hair_short"):
        mesh = next(m for m in gltf["meshes"] if m["name"].startswith(name))
        assert len(mesh["primitives"]) == 1, name
        prim = mesh["primitives"][0]
        assert "TEXCOORD_0" in prim["attributes"], name
        assert mats[prim["material"]] == "hair", name


# ---- documentacion de la ruta B (clienta generada con IA) ----
TOOLS = Path(__file__).parent
SPEC = TOOLS.parent.parent / "docs" / "superpowers" / "specs" / "2026-12-15-salon-3d-tipo-tienda-design.md"


def test_readme_explains_how_to_rebuild_the_ai_clienta_and_what_is_measured_by_hand():
    t = (TOOLS / "README.md").read_text(encoding="utf-8")
    for needle in ("rig_trellis.py", "face_prepare.py", "?model=trellis", "scipy",
                   "trellis_joints.py", "trellis_weights.py", "MESH_LANDMARKS", "FACE_OVAL", "NECK_BAND", "medidos a mano"):
        assert needle in t, needle


def test_spec_does_not_present_a_new_ai_clienta_as_a_mechanical_pipeline():
    s = SPEC.read_text(encoding="utf-8")
    assert "medidos a mano" in s
    assert "trellis_joints.py" in s


def test_licenses_cite_verifiable_sources_for_trellis_and_gemini():
    t = (TOOLS / "LICENSES.md").read_text(encoding="utf-8")
    assert "huggingface.co/microsoft/TRELLIS-image-large" in t
    assert "github.com/microsoft/TRELLIS" in t
    assert "terms_12_20_24" in t
    assert "9to5google" not in t, "enlace que no se pudo verificar"
