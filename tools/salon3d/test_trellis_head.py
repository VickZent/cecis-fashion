"""Pruebas de la cabeza integrada de la clienta de IA (ruta B): cara horneada en una textura propia, collar y dije en 3D. Solo numpy.

La cara ya no es una capa transparente pegada encima: se hornea (trellis_head.bake_head_texture) mezclando punto por punto la foto
nitida con la textura del cuerpo, y el collar y el dije son piezas con volumen que siguen el cuello (trellis_head.choker_band y pendant).
"""
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent / "blender"))
import trellis_face as tf  # noqa: E402
import trellis_head as th  # noqa: E402
import trellis_weights as tw  # noqa: E402
from test_trellis_rig import SOURCE, read_glb_mesh  # noqa: E402

SRC = Path(SOURCE)
SOURCE_DIR = SRC.parent
PHOTO = SOURCE_DIR / "clienta1_face_ready.jpg"
LANDMARKS = SOURCE_DIR / "clienta1_face_ready.landmarks.json"


def read_glb_uv_atlas(path):
    """UV por esquina de cada triangulo (m, 3, 2) y la textura base (filas desde arriba) del primer primitivo de un .glb sin comprimir."""
    data = Path(path).read_bytes()
    jl, _ = struct.unpack_from("<II", data, 12)
    gltf = json.loads(data[20:20 + jl])
    bs = 20 + jl + 8

    def accessor(i):
        a = gltf["accessors"][i]
        bv = gltf["bufferViews"][a["bufferView"]]
        dtype = {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]]
        width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        off = bs + bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(data, dtype=dtype, count=a["count"] * width, offset=off).reshape(a["count"], width)

    prim = gltf["meshes"][0]["primitives"][0]
    uv = accessor(prim["attributes"]["TEXCOORD_0"]).astype(float)
    tri = accessor(prim["indices"]).reshape(-1, 3).astype(int)
    bv = gltf["bufferViews"][gltf["images"][0]["bufferView"]]
    png = data[bs + bv.get("byteOffset", 0): bs + bv.get("byteOffset", 0) + bv["byteLength"]]
    atlas = np.asarray(Image.open(io.BytesIO(png)).convert("RGB"))
    corner = uv[tri].copy()
    corner[..., 1] = 1.0 - corner[..., 1]                 # glTF: v hacia abajo -> v hacia arriba, como las UV de Blender
    return corner, atlas


@pytest.fixture(scope="module")
def head():
    V, T = read_glb_mesh(SRC)
    inv, Tw = tw.weld(V, T)
    Wv = np.zeros((inv.max() + 1, 3))
    Wv[inv] = V
    P, _z0, _H = tw.normalize(Wv)
    vn = tf.vertex_normals(P, Tw)
    corner, atlas = read_glb_uv_atlas(SRC)
    assert len(corner) == len(Tw)
    with open(LANDMARKS, encoding="utf-8") as f:
        img_pts = json.load(f)
    A = tf.fit_affine([tf.MESH_LANDMARKS[k] for k in tf.MESH_LANDMARKS], [img_pts[k] for k in tf.MESH_LANDMARKS])
    photo = np.asarray(Image.open(PHOTO).convert("RGB"))
    sel = tf.overlay_triangles(P, Tw, vn)
    return {"P": P, "Tw": Tw, "vn": vn, "corner": corner, "atlas": atlas, "A": A, "photo": photo, "sel": sel}


# ---------------------------------------------------------------- cuello

def test_neck_circle_fits_the_front_of_the_neck(head):
    cx, cy, r = th.fit_neck_circle(head["P"], head["Tw"], 0.845)
    assert abs(cx) < 0.008 and 0.004 < cy < 0.016, (cx, cy)
    assert 0.022 < r < 0.030, r                                   # un cuello delgado: ~8.5 cm de ancho en un cuerpo de 1.67 m
    cont = th.slice_points(head["P"], head["Tw"], 0.845)
    front = cont[(cont[:, 1] < 0.004) & (np.abs(cont[:, 0]) < 0.034)]
    resid = np.hypot(front[:, 0] - cx, front[:, 1] - cy) - r
    assert np.abs(resid).max() < 0.0015                           # el frente es casi un circulo: el collar le queda ajustado


# ---------------------------------------------------------------- quitar el collar de la foto

