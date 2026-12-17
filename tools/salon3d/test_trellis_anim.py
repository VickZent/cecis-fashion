"""Pruebas de las animaciones de la clienta generada con IA (ruta B): pose, brazos, caminata y sentada medidos sobre la malla real.

Solo numpy: la malla de TRELLIS se pone en cada pose con trellis_fk (sin Blender) y se mide que los brazos no atraviesen el cuerpo,
que los pies toquen el piso, que la caminata se parezca a la de una persona y que el reposo no sea un maniqui simetrico.
"""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent / "blender"))
import trellis_anim as ta  # noqa: E402
import trellis_fk as fk  # noqa: E402
import trellis_joints as tj  # noqa: E402
import trellis_weights as tw  # noqa: E402
from test_trellis_rig import SOURCE, read_glb_mesh  # noqa: E402

H = ta.TARGET_H


@pytest.fixture(scope="module")
def rig():
    """La malla como la deja rig_trellis (soldada, normalizada y con los triangulos mano-cadera cortados) y los clips ya horneados."""
    V, T = read_glb_mesh(SOURCE)
    inv, Tw = tw.weld(V, T)
    Wv = np.zeros((inv.max() + 1, 3))
    Wv[inv] = V
    P, _z0, _h = tw.normalize(Wv)
    _w, _b, grp0, names = tw.skin_weights(P, Tw)
    Tc = Tw[~tw.arm_body_bridges(P, Tw, grp0, names)]
    W, bones, grp, names = tw.skin_weights(P, Tc)
    used = np.zeros(len(P), bool)
    used[np.unique(Tc)] = True
    in_arm = {s: (grp == names.index("arm" + s)) & used & (P[:, 2] < 0.60) for s in "LR"}   # antebrazo y mano, no la manga
    body = np.isin(grp, [names.index(n) for n in ("torso", "legL", "legR")]) & used
    return {"P": P, "W": W, "Tc": Tc, "arm": in_arm, "body": body, "clips": ta.bake(P, W)}


def posed(rig, clip, frame):
    return fk.skin(rig["P"], rig["W"], rig["clips"][clip][frame], H)


def sample_frames(rig, clip, n=8):
    total = len(rig["clips"][clip]) - 1
    return sorted({int(round(i * total / n)) for i in range(n)})


def penetration(rig, clip, frame):
    return fk.arm_penetration(posed(rig, clip, frame), rig["Tc"], rig["body"], ((rig["arm"]["L"], 1.0), (rig["arm"]["R"], -1.0)), H)[0:2]


def foot_vertices(rig, side):
    cols = [list(tj.BONES).index(f"{side}{b}") for b in ("Foot", "ToeBase")]
    return rig["W"][:, cols].sum(1) > 0.5


def test_clips_have_the_names_and_lengths_the_viewer_expects(rig):
    assert set(rig["clips"]) == {"idle", "walk", "sit"}
    for name, poses in rig["clips"].items():
        assert len(poses) == ta.FRAMES[name] + 1, name


@pytest.mark.parametrize("clip", ["idle", "walk", "sit"])
def test_every_clip_loops_without_a_jump(rig, clip):
    poses = rig["clips"][clip]
    first, last = fk.skin(rig["P"], rig["W"], poses[0], H), fk.skin(rig["P"], rig["W"], poses[-1], H)
    assert np.abs(first - last).max() * H < 0.001                      # el ultimo cuadro es el primero: el bucle no da tirones
    prev = fk.skin(rig["P"], rig["W"], poses[0], H)
    worst = 0.0
    for p in poses[1:]:
        cur = fk.skin(rig["P"], rig["W"], p, H)
        worst = max(worst, np.abs(cur - prev).max() * H)
        prev = cur
    assert worst < 0.09, worst                                         # ningun vertice salta mas de 9 cm entre dos cuadros


@pytest.mark.parametrize("clip", ["idle", "walk", "sit"])
def test_arms_do_not_go_through_the_body(rig, clip):
    """Antes el reposo giraba los brazos hacia el cuerpo el mismo angulo que ya traian y las manos quedaban 4 a 6 cm dentro de los muslos."""
    for f in sample_frames(rig, clip):
        inside, depth_mm = penetration(rig, clip, f)
        assert depth_mm <= 3.0, (clip, f, inside, depth_mm)


def test_penetration_measure_sees_an_arm_pushed_into_the_body(rig):
    """La medida misma: en reposo no hay nada adentro, y con los brazos girados 8 grados hacia el cuerpo (como hacia el reposo antiguo) si."""
    at_rest = {"rot": {}, "move": {}}
    pushed = {"rot": {"LeftArm": {"y": 8.0}, "RightArm": {"y": -8.0}}, "move": {}}
    args = (rig["Tc"], rig["body"], ((rig["arm"]["L"], 1.0), (rig["arm"]["R"], -1.0)), H)
    assert fk.arm_penetration(fk.skin(rig["P"], rig["W"], at_rest, H), *args)[0] == 0
    inside, depth_mm = fk.arm_penetration(fk.skin(rig["P"], rig["W"], pushed, H), *args)
    assert inside > 50 and depth_mm > 20, (inside, depth_mm)


