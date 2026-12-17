"""Cabeza integrada de la clienta de TRELLIS (ruta B), sin Blender: solo numpy y scipy.

Antes la cara era una capa transparente pegada encima del modelo y el collar era pintura en esa capa: de cerca se notaba que estaban
"pegados". Ahora:

* La cara se hornea (`bake_head_texture`): para cada punto de la foto se mezcla la foto nitida con el color que la textura del cuerpo
  tiene en ese mismo punto de la piel, con la transparencia calculada punto por punto (no por vertice). La cabeza usa la misma
  superficie de la malla y un material opaco: ya no hay capa aparte que flote ni borde que se vea.
* El collar y el dije son piezas con volumen (`choker_band`, `pendant`) que siguen el cuello medido en la malla (`fit_neck_circle`).
  La foto de la cara se limpia del collar pintado (`remove_choker`) para que no se vea doble.

Coordenadas: las del modelo normalizado (trellis_weights.normalize): x = izquierda de la persona, y = atras (el frente mira a -y),
z = fraccion del alto. Las UV de la foto y de la textura del cuerpo llevan v hacia arriba (como las de Blender).
"""
import numpy as np
from scipy import ndimage, sparse
from scipy.sparse import linalg as splinalg
from scipy.spatial import cKDTree

import trellis_face as tf


# ------------------------------------------------------------------ cuello

def slice_points(P, Tw, z):
    """Puntos (x, y) donde la malla corta el plano de altura z."""
    p = P[Tw]
    s = p[:, :, 2] - z
    out = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        m = s[:, a] * s[:, b] < 0
        u = s[m, a] / (s[m, a] - s[m, b])
        out.append(p[m, a, :2] + u[:, None] * (p[m, b, :2] - p[m, a, :2]))
    return np.vstack(out)


def fit_neck_circle(P, Tw, z, y_max=0.004, half_x=0.034):
    """Circulo (cx, cy, r) que mejor sigue el frente del cuello a la altura z (el resto del corte es cabellera y hombros)."""
    c = slice_points(P, Tw, z)
    f = c[(c[:, 1] < y_max) & (np.abs(c[:, 0]) < half_x)]
    A = np.c_[2 * f[:, 0], 2 * f[:, 1], np.ones(len(f))]
    sol, *_ = np.linalg.lstsq(A, (f ** 2).sum(1), rcond=None)
    cx, cy = sol[0], sol[1]
    return float(cx), float(cy), float(np.sqrt(sol[2] + cx ** 2 + cy ** 2))


def front_y(P, Tw, z, cx, tol=0.004):
    """y mas al frente (el menor) que tiene la piel a la altura z, cerca de x = cx."""
    c = slice_points(P, Tw, z)
    c = c[np.abs(c[:, 0] - cx) < tol]
    return float(c[:, 1].min())


# ------------------------------------------------------------------ quitar el collar de la foto

def fill_masked(img, mask):
    """Rellena los pixeles de `mask` con la solucion armonica (membrana tensa) que une los pixeles de su borde: un degradado suave sin rayas ni
    cuadros, que continua la piel por donde estaba el objeto. Lo que esta fuera de la mascara no cambia."""
    h, w = mask.shape
    src = img.astype(float)
    ids = -np.ones((h, w), int)
    ys, xs = np.nonzero(mask)
    ids[ys, xs] = np.arange(len(ys))
    n = len(ys)
    rows, cols, vals = [np.arange(n)], [np.arange(n)], [np.zeros(n)]
    rhs = np.zeros((n, src.shape[2]))
    deg = np.zeros(n)
    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
        ny, nx = ys + dy, xs + dx
        ok = (ny >= 0) & (ny < h) & (nx >= 0) & (nx < w)
        deg += ok
        nid = np.where(ok, ids[np.clip(ny, 0, h - 1), np.clip(nx, 0, w - 1)], -1)
        inner = ok & (nid >= 0)
        rows.append(np.nonzero(inner)[0]); cols.append(nid[inner]); vals.append(-np.ones(inner.sum()))
        edge = ok & (nid < 0)
        rhs[edge] += src[ny[edge], nx[edge]]
    vals[0] = deg
    M = sparse.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(n, n))
    sol = np.stack([splinalg.spsolve(M, rhs[:, c]) for c in range(src.shape[2])], -1)
    out = src.copy()
    out[ys, xs] = sol
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


