"""Ropa separada de la clienta de IA (ruta B), sin Blender: solo numpy y scipy.

La malla de TRELLIS trae la blusa, el pantalon y los tenis pintados en la misma superficie que la piel, por eso se ven como parte
de ella. Aqui se decide, triangulo por triangulo, que es ropa (`classify`) para sacarla como piezas propias con grosor
(`shell_positions`) sobre un cuerpo base. Todo en el modelo normalizado (alto = 1, ver trellis_joints).

La clasificacion usa dos pistas: el color de la textura en ese triangulo (rosa = blusa, beige = pantalon, gris o blanco junto al
piso = tenis) y el miembro al que pertenece (brazos y piernas de trellis_weights). La mano casi toca la cadera y tiene un tono
parecido al del pantalon: el miembro manda sobre el color. Despues se limpian los triangulos sueltos con el voto de sus vecinos.
"""
import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

BODY, TOP, PANTS, SHOES = 0, 1, 2, 3
CLASSES = ["body", "top", "pants", "shoes"]

# alturas (fraccion del alto) donde puede haber cada prenda en la clienta 1: se vuelven a medir con cada clienta nueva
TOP_MIN_Z = 0.50                 # la blusa no baja del borde de la cintura
PANTS_MAX_Z = 0.60               # el pantalon sube bajo la blusa, hasta la cintura
PANTS_MIN_Z = 0.06               # el borde de abajo del pantalon: debajo se ve el tobillo
SHOES_MAX_Z = 0.075              # los tenis llegan al tobillo
DARK_RATIO = {TOP: 0.6, PANTS: 0.8, SHOES: 0.6}   # un triangulo de tela mas oscuro que esta fraccion de la mediana de su prenda es una mancha del atlas
                                                  # (el pantalon es de un solo tono, la blusa si tiene sombras de pliegues)
SKIN_DARK_RATIO = 0.6            # lo mismo para la piel entre el brazo y la cintura
SOLE_Z = 0.012                   # la suela de los tenis (debajo de esta altura) si es oscura
BODY_FIX_MAX_Y = 0.06            # en el cuerpo solo se arreglan manchas del frente: atras esta el cabello, que si tiene sombras
BODY_FIX_MAX_Z = 0.71            # y por debajo del pecho (el cabello de adelante llega a z 0.72)


def triangle_colors(corner, atlas):
    """Color medio (m, 3) de cada triangulo: promedio de 7 muestras de la textura (esquinas, centro y puntos hacia el centro)."""
    h, w = atlas.shape[:2]
    c = corner.mean(1)

    def sample(uv):
        x = np.clip(uv[:, 0] * (w - 1), 0, w - 1).astype(int)
        y = np.clip((1 - uv[:, 1]) * (h - 1), 0, h - 1).astype(int)
        return atlas[y, x].astype(float)

    pts = [c] + [0.5 * (corner[:, i] + c) for i in range(3)]
    return np.mean([sample(p) for p in pts] + [sample(corner[:, i]) for i in range(3)], axis=0)


def _adjacency(Tw):
    """Matriz (m x m) de triangulos que comparten una arista."""
    edges = {}
    for i, t in enumerate(Tw):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            edges.setdefault((min(a, b), max(a, b)), []).append(i)
    pairs = np.array([v[:2] for v in edges.values() if len(v) >= 2])
    m = len(Tw)
    A = sp.coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(m, m))
    return (A + A.T).tocsr()


def _vote(labels, allowed, A, iters=4):
    """Cada triangulo toma la clase que mas se repite entre sus vecinos (y el), solo si la prenda cabe en esa zona."""
    lab = labels.copy()
    rows = np.arange(len(lab))
    for _ in range(iters):
        votes = np.stack([A @ (lab == c).astype(float) for c in range(len(CLASSES))], axis=1)
        votes[rows, lab] += 1.0
        votes[~allowed] = -1.0
        lab = votes.argmax(1)
    return lab


