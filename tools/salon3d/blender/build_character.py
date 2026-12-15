"""Arma a la clienta c1 en Blender sin interfaz y la exporta como .glb.

Ruta B de la fase 0: solo lee los archivos de DATOS CC0 de MPFB2 (malla base,
huesos y pesos de Mixamo). No importa ni ejecuta ningun codigo de MPFB2.

Uso (con el entorno de Blender, fuera del repo):
    /home/claude/work/blender/venv/bin/python tools/salon3d/blender/build_character.py \
        --until body --out tools/salon3d/assets/c1.glb

Una sola ejecucion arma todo lo pedido en --until, porque el estado de bpy no
persiste entre procesos.
"""
import argparse
import collections
import gzip
import json
import os
import sys

DEFAULT_DATA = "/home/claude/work/blender/mpfb2/src/mpfb/data"
BODY_VERTS = 13380          # los primeros vertices de base.obj son el cuerpo; el resto es geometria de ayuda
SCALE = 0.1                 # decimetros de MakeHuman a metros
STAGES = ["body", "layers", "anim"]
SKIN_HEX = "#f0cdb2"        # color de arranque; el visor lo cambia segun la persona

# Puntos de referencia de la cara (decimetros de MakeHuman: 1 dm = 10 cm), medidos desde el centro de los ojos.
# Se ubican en 3D y se proyectan a la UV del vertice de piel mas adelantado en ese punto.
BROW_ABOVE_EYE = 0.2
MOUTH_BELOW_EYE = 0.65

# ---------------------------------------------------------------- datos CC0 (python puro)

def read_obj(path):
    """Devuelve (V, VT, faces_by_group): vertices, uv y caras (lista de [(v, vt), ...]) por grupo."""
    V, VT, faces, cur = [], [], collections.defaultdict(list), None
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.startswith("v "):
                V.append(tuple(float(x) for x in line.split()[1:4]))
            elif line.startswith("vt "):
                VT.append(tuple(float(x) for x in line.split()[1:3]))
            elif line.startswith("g "):
                cur = line[2:].strip()
            elif line.startswith("f ") and cur is not None:
                faces[cur].append([tuple(int(i) - 1 for i in t.split("/")[:2]) for t in line.split()[1:]])
    return V, VT, faces


def group_vertices(faces_by_group, name):
    return sorted({v for face in faces_by_group[name] for v, _ in face})


def mean_point(V, idx):
    return tuple(sum(V[i][k] for i in idx) / len(idx) for k in range(3))


def bone_points(rig_bones, V, faces_by_group):
    """Cabeza y cola de cada hueso segun su estrategia (MEAN de vertices o CUBE de un grupo de articulacion)."""
    def point(spec):
        if spec["strategy"] == "MEAN":
            return mean_point(V, spec["vertex_indices"])
        if spec["strategy"] == "CUBE":
            return mean_point(V, group_vertices(faces_by_group, spec["cube_name"]))
        raise ValueError("estrategia de hueso desconocida: " + spec["strategy"])
    return {name: (point(b["head"]), point(b["tail"])) for name, b in rig_bones.items()}


def to_blender(p, ground):
    """MakeHuman (x derecha-izquierda, y arriba, z hacia adelante, dm) a Blender (x, y=-adelante, z arriba, m)."""
    return (p[0] * SCALE, -p[2] * SCALE, p[1] * SCALE + ground)


def skin_uv_patch(V, VT, body_faces, x, y, radius=0.12, patch=0.15):
    """UV (convencion glTF, v hacia abajo) de la piel del frente de la cara en torno a (x, y) en decimetros.

    Se toma el vertice mas adelantado dentro de `radius` como referencia de isla UV y se promedian las UV de los
    vertices a menos de `patch` que esten en esa misma isla (a menos de 0.03 en UV): asi no se mezclan islas
    distintas a ambos lados de una costura.
    """
    pairs = {(v, vt) for face in body_faces for v, vt in face if V[v][2] > 1.0}
    dist2 = lambda v: (V[v][0] - x) ** 2 + (V[v][1] - y) ** 2
    ref_v, ref_vt = max(((v, vt) for v, vt in pairs if dist2(v) <= radius ** 2), key=lambda p: V[p[0]][2])
    ru, rv = VT[ref_vt]
    local = [VT[vt] for v, vt in pairs if dist2(v) <= patch ** 2 and abs(VT[vt][0] - ru) < 0.03 and abs(VT[vt][1] - rv) < 0.03]
    return [sum(u for u, _ in local) / len(local), 1.0 - sum(w for _, w in local) / len(local)]


