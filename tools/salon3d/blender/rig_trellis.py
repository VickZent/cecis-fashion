"""Ruta B: rigea la clienta generada con IA (TRELLIS) con el esqueleto de Mixamo reducido, le da las animaciones idle, walk y
sit (las mismas de la ruta A) y exporta un .glb ligero.

Uso (desde tools/salon3d):
  python blender/rig_trellis.py -- --src assets/source/clienta1_trellis_source.glb --out assets/c1_trellis.glb [--preview prefijo]

Con --face y --face-landmarks la cara, el cuello y el pecho de arriba llevan una textura propia (trellis_head): el primer plano nitido
de la foto se mezcla punto por punto con la textura del cuerpo y se hornea en una imagen, sin capas encima. Con --choker-z (altura del
collar en el modelo normalizado) se limpia el collar pintado de la foto y se ponen el collar de cuero y el dije como piezas 3D que
siguen el cuello (un objeto aparte, con el mismo esqueleto).

La ropa (blusa, pantalon, tenis) se separa del cuerpo (trellis_clothes): cada prenda es un objeto con su material, con grosor y con el
cuerpo de piel debajo, para poder cambiarla.

Pasos: corta los triangulos que unen la mano con la cadera, calcula los pesos (trellis_weights), arma el esqueleto
(trellis_joints), pone normales suaves (el .glb de TRELLIS no trae normales), baja la textura a 1024 y exporta con Draco.
"""
import argparse
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import trellis_anim as ta  # noqa: E402
import trellis_clothes as tc  # noqa: E402
import trellis_face as tf  # noqa: E402
import trellis_fk as fk  # noqa: E402
import trellis_head as th  # noqa: E402
import trellis_joints as tj  # noqa: E402
import trellis_weights as tw  # noqa: E402

TARGET_H = ta.TARGET_H    # mismo alto que la ruta A, para que la silla y la camara sirvan igual
TEXTURE = 1024
BODY_ROUGHNESS = 0.85
CLOTH_ROUGHNESS = {tc.TOP: 0.92, tc.PANTS: 0.9, tc.SHOES: 0.65}   # algodon, mezclilla y goma: ninguna brilla como la piel de plastico
CLOTH_MATERIAL = {tc.TOP: "top", tc.PANTS: "bottom", tc.SHOES: "shoes"}     # los mismos nombres que la ruta A: el visor cambia sus colores
CHOKER_ROUGHNESS, CHOKER_METALLIC = 0.4, 0.35   # cuero negro con algo de brillo; el dije (color plateado por vertice) refleja un poco del entorno


def arrays(me):
    n = len(me.vertices)
    V = np.empty(n * 3)
    me.vertices.foreach_get("co", V)
    V = V.reshape(-1, 3)
    me.calc_loop_triangles()
    T = np.array([tuple(t.vertices) for t in me.loop_triangles], int)
    inv, Tw = tw.weld(V, T)
    Wv = np.zeros((inv.max() + 1, 3))
    Wv[inv] = V
    P, z0, H = tw.normalize(Wv)
    return V, T, inv, len(Wv), P, Tw, z0, H