def fill_columns(img, mask):
    """Rellena la mascara con una recta entre el pixel de arriba y el de abajo de cada columna (continua lineas verticales como el contorno del cuello)."""
    h, w = mask.shape
    src = img.astype(float)
    out = src.copy()
    for x in np.where(mask.any(0))[0]:
        idx = np.flatnonzero(mask[:, x])
        for run in np.split(idx, np.flatnonzero(np.diff(idx) > 1) + 1):
            y0, y1 = run[0], run[-1]
            top = src[y0 - 1, x] if y0 > 0 else src[min(y1 + 1, h - 1), x]
            bot = src[y1 + 1, x] if y1 < h - 1 else top
            t = ((run - y0 + 1) / (y1 - y0 + 2))[:, None]
            out[run, x] = (1 - t) * top + t * bot
    return out


def remove_choker(photo):
    """La foto de la cara sin el collar negro ni el dije plateado (ahora son piezas 3D): la piel del cuello se continua por donde pasaban."""
    h, w = photo.shape[:2]
    f = photo.astype(float)
    lum = f @ np.array([0.299, 0.587, 0.114])
    sat = f.max(2) - f.min(2)
    r0, r1, c0, c1 = int(0.66 * h), int(0.735 * h), int(0.285 * w), int(0.715 * w)
    mask = np.zeros((h, w), bool)
    mask[r0:r1, c0:c1] = lum[r0:r1, c0:c1] < 80                                     # la correa negra
    p0, p1, q0, q1 = int(0.69 * h), int(0.82 * h), int(0.41 * w), int(0.59 * w)
    metal = ((sat < 42) & (lum > 70) & (lum < 246)) | (lum < 80)
    mask[p0:p1, q0:q1] |= metal[p0:p1, q0:q1]                                        # el dije plateado con su argolla y su sombra dura
    mask = ndimage.binary_dilation(mask, iterations=7)
    harmonic = fill_masked(photo, mask).astype(float)
    straight = fill_columns(photo, mask)
    x = np.arange(w)
    edge = np.maximum(1 - tf._smoothstep(c0 + 8, c0 + 22, x), tf._smoothstep(c1 - 22, c1 - 8, x))[None, :, None]   # junto al contorno del cuello: se continua su linea
    out = np.where(mask[..., None], harmonic * (1 - edge) + straight * edge, photo.astype(float))
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


# ------------------------------------------------------------------ hornear la cara