def _fill_islands(lab, allowed, A, max_size=80):
    """Los huecos y las motas de una clase dentro de otra (un parche de piel en medio de la blusa) se absorben en la clase que los rodea."""
    lab = lab.copy()
    for c in range(len(CLASSES)):
        ncomp, comp = connected_components(A[lab == c][:, lab == c], directed=False)
        idx = np.where(lab == c)[0]
        sizes = np.bincount(comp, minlength=ncomp)
        for k in np.where(sizes < max_size)[0]:
            mine = idx[comp == k]
            around = (A[mine].sum(0).A1 > 0) & (lab != c)         # triangulos vecinos de la mota que son de otra clase
            if not around.any():
                continue
            counts = np.bincount(lab[around], minlength=len(CLASSES))
            new = counts.argmax()
            if counts[new] >= 0.5 * counts.sum() and allowed[mine, new].all():
                lab[mine] = new
    return lab


def classify(P, Tw, corner, atlas, grp, names):
    """Clase (BODY, TOP, PANTS, SHOES) de cada triangulo. `grp` y `names` son los miembros de trellis_weights.skin_weights."""
    col = triangle_colors(corner, atlas)
    r, g, b = col.T
    sat = col.max(1) - col.min(1)
    cen = P[Tw].mean(1)
    z = cen[:, 2]
    vg = np.asarray(grp)
    tg = np.array([np.bincount(vg[t], minlength=len(names)).argmax() for t in Tw])
    is_ = lambda *n: np.isin(tg, [names.index(k) for k in n])     # noqa: E731
    arm, leg, torso, head = is_("armL", "armR"), is_("legL", "legR"), is_("torso"), is_("head")

    pink = (b > g + 2) & (r > g + 12)                              # rosa: mas azul que verde
    beige = (sat < 42) & (r >= g - 2) & (g >= b) & (b > 150)       # tela clara casi sin color
    hair = (g > b + 35) & (r >= g - 6)                             # rubio: el cabello cae sobre la espalda y tapa la blusa

    lab = np.full(len(Tw), BODY)
    lab[(arm | torso) & pink & (z > TOP_MIN_Z) & ~hair] = TOP
    lab[torso & beige & (z < PANTS_MAX_Z)] = PANTS
    lab[leg & beige & (z > PANTS_MIN_Z)] = PANTS
    lab[leg & (z < PANTS_MIN_Z) & (sat < 55)] = SHOES

    allowed = np.zeros((len(Tw), len(CLASSES)), bool)
    allowed[:, BODY] = True
    allowed[(arm | torso) & (z > TOP_MIN_Z), TOP] = True
    allowed[torso & (z < PANTS_MAX_Z), PANTS] = True
    allowed[leg & (z > PANTS_MIN_Z), PANTS] = True
    allowed[leg & (z < SHOES_MAX_Z), SHOES] = True
    allowed[head, :] = False
    allowed[head, BODY] = True
    A = _adjacency(Tw)
    return _fill_islands(_vote(lab, allowed, A), allowed, A)


# ---------------------------------------------------------------- prendas con grosor

# grosor de la tela (fraccion del alto: 0.001 = 1.7 mm en un cuerpo de 1.67 m). La blusa va por encima del pantalon (su orilla se ve
# como tela que cae sobre otra tela); los tenis son los mas gruesos.
THICKNESS = {TOP: 0.0030, PANTS: 0.0016, SHOES: 0.0022}
SMOOTH_ITERS = 6                  # pasadas de suavizado de la tela (Taubin: no la encoge)
NORMAL_PASSES = 5                 # pasadas de suavizado de las normales por las que se desplaza
INNER_DEPTH = 0.0016              # cuanto se hunde el cuerpo base bajo la superficie original
INNER_TAPER = 0.012               # distancia (en la malla) en que el cuerpo base vuelve a la piel de afuera, donde se acaba la tela
INNER_CELL = 0.045                # tamano de celda al simplificar el cuerpo base (esta oculto: pocos triangulos)
INNER_CELL_EDGE = 0.012           # y en su borde, donde toca la piel de afuera: mas fina para que la orilla no deje huecos


def _vertex_normals(P, T):
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    vn = np.zeros_like(P)
    for k in range(3):
        np.add.at(vn, T[:, k], fn)
    return vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)


def _vertex_graph(n, T):
    E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    E = E[E[:, 0] != E[:, 1]]
    G = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
    G = G.maximum(G.T)
    G.data[:] = 1.0
    return G


def _boundary_vertices(n, T):
    """Vertices en el borde de un conjunto de triangulos (alguna arista la usa un solo triangulo)."""
    E = np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1)
    key = E[:, 0].astype(np.int64) * n + E[:, 1]
    uniq, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
    edge = E[cnt[inv] == 1]
    out = np.zeros(n, bool)
    out[np.unique(edge)] = True
    return out


