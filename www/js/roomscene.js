'use strict';
/* Ceci's Fashion - cuartos pintados por capas.
   Compone piezas pintadas (ROOMART, generado por tools/recortar_muebles.py) sobre la escena de 400x440 que ya usa ART.room.
   ART.room conserva su firma: si falta alguna pieza que el estado necesita, devuelve el dibujo vectorial de art.js, asi que
   el juego funciona en cada punto intermedio. Este archivo carga antes que data.js: DATA solo se lee cuando se llama a ROOM. */
const ROOM = (() => {
  const CATS = ['floor', 'rug', 'mirror', 'lamp', 'chair', 'sofa', 'plant'];   // tras la pared y la arquitectura, de atras hacia adelante
  const first = cat => DATA.DECOR[cat].items[0][0];                              // = defaults().decor[cat]
  const NONE = { x: 0, y: 0, w: 0, h: 0 };
  const R = {
    // categoria -> {x, y, w, h} en unidades de escena (400x440). Lo importante vive entre x 80 y 320: el hub recorta los lados en telefonos angostos
    SLOTS: {
      wall: { x: 0, y: 0, w: 400, h: 258 },
      floor: { x: 0, y: 250, w: 400, h: 190 },
      rug: { x: 122, y: 256, w: 196, h: 72 },
      mirror: { x: 226, y: 44, w: 80, h: 110 },
      lamp: { x: 160, y: 0, w: 52, h: 108 },
      chair: { x: 214, y: 152, w: 96, h: 126 },
      sofa: { x: 80, y: 222, w: 112, h: 78 },
      plant: { x: 170, y: 214, w: 46, h: 86 },
    },
    // piezas que no caben bien en la caja de su categoria (id con categoria -> caja)
    ITEMPOS: {
      lamp_moderna: { x: 154, y: 0, w: 64, h: 100 },
      lamp_candelabro: { x: 144, y: 0, w: 84, h: 114 },
      chair_trono: { x: 208, y: 124, w: 104, h: 154 },
    },
    ALIGN: { wall: 'xMidYMid slice', floor: 'xMidYMid slice', mirror: 'xMidYMid meet', rug: 'xMidYMid meet', lamp: 'xMidYMin meet', chair: 'xMidYMax meet', sofa: 'xMidYMax meet', plant: 'xMidYMax meet',
      arq2_lambrin: 'none', arq3_moldura: 'none', arq4_moldura: 'none', arq4_columna: 'none' },   // por pieza o por categoria; las franjas y columnas llenan su caja
    // local -> ids de las piezas de arquitectura, de atras hacia adelante; "id@x" es la misma pieza en otra posicion (ARCHPOS la lleva con su "@x")
    ARCH: {
      1: ['arq1_ladrillo', 'arq1_ventana', 'arq1_grieta'],
      2: ['arq2_lambrin', 'arq2_ventana'],
      3: ['arq3_moldura', 'arq2_lambrin', 'arq3_ventanal', 'arq3_cuadro'],
      4: ['arq4_moldura', 'arq2_lambrin', 'arq4_ventanal', 'arq3_cuadro', 'arq4_columna@i', 'arq4_columna@d'],
      5: ['arq4_moldura', 'arq2_lambrin', 'arq5_ventanal', 'arq3_cuadro', 'arq4_columna@i', 'arq4_columna@d'],
    },
    ARCHPOS: {                     // id de arquitectura -> {x, y, w, h}
      arq1_ladrillo: { x: 62, y: 14, w: 66, h: 64 },
      arq1_ventana: { x: 100, y: 122, w: 72, h: 77 },
      arq1_grieta: { x: 312, y: 62, w: 38, h: 64 },
      arq2_lambrin: { x: 0, y: 190, w: 400, h: 66 },
      arq2_ventana: { x: 74, y: 70, w: 86, h: 100 },
      arq3_moldura: { x: 0, y: 0, w: 400, h: 22 },
      arq3_ventanal: { x: 78, y: 50, w: 78, h: 115 },
      arq3_cuadro: { x: 168, y: 120, w: 38, h: 46 },
      arq4_moldura: { x: 0, y: 0, w: 400, h: 22 },
      arq4_ventanal: { x: 72, y: 40, w: 100, h: 115 },
      arq5_ventanal: { x: 72, y: 40, w: 100, h: 115 },
      'arq4_columna@i': { x: 6, y: 6, w: 40, h: 252 },
      'arq4_columna@d': { x: 354, y: 6, w: 40, h: 252 },
    },
    // brillo de cada lampara (centro y radio en unidades de escena); sin entrada = sin halo
    HALO: {
      lamp_foco: { x: 186, y: 78, r: 30 },
      lamp_moderna: { x: 186, y: 90, r: 36 },
      lamp_globo: { x: 186, y: 82, r: 34 },
      lamp_candelabro: { x: 186, y: 78, r: 42 },
    },
    // haz de la ventana: del borde de abajo de la ventana del local, en diagonal hacia el piso
    beam(st) {
      const id = (R.ARCH[st.locale || 1] || []).find(k => k.includes('ventana')), p = id && R.ARCHPOS[id];
      if (!p) return null;
      const x0 = p.x + p.w * .15, x1 = p.x + p.w * .85, y0 = p.y + p.h * .85;
      return `${x0},${y0} ${x1},${y0} ${x1 + 62},${y0 + 130} ${x0 + 62},${y0 + 130}`;
    },
    // precarga: una Image por capa; resuelve cuando todas terminaron (si una falla no bloquea a las demas)
    preload(st) {
      return Promise.all(R.layers(st).filter(l => R.art(l.key)).map(l => new Promise(done => { const i = new Image(); i.onload = i.onerror = () => done(); i.src = R.art(l.key).src; }))).then(() => undefined);
    },
    layers(st) {
      const out = [], put = (key, pos) => out.push(Object.assign({ key }, pos || NONE));
      const val = cat => st[cat] || first(cat);
      put('wall_' + val('wall'), R.SLOTS.wall);
      (R.ARCH[st.locale || 1] || []).forEach(id => put(id, R.ARCHPOS[id]));
      CATS.forEach(cat => { const v = val(cat); if (v !== 'none') put(cat + '_' + v, R.ITEMPOS[cat + '_' + v] || R.SLOTS[cat]); });
      return out;
    },
    // rotulo: claro con resplandor rosa sobre paredes oscuras, rosa profundo con resplandor claro sobre las demas (se lee en todas)
    DARKWALLS: ['deco'],
    neon: wall => R.DARKWALLS.includes(wall) ? { core: '#fff4f8', glow: '#ff7fb0' } : { core: '#a3295f', glow: '#ffc2da' },
    art: key => ROOMART[key.split('@')[0]],
    complete(st) { return R.layers(st).every(l => R.art(l.key) && l.w > 0 && l.h > 0); },
    svg(st) {
      const lv = st.locale || 1, P = ART.uid('rn'), nc = R.neon(st.wall || first('wall')), x = 228, y = lv === 1 ? 32 : 40;
      const im = l => { const id = l.key.split('@')[0]; return `<image href="${R.art(l.key).src}" x="${l.x}" y="${l.y}" width="${l.w}" height="${l.h}" preserveAspectRatio="${R.ALIGN[id] || R.ALIGN[id.split('_')[0]] || 'xMidYMid meet'}"/>`; };
      const all = R.layers(st), cut = all.findIndex(l => l.key.startsWith('floor_'));   // pared y arquitectura, el rotulo, y encima todo lo demas
      const txt = extra => `<text x="${x}" y="${y}" text-anchor="middle" font-family="'Bodoni Moda', Georgia, serif" font-style="italic" font-size="${lv >= 3 ? 24 : 22}" ${extra}>Ceci's Fashion</text>`;
      // luz de ambiente (sin <image>; solo opacity animada): el haz de la ventana cae sobre el piso, el halo cubre la lampara
      const bm = R.beam(st), beam = bm ? `<polygon class="amb-light beam" points="${bm}" fill="url(#${P}beam)"/>` : '';
      const halo = key => { const h = R.HALO[key]; return h ? `<circle class="amb-light bulb" cx="${h.x}" cy="${h.y}" r="${h.r}" fill="url(#${P}halo)"/>` : ''; };
      const rest = all.slice(cut), lastFloor = rest.reduce((n, l, i) => /^(floor|rug)_/.test(l.key) ? i : n, 0);   // el haz va tras el piso y el tapete, antes de los muebles
      const front = rest.map((l, i) => im(l) + (i === lastFloor ? beam : '') + (l.key.startsWith('lamp_') ? halo(l.key) : '')).join('');
      const defs = `<defs><filter id="${P}b3" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>`
        + `<radialGradient id="${P}halo"><stop offset="0" stop-color="#fff4c2" stop-opacity=".55"/><stop offset="1" stop-color="#fff4c2" stop-opacity="0"/></radialGradient>`
        + `<linearGradient id="${P}beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8" stop-opacity=".42"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></linearGradient></defs>`;
      return ART.svgDoc(`${defs}${all.slice(0, cut).map(im).join('')}<g class="neon">${txt(`fill="${nc.glow}" filter="url(#${P}b3)" opacity=".9"`)}${txt(`fill="${nc.core}"`)}</g>${front}`, '0 0 400 440');
    },
  };
  return R;
})();
// ART.room: con todas las piezas pintadas se compone por capas; si falta alguna, dibujo vectorial (ART.roomVector)
ART.roomVector = ART.room;
ART.room = (st, opt) => ROOM.complete(st) ? ROOM.svg(st) : ART.roomVector(st, opt);
