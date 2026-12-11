'use strict';
/* Ceci's Fashion - capa interactiva sobre el arte pintado del elenco (CAST).
   Las clientas son ilustraciones; aqui se pinta encima lo que cambia al jugar:
   maquillaje, pestañas, cejas, tinte, imperfecciones y cuidados de la piel. */
const AIA = (() => {
  const f = n => Math.round(n * 10) / 10;
  const MIR = 'matrix(-1 0 0 1 400 0)';
  const BL = m => ` style="mix-blend-mode:${m}"`;
  const DATAURL = new Map();
  let towelCtx = false, tallCtx = false;
  // marco alto (vestuario y resultado): el retrato sigue hacia abajo con hombros, pecho y la prenda completa
  const H2 = 700, Y0 = 440;
  // si un rostro se retira del elenco, la persona pasa al rostro con tono de piel más parecido
  const ent = p => {
    if (!p || !p.art || typeof CAST === 'undefined') return null;
    if (!CAST[p.art]) { const ids = Object.keys(CAST); if (!ids.length) return null; p.art = ids.reduce((b, i) => Math.abs(CAST[i].skin - p.skin) < Math.abs(CAST[b].skin - p.skin) ? i : b, ids[0]); }
    return CAST[p.art];
  };
  function geo(p, towel = towelCtx) {
    const c = ent(p); if (!c) return null;
    if (towel && c.spa) return c.spa;
    return (p.hair && (p.hair.len ?? 1) >= 2 && c.long) ? c.long : (c.open || c.spa);
  }
  const href = g => DATAURL.get(g.img) || g.img;
  const src = u => DATAURL.get(u) || u;
  // el marco alto sólo se usa cuando esta clienta tiene todas las prendas pintadas
  const canTall = p => { const e = ent(p); return !!(e && e.cloth && typeof DATA !== 'undefined' && ['toalla', ...DATA.CLOTHES.map(c => c.id)].every(id => e.cloth[id] && e.cloth[id].low)); };
  const layerOf = (p, e) => (p.top && e.cloth[p.top.id]) || e.cloth.toalla;
  const longHair = (p, e) => (p.hair && (p.hair.len ?? 1) >= 2 && e.long && e.tallhair && e.tallhair.toalla) || null;
  const lowImg = (L, ex = '') => `<image href="${src(L.low)}" x="0" y="${Y0}" width="400" height="${H2 - Y0}" preserveAspectRatio="none"${ex}/>`;
  function preload() {
    const urls = [];
    Object.values(CAST).forEach(c => { ['spa', 'open', 'long'].forEach(k => c[k] && urls.push(c[k].img)); [...Object.values(c.cloth || {}), ...Object.values(c.tallhair || {})].forEach(l => { urls.push(l.img); if (l.low) urls.push(l.low); }); });
    if (typeof ACCART !== 'undefined') Object.values(ACCART).forEach(a => urls.push(a.img));
    if (typeof TOOLART !== 'undefined') Object.values(TOOLART).forEach(t => { urls.push(t.b); if (t.t) urls.push(t.t); });
    return Promise.all(urls.map(u => fetch(u).then(r => r.blob()).then(b => new Promise(res => {
      const fr = new FileReader(); fr.onload = () => { DATAURL.set(u, fr.result); res(); }; fr.onerror = () => res(); fr.readAsDataURL(b);
    })).catch(() => { })));
  }
  const base = g => `<image href="${href(g)}" x="0" y="0" width="400" height="520" preserveAspectRatio="none"/>`;
  const lum = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); return .3 * r + .59 * g + .11 * b; };
  const bez = (p, t) => { const u = 1 - t; return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0], u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]]; };
  const blur = (id, s) => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${s}"/></filter>`;

  /* ---------- piel ---------- */
  function skinFx(p, P, g) {
    const A = g.A, s = ART.SKIN[p.skin] || ART.SKIN[1], mk = p.mk || {}, id = ART.uid(P + 'ak');
    // máscara suave: el óvalo del rostro termina recto en la frente, así que se desvanece hacia arriba
    let o = `<defs><linearGradient id="${id}v" gradientUnits="userSpaceOnUse" x1="0" y1="${A.fore[1] - 4}" x2="0" y2="${A.fore[1] + 42}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient>${blur(id + 'b', 3)}
      <mask id="${id}c" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="520"><path d="${g.face}" fill="url(#${id}v)" filter="url(#${id}b)"/></mask>
      <radialGradient id="${id}r"><stop offset="0" stop-color="#e0544f" stop-opacity=".75"/><stop offset="1" stop-color="#e0544f" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}g" cx=".5" cy=".45" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}d"><stop offset="0" stop-color="#6a4a6e" stop-opacity=".7"/><stop offset="1" stop-color="#6a4a6e" stop-opacity="0"/></radialGradient></defs><g mask="url(#${id}c)">`;
    o += `<path id="${P}dull" d="${g.face}" fill="#8f7a64" opacity="${f((p.dull || 0) * .3)}"${BL('multiply')}/>`;
    o += `<g id="${P}red" opacity="${f(p.red || 0)}"${BL('multiply')}><ellipse cx="${A.cheekL[0] + 10}" cy="${A.cheekL[1]}" rx="34" ry="22" fill="url(#${id}r)"/><ellipse cx="${A.cheekR[0] - 10}" cy="${A.cheekR[1]}" rx="34" ry="22" fill="url(#${id}r)"/><ellipse cx="${A.nose[0]}" cy="${A.nose[1] - 6}" rx="18" ry="15" fill="url(#${id}r)"/><ellipse cx="${A.fore[0]}" cy="${A.fore[1] + 26}" rx="42" ry="14" fill="url(#${id}r)"/></g>`;
    o += `<g id="${P}circ" opacity="${f(p.circles || 0)}"${BL('multiply')}><ellipse cx="${A.eyeL[0]}" cy="${A.eyeL[1] + 19}" rx="24" ry="8" fill="url(#${id}d)"/><ellipse cx="${A.eyeR[0]}" cy="${A.eyeR[1] + 19}" rx="24" ry="8" fill="url(#${id}d)"/></g>`;
    o += `<path id="${P}found" d="${g.face}" fill="${ART.lt(s.b, .15)}" opacity="${f((mk.found || 0) * .35)}"/>`;
    o += `<ellipse id="${P}glow" cx="200" cy="${A.nose[1] - 40}" rx="115" ry="150" fill="url(#${id}g)" opacity="${f(p.glow || 0)}"${BL('screen')}/>`;
    return o + '</g>';
  }

  /* ---------- rubor, iluminador, contorno ---------- */
  function makeup(p, P, g) {
    const A = g.A, mk = p.mk || {}, bl = mk.blush, id = ART.uid(P + 'am'), bc = (bl && bl.c) || '#e88a9a';
    let o = `<defs><radialGradient id="${id}b"><stop offset="0" stop-color="${bc}" stop-opacity=".7"/><stop offset=".6" stop-color="${bc}" stop-opacity=".28"/><stop offset="1" stop-color="${bc}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}h"><stop offset="0" stop-color="${mk.hlC || '#fff6df'}" stop-opacity=".9"/><stop offset="1" stop-color="${mk.hlC || '#fff6df'}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}c"><stop offset="0" stop-color="#6b4430" stop-opacity=".45"/><stop offset="1" stop-color="#6b4430" stop-opacity="0"/></radialGradient></defs>`;
    const [lx, ly] = A.cheekL, [rx, ry] = A.cheekR, bv = bl && bl.v ? bl.v : [0, 0];
    o += `<g id="${P}ct" opacity="${f(mk.contour || 0)}"${BL('multiply')}><ellipse cx="${lx - 12}" cy="${ly + 16}" rx="14" ry="38" transform="rotate(-25 ${lx - 12} ${ly + 16})" fill="url(#${id}c)"/><ellipse cx="${rx + 12}" cy="${ry + 16}" rx="14" ry="38" transform="rotate(25 ${rx + 12} ${ry + 16})" fill="url(#${id}c)"/></g>`;
    o += `<ellipse id="${P}bl0" cx="${lx + 8}" cy="${ly}" rx="36" ry="23" transform="rotate(-14 ${lx + 8} ${ly})" fill="url(#${id}b)" opacity="${f(bv[0])}"${BL('multiply')}/>`;
    o += `<ellipse id="${P}bl1" cx="${rx - 8}" cy="${ry}" rx="36" ry="23" transform="rotate(14 ${rx - 8} ${ry})" fill="url(#${id}b)" opacity="${f(bv[1])}"${BL('multiply')}/>`;
    o += `<defs><filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="5" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 7 -4"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
      <g data-o="${P}bl0" opacity="${f(bv[0])}"${BL('screen')}><ellipse cx="${lx + 8}" cy="${ly}" rx="36" ry="23" transform="rotate(-14 ${lx + 8} ${ly})" fill="url(#${id}b)" filter="url(#${id}n)" opacity=".35"/></g><g data-o="${P}bl1" opacity="${f(bv[1])}"${BL('screen')}><ellipse cx="${rx - 8}" cy="${ry}" rx="36" ry="23" transform="rotate(14 ${rx - 8} ${ry})" fill="url(#${id}b)" filter="url(#${id}n)" opacity=".35"/></g>`;
    o += `<g id="${P}hl" opacity="${f(mk.hl || 0)}"${BL('screen')}><ellipse cx="${lx + 14}" cy="${ly - 24}" rx="24" ry="8" transform="rotate(-14 ${lx + 14} ${ly - 24})" fill="url(#${id}h)"/><ellipse cx="${rx - 14}" cy="${ry - 24}" rx="24" ry="8" transform="rotate(14 ${rx - 14} ${ry - 24})" fill="url(#${id}h)"/><ellipse cx="200" cy="${f((A.bridge[1] + A.nose[1]) / 2)}" rx="4.5" ry="20" fill="url(#${id}h)"/><ellipse cx="200" cy="${A.lipTop[1] - 6}" rx="6" ry="3" fill="url(#${id}h)"/></g>`;
    return o;
  }

  /* ---------- ojos: sombra, delineado, extensiones ---------- */
  function lashSet(curve, open, key, seed) {
    const st = ART.LASH[key] || ART.LASH.none, r = ART.rng(seed); let s = '';
    const col = st.color || '#1d1411';
    for (let i = 0; i < st.count; i++) {
      const t = Math.min(.98, Math.max(.02, (i + .5) / st.count + (r() - .5) / st.count * .7));
      const [x, y] = bez(curve, t);
      let len = st.len * (.62 + .45 * (1 - t));
      if (st.cat) len *= t < .35 ? 1 + (.35 - t) * 2.6 : .82;
      if (st.doll) len = st.len * (.72 + .38 * Math.sin(Math.PI * t));
      len *= .85 + r() * .3;
      let ux = -(.12 + .8 * (1 - t)), uy = open ? -1 : 1; const m = Math.hypot(ux, uy); ux /= m; uy /= m;
      const cx = x + ux * len * .6, cy = y + uy * len * .6, ex = x + ux * len * 1.02, ey = y + uy * len - (open ? len * .28 : len * .3);
      const w = st.w * (.8 + r() * .35);
      s += `<path d="M${f(x - w * .6)} ${f(y)} Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)} Q${f(cx + w * .5)} ${f(cy + (open ? .4 : -.4))} ${f(x + w * .6)} ${f(y)} Z" fill="${col}"/>`;
      if (st.sparkle && i % 4 === 0) s += `<circle cx="${f(ex)}" cy="${f(ey)}" r="1.1" fill="#fff"/>`;
    }
    return s;
  }
  function eyeSide(p, P, open, g, side) {
    const mk = p.mk || {}, line = (open ? g.op : g.cl)[side]; let o = '';
    const sh = mk.shadow;
    if (sh && sh.c) {
      const id = ART.uid(P + 'as'), ly = f((line[0][1] + line[3][1]) / 2), shv = f(Math.min(1, sh.v ? sh.v[side] : 0));
      o += `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${ly}" x2="0" y2="${ly - (open ? 26 : 22)}"><stop offset="0" stop-color="${sh.c}" stop-opacity=".95"/><stop offset=".6" stop-color="${sh.c}" stop-opacity=".55"/><stop offset="1" stop-color="${sh.c}" stop-opacity="0"/></linearGradient>${blur(id + 'f', 1.6)}</defs>
        <path id="${P}sh${side}" opacity="${shv}" d="${(open ? g.so : g.sh)[side]}" fill="url(#${id})" filter="url(#${id}f)"${BL('multiply')}/>`;
      // textura de polvo: pequeños granos claros dentro de la sombra, y un reflejo en los tonos metálicos
      o += `<defs><filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="${11 + side}" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 8 -4.6"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
        <g data-o="${P}sh${side}" opacity="${shv}"${BL('screen')}><path opacity=".42" d="${(open ? g.so : g.sh)[side]}" fill="url(#${id})" filter="url(#${id}n)"/></g>`;
      if (sh.glitter || /dorado|plateado|bronce/.test(sh.fam || '')) o += `<g data-o="${P}sh${side}" opacity="${shv}"${BL('soft-light')}><ellipse opacity=".5" cx="${f((line[0][0] + line[3][0]) / 2 + (side ? 2 : -2))}" cy="${f(ly - (open ? 8 : 6))}" rx="13" ry="4.6" fill="#fff6dc" filter="url(#${id}f)"/></g>`;
      if (sh.glitter) { o += `<g data-o="${P}sh${side}" opacity="${shv}">`; const r = ART.rng(91 + side); for (let i = 0; i < 24; i++) { const [x, y] = bez(line, r()); o += `<circle cx="${f(x + (r() - .5) * 6)}" cy="${f(y - 3 - r() * (open ? 16 : 12))}" r="${f(.5 + r() * .9)}" fill="#fff" fill-opacity="${f(.5 + r() * .5)}"/>`; } o += '</g>'; }
    }
    const lnr = mk.liner || 'none';
    if (lnr !== 'none') {
      const lc = mk.linerC || '#140d0c', w = lnr === 'grueso' ? 3.6 : 2.3, [ox, oy] = line[0];
      o += `<path d="M${line[0].join(' ')} C${line[1].join(' ')} ${line[2].join(' ')} ${line[3].join(' ')}" stroke="${lc}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
      if (lnr === 'gato' || lnr === 'grafico') o += `<path d="M${f(ox + 4)} ${f(oy - 1)} L${f(ox - 14)} ${f(oy - (open ? 12 : 8))} L${f(ox + 6)} ${f(oy - (open ? 4 : 2.5))} Z" fill="${lc}"/>`;
      if (lnr === 'grafico') o += `<path d="M${f(ox + 9)} ${f(oy - 9)} C${f(ox)} ${f(oy - 13)} ${f(ox - 8)} ${f(oy - 15)} ${f(ox - 18)} ${f(oy - 20)}" stroke="${lc}" stroke-width="1.5" fill="none"/>`;
    }
    const key = (p.lashSide ? p.lashSide[side] : p.lashes) || 'none';
    if (key !== 'none') o += lashSet(line, open, key, (p.seed || 3) + side * 7);
    return o;
  }
  const eyes = (p, P, open, g) => `<g>${eyeSide(p, P, open, g, 0)}</g><g transform="${MIR}">${eyeSide(p, P, open, g, 1)}</g>`;

  /* ---------- cejas ---------- */
  function browPoly(pts, shape) {
    const P = pts.map(q => q.slice()), n = P.length, cy = P.reduce((a, q) => a + q[1], 0) / n;
    const inner = P[4], outer = P[0];
    if (shape === 'gruesa' || shape === 'laminada') P.forEach(q => { q[1] = cy + (q[1] - cy) * 1.4; });
    if (shape === 'fina') P.forEach(q => { q[1] = cy + (q[1] - cy) * .62; });
    if (shape === 'arqueada') [1, 2, 7, 8].forEach(i => { P[i][1] -= 3.5; });
    if (shape === 'recta') P.forEach(q => { const t = (q[0] - outer[0]) / ((inner[0] - outer[0]) || 1); const ly = outer[1] + (inner[1] - outer[1]) * t; q[1] = q[1] + (ly + (q === P[0] || q === P[9] ? 0 : 0) - q[1]) * .35; });
    return 'M' + P.map(q => `${f(q[0])} ${f(q[1])}`).join(' L') + ' Z';
  }
  function brows(p, g) {
    const b = p.brows || {}, c = ent(p), col = (ART.BROWC[b.color || c.brow] || ART.BROWC.castano)[1], id = ART.uid('ab');
    let o = `<defs>${blur(id, 1.1)}</defs>`;
    const shaped = b.shape && b.shape !== 'natural';
    [0, 1].forEach(side => {
      const fill = b.fillS ? b.fillS[side] : (b.fill ?? .35);
      const op = Math.min(.88, (shaped ? .3 : 0) + Math.max(0, fill - .4) * 1.15);
      if (op > .02) o += `<path d="${browPoly(g.brows[side], b.shape)}" fill="${col}" opacity="${f(op)}" filter="url(#${id})"${BL('multiply')}/>`;
      if (b.shape === 'laminada') {
        const r = ART.rng(41 + side); g.brows[side].slice(0, 5).forEach((q, i) => { for (let k = 0; k < 5; k++) { const x = q[0] + (r() - .5) * 6, y = q[1] + 4 + r() * 4; o += `<path d="M${f(x)} ${f(y)} l${f((r() - .5) * 2)} ${f(-5 - r() * 3)}" stroke="${ART.dk(col, .25)}" stroke-width=".6" opacity=".55"/>`; } });
      }
    });
    (b.strays || []).forEach((h, i) => { if (!h.gone) o += `<path data-stray="${i}" d="M${h.x} ${h.y} l${f(Math.cos(h.a) * 7)} ${f(Math.sin(h.a) * 7)}" stroke="${ART.dk(col, .2)}" stroke-width="1.3" stroke-linecap="round"/>`; });
    return o;
  }

  /* ---------- labios ---------- */
  function lips(p, P, g) {
    const mk = p.mk || {}, lp = mk.lip, A = g.A, id = ART.uid(P + 'al'); let o = '';
    o += `<defs><radialGradient id="${id}h"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>${blur(id + 'f', .7)}</defs>`;
    if (lp && lp.c) {
      const d = g.ul + ' ' + g.ll;
      const lo = f(Math.min(1, lp.v || 0) * (lp.sheer ? .45 : .96)), at = `data-o="${P}lipC" opacity="${lo}" filter="url(#${id}f)"`;
      o += `<path id="${P}lipC" ${at.slice(at.indexOf(' ') + 1)} d="${d}" fill="${lp.c}"${BL('color')}/><path ${at} d="${d}" fill="${lp.c}" fill-opacity="${lum(lp.c) < .35 ? .8 : .5}"${BL('multiply')}/>${lp.metal ? `<path ${at} d="${g.ll}" fill="#fff" fill-opacity=".3"${BL('screen')}/>` : ''}`;
    }
    if (mk.gloss) o += `<ellipse cx="${A.lipLow[0]}" cy="${A.lipLow[1] - 3}" rx="${f(A.mw * .2)}" ry="4.5" fill="url(#${id}h)"${BL('screen')}/><ellipse cx="${f(A.lipTop[0] - 9)}" cy="${f(A.lipTop[1] + 5)}" rx="6" ry="1.8" fill="#fff" opacity=".55"/>`;
    return o;
  }

  /* ---------- tinte de cabello ---------- */
  function hair(p, P, g) {
    if (!g.hair || !p.hair) return '';
    const c0 = ent(p).hair, hc = p.hair.color || c0, om = p.hair.ombre;
    if (hc === c0 && !om) return '';
    const C = (ART.HAIRC[hc] || ART.HAIRC.castano)[1], N = (ART.HAIRC[c0] || ART.HAIRC.castano)[1], id = ART.uid(P + 'ah');
    const O = om ? (ART.HAIRC[om] || [0, C])[1] : C;
    let hp = g.hair, y2 = 520;
    if (tallCtx) { const e = ent(p), LH = longHair(p, e); hp = LH ? LH.hx : layerOf(p, e).hx; if (LH) y2 = H2 - 20; }
    let o = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="60" x2="0" y2="${y2}"><stop offset="0" stop-color="${C}"/><stop offset="${om ? .45 : 1}" stop-color="${C}"/><stop offset="1" stop-color="${O}"/></linearGradient>${blur(id + 'f', 1.2)}</defs>`;
    const d = `d="${hp}" fill-rule="evenodd" fill="url(#${id})" filter="url(#${id}f)"`;
    const dl = lum(N) - Math.min(lum(C), lum(O));
    if (dl > .05) o += `<path ${d} opacity="${f(Math.min(.8, dl * 1.7))}"${BL('multiply')}/>`;
    const ul = Math.max(lum(C), lum(O)) - lum(N);
    if (ul > .1) o += `<path ${d} opacity="${f(Math.min(.7, ul * 1.3))}"${BL('screen')}/>`;
    o += `<path ${d}${BL('color')}/>`;
    if (ul > .25) o += `<path ${d} opacity=".35"${BL('soft-light')}/>`;
    return o;
  }

  /* ---------- retrato completo (miniaturas, portada, espejo) ---------- */
  function portrait(p, opt = {}) {
    const towel = !!opt.towel, g = geo(p, towel), P = ART.uid('ap'), open = opt.eyes !== 'closed' && !towel;
    const prev = towelCtx, prevT = tallCtx, tall = !!opt.tall && !towel && canTall(p); towelCtx = towel; tallCtx = tall;
    let s = base(g) + `<g>${skinFx(p, P, g)}</g><g>${ART.imperf(p, P)}</g><g>${makeup(p, P, g)}</g><g>${eyes(p, P, open, g)}</g><g>${brows(p, g)}</g><g>${lips(p, P, g)}</g><g>${ART.extras(p)}</g>`;
    s += `<g>${ART.clothes(p, P)}</g>`;
    if (!towel) s += `<g>${hair(p, P, g)}</g><g>${tangle(p, P)}</g>`;
    s += `<g>${ART.accessories(p, P)}</g>`;
    towelCtx = prev; tallCtx = prevT;
    return ART.svgDoc(s, tall ? `0 0 400 ${H2}` : undefined);
  }

  // Sustituye el dibujo vectorial cuando la persona tiene arte pintado
  const wrap = (name, fn) => { const o = ART[name]; ART[name] = (...a) => (ent(a[0]) ? fn(...a) : o(...a)); };
  wrap('skinFx', (p, P) => skinFx(p, P, geo(p)));
  wrap('makeup', (p, P) => makeup(p, P, geo(p)));
  wrap('eyes', (p, P, open) => eyes(p, P, open, geo(p)));
  wrap('brows', p => brows(p, geo(p)));
  wrap('lips', (p, P) => lips(p, P, geo(p)));
  wrap('hairFront', (p, P) => hair(p, P, geo(p, false)));
  wrap('hairBack', () => '');
  wrap('hairPaintPath', p => geo(p, false).hair || 'M0 0 Z');
  wrap('portrait', (p, opt) => portrait(p, opt));
  // ropa: recortada al cuerpo pintado (el cabello queda por delante) y sombreada con la luz de la ilustración
  const clO = ART.clothes;
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  // mapa de degradado: la luz de la prenda pintada (en gris) se convierte al color elegido
  function gmap(id, hex, m) {
    const c = rgb(hex), N = 20;
    // en colores oscuros los brillos se aclaran menos, para que el negro no se vea blanquecino
    const hl = .38 + .34 * Math.min(1, (.299 * c[0] + .587 * c[1] + .114 * c[2]) * 2);
    const tv = k => Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N, v = t <= m ? c[k] * (.16 + .84 * Math.pow(t / m, 1.15)) : c[k] + (1 - c[k]) * hl * Math.pow((t - m) / (1 - m), 1.35);
      return Math.round(Math.min(1, v) * 1000) / 1000;
    }).join(' ');
    return `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".299 .587 .114 0 0 .299 .587 .114 0 0 .299 .587 .114 0 0 0 0 0 1 0"/><feComponentTransfer><feFuncR type="table" tableValues="${tv(0)}"/><feFuncG type="table" tableValues="${tv(1)}"/><feFuncB type="table" tableValues="${tv(2)}"/></feComponentTransfer></filter>`;
  }
  // prenda pintada por la IA sobre esta misma clienta; el cabello vuelve a quedar por delante
  function paintedTop(p, P, e, g) {
    const t = p.top || { id: 'toalla' }, L = (towelCtx && e.cloth[t.id + '_spa']) || e.cloth[t.id] || e.cloth.toalla;
    // en el marco normal la toalla queda por debajo del encuadre (como en una foto real)
    if (!tallCtx && (t.id === 'toalla' || !L || L.y >= 520)) return '';
    const id = ART.uid(P + 'cw'), fixed = t.id === 'toalla' || !e.cloth[t.id], LH = tallCtx && longHair(p, e);
    let d = fixed ? '' : gmap(id + 'f', t.c || '#d98aa8', L.m), o = '';
    if (tallCtx) {
      // la parte de abajo (hombros, pecho y fondo) de esta misma imagen, fundida con el retrato
      d += `<linearGradient id="${id}lg" gradientUnits="userSpaceOnUse" x1="0" y1="${Y0}" x2="0" y2="${Y0 + 40}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="${id}lm" maskUnits="userSpaceOnUse" x="0" y="${Y0}" width="400" height="${H2 - Y0}"><rect x="0" y="${Y0}" width="400" height="${H2 - Y0}" fill="url(#${id}lg)"/></mask>`;
      o += lowImg(L, ` mask="url(#${id}lm)"`);
    }
    const hp = towelCtx ? null : tallCtx ? (LH ? LH.hx : L.hx) : g.hair;
    if (hp) d += `<clipPath id="${id}h"><path d="${hp}" clip-rule="evenodd"/></clipPath>`;
    o += `<image href="${src(L.img)}" x="${L.x}" y="${L.y}" width="${L.w}" height="${L.h}" preserveAspectRatio="none"${fixed ? '' : ` filter="url(#${id}f)"`}/>`;
    if (hp) o += `<g clip-path="url(#${id}h)">${base(g)}${tallCtx && !LH ? lowImg(L) : ''}</g>`;
    if (LH) o += `<image href="${src(LH.img)}" x="0" y="${LH.y}" width="400" height="${H2 - LH.y}" preserveAspectRatio="none"/>`;
    return `<defs>${d}</defs>` + o;
  }
  const hasTop = (p, id) => { const e = ent(p); return !!(e && e.cloth && e.cloth[id]); };
  ART.clothes = (p, P) => {
    const e = ent(p), g = e && geo(p);
    if (g && e.cloth && (tallCtx || (p.top && e.cloth[p.top.id]))) return paintedTop(p, P, e, g);
    if (g && p.top && p.top.id === 'toalla') return '';
    if (!g || !g.body) return clO(p, P);
    // los tirantes suben hasta pasar por encima del hombro pintado (el recorte del cuerpo los corta en la silueta)
    const T = ART.TOPS.tirantes, s0 = T.straps;
    T.straps = [['M142 500 C140 480 134 452 120 410'], ['M258 500 C260 480 266 452 280 410']];
    const inner = clO(p, P); T.straps = s0;
    if (!inner) return inner;
    const id = ART.uid(P + 'ab');
    return `<defs><clipPath id="${id}c"><path d="${g.body}" fill-rule="evenodd"/></clipPath><g id="${id}g">${inner}</g>
      <filter id="${id}w" x="0" y="0" width="1" height="1"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>
      <mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="520"><use href="#${id}g" filter="url(#${id}w)"/></mask>
      <filter id="${id}s" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="1.45" intercept="-.08"/><feFuncG type="linear" slope="1.45" intercept="-.08"/><feFuncB type="linear" slope="1.45" intercept="-.08"/></feComponentTransfer><feGaussianBlur stdDeviation="1.2"/></filter>
      ${blur(id + 'e', .7)}</defs>
      <g clip-path="url(#${id}c)"><g filter="url(#${id}e)"><use href="#${id}g"/></g><image href="${href(g)}" width="400" height="520" preserveAspectRatio="none" mask="url(#${id}m)" filter="url(#${id}s)" opacity=".85"${BL('multiply')}/></g>`;
  };
  // accesorios pintados: cada pieza va en el punto del rostro, cuello o cabello de esta clienta
  const EAR = { perlas: [12, .5], diamantes: [12, .5], aros: [30, .05], candelabro: [26, .04] };
  const acc = (k, x, y, w, ex = '') => { const a = ACCART[k]; return `<image href="${DATAURL.get(a.img) || a.img}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(w * a.ar)}" preserveAspectRatio="none"${ex}/>`; };
  function paintedAcc(p, P, g) {
    const a = p.acc || {}, A = g.A, has = k => typeof ACCART !== 'undefined' && !!ACCART[k];
    let o = '', rest = {};
    if (a.ear) {
      if (has(a.ear) && EAR[a.ear]) {
        const [w, t] = EAR[a.ear], h = w * ACCART[a.ear].ar;
        o += acc(a.ear, 97 - w / 2, 291 - h * t, w) + `<g transform="matrix(-1 0 0 1 608 0)">${acc(a.ear, 304 - w / 2, 291 - h * t, w)}</g>`;
      } else rest.ear = a.ear;
    }
    if (a.neck) {
      const k = a.neck === 'perlas' ? 'perlasN' : a.neck, nk = A.nk || [142, 259], nk2 = A.nk2 || [137, 264];
      if (!has(k)) rest.neck = a.neck;
      else if (k === 'choker') { const w = nk[1] - nk[0] + 10; o += acc(k, (nk[0] + nk[1]) / 2 - w / 2, 397, w); }
      else { const w = nk2[1] - nk2[0] + (k === 'perlasN' ? 22 : 14); o += acc(k, (nk2[0] + nk2[1]) / 2 - w / 2, 417, w); }
    }
    if (a.face) { if (has(a.face)) { const w = 204, h = w * ACCART[a.face].ar; o += acc(a.face, 98, A.eyeL[1] + 2 - h * .5, w); } else rest.face = a.face; }
    if (a.head) {
      const k = a.head;
      if (!has(k)) rest.head = k;
      else if (k === 'tiara') { const w = 128, h = w * ACCART.tiara.ar; o += acc(k, 136, 106 - h, w); }
      else if (k === 'diadema') {
        // la diadema sólo se ve sobre el cabello: los extremos se esconden detrás del pelo, junto a las orejas
        const id = ART.uid(P + 'hd');
        let d = gmap(id, a.headC || '#c93d6f', ACCART.diadema.m || .6) + `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="196" x2="0" y2="244"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="520"><rect width="400" height="520" fill="url(#${id}g)"/></mask>`;
        if (g.hair) d += `<clipPath id="${id}c"><path d="${g.hair}" clip-rule="evenodd"/></clipPath>`;
        o += `<defs>${d}</defs><g mask="url(#${id}m)"${g.hair ? ` clip-path="url(#${id}c)"` : ''}>` + acc(k, 74, 54, 252, ` filter="url(#${id})"`) + '</g>';
      }
      else if (k === 'mono') o += `<g transform="rotate(20 292 112)">${acc(k, 292 - 34, 112 - 34 * ACCART.mono.ar, 68)}</g>`;
      else if (k === 'flor') o += acc(k, 98 - 22, 176 - 22 * ACCART.flor.ar, 44);
    }
    return { o, rest };
  }
  const accO = ART.accessories;
  ART.accessories = (p, P) => {
    const g = ent(p) && geo(p);
    if (!g) return accO(p, P);
    const { o, rest } = paintedAcc(p, P, g);
    let v = '';
    if (Object.keys(rest).length) {
      const a = Object.assign({}, rest); if (a.ear) { v += `<g transform="translate(200 297) scale(.91 1) translate(-200 -285)">${accO(Object.assign({}, p, { acc: { ear: a.ear } }), P + 'e')}</g>`; delete a.ear; }
      if (Object.keys(a).length) v += accO(Object.assign({}, p, { acc: a }), P);
    }
    return v + o;
  };
  /* ---------- cabello enredado: nudos con hebras que se cruzan y mechones sueltos ---------- */
  function tangle(p, P) {
    const t = p.tangle; if (!t || !t.knots || !p.art) return '';
    const base = (ART.HAIRC[p.hair.color] || [0, '#7a4a30'])[1], dkc = ART.dk(base, .6), ltc = ART.lt(base, .42), mid = ART.dk(base, .25);
    const live = t.knots.filter(k => (k.v || 0) < .98); if (!live.length) return '';
    const avg = t.knots.reduce((a, k) => a + (1 - (k.v || 0)), 0) / t.knots.length, id = ART.uid(P + 'tg');
    let o = `<defs><clipPath id="${id}"><path d="${ART.hairPaintPath(p)}" clip-rule="evenodd"/></clipPath></defs><g clip-path="url(#${id})">`;
    t.knots.forEach(k => {
      const v = 1 - (k.v || 0); if (v < .03) return; const r = ART.rng(k.seed), R = k.r; let g = '';
      const pt = q => [k.x + Math.cos(r() * 6.283) * R * q * (.4 + r() * .6), k.y + Math.sin(r() * 6.283) * R * q * (.4 + r() * .6)];
      for (let i = 0; i < 17; i++) {
        const a = pt(1), b = pt(1.15), c = pt(1.15), d = pt(1), e = pt(.9), col = i % 3 === 0 ? ltc : i % 3 === 1 ? dkc : mid, w = i % 3 === 2 ? 2.4 : 1.5;
        g += `<path d="M${f(a[0])} ${f(a[1])}C${f(b[0])} ${f(b[1])} ${f(c[0])} ${f(c[1])} ${f(d[0])} ${f(d[1])}S${f(e[0])} ${f(e[1])} ${f(a[0] + (r() - .5) * R)} ${f(a[1] + (r() - .5) * R)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${f(.55 + r() * .4)}"/>`;
      }
      g += `<ellipse cx="${k.x}" cy="${k.y}" rx="${f(R * .42)}" ry="${f(R * .27)}" transform="rotate(${f(r() * 180)} ${k.x} ${k.y})" fill="${dkc}" opacity=".5"/>`;
      g += `<ellipse cx="${f(k.x - R * .1)}" cy="${f(k.y - R * .08)}" rx="${f(R * .2)}" ry="${f(R * .1)}" fill="${ltc}" opacity=".35"/>`;
      o += `<g data-o="${P}tg" opacity="${f(v)}">${g}</g>`;
    });
    o += '</g>';
    // mechones sueltos que sobresalen de la silueta mientras haya nudos
    const fr = ART.rng(t.knots[0].seed + 7), fly = [[150, 62, -1], [186, 50, -1], [224, 50, 1], [258, 62, 1], [112, 104, -1], [288, 104, 1], [78, 190, -1], [322, 190, 1], [56, 340, -1], [344, 340, 1], [60, 450, -1], [340, 450, 1], [128, 76, -1], [272, 78, 1], [92, 150, -1], [308, 150, 1], [64, 260, -1], [336, 260, 1], [50, 395, -1], [350, 395, 1]];
    let w = ''; fly.forEach(([x, y, s]) => {
      const L = 24 + fr() * 18, bx = s * (8 + fr() * 16), by = -(L * (.45 + fr() * .45));
      w += `<path d="M${x} ${y}c${f(bx * .3)} ${f(by * .5)} ${f(bx * 1.4)} ${f(by * .6)} ${f(bx)} ${f(by)}" fill="none" stroke="${fr() < .5 ? ltc : mid}" stroke-width="1.05" stroke-linecap="round" opacity="${f(.65 + fr() * .25)}"/>`;
    });
    return o + `<g opacity="${f(Math.min(1, avg * 1.1))}">${w}</g>`;
  }
  /* ---------- herramientas (cursor) y productos de la bandeja pintados ---------- */
  const TA = typeof TOOLART !== 'undefined' ? TOOLART : {};
  const TSZ = { esponja: 56, algodon: 46 }, TDEF = '#e88aa8';
  const timg = (t, ex = '') => `<image href="${src(t.b)}" x="0" y="0" width="${t.w}" height="${t.h}" preserveAspectRatio="none"${ex}/>`;
  const ttint = (t, id) => t.t ? `<image href="${src(t.t)}" x="0" y="0" width="${t.w}" height="${t.h}" preserveAspectRatio="none" filter="url(#${id})"/>` : '';
  function toolArt(kind, color) {
    const t = TA[kind]; if (!t) return null;
    const S = TSZ[kind] || 94, k = S / Math.max(t.w, t.h), c = t.tx === .5 && t.ty === .5 ? [24, 24] : [5, 5];
    const id = ART.uid('tl'), x = c[0] - t.tx * t.w * k, y = c[1] - t.ty * t.h * k;
    return `<svg viewBox="0 0 100 100" width="100" height="100" style="overflow:visible"><defs>${t.t ? gmap(id, color || TDEF, t.m) : ''}</defs><g transform="translate(${f(x)} ${f(y)}) scale(${k.toFixed(4)})">${timg(t)}${ttint(t, id)}</g></svg>`;
  }
  function product(key, color) {
    const t = TA[key]; if (!t) return null;
    const id = ART.uid('pr');
    // el lápiz de cejas es negro y su punta es diminuta: lleva una muestra de color para distinguir los tonos
    const sw = key === 'p_lapiz' ? `<circle cx="${t.w * .24}" cy="${t.h * .78}" r="${t.w * .15}" fill="${color}" stroke="#fff" stroke-width="${t.w * .03}"/>` : '';
    return `<svg class="prod" viewBox="0 0 ${t.w} ${t.h}"><defs>${t.t ? gmap(id, color, t.m) : ''}</defs>${timg(t)}${ttint(t, id)}${sw}</svg>`;
  }
  // imagen pintada suelta (parches, pepino, tira nasal) centrada en cx,cy con ancho W y giro rot
  function prop(key, cx, cy, W, rot = 0) {
    const t = TA[key]; if (!t) return '';
    const H = W * t.h / t.w;
    return `<image href="${src(t.b)}" x="${f(-W / 2)}" y="${f(-H / 2)}" width="${f(W)}" height="${f(H)}" preserveAspectRatio="none" transform="translate(${f(cx)} ${f(cy)}) rotate(${rot})"/>`;
  }
  const hasProp = k => !!TA[k];
  const toolO = ART.tool;
  ART.tool = (k, c) => toolArt(k, c) || toolO(k, c);
  return { ent, geo, base, preload, hasTop, product, prop, hasProp, tangle, canTall, H2, setTowel: t => { towelCtx = !!t; }, setTall: t => { tallCtx = !!t; }, faceClip: p => { const g = geo(p, true); return g ? [{ d: g.face + ' ' + g.holes + ' ' + g.lipHole, rule: 'evenodd' }] : null; } };
})();