def _taubin(P, T, pinned, iters, lam=0.5, mu=-0.53):
    """Suavizado de Taubin de los vertices de T, sin mover los `pinned`: quita los bultos sin encoger la prenda."""
    n = len(P)
    G = _vertex_graph(n, T)
    deg = np.maximum(np.asarray(G.sum(1)).ravel(), 1)
    free = np.zeros(n, bool)
    free[np.unique(T)] = True
    free &= ~pinned
    Q = P.copy()
    for _ in range(iters):
        for k in (lam, mu):
            Q[free] += k * ((G @ Q) / deg[:, None] - Q)[free]
    return Q


def _offset_normals(Q, tri, passes=NORMAL_PASSES):
    """Normales por vertice de la prenda, promediadas con las de sus vecinos varias veces: desplazar por una normal suave no voltea
    triangulos chicos en los pliegues (con la normal cruda, un triangulo de cada 60 se volteaba)."""
    n = len(Q)
    vn = _vertex_normals(Q, tri)
    G = _vertex_graph(n, tri)
    deg = np.maximum(np.asarray(G.sum(1)).ravel(), 1)
    for _ in range(passes):
        vn = (G @ vn) / deg[:, None] + vn
        vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    return vn


def shell_positions(P, Tw, mask, thickness, iters=SMOOTH_ITERS):
    """Posiciones (n, 3) con la prenda `mask` suavizada y desplazada `thickness` hacia afuera; los demas vertices no se mueven."""
    tri = Tw[mask]
    pinned = _boundary_vertices(len(P), tri)
    Q = _taubin(P, tri, pinned, iters)
    out = P.copy()
    verts = np.unique(tri)
    out[verts] = Q[verts] + thickness * _offset_normals(Q, tri)[verts]
    return out


# ---------------------------------------------------------------- cuerpo base bajo la ropa

def _smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def _cluster(P, T, W, pinned, cell, cell_edge):
    """Simplifica por agrupacion de vertices en una rejilla (los vertices del borde con una celda mas fina, para seguir la orilla de la tela).

    Cada triangulo conserva su forma como puede: los vertices de una misma celda se funden en su promedio."""
    n = len(P)
    key = np.where(pinned[:, None], np.floor(P / cell_edge), np.floor(P / cell)).astype(np.int64)
    key = np.c_[key, pinned.astype(np.int64)]                 # un vertice del borde nunca se funde con uno de adentro
    _, new = np.unique(key, axis=0, return_inverse=True)
    new = new.ravel()
    k = new.max() + 1
    cnt = np.bincount(new, minlength=k).astype(float)
    P2 = np.stack([np.bincount(new, weights=P[:, i], minlength=k) for i in range(3)], 1) / cnt[:, None]
    W2 = np.stack([np.bincount(new, weights=W[:, j], minlength=k) for j in range(W.shape[1])], 1) / cnt[:, None]
    T2 = new[T]
    ok = (T2[:, 0] != T2[:, 1]) & (T2[:, 1] != T2[:, 2]) & (T2[:, 0] != T2[:, 2])
    T2, N0 = T2[ok], np.cross(P[T[ok, 1]] - P[T[ok, 0]], P[T[ok, 2]] - P[T[ok, 0]])
    _, first, which = np.unique(np.sort(T2, axis=1), axis=0, return_index=True, return_inverse=True)
    # la agrupacion puede doblar un triangulo; la cara que se ve es la que miraba afuera en la prenda de la que sale
    want = np.stack([np.bincount(which.ravel(), weights=N0[:, i], minlength=len(first)) for i in range(3)], 1)
    T2 = T2[first]
    got = np.cross(P2[T2[:, 1]] - P2[T2[:, 0]], P2[T2[:, 2]] - P2[T2[:, 0]])
    flip = np.einsum("ij,ij->i", want, got) < 0
    T2[flip] = T2[flip][:, [0, 2, 1]]
    return P2, T2, W2, new