def face_landmarks(V, VT, faces_by_group):
    """Centros UV de ojos, cejas y boca, y la orientacion y escala del rostro en la UV.

    La UV de la cara esta girada 90 grados y es anisotropica; por eso, ademas de los centros, se guardan `up`
    (vector unitario en la UV que va de la boca a la frente) y `uv_per_dm_up` / `uv_per_dm_side` (cuanta UV recorre
    un decimetro hacia arriba y hacia el lado), para que quien pinte la textura dibuje los rasgos con su forma y
    tamano reales. La posicion de los ojos sale de los helpers de globo ocular de MakeHuman (solo su centro).
    """
    eye_l = mean_point(V, group_vertices(faces_by_group, "helper-l-eye"))
    eye_r = mean_point(V, group_vertices(faces_by_group, "helper-r-eye"))
    body = faces_by_group["body"]
    skin = lambda x, y: skin_uv_patch(V, VT, body, x, y)
    eye_y = (eye_l[1] + eye_r[1]) / 2
    uv = {
        "eye_l": skin(eye_l[0], eye_l[1]),
        "eye_r": skin(eye_r[0], eye_r[1]),
        "brow_l": skin(eye_l[0], eye_y + BROW_ABOVE_EYE),
        "brow_r": skin(eye_r[0], eye_y + BROW_ABOVE_EYE),
        "mouth": skin(0.0, eye_y - MOUTH_BELOW_EYE),
    }
    brow_mid = [(uv["brow_l"][k] + uv["brow_r"][k]) / 2 for k in (0, 1)]
    up = [brow_mid[k] - uv["mouth"][k] for k in (0, 1)]
    up_len = (up[0] ** 2 + up[1] ** 2) ** 0.5
    side = [uv["eye_l"][k] - uv["eye_r"][k] for k in (0, 1)]
    side_len = (side[0] ** 2 + side[1] ** 2) ** 0.5
    r4 = lambda seq: [round(c, 4) for c in seq]
    out = {k: r4(c) for k, c in uv.items()}
    out["up"] = r4([c / up_len for c in up])
    out["uv_per_dm_up"] = round(up_len / (MOUTH_BELOW_EYE + BROW_ABOVE_EYE), 4)
    out["uv_per_dm_side"] = round(side_len / (eye_l[0] - eye_r[0]), 4)
    return out


# ---------------------------------------------------------------- Blender