def main(argv):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--face", help="JPEG del primer plano de la cara (se proyecta de frente sobre la cabeza)")
    ap.add_argument("--face-landmarks", help="JSON con los puntos del primer plano en la foto (u, v de 0 a 1, v hacia arriba): " + ", ".join(tf.MESH_LANDMARKS))
    ap.add_argument("--choker-z", type=float, help="altura (modelo normalizado, 0 = suelo, 1 = coronilla) del collar de la foto: se limpia de la foto y se hace en 3D, con su dije")
    ap.add_argument("--preview", help="prefijo de las capturas de las poses (idle, walk, sit)")
    args = ap.parse_args(argv)

    import bpy
    import bmesh  # noqa: E402  (despues de bpy)
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(args.src))
    obj = [o for o in bpy.data.objects if o.type == "MESH"][0]
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = world
    for o in list(bpy.data.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o)
    me = obj.data
    # glTF toma metallicFactor = 1 cuando falta, y TRELLIS no lo trae: sin esto la piel y la ropa salen grises. Se fija mate.
    for mat in me.materials:
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Roughness"].default_value = BODY_ROUGHNESS

    # 1) la mano casi toca la cadera y la malla las fusiona: se cortan los triangulos que unen brazo y cuerpo
    V, T, inv, nw, P, Tw, z0, H = arrays(me)
    _, _, grp, names = tw.skin_weights(P, Tw)
    cut = tw.arm_body_bridges(P, Tw, grp, names)
    print("triangulos que unen brazo y cuerpo (se cortan):", int(cut.sum()))
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    doomed = {me.loop_triangles[i].polygon_index for i in np.where(cut)[0]}
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in doomed], context="FACES_ONLY")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.update()

    # 2) pesos sobre la malla ya cortada
    V, T, inv, nw, P, Tw, z0, H = arrays(me)
    W, bones, grp, names = tw.skin_weights(P, Tw)
    S = TARGET_H / H

    # malla a su tamano final (pies en z = 0) y normales suaves sobre la malla soldada (sin esto sale facetado y con costuras de UV)
    Vf = np.c_[V[:, 0] * S, V[:, 1] * S, (V[:, 2] - z0) * S]
    me.vertices.foreach_set("co", Vf.ravel())
    me.update()
    fn = np.cross(Vf[T[:, 1]] - Vf[T[:, 0]], Vf[T[:, 2]] - Vf[T[:, 0]])
    vn = np.zeros((nw, 3))
    for k in range(3):
        np.add.at(vn, Tw[:, k], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices([tuple(v) for v in vn[inv]])

    # esqueleto
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")

    def to_world(c):
        return Vector((c[0] * S, c[1] * S, c[2] * TARGET_H))

    for name, (head, tail, _parent) in tj.BONES.items():
        eb = arm_data.edit_bones.new(tj.PREFIX + name)
        eb.head, eb.tail = to_world(head), to_world(tail)
    for name, (_head, _tail, parent) in tj.BONES.items():
        if parent:
            arm_data.edit_bones[tj.PREFIX + name].parent = arm_data.edit_bones[tj.PREFIX + parent]
    bpy.ops.object.mode_set(mode="OBJECT")

    Wv = W[inv]                                        # pesos por vertice original
    for j, bone in enumerate(bones):
        vg = obj.vertex_groups.new(name=tj.PREFIX + bone)
        for i in np.where(Wv[:, j] > 0)[0]:
            vg.add([int(i)], float(Wv[i, j]), "REPLACE")
    obj.parent = arm
    obj.modifiers.new("Armature", "ARMATURE").object = arm

    labels, corner2, fixed = classify_clothes(bpy, obj, P, Tw, grp, names)      # con las UV originales: la cabeza cambia las suyas despues
    if args.face:
        integrate_head(bpy, arm, obj, args, P, Tw, W, [S, S, TARGET_H])
    split_clothes(bpy, bmesh, arm, obj, P, Tw, W, inv, labels, grp, names, [S, S, TARGET_H], corner2, fixed)

    # animaciones propias de esta clienta (trellis_anim): se miden sobre su malla y aqui solo se pasan a acciones de Blender
    bake_animations(bpy, arm, ta.bake(P, W))

    for img in bpy.data.images:
        if img.size[0] > TEXTURE:
            img.scale(TEXTURE, TEXTURE)
    bpy.ops.object.select_all(action="DESELECT")
    for o in bpy.context.scene.objects:
        o.select_set(True)
    out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out, export_format="GLB", use_selection=True, export_apply=False, export_skins=True,
        export_animations=True, export_animation_mode="NLA_TRACKS", export_yup=True,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
        export_image_format="JPEG", export_jpeg_quality=85,
        export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True,
    )
    print("OK", out, os.path.getsize(out))
    if args.preview:
        preview(bpy, arm, args.preview)


