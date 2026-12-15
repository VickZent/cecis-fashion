import json
import struct
import subprocess
import sys
from pathlib import Path

from budget import DEFAULT_BUDGET, check_budget, inspect_glb

HERE = Path(__file__).parent


def make_glb(path, gltf: dict, bin_bytes: bytes = b"") -> None:
    """Escribe un GLB minimo: cabecera, fragmento JSON y fragmento BIN opcional."""
    j = json.dumps(gltf).encode()
    j += b" " * (-len(j) % 4)
    b = bin_bytes + b"\0" * (-len(bin_bytes) % 4)
    total = 12 + 8 + len(j) + (8 + len(b) if b else 0)
    out = struct.pack("<III", 0x46546C67, 2, total)
    out += struct.pack("<II", len(j), 0x4E4F534A) + j
    if b:
        out += struct.pack("<II", len(b), 0x004E4942) + b
    Path(path).write_bytes(out)


def mesh_gltf(index_count=None, position_count=9, name="body"):
    accessors = [{"componentType": 5126, "count": position_count, "type": "VEC3"}]
    prim = {"attributes": {"POSITION": 0}}
    if index_count is not None:
        accessors.append({"componentType": 5123, "count": index_count, "type": "SCALAR"})
        prim["indices"] = 1
    return {
        "asset": {"version": "2.0"},
        "accessors": accessors,
        "meshes": [{"name": name, "primitives": [prim]}],
    }


def test_counts_triangles_from_indexed_primitive(tmp_path):
    f = tmp_path / "a.glb"
    make_glb(f, mesh_gltf(index_count=36, position_count=8))
    assert inspect_glb(str(f))["triangles"] == 12


def test_counts_triangles_without_indices(tmp_path):
    f = tmp_path / "b.glb"
    make_glb(f, mesh_gltf(index_count=None, position_count=9))
    assert inspect_glb(str(f))["triangles"] == 3


def test_bones_and_animations(tmp_path):
    f = tmp_path / "c.glb"
    g = mesh_gltf(index_count=3, position_count=3)
    g["nodes"] = [{"name": "mixamorig:Spine"}, {"name": "mixamorig:Hips"}]
    g["skins"] = [{"joints": [0, 1]}]
    g["animations"] = [{"name": "walk", "channels": [], "samplers": []}]
    make_glb(f, g)
    r = inspect_glb(str(f))
    assert r["bones"] == 2
    assert r["bone_names"] == ["mixamorig:Hips", "mixamorig:Spine"]
    assert r["animations"] == ["walk"]
    assert r["meshes"] == ["body"]
    assert r["bytes"] == f.stat().st_size


def test_check_budget_lists_each_violation():
    report = {"triangles": 20000, "bones": 70, "materials": 3, "bytes": 1000}
    msgs = check_budget(report, DEFAULT_BUDGET)
    assert len(msgs) == 2
    assert any("triangulos" in m for m in msgs)
    assert any("huesos" in m for m in msgs)
    ok = {"triangles": 100, "bones": 52, "materials": 6, "bytes": 900000}
    assert check_budget(ok, DEFAULT_BUDGET) == []


def test_cli_exit_code(tmp_path):
    big = tmp_path / "big.glb"
    make_glb(big, mesh_gltf(index_count=3 * 12001, position_count=100))
    small = tmp_path / "small.glb"
    make_glb(small, mesh_gltf(index_count=36, position_count=8))
    run = lambda f: subprocess.run(
        [sys.executable, str(HERE / "budget.py"), str(f)], capture_output=True, text=True
    )
    r = run(big)
    assert r.returncode == 1
    assert "triangulos" in r.stdout
    assert run(small).returncode == 0