def _bilinear(img, u, v):
    """Muestra `img` (filas desde arriba) en (u, v) de 0 a 1 con v hacia arriba."""
    h, w = img.shape[:2]
    x = np.clip(u * w - 0.5, 0, w - 1)
    y = np.clip((1 - v) * h - 0.5, 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    f = img.astype(float)
    return (f[y0, x0] * (1 - fx) * (1 - fy) + f[y0, x1] * fx * (1 - fy) + f[y1, x0] * (1 - fx) * fy + f[y1, x1] * fx * fy)


def bake_head_texture(P, vn, Tw, tri_mask, corner_uv, atlas, photo, A):
    """Textura de la cabeza con el tamano y las UV de la foto (v hacia arriba, filas desde arriba): en cada punto, foto * alfa + cuerpo * (1 - alfa).

    `tri_mask` elige los triangulos de la cara y el cuello (de frente), `corner_uv` (m, 3, 2) son las UV de la textura del cuerpo por esquina,
    `A` lleva (x, z) de la malla a (u, v) de la foto. El alfa es el de tf.overlay_alpha, pero evaluado en cada texel con la posicion y la
    normal interpoladas, asi el borde se funde sin los escalones de un alfa por vertice.
    """
    h, w = photo.shape[:2]
    uv = tf.apply_affine(A, P[:, [0, 2]])
    X, Y = uv[:, 0] * w - 0.5, (1 - uv[:, 1]) * h - 0.5
    zbuf = np.full((h, w), np.inf)
    tid = np.full((h, w), -1, int)
    bar = np.zeros((h, w, 3))
    eps = 0.03
    for i in np.flatnonzero(tri_mask):
        t = Tw[i]
        x, y = X[t], Y[t]
        den = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(den) < 1e-9:
            continue
        xa, xb = max(int(np.floor(x.min())), 0), min(int(np.ceil(x.max())), w - 1)
        ya, yb = max(int(np.floor(y.min())), 0), min(int(np.ceil(y.max())), h - 1)
        if xa > xb or ya > yb:
            continue
        px, py = np.meshgrid(np.arange(xa, xb + 1), np.arange(ya, yb + 1))
        l0 = ((y[1] - y[2]) * (px - x[2]) + (x[2] - x[1]) * (py - y[2])) / den
        l1 = ((y[2] - y[0]) * (px - x[2]) + (x[0] - x[2]) * (py - y[2])) / den
        l2 = 1 - l0 - l1
        inside = (l0 >= -eps) & (l1 >= -eps) & (l2 >= -eps)
        depth = l0 * P[t[0], 1] + l1 * P[t[1], 1] + l2 * P[t[2], 1]          # y menor = mas al frente
        win = inside & (depth < zbuf[ya:yb + 1, xa:xb + 1])
        sub = zbuf[ya:yb + 1, xa:xb + 1]
        sub[win] = depth[win]
        tid[ya:yb + 1, xa:xb + 1][win] = i
        bb = bar[ya:yb + 1, xa:xb + 1]
        bb[win] = np.stack([l0, l1, l2], -1)[win]
    cov = tid >= 0
    ti = tid[cov]
    lam = np.clip(bar[cov], 0, None)
    lam /= lam.sum(1, keepdims=True)
    pos = np.einsum("kj,kjd->kd", lam, P[Tw[ti]])
    nrm = np.einsum("kj,kjd->kd", lam, vn[Tw[ti]])
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
    cuv = np.einsum("kj,kjd->kd", lam, corner_uv[ti])
    base = _bilinear(atlas, cuv[:, 0], cuv[:, 1])
    a = tf.overlay_alpha(pos, nrm)[:, None]
    out = photo.astype(float).copy()
    out[cov] = a * out[cov] + (1 - a) * base
    # los texels que ningun triangulo usa copian el color horneado mas cercano: asi el filtro bilineal del borde no mezcla trozos sueltos de la foto
    _, (iy, ix) = ndimage.distance_transform_edt(~cov, return_indices=True)
    out = out[iy, ix]
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


# ------------------------------------------------------------------ collar y dije

def _orient(V, T, N):
    """Voltea los triangulos cuyo giro contradice su normal, para que ninguno quede al reves."""
    g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    flip = np.einsum("ij,ij->i", g, N[T].mean(1)) < 0
    T = T.copy()
    T[flip] = T[flip][:, [0, 2, 1]]
    return T


def choker_band(cx, cy, r, z, height=0.0055, inner=0.0006, outer=0.0019, arc=np.radians(125.0), n=36, color=(0.03, 0.03, 0.035)):
    """Correa de cuero de `height` de alto alrededor del cuello (circulo (cx, cy) de radio r) a la altura z, solo por el frente y los lados (la nuca
    queda bajo el cabello). Devuelve vertices, triangulos, normales y color por vertice. Tiras: cara de afuera, canto de arriba y canto de abajo."""
    th = np.linspace(-arc, arc, n + 1)
    s, c = np.sin(th), np.cos(th)
    ring = lambda rad, zz: np.c_[cx + rad * s, cy - rad * c, np.full(n + 1, zz)]  # noqa: E731
    zt, zb = z + height / 2, z - height / 2
    Ri, Ro = r + inner, r + outer
    radial = np.c_[s, -c, np.zeros(n + 1)]
    up = np.tile([0.0, 0.0, 1.0], (n + 1, 1))
    V = np.vstack([ring(Ro, zt), ring(Ro, zb), ring(Ri, zt), ring(Ro, zt), ring(Ro, zb), ring(Ri, zb)])
    N = np.vstack([radial, radial, up, up, -up, -up])
    k = np.arange(n)
    m = n + 1
    T = []
    for o in (0, 2 * m, 4 * m):                    # cada tira usa dos hileras de m vertices desde `o`
        a, b = o + k, o + m + k
        T += [np.c_[a, b, b + 1], np.c_[a, b + 1, a + 1]]
    T = _orient(V, np.vstack(T), N)
    return V, T, N, np.tile(np.asarray(color, float), (len(V), 1))


def pendant(P, Tw, cx, cy, r, z_band, band_height=0.0055, outer=0.0019, color=(0.45, 0.46, 0.50)):
    """Dije de media luna (puntas hacia abajo) con su argolla, colgado del centro de la correa y pegado al pecho sin entrar en la piel.

    El plano del dije sigue la pendiente que tiene la piel debajo del collar (la clavicula sale hacia el frente) y se aleja de ella lo que mide el tubo."""
    z0 = z_band - band_height / 2                                       # canto de abajo de la correa
    zs = np.linspace(z0 - 0.021, z0, 16)
    ys = np.array([front_y(P, Tw, z, cx) for z in zs])
    b, a = np.polyfit(zs, ys, 1)
    margin = 0.0025
    shift = float((ys - (a + b * zs)).min())
    y0 = a + b * z0 + shift - margin
    d = np.array([0.0, -b, -1.0]) / np.hypot(1.0, b)                    # hacia abajo siguiendo la pendiente
    ex = np.array([1.0, 0.0, 0.0])
    nf = np.cross(d, ex)
    nf /= np.linalg.norm(nf)                                            # hacia el frente
    O = np.array([cx, y0, z0])
    world = lambda u, w, t: O + u * ex + w * d + t * nf                 # noqa: E731

    Rc, w0, phi0 = 0.0078, 0.0042, np.radians(125.0)
    Cw = w0 + Rc
    m, sides = 14, 6
    phi = np.linspace(-phi0, phi0, m + 1)
    rho = 0.0004 + 0.0012 * np.cos(phi / phi0 * np.pi / 2) ** 2
    psi = np.arange(sides) * 2 * np.pi / sides
    V, N = [], []
    for k in range(m + 1):
        c_u, c_w = Rc * np.sin(phi[k]), Cw - Rc * np.cos(phi[k])
        e_u, e_w = np.sin(phi[k]), -np.cos(phi[k])                      # hacia afuera del centro de la media luna, en el plano
        for p in psi:
            off_u, off_w, off_t = rho[k] * np.cos(p) * e_u, rho[k] * np.cos(p) * e_w, rho[k] * np.sin(p)
            V.append(world(c_u + off_u, c_w + off_w, off_t))
            N.append(np.cos(p) * (e_u * ex + e_w * d) + np.sin(p) * nf)
    T = []
    for k in range(m):
        for j in range(sides):
            a_, b_ = k * sides + j, k * sides + (j + 1) % sides
            T += [(a_, b_, a_ + sides), (b_, b_ + sides, a_ + sides)]
    # argolla: caja de lado a lado de la correa hasta la media luna
    base = len(V)
    hu, hw0, hw1, ht = 0.0011, -0.0020, 0.0040, 0.0007
    corners = [(sx * hu, w, st * ht) for w in (hw0, hw1) for sx in (-1, 1) for st in (-1, 1)]
    faces = [((0, 1, 3, 2), -ex), ((4, 6, 7, 5), ex), ((0, 4, 5, 1), -d), ((2, 3, 7, 6), d), ((0, 2, 6, 4), -nf), ((1, 5, 7, 3), nf)]
    # indices: bit 0 = st, bit 1 = sx, bit 2 = w (0 -> hw0, 1 -> hw1); se arman por cara para que cada una tenga su normal plana
    cs = [(sx * hu, (hw1 if hb else hw0), st * ht) for hb in (0, 1) for sx in (-1, 1) for st in (-1, 1)]
    quads = [((0, 1, 3, 2), -d), ((4, 6, 7, 5), d), ((0, 4, 5, 1), -ex), ((2, 3, 7, 6), ex), ((0, 2, 6, 4), -nf), ((1, 5, 7, 3), nf)]
    del corners, faces
    for ids, nrm_dir in quads:
        i0 = len(V)
        for q in ids:
            V.append(world(*cs[q]))
            N.append(nrm_dir)
        T += [(i0, i0 + 1, i0 + 2), (i0, i0 + 2, i0 + 3)]
    V, N, T = np.array(V), np.array(N), np.array(T)
    del base
    return V, _orient(V, T, N), N, np.tile(np.asarray(color, float), (len(V), 1))


def nearest_weights(Q, P, W, k=3):
    """Pesos de huesos para los puntos Q: mezcla de los de los k vertices de P mas cercanos, ponderada por la cercania. Cada fila suma 1."""
    d, idx = cKDTree(P).query(Q, k=k)
    w = 1.0 / (d + 1e-4)
    w /= w.sum(1, keepdims=True)
    out = np.einsum("nk,nkb->nb", w, W[idx])
    return out / out.sum(1, keepdims=True)
