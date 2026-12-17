"""Pruebas de la ropa separada de la clienta de IA (ruta B): blusa, pantalon y tenis como piezas propias sobre un cuerpo base. Solo numpy.

La malla de TRELLIS trae la ropa pintada en la misma superficie que la piel. `trellis_clothes.classify` decide, triangulo por triangulo,
cual es blusa, pantalon, tenis o cuerpo (piel, cara y cabello), con el color de la textura y el miembro al que pertenece cada triangulo.
"""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent / "blender"))
import trellis_clothes as tc  # noqa: E402
import trellis_face as tf  # noqa: E402
import trellis_weights as tw  # noqa: E402
from test_trellis_head import SRC, read_glb_uv_atlas  # noqa: E402
from test_trellis_rig import read_glb_mesh  # noqa: E402


@pytest.fixture(scope="module")
def clothes():
    V, T = read_glb_mesh(SRC)
    inv, Tw = tw.weld(V, T)
    Wv = np.zeros((inv.max() + 1, 3))
    Wv[inv] = V
    P, _z0, _H = tw.normalize(Wv)
    corner, atlas = read_glb_uv_atlas(SRC)
    W, _bones, grp, names = tw.skin_weights(P, Tw)
    labels = tc.classify(P, Tw, corner, atlas, grp, names)
    return {"P": P, "Tw": Tw, "corner": corner, "atlas": atlas, "grp": grp, "names": names, "labels": labels, "W": W,
            "vn": tf.vertex_normals(P, Tw)}


def _cen(c, cls):
    return c["P"][c["Tw"][c["labels"] == cls]].mean(1)


def _all_components(Tw, mask):
    """(numero de piezas, pieza de cada triangulo de `mask`) por aristas compartidas."""
    from scipy.sparse.csgraph import connected_components
    A = tc._adjacency(Tw)[mask][:, mask]
    return connected_components(A, directed=False)


def _components(Tw, mask):
    """Numero de piezas conectadas (por aristas) del conjunto de triangulos `mask` y el tamano de la mayor."""
    idx = np.where(mask)[0]
    edges = {}
    for i in idx:
        t = Tw[i]
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            edges.setdefault((min(a, b), max(a, b)), []).append(i)
    parent = {int(i): int(i) for i in idx}

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for v in edges.values():
        for j in v[1:]:
            parent[find(int(j))] = find(int(v[0]))
    _, inverse = np.unique([find(int(i)) for i in idx], return_inverse=True)
    sizes = np.bincount(inverse)
    return len(sizes), int(sizes.max())


# ---------------------------------------------------------------- clasificacion

def test_every_triangle_gets_one_of_the_four_classes(clothes):
    lab = clothes["labels"]
    assert lab.shape == (len(clothes["Tw"]),)
    assert set(np.unique(lab)) == {tc.BODY, tc.TOP, tc.PANTS, tc.SHOES}


def test_top_is_the_shirt_with_both_sleeves_and_nothing_below_the_hem(clothes):
    c = _cen(clothes, tc.TOP)
    assert 1400 < len(c) < 2400
    assert c[:, 2].min() > 0.52 and c[:, 2].max() < 0.84, (c[:, 2].min(), c[:, 2].max())      # del borde de la blusa al cuello (el collar va a 0.845)
    assert c[:, 0].max() > 0.11 and c[:, 0].min() < -0.11                                      # las dos mangas


def test_pants_cover_both_legs_from_the_waist_to_above_the_ankles(clothes):
    c = _cen(clothes, tc.PANTS)
    assert 1800 < len(c) < 3000
    assert c[:, 2].min() > 0.06 and c[:, 2].max() < 0.60, (c[:, 2].min(), c[:, 2].max())
    assert (c[:, 0] > 0.02).sum() > 600 and (c[:, 0] < -0.02).sum() > 600                      # cada pierna lleva su tela


def test_shoes_are_two_pieces_on_the_floor(clothes):
    c = _cen(clothes, tc.SHOES)
    assert 500 < len(c) < 1000 and c[:, 2].max() < 0.075
    assert (c[:, 0] > 0).any() and (c[:, 0] < 0).any()
    n, _biggest = _components(clothes["Tw"], clothes["labels"] == tc.SHOES)
    assert n == 2, n                                                                            # un tenis por pie, sin trozos sueltos


def test_hands_and_forearms_stay_skin(clothes):
    """Las manos casi tocan la cadera y tienen un tono parecido al del pantalon: no deben quedar como ropa."""
    cen = clothes["P"][clothes["Tw"]].mean(1)
    hand = (np.abs(cen[:, 0]) > 0.108) & (cen[:, 2] > 0.40) & (cen[:, 2] < 0.52)
    assert hand.sum() > 100
    assert (clothes["labels"][hand] == tc.BODY).mean() > 0.97


