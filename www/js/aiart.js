'use strict';
/* Ceci's Fashion - capa interactiva sobre el arte pintado del elenco (CAST).
   Las clientas son ilustraciones; aqui se pinta encima lo que cambia al jugar:
   maquillaje, pestañas, cejas, tinte, imperfecciones y cuidados de la piel. */
const AIA = (() => {
  const f = n => Math.round(n * 10) / 10;
  const MIR = 'matrix(-1 0 0 1 400 0)';
  const BL = m => ` style="mix-blend-mode:${m}"`;
  const DATAURL = new Map();
  let towelCtx = false;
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
  function preload() {
    const urls = [];
    Object.values(CAST).forEach(c => ['spa', 'open', 'long'].forEach(k => c[k] && urls.push(c[k].img)));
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
    let o = `<defs><clipPath id="${id}c"><path d="${g.face}"/></clipPath>
      <radialGradient id="${id}r"><stop offset="0" stop-color="#e0544f" stop-opacity=".75"/><stop offset="1" stop-color="#e0544f" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}g" cx=".5" cy=".45" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${id}d"><stop offset="0" stop-color="#6a4a6e" stop-opacity=".7"/><stop offset="1" stop-color="#6a4a6e" stop-opacity="0"/></radialGradient></defs><g clip-path="url(#${id}c)">`;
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
    let o = `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="60" x2="0" y2="520"><stop offset="0" stop-color="${C}"/><stop offset="${om ? .45 : 1}" stop-color="${C}"/><stop offset="1" stop-color="${O}"/></linearGradient>${blur(id + 'f', 1.2)}</defs>`;
    const d = `d="${g.hair}" fill-rule="evenodd" fill="url(#${id})" filter="url(#${id}f)"`;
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
    const prev = towelCtx; towelCtx = towel;
    let s = base(g) + `<g>${skinFx(p, P, g)}</g><g>${ART.imperf(p, P)}</g><g>${makeup(p, P, g)}</g><g>${eyes(p, P, open, g)}</g><g>${brows(p, g)}</g><g>${lips(p, P, g)}</g><g>${ART.extras(p)}</g>`;
    if (!towel) s += `<g>${hair(p, P, g)}</g>`;
    s += `<g>${ART.clothes(p, P)}</g><g>${ART.accessories(p, P)}</g>`;
    towelCtx = prev;
    return ART.svgDoc(s);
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
  ART.clothes = (p, P) => {
    const g = ent(p) && geo(p);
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
  // aretes: en el arte pintado el lóbulo queda un poco más adentro y más abajo
  const accO = ART.accessories;
  ART.accessories = (p, P) => {
    const a = (p && p.acc) || {};
    if (!ent(p) || !a.ear) return accO(p, P);
    return accO(Object.assign({}, p, { acc: Object.assign({}, a, { ear: null }) }), P) +
      `<g transform="translate(200 297) scale(.91 1) translate(-200 -285)">${accO(Object.assign({}, p, { acc: { ear: a.ear } }), P + 'e')}</g>`;
  };
  return { ent, geo, base, preload, setTowel: t => { towelCtx = !!t; }, faceClip: p => { const g = geo(p, true); return g ? [{ d: g.face + ' ' + g.holes + ' ' + g.lipHole, rule: 'evenodd' }] : null; } };
})();