def test_remove_choker_fills_the_masked_stripe_with_the_skin_gradient():
    h, w = 160, 120
    yy = np.linspace(0, 1, h)[:, None] * np.ones((1, w))
    skin = np.stack([220 - 40 * yy, 170 - 40 * yy, 140 - 30 * yy], -1)
    img = skin.copy()
    img[60:80, 10:110] = (20, 20, 22)                              # banda negra
    mask = np.zeros((h, w), bool)
    mask[58:82, 8:112] = True
    out = th.fill_masked(np.clip(img, 0, 255).astype(np.uint8), mask)
    assert out.dtype == np.uint8 and out.shape == img.shape
    assert np.abs(out[mask].astype(float) - skin[mask]).max() < 14           # rellena con el degradado de la piel
    assert (out[~mask] == np.clip(img, 0, 255).astype(np.uint8)[~mask]).all()   # lo demas no se toca


def test_the_real_photo_loses_the_choker_and_the_pendant_but_keeps_the_face(head):
    photo = head["photo"]
    out = th.remove_choker(photo)
    assert out.shape == photo.shape and out.dtype == np.uint8
    lum = lambda a: a.astype(float) @ np.array([0.299, 0.587, 0.114])  # noqa: E731
    h, w = photo.shape[:2]
    band = (slice(int(0.68 * h), int(0.72 * h)), slice(int(0.30 * w), int(0.70 * w)))
    assert (lum(photo)[band] < 80).sum() > 500                    # la foto trae el collar negro
    assert (lum(out)[band] < 80).sum() < 30                       # y ya no
    pend = (slice(int(0.705 * h), int(0.80 * h)), slice(int(0.42 * w), int(0.58 * w)))
    sat = lambda a: a.astype(float).max(2) - a.astype(float).min(2)  # noqa: E731
    gray = lambda a: (sat(a) < 30) & (lum(a) > 90) & (lum(a) < 235)  # noqa: E731
    assert gray(photo)[pend].sum() > 800 and gray(out)[pend].sum() < 60   # el dije plateado tambien
    face = (slice(int(0.35 * h), int(0.62 * h)), slice(0, w))      # ojos, nariz y boca quedan igual
    assert (out[face] == photo[face]).all()


# ---------------------------------------------------------------- hornear la cara

def bake(head, photo=None):
    return th.bake_head_texture(head["P"], head["vn"], head["Tw"], head["sel"], head["corner"], head["atlas"],
                                head["photo"] if photo is None else photo, head["A"])


def texel_of(head, x, z):
    h, w = head["photo"].shape[:2]
    u, v = tf.apply_affine(head["A"], np.array([[x, z]]))[0]
    return int(np.clip((1 - v) * h, 0, h - 1)), int(np.clip(u * w, 0, w - 1))


def test_bake_keeps_the_sharp_photo_on_the_face(head):
    tex = bake(head)
    assert tex.shape == head["photo"].shape and tex.dtype == np.uint8
    for x, z in ((-0.024, 0.925), (0.022, 0.925), (0.0, 0.8826), (0.0, 0.868)):   # ojos, boca y barbilla
        r, c = texel_of(head, x, z)
        assert np.abs(tex[r, c].astype(int) - head["photo"][r, c].astype(int)).max() <= 3, (x, z)


def test_bake_melts_into_the_body_texture_toward_the_edge(head):
    P, Tw, vn = head["P"], head["Tw"], head["vn"]
    tex = bake(head)
    a = tf.overlay_alpha(P, vn)
    edge = np.where((a > 0.15) & (a < 0.85) & (P[:, 1] < 0))[0]
    assert len(edge) > 20
    h, w = tex.shape[:2]
    diffs = []
    for i in edge[:200]:
        r, c = texel_of(head, P[i, 0], P[i, 2])
        diffs.append(np.abs(tex[r, c].astype(int) - head["photo"][r, c].astype(int)).mean())
    assert 3 < np.mean(diffs) < 120                               # a medias entre la foto y la textura del cuerpo: ni pegada ni borrada