def inner_body(P, Tw, W, labels, depth=INNER_DEPTH, taper=INNER_TAPER, cell=INNER_CELL, cell_edge=INNER_CELL_EDGE):
    """El cuerpo que queda bajo la ropa: la superficie de las prendas hundida un poco, que vuelve a coincidir con la piel donde se acaba
    la tela (cuello, mangas, tobillos), y simplificada porque nadie la ve. Devuelve {P, T, W, inset} (inset = cuanto se hundio cada vertice).

    Rellena el hueco de las mangas, del cuello y de los tobillos y es lo que se ve si se quita una prenda."""
    garment = labels != BODY
    tri = Tw[garment]
    n = len(P)
    # el borde de la zona de ropa toca la piel: ahi el cuerpo base coincide con la superficie original
    edge = _boundary_vertices(n, tri)
    verts = np.unique(tri)
    from scipy.sparse.csgraph import dijkstra
    d = dijkstra(_edge_lengths(P, tri), directed=False, indices=np.where(edge)[0], min_only=True)
    inset = np.zeros(n)
    inset[verts] = depth * _smoothstep(0.0, taper, d[verts])
    Q = _taubin(P, tri, edge, SMOOTH_ITERS)
    pos = P.copy()
    pos[verts] = Q[verts] - inset[verts, None] * _offset_normals(Q, tri)[verts]
    keep = np.zeros(n, bool)
    keep[verts] = True
    remap = -np.ones(n, int)
    remap[keep] = np.arange(keep.sum())
    P2, T2, W2, _ = _cluster(pos[keep], remap[tri], W[keep], edge[keep], cell, cell_edge)
    W2 = W2 / np.maximum(W2.sum(1, keepdims=True), 1e-12)
    return {"P": P2, "T": T2, "W": W2, "inset": inset[verts]}


def _edge_lengths(P, T):
    n = len(P)
    E = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    E = E[E[:, 0] != E[:, 1]]
    G = sp.coo_matrix((np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1), (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
    return G.maximum(G.T)


def skin_uv(corner, atlas, labels, grp, names, Tw, P):
    """(u, v) de un texel con el tono de la piel del brazo: el cuerpo base bajo la ropa apunta ahi y sale del color de la piel, sin otra textura."""
    col = triangle_colors(corner, atlas)
    vg = np.asarray(grp)
    tg = np.array([np.bincount(vg[t], minlength=len(names)).argmax() for t in Tw])
    z = P[Tw].mean(1)[:, 2]
    arm = np.isin(tg, [names.index("armL"), names.index("armR")]) & (labels == BODY) & (z > 0.50) & (z < 0.68)
    target = np.median(col[arm], axis=0)
    pick = np.where(arm)[0][np.argmin(np.linalg.norm(col[arm] - target, axis=1))]
    u, v = corner[pick].mean(0)
    return float(u), float(v)


def repair_dark(P, Tw, corner, atlas, labels, grp, names):
    """UV corregidas para los triangulos que caen en huecos negros del atlas: (corner2, fixed).

    Las prendas toman las UV del triangulo bueno mas cercano de la misma prenda; en el cuerpo (frente, debajo del pecho) las manchas
    entre el brazo y la cintura toman el tono de la piel. No se toca la cabeza, el cabello ni la suela."""
    col = triangle_colors(corner, atlas)
    lum = col.mean(1)
    cen = P[Tw].mean(1)
    out = corner.copy()
    fixed = np.zeros(len(Tw), bool)
    for cls in (TOP, PANTS, SHOES):
        m = labels == cls
        bad = m & (lum < DARK_RATIO[cls] * np.median(lum[m]))
        if cls == SHOES:
            bad &= cen[:, 2] > SOLE_Z
        good = np.where(m & ~bad)[0]
        if bad.any():
            _, nn = cKDTree(cen[good]).query(cen[bad])
            out[bad] = corner[good[nn]]
            fixed |= bad
    u, v = skin_uv(corner, atlas, labels, grp, names, Tw, P)
    skin_lum = triangle_colors(np.array([[[u, v]] * 3]), atlas).mean()
    vg = np.asarray(grp)
    head = np.array([np.bincount(vg[t], minlength=len(names)).argmax() for t in Tw]) == names.index("head")
    bad = (labels == BODY) & ~head & (lum < SKIN_DARK_RATIO * skin_lum) & (cen[:, 1] < BODY_FIX_MAX_Y) & (cen[:, 2] < BODY_FIX_MAX_Z)
    out[bad] = [u, v]
    return out, fixed | bad
