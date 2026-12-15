"""Recorta las piezas de los cuartos pintados (muebles, arquitectura) de una hoja de Gemini con fondo turquesa plano #20b2c4.

Uso:
  python3 tools/recortar_muebles.py <hoja.png> <grupo> [--www DIR] [--grupos-json ARCHIVO] [--meta ARCHIVO]
      Recorta cada pieza de la cuadricula del grupo (ver GRUPOS), quita el turquesa, deja el lado mayor en 512 px como maximo
      y escribe <DIR>/img/room/<id>.webp.
  python3 tools/recortar_muebles.py --completa <id> <imagen.png> [--www DIR] [--meta ARCHIVO]
      Guarda una imagen entera (papel tapiz o piso) con 800 px de ancho, sin quitar el fondo.

Ambos modos actualizan el archivo de datos (tools/room_meta.json), regeneran <DIR>/js/roomart.js (const ROOMART) y reescriben
la lista ROOMIMG de <DIR>/sw.js. Con --www distinto de www/ del repo, los datos van a <DIR>/room_meta.json (para pruebas).
--grupos-json sustituye GRUPOS: {"<grupo>": {"grid": [columnas, filas], "ids": ["id", ...]}} (ids en orden de lectura).
Escribe una hoja de revision en /tmp/room_<grupo>.png (pieza sobre gris claro y oscuro).
Necesita: pip install opencv-python-headless numpy"""
import sys, json, re, os, argparse
import cv2, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_WWW = os.path.normpath(os.path.join(HERE, '..', 'www'))
MAX_PIECE = 512   # lado mayor de una pieza recortada
SHEER_IDS = {'arq2_ventana'}   # piezas con telas transparentes: sobre el turquesa quedan celestes y hay que devolverlas a blanco
FULL_W = 800      # ancho de papeles tapiz y pisos

# cuadricula (columnas, filas) y ids en orden de lectura de cada hoja; las hojas de muebles ya no repiten las piezas aprobadas de la rebanada
GRUPOS = {
    'rebanada': {'grid': [3, 2], 'ids': ['mirror_simple', 'chair_basica', 'sofa_banca', 'lamp_foco', 'plant_suculenta', 'rug_redonda']},
    'espejos_lamparas': {'grid': [3, 2], 'ids': ['mirror_redondo', 'mirror_hollywood', 'mirror_barroco', 'lamp_moderna', 'lamp_globo', 'lamp_candelabro']},
    'sillones_espera': {'grid': [3, 2], 'ids': ['chair_tapizada', 'chair_terciopelo', 'chair_trono', 'sofa_sofa', 'sofa_chaise', 'sofa_chester']},
    'plantas_tapetes': {'grid': [3, 2], 'ids': ['plant_orquidea', 'plant_monstera', 'plant_olivo', 'rug_pelo', 'rug_persa']},
    'arq1': {'grid': [3, 1], 'ids': ['arq1_ladrillo', 'arq1_ventana', 'arq1_grieta']},
    'ventanas': {'grid': [3, 2], 'ids': ['arq2_ventana', 'arq3_ventanal', 'arq4_ventanal', 'arq5_ventanal', 'arq3_cuadro', 'arq4_columna']},
    'franjas': {'grid': [1, 3], 'ids': ['arq2_lambrin', 'arq3_moldura', 'arq4_moldura']},
}


def sstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cut(cell, halo=False, sheer=False):
    """Quita el fondo plano de una celda. Devuelve (color BGR 0-255, alfa 0-1).
    halo=True (lamparas): el resplandor pintado sobre turquesa queda como un aro verdoso y opaco; todo lo turquesa se vuelve transparente.
    sheer=True (telas transparentes): el tinte azul o turquesa pasa a gris neutro con la misma luminosidad."""
    bd = np.concatenate([cell[:6].reshape(-1, 3), cell[-6:].reshape(-1, 3), cell[:, :6].reshape(-1, 3), cell[:, -6:].reshape(-1, 3)])
    bg = np.median(bd, 0).astype(np.float32)
    lab = cv2.cvtColor(cell, cv2.COLOR_BGR2LAB).astype(np.float32)
    blab = cv2.cvtColor(bg.reshape(1, 1, 3).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)[0, 0]
    # el color (a,b) manda y la luminosidad pesa poco: las sombras que el generador deja bajo cada objeto son el mismo turquesa, mas oscuro
    d = np.hypot(np.hypot(lab[..., 1] - blab[1], lab[..., 2] - blab[2]), .2 * (lab[..., 0] - blab[0]))
    a = sstep(d, 9, 27)
    # componentes pequenos fuera
    n, lb, st, _ = cv2.connectedComponentsWithStats((a > .4).astype(np.uint8), 8)
    keep = np.zeros_like(a)
    big = max([st[i, 4] for i in range(1, n)] + [1])
    for i in range(1, n):
        if st[i, 4] > max(150, big * .04):
            keep[lb == i] = 1
    keep = cv2.dilate(keep, np.ones((7, 7), np.uint8))
    a = a * keep
    # quitar el turquesa de los bordes
    af = np.maximum(a, 1e-3)[..., None]
    col = np.clip((cell.astype(np.float32) - (1 - a[..., None]) * bg) / af, 0, 255)
    if halo:
        a = a * (1 - np.clip((np.minimum(col[..., 0], col[..., 1]) - col[..., 2] - 5) / 20, 0, 1))
    # despill del turquesa: en el borde G y B no pueden quedar por encima de R
    dist = cv2.distanceTransform((a > .5).astype(np.uint8), cv2.DIST_L2, 5)
    k = np.clip(1 - dist / 7, .25, 1)
    spill = np.maximum(0, np.minimum(col[..., 0], col[..., 1]) - col[..., 2] - 4) * k
    col[..., 0] -= spill
    col[..., 1] -= spill
    if sheer:
        lum = .114 * col[..., 0] + .587 * col[..., 1] + .299 * col[..., 2]
        w = np.clip((np.maximum(col[..., 0], col[..., 1]) - col[..., 2] - 4) / 14, 0, 1)[..., None]
        col = col + (lum[..., None] - col) * w
    return np.clip(col, 0, 255), a


