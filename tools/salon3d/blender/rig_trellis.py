"""Ruta B: rigea la clienta generada con IA (TRELLIS) con el esqueleto de Mixamo reducido, le da las animaciones idle, walk y
sit (las mismas de la ruta A) y exporta un .glb ligero.

Uso (desde tools/salon3d):
  python blender/rig_trellis.py -- --src assets/source/clienta1_trellis_source.glb --out assets/c1_trellis.glb [--preview prefijo]

Pasos: corta los triangulos que unen la mano con la cadera, calcula los pesos (trellis_weights), arma el esqueleto
(trellis_joints), pone normales suaves (el .glb de TRELLIS no trae normales), baja la textura a 1024 y exporta con Draco.
"""
import argparse
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_character as bc  # noqa: E402
import trellis_joints as tj  # noqa: E402
import trellis_weights as tw  # noqa: E402

TARGET_H = 1.666          # mismo alto que la ruta A, para que la silla y la camara sirvan igual
SIT_HIPS_Z = 0.50         # altura de la cadera sentada (m): piernas cortas, asi los pies quedan casi en el piso y la cadera sobre el asiento
TEXTURE = 1024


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
    W, bones, _grp, _names = tw.skin_weights(P, Tw)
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

    # animaciones: las de la ruta A, con los brazos del modelo (casi pegados al cuerpo) y la cadera mas baja al sentarse
    hips_z = tj.BONES["Hips"][0][2] * TARGET_H
    x_in, x_out = tj.BONES["LeftArm"][0][0], tj.BONES["LeftHand"][0][0]
    arm_deg = math.degrees(math.atan2(x_out - x_in, tj.BONES["LeftArm"][0][2] - tj.BONES["LeftHand"][0][2]))
    bc.build_animations(bpy, {"armature": arm, "arm_k": arm_deg / 31.0, "sit_drop": hips_z - SIT_HIPS_Z})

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
    )
    print("OK", out, os.path.getsize(out))
    if args.preview:
        preview(bpy, arm, args.preview)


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
