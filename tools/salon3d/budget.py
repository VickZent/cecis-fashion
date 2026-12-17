"""Verificador de presupuesto de activos 3D (.glb) para la prueba de arte del salon.

Lee solo el fragmento JSON del GLB, sin dependencias. Los accesores de un .glb
con compresion Draco conservan su `count`, asi que el conteo sirve comprimido.
"""
import json
import struct
import sys
from pathlib import Path

DEFAULT_BUDGET = {"triangles": 12000, "bones": 65, "materials": 6, "bytes": 900000}

_LABELS = {"triangles": "triangulos", "bones": "huesos", "materials": "materiales", "bytes": "bytes"}


def _read_json_chunk(data: bytes) -> dict:
    magic, _version, _length = struct.unpack_from("<III", data, 0)
    if magic != 0x46546C67:
        raise ValueError("no es un archivo GLB")
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != 0x4E4F534A:
        raise ValueError("el primer fragmento del GLB no es JSON")
    return json.loads(data[20:20 + chunk_len].decode("utf-8"))


def _primitive_triangles(gltf: dict, prim: dict) -> int:
    accessors = gltf.get("accessors", [])
    if "indices" in prim:
        n = accessors[prim["indices"]]["count"]
    else:
        n = accessors[prim["attributes"]["POSITION"]]["count"]
    mode = prim.get("mode", 4)
    if mode == 4:
        return n // 3
    if mode in (5, 6):
        return max(n - 2, 0)
    return 0


def inspect_glb(path: str) -> dict:
    data = Path(path).read_bytes()
    gltf = _read_json_chunk(data)
    triangles = sum(
        _primitive_triangles(gltf, prim)
        for mesh in gltf.get("meshes", [])
        for prim in mesh.get("primitives", [])
    )
    nodes = gltf.get("nodes", [])
    joints = {j for skin in gltf.get("skins", []) for j in skin.get("joints", [])}
    bone_names = sorted(nodes[j].get("name", f"node{j}") for j in joints)
    return {
        "triangles": triangles,
        "bones": len(joints),
        "bone_names": bone_names,
        "materials": len(gltf.get("materials", [])),
        "meshes": sorted(m.get("name", "") for m in gltf.get("meshes", [])),
        "animations": sorted(a.get("name", "") for a in gltf.get("animations", [])),
        "bytes": len(data),
    }


def check_budget(report: dict, budget: dict) -> list:
    problems = []
    for key, limit in budget.items():
        if key in report and report[key] > limit:
            problems.append(f"{_LABELS.get(key, key)}: {report[key]} (maximo {limit})")
    return problems


def main(argv: list) -> int:
    if len(argv) != 2:
        print("uso: python3 budget.py ARCHIVO.glb")
        return 2
    report = inspect_glb(argv[1])
    print(json.dumps(report, ensure_ascii=False, indent=2))
    problems = check_budget(report, DEFAULT_BUDGET)
    for p in problems:
        print("SE PASA DEL PRESUPUESTO ->", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
