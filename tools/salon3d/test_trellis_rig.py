"""Pruebas del esqueleto y los pesos de la clienta generada con IA (ruta B). Solo numpy: no necesitan Blender."""
import json
import struct
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent / "blender"))
import trellis_joints as tj  # noqa: E402
import trellis_weights as tw  # noqa: E402

SOURCE = Path(__file__).parent / "assets" / "source" / "clienta1_trellis_source.glb"


def read_glb_mesh(path):
    """Posiciones (en ejes de Blender: z arriba, frente en -y) y triangulos del primer primitivo de un .glb sin comprimir."""
    data = Path(path).read_bytes()
    jl, _ = struct.unpack_from("<II", data, 12)
    gltf = json.loads(data[20:20 + jl])
    bin_start = 20 + jl + 8

    def accessor(i):
        a = gltf["accessors"][i]
        bv = gltf["bufferViews"][a["bufferView"]]
        dtype = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]
        width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        off = bin_start + bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(data, dtype=dtype, count=a["count"] * width, offset=off).reshape(a["count"], width)

    prim = gltf["meshes"][0]["primitives"][0]
    g = accessor(prim["attributes"]["POSITION"]).astype(float)
    tri = accessor(prim["indices"]).reshape(-1, 3).astype(int)
    return np.c_[g[:, 0], -g[:, 2], g[:, 1]], tri


@pytest.fixture(scope="module")
def skin():
    V, T = read_glb_mesh(SOURCE)
    inv, Tw = tw.weld(V, T)
    Wv = np.zeros((inv.max() + 1, 3))
    Wv[inv] = V
    P, z0, H = tw.normalize(Wv)
    W, bones, grp, names = tw.skin_weights(P, Tw)
    return {"V": V, "T": T, "inv": inv, "Tw": Tw, "P": P, "W": W, "bones": bones, "grp": grp, "names": names}


def test_joint_table_is_a_mixamo_skeleton():
    assert len(tj.BONES) == 22
    assert [b for b, (_h, _t, parent) in tj.BONES.items() if parent is None] == ["Hips"]
    for name, (head, tail, parent) in tj.BONES.items():
        assert parent is None or parent in tj.BONES, name
        assert np.linalg.norm(np.array(tail) - np.array(head)) > 0.02, name
    # Las animaciones de build_character.build_animations piden estos huesos
    needed = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"] + [s + p for s in ("Left", "Right") for p in ("Shoulder", "Arm", "ForeArm", "UpLeg", "Leg", "Foot")]
    assert set(needed) <= set(tj.BONES)


def test_left_and_right_bones_mirror_each_other():
    for name, (head, tail, parent) in tj.BONES.items():
        if not name.startswith("Left"):
            continue
        h2, t2, p2 = tj.BONES["Right" + name[4:]]
        assert np.allclose(np.array(h2), [-head[0], head[1], head[2]]), name
        assert np.allclose(np.array(t2), [-tail[0], tail[1], tail[2]]), name
        assert p2 == (parent.replace("Left", "Right") if parent.startswith("Left") else parent)


def test_weights_add_up_to_one_with_at_most_four_bones(skin):
    W = skin["W"]
    assert W.shape == (len(skin["P"]), len(tj.BONES)) and skin["bones"] == list(tj.BONES)
    assert np.allclose(W.sum(1), 1.0)
    assert (W >= 0).all()
    assert ((W > 0).sum(1) <= 4).all()


def _dominant(skin, mask):
    return np.array(skin["bones"])[skin["W"][mask].argmax(1)]


def test_hands_follow_the_arms_even_where_they_touch_the_hips(skin):
    # La mano de la malla toca la cadera: los vertices de la mano (afuera de x=0.12) deben ir con el brazo, no con el muslo.
    P = skin["P"]
    for sign, side in ((1, "Left"), (-1, "Right")):
        m = (np.sign(P[:, 0]) == sign) & (np.abs(P[:, 0]) > 0.12) & (P[:, 2] > 0.40) & (P[:, 2] < 0.46)
        assert m.sum() > 20
        dom = _dominant(skin, m)
        share = np.mean([d in (side + "Hand", side + "ForeArm") for d in dom])
        assert share > 0.9, (side, share)


def test_each_side_uses_only_its_own_bones(skin):
    P, W, bones = skin["P"], skin["W"], skin["bones"]
    for side, sign in (("Left", 1), ("Right", -1)):
        cols = [i for i, b in enumerate(bones) if b.startswith(side) and "Shoulder" not in b]
        own = (np.sign(P[:, 0]) == sign) | (np.abs(P[:, 0]) < 0.02)
        assert W[~own][:, cols].max() < 0.05, side


def test_arms_and_legs_never_share_a_vertex(skin):
    W, bones = skin["W"], skin["bones"]
    arm = [i for i, b in enumerate(bones) if b.endswith(("Arm", "ForeArm", "Hand")) and "UpLeg" not in b]
    leg = [i for i, b in enumerate(bones) if b.endswith(("UpLeg", "Leg", "Foot", "ToeBase"))]
    assert not ((W[:, arm].sum(1) > 0.01) & (W[:, leg].sum(1) > 0.01)).any()


