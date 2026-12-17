"""Animaciones de la clienta generada con IA (ruta B): reposo, caminar y sentarse, sin Blender (solo numpy).

Cada clip es una lista de poses, una por cuadro (el ultimo es igual al primero para que el bucle no de tirones). Una pose es
{"rot": {hueso: {"x": grados, "y": ..., "z": ...}}, "move": {"Hips": (dx, dy, dz)}} en los ejes del esqueleto: x = izquierda de la
persona, y = atras, z = arriba (ver trellis_fk). Convenciones que usa este archivo:
  - UpLeg x = -cadera (la pierna va hacia adelante con x negativo), Leg x = rodilla, Foot x = cadera - rodilla - dorsiflexion (pie plano = 0).
  - Arm/UpLeg y: +y acerca el miembro al centro del cuerpo en el lado izquierdo (aducir) y lo aleja en el derecho: `s` vale +1 a la izquierda y
    -1 a la derecha, asi que abrir el miembro es -s * grados.
  - Hips y = inclinacion lateral (+ baja el lado izquierdo), Hips z = giro (+ gira a la izquierda).
`bake` pone la cadera a la altura en que el pie mas bajo toca el piso, de modo que la cadera sube y baja sola al caminar.
"""
import math

import numpy as np

import trellis_fk as fk
import trellis_joints as tj

FPS = 30
FRAMES = {"idle": 150, "walk": 32, "sit": 150}      # cuadros por bucle: 5 s (una respiracion y un cambio de peso), 1.07 s (dos pasos), 5 s
TARGET_H = 1.666                                    # mismo alto que la ruta A, para que la silla y la camara sirvan igual
SIT_HIPS_Z = 0.50                                   # altura de la cadera sentada (m)
SIDES = (("Left", 1.0), ("Right", -1.0))

# Caminata: en cada pierna el ciclo empieza en el apoyo del talon (p = 0), el despegue es en p = 0.6 y la otra pierna va media vuelta despues.
# (p, grados de cadera hacia adelante, grados de rodilla, grados de dorsiflexion del tobillo, positivo = puntas arriba)
GAIT = [
    (0.00, 28.0, 5.0, 10.0),
    (0.12, 22.0, 16.0, 0.0),
    (0.30, 4.0, 8.0, 0.0),
    (0.50, -12.0, 6.0, -8.0),
    (0.60, -8.0, 38.0, -25.0),
    (0.73, 14.0, 60.0, -8.0),
    (0.87, 26.0, 28.0, 4.0),
]


def cyclic(keys, p):
    """Interpolacion cubica periodica (Catmull-Rom con intervalos desiguales) de [(p, valor)] con p en 0..1."""
    p = p % 1.0
    n = len(keys)
    ext = [(k[0] - 1.0, k[1]) for k in keys] + list(keys) + [(k[0] + 1.0, k[1]) for k in keys]
    i = max(j for j in range(len(ext) - 1) if ext[j][0] <= p + 1e-12)
    (pm, vm), (p0, v0), (p1, v1), (pn, vn) = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
    m0 = (v1 - vm) / (p1 - pm)
    m1 = (vn - v0) / (pn - p0)
    h = p1 - p0
    t = (p - p0) / h
    return ((2 * t ** 3 - 3 * t ** 2 + 1) * v0 + (t ** 3 - 2 * t ** 2 + t) * h * m0
            + (-2 * t ** 3 + 3 * t ** 2) * v1 + (t ** 3 - t ** 2) * h * m1)


def _leg(side, hip_fwd, abd, knee, dorsi, out):
    """Giros de una pierna: cadera hacia adelante, apertura, rodilla, dorsiflexion del tobillo y puntas hacia afuera (grados)."""
    s = dict(SIDES)[side]
    return {
        side + "UpLeg": {"x": -hip_fwd, "y": -s * abd},
        side + "Leg": {"x": knee},
        side + "Foot": {"x": hip_fwd - knee - dorsi, "z": s * out},
    }


def _idle(f):
    w = 2 * math.pi * f / FRAMES["idle"]
    br = math.sin(w)
    rot = {
        "Hips": {"y": 2.4 + 0.6 * math.sin(w + 0.5), "z": 2.0 + 1.0 * math.sin(w + 1.1)},
        "Spine": {"x": -0.5 * br, "y": -1.5, "z": -1.0},
        "Spine1": {"x": 1.0 - 1.2 * br, "y": -1.4, "z": -0.6},
        "Spine2": {"x": 0.5 - 1.6 * br, "y": -1.0, "z": -0.4},
        "Neck": {"x": 0.5 * br, "y": 0.8},
        "Head": {"x": -1.0 + 1.0 * br, "y": 1.6 + 0.5 * math.sin(w + 2.0), "z": 1.0 + 3.0 * math.sin(w + 1.0) + 1.2 * math.sin(2 * w + 0.3)},
        "LeftShoulder": {"y": 1.0 - 1.0 * br},
        "RightShoulder": {"y": 0.2 + 0.8 * br},
        "LeftArm": {"y": -(5.0 + 0.6 * math.sin(w + 0.4)), "x": -(4.0 + 1.5 * math.sin(w + 0.9)), "z": -4.0},
        "RightArm": {"y": 7.0 + 0.6 * math.sin(w + 2.0), "x": -(1.5 + 1.0 * math.sin(w + 1.7)), "z": 3.0},
        "LeftForeArm": {"x": -(15.0 + 2.0 * br)},
        "RightForeArm": {"x": -(23.0 + 2.0 * math.sin(w + 1.2))},
        "LeftHand": {"x": -5.0 + 1.5 * math.sin(w)},
        "RightHand": {"x": -9.0 + 1.5 * math.sin(w + 1.0)},
    }
    rot.update(_leg("Right", 0.5, 1.0, 2.0, 0.0, 4.0))                                              # pierna de apoyo, casi recta
    rot.update(_leg("Left", 4.0, 3.5, 9.0 + 2.0 * math.sin(w + 0.5), 0.0, 6.0))                     # pierna libre: adelante, abierta y con la rodilla doblada
    return {"rot": rot, "move": {"Hips": (-0.014 - 0.004 * math.sin(w + 0.5), 0.0, 0.0)}}