def make_material(bpy, name, hex_color, roughness=0.6):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    r, g, b = (int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    bsdf.inputs["Base Color"].default_value = (lin(r), lin(g), lin(b), 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.0
    return mat


def build_body(bpy, data_dir, target_tris):
    from mathutils import Vector
    V, VT, faces_by_group = read_obj(os.path.join(data_dir, "3dobjs", "base.obj"))
    body_faces = faces_by_group["body"]
    ground = -min(V[i][1] for i in range(BODY_VERTS)) * SCALE

    # malla: solo el cuerpo (los globos oculares de MakeHuman quedan detras de la piel: no se exportan)
    used = list(range(BODY_VERTS))
    new_index = {old: new for new, old in enumerate(used)}
    all_faces = body_faces
    mesh = bpy.data.meshes.new("body")
    mesh.from_pydata([to_blender(V[i], ground) for i in used], [], [[new_index[v] for v, _ in f] for f in all_faces])
    uv_layer = mesh.uv_layers.new(name="UVMap")
    flat_uv = []
    for face in all_faces:
        for _, vt in face:
            flat_uv.extend(VT[vt])
    uv_layer.data.foreach_set("uv", flat_uv)
    mesh.update()
    obj = bpy.data.objects.new("body", mesh)
    bpy.context.scene.collection.objects.link(obj)

    # esqueleto de Mixamo
    with open(os.path.join(data_dir, "rigs", "standard", "rig.mixamo.json"), encoding="utf-8") as f:
        rig = json.load(f)["bones"]
    points = bone_points(rig, V, faces_by_group)
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (head, tail) in points.items():
        eb = arm_data.edit_bones.new(name)
        eb.head, eb.tail = to_blender(head, ground), to_blender(tail, ground)
        if (eb.tail - eb.head).length < 1e-4:
            eb.tail = eb.head + Vector((0, 0, 0.01))
        eb.roll = rig[name]["roll"]
    for name, b in rig.items():
        if b["parent"]:
            arm_data.edit_bones[name].parent = arm_data.edit_bones[b["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")

    # pesos 
    with open(os.path.join(data_dir, "rigs", "standard", "weights.mixamo.json"), encoding="utf-8") as f:
        weights = json.load(f)["weights"]
    for bone, pairs in weights.items():
        vg = obj.vertex_groups.new(name=bone)
        for v, w in pairs:
            if v in new_index and w > 0:
                vg.add([new_index[v]], w, "REPLACE")
    head_z = to_blender(points["mixamorig:Head"][0], ground)[2]

    # reduccion de triangulos: uniforme en todo el cuerpo (proteger la cabeza con un grupo de vertices concentraba toda
    # la reduccion en el resto del cuerpo; ver README)
    bpy.context.view_layer.objects.active = obj
    dec = obj.modifiers.new("dec", "DECIMATE")
    dec.ratio = min(1.0, target_tris / (len(body_faces) * 2))
    bpy.ops.object.modifier_apply(modifier="dec")

    # materiales: cara y globos oculares (material 1) frente al resto de la piel (material 0)
    skin_mat, face_mat = make_material(bpy, "skin", SKIN_HEX), make_material(bpy, "face", SKIN_HEX)
    obj.data.materials.append(skin_mat)
    obj.data.materials.append(face_mat)
    for poly in obj.data.polygons:
        zs = [obj.data.vertices[i].co.z for i in poly.vertices]
        poly.material_index = 1 if min(zs) >= head_z else 0
    counts = collections.Counter(p.material_index for p in obj.data.polygons)
    print("caras por material (0=piel, 1=cara):", dict(counts), "| triangulos:", sum(len(p.vertices) - 2 for p in obj.data.polygons))
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))

    # armadura
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    eyes = [mean_point(V, group_vertices(faces_by_group, g)) for g in ("helper-l-eye", "helper-r-eye")]
    eye = to_blender(tuple(sum(e[k] for e in eyes) / 2 for k in range(3)), ground)
    return {"body": obj, "armature": arm, "eye": eye, "face_uv": face_landmarks(V, VT, faces_by_group)}


# ---------------------------------------------------------------- capas (cabello, ropa, zapatos)
# Cada capa es una malla aparte, con los mismos grupos de vertices (pesos) que el cuerpo, para que el visor
# muestre u oculte capas por nombre y todas sigan al mismo esqueleto. Colores lisos de arranque: el visor los cambia.
LAYER_COLORS = {"hair": "#5a3a24", "top": "#d96f8a", "bottom": "#4a5a8c", "shoes": "#3a2a2a"}
FOOT_BONES = {"LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"}
TORSO_BONES = {"Hips", "Spine", "Spine1", "Spine2"}
PREFIX = "mixamorig:"


def clamp01(t):
    return max(0.0, min(1.0, t))


def smoothstep(a, b, x):
    t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)


ARM_BONES = {"LeftArm", "RightArm", "LeftForeArm", "RightForeArm"}


def votes(f, dom, bones):
    """Cuantos vertices de la cara tienen como hueso dominante uno de `bones` (una cara de borde mezcla huesos)."""
    return sum(1 for v in f.verts if dom.get(v.index) in bones)


def torso_face(f, dom, zlo, zhi, xmax=0.26):
    """Cara del tronco entre dos alturas: sin brazos (por hueso dominante) ni manos (por distancia al eje)."""
    c = f.calc_center_median()
    return zlo <= c.z <= zhi and abs(c.x) <= xmax and votes(f, dom, ARM_BONES) < 2