def test_each_garment_is_made_of_big_connected_pieces(clothes):
    """La ropa no queda moteada: casi todos sus triangulos estan en la pieza mayor (la blusa, una; el pantalon, una)."""
    for cls in (tc.TOP, tc.PANTS):
        mask = clothes["labels"] == cls
        n, biggest = _components(clothes["Tw"], mask)
        assert biggest / mask.sum() > 0.96, (cls, n, biggest, int(mask.sum()))


def test_no_skin_specks_inside_the_garments_and_no_cloth_specks_on_the_skin(clothes):
    """Un parche de piel en medio de la blusa se veria como un hueco por donde asoma el cuerpo: todo trozo chico se absorbe."""
    lab, Tw = clothes["labels"], clothes["Tw"]
    for cls in (tc.BODY, tc.TOP, tc.PANTS, tc.SHOES):
        mask = lab == cls
        ncomp, comp = _all_components(Tw, mask)
        sizes = np.bincount(comp)
        assert (sizes < 80).sum() == 0, (tc.CLASSES[cls], sorted(sizes)[:6])


# ---------------------------------------------------------------- piezas con grosor

def _outward_displacement(c, cls, thick):
    P, Tw, lab = c["P"], c["Tw"], c["labels"]
    P2 = tc.shell_positions(P, Tw, lab == cls, thick)
    verts = np.unique(Tw[lab == cls])
    return P2, verts, np.einsum("ij,ij->i", P2[verts] - P[verts], c["vn"][verts])


@pytest.mark.parametrize("cls", [tc.TOP, tc.PANTS, tc.SHOES])
def test_shell_pushes_every_garment_vertex_outwards_and_leaves_the_rest_alone(clothes, cls):
    thick = tc.THICKNESS[cls]
    P2, verts, along = _outward_displacement(clothes, cls, thick)
    other = np.setdiff1d(np.arange(len(clothes["P"])), verts)
    assert np.array_equal(P2[other], clothes["P"][other])                    # la piel y las demas prendas no se mueven
    assert (along > 0).mean() > 0.92, (along > 0).mean()                     # la tela queda por fuera de la superficie
    assert 0.8 * thick < np.median(along) < 1.4 * thick, (np.median(along), thick)


@pytest.mark.parametrize("cls", [tc.TOP, tc.PANTS, tc.SHOES])
def test_shell_triangles_keep_their_orientation(clothes, cls):
    """El desplazamiento no voltea triangulos: la cara visible sigue mirando hacia afuera."""
    P, Tw = clothes["P"], clothes["Tw"]
    tri = Tw[clothes["labels"] == cls]
    P2 = tc.shell_positions(P, Tw, clothes["labels"] == cls, tc.THICKNESS[cls])
    n1 = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    n2 = np.cross(P2[tri[:, 1]] - P2[tri[:, 0]], P2[tri[:, 2]] - P2[tri[:, 0]])
    flipped = (np.einsum("ij,ij->i", n1, n2) <= 0).mean()
    assert flipped < 0.005, flipped


def test_shell_is_smoother_than_the_bumpy_surface_it_came_from(clothes):
    """TRELLIS deja la tela con bultos de un vertice a otro; una prenda de verdad cae con pliegues suaves: el bulto (distancia de cada
    vertice al promedio de sus vecinos) baja a menos de 60 por ciento (los tenis curvan mucho y no bajan tanto)."""
    P, Tw, lab = clothes["P"], clothes["Tw"], clothes["labels"]
    for cls in (tc.TOP, tc.PANTS, tc.SHOES):
        tri = Tw[lab == cls]
        n = len(P)
        G = tc._vertex_graph(n, tri)
        deg = np.maximum(np.asarray(G.sum(1)).ravel(), 1)
        inner = np.zeros(n, bool)
        inner[np.unique(tri)] = True
        inner &= ~tc._boundary_vertices(n, tri)

        def bump(Q):
            return np.linalg.norm((G @ Q) / deg[:, None] - Q, axis=1)[inner].mean()

        P2 = tc.shell_positions(P, Tw, lab == cls, 0.0)
        assert bump(P2) < 0.6 * bump(P), (tc.CLASSES[cls], bump(P2), bump(P))


# ---------------------------------------------------------------- cuerpo base bajo la ropa