def _walk(f):
    p = f / FRAMES["walk"]
    c = math.cos(2 * math.pi * p)
    stance = math.cos(2 * math.pi * (p - 0.3))               # 1 cuando la pierna izquierda esta en medio del apoyo
    rot = {
        "Hips": {"z": -5.0 * c, "y": -3.0 * stance, "x": 1.5},
        "Spine": {"z": 3.5 * c, "y": 1.2 * stance, "x": 1.0},
        "Spine1": {"z": 4.0 * c, "y": 1.2 * stance, "x": 1.0},
        "Spine2": {"z": 4.5 * c, "y": 1.0 * stance},
        "Neck": {"z": -2.0 * c},
        "Head": {"z": -4.0 * c, "y": 1.5 * stance, "x": -2.5},
    }
    for side, s in SIDES:
        q = p if s > 0 else p + 0.5
        hip, knee, dorsi = (cyclic([(k[0], k[i]) for k in GAIT], q) for i in (1, 2, 3))
        rot.update(_leg(side, hip, 1.0 + 0.8 * math.cos(2 * math.pi * (q - 0.3)), knee, dorsi, 4.0 * s))
        rot[side + "ToeBase"] = {"x": -22.0 * max(0.0, math.sin(math.pi * min(1.0, max(0.0, (q % 1.0 - 0.45) / 0.2)))) ** 1.5}   # las puntas se doblan al despegar
        swing = math.cos(2 * math.pi * (q - 0.5))             # 1 cuando esta pierna esta atras y el brazo del mismo lado adelante
        rot[side + "Arm"] = {"x": -22.0 * swing, "y": -s * 5.0, "z": -s * 3.0}
        rot[side + "ForeArm"] = {"x": -(22.0 + 16.0 * math.cos(2 * math.pi * (q - 0.6)))}
        rot[side + "Hand"] = {"x": -8.0 - 4.0 * swing}
        rot[side + "Shoulder"] = {"z": -s * 3.0 * swing}
    return {"rot": rot, "move": {"Hips": (0.018 * stance, 0.0, 0.0)}}


def _sit(f):
    w = 2 * math.pi * f / FRAMES["sit"]
    br = math.sin(w)
    rot = {
        "Hips": {"x": 2.0, "y": 0.8, "z": 1.0},
        "Spine": {"x": 1.5 - 0.5 * br, "y": -0.8},
        "Spine1": {"x": 2.0 - 1.0 * br, "y": -0.6},
        "Spine2": {"x": 1.0 - 1.5 * br},
        "Neck": {"x": -1.0},
        "Head": {"x": -3.0 + 1.0 * br, "y": 1.0, "z": 2.0 * math.sin(w + 0.8)},
    }
    for side, s in SIDES:
        rot.update(_leg(side, 78.0, 3.0 + 1.0 * s, 84.0, 0.0, 6.0 * s))
        rot[side + "Arm"] = {"x": 8.0, "y": 0.0}
        rot[side + "ForeArm"] = {"x": -40.0 - 1.0 * br}
        rot[side + "Hand"] = {"x": 10.0}
        rot[side + "Shoulder"] = {"y": s * 1.0}
    hips_rest = tj.BONES["Hips"][0][2] * TARGET_H
    return {"rot": rot, "move": {"Hips": (0.0, 0.0, SIT_HIPS_Z - hips_rest)}}


CLIPS = {"idle": _idle, "walk": _walk, "sit": _sit}


def _ground(P, W, poses, smooth):
    """Sube o baja la cadera de cada pose para que el pie mas bajo toque el piso (z = 0); `smooth` cuadros de promedio circular suavizan el vaiven."""
    cols = [list(tj.BONES).index(f"{s}{b}") for s, _ in SIDES for b in ("Foot", "ToeBase")]
    feet = W[:, cols].sum(1) > 0.5
    n = len(poses) - 1
    drop = np.array([-fk.skin(P[feet], W[feet], p, TARGET_H)[:, 2].min() * TARGET_H for p in poses[:n]])
    if smooth:
        k = np.ones(2 * smooth + 1) / (2 * smooth + 1)
        drop = np.convolve(np.r_[drop[-smooth:], drop, drop[:smooth]], k, mode="valid")
    for p, d in zip(poses, np.r_[drop, drop[:1]]):
        x, y, z = p["move"]["Hips"]
        p["move"]["Hips"] = (x, y, z + float(d))


def bake(P, W):
    """{clip: [pose por cuadro]} para la malla P (modelo normalizado) con los pesos W: los clips de CLIPS, con la cadera a la altura del piso."""
    clips = {name: [fn(f) for f in range(FRAMES[name] + 1)] for name, fn in CLIPS.items()}
    _ground(P, W, clips["idle"], smooth=0)
    _ground(P, W, clips["walk"], smooth=1)
    return clips
