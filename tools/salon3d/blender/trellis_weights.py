"""Pesos de la malla de TRELLIS (ruta B), sin Blender: solo numpy y scipy.

1. `weld` suelda los vertices repetidos por las costuras de las UV (la malla queda en una sola pieza).
2. `skin_weights` etiqueta cada vertice con su miembro (torso, cabeza, brazos, piernas) por distancia sobre la malla desde
   unas semillas, y reparte el peso entre los huesos de cada miembro con transiciones suaves en las articulaciones.
3. `arm_body_bridges` encuentra los triangulos que unen el brazo con el cuerpo (la mano toca la cadera en el modelo).
Todo en el modelo normalizado (alto = 1, ver trellis_joints).
"""
import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import dijkstra

from trellis_joints import BONES

GROUPS = ["torso", "head", "armL", "armR", "legL", "legR"]


def weld(V, T, tol=1e-5):
    """Indice de vertice soldado por cada vertice original, y los triangulos con esos indices."""
    _, inv = np.unique(np.round(V / tol).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    return inv, inv[T]


def normalize(Wv):
    """Copia de las posiciones con z como fraccion del alto (0 = suelo, 1 = coronilla). Devuelve (P, z minimo, alto)."""
    z0 = Wv[:, 2].min()
    H = Wv[:, 2].max() - z0
    P = Wv.copy()
    P[:, 2] = (P[:, 2] - z0) / H
    return P, z0, H


def _smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def _seg_dist(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


def _graph(P, Tw):
    n = len(P)
    E = np.vstack([Tw[:, [0, 1]], Tw[:, [1, 2]], Tw[:, [2, 0]]])
    E = E[E[:, 0] != E[:, 1]]
    G = sp.coo_matrix((np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1), (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
    return G.maximum(G.T)


def _groups(P, Tw):
    """Etiqueta (indice de GROUPS) de cada vertice: Dijkstra multi-fuente desde semillas por posicion."""
    n = len(P)
    x, z = P[:, 0], P[:, 2]
    lab = -np.ones(n, int)
    score = np.full(n, 9.0)

    def seed(group, mask, s):
        nonlocal lab, score
        s = np.broadcast_to(np.asarray(s, float), score.shape)
        m = mask & (s < score)
        lab[m] = GROUPS.index(group)
        score[m] = s[m]

    seed("head", z > 0.875, 0.5)
    for side, sx, name in (("L", 1, "Left"), ("R", -1, "Right")):
        # brazo sobre el borde de la camiseta: capsulas ajustadas a la silueta
        for bone, r in (("Arm", 0.019), ("ForeArm", 0.0155), ("Hand", 0.0155)):
            head, tail, _ = BONES[name + bone]
            d = _seg_dist(P, np.array(head), np.array(tail))
            seed("arm" + side, (d < r) & (z < 0.765) & (z > 0.56), d / r * 0.5)
        # bajo el borde de la camiseta la mano casi toca la cadera: manda la linea x = 0.113
        head, tail, _ = BONES[name + "ForeArm"]
        d = _seg_dist(P, np.array(head), np.array(tail))
        seed("arm" + side, (np.sign(x) == sx) & (np.abs(x) > 0.113) & (z > 0.395) & (z <= 0.56) & (d < 0.06), 0.4)
        for bone, r in (("UpLeg", 0.056), ("Leg", 0.030), ("Foot", 0.030), ("ToeBase", 0.030)):
            head, tail, _ = BONES[name + bone]
            d = _seg_dist(P, np.array(head), np.array(tail))
            seed("leg" + side, (d < r) & (z < 0.47) & (np.sign(x) == sx), d / r * 0.5)
    seed("torso", (np.abs(x) < 0.060) & (z > 0.50) & (z < 0.80), 0.6)
    seed("torso", (np.abs(x) < 0.108) & (z > 0.47) & (z < 0.56), 0.6)
    src = np.where(lab >= 0)[0]
    _dist, _pred, srcs = dijkstra(_graph(P, Tw), directed=False, indices=src, min_only=True, return_predecessors=True)
    return np.where(srcs >= 0, lab[np.clip(srcs, 0, n - 1)], -1)


def _chain_weights(P, grp):
    n = len(P)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    names = list(BONES)
    ix = {b: i for i, b in enumerate(names)}
    W = np.zeros((n, len(names)))
    g = {nm: grp == i for i, nm in enumerate(GROUPS)}

    def chain(idx, bones, joints, halves, coord):
        """Mezcla suave entre huesos consecutivos de una cadena que va de arriba a abajo: `joints` = altura de cada articulacion."""
        rem = np.ones(len(idx))
        for k, (zj, hj) in enumerate(zip(joints, halves)):
            step = _smoothstep(zj - hj, zj + hj, coord[idx])   # 1 arriba de la articulacion
            W[idx, ix[bones[k]]] += rem * step
            rem = rem * (1 - step)
        W[idx, ix[bones[-1]]] += rem

    idx = np.where(g["torso"] | g["head"])[0]
    chain(idx, ["Head", "Neck", "Spine2", "Spine1", "Spine", "Hips"], [0.862, 0.800, 0.715, 0.640, 0.560], [0.016, 0.022, 0.035, 0.035, 0.035], z)
    for side, name in (("L", "Left"), ("R", "Right")):
        idx = np.where(g["arm" + side])[0]
        chain(idx, [name + "Arm", name + "ForeArm", name + "Hand"], [0.620, 0.470], [0.040, 0.030], z)
        top = _smoothstep(0.745, 0.800, z[idx])               # sobre el hombro el torso se lleva el peso
        W[idx] *= (1 - top)[:, None]
        W[idx, ix["Spine2"]] += top
        idx = np.where(g["leg" + side])[0]
        chain(idx, [name + "UpLeg", name + "Leg", name + "Foot"], [0.260, 0.085], [0.050, 0.025], z)
        toe = _smoothstep(-0.060 + 0.020, -0.060 - 0.020, y[idx]) * _smoothstep(0.075, 0.040, z[idx])   # dedos: por delante del metatarso
        foot = W[idx, ix[name + "Foot"]]
        W[idx, ix[name + "ToeBase"]] = foot * toe
        W[idx, ix[name + "Foot"]] = foot * (1 - toe)
        up = _smoothstep(0.440, 0.520, z[idx])                # arriba, la pierna se mezcla con la cadera
        W[idx] *= (1 - up)[:, None]
        W[idx, ix["Hips"]] += up
    W[W.sum(1) < 1e-6, ix["Spine1"]] = 1
    return W / W.sum(1, keepdims=True)


def _top4(W, thr=0.01):
    W = W.copy()
    W[W < thr] = 0
    for i in np.where((W > 0).sum(1) > 4)[0]:
        W[i, np.argsort(-W[i])[4:]] = 0
    return W / W.sum(1, keepdims=True)


def skin_weights(P, Tw):
    """Pesos (n x huesos, en el orden de BONES, 4 huesos como maximo por vertice), la lista de huesos y las etiquetas de miembro."""
    grp = _groups(P, Tw)
    return _top4(_chain_weights(P, grp)), list(BONES), grp, GROUPS


def arm_body_bridges(P, Tw, grp, names):
    """Mascara de triangulos que unen el brazo con el cuerpo entre la mano y el codo: se cortan para que el brazo no estire tela."""
    arm = np.isin(grp, [names.index("armL"), names.index("armR")])[Tw]
    mixed = arm.any(1) & ~arm.all(1)
    zs = P[Tw, 2]
    return mixed & (zs.max(1) < 0.575) & (zs.min(1) > 0.40)