def test_idle_is_a_relaxed_pose_not_a_symmetric_mannequin(rig):
    """Peso en una pierna, cadera y hombros inclinados al reves, codos distintos: el cuerpo de frente no es un espejo de si mismo."""
    for f in sample_frames(rig, "idle", 4):
        pose = rig["clips"]["idle"][f]["rot"]
        assert abs(pose["Hips"].get("y", 0)) >= 1.5, f                                              # cadera inclinada
        assert abs(pose["LeftForeArm"]["x"] - pose["RightForeArm"]["x"]) >= 4.0, f                  # codos distintos
        assert abs(pose["LeftLeg"].get("x", 0) - pose["RightLeg"].get("x", 0)) >= 3.0, f            # una rodilla mas doblada
    Q = posed(rig, "idle", 0)
    mirror = Q * np.array([-1.0, 1.0, 1.0])
    from scipy.spatial import cKDTree
    d = cKDTree(Q).query(mirror)[0]
    assert d.mean() * H * 1000 >= 2.0, d.mean() * H * 1000                                         # el espejo no coincide


def test_idle_keeps_both_feet_on_the_floor(rig):
    for f in sample_frames(rig, "idle", 6):
        Q = posed(rig, "idle", f)
        for side in ("Left", "Right"):
            low = Q[foot_vertices(rig, side), 2].min() * H
            assert -0.012 <= low <= 0.025, (f, side, low)


def test_walk_feet_touch_the_floor_and_the_swing_foot_lifts(rig):
    lows = {"Left": [], "Right": []}
    for f in range(len(rig["clips"]["walk"])):
        Q = posed(rig, "walk", f)
        for side in lows:
            lows[side].append(Q[foot_vertices(rig, side), 2].min() * H)
    for side, v in lows.items():
        v = np.array(v)
        assert v.min() >= -0.012, (side, v.min())                    # el pie no se hunde en el piso
        assert v.min() <= 0.012, (side, v.min())                     # y llega a apoyarse
        assert v.max() >= 0.07, (side, v.max())                      # al balancearse se levanta 7 cm o mas (rodilla que se dobla)


def test_walk_swings_arms_against_legs_and_bends_the_elbows(rig):
    def joint_y(f, name):
        return (fk.bone_matrices(rig["clips"]["walk"][f], H)[name] @ np.r_[tj.BONES[name][0], 1.0])[1]
    n = len(rig["clips"]["walk"]) - 1
    hand = [joint_y(f, "LeftHand") for f in range(n)]
    foot = [joint_y(f, "LeftFoot") for f in range(n)]
    assert np.corrcoef(hand, foot)[0, 1] < -0.6                      # el brazo va contrario a su pierna
    assert (max(foot) - min(foot)) * H >= 0.25                      # paso de unos 25 cm o mas de balanceo de cada pie
    knees = [rig["clips"]["walk"][f]["rot"]["LeftLeg"]["x"] for f in range(n)]
    assert 45 <= max(knees) <= 75                                    # la rodilla se dobla al balancear la pierna
    elbows = [rig["clips"]["walk"][f]["rot"]["LeftForeArm"]["x"] for f in range(n)]
    assert max(elbows) - min(elbows) >= 15                           # el codo se abre y se cierra con el balanceo


def test_walk_pelvis_rotates_and_bobs_like_a_person(rig):
    n = len(rig["clips"]["walk"]) - 1
    yaw = [rig["clips"]["walk"][f]["rot"]["Hips"]["z"] for f in range(n)]
    shoulders = [rig["clips"]["walk"][f]["rot"]["Spine2"]["z"] for f in range(n)]
    assert np.corrcoef(yaw, shoulders)[0, 1] < -0.9                  # los hombros giran al reves de la cadera
    z = [rig["clips"]["walk"][f]["move"]["Hips"][2] for f in range(n)]
    assert 0.01 <= max(z) - min(z) <= 0.07                           # la cadera sube y baja unos centimetros
    x = [rig["clips"]["walk"][f]["move"]["Hips"][0] for f in range(n)]
    assert 0.02 <= max(x) - min(x) <= 0.09                           # y se desplaza de lado sobre el pie de apoyo


def test_sit_puts_the_hips_on_the_seat_the_feet_down_and_the_hands_on_the_thighs(rig):
    Q = posed(rig, "sit", 0)
    hips = (fk.bone_matrices(rig["clips"]["sit"][0], H)["Hips"] @ np.r_[tj.BONES["Hips"][0], 1.0])[2] * H
    assert abs(hips - ta.SIT_HIPS_Z) <= 0.02, hips
    for side in ("Left", "Right"):
        low = Q[foot_vertices(rig, side), 2].min() * H
        assert -0.01 <= low <= 0.02, (side, low)
    from scipy.spatial import cKDTree
    legs = np.where(rig["body"] & (rig["P"][:, 2] < 0.5))[0]
    tree = cKDTree(Q[legs])
    for s in "LR":
        hand = np.where(rig["arm"][s] & (rig["P"][:, 2] < 0.50))[0]
        gap = tree.query(Q[hand])[0].min() * H
        assert gap <= 0.025, (s, gap)                                # las manos descansan sobre los muslos, no en el aire