def test_head_feet_and_pelvis_follow_their_bones(skin):
    P = skin["P"]
    assert set(_dominant(skin, P[:, 2] > 0.93)) == {"Head"}
    assert set(_dominant(skin, (P[:, 2] < 0.04) & (P[:, 0] > 0.02))) <= {"LeftFoot", "LeftToeBase"}
    assert set(_dominant(skin, (P[:, 2] < 0.04) & (P[:, 0] < -0.02))) <= {"RightFoot", "RightToeBase"}
    pelvis = (np.abs(P[:, 0]) < 0.05) & (P[:, 2] > 0.47) & (P[:, 2] < 0.53)
    assert set(_dominant(skin, pelvis)) <= {"Hips", "Spine"}
    # Una pierna se divide en muslo, pantorrilla y pie de arriba abajo
    thigh = (P[:, 0] > 0.03) & (P[:, 0] < 0.08) & (P[:, 2] > 0.30) & (P[:, 2] < 0.40)
    shin = (P[:, 0] > 0.03) & (P[:, 0] < 0.08) & (P[:, 2] > 0.12) & (P[:, 2] < 0.22)
    assert set(_dominant(skin, thigh)) == {"LeftUpLeg"} and set(_dominant(skin, shin)) == {"LeftLeg"}


def test_cut_only_removes_triangles_that_join_an_arm_to_the_body_below_the_sleeve(skin):
    P, Tw, grp, names = skin["P"], skin["Tw"], skin["grp"], skin["names"]
    cut = tw.arm_body_bridges(P, Tw, grp, names)
    assert cut.dtype == bool and cut.shape == (len(Tw),)
    assert 20 < cut.sum() < 200
    arm = np.isin(grp, [names.index("armL"), names.index("armR")])[Tw]
    assert (arm[cut].any(1) & ~arm[cut].all(1)).all()
    assert P[Tw[cut], 2].max() < 0.58 and P[Tw[cut], 2].min() > 0.39


def read_glb_json(path):
    data = Path(path).read_bytes()
    jl, _ = struct.unpack_from("<II", data, 12)
    return json.loads(data[20:20 + jl])


def test_exported_clienta_has_a_baked_head_and_a_3d_choker_sharing_the_skeleton():
    gltf = read_glb_json(Path(__file__).parent / "assets" / "c1_trellis.glb")
    nodes = {n.get("name"): n for n in gltf["nodes"]}
    assert "choker" in nodes and "face_overlay" not in nodes               # el collar es otro objeto; ya no hay una capa de cara pegada encima
    assert len(gltf["skins"]) == 1, "la cabeza, el cuerpo y el collar comparten el mismo esqueleto"
    mat = {m["name"]: m for m in gltf["materials"]}
    assert {"head", "choker"} <= set(mat), mat
    assert all(m.get("alphaMode", "OPAQUE") == "OPAQUE" for m in gltf["materials"])   # nada transparente: la cara es la misma superficie de la malla
    body = next(m for m in gltf["meshes"] if m.get("name") == "body")
    assert len(body["primitives"]) == 2, "el cuerpo y la cabeza son la misma malla con dos materiales"
    choker = next(m for m in gltf["meshes"] if m.get("name") == "choker")
    prim = choker["primitives"][0]
    attrs = prim.get("extensions", {}).get("KHR_draco_mesh_compression", {}).get("attributes", prim["attributes"])
    assert {"POSITION", "COLOR_0", "JOINTS_0", "WEIGHTS_0"} <= set(attrs), attrs   # el color del cuero y del dije sale del vertice
    assert len(gltf["images"]) == 2                                        # la textura del cuerpo y la de la cabeza


def test_exported_clothes_are_separate_pieces_with_their_own_material_so_they_can_be_swapped():
    """La blusa, el pantalon y los tenis son objetos propios (cambiar de ropa = cambiar de objeto o de material), todos en el mismo esqueleto."""
    gltf = read_glb_json(Path(__file__).parent / "assets" / "c1_trellis.glb")
    meshes = {m.get("name"): m for m in gltf["meshes"]}
    assert {"body", "top", "bottom", "shoes", "choker"} == set(meshes), set(meshes)
    nodes = {n.get("name"): n for n in gltf["nodes"]}
    for name in ("top", "bottom", "shoes", "body", "choker"):
        assert "skin" in nodes[name], f"{name} comparte el esqueleto de la clienta"
    assert len(gltf["skins"]) == 1
    mats = [gltf["materials"][meshes[n]["primitives"][0]["material"]]["name"] for n in ("top", "bottom", "shoes")]
    assert mats == ["top", "bottom", "shoes"], mats                       # un material por prenda: se puede tenir o cambiar sin tocar lo demas
    assert len(gltf["images"]) == 2                                        # las prendas usan la misma textura del atlas: no pesan mas
    assert len({m["name"] for m in gltf["materials"]}) == len(gltf["materials"]) == 6


def test_clienta_materials_are_matte_not_metallic():
    # El .glb de TRELLIS no dice "metallicFactor", y por omision glTF lo toma como 1: la ropa y la piel salian grises y sin color.
    gltf = read_glb_json(Path(__file__).parent / "assets" / "c1_trellis.glb")
    for m in gltf["materials"]:
        pbr = m["pbrMetallicRoughness"]
        if m["name"] == "choker":                                          # cuero negro con brillo y un dije plateado: es lo unico que refleja
            assert 0 < pbr.get("metallicFactor", 1.0) <= 0.5 and 0.3 <= pbr.get("roughnessFactor", 1.0) <= 0.6
            continue
        assert pbr.get("metallicFactor", 1.0) == 0, m["name"]
        if m["name"] == "shoes":                                           # lona y hule: un poco de brillo, nunca metal
            assert 0.5 <= pbr.get("roughnessFactor", 1.0) <= 0.8
            continue
        assert pbr.get("roughnessFactor", 1.0) >= 0.8, m["name"]