def test_inner_body_fills_under_the_clothes_with_few_triangles_and_meets_the_skin(clothes):
    c = clothes
    inner = tc.inner_body(c["P"], c["Tw"], c["W"], c["labels"])
    P, T, W = inner["P"], inner["T"], inner["W"]
    assert 300 < len(T) < 1100, len(T)                                           # oculto bajo la tela: pocos triangulos
    assert T.min() >= 0 and T.max() < len(P) and np.isfinite(P).all()
    assert np.allclose(W.sum(1), 1.0, atol=1e-6)
    # donde la ropa se acaba (cuello, mangas, tobillos) el cuerpo base llega a la piel de afuera: sin hueco por donde se vea el fondo
    garment = c["labels"] != tc.BODY
    seam = np.intersect1d(np.unique(c["Tw"][~garment]), np.unique(c["Tw"][garment]))
    d = np.linalg.norm(c["P"][seam][:, None, :] - P[None], axis=2).min(1)
    assert (d < 0.008).mean() > 0.95 and d.max() < 0.02, ((d < 0.008).mean(), d.max())
    # y por dentro de la tela: ningun punto del cuerpo base asoma por fuera de las prendas
    shells = [tc.shell_positions(c["P"], c["Tw"], c["labels"] == k, tc.THICKNESS[k]) for k in (tc.TOP, tc.PANTS, tc.SHOES)]
    pts, nrm = [], []
    for k, Q in zip((tc.TOP, tc.PANTS, tc.SHOES), shells):
        tri = c["Tw"][c["labels"] == k]
        v = np.unique(tri)
        pts.append(Q[v])
        nrm.append(tc._offset_normals(Q, tri)[v])
    pts, nrm = np.vstack(pts), np.vstack(nrm)
    from scipy.spatial import cKDTree
    _, nearest = cKDTree(pts).query(P)
    out = np.einsum("ij,ij->i", P - pts[nearest], nrm[nearest])
    assert (out > 0.0005).mean() < 0.02, (out > 0.0005).mean()
    assert inner["inset"].min() >= -1e-9 and inner["inset"].max() < 0.004


def test_inner_body_triangles_face_outwards(clothes):
    """La agrupacion no deja triangulos al reves: verlos desde afuera daria agujeros negros bajo la tela."""
    c = clothes
    inner = tc.inner_body(c["P"], c["Tw"], c["W"], c["labels"])
    P, T = inner["P"], inner["T"]
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    cen = P[T].mean(1)
    garment_verts = np.unique(c["Tw"][c["labels"] != tc.BODY])
    from scipy.spatial import cKDTree
    _, near = cKDTree(c["P"][garment_verts]).query(cen)
    out = np.einsum("ij,ij->i", fn, c["vn"][garment_verts[near]])
    assert (out < 0).mean() < 0.08, (out < 0).mean()        # los pocos que quedan estan en brazos finos, donde el vertice mas cercano es del otro lado


def test_skin_uv_points_at_a_skin_colored_texel(clothes):
    c = clothes
    u, v = tc.skin_uv(c["corner"], c["atlas"], c["labels"], c["grp"], c["names"], c["Tw"], c["P"])
    assert 0 < u < 1 and 0 < v < 1
    h, w = c["atlas"].shape[:2]
    r, g, b = c["atlas"][int((1 - v) * (h - 1)), int(u * (w - 1))].astype(float)
    assert r > g > b and r > 190, (r, g, b)                                      # tono de piel: se ve como el brazo, no como la blusa


def test_dark_gutter_triangles_are_repaired(clothes):
    """Triangulos con la textura casi negra (huecos entre el brazo y el cuerpo, bordes del atlas) se veian como manchas grises sobre la tela."""
    c = clothes
    col = tc.triangle_colors(c["corner"], c["atlas"])
    lum = col.mean(1)
    cen = c["P"][c["Tw"]].mean(1)
    before = {k: ((c["labels"] == k) & (lum < tc.DARK_RATIO[k] * np.median(lum[c["labels"] == k]))).sum() for k in (tc.TOP, tc.PANTS)}
    assert before[tc.TOP] > 10 and before[tc.PANTS] > 0, before          # el problema existe en la clienta 1
    corner2, fixed = tc.repair_dark(c["P"], c["Tw"], c["corner"], c["atlas"], c["labels"], c["grp"], c["names"])
    assert corner2.shape == c["corner"].shape and fixed.shape == (len(c["Tw"]),)
    assert 20 < fixed.sum() < 400, fixed.sum()                             # se arreglan unas decenas, no media malla
    assert not fixed[c["labels"] == tc.SHOES].any() or cen[fixed & (c["labels"] == tc.SHOES), 2].min() > 0.012   # la suela se queda oscura
    assert (corner2[~fixed] == c["corner"][~fixed]).all()                 # lo demas no se toca
    lum2 = tc.triangle_colors(corner2, c["atlas"]).mean(1)
    for k in (tc.TOP, tc.PANTS):
        ref = np.median(lum[c["labels"] == k])
        assert (lum2[c["labels"] == k] < tc.DARK_RATIO[k] * ref).sum() == 0
    limb = (c["labels"] == tc.BODY) & (cen[:, 1] < 0.06) & (cen[:, 2] < 0.71) & (cen[:, 2] > 0.30)
    skin_l = np.median(lum2[(c["labels"] == tc.BODY) & (cen[:, 2] > 0.5) & (cen[:, 2] < 0.68) & np.isin(
        np.array([np.bincount(np.asarray(c["grp"])[tri], minlength=len(c["names"])).argmax() for tri in c["Tw"]]),
        [c["names"].index("armL"), c["names"].index("armR")])])
    assert (lum2[limb] < 0.5 * skin_l).sum() <= 5