def bake_animations(bpy, arm, clips):
    """Pasa los clips de trellis_anim (una pose por cuadro) a acciones de Blender, una pista de NLA por clip."""
    from mathutils import Matrix, Vector
    bpy.context.scene.render.fps = ta.FPS                   # sin esto el exportador usa 24 fps y los clips salen 25% mas lentos
    arm.animation_data_create()
    bones = {b.name.replace(tj.PREFIX, ""): arm.pose.bones[b.name] for b in arm.data.bones}
    rest3 = {n: b.bone.matrix_local.to_3x3() for n, b in bones.items()}
    for b in bones.values():
        b.rotation_mode = "QUATERNION"
    for name, poses in clips.items():
        act = bpy.data.actions.new(name)
        arm.animation_data.action = act
        prev = {}
        for f, pose in enumerate(poses):
            for bn, b in bones.items():
                m = rest3[bn]
                q = (m.inverted() @ Matrix(fk.rotation(pose["rot"].get(bn, {})).tolist()) @ m).to_quaternion()
                if bn in prev and q.dot(prev[bn]) < 0:       # el mismo giro como -q: se queda del lado de la clave anterior para no girar por el camino largo
                    q.negate()
                prev[bn] = q
                b.rotation_quaternion = q
                b.keyframe_insert("rotation_quaternion", frame=f)
            bones["Hips"].location = rest3["Hips"].inverted() @ Vector(pose["move"]["Hips"])
            bones["Hips"].keyframe_insert("location", frame=f)
        arm.animation_data.action = None
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        track.strips.new(name, 0, act)
    for b in bones.values():                                 # el esqueleto se exporta en su pose de reposo
        b.rotation_quaternion = (1, 0, 0, 0)
        b.location = (0, 0, 0)


def image_pixels(img):
    """Pixeles RGB uint8 de una imagen de Blender, con la fila 0 arriba."""
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    return np.rint(px.reshape(h, w, 4)[::-1, :, :3] * 255).astype(np.uint8)


def principled_material(bpy, name, image=None, roughness=BODY_ROUGHNESS, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)      # blanco: el color de cada pieza sale del vertice (el collar y el dije)
    if image is not None:
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = image
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def body_atlas(me):
    """La imagen de la textura del cuerpo (la de TRELLIS) y sus pixeles RGB."""
    img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
    return img, image_pixels(img)


def loop_uvs(me):
    """UV por esquina de cada triangulo (m, 3, 2), en el orden de los triangulos de la malla."""
    uvl = me.uv_layers.active.data
    return np.array([[tuple(uvl[l].uv) for l in lt.loops] for lt in me.loop_triangles], float)


def classify_clothes(bpy, obj, P, Tw, grp, names):
    me = obj.data
    assert len(me.loop_triangles) == len(Tw)
    _img, atlas = body_atlas(me)
    corner = loop_uvs(me)
    labels = tc.classify(P, Tw, corner, atlas, grp, names)
    print("ropa:", {n: int((labels == i).sum()) for i, n in enumerate(tc.CLASSES)}, "triangulos")
    corner2, fixed = tc.repair_dark(P, Tw, corner, atlas, labels, grp, names)
    print("manchas oscuras del atlas corregidas:", int(fixed.sum()), "triangulos")
    return labels, corner2, fixed


def set_smooth_normals(me):
    """Normales suaves sobre la malla soldada (sin costuras de UV) para una pieza ya terminada, en su tamano final."""
    n = len(me.vertices)
    V = np.empty(n * 3)
    me.vertices.foreach_get("co", V)
    V = V.reshape(-1, 3)
    me.calc_loop_triangles()
    T = np.array([tuple(t.vertices) for t in me.loop_triangles], int)
    inv, Tw = tw.weld(V, T)
    Wv = np.zeros((inv.max() + 1, 3))
    Wv[inv] = V
    vn = tf.vertex_normals(Wv, Tw)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices([tuple(v) for v in vn[inv]])
    me.update()


