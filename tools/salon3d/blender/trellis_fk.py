"""Pose de la malla de TRELLIS (ruta B) sin Blender: cinematica directa y skinning lineal, solo numpy.

Sirve para medir las animaciones (los brazos no atraviesan el cuerpo, los pies tocan el piso) antes de exportar y para probarlas
en las pruebas, que no tienen Blender. Una pose es {"rot": {hueso: {"x": grados, "y": ..., "z": ...}}, "move": {hueso: (dx, dy, dz)}}:
los giros son en torno a los ejes del esqueleto (x = izquierda de la persona, y = atras, z = arriba) y pasan por la cabeza del hueso,
igual que `turn` en la ruta A; los desplazamientos van en metros.
"""
import numpy as np

from trellis_joints import BONES

NAMES = list(BONES)


def rotation(deg):
    """Matriz 3x3 de {"x": g, "y": g, "z": g} (grados): primero x, luego y y al final z, todo en los ejes del esqueleto."""
    out = np.eye(3)
    for axis, k in (("x", 0), ("y", 1), ("z", 2)):
        a = np.radians(deg.get(axis, 0.0))
        c, s = np.cos(a), np.sin(a)
        i, j = [(1, 2), (2, 0), (0, 1)][k]
        r = np.eye(3)
        r[i, i], r[i, j], r[j, i], r[j, j] = c, -s, s, c
        out = r @ out
    return out


def bone_matrices(pose, height_m):
    """Matriz 4x4 de cada hueso (de reposo a pose) en el modelo normalizado (alto = 1); `height_m` pasa los metros de `move` a ese alto."""
    mats = {}
    for name, (head, _tail, parent) in BONES.items():
        h = np.asarray(head, float)
        r = rotation(pose.get("rot", {}).get(name, {}))
        local = np.eye(4)
        local[:3, :3] = r
        local[:3, 3] = h - r @ h
        shift = np.asarray(pose.get("move", {}).get(name, (0.0, 0.0, 0.0)), float) / height_m
        if shift.any():
            t = np.eye(4)
            t[:3, 3] = shift
            local = t @ local
        mats[name] = (mats[parent] if parent else np.eye(4)) @ local
    return mats


def skin(P, W, pose, height_m):
    """Posiciones de los vertices P (n x 3, modelo normalizado) con los pesos W (n x huesos, en el orden de BONES) en la pose dada."""
    mats = bone_matrices(pose, height_m)
    out = np.zeros_like(P, dtype=float)
    for j, name in enumerate(NAMES):
        sel = np.where(W[:, j] > 0)[0]
        if len(sel):
            a = mats[name]
            out[sel] += W[sel, j][:, None] * (P[sel] @ a[:3, :3].T + a[:3, 3])
    return out


def arm_penetration(Q, tris, body, arms, height_m, chunk=400):
    """Cuanto se meten el antebrazo y la mano en el cuerpo: (vertices adentro, profundidad maxima en metros).

    Q = vertices ya en pose (alto = 1), tris = triangulos de la malla, body = mascara de los vertices del tronco y las piernas,
    arms = ((mascara del brazo izquierdo, +1), (mascara del brazo derecho, -1)) segun la direccion hacia afuera (+x, -x).
    Un vertice del brazo esta adentro si un rayo hacia afuera cruza un numero impar de triangulos del cuerpo; la profundidad es la
    distancia hasta la salida mas cercana.
    """
    tri = Q[tris[np.all(body[tris], axis=1)]]
    y0, z0, y1, z1, y2, z2 = tri[:, 0, 1], tri[:, 0, 2], tri[:, 1, 1], tri[:, 1, 2], tri[:, 2, 1], tri[:, 2, 2]
    den = (y1 - y0) * (z2 - z0) - (y2 - y0) * (z1 - z0)
    ok = np.abs(den) > 1e-12
    safe = np.where(ok, den, 1.0)
    inside_total, deepest = 0, 0.0
    for mask, direction in arms:
        idx = np.where(mask)[0]
        for a in range(0, len(idx), chunk):
            sl = idx[a:a + chunk]
            vx, vy, vz = Q[sl, 0][:, None], Q[sl, 1][:, None], Q[sl, 2][:, None]
            l1 = ((vy - y0) * (z2 - z0) - (y2 - y0) * (vz - z0)) / safe
            l2 = ((y1 - y0) * (vz - z0) - (vy - y0) * (z1 - z0)) / safe
            hit = ok & (l1 >= 0) & (l2 >= 0) & (l1 + l2 <= 1)
            xi = tri[:, 0, 0] + l1 * (tri[:, 1, 0] - tri[:, 0, 0]) + l2 * (tri[:, 2, 0] - tri[:, 0, 0])
            t = (xi - vx) * direction
            ahead = hit & (t > 0)
            odd = ahead.sum(1) % 2 == 1
            inside_total += int(odd.sum())
            if odd.any():
                deepest = max(deepest, float(np.where(ahead, t, 9.0).min(1)[odd].max()))
    return inside_total, deepest * height_m * 1000.0
