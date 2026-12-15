"""Forma del cuerpo a partir de los DATOS de MPFB2 (licencia CC0): los "targets" de macrodetalles de MakeHuman.

Solo se leen los archivos de datos (`targets/macrodetails/*.target.gz`, `targets/breast/*.target.gz`); el codigo que los combina es
propio, no se copia ni se ejecuta codigo de MPFB2 (GPL-3). Un target es una lista de lineas `indice dx dy dz` (decimetros de
MakeHuman) que se suman a la malla base con un peso; los pesos salen de los valores de los controles (genero, edad, musculo, peso,
proporciones, altura, busto).

Este modulo no usa `bpy`: se prueba aparte.
"""
import gzip
import math
import os

# controles en 0..1 como en MakeHuman (0.5 = promedio). Valores de este juego: una mujer joven, esbelta y de piernas largas.
DEFAULT_SPEC = {"gender": 0.0, "age": 0.5, "muscle": 0.35, "weight": 0.3, "height": 0.5, "proportions": 1.0, "cupsize": 0.15,
                "firmness": 0.5}
RACES = ("african", "asian", "caucasian")

# Rasgos "de juego" (cara joven y redondeada, ojos grandes, nariz chica y respingada, labios llenos), por encima de los macros.
# Cada uno es un archivo de `targets/` con su peso (0 a 1); los pares l-/r- se listan los dos.
STYLE_TARGETS = {
    "head/head-age-decr": 0.4, "head/head-round": 0.15, "head/head-scale-vert-decr": 0.3, "head/head-scale-horiz-decr": 0.3,
    "forehead/forehead-scale-vert-decr": 0.6,
    "chin/chin-height-decr": 0.35, "chin/chin-width-decr": 0.4, "chin/chin-prominent-decr": 0.3,
    "cheek/l-cheek-volume-decr": 0.1, "cheek/r-cheek-volume-decr": 0.1,
    "nose/nose-scale-vert-decr": 0.5, "nose/nose-scale-horiz-decr": 0.4, "nose/nose-point-up": 0.4,
    "nose/nose-scale-depth-decr": 0.3,
    "eyes/l-eye-scale-incr": 0.9, "eyes/r-eye-scale-incr": 0.9,
    "eyes/l-eye-height1-incr": 0.3, "eyes/r-eye-height1-incr": 0.3,
    "mouth/mouth-scale-horiz-decr": 0.25, "mouth/mouth-lowerlip-volume-incr": 0.4, "mouth/mouth-upperlip-volume-incr": 0.3,
    "mouth/mouth-cupidsbow-incr": 0.3, "mouth/mouth-lowerlip-height-incr": 0.3,
    "neck/neck-scale-horiz-decr": 0.2,
}


def _two(value, low, mid, high):
    """Pesos de los dos extremos de un control en 0..1 con tres puntos (low a mid, mid a high). Dos a lo mas son distintos de 0."""
    if value <= 0.5:
        w = (0.5 - value) / 0.5
        return {low: w, mid: 1 - w}
    w = (value - 0.5) / 0.5
    return {high: w, mid: 1 - w}


def macro_parts(spec):
    """Pesos por nombre de parte, p. ej. {"gender": {"female": 1.0, "male": 0.0}, "age": {"child": .., "young": ..}, ...}."""
    g = min(1.0, max(0.0, spec["gender"]))
    a = min(1.0, max(0.0, spec["age"]))
    if a < 0.1875:
        age = {"baby": (0.1875 - a) / 0.1875, "child": 1 - (0.1875 - a) / 0.1875}
    elif a < 0.5:
        w = (0.5 - a) / 0.3125
        age = {"child": w, "young": 1 - w}
    else:
        w = (a - 0.5) / 0.5
        age = {"young": 1 - w, "old": w}
    p = min(1.0, max(0.0, spec["proportions"]))
    h = min(1.0, max(0.0, spec["height"]))
    return {
        "gender": {"female": 1 - g, "male": g},
        "age": age,
        "muscle": _two(min(1.0, max(0.0, spec["muscle"])), "minmuscle", "averagemuscle", "maxmuscle"),
        "weight": _two(min(1.0, max(0.0, spec["weight"])), "minweight", "averageweight", "maxweight"),
        "proportions": {"idealproportions": max(0.0, (p - 0.5) / 0.5), "uncommonproportions": max(0.0, (0.5 - p) / 0.5)},
        "height": {"maxheight": max(0.0, (h - 0.5) / 0.5), "minheight": max(0.0, (0.5 - h) / 0.5)},
        "cupsize": _two(min(1.0, max(0.0, spec["cupsize"])), "mincup", "averagecup", "maxcup"),
        "firmness": _two(min(1.0, max(0.0, spec["firmness"])), "minfirmness", "averagefirmness", "maxfirmness"),
    }