def split_clothes(bpy, bmesh, arm, obj, P, Tw, W, inv, labels, grp, names, scale, corner2, fixed):
    """Saca la blusa, el pantalon y los tenis como objetos propios (mismo esqueleto) con grosor, y deja en `obj` el cuerpo
    (piel, cara, cabello) con el cuerpo base que queda debajo de la ropa. P, Tw, W: malla soldada, normalizada, con sus pesos."""
    sc = np.array(scale)
    me = obj.data
    img, atlas = body_atlas(me)
    corner = loop_uvs(me)
    nb = len(me.polygons)
    assert nb == len(labels)
    uvl = me.uv_layers.active.data
    for i in np.where(fixed)[0]:                          # las manchas del atlas toman la UV corregida (tela vecina o tono de piel)
        for l, uv in zip(me.polygons[i].loop_indices, corner2[i]):
            uvl[l].uv = tuple(uv)
    for cls in (tc.TOP, tc.PANTS, tc.SHOES):
        name = CLOTH_MATERIAL[cls]
        Q = tc.shell_positions(P, Tw, labels == cls, tc.THICKNESS[cls]) * sc
        piece = obj.copy()
        piece.data = me.copy()
        piece.name = piece.data.name = name
        bpy.context.scene.collection.objects.link(piece)
        bm = bmesh.new()
        bm.from_mesh(piece.data)
        src = bm.verts.layers.int.new("src")
        for v in bm.verts:
            v[src] = v.index
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[f for i, f in enumerate(bm.faces) if labels[i] != cls], context="FACES")
        for v in bm.verts:
            v.co = Q[inv[v[src]]]
        bm.to_mesh(piece.data)
        bm.free()
        piece.data.materials.clear()
        piece.data.materials.append(principled_material(bpy, name, img, CLOTH_ROUGHNESS[cls]))
        set_smooth_normals(piece.data)
        print("prenda", name, len(piece.data.polygons), "triangulos")

    # el cuerpo: se quitan las prendas y se agrega el cuerpo base (superficie hundida, de color piel) que las rellena por debajo
    inner = tc.inner_body(P, Tw, W, labels)
    u, v = tc.skin_uv(corner, atlas, labels, grp, names, Tw, P)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for i, f in enumerate(bm.faces) if labels[i] != tc.BODY], context="FACES")
    deform = bm.verts.layers.deform.verify()
    uv_layer = bm.loops.layers.uv.active
    groups = [obj.vertex_groups[tj.PREFIX + b].index for b in tj.BONES]
    new_verts = []
    for p, w in zip(inner["P"] * sc, inner["W"]):
        bv = bm.verts.new(tuple(p))
        for gi, wi in zip(groups, w):
            if wi > 1e-4:
                bv[deform][gi] = float(wi)
        new_verts.append(bv)
    bm.verts.ensure_lookup_table()
    for t in inner["T"]:
        f = bm.faces.new([new_verts[i] for i in t])
        f.material_index = 0
        f.smooth = True
        for loop in f.loops:
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()
    obj.name = me.name = "body"
    set_smooth_normals(me)
    print("cuerpo:", len(me.polygons), "triangulos (con", len(inner["T"]), "del cuerpo base bajo la ropa)")


