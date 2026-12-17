"""Pruebas de la capa de cara nitida (ruta B): se proyecta un primer plano sobre la cabeza de TRELLIS. Solo numpy."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent / "blender"))
import trellis_face as tf  # noqa: E402
import trellis_weights as tw  # noqa: E402
from test_trellis_rig import SOURCE, read_glb_mesh  # noqa: E402


@pytest.fixture(scope="module")
def head():
    V, T = read_glb_mesh(SOURCE)
    inv, Tw = tw.weld(V, T)
    Wv = np.zeros((inv.max() + 1, 3))
    Wv[inv] = V
    P, _z0, _H = tw.normalize(Wv)
    vn = tf.vertex_normals(P, Tw)
    return {"P": P, "Tw": Tw, "vn": vn, "tris": tf.overlay_triangles(P, Tw, vn), "alpha": tf.overlay_alpha(P, vn)}


def test_affine_puts_each_landmark_on_its_pixel():
    mesh = np.array([[-0.024, 0.925], [0.022, 0.925], [0.0, 0.8826], [0.0, 0.8574]])
    A_true = np.array([[9.0, 0.0, 0.52], [0.0, 9.0, -7.9]])      # u = 9 x + 0.52 ; v = 9 zr - 7.9
    img = mesh @ A_true[:, :2].T + A_true[:, 2]
    A = tf.fit_affine(mesh, img)
    assert A.shape == (2, 3)
    assert np.allclose(tf.apply_affine(A, mesh), img, atol=1e-9)


def test_affine_with_noisy_landmarks_stays_close_in_the_middle():
    rng = np.random.default_rng(1)
    mesh = np.array([[-0.024, 0.925], [0.022, 0.925], [0.0, 0.8826], [0.0, 0.8574], [0.0, 0.8395]])
    A_true = np.array([[9.0, 0.0, 0.52], [0.0, -9.0, 8.3]])
    img = mesh @ A_true[:, :2].T + A_true[:, 2] + rng.normal(0, 0.002, (5, 2))
    A = tf.fit_affine(mesh, img)
    assert np.abs(tf.apply_affine(A, mesh) - img).max() < 0.01


def test_only_front_facing_triangles_of_the_head_and_neck_get_the_overlay(head):
    P, Tw, vn, tris = head["P"], head["Tw"], head["vn"], head["tris"]
    assert 150 < tris.sum() < 1800, tris.sum()                    # unos cientos: ligero
    cen = P[Tw[tris]].mean(1)
    assert cen[:, 2].min() > 0.80 and cen[:, 2].max() < 1.0       # cabeza, cuello y collar; nada del torso ni la cabellera de arriba
    assert np.abs(cen[:, 0]).max() < 0.075                        # nada de los hombros
    n = vn[Tw[tris]].mean(1)
    assert n[:, 1].max() < -0.2                                   # el frente mira a -y


def test_the_overlay_is_solid_on_the_face_and_vanishes_toward_the_hair(head):
    P, alpha = head["P"], head["alpha"]
    assert alpha.shape == (len(P),) and alpha.min() >= 0 and alpha.max() <= 1
    front = np.where(P[:, 1] < 0)[0]                              # la cara de enfrente, no la nuca
    for x, zr in ((0.0, 0.925), (-0.024, 0.925), (0.022, 0.925), (0.0, 0.8826), (0.0, 0.868)):   # entrecejo, ojos, boca, barbilla
        near = front[np.argmin((P[front, 0] - x) ** 2 + (P[front, 2] - zr) ** 2)]
        assert alpha[near] > 0.95, (x, zr, alpha[near])
    side = (np.abs(P[:, 0]) > 0.062) & (P[:, 2] > 0.86) & (P[:, 2] < 0.98)
    assert alpha[side].max() < 0.05                               # la cabellera de los lados queda como esta
    top = P[:, 2] > 0.975
    assert alpha[top].max() < 0.05                                # y la raya del cabello tambien


def test_the_choker_is_inside_the_overlay(head):
    P, alpha = head["P"], head["alpha"]
    band = (np.abs(P[:, 0]) < 0.03) & (P[:, 2] > 0.838) & (P[:, 2] < 0.852) & (head["vn"][:, 1] < -0.6)
    assert band.sum() > 10 and alpha[band].min() > 0.95           # el collar con su dije es lo que mas se veia pixelado


def test_uvs_cover_the_face_inside_the_photo(head):
    A = tf.fit_affine(np.array([[-0.024, 0.925], [0.022, 0.925], [0.0, 0.8826], [0.0, 0.8574]]),
                      np.array([[0.36, 0.60], [0.64, 0.60], [0.50, 0.40], [0.50, 0.27]]))
    uv = tf.apply_affine(A, head["P"][:, [0, 2]])
    used = np.unique(head["Tw"][head["tris"]])
    inside = uv[used]
    keep = head["alpha"][used] > 0.05
    assert inside[keep].min() > 0.0 and inside[keep].max() < 1.0  # lo visible cae dentro de la foto


def test_the_pendant_is_covered_but_the_shirt_is_left_alone(head):
    P, alpha, vn = head["P"], head["alpha"], head["vn"]
    front = np.where((P[:, 1] < 0) & (vn[:, 1] < -0.6))[0]
    pend = front[(np.abs(P[front, 0]) < 0.006) & (P[front, 2] > 0.820) & (P[front, 2] < 0.832)]
    assert len(pend) >= 2 and alpha[pend].min() > 0.95            # el dije cuelga bajo el collar
    shirt = front[(np.abs(P[front, 0]) < 0.03) & (P[front, 2] < 0.806)]
    assert len(shirt) > 10 and alpha[shirt].max() < 0.05          # la piel de la foto no se pinta sobre la camiseta


def test_landmarks_follow_the_crop_into_unit_coordinates():
    px = {"eye_r": (418, 390), "eye_l": (606, 390), "mouth": (512, 566), "chin": (512, 667)}
    uv = tf.crop_landmarks(px, box=(256, 0, 768, 1024))             # recorte de 512 x 1024 desde la esquina (256, 0)
    assert uv["eye_r"] == pytest.approx((162 / 512, 1 - 390 / 1024))   # v crece hacia arriba
    assert uv["chin"] == pytest.approx((256 / 512, 1 - 667 / 1024))
    assert set(uv) == set(tf.MESH_LANDMARKS)


def test_prepared_photo_is_the_crop_with_the_skin_tone_adjusted():
    photo = np.zeros((1024, 1024, 3), np.uint8)
    photo[100:200, 300:400] = (240, 200, 180)
    out = tf.prepare_photo(photo, box=(256, 0, 768, 1024), gain=(0.9, 0.95, 1.0))
    assert out.shape == (1024, 512, 3) and out.dtype == np.uint8
    assert tuple(out[150, 94]) == (216, 190, 180)                   # (300, 100) cae en (44, 100): multiplicado por la ganancia
    assert out[:, :40].max() == 0                                   # lo demas queda igual
    assert tf.prepare_photo(np.full((1024, 1024, 3), 255, np.uint8), (256, 0, 768, 1024), (1.2, 1.0, 1.0)).max() == 255   # sin desbordar


def test_neck_ramp_darkens_only_from_the_neck_down():
    photo = np.full((1024, 1024, 3), 200, np.uint8)
    out = tf.prepare_photo(photo, (256, 0, 768, 1024), (1.0, 1.0, 1.0), ramp={"y": (700, 780), "gain": (0.8, 0.9, 1.0)})
    assert tuple(out[650, 10]) == (200, 200, 200)                   # la cara no cambia
    assert tuple(out[900, 10]) == (160, 180, 200)                   # el cuello y el pecho si
    mid = out[740, 10]
    assert 160 < mid[0] < 200 and mid[0] == out[740, 400][0]        # y la transicion es suave y pareja a lo ancho
