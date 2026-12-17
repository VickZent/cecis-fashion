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
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # body_shape.py vive al lado de este archivo
import body_shape  # noqa: E402

DEFAULT_DATA = "/home/claude/work/blender/mpfb2/src/mpfb/data"
BODY_HEIGHT_DM = 16.66      # estatura de la malla base (1.666 m): se conserva al darle forma, el armado usa alturas absolutas
BODY_VERTS = 13380          # los primeros vertices de base.obj son el cuerpo; el resto es geometria de ayuda
SCALE = 0.1                 # decimetros de MakeHuman a metros
STAGES = ["body", "layers", "anim"]
SKIN_HEX = "#f0cdb2"        # color de arranque; el visor lo cambia segun la persona

# Puntos de referencia de la cara (decimetros de MakeHuman: 1 dm = 10 cm), medidos desde el centro de los ojos.
# Se ubican en 3D y se proyectan de frente sobre la textura de la cara (ver `face_projection`).
BROW_ABOVE_EYE = 0.38
NOSE_BELOW_EYE = 0.35
MOUTH_BELOW_EYE = 0.65
FACE_BELOW_HEAD_JOINT = 0.035   # m: el material de la cara baja un poco del hueso de la cabeza para incluir el menton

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


def face_projection(head_points):
    """Proyeccion frontal de la cabeza sobre la textura cuadrada de la cara.

    Devuelve (proyectar, por_metro): proyectar(x, z) -> (u, v_arriba) con la cabeza centrada y escalada para llenar la
    textura (v crece hacia arriba, como en Blender; el exportador lo vuelve v hacia abajo de glTF). La UV de MakeHuman
    ocupaba solo un cuarto de la textura: los ojos salian de unos 18 px y la cara parecia plana.
    """
    xs = [p[0] for p in head_points]
    zs = [p[2] for p in head_points]
    xc, zc = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
    per_m = 1.0 / (max(max(zs) - min(zs), max(xs) - min(xs)) + 0.02)
    return (lambda x, z: (0.5 + (x - xc) * per_m, 0.5 + (z - zc) * per_m)), per_m