def piece(cell, halo=False, sheer=False):
    """Pieza recortada al contorno visible y reducida a MAX_PIECE, como imagen BGRA uint8."""
    col, a = cut(cell, halo, sheer)
    B = np.dstack([col, a[..., None] * 255]).astype(np.uint8)
    ys, xs = np.where(a > .1)
    if not len(xs):
        raise SystemExit('una celda quedo vacia: revisa la hoja y la cuadricula del grupo')
    B = B[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    h, w = B.shape[:2]
    s = min(1, MAX_PIECE / max(h, w))
    if s < 1:
        B = cv2.resize(B, (max(1, round(w * s)), max(1, round(h * s))), interpolation=cv2.INTER_AREA)
    return B


def write_outputs(www, meta_path, meta):
    meta = {k: meta[k] for k in sorted(meta)}
    json.dump(meta, open(meta_path, 'w', encoding='utf-8'), indent=1)
    js = '/* piezas pintadas de los cuartos (generado por tools/recortar_muebles.py) */\nconst ROOMART = ' + json.dumps(meta, separators=(',', ':')) + ';\n'
    open(f'{www}/js/roomart.js', 'w', encoding='utf-8').write(js)
    sw_path = f'{www}/sw.js'
    sw = open(sw_path, encoding='utf-8').read()
    lista = 'const ROOMIMG = [/*ROOM*/' + ', '.join(repr(e['src']) for e in meta.values()) + '];'
    if not re.search(r'const ROOMIMG = \[.*?\];', sw):
        raise SystemExit('sw.js no tiene la lista ROOMIMG con el marcador /*ROOM*/')
    open(sw_path, 'w', encoding='utf-8').write(re.sub(r'const ROOMIMG = \[.*?\];', lambda m: lista, sw))


def contact_sheet(name, tiles):
    out = []
    for pid, im in tiles:
        t = np.full((280, 280, 3), 200, np.uint8)
        t[140:] = 60
        h, w = im.shape[:2]
        s = min(260 / w, 260 / h)
        imr = cv2.resize(im, (max(1, int(w * s)), max(1, int(h * s))))
        a = imr[..., 3:4] / 255.
        y, x = (280 - imr.shape[0]) // 2, (280 - imr.shape[1]) // 2
        roi = t[y:y + imr.shape[0], x:x + imr.shape[1]].astype(np.float32)
        t[y:y + imr.shape[0], x:x + imr.shape[1]] = (roi * (1 - a) + imr[..., :3] * a).astype(np.uint8)
        cv2.putText(t, pid, (6, 20), cv2.FONT_HERSHEY_SIMPLEX, .5, (0, 0, 0), 2)
        out.append(t)
    while len(out) % 4:
        out.append(np.full((280, 280, 3), 255, np.uint8))
    cv2.imwrite(f'/tmp/room_{name}.png', np.vstack([np.hstack(out[i:i + 4]) for i in range(0, len(out), 4)]))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('hoja', nargs='?')
    ap.add_argument('grupo', nargs='?')
    ap.add_argument('--completa', nargs=2, metavar=('ID', 'IMAGEN'))
    ap.add_argument('--www', default=DEFAULT_WWW)
    ap.add_argument('--grupos-json')
    ap.add_argument('--meta')
    a = ap.parse_args()
    www = os.path.normpath(a.www)
    meta_path = a.meta or (os.path.join(HERE, 'room_meta.json') if www == DEFAULT_WWW else os.path.join(www, 'room_meta.json'))
    out = f'{www}/img/room'
    os.makedirs(out, exist_ok=True)
    meta = json.load(open(meta_path, encoding='utf-8')) if os.path.exists(meta_path) else {}
    if a.completa:
        pid, path = a.completa
        img = cv2.imread(path)
        if img is None:
            raise SystemExit(f'no pude leer {path}')
        h, w = img.shape[:2]
        nh = round(h * FULL_W / w)
        img = cv2.resize(img, (FULL_W, nh), interpolation=cv2.INTER_AREA if w > FULL_W else cv2.INTER_CUBIC)
        cv2.imwrite(f'{out}/{pid}.webp', img, [cv2.IMWRITE_WEBP_QUALITY, 88])
        meta[pid] = {'w': FULL_W, 'h': nh, 'src': f'img/room/{pid}.webp'}
        write_outputs(www, meta_path, meta)
        print('ok', pid, FULL_W, nh)
        return
    if not (a.hoja and a.grupo):
        ap.error('falta <hoja.png> y <grupo> (o usa --completa <id> <imagen.png>)')
    grupos = json.load(open(a.grupos_json, encoding='utf-8')) if a.grupos_json else GRUPOS
    if a.grupo not in grupos:
        raise SystemExit(f'grupo desconocido: {a.grupo}. Hay: {", ".join(grupos)}')
    cols, rows = grupos[a.grupo]['grid']
    ids = grupos[a.grupo]['ids']
    if len(ids) > cols * rows:
        raise SystemExit(f'el grupo {a.grupo} tiene {len(ids)} ids y solo {cols * rows} celdas')
    img = cv2.imread(a.hoja)
    if img is None:
        raise SystemExit(f'no pude leer {a.hoja}')
    H, W = img.shape[:2]
    cw, ch = W / cols, H / rows
    tiles = []
    for i, pid in enumerate(ids):
        r, c = divmod(i, cols)
        B = piece(img[int(r * ch):int((r + 1) * ch), int(c * cw):int((c + 1) * cw)], pid.startswith('lamp_'), pid in SHEER_IDS)
        cv2.imwrite(f'{out}/{pid}.webp', B, [cv2.IMWRITE_WEBP_QUALITY, 90])
        meta[pid] = {'w': int(B.shape[1]), 'h': int(B.shape[0]), 'src': f'img/room/{pid}.webp'}
        tiles.append((pid, B))
    write_outputs(www, meta_path, meta)
    contact_sheet(a.grupo, tiles)
    print('ok', ids, '-> /tmp/room_%s.png' % a.grupo)


main()
