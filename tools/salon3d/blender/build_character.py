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
    return {"body": obj, "armature": arm, "face_uv": face_landmarks(V, VT, faces_by_group)}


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
        export_animations=False,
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
    if args.until != "body":
        sys.exit("la etapa '%s' todavia no esta implementada" % args.until)

    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ctx = build_body(bpy, args.mpfb_data, args.body_tris)
    out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    export_glb(bpy, out)
    uv_path = os.path.splitext(out)[0] + ".face_uv.json"
    with open(uv_path, "w", encoding="utf-8") as f:
        json.dump(ctx["face_uv"], f, indent=2)
    print("OK", out, uv_path)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
