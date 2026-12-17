import math
import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent / "blender"))
import body_shape as bs  # noqa: E402

DATA = os.environ.get("MPFB2_DATA", "/home/claude/work/blender/mpfb2/src/mpfb/data")


def test_each_control_gives_weights_that_add_up_to_one():
    for spec in ({}, {"gender": 1.0, "age": 0.1}, {"age": 0.9, "muscle": 0.8, "weight": 0.9}, {"age": 0.3, "weight": 0.1}):
        full = dict(bs.DEFAULT_SPEC, **spec)
        parts = bs.macro_parts(full)
        for name in ("gender", "age", "muscle", "weight", "cupsize", "firmness"):
            assert abs(sum(parts[name].values()) - 1) < 1e-9, (spec, name, parts[name])


def test_default_is_a_young_woman_and_never_touches_male_targets():
    w = bs.target_weights(bs.DEFAULT_SPEC)
    assert abs(w["macrodetails/caucasian-female-young.target.gz"] - 1 / 3) < 1e-9
    assert not [k for k in w if "/male-" in k or "-male-" in k.replace("female", "")], sorted(w)
    assert not [k for k in w if "baby" in k or "child" in k or "old" in k], sorted(w)


def test_gender_one_picks_male_targets_only():
    w = bs.target_weights(dict(bs.DEFAULT_SPEC, gender=1.0))
    assert [k for k in w if "female" in k] == []


def test_apply_targets_moves_only_listed_vertices_and_scales_by_weight():
    V = [(0.0, 0.0, 0.0), (1.0, 1.0, 1.0), (2.0, 2.0, 2.0)]
    out = bs.apply_targets(V, [(0.5, [(1, 2.0, 0.0, -2.0)]), (1.0, [(1, 0.0, 1.0, 0.0), (7, 9.0, 9.0, 9.0)])])
    assert out[0] == V[0] and out[2] == V[2]
    assert out[1] == pytest.approx((2.0, 2.0, 0.0))


def test_read_target_of_a_missing_file_is_empty(tmp_path):
    assert bs.read_target(str(tmp_path / "no.target.gz")) == []


@pytest.mark.skipif(not os.path.isdir(DATA), reason="sin los datos de MPFB2")
def test_default_shape_moves_real_vertices_by_a_sensible_amount():
    from build_character import read_obj  # noqa: E402
    V, _, _ = read_obj(os.path.join(DATA, "3dobjs", "base.obj"))
    out = bs.shape_vertices(V, DATA)
    moved = [i for i in range(len(V)) if max(abs(a - b) for a, b in zip(V[i], out[i])) > 1e-6]
    assert len(moved) > 5000
    biggest = max(max(abs(a - b) for a, b in zip(V[i], out[i])) for i in moved)
    assert 0.1 < biggest < 4.0, biggest      # decimetros: de 1 cm a 40 cm


def test_fit_height_scales_uniformly_so_the_body_keeps_its_height():
    V = [(1.0, -2.0, 3.0), (-1.0, 6.0, 0.5), (0.0, 20.0, 0.0)]          # el tercero no es del cuerpo (n_body = 2)
    out = bs.fit_height(V, 2, 16.0)
    assert out[1][1] - out[0][1] == pytest.approx(16.0)
    assert out[0][0] / V[0][0] == pytest.approx(out[0][2] / V[0][2]) == pytest.approx(2.0)


@pytest.mark.skipif(not os.path.isdir(DATA), reason="sin los datos de MPFB2")
def test_every_style_target_exists_and_moves_vertices():
    assert len(bs.STYLE_TARGETS) >= 12
    for rel, weight in bs.STYLE_TARGETS.items():
        assert 0 < weight <= 1.0, (rel, weight)
        rows = bs.read_target(os.path.join(DATA, "targets", rel + ".target.gz"))
        assert rows, "el archivo no existe o esta vacio: " + rel


@pytest.mark.skipif(not os.path.isdir(DATA), reason="sin los datos de MPFB2")
def test_style_targets_round_the_head():
    from build_character import read_obj  # noqa: E402
    V, _, F = read_obj(os.path.join(DATA, "3dobjs", "base.obj"))
    plain = bs.shape_vertices(V, DATA, {"style": False})
    styled = bs.shape_vertices(V, DATA)
    head = [i for i in range(13380) if V[i][1] > 7.2]                       # de la barbilla hacia arriba (dm)

    def box(P, idx):
        xs, ys = [P[i][0] for i in idx], [P[i][1] for i in idx]
        return max(xs) - min(xs), max(ys) - min(ys)

    (pw, ph), (sw, sh) = box(plain, head), box(styled, head)
    assert sw / sh > 1.04 * pw / ph, ((pw, ph), (sw, sh))                   # cabeza mas ancha que alta


def test_smooth_vertices_flattens_a_spike_and_leaves_the_rest():
    # Rejilla de 5 vertices en fila con un pico en el del medio: el suavizado baja el pico y no toca los vertices fuera de la lista.
    V = [(0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (2.0, 0.0, 1.0), (3.0, 0.0, 0.0), (4.0, 0.0, 0.0)]
    nb = [{1}, {0, 2}, {1, 3}, {2, 4}, {3}]
    out = bs.smooth_vertices(V, nb, [2], iterations=1, factor=0.5)
    assert out[2][2] == pytest.approx(0.5)                         # mitad del camino hacia el promedio de los vecinos (0)
    assert [out[i] for i in (0, 1, 3, 4)] == [V[i] for i in (0, 1, 3, 4)]


def test_soften_bust_lowers_both_apexes_and_only_moves_nearby_vertices():
    from build_character import read_obj  # noqa: E402
    V, _, F = read_obj(os.path.join(DATA, "3dobjs", "base.obj"))
    V = bs.fit_height(bs.shape_vertices(V, DATA), 13380, 16.66)
    nb = bs.neighbors_of(F, 13380)
    soft = bs.soften_bust(V, nb, 13380)
    apexes = bs.bust_apexes(V, 13380)
    assert len(apexes) == 2 and apexes[0] != apexes[1]
    for a in apexes:
        assert V[a][2] - soft[a][2] > 0.05, (V[a], soft[a])        # el pico baja al menos 5 mm
        assert max(math.dist(V[i], soft[i]) for i in range(13380)) < 0.6
    far = [i for i in range(13380) if min(math.dist(V[i], V[a]) for a in apexes) > 1.6]
    assert all(V[i] == soft[i] for i in far)