def integrate_head(bpy, arm, obj, args, P, Tw, W, scale):
    """La cara sale de una textura horneada (trellis_head) puesta en los mismos triangulos del cuerpo, y el collar con su dije son otro objeto.

    P, Tw, W: malla soldada y normalizada con sus pesos (no cambian). Los triangulos de la cara cambian de material y de UV (proyeccion de frente)."""
    me = obj.data
    with open(args.face_landmarks, encoding="utf-8") as f:
        img_pts = json.load(f)
    A = tf.fit_affine([tf.MESH_LANDMARKS[k] for k in tf.MESH_LANDMARKS], [img_pts[k] for k in tf.MESH_LANDMARKS])
    vn = tf.vertex_normals(P, Tw)
    sel = tf.overlay_triangles(P, Tw, vn)
    ltris = me.loop_triangles
    assert len(ltris) == len(Tw)
    uvl = me.uv_layers.active.data
    corner = np.array([[tuple(uvl[l].uv) for l in lt.loops] for lt in ltris], float)
    body_img = next(n.image for n in me.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
    atlas = image_pixels(body_img)

    photo_img = bpy.data.images.load(os.path.abspath(args.face))
    photo = image_pixels(photo_img)
    if args.choker_z is not None:
        photo = th.remove_choker(photo)
    tex = th.bake_head_texture(P, vn, Tw, sel, corner, atlas, photo, A)
    h, w = tex.shape[:2]
    head_img = bpy.data.images.new("head", w, h, alpha=False)
    head_img.colorspace_settings.name = "sRGB"
    head_img.pixels.foreach_set(np.concatenate([tex[::-1] / 255.0, np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    head_img.update()
    head_img.pack()
    me.materials.append(principled_material(bpy, "head", head_img))
    slot = len(me.materials) - 1
    uv = tf.apply_affine(A, P[:, [0, 2]])
    for i in np.flatnonzero(sel):
        lt = ltris[i]
        me.polygons[lt.polygon_index].material_index = slot
        for k in range(3):
            uvl[lt.loops[k]].uv = tuple(uv[Tw[i, k]])
    me.update()
    print("cabeza horneada:", int(sel.sum()), "triangulos con textura propia de", w, "x", h)

    if args.choker_z is not None:
        add_choker(bpy, arm, P, Tw, W, scale, args.choker_z)


def add_choker(bpy, arm, P, Tw, W, scale, z):
    """Collar de cuero y dije de media luna como un objeto aparte (un solo material: el color sale del vertice), con los pesos del cuello."""
    cx, cy, r = th.fit_neck_circle(P, Tw, z)
    parts = [th.choker_band(cx, cy, r, z), th.pendant(P, Tw, cx, cy, r, z)]
    V = np.vstack([p[0] for p in parts])
    base = np.cumsum([0] + [len(p[0]) for p in parts])
    T = np.vstack([p[1] + o for p, o in zip(parts, base)])
    N = np.vstack([p[2] for p in parts])
    C = np.vstack([p[3] for p in parts])
    print("collar: circulo del cuello c=(%.4f, %.4f) r=%.4f, %d triangulos" % (cx, cy, r, len(T)))
    me = bpy.data.meshes.new("choker")
    me.from_pydata((V * np.array(scale)).tolist(), [], T.tolist())
    me.update()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices([tuple(n) for n in N])
    col = me.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    col.data.foreach_set("color", np.c_[C, np.ones(len(C))].ravel())
    obj = bpy.data.objects.new("choker", me)
    bpy.context.scene.collection.objects.link(obj)
    Wc = th.nearest_weights(V, P, W)
    for j, bone in enumerate(tj.BONES):
        vg = obj.vertex_groups.new(name=tj.PREFIX + bone)
        for k in np.where(Wc[:, j] > 1e-4)[0]:
            vg.add([int(k)], float(Wc[k, j]), "REPLACE")
    obj.parent = arm
    obj.modifiers.new("Armature", "ARMATURE").object = arm
    me.materials.append(principled_material(bpy, "choker", None, CHOKER_ROUGHNESS, CHOKER_METALLIC))


def preview(bpy, arm, prefix):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "FLAT"
    sc.display.shading.color_type = "TEXTURE"
    sc.world = bpy.data.worlds.new("w")
    sc.world.color = (0.3, 0.3, 0.32)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2.2
    sc.render.resolution_x, sc.render.resolution_y = 700, 800
    tracks = {t.name: t for t in arm.animation_data.nla_tracks}
    for name, frames in (("idle", (30,)), ("walk", (8, 22)), ("sit", (30,))):
        for f in frames:
            for view in ("front", "side"):
                for k, t in tracks.items():
                    t.mute = k != name
                sc.frame_set(f)
                cam.location, cam.rotation_euler = ((0, -4, 0.95), (math.pi / 2, 0, 0)) if view == "front" else ((4, 0, 0.95), (math.pi / 2, 0, math.pi / 2))
                sc.render.filepath = f"{prefix}_{name}{f}_{view}.png"
                bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