def face_landmarks(V, faces_by_group, ground, project, per_m):
    """Centros (u, v de glTF) de ojos, cejas, nariz y boca sobre la proyeccion frontal, y su escala.

    Con una proyeccion frontal "arriba" es -v (en glTF v crece hacia abajo) y las dos escalas son iguales:
    `uv_per_dm_up` = `uv_per_dm_side` = UV por decimetro. Quien pinte la cara (visor) dibuja en decimetros
    desde cada centro.
    """
    eye_l = to_blender(mean_point(V, group_vertices(faces_by_group, "helper-l-eye")), ground)
    eye_r = to_blender(mean_point(V, group_vertices(faces_by_group, "helper-r-eye")), ground)
    eye_z = (eye_l[2] + eye_r[2]) / 2
    at = lambda x, dz_dm: project(x, eye_z + dz_dm * SCALE)
    out = {}
    for key, (x, dz) in {
        "eye_l": (eye_l[0], 0.0), "eye_r": (eye_r[0], 0.0),
        "brow_l": (eye_l[0], BROW_ABOVE_EYE), "brow_r": (eye_r[0], BROW_ABOVE_EYE),
        "nose": (0.0, -NOSE_BELOW_EYE), "mouth": (0.0, -MOUTH_BELOW_EYE),
    }.items():
        u, v_up = at(x, dz)
        out[key] = [round(u, 4), round(1.0 - v_up, 4)]
    out["eye_y"] = round(eye_z, 4)                                    # altura del centro de los ojos sobre el piso (m), para las pruebas del visor
    out["up"] = [0, -1]
    out["uv_per_dm_up"] = out["uv_per_dm_side"] = round(per_m * SCALE, 4)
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
    if os.environ.get("CECI_SHAPE", "on") != "off":     # forma del cuerpo: ver body_shape.py (CECI_SHAPE=off arma la malla base tal cual)
        V = body_shape.shape_vertices(V, data_dir, json.loads(os.environ["CECI_SHAPE_SPEC"]) if os.environ.get("CECI_SHAPE_SPEC") else None)
        V = body_shape.fit_height(V, BODY_VERTS, BODY_HEIGHT_DM)
        V = body_shape.soften_bust(V, body_shape.neighbors_of(faces_by_group, BODY_VERTS), BODY_VERTS)      # sin el piquito del pezon bajo la blusa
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
        poly.material_index = 1 if min(zs) >= head_z - FACE_BELOW_HEAD_JOINT else 0   # incluye la quijada: el menton se pinta
    counts = collections.Counter(p.material_index for p in obj.data.polygons)
    print("caras por material (0=piel, 1=cara):", dict(counts), "| triangulos:", sum(len(p.vertices) - 2 for p in obj.data.polygons))
    obj.data.polygons.foreach_set("use_smooth", [True] * len(obj.data.polygons))

    # UV de la cara: proyeccion frontal que llena la textura. Los vertices de la mitad de atras de la cabeza van a una
    # esquina sin rasgos (el cabello los tapa; asi los ojos no se asoman por detras).
    head_idx = {i for poly in obj.data.polygons if poly.material_index == 1 for i in poly.vertices}
    head_pts = [obj.data.vertices[i].co for i in head_idx]
    project, per_m = face_projection(head_pts)
    mid_y = sum(c.y for c in head_pts) / len(head_pts)
    uv_data = obj.data.uv_layers.active.data
    for poly in obj.data.polygons:
        if poly.material_index != 1:
            continue
        for li, vi in zip(poly.loop_indices, poly.vertices):
            co = obj.data.vertices[vi].co
            u, v = project(co.x, co.z)
            # de la mitad de la cabeza hacia atras la UV se desliza (suave, no de golpe) hacia el borde de su lado, que es piel
            # lisa; con un salto a una esquina, los triangulos del borde estiraban pestanas y ceja en una raya. Solo se mueve u:
            # asi el estiramiento queda en la fila del vertice y detras de las sienes, donde ya no hay pintura
            t = smoothstep(mid_y + 0.015, mid_y + 0.065, co.y)
            cu = 0.97 if co.x >= 0 else 0.03
            uv_data[li].uv = (u + (cu - u) * t, v)

    # armadura
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    eyes = [mean_point(V, group_vertices(faces_by_group, g)) for g in ("helper-l-eye", "helper-r-eye")]
    eye = to_blender(tuple(sum(e[k] for e in eyes) / 2 for k in range(3)), ground)
    return {"body": obj, "armature": arm, "eye": eye, "face_uv": face_landmarks(V, faces_by_group, ground, project, per_m)}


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
FOREARM_BONES = {"LeftForeArm", "RightForeArm", "LeftHand", "RightHand"}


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


def merge_bm(a, b):
    """Agrega las caras de b a a (con sus pesos) y libera b."""
    mesh = None
    import bpy
    tmp = bpy.data.meshes.new("merge_tmp")
    b.to_mesh(tmp)
    b.free()
    a.from_mesh(tmp)
    bpy.data.meshes.remove(tmp)
    return a


def cut_plane(bm, point, normal, keep_positive=True):
    """Corta bm con un plano y quita lo que queda del otro lado de la normal: el borde sale recto y no escalonado por triangulos."""
    import bmesh
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=point, plane_no=normal,
                           clear_inner=keep_positive, clear_outer=not keep_positive)