def target_weights(spec):
    """{ruta relativa a `targets/` : peso} de todos los targets de macrodetalles que mueven la malla (peso > 0)."""
    parts = macro_parts(spec)
    out = {}

    def add(path, w):
        if w > 1e-6:
            out[path] = out.get(path, 0.0) + w

    for race in RACES:
        for gname, gw in parts["gender"].items():
            for aname, aw in parts["age"].items():
                add("macrodetails/%s-%s-%s.target.gz" % (race, gname, aname), gw * aw / len(RACES))
    for gname, gw in parts["gender"].items():
        for aname, aw in parts["age"].items():
            for mname, mw in parts["muscle"].items():
                for wname, ww in parts["weight"].items():
                    base = gw * aw * mw * ww
                    add("macrodetails/universal-%s-%s-%s-%s.target.gz" % (gname, aname, mname, wname), base)
                    for pname, pw in parts["proportions"].items():
                        add("macrodetails/proportions/%s-%s-%s-%s-%s.target.gz" % (gname, aname, mname, wname, pname), base * pw)
                    for hname, hw in parts["height"].items():
                        add("macrodetails/height/%s-%s-%s-%s-%s.target.gz" % (gname, aname, mname, wname, hname), base * hw)
                    for cname, cw in parts["cupsize"].items():
                        for fname, fw in parts["firmness"].items():
                            add("breast/%s-%s-%s-%s-%s-%s.target.gz" % (gname, aname, mname, wname, cname, fname), base * cw * fw)
    return out


def read_target(path):
    """Lee un target (gz): [(indice, dx, dy, dz), ...]. Un archivo que no existe o esta vacio da [] (hay combinaciones sin archivo)."""
    if not os.path.exists(path):
        return []
    rows = []
    with gzip.open(path, "rt", encoding="utf-8") as f:
        for line in f:
            parts = line.split()
            if len(parts) == 4 and not line.startswith("#"):
                rows.append((int(parts[0]), float(parts[1]), float(parts[2]), float(parts[3])))
    return rows


def apply_targets(V, weighted_rows):
    """Suma a una copia de V (lista de tuplas) cada fila ponderada: `weighted_rows` = [(peso, [(i, dx, dy, dz), ...]), ...]."""
    out = [list(v) for v in V]
    for weight, rows in weighted_rows:
        for i, dx, dy, dz in rows:
            if i < len(out):
                out[i][0] += dx * weight
                out[i][1] += dy * weight
                out[i][2] += dz * weight
    return [tuple(v) for v in out]


def shape_vertices(V, data_dir, spec=None):
    """V con la forma del cuerpo aplicada; `spec` completa o parcial sobre DEFAULT_SPEC."""
    full = dict(DEFAULT_SPEC)
    full.update(spec or {})
    use_style = full.pop("style", True)
    weights = target_weights(full)
    if use_style:
        for rel, w in STYLE_TARGETS.items():
            weights[rel + ".target.gz"] = weights.get(rel + ".target.gz", 0.0) + w
    weighted = [(w, read_target(os.path.join(data_dir, "targets", rel))) for rel, w in sorted(weights.items())]
    return apply_targets(V, weighted)


def fit_height(V, n_body, height_dm):
    """Escala toda la malla (de forma uniforme) para que los primeros `n_body` vertices midan `height_dm` de alto.

    Los macros cambian la estatura (con proporciones ideales y altura alta mide 1.77 m); el resto del armado usa alturas
    absolutas en metros (cintura, cuello, tope del zapato), asi que la estatura se fija y solo cambian las proporciones.
    """
    ys = [V[i][1] for i in range(n_body)]
    k = height_dm / (max(ys) - min(ys))
    return [(x * k, y * k, z * k) for x, y, z in V]


def neighbors_of(faces_by_group, n_body):
    """Vecinos de cada vertice del cuerpo (los n_body primeros): los que comparten una arista con el en alguna cara."""
    nb = [set() for _ in range(n_body)]
    for faces in faces_by_group.values():
        for face in faces:
            ids = [v for v, _ in face]
            for k, a in enumerate(ids):
                for b in (ids[k - 1], ids[(k + 1) % len(ids)]):
                    if a < n_body and b < n_body:
                        nb[a].add(b)
    return nb


def smooth_vertices(V, neighbors, indices, iterations=1, factor=0.5):
    """Mueve cada vertice de `indices` `factor` del camino hacia el promedio de sus vecinos; el resto queda igual."""
    P = [tuple(v) for v in V]
    for _ in range(iterations):
        new = {}
        for i in indices:
            ns = [j for j in neighbors[i] if j < len(P)]
            if not ns:
                continue
            mean = [sum(P[j][k] for j in ns) / len(ns) for k in range(3)]
            new[i] = tuple(P[i][k] + (mean[k] - P[i][k]) * factor for k in range(3))
        for i, p in new.items():
            P[i] = p
    return P


def bust_apexes(V, n_body):
    """Los dos vertices mas adelantados del pecho (uno por lado): donde la base de MakeHuman marca el pezon."""
    ys = [V[i][1] for i in range(n_body)]
    lo, hi = min(ys), max(ys)
    band = [i for i in range(n_body) if lo + 0.64 * (hi - lo) < V[i][1] < lo + 0.80 * (hi - lo) and 0.3 < abs(V[i][0]) < 2.0]
    return [max((i for i in band if V[i][0] * side > 0), key=lambda i: V[i][2]) for side in (1, -1)]


def soften_bust(V, neighbors, n_body, radius_dm=1.2, iterations=14, factor=0.6):
    """Suaviza el piquito del pezon: los vertices a menos de `radius_dm` de cada punta se acercan al promedio de sus vecinos."""
    apexes = bust_apexes(V, n_body)
    near = [i for i in range(n_body) if any(math.dist(V[i], V[a]) < radius_dm for a in apexes)]
    return smooth_vertices(V, neighbors, near, iterations, factor)
