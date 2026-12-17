"""Prepara el primer plano de la cara para rig_trellis.py (corre con el python del sistema: usa PIL, no Blender).

  python3 blender/face_prepare.py assets/source/clienta1_face_landmarks.json assets/source/clienta1_face_ready.jpg

Lee la foto y los puntos (en pixeles) del JSON, recorta, ajusta el tono de piel al del cuerpo y guarda el JPEG y, junto a el,
`<salida>.landmarks.json` con los mismos puntos en (u, v) de 0 a 1 para --face-landmarks.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
import trellis_face as tf  # noqa: E402


def main(spec_path, out_path):
    spec_path, out_path = Path(spec_path), Path(out_path)
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    photo = np.asarray(Image.open(spec_path.parent / spec["photo"]).convert("RGB"))
    ready = tf.prepare_photo(photo, tuple(spec["box"]), spec["gain"])
    Image.fromarray(ready).save(out_path, quality=88)
    uv = tf.crop_landmarks(spec["px"], tuple(spec["box"]))
    out_path.with_suffix(".landmarks.json").write_text(json.dumps({k: list(v) for k, v in uv.items()}, indent=1), encoding="utf-8")
    print("OK", out_path, ready.shape, out_path.stat().st_size, "bytes")


if __name__ == "__main__":
    main(*sys.argv[1:3])