def dominant_bones(body):
    """Hueso de mayor peso de cada vertice del cuerpo (sin el prefijo mixamorig:)."""
    names = [g.name.replace(PREFIX, "") for g in body.vertex_groups]
    dom = {}
    for v in body.data.vertices:
        if v.groups:
            dom[v.index] = names[max(v.groups, key=lambda g: g.weight).group]
    return dom


def slab_ellipse(body, dom, z, bones, tol=0.02):
    """Centro y semiejes (cx, cy, a, b) de los vertices de esos huesos a la altura z (caja que los envuelve)."""
    pts = [v.co for v in body.data.vertices if dom.get(v.index) in bones and abs(v.co.z - z) <= tol]
    if not pts:
        raise ValueError("sin vertices de %s a z=%.2f" % (sorted(bones), z))
    xs, ys = [p.x for p in pts], [p.y for p in pts]
    return ((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, (max(xs) - min(xs)) / 2, (max(ys) - min(ys)) / 2)


def conform_bm(body, keep, inflate):
    """bmesh con las caras del cuerpo que cumplen keep(cara), infladas `inflate` m sobre la normal (pesos incluidos)."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(body.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * inflate
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if not keep(f)], context="FACES")
    for uv in list(bm.loops.layers.uv):
        bm.loops.layers.uv.remove(uv)
    return bm


def add_shell(bm, body, rings, phi0, phi1, segs, weight_fn):
    """Agrega a bm una superficie abierta o cerrada que une anillos elipticos (z, cx, cy, a, b) de arriba a abajo.

    phi0..phi1 en radianes (0 = lado +x, pi/2 = atras; adelante es -y). Si cubre 2*pi se cierra. weight_fn(z, x)
    devuelve {hueso: peso} para cada vertice.  # weight_fn(z, x, y)
    """
    import math
    dl = bm.verts.layers.deform.verify()
    closed = abs((phi1 - phi0) - 2 * math.pi) < 1e-6
    cols = segs if closed else segs + 1
    grid = []
    for z, cx, cy, a, b in rings:
        row = []
        for j in range(cols):
            phi = phi0 + (phi1 - phi0) * j / segs
            v = bm.verts.new((cx + a * math.cos(phi), cy + b * math.sin(phi), z))
            for bone, w in weight_fn(z, v.co.x, v.co.y).items():
                v[dl][body.vertex_groups[PREFIX + bone].index] = w
            row.append(v)
        grid.append(row)
    for i in range(len(rings) - 1):
        for j in range(segs):
            j2 = (j + 1) % cols
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j2], grid[i][j2]))


def bm_to_layer(bpy, bm, body, arm, name, material):
    """Convierte bm en un objeto hijo de la armadura, con los grupos de vertices del cuerpo y su material."""
    import bmesh
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    for g in body.vertex_groups:
        obj.vertex_groups.new(name=g.name)
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


def build_layers(bpy, ctx):
    """Cabello largo y corto, dos blusas, falda y zapatos sobre el esqueleto del cuerpo (ver LAYER_COLORS)."""
    import math
    body, arm, eye = ctx["body"], ctx["armature"], ctx["eye"]
    dom = dominant_bones(body)
    bone = lambda n: arm.data.bones[PREFIX + n]
    mats = {k: make_material(bpy, k, c, 0.7) for k, c in LAYER_COLORS.items()}
    cen = lambda f: f.calc_center_median()
    eye_z = eye[2]
    neck_z = bone("Neck").head_local.z
    out = {}

    # --- zapatos: la zona del pie del cuerpo, inflada
    bm = conform_bm(body, lambda f: all(dom.get(v.index) in FOOT_BONES for v in f.verts) and cen(f).z < 0.10, 0.006)
    out["shoes"] = bm_to_layer(bpy, bm, body, arm, "shoes", mats["shoes"])

    # --- blusa de tirantes: el torso entre la cintura y la axila, mas dos tirantes sobre los hombros
    def tirantes(f):
        c = cen(f)
        if torso_face(f, dom, 1.04, 1.28):
            return True
        return 1.28 < c.z <= 1.425 and 0.045 <= abs(c.x) <= 0.085 and votes(f, dom, ARM_BONES) < 2
    out["top_tirantes"] = bm_to_layer(bpy, conform_bm(body, tirantes, 0.006), body, arm, "top_tirantes", mats["top"])

    # --- blusa de cuello: torso hasta el cuello y mangas cortas (40% del brazo)
    arms = {1: bone("LeftArm"), -1: bone("RightArm")}

    def sleeve(f):
        c = cen(f)
        side = 1 if c.x >= 0 else -1
        b = arms[side]
        if votes(f, dom, {b.name.replace(PREFIX, "")}) < 2:
            return False
        axis = b.tail_local - b.head_local
        return (c - b.head_local).dot(axis) / axis.length_squared <= 0.40

    def cuello(f):
        return torso_face(f, dom, 0.98, 1.435) or sleeve(f)
    out["top_cuello"] = bm_to_layer(bpy, conform_bm(body, cuello, 0.009), body, arm, "top_cuello", mats["top"])

    # --- falda: un cono abierto entre la cintura y arriba de la rodilla; mueve con la cadera y un poco con las piernas
    def falda_w(z, x, y):
        # la mitad de adelante sigue a los muslos (se levanta al sentarse); la de atras cuelga de la cadera
        k = 0.85 * clamp01((1.0 - z) / 0.40) * smoothstep(cy1 + 0.06, cy1 - 0.06, y)
        left = smoothstep(-0.06, 0.06, x)
        if z >= 1.0:
            return {"Hips": 0.7, "Spine": 0.3}
        return {"Hips": 1 - k, "LeftUpLeg": k * left, "RightUpLeg": k * (1 - left)}
    hips = {"Hips", "Spine", "LeftUpLeg", "RightUpLeg"}
    cx0, cy0, a0, b0 = slab_ellipse(body, dom, 1.05, hips, 0.03)
    cx1, cy1, a1, b1 = slab_ellipse(body, dom, 0.93, hips, 0.06)   # la cadera mas ancha; margen para que no asome la piel
    rings = [(1.05, cx0, cy0, a0 + 0.015, b0 + 0.02), (0.95, cx1, cy1, a1 + 0.03, b1 + 0.035),
             (0.80, cx1, cy1, a1 * 1.12 + 0.03, b1 * 1.18 + 0.035), (0.60, cx1, cy1, a1 * 1.30 + 0.03, b1 * 1.40 + 0.035)]
    bm = conform_bm(body, lambda f: False, 0.0)
    add_shell(bm, body, rings, 0.0, 2 * math.pi, 28, falda_w)
    out["bottom_falda"] = bm_to_layer(bpy, bm, body, arm, "bottom_falda", mats["bottom"])

    # --- cabello: casquete que sigue la cabeza + cortina atras y a los lados (larga hasta media espalda, corta hasta la barbilla)
    head_front = slab_ellipse(body, dom, eye_z + 0.02, {"Head"})
    hcx, hcy, ha, hb = head_front

    def cap(f):
        c = cen(f)
        if {dom.get(v.index) for v in f.verts} != {"Head"}:
            return False
        front = eye_z + 0.055
        back = eye_z - 0.03
        t = clamp01((c.y - (hcy - 0.03)) / 0.10)
        return c.z > front + (back - front) * t

    def pelo_w(z, x, y):
        t = clamp01((1.47 - z) / 0.17)
        if z < 1.15:
            return {"Spine2": 0.6, "Spine1": 0.4}
        return {"Head": 1 - t, "Spine2": t} if t < 1 else {"Spine2": 1.0}

    def torso_ring(z, extra):
        cx, cy, a, b = slab_ellipse(body, dom, z, {"Neck", "Spine2", "LeftShoulder", "RightShoulder"}, 0.03)
        return (z, cx, cy, a + extra, b + extra)

    def head_ring(z, extra):
        return (z, hcx, hcy, ha + extra, hb + extra)

    chin = eye_z - 0.09
    larga = [head_ring(eye_z, 0.018), head_ring(chin, 0.028), torso_ring(1.42, 0.03), torso_ring(1.34, 0.03),
             torso_ring(1.22, 0.035), torso_ring(1.12, 0.04)]
    corta = [head_ring(eye_z, 0.02), head_ring(eye_z - 0.05, 0.03), head_ring(chin, 0.03)]
    for name, infl, rings_h in (("hair_long", 0.014, larga), ("hair_short", 0.02, corta)):
        bm = conform_bm(body, cap, infl)
        add_shell(bm, body, rings_h, -0.25, math.pi + 0.25, 20, pelo_w)
        out[name] = bm_to_layer(bpy, bm, body, arm, name, mats["hair"])
    return out


# ---------------------------------------------------------------- animaciones (claves hechas en Blender)
# Ruta de respaldo de la fase 0: acciones con claves propias, sin descargas ni cuentas. Un movimiento mas tosco que
# el de Mixamo, pero que usa los mismos huesos `mixamorig:*`, asi que el visor puede cambiar a clips de Mixamo despues.
# Los giros se definen en los ejes del esqueleto en reposo (x = izquierda de la persona, y = atras, z = arriba) y se
# convierten al eje local de cada hueso; asi "pierna adelante" o "brazo hacia adentro" no dependen del roll del hueso.
FPS = 30
ANIM_FRAMES = {"idle": 90, "walk": 30, "sit": 90}      # largo de cada bucle: 3 s, 1 s (2 pasos), 3 s


def build_animations(bpy, ctx):
    import math
    from mathutils import Matrix, Quaternion, Vector
    arm = ctx["armature"]
    bpy.context.scene.render.fps = FPS                      # sin esto el exportador usa 24 fps y los clips salen 25% mas lentos
    arm.animation_data_create()
    bones = {b.name.replace(PREFIX, ""): arm.pose.bones[b.name] for b in arm.data.bones}
    rest3 = {n: b.bone.matrix_local.to_3x3() for n, b in bones.items()}
    for b in bones.values():
        b.rotation_mode = "QUATERNION"
    AX = {"x": (1, 0, 0), "y": (0, 1, 0), "z": (0, 0, 1)}

    def reset():
        for b in bones.values():
            b.rotation_quaternion = Quaternion((1, 0, 0, 0))
            b.location = Vector((0, 0, 0))

    def turn(name, axis_deg, frame):
        """Gira `name` los grados dados en torno a cada eje del esqueleto: {"x": 20, "y": -5}; y deja la clave."""
        m = rest3[name]
        r = Matrix.Identity(3)
        for ax, deg in axis_deg.items():
            r = Matrix.Rotation(math.radians(deg), 3, AX[ax]) @ r
        b = bones[name]
        b.rotation_quaternion = (m.inverted() @ r @ m).to_quaternion()
        b.keyframe_insert("rotation_quaternion", frame=frame)

    def move(name, dz, dy, frame):
        """Desplaza el hueso en el espacio del esqueleto (metros) y deja la clave."""
        b = bones[name]
        b.location = rest3[name].inverted() @ Vector((0, dy, dz))
        b.keyframe_insert("location", frame=frame)

    def side_pair(fn, frame):
        for side, sign in (("Left", 1), ("Right", -1)):
            fn(side, sign, frame)

    COMMON = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head"] + [
        side + part for side in ("Left", "Right") for part in ("Shoulder", "Arm", "ForeArm", "UpLeg", "Leg", "Foot")]

    def base(f):
        """Clave de reposo en todos los huesos que usa algun clip, para que ningun clip deje huesos sin clave."""
        for name in COMMON:
            turn(name, {}, f)
        move("Hips", 0.0, 0.0, f)

    def idle(f):
        t = 2 * math.pi * f / ANIM_FRAMES["idle"]
        breath = math.sin(t)
        turn("Spine1", {"x": -1.2 * breath}, f)
        turn("Spine2", {"x": -1.6 * breath}, f)
        turn("Head", {"x": 1.0 * breath, "z": 2.0 * math.sin(t / 3 + 1)}, f)
        turn("Hips", {"y": 1.2 * math.sin(t), "z": 0.8 * math.sin(t)}, f)
        move("Hips", 0.003 * breath, 0.0, f)

        def arms(side, sign, f):
            turn(side + "Shoulder", {"y": sign * 2 * breath}, f)
            turn(side + "Arm", {"y": sign * (24 + 1.0 * breath), "x": 4.0}, f)
            turn(side + "ForeArm", {"x": -14.0 - 1.5 * breath}, f)
        side_pair(arms, f)

    def walk(f):
        t = 2 * math.pi * f / ANIM_FRAMES["walk"]
        turn("Hips", {"z": 6 * math.sin(t), "y": -3 * math.sin(t)}, f)
        move("Hips", 0.014 * math.cos(2 * t), 0.0, f)
        turn("Spine1", {"z": -5 * math.sin(t), "x": 2}, f)
        turn("Spine2", {"z": -4 * math.sin(t)}, f)
        turn("Head", {"z": 4 * math.sin(t)}, f)

        def legs(side, sign, f):
            ph = t if sign > 0 else t + math.pi            # una pierna va media vuelta atras de la otra
            fwd = 26 * math.sin(ph)                        # cadera: positivo = pierna adelante
            knee = 4 + 22 * (1 + math.sin(ph + math.pi / 2)) / 2 * (1 if math.cos(ph) > -0.3 else 0.3)
            turn(side + "UpLeg", {"x": -fwd, "y": sign * 2}, f)
            turn(side + "Leg", {"x": knee}, f)
            turn(side + "Foot", {"x": 0.5 * fwd - 0.3 * knee}, f)
            turn(side + "Arm", {"y": sign * 22, "x": 20 * math.sin(ph)}, f)     # el brazo va contrario a su pierna
            turn(side + "ForeArm", {"x": -18 - 10 * (1 + math.sin(ph + math.pi)) / 2}, f)
        side_pair(legs, f)

    def sit(f):
        t = 2 * math.pi * f / ANIM_FRAMES["sit"]
        breath = math.sin(t)
        move("Hips", -0.38, 0.0, f)                         # la cadera baja a la altura del asiento
        turn("Hips", {"x": 0.0}, f)
        turn("Spine", {"x": 0.0}, f)
        turn("Spine1", {"x": -1.0 * breath}, f)
        turn("Spine2", {"x": -1.5 * breath}, f)
        turn("Head", {"x": 1.0 * breath}, f)

        def limbs(side, sign, f):
            turn(side + "UpLeg", {"x": -85.0, "y": sign * 4}, f)      # muslo casi horizontal hacia adelante
            turn(side + "Leg", {"x": 85.0}, f)                        # pantorrilla vertical
            turn(side + "Foot", {"x": 0.0}, f)
            turn(side + "Arm", {"y": sign * 40, "x": -15.0}, f)
            turn(side + "ForeArm", {"x": -40.0 - 1.0 * breath}, f)    # manos descansando sobre los muslos
        side_pair(limbs, f)

    out = {}
    for name, fn in (("idle", idle), ("walk", walk), ("sit", sit)):
        reset()
        act = bpy.data.actions.new(name)
        arm.animation_data.action = act
        for f in range(0, ANIM_FRAMES[name] + 1, 2):
            base(f)
            fn(f)
        arm.animation_data.action = None
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, act)
        out[name] = act
    reset()                                                 # el esqueleto se exporta en su pose de reposo
    return out


def export_glb(bpy, path):
    bpy.ops.object.select_all(action="DESELECT")
    for o in bpy.context.scene.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_skins=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_yup=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--until", choices=STAGES, default="body")
    ap.add_argument("--out", required=True)
    ap.add_argument("--mpfb-data", default=os.environ.get("MPFB2_DATA", DEFAULT_DATA))
    ap.add_argument("--body-tris", type=int, default=6000, help="triangulos del cuerpo tras la reduccion")
    args = ap.parse_args(argv)

    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ctx = build_body(bpy, args.mpfb_data, args.body_tris)
    if args.until in ("layers", "anim"):
        ctx["layers"] = build_layers(bpy, ctx)
    if args.until == "anim":
        ctx["actions"] = build_animations(bpy, ctx)
    out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    export_glb(bpy, out)
    uv_path = os.path.splitext(out)[0] + ".face_uv.json"
    with open(uv_path, "w", encoding="utf-8") as f:
        json.dump(ctx["face_uv"], f, indent=2)
    print("OK", out, uv_path)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