def add_shell(bm, body, rings, phi0, phi1, segs, weight_fn, radial_fn=None):
    """Agrega a bm una superficie abierta o cerrada que une anillos elipticos (z, cx, cy, a, b) de arriba a abajo.

    phi0..phi1 en radianes (0 = lado +x, pi/2 = atras; adelante es -y). Si cubre 2*pi se cierra. weight_fn(z, x, y)
    devuelve {hueso: peso} para cada vertice. radial_fn(z, phi), si se da, devuelve metros extra de radio (los pliegues).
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
            e = radial_fn(z, phi) if radial_fn else 0.0
            v = bm.verts.new((cx + (a + e) * math.cos(phi), cy + (b + e) * math.sin(phi), z))
            for bone, w in weight_fn(z, v.co.x, v.co.y).items():
                v[dl][body.vertex_groups[PREFIX + bone].index] = w
            row.append(v)
        grid.append(row)
    for i in range(len(rings) - 1):
        for j in range(segs):
            j2 = (j + 1) % cols
            bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j2], grid[i][j2]))


def bm_to_layer(bpy, bm, body, arm, name, material, smooth=True):
    """Convierte bm en un objeto hijo de la armadura, con los grupos de vertices del cuerpo y su material (smooth=False: caras planas)."""
    import bmesh
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [smooth] * len(mesh.polygons))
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

    # --- zapatos: la envolvente convexa de cada pie (sin dedos marcados), un poco inflada y abierta arriba para el tobillo
    import bmesh
    SHOE_TOP = 0.095
    shoes = bmesh.new()
    for side in (1, -1):
        foot = conform_bm(body, lambda f: all(dom.get(v.index) in FOOT_BONES for v in f.verts) and cen(f).z < SHOE_TOP and cen(f).x * side > 0, 0.0)
        pts = [v for v in foot.verts if v.co.z < SHOE_TOP]
        hull = bmesh.ops.convex_hull(foot, input=pts, use_existing_faces=False)
        # solo queda la envolvente: se borran las caras originales y los vertices sueltos
        hull_faces = [g for g in hull["geom"] if isinstance(g, bmesh.types.BMFace)]
        outer = [f for f in foot.faces if f not in hull_faces]
        bmesh.ops.delete(foot, geom=outer, context="FACES_ONLY")
        loose = [v for v in foot.verts if not v.link_faces]
        bmesh.ops.delete(foot, geom=loose, context="VERTS")
        foot.verts.ensure_lookup_table()
        foot.faces.ensure_lookup_table()
        bmesh.ops.delete(foot, geom=[f for f in foot.faces if f.normal.z > 0.85 and f.calc_center_median().z > SHOE_TOP - 0.01], context="FACES")
        foot.normal_update()
        for v in foot.verts:
            v.co += v.normal * 0.008
        shoes = merge_bm(shoes, foot)
    # --- gargantilla: una banda angosta (1.4 cm) alrededor del cuello, a 20 % del cuello hacia la cabeza, como la de la referencia.
    # Va en la misma malla y material que los zapatos (oscuro): sin una llamada de dibujo mas por clienta.
    head_joint_z = bone("Head").head_local.z
    CHOKER_Z, CHOKER_HALF, CHOKER_OUT = neck_z + 0.2 * (head_joint_z - neck_z), 0.007, 0.009
    ring = [v.co for v in body.data.vertices if abs(v.co.z - CHOKER_Z) <= 0.01 and abs(v.co.x) <= 0.085]    # el corte del cuello (sin hombros)
    ncx, ncy = (max(p.x for p in ring) + min(p.x for p in ring)) / 2, (max(p.y for p in ring) + min(p.y for p in ring)) / 2
    na, nb = (max(p.x for p in ring) - min(p.x for p in ring)) / 2, (max(p.y for p in ring) - min(p.y for p in ring)) / 2
    choker = bmesh.new()
    add_shell(choker, body, [(CHOKER_Z + CHOKER_HALF, ncx, ncy, na + CHOKER_OUT, nb + CHOKER_OUT),
                             (CHOKER_Z - CHOKER_HALF, ncx, ncy, na + CHOKER_OUT, nb + CHOKER_OUT)],
              0.0, 2 * math.pi, 24, lambda z, x, y: {"Neck": 1.0})
    shoes = merge_bm(shoes, choker)
    out["shoes"] = bm_to_layer(bpy, shoes, body, arm, "shoes", mats["shoes"])

    # --- blusa de tirantes: el torso entre la cintura y la axila, mas dos tirantes sobre los hombros. Se seleccionan
    # las caras con holgura y los bordes se cortan con planos: asi el escote y los tirantes salen rectos, no en dientes de sierra.
    TOP_Z0, TOP_Z1, STRAP_X0, STRAP_X1, STRAP_Z1 = 1.04, 1.28, 0.045, 0.085, 1.43
    bm = conform_bm(body, lambda f: torso_face(f, dom, TOP_Z0 - 0.06, TOP_Z1 + 0.06), 0.006)
    cut_plane(bm, (0, 0, TOP_Z0), (0, 0, 1), True)
    cut_plane(bm, (0, 0, TOP_Z1), (0, 0, 1), False)
    out["top_tirantes"] = bm
    for sign in (1, -1):
        strap = conform_bm(body, lambda f: TOP_Z1 - 0.06 < cen(f).z <= STRAP_Z1 + 0.04 and STRAP_X0 - 0.03 <= abs(cen(f).x) <= STRAP_X1 + 0.03
                           and cen(f).x * sign > 0 and votes(f, dom, ARM_BONES) < 2, 0.006)
        cut_plane(strap, (sign * STRAP_X0, 0, 0), (sign, 0, 0), True)
        cut_plane(strap, (sign * STRAP_X1, 0, 0), (sign, 0, 0), False)
        cut_plane(strap, (0, 0, TOP_Z1 - 0.02), (0, 0, 1), True)
        cut_plane(strap, (0, 0, STRAP_Z1), (0, 0, 1), False)
        out["top_tirantes"] = merge_bm(out["top_tirantes"], strap)
    out["top_tirantes"] = bm_to_layer(bpy, out["top_tirantes"], body, arm, "top_tirantes", mats["top"])

    # --- blusa de cuello: torso hasta el cuello y mangas cortas. Cada manga se elige con holgura y se corta con un plano
    # perpendicular al brazo al 40 % de su largo: el borde de la manga sale como un anillo limpio, no en dientes.
    SLEEVE_END = 0.40
    arms = {1: bone("LeftArm"), -1: bone("RightArm")}

    def arm_along(f, b, radius=0.085):
        """Posicion de la cara a lo largo del brazo (0 = hombro, 1 = codo) si esta dentro del tubo del brazo (del hombro, -0.35, al
        codo, 1.2); si no, None. Es geometrico (no por hueso dominante): las caras de las costillas que pesan con el brazo siguen
        siendo torso."""
        axis = b.tail_local - b.head_local
        rel = cen(f) - b.head_local
        along = rel.dot(axis) / axis.length_squared
        return along if -0.35 <= along <= 1.2 and (rel - axis * along).length <= radius else None

    COLLAR_Z = 1.43

    def shirt_keep(f):
        alongs = [a for a in (arm_along(f, b) for b in arms.values()) if a is not None]
        if alongs:
            return any(a <= SLEEVE_END + 0.07 for a in alongs)      # el resto del brazo no lleva tela
        c = cen(f)
        return 0.98 <= c.z <= COLLAR_Z + 0.07 and abs(c.x) <= 0.26 and votes(f, dom, FOREARM_BONES) < 2
    shirt = conform_bm(body, shirt_keep, 0.009)
    for b in arms.values():                                   # primero las mangas (los cortes usan las marcas internas de bmesh)
        faces = [f for f in shirt.faces if (arm_along(f, b) is not None) and arm_along(f, b) <= SLEEVE_END + 0.07]
        geom = list(faces) + list({e for f in faces for e in f.edges}) + list({v for f in faces for v in f.verts})
        bmesh.ops.bisect_plane(shirt, geom=geom, dist=1e-6, plane_co=b.head_local + (b.tail_local - b.head_local) * SLEEVE_END,
                               plane_no=b.tail_local - b.head_local, clear_outer=True)
    cut_plane(shirt, (0, 0, COLLAR_Z), (0, 0, 1), False)      # el cuello termina en un anillo horizontal
    out["top_cuello"] = bm_to_layer(bpy, shirt, body, arm, "top_cuello", mats["top"])

    # --- falda: un cono abierto entre la cintura y arriba de la rodilla; mueve con la cadera y un poco con las piernas
    def falda_w(z, x, y):
        # el frente de la falda sigue a los muslos desde unos 10 cm bajo la cadera (se levanta al sentarse y cubre las piernas);
        # los lados y la parte de atras cuelgan de la cadera
        if z >= 1.0:
            return {"Hips": 0.7, "Spine": 0.3}
        front = smoothstep(cy1 + 0.02, cy1 - 0.10, y)
        k = 0.97 * clamp01((0.98 - z) / 0.12) * front
        left = smoothstep(-0.08, 0.08, x)
        return {"Hips": 1 - k, "LeftUpLeg": k * left, "RightUpLeg": k * (1 - left)}
    hips = {"Hips", "Spine", "LeftUpLeg", "RightUpLeg"}
    cx0, cy0, a0, b0 = slab_ellipse(body, dom, 1.05, hips, 0.03)
    cx1, cy1, a1, b1 = slab_ellipse(body, dom, 0.93, hips, 0.06)   # la cadera mas ancha; margen para que no asome la piel
    # el vuelo (A) crece hacia los lados y atras; el frente baja un poco menos para que al sentarse suba con los muslos, pero
    # siempre los envuelve de pie (con el frente mas recortado los muslos asomaban por delante)
    rings = [(1.05, cx0, cy0, a0 + 0.015, b0 + 0.02), (0.97, cx1, cy1, a1 + 0.03, b1 + 0.035),
             (0.90, cx1, cy1 + 0.006, a1 * 1.06 + 0.03, b1 * 1.08 + 0.035), (0.80, cx1, cy1 + 0.012, a1 * 1.12 + 0.03, b1 * 1.16 + 0.035),
             (0.70, cx1, cy1 + 0.018, a1 * 1.21 + 0.03, b1 * 1.26 + 0.035), (0.58, cx1, cy1 + 0.026, a1 * 1.32 + 0.03, b1 * 1.37 + 0.035)]
    bm = conform_bm(body, lambda f: False, 0.0)
    PLEATS, PLEAT_DEPTH = 16, 0.022                      # pliegues de cuchillo: 16 alrededor, hasta 2.2 cm de profundidad en el dobladillo (hacia afuera)
    pleat = lambda z, phi: PLEAT_DEPTH * clamp01((1.0 - z) / 0.4) * 0.5 * (1 + math.cos(PLEATS * phi))
    add_shell(bm, body, rings, 0.0, 2 * math.pi, 64, falda_w, pleat)
    out["bottom_falda"] = bm_to_layer(bpy, bm, body, arm, "bottom_falda", mats["bottom"], smooth=False)      # caras planas: los pliegues se ven

    # --- cabello: cascaron propio (no un recorte del cuerpo) con UV: u = vuelta a la cabeza empezando por atras
    # (0.5 = frente), v = 0 en la coronilla y 1 en la punta. La textura de mechones se pinta en el visor.
    top_z = max(v.co.z for v in body.data.vertices if dom.get(v.index) == "Head")
    hcx, hcy, ha, hb = slab_ellipse(body, dom, eye_z + 0.02, {"Head"})

    def pelo_w(z, x, y):
        t = clamp01((1.47 - z) / 0.17)
        if z < 1.15:
            return {"Spine2": 0.6, "Spine1": 0.4}
        return {"Head": 1 - t, "Spine2": t} if t < 1 else {"Spine2": 1.0}

    def head_ring(z, extra, min_half_width=0.0):
        """Anillo de la cabeza a la altura z, con `extra` de holgura; min_half_width evita que el cabello se estreche en la mandibula."""
        cx, cy, a, b = slab_ellipse(body, dom, z, {"Head"})
        return (z, cx, cy, max(a + extra, min_half_width), b + extra)

    def torso_ring(z, extra):
        cx, cy, a, b = slab_ellipse(body, dom, z, {"Neck", "Spine1", "Spine2", "LeftShoulder", "RightShoulder"}, 0.03)
        return (z, cx, cy, a + extra, b + extra)

    chin = eye_z - 0.09
    crown = head_ring(top_z - 0.02, 0.02)
    dome = [(top_z + 0.026, crown[1], crown[2], 0.004, 0.004),
            (top_z + 0.018, crown[1], crown[2], crown[3] * 0.32, crown[4] * 0.32),
            (top_z + 0.004, crown[1], crown[2], crown[3] * 0.68, crown[4] * 0.68),
            crown, head_ring(top_z - 0.06, 0.022), head_ring(eye_z + 0.02, 0.022), head_ring(eye_z - 0.03, 0.028),
            head_ring(chin, 0.03, 0.100)]
    def smooth_drape(r_chin, torso):
        """El cabello largo cae de la cabeza a la espalda sin estrecharse en el cuello: cada anillo del torso es al menos
        la recta entre el anillo de la barbilla y el ultimo (atras y a los lados; el frente sigue al torso)."""
        z_end = torso[-1][0]
        out_rings = []
        for z, cx, cy, a, b in torso:
            t = (r_chin[0] - z) / (r_chin[0] - z_end)
            lerp = lambda k: r_chin[k] + (torso[-1][k] - r_chin[k]) * t
            back = max(cy + b, lerp(2) + lerp(4))
            front = cy - b
            out_rings.append((z, cx, (back + front) / 2, max(a, lerp(3)), (back - front) / 2))
        return out_rings

    larga = dome + smooth_drape(dome[-1], [torso_ring(1.42, 0.03), torso_ring(1.34, 0.03), torso_ring(1.22, 0.035), torso_ring(1.12, 0.04)])
    corta = dome
    hairline = eye_z + 0.09

    def ring_at(rings, z):
        """Elipse (cx, cy, a, b) a la altura z: interpolacion lineal entre anillos (de arriba a abajo)."""
        if z >= rings[0][0]:
            return rings[0][1:]
        for r0, r1 in zip(rings, rings[1:]):
            if z >= r1[0]:
                t = (r0[0] - z) / (r0[0] - r1[0])
                return tuple(r0[k] + (r1[k] - r0[k]) * t for k in range(1, 5))
        return rings[-1][1:]

    BANG_ABOVE_EYE, BANG_NEAR_PART = 0.048, 0.075                           # el flequillo en cortina: 7.5 cm sobre el ojo junto a la raya, 4.8 cm hacia las sienes

    def hem(style, dth):
        """Altura donde termina el cabello en la columna que esta dth radianes del frente."""
        end = chin if style == "corta" else 1.22 - 0.12 * smoothstep(math.radians(90), math.radians(150), dth)
        low = eye_z + BANG_NEAR_PART + (BANG_ABOVE_EYE - BANG_NEAR_PART) * smoothstep(math.radians(14), math.radians(48), dth)   # el flequillo baja hacia las sienes
        part = smoothstep(math.radians(3), math.radians(16), dth)                           # la raya al centro abre una V hacia arriba
        arc = low + (hairline - 0.002 - low) * (1 - part)
        return arc + (end - arc) * smoothstep(math.radians(50), math.radians(74), dth)     # las esquinas de los ojos (~37 grados) quedan despejadas

    def fullness(z, th, dth):
        """Radio extra del cabello a la altura z y el angulo th: volumen en los lados de la cabeza y ondas bajo la barbilla."""
        side = smoothstep(math.radians(28), math.radians(62), dth)
        vol = 0.016 * side * math.exp(-((z - (eye_z + 0.07)) / 0.075) ** 2)
        wave = 0.0
        if z < chin:
            wave = 0.011 * smoothstep(math.radians(60), math.radians(100), dth) * (0.5 + 0.5 * math.sin(2 * math.pi * (chin - z) / 0.17 + 2.6 * math.sin(th)))
        return vol + wave

    def hair_shell(name, style, rings, cols, rows_dome, rows_curtain):
        bm = bmesh.new()
        dl = bm.verts.layers.deform.verify()
        uvl = bm.loops.layers.uv.new("UVMap")
        z_split = chin - 0.005
        grid = []
        for j in range(cols + 1):
            th = math.pi / 2 + 2 * math.pi * j / cols
            dth = abs((th - 1.5 * math.pi + math.pi) % (2 * math.pi) - math.pi)
            end = hem(style, dth)
            zs = [top_z + 0.026]
            zA = max(end, z_split)
            zs += [zs[0] + (zA - zs[0]) * (i + 1) / rows_dome for i in range(rows_dome)]
            if end < z_split and rows_curtain:
                zs += [z_split + (end - z_split) * (i + 1) / rows_curtain for i in range(rows_curtain)]
            col = []
            for z in zs:
                cx, cy, a, b = ring_at(rings, z)
                extra = fullness(z, th, dth)
                v = bm.verts.new((cx + (a + extra) * math.cos(th), cy + (b + extra) * math.sin(th), z))
                for bone, w in pelo_w(z, v.co.x, v.co.y).items():
                    v[dl][body.vertex_groups[PREFIX + bone].index] = w
                col.append((v, (zs[0] - z) / (zs[0] - zs[-1])))
            while len(col) < 1 + rows_dome + rows_curtain:      # columnas sin cortina: se repite la punta (caras degeneradas se omiten)
                col.append(col[-1])
            grid.append(col)
        for j in range(cols):
            for i in range(len(grid[j]) - 1):
                quad = [(j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)]
                verts = [grid[jj][ii][0] for jj, ii in quad]
                if len({id(v) for v in verts}) < 3 or (grid[j][i][0] is grid[j][i + 1][0] and grid[j + 1][i][0] is grid[j + 1][i + 1][0]):
                    continue
                uniq = []
                for v in verts:
                    if v not in uniq:
                        uniq.append(v)
                f = bm.faces.new(uniq)
                for loop in f.loops:
                    for (jj, ii) in quad:
                        if grid[jj][ii][0] is loop.vert:
                            loop[uvl].uv = (jj / cols, 1 - grid[jj][ii][1])      # v de Blender hacia arriba; glTF lo invierte
                            break
        return bm

    import bmesh
    out["hair_long"] = bm_to_layer(bpy, hair_shell("hair_long", "larga", larga, 64, 9, 7), body, arm, "hair_long", mats["hair"])
    out["hair_short"] = bm_to_layer(bpy, hair_shell("hair_short", "corta", corta, 56, 10, 0), body, arm, "hair_short", mats["hair"])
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
    # Ajustes para otros cuerpos (ruta B): arm_k escala los giros de los brazos hacia el cuerpo (1.0 = brazos abiertos ~31 grados,
    # como el esqueleto de la ruta A) y sit_drop es cuanto baja la cadera al sentarse (metros).
    arm_k = ctx.get("arm_k", 1.0)
    sit_drop = ctx.get("sit_drop", 0.38)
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
            turn(side + "Arm", {"y": sign * (31 + 1.0 * breath) * arm_k, "x": 4.0}, f)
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
            turn(side + "Arm", {"y": sign * 28 * arm_k, "x": 20 * math.sin(ph)}, f)     # el brazo va contrario a su pierna
            turn(side + "ForeArm", {"x": -18 - 10 * (1 + math.sin(ph + math.pi)) / 2}, f)
        side_pair(legs, f)

    def sit(f):
        t = 2 * math.pi * f / ANIM_FRAMES["sit"]
        breath = math.sin(t)
        move("Hips", -sit_drop, 0.0, f)                         # la cadera baja a la altura del asiento
        turn("Hips", {"x": 0.0}, f)
        turn("Spine", {"x": 0.0}, f)
        turn("Spine1", {"x": -1.0 * breath}, f)
        turn("Spine2", {"x": -1.5 * breath}, f)
        turn("Head", {"x": 1.0 * breath}, f)

        def limbs(side, sign, f):
            turn(side + "UpLeg", {"x": -85.0, "y": sign * 4}, f)      # muslo casi horizontal hacia adelante
            turn(side + "Leg", {"x": 85.0}, f)                        # pantorrilla vertical
            turn(side + "Foot", {"x": 0.0}, f)
            turn(side + "Arm", {"y": sign * 40 * arm_k, "x": -15.0}, f)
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
