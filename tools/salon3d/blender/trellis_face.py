"""Capa de cara nitida de la clienta de TRELLIS (ruta B), sin Blender: solo numpy.

La textura de TRELLIS es una sola de 2048 px para todo el cuerpo y la cara apenas tiene unos 100 px: ojos, nariz, boca y el
collar se ven pixelados. Se arregla pegando encima un primer plano nitido (generado con IA) proyectado de frente sobre
los triangulos de la cara, el cuello y el collar. Cada vertice de esa capa lleva una transparencia para que los bordes se
fundan con la textura original (la cabellera, los lados y la camiseta quedan como estaban).

Coordenadas: las del modelo normalizado (trellis_weights.normalize): x = izquierda de la persona, y = atras (el frente
mira a -y), z = fraccion del alto. La foto se proyecta en el plano (x, z).
"""
import numpy as np

# Donde estan en la malla (x, z) los puntos que tambien se ven en el primer plano. Medidos en una vista ortografica de frente.
MESH_LANDMARKS = {
    "eye_r": (-0.0240, 0.9250),   # ojo derecho de la persona (a la izquierda en la imagen)
    "eye_l": (0.0220, 0.9250),
    "mouth": (-0.0002, 0.8826),
    "chin": (-0.0002, 0.8574),
}

# Ovalo de la cara (centro x, centro z, radio x, radio z) y banda del cuello con el collar y su dije, todos con borde suave.
# El borde de abajo de la banda sigue el escote de la camiseta de la malla (sube hacia los lados): z_low + curve * x^2
FACE_OVAL = (0.0, 0.911, 0.0445, 0.0575)
NECK_BAND = {"half_width": 0.036, "soft_x": 0.008, "z_low": 0.8135, "curve": 7.6, "soft_low": 0.005, "z_high": 0.862, "soft_high": 0.010}


def fit_affine(mesh_pts, img_pts):
    """Matriz 2x3 que lleva puntos (x, z) de la malla a coordenadas (u, v) de la foto, por minimos cuadrados (3 o mas puntos)."""
    M = np.asarray(mesh_pts, float)
    I = np.asarray(img_pts, float)
    X = np.c_[M, np.ones(len(M))]
    sol, *_ = np.linalg.lstsq(X, I, rcond=None)
    return sol.T


def crop_landmarks(px, box):
    """Puntos de la foto en pixeles (x, y desde arriba a la izquierda) -> (u, v) de 0 a 1 del recorte `box` = (x0, y0, x1, y1), v hacia arriba."""
    x0, y0, x1, y1 = box
    return {k: ((px[k][0] - x0) / (x1 - x0), 1.0 - (px[k][1] - y0) / (y1 - y0)) for k in MESH_LANDMARKS}


def prepare_photo(photo, box, gain, ramp=None):
    """Recorte `box` = (x0, y0, x1, y1) de la foto (filas x columnas x RGB, uint8) con el tono de piel ajustado por canal (`gain`) para que case con el cuerpo.

    `ramp` = {"y": (y0, y1), "gain": (r, g, b)} oscurece ademas de y0 a y1 (en pixeles de la foto) hacia abajo: el cuello y el pecho de la foto
    salen mas claros que los de la malla y brillarian.
    """
    x0, y0, x1, y1 = box
    out = photo[y0:y1, x0:x1].astype(float) * np.asarray(gain, float)
    if ramp:
        rows = np.arange(y0, y1)
        t = _smoothstep(ramp["y"][0], ramp["y"][1], rows)[:, None, None]
        out *= 1.0 + t * (np.asarray(ramp["gain"], float) - 1.0)
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


def apply_affine(A, pts):
    pts = np.asarray(pts, float)
    return pts @ A[:, :2].T + A[:, 2]


def _smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def vertex_normals(P, Tw):
    """Normales por vertice (promedio ponderado por area) de la malla soldada."""
    fn = np.cross(P[Tw[:, 1]] - P[Tw[:, 0]], P[Tw[:, 2]] - P[Tw[:, 0]])
    vn = np.zeros_like(P)
    for k in range(3):
        np.add.at(vn, Tw[:, k], fn)
    return vn / np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)


def overlay_alpha(P, vn):
    """Transparencia de la capa en cada vertice: 1 en la cara, el cuello y el collar; 0 hacia la cabellera, los lados y la nuca."""
    cx, cz, rx, rz = FACE_OVAL
    d = np.hypot((P[:, 0] - cx) / rx, (P[:, 2] - cz) / rz)
    oval = 1.0 - _smoothstep(0.80, 1.0, d)
    b = NECK_BAND
    z_low = b["z_low"] + b["curve"] * P[:, 0] ** 2
    band = ((1.0 - _smoothstep(b["half_width"] - b["soft_x"], b["half_width"], np.abs(P[:, 0])))
            * _smoothstep(z_low - b["soft_low"], z_low, P[:, 2])
            * (1.0 - _smoothstep(b["z_high"], b["z_high"] + b["soft_high"], P[:, 2])))
    facing = _smoothstep(0.25, 0.60, -vn[:, 1])                  # de lado la foto se estiraria: ahi se desvanece
    return np.maximum(oval, band) * facing


def overlay_triangles(P, Tw, vn):
    """Mascara de triangulos que llevan la capa: de frente y con algo de transparencia."""
    a = overlay_alpha(P, vn)
    cen = P[Tw].mean(1)
    n = vn[Tw].mean(1)
    return (a[Tw].mean(1) > 0.02) & (n[:, 1] < -0.2) & (cen[:, 2] > 0.80) & (cen[:, 2] < 1.0) & (np.abs(cen[:, 0]) < 0.075)