def test_bake_covers_the_whole_face_oval_without_holes(head):
    tex = bake(head)
    h, w = tex.shape[:2]
    cx, cz, rx, rz = tf.FACE_OVAL
    ys, xs = np.mgrid[0:h, 0:w]
    u, v = (xs + 0.5) / w, 1 - (ys + 0.5) / h
    A = head["A"]
    M = np.linalg.inv(A[:, :2])
    xz = (np.stack([u, v], -1) - A[:, 2]) @ M.T
    oval = np.hypot((xz[..., 0] - cx) / (0.9 * rx), (xz[..., 1] - cz) / (0.9 * rz)) < 1
    hole = (tex.astype(int).sum(-1) == 0) & oval
    assert hole.sum() == 0


def test_bake_pads_the_texels_outside_the_head_with_the_nearest_baked_color(head):
    """Si no, el filtro bilineal mezcla en el borde de la cabeza trozos de la foto que no se usan (cabello, fondo) y salen rayas finas."""
    tex = bake(head)
    photo = head["photo"]
    corner = (slice(0, 24), slice(0, 24))                          # el fondo azul claro de la foto, lejos de la cara: ningun triangulo lo usa
    assert (photo[corner][..., 2] > photo[corner][..., 0]).all()
    assert (tex[corner][..., 0] >= tex[corner][..., 2]).all()      # ahora trae un color calido de la propia cabeza (piel o cabello), no el azul del fondo
    assert np.abs(tex[corner].astype(int) - photo[corner].astype(int)).mean() > 20


# ---------------------------------------------------------------- collar y dije

def test_choker_band_is_a_leather_strip_around_the_neck():
    cx, cy, r, z = 0.003, 0.010, 0.0255, 0.845
    V, T, N, col = th.choker_band(cx, cy, r, z)
    assert V.shape[1] == 3 and T.shape[1] == 3 and T.max() < len(V) and len(N) == len(V)
    assert 100 <= len(T) <= 400, len(T)                           # ligero: el limite del modelo son 12 000 triangulos
    d = np.hypot(V[:, 0] - cx, V[:, 1] - cy)
    assert d.min() >= r + 0.0003 and d.max() <= r + 0.0025       # pegado al cuello, con el grosor de una correa
    assert abs(V[:, 2].mean() - z) < 0.0005 and 0.004 < np.ptp(V[:, 2]) < 0.008
    front = V[np.argmin(V[:, 1])]
    assert abs(front[0] - cx) < 0.002                             # el frente del collar esta al frente
    g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    assert (np.einsum("ij,ij->i", g, N[T].mean(1)) > 0).all()    # el giro de cada triangulo coincide con su normal: nada al reves
    assert col.shape == (len(V), 3) and col.max() < 0.2           # cuero negro


def test_pendant_hangs_in_front_of_the_skin_below_the_choker(head):
    P, Tw = head["P"], head["Tw"]
    cx, cy, r = th.fit_neck_circle(P, Tw, 0.845)
    z_band = 0.845
    V, T, N, col = th.pendant(P, Tw, cx, cy, r, z_band)
    assert T.max() < len(V) and 60 <= len(T) <= 300, len(T)
    assert 0.012 < np.ptp(V[:, 0]) < 0.022                       # ~2.5 cm de ancho
    assert V[:, 2].max() < z_band + 0.003                        # cuelga de la correa
    assert z_band - 0.026 < V[:, 2].min() < z_band - 0.012       # y llega ~2 cm abajo
    below = V[:, 2] < z_band - 0.0030 - 0.0005                 # lo que cuelga bajo la correa (la argolla de arriba se agarra de ella)
    assert below.sum() > 40
    for v in V[below][::3]:
        skin_y = th.front_y(P, Tw, v[2], cx)
        assert v[1] < skin_y - 0.0003, (v, skin_y)               # nunca dentro de la piel
    g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    assert (np.einsum("ij,ij->i", g, N[T].mean(1)) > -1e-12).all()


def test_nearest_weights_are_a_convex_mix_of_the_closest_vertices():
    rng = np.random.default_rng(3)
    P = rng.random((200, 3))
    W = rng.random((200, 5))
    W /= W.sum(1, keepdims=True)
    Q = P[:10] + 1e-4
    out = th.nearest_weights(Q, P, W)
    assert out.shape == (10, 5) and np.allclose(out.sum(1), 1) and (out >= 0).all()
    assert np.abs(out - W[:10]).max() < 0.05                     # encima de un vertice: casi sus pesos
