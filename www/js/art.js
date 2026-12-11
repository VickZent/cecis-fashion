'use strict';
/* Ceci's Fashion - motor de arte SVG (estilo semirrealista, sombreado airbrush) */
const ART = (() => {
  const f = n => Math.round(n * 10) / 10;
  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function h2r(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function r2h(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, t) { const A = h2r(a), B = h2r(b); return r2h(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
  const dk = (c, t) => mix(c, '#000000', t), lt = (c, t) => mix(c, '#ffffff', t);
  const MIR = 'matrix(-1 0 0 1 400 0)';
  function bez(p, t) { const u = 1 - t; return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0], u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]]; }
  function smooth(pts, move = true) {
    let d = move ? `M${f(pts[0][0])} ${f(pts[0][1])}` : `L${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d;
  }
  const mirC = c => c.map(([x, y]) => [400 - x, y]);
  let uidN = 0; const uid = p => (p || 'a') + (++uidN).toString(36);

  /* ---------- PALETAS ---------- */
  const SKIN = [
    { n: 'Porcelana', b: '#f6dccb', s: '#d9a991', l: '#fff3ea', lip: '#e0918d' },
    { n: 'Marfil', b: '#f0cdb2', s: '#d09b7d', l: '#fbe7d8', lip: '#d78983' },
    { n: 'Durazno', b: '#e6b893', s: '#c18762', l: '#f5d2b6', lip: '#c9796d' },
    { n: 'Miel', b: '#d39d72', s: '#a86d47', l: '#e8bc95', lip: '#b4695b' },
    { n: 'Canela', b: '#b98053', s: '#8c5a36', l: '#d29f75', lip: '#9b5548' },
    { n: 'Bronce', b: '#97623f', s: '#6c4228', l: '#b37d57', lip: '#7e4437' },
    { n: 'Cacao', b: '#73462c', s: '#4d2d1a', l: '#8e5d3e', lip: '#5f3128' },
    { n: 'Ébano', b: '#553222', s: '#361f13', l: '#6d4530', lip: '#4a2620' }
  ];
  const EYE = { cafeOsc: ['Café oscuro', '#4a2c1d'], cafe: ['Café', '#6e4428'], avellana: ['Avellana', '#8a6a2f'], miel: ['Miel', '#a8742a'], verde: ['Verde', '#5c7f47'], azul: ['Azul', '#4d7eaa'], gris: ['Gris', '#7c8c9b'], violeta: ['Violeta', '#7a5aa6'] };
  const HAIRC = {
    negro: ['Negro', '#231c1c'], castOsc: ['Castaño oscuro', '#3d2719'], castano: ['Castaño', '#6b4428'], caramelo: ['Caramelo', '#9a6535'], rubio: ['Rubio', '#d4ad6e'],
    pelirrojo: ['Cobrizo', '#a4462a'], cereza: ['Rojo cereza', '#a01d3a'], platino: ['Rubio platino', '#ece0c6'], plata: ['Plata', '#c6c6cf'],
    rosa: ['Rosa', '#e58fb4'], lila: ['Lila', '#a88ad8'], azul: ['Azul', '#4d74c4'], menta: ['Menta', '#7ccab5']
  };
  const BROWC = { rubio: ['Rubio', '#9a7448'], castano: ['Castaño', '#5a3a24'], oscuro: ['Oscuro', '#33221a'], negro: ['Negro', '#1c1515'], caoba: ['Caoba', '#6e2f22'], gris: ['Gris', '#6d6a6a'] };

  /* ---------- GEOMETRIA BASE (viewBox 400x520) ---------- */
  const FACE = 'M200 96 C262 96 306 136 310 200 C313 250 304 292 286 326 C266 362 234 388 200 390 C166 388 134 362 114 326 C96 292 87 250 90 200 C94 136 138 96 200 96 Z';
  const BODY = 'M158 320 C160 360 158 398 150 428 C118 446 62 454 28 472 C10 482 0 500 0 520 L400 520 C400 500 390 482 372 472 C338 454 282 446 250 428 C242 398 240 360 242 320 Z';
  const EAR = 'M93 210 C79 202 68 212 70 231 C72 252 78 270 89 283 C93 287 97 283 97 276 Z';
  const UL = 'M164 338 C172 333 182 325 192 326 C196 326.5 198 328.5 200 328.5 C202 328.5 204 326.5 208 326 C218 325 228 333 236 338 C224 339.5 212 339.5 200 340.5 C188 339.5 176 339.5 164 338 Z';
  const LL = 'M164 338 C176 340.5 188 341.5 200 341.5 C212 341.5 224 340.5 236 338 C231 351 217 361 200 361.5 C183 361 169 351 164 338 Z';
  const LIPS = 'M164 338 C172 333 182 325 192 326 C196 326.5 198 328.5 200 328.5 C202 328.5 204 326.5 208 326 C218 325 228 333 236 338 C231 351 217 361 200 361.5 C183 361 169 351 164 338 Z';
  const EYE_OPEN = 'M123 234 C131 219 164 215 178 230 C166 242 136 244 123 234 Z';
  const TOWEL = 'M68 238 C52 150 86 44 200 28 C314 44 348 150 332 238 C326 206 316 176 302 154 C278 130 242 120 200 120 C158 120 122 130 98 154 C84 176 74 206 68 238 Z';
  const BELOW_TOWEL = 'M0 520 L0 238 L70 238 C78 204 88 174 100 154 C124 130 160 121 200 121 C240 121 276 130 300 154 C312 174 322 204 330 238 L400 238 L400 520 Z';
  const EYE_HOLES = 'M118 233 C126 212 170 208 184 230 C170 248 132 250 118 233 Z M282 233 C274 212 230 208 216 230 C230 248 268 250 282 233 Z';
  const LIP_HOLE = 'M160 338 C172 328 186 322 200 325 C214 322 228 328 240 338 C234 356 218 366 200 366 C182 366 166 356 160 338 Z';

  function blurDefs(P) {
    return [1, 2, 3, 5, 8, 12].map(b => `<filter id="${P}b${b}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${b}"/></filter>`).join('');
  }
  const E = (P, cx, cy, rx, ry, fill, op, b, rot) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${op}"${b ? ` filter="url(#${P}b${b})"` : ''}${rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : ''}/>`;
  const SP = (P, d, col, w, op, b) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" opacity="${op}"${b ? ` filter="url(#${P}b${b})"` : ''}/>`;
  const both = s => s + `<g transform="${MIR}">${s}</g>`;

  /* ---------- FONDOS ---------- */
  function bg(kind) {
    const P = uid('g');
    let s = `<defs>${blurDefs(P)}`;
    if (kind === 'pillow') {
      s += `<linearGradient id="${P}pw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdfafb"/><stop offset=".6" stop-color="#f1eaed"/><stop offset="1" stop-color="#e3d9de"/></linearGradient></defs>
      <rect width="400" height="520" fill="url(#${P}pw)"/>
      ${SP(P, 'M-20 60 C80 100 120 20 220 70 C300 110 340 40 430 80', '#ffffff', 34, .8, 12)}
      ${SP(P, 'M-20 90 C80 130 120 50 220 100 C300 140 340 70 430 110', '#d8ccd2', 16, .45, 12)}
      ${SP(P, 'M-30 300 C30 260 40 380 10 460', '#ffffff', 30, .7, 12)}
      ${SP(P, 'M-10 330 C50 290 60 400 30 480', '#cfc2c9', 14, .4, 12)}
      ${SP(P, 'M430 280 C370 250 360 380 390 470', '#ffffff', 30, .7, 12)}
      ${SP(P, 'M410 310 C350 280 340 400 370 490', '#cfc2c9', 14, .4, 12)}
      ${SP(P, 'M40 10 C120 40 300 0 380 30', '#d5c9cf', 10, .35, 8)}`;
    } else if (kind === 'mirror') {
      s += `<radialGradient id="${P}m" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#fff4ef"/><stop offset=".6" stop-color="#f2d6d9"/><stop offset="1" stop-color="#d9b2bb"/></radialGradient></defs>
      <rect width="400" height="520" fill="url(#${P}m)"/>`;
      const r = rng(11);
      for (let i = 0; i < 16; i++) s += `<circle cx="${f(r() * 400)}" cy="${f(r() * 300)}" r="${f(8 + r() * 26)}" fill="${r() < .5 ? '#fff6e0' : '#ffd9e4'}" opacity="${f(.25 + r() * .4)}" filter="url(#${P}b${r() < .5 ? 5 : 8})"/>`;
    } else {
      s += `<linearGradient id="${P}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f9e4ea"/><stop offset="1" stop-color="#eec6d2"/></linearGradient></defs>
      <rect width="400" height="520" fill="url(#${P}s)"/>`;
      const r = rng(5);
      for (let i = 0; i < 12; i++) s += `<circle cx="${f(r() * 400)}" cy="${f(r() * 520)}" r="${f(10 + r() * 30)}" fill="#ffffff" opacity="${f(.15 + r() * .3)}" filter="url(#${P}b8)"/>`;
    }
    return svgDoc(s);
  }
  function svgDoc(inner, vb = '0 0 400 520') { return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}">${inner}</svg>`; }
  const toURL = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  /* ---------- CUERPO Y ROSTRO (capa estatica con desenfoques) ---------- */
  function bodyFace(p, P, opt = {}) {
    const s = SKIN[p.skin] || SKIN[1];
    const hl = mix(s.l, '#ffffff', p.skin > 4 ? .15 : .45);
    const warm = mix(s.lip, '#e07a7a', .4);
    let o = `<defs>${blurDefs(P)}
      <radialGradient id="${P}fg" gradientUnits="userSpaceOnUse" cx="200" cy="232" r="178" fx="198" fy="200"><stop offset="0" stop-color="${s.l}"/><stop offset=".46" stop-color="${s.b}"/><stop offset=".8" stop-color="${mix(s.b, s.s, .5)}"/><stop offset="1" stop-color="${s.s}"/></radialGradient>
      <linearGradient id="${P}ng" gradientUnits="userSpaceOnUse" x1="0" y1="320" x2="0" y2="520"><stop offset="0" stop-color="${s.s}"/><stop offset=".42" stop-color="${s.b}"/><stop offset="1" stop-color="${mix(s.b, s.l, .45)}"/></linearGradient>
      <linearGradient id="${P}eg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(s.b, s.s, .6)}"/><stop offset="1" stop-color="${s.b}"/></linearGradient>
      <clipPath id="${P}fc"><path d="${FACE}"/></clipPath><clipPath id="${P}bc"><path d="${BODY}"/></clipPath>
    </defs>`;
    // cuerpo
    o += `<path d="${BODY}" fill="url(#${P}ng)"/><g clip-path="url(#${P}bc)">
      ${E(P, 200, 380, 62, 30, s.s, .75, 8)}
      ${both(SP(P, 'M162 330 C162 370 160 400 154 428', s.s, 12, .35, 5) + SP(P, 'M166 352 C174 390 184 420 192 446', s.s, 5, .16, 3) + SP(P, 'M116 462 C140 452 168 452 188 459', s.s, 3.5, .38, 2) + SP(P, 'M114 455 C140 446 168 446 188 452', hl, 4, .35, 3) + E(P, 66, 478, 46, 11, hl, .35, 8, -12))}
      ${E(P, 200, 455, 9, 6, s.s, .35, 3)}
      ${E(P, 200, 500, 70, 30, hl, .18, 12)}
    </g>`;
    o += `<path d="M90 246 C76 140 128 66 200 66 C272 66 324 140 310 246 Z" fill="${mix(s.b, s.s, .55)}"/>`;
    // orejas
    const ear = `<path d="${EAR}" fill="url(#${P}eg)"/>${SP(P, 'M88 222 C78 219 76 236 81 250 C84 258 88 262 90 270', s.s, 2.4, .55, 1)}${E(P, 86, 279, 5, 4, hl, .3, 2)}`;
    o += both(ear);
    // rostro
    o += `<path d="${FACE}" fill="url(#${P}fg)"/><g clip-path="url(#${P}fc)">
      ${E(P, 200, opt.towel ? 126 : 104, 120, 20, s.s, .5, 8)}
      ${both(E(P, 96, 172, 18, 48, s.s, .35, 12) + E(P, 113, 300, 15, 48, s.s, .28, 12, -18) + E(P, 151, 222, 33, 16, s.s, .24, 8) + E(P, 181, 226, 8, 13, s.s, .3, 5)
      + SP(P, 'M186 228 C184 252 182 272 181 292', s.s, 7, .26, 3)
      + E(P, 190, 303, 5.6, 2.7, dk(s.s, .4), .75, 1, -12)
      + SP(P, 'M185 292 C176 296 176 307 187 309', dk(s.s, .2), 1.8, .5, 1)
      + E(P, 142, 263, 25, 11, hl, .28, 8, -14) + E(P, 151, 249, 20, 6, hl, .16, 3)
      + E(P, 137, 292, 32, 19, warm, .16, 12)
      + SP(P, 'M195 312 C194 318 194 322 194 327', s.s, 2, .22, 1)
      + E(P, 116, 340, 20, 30, s.s, .22, 12, 30))}
      ${E(P, 200, 305, 22, 7, s.s, .3, 3)}
      ${E(P, 200, 292, 7, 6, hl, .5, 3)}
      ${E(P, 200, 258, 4.5, 22, hl, .38, 3)}
      ${E(P, 200, 152, 48, 26, hl, .24, 12)}
      ${E(P, 200, 368, 22, 5, s.s, .38, 3)}
      ${E(P, 200, 378, 17, 7, hl, .25, 5)}
      ${E(P, 200, 322, 4, 6, hl, .22, 2)}
    </g>`;
    if (opt.towel) o += towelArt(P);
    return o;
  }

  function towelArt(P) {
    const c = '#f3a9c9', d = dk(c, .2), l = lt(c, .4);
    return `<defs>
      <radialGradient id="${P}tg" cx=".38" cy=".25" r=".85"><stop offset="0" stop-color="${l}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></radialGradient>
      <linearGradient id="${P}tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lt(c, .5)}"/><stop offset=".6" stop-color="${c}"/><stop offset="1" stop-color="${d}"/></linearGradient>
      <clipPath id="${P}tc"><path d="${TOWEL}"/></clipPath>
      <filter id="${P}tx1" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.35"/></filter>
      <filter id="${P}tx2" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.6 -1.2"/></filter>
    </defs>
    ${SP(P, 'M78 236 C84 192 102 158 122 142 C146 127 174 122 200 122 C226 122 254 127 278 142 C298 158 316 192 322 236', '#5a3040', 8, .28, 3)}
    <path d="${TOWEL}" fill="url(#${P}tg)"/>
    <g clip-path="url(#${P}tc)">
      <path d="M84 178 C104 118 150 76 214 58 C228 55 234 64 224 73 C170 98 128 134 108 182 Z" fill="${l}" opacity=".5" filter="url(#${P}b3)"/>
      ${SP(P, 'M108 182 C128 134 170 98 224 73', d, 3, .45, 2)}
      <path d="M320 172 C302 116 258 80 204 68 C194 70 196 80 204 84 C250 100 286 134 300 178 Z" fill="${d}" opacity=".35" filter="url(#${P}b3)"/>
      ${SP(P, 'M300 178 C286 134 250 100 204 84', lt(c, .6), 3, .5, 2)}
      ${SP(P, 'M74 236 C80 190 98 156 118 140 C142 124 172 118 200 118 C228 118 258 124 282 140 C302 156 320 190 326 236', `url(#${P}tb)`, 20, 1, 0)}
      ${SP(P, 'M80 220 C88 178 106 150 126 136 C150 124 176 116 200 116 C224 116 250 124 274 136 C294 150 312 178 320 220', d, 2.5, .35, 2)}
      <rect width="400" height="260" filter="url(#${P}tx1)" opacity=".2"/>
      <rect width="400" height="260" filter="url(#${P}tx2)" opacity=".35"/>
    </g>
    <ellipse cx="206" cy="58" rx="42" ry="23" transform="rotate(-12 206 58)" fill="url(#${P}tg)"/>
    ${SP(P, 'M172 62 C186 44 222 40 238 52', d, 3, .45, 2)}
    ${SP(P, 'M178 70 C196 58 224 58 240 66', l, 3, .55, 2)}
    ${E(P, 196, 48, 18, 7, '#ffffff', .35, 3, -12)}`;
  }

  /* ---------- CABELLO ---------- */
  const LEN = [395, 450, 505, 565];
  function edge(c, n, wave) {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n; let [x, y] = bez(c, t);
      if (wave) { const env = Math.min(1, Math.max(0, (t - .1) / .3)); x += wave.a * env * Math.sin((t * wave.fr + wave.ph) * Math.PI * 2); }
      pts.push([x, y]);
    }
    return pts;
  }
  function lock(P, L, R, o, r) {
    const N = 24, Lp = edge(L, N, o.wave), Rp = edge(R, N, o.wave);
    const le = Lp[N], re = Rp[N];
    let d = smooth(Lp);
    d += ` Q${f((le[0] + re[0]) / 2)} ${f(Math.max(le[1], re[1]) + (o.tip || 6))} ${f(re[0])} ${f(re[1])}`;
    d += smooth(Rp.slice().reverse(), false).replace(/^L[^C]*/, '') + ' Z';
    const id = uid(P + 'l');
    let s = `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${o.fill}"/><g clip-path="url(#${id})">`;
    const S = Math.round((o.strands || 26) * 1.25);
    for (let k = 0; k < S; k++) {
      const fr = Math.min(.98, Math.max(.02, (k + .5 + (r() - .5) * .9) / S));
      const i0 = Math.floor(r() * 3), i1 = N - Math.floor(r() * 4);
      const pts = [];
      for (let i = i0; i <= i1; i++) pts.push([Lp[i][0] + (Rp[i][0] - Lp[i][0]) * fr + (r() - .5) * 1.2, Lp[i][1] + (Rp[i][1] - Lp[i][1]) * fr]);
      if (pts.length < 2) continue;
      const light = r() < .45;
      s += `<path d="${smooth(pts)}" fill="none" stroke="${light ? '#ffffff' : '#000000'}" stroke-opacity="${light ? f(.05 + r() * .1) : f(.08 + r() * .14)}" stroke-width="${f(.4 + r() * .9)}"/>`;
    }
    if (o.curls) {
      for (let k = 0; k < o.curls; k++) {
        const t = .15 + r() * .85, fr = r(); const i = Math.round(t * N);
        const x = Lp[i][0] + (Rp[i][0] - Lp[i][0]) * fr, y = Lp[i][1] + (Rp[i][1] - Lp[i][1]) * fr, rr = 4 + r() * 5;
        s += `<path d="M${f(x - rr)} ${f(y)} a${f(rr)} ${f(rr * .8)} 0 1 1 ${f(rr * 1.6)} ${f(rr * .4)}" fill="none" stroke="${r() < .5 ? '#000' : '#fff'}" stroke-opacity=".2" stroke-width="1.2"/>`;
      }
    }
    if (o.shine) s += o.shine;
    s += `</g><path d="${d}" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="1"/>`;
    return s;
  }
  function hairFill(p, P, back) {
    const c = (HAIRC[p.hair.color] || HAIRC.castano)[1];
    const om = p.hair.ombre ? (HAIRC[p.hair.ombre] || [0, c])[1] : null;
    const Ly = LEN[p.hair.len ?? 1];
    const base = back ? dk(c, .32) : c, end = om ? (back ? dk(om, .3) : om) : base;
    return `<linearGradient id="${P}${back ? 'hb' : 'hf'}" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="${Ly}"><stop offset="0" stop-color="${dk(base, .14)}"/><stop offset=".32" stop-color="${base}"/><stop offset="${om ? .5 : .75}" stop-color="${om ? base : lt(base, .07)}"/><stop offset="1" stop-color="${end}"/></linearGradient>`;
  }
  const CAP = { L: [[199, 47], [138, 45], [84, 92], [81, 214]], R: [[199, 104], [168, 103], [112, 116], [99, 204]] };
  function sideLock(style, Ly) {
    if (style === 'bob') return { L: [[86, 168], [68, 250], [68, 332], [96, 376]], R: [[104, 166], [97, 240], [104, 320], [128, 368]], wave: null, tip: 4 };
    if (style === 'ondas') return { L: [[84, 168], [62, 250], [58, Ly - 90], [66, Ly]], R: [[104, 166], [96, 250], [102, Ly - 100], [114, Ly - 4]], wave: { a: 7, fr: 2.3, ph: .05 }, tip: 6 };
    if (style === 'rizos') return { L: [[80, 160], [42, 250], [36, Ly - 90], [50, Ly]], R: [[104, 166], [95, 250], [102, Ly - 100], [120, Ly]], wave: { a: 10, fr: 3.6, ph: .1 }, tip: 8, curls: 40 };
    return { L: [[85, 170], [71, 250], [66, Ly - 90], [70, Ly]], R: [[104, 168], [97, 250], [104, Ly - 100], [114, Ly - 4]], wave: null, tip: 6 };
  }
  function backPath(style, Ly) {
    if (style === 'bob') return 'M100 110 C60 150 54 260 60 330 C64 364 82 382 112 386 L288 386 C318 382 336 364 340 330 C346 260 340 150 300 110 C270 70 130 70 100 110 Z';
    if (style === 'chongo' || style === 'coleta' || style === 'trenza') return 'M96 150 C96 80 150 44 200 44 C250 44 304 80 304 150 C304 190 300 210 296 224 L104 224 C100 210 96 190 96 150 Z';
    const w = style === 'rizos' ? 26 : style === 'ondas' ? 44 : 52;
    return `M100 110 C58 150 ${w} 260 ${w + 2} 340 C${w + 4} 400 ${w - 2} ${Ly - 40} ${w} ${Ly} L${400 - w} ${Ly} C${402 - w} ${Ly - 40} ${396 - w} 400 ${398 - w} 340 C${400 - w} 260 342 150 300 110 C270 70 130 70 100 110 Z`;
  }
  function hairBack(p, P) {
    if (!p.hair) return '';
    const st = p.hair.style, Ly = LEN[p.hair.len ?? 1], r = rng((p.seed || 1) + 77);
    let s = `<defs>${hairFill(p, P, true)}</defs><path d="${backPath(st, Ly)}" fill="url(#${P}hb)"/>`;
    if (st === 'coleta') {
      s += `<defs>${hairFill(p, P + 'c', false)}</defs>` + lock(P, [[296, 92], [352, 122], [366, 262], [344, Ly]], [[288, 114], [326, 160], [334, 282], [318, Ly - 6]], { fill: `url(#${P}chf)`, strands: 22, tip: 8 }, r);
    }
    return s;
  }
  function hairFront(p, P) {
    if (!p.hair) return '';
    const st = p.hair.style, Ly = LEN[p.hair.len ?? 1], r = rng((p.seed || 1) + 13);
    const s0 = SKIN[p.skin] || SKIN[1];
    let s = `<defs>${hairFill(p, P, false)}<radialGradient id="${P}sh"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
    const fill = `url(#${P}hf)`;
    const shineL = `<ellipse cx="142" cy="92" rx="52" ry="15" transform="rotate(-32 142 92)" fill="url(#${P}sh)"/>`;
    const capWave = st === 'rizos' ? { a: 3, fr: 3, ph: 0 } : null;
    // largos frontales detras de la parte superior
    if (['liso', 'ondas', 'rizos', 'bob'].includes(st)) {
      const sl = sideLock(st, Ly);
      s += lock(P, sl.L, sl.R, { fill, wave: sl.wave, tip: sl.tip, curls: sl.curls, strands: 30 }, r);
      s += lock(P, mirC(sl.L), mirC(sl.R), { fill, wave: sl.wave ? { ...sl.wave, ph: sl.wave.ph + .5 } : null, tip: sl.tip, curls: sl.curls, strands: 30 }, r);
    }
    s += lock(P, CAP.L, CAP.R, { fill, wave: capWave, strands: 34, tip: 2, shine: shineL }, r);
    s += lock(P, mirC(CAP.L), mirC(CAP.R), { fill, wave: capWave, strands: 34, tip: 2, shine: `<ellipse cx="258" cy="92" rx="40" ry="12" transform="rotate(32 258 92)" fill="url(#${P}sh)"/>` }, r);
    if (['liso', 'ondas', 'rizos', 'bob', 'trenza'].includes(st)) s += `<path d="M200 50 C200.5 70 200.5 88 200 103" stroke="${s0.s}" stroke-width="1.6" stroke-opacity=".7" fill="none"/>`;
    if (st === 'chongo') {
      const c = (HAIRC[p.hair.color] || HAIRC.castano)[1];
      s += `<ellipse cx="200" cy="62" rx="24" ry="6" fill="${dk(c, .45)}"/><circle cx="200" cy="34" r="33" fill="${fill}"/>`;
      for (let k = 0; k < 9; k++) s += `<ellipse cx="200" cy="34" rx="${f(8 + k * 2.8)}" ry="${f(5 + k * 2.6)}" transform="rotate(${k * 37} 200 34)" fill="none" stroke="${k % 2 ? '#fff' : '#000'}" stroke-opacity="${k % 2 ? .14 : .22}" stroke-width="1.3"/>`;
      s += `<ellipse cx="190" cy="22" rx="14" ry="6" transform="rotate(-25 190 22)" fill="url(#${P}sh)"/>`;
      s += `<path d="M98 196 C94 214 96 232 92 246" stroke="${c}" stroke-width="1.4" fill="none" opacity=".8"/><path d="M302 196 C306 214 304 232 308 246" stroke="${c}" stroke-width="1.4" fill="none" opacity=".8"/>`;
    }
    if (st === 'coleta') {
      const c = (HAIRC[p.hair.color] || HAIRC.castano)[1];
      s += `<ellipse cx="292" cy="98" rx="9" ry="13" transform="rotate(30 292 98)" fill="${dk(c, .5)}"/>`;
    }
    if (st === 'trenza') {
      const c = (HAIRC[p.hair.color] || HAIRC.castano)[1], om = p.hair.ombre ? HAIRC[p.hair.ombre][1] : c;
      const path = [[100, 196], [92, 300], [114, 400], [120, Ly - 10]];
      const n = Math.max(6, Math.floor((Ly - 196) / 19));
      for (let i = 0; i < n; i++) {
        const t = i / n, [x, y] = bez(path, t), [x2, y2] = bez(path, Math.min(1, t + .02));
        const ang = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI - 90; const side = i % 2 ? 1 : -1;
        const w = 15 - t * 4, col = mix(c, om, t);
        s += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang)})"><ellipse cx="${side * 5}" cy="0" rx="${f(w)}" ry="${f(w * .62)}" transform="rotate(${side * 38})" fill="${col}"/><path d="M${side * -6} -4 Q${side * 5} -2 ${side * 14} 4" stroke="#000" stroke-opacity=".25" fill="none"/><path d="M${side * -4} -7 Q${side * 4} -6 ${side * 10} -1" stroke="#fff" stroke-opacity=".25" fill="none"/></g>`;
      }
      const [ex, ey] = bez(path, 1);
      s += `<ellipse cx="${f(ex)}" cy="${f(ey)}" rx="8" ry="4" fill="${dk(c, .5)}"/>`;
      s += lock(P, [[ex - 6, ey + 2], [ex - 10, ey + 12], [ex - 8, ey + 22], [ex - 4, ey + 30]], [[ex + 6, ey + 2], [ex + 10, ey + 12], [ex + 8, ey + 22], [ex + 6, ey + 30]], { fill: om !== c ? om : fill, strands: 8, tip: 4 }, r);
    }
    return s;
  }
  function hairPaintPath(p) {
    const st = p.hair.style, Ly = LEN[p.hair.len ?? 1];
    const c = 'M81 214 C84 92 138 45 199 47 L201 47 C262 45 316 92 319 214 L301 204 C288 116 232 103 201 104 L199 104 C168 103 112 116 99 204 Z';
    let s = c;
    if (['liso', 'ondas', 'rizos', 'bob'].includes(st)) {
      const sl = sideLock(st, Ly), L = sl.L, R = sl.R;
      const w = sl.wave ? sl.wave.a : 0;
      s += ` M${L[0][0] - w} ${L[0][1]} C${L[1][0] - w} ${L[1][1]} ${L[2][0] - w} ${L[2][1]} ${L[3][0] - w} ${L[3][1] + 8} L${R[3][0] + w} ${R[3][1] + 8} C${R[2][0] + w} ${R[2][1]} ${R[1][0] + w} ${R[1][1]} ${R[0][0] + w} ${R[0][1]} Z`;
      const ML = mirC(L), MR = mirC(R);
      s += ` M${ML[0][0] + w} ${ML[0][1]} C${ML[1][0] + w} ${ML[1][1]} ${ML[2][0] + w} ${ML[2][1]} ${ML[3][0] + w} ${ML[3][1] + 8} L${MR[3][0] - w} ${MR[3][1] + 8} C${MR[2][0] - w} ${MR[2][1]} ${MR[1][0] - w} ${MR[1][1]} ${MR[0][0] - w} ${MR[0][1]} Z`;
    }
    if (st === 'chongo') s += ' M167 34 A33 33 0 1 0 233 34 A33 33 0 1 0 167 34 Z';
    if (st === 'trenza') s += ` M84 196 L112 196 L136 ${Ly} L104 ${Ly} Z`;
    return s;
  }

  /* ---------- OJOS, CEJAS, PESTAÑAS ---------- */
  const LASH = {
    none: { len: 5.5, count: 13, w: .8 },
    natural: { len: 8, count: 16, w: .95 },
    clasicas: { len: 10.5, count: 20, w: 1.1 },
    volumen: { len: 12.5, count: 30, w: 1.25 },
    cateye: { len: 11, count: 24, w: 1.15, cat: 1 },
    muneca: { len: 13, count: 26, w: 1.2, doll: 1 },
    mega: { len: 16, count: 40, w: 1.45 },
    color: { len: 12.5, count: 28, w: 1.2, color: '#d9488e' },
    azul: { len: 12.5, count: 28, w: 1.2, color: '#2f63c9' },
    brillos: { len: 13, count: 30, w: 1.25, sparkle: 1 }
  };
  function lashSet(curve, open, key, seed) {
    const st = LASH[key] || LASH.none, r = rng(seed); let s = '';
    const col = st.color || '#1d1411';
    for (let i = 0; i < st.count; i++) {
      const t = Math.min(.98, Math.max(.02, (i + .5) / st.count + (r() - .5) / st.count * .7));
      const [x, y] = bez(curve, t);
      let len = st.len * (.6 + .4 * (1 - t));
      if (st.cat) len *= t < .35 ? 1 + (.35 - t) * 2.6 : .82;
      if (st.doll) len = st.len * (.72 + .38 * Math.sin(Math.PI * t));
      len *= .85 + r() * .3;
      let ux = -(.12 + .8 * (1 - t)), uy = open ? -1 : 1; const m = Math.hypot(ux, uy); ux /= m; uy /= m;
      const cx = x + ux * len * .6, cy = y + uy * len * .6;
      const ex = x + ux * len * 1.02 - (open ? .0 : 0), ey = y + uy * len - (open ? len * .28 : len * .32);
      s += `<path d="M${f(x)} ${f(y)} Q${f(cx)} ${f(cy)} ${f(ex)} ${f(ey)}" stroke="${col}" stroke-width="${f(st.w * (.75 + r() * .35))}" fill="none" stroke-linecap="round"/>`;
      if (st.sparkle && i % 4 === 0) s += `<circle cx="${f(ex)}" cy="${f(ey)}" r="1.1" fill="#fff"/>`;
    }
    return s;
  }
  const CLOSED_LINE = [[124, 233], [138, 243], [164, 243], [177, 231]];
  const OPEN_LINE = [[123, 234], [132, 219], [164, 215], [178, 230]];
  function eyeShadowShape(open) {
    return open ? 'M119 234 C124 204 170 198 184 228 L178 230 C164 215 132 219 123 234 Z' : 'M119 235 C125 212 170 206 182 231 C166 241 136 242 119 235 Z';
  }
  function eyeL(p, P, open, side) {
    const s = SKIN[p.skin] || SKIN[1];
    const ec = (EYE[p.eye] || EYE.cafe)[1];
    const mk = p.mk || {};
    let o = '';
    // sombra de ojos
    const sh = mk.shadow; const shv = sh && sh.v ? sh.v[side] : 0;
    if (sh && sh.c) {
      const g = uid(P + 'es');
      const y1 = open ? 230 : 238, y2 = open ? 200 : 210;
      const fillC = sh.c;
      o += `<defs><linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}"><stop offset="0" stop-color="${fillC}" stop-opacity=".95"/><stop offset=".55" stop-color="${fillC}" stop-opacity=".6"/><stop offset="1" stop-color="${fillC}" stop-opacity="0"/></linearGradient>
        <radialGradient id="${g}w"><stop offset="0" stop-color="${dk(fillC, .25)}" stop-opacity=".7"/><stop offset="1" stop-color="${dk(fillC, .25)}" stop-opacity="0"/></radialGradient></defs>
        <g id="${P}sh${side}" opacity="${f(Math.min(1, shv))}"><path d="${eyeShadowShape(open)}" fill="url(#${g})"/><ellipse cx="124" cy="${open ? 224 : 230}" rx="14" ry="10" fill="url(#${g}w)"/>`;
      if (sh.glitter) { const r = rng(91 + side); for (let i = 0; i < 22; i++) { const t = r(), [x, y] = bez(open ? OPEN_LINE : CLOSED_LINE, t); o += `<circle cx="${f(x + (r() - .5) * 6)}" cy="${f(y - 3 - r() * (open ? 18 : 10))}" r="${f(.5 + r() * .9)}" fill="#fff" opacity="${f(.5 + r() * .5)}"/>`; } }
      o += '</g>';
    }
    if (open) {
      const g = uid(P + 'ir');
      o += `<defs><radialGradient id="${g}"><stop offset="0" stop-color="${dk(ec, .55)}"/><stop offset=".35" stop-color="${ec}"/><stop offset=".75" stop-color="${lt(ec, .18)}"/><stop offset=".9" stop-color="${dk(ec, .35)}"/><stop offset="1" stop-color="${dk(ec, .6)}"/></radialGradient>
        <linearGradient id="${g}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cdbfbf"/><stop offset=".45" stop-color="#f5efed"/><stop offset="1" stop-color="#faf6f5"/></linearGradient>
        <clipPath id="${g}c"><path d="${EYE_OPEN}"/></clipPath></defs>
        ${`<path d="M124 224 C134 206 166 203 181 220" stroke="${s.s}" stroke-width="1.6" fill="none" opacity=".45"/>`}
        <path d="${EYE_OPEN}" fill="url(#${g}s)"/>
        <g clip-path="url(#${g}c)"><circle cx="151" cy="230.5" r="11" fill="url(#${g})"/>`;
      const r = rng(31);
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + r() * .3; o += `<path d="M${f(151 + Math.cos(a) * 5)} ${f(230.5 + Math.sin(a) * 5)} L${f(151 + Math.cos(a) * 10)} ${f(230.5 + Math.sin(a) * 10)}" stroke="${lt(ec, .35)}" stroke-width=".6" opacity=".45"/>`; }
      o += `<circle cx="151" cy="230.5" r="4.3" fill="#120c0b"/>
        <path d="M120 226 C132 214 164 211 180 226" stroke="#000" stroke-width="7" opacity=".22" fill="none"/>
        <circle cx="155" cy="226.5" r="2.5" fill="#fff" opacity=".95"/><circle cx="147.5" cy="234.5" r="1" fill="#fff" opacity=".6"/></g>
        <ellipse cx="175.5" cy="231" rx="2.6" ry="2" fill="#e6a6a2"/>
        <path d="M126 236 C140 243.5 164 241.5 176 232.5" stroke="${dk(s.s, .1)}" stroke-width="1" opacity=".5" fill="none"/>`;
      // pestañas inferiores
      const r2 = rng(17);
      for (let i = 0; i < 9; i++) { const t = .08 + i / 10, x = 128 + t * 46, y = 237.5 + Math.sin(t * Math.PI) * 4.5; o += `<path d="M${f(x)} ${f(y)} l${f(-1.2 - r2() * 1)} ${f(2 + r2() * 1.5)}" stroke="#2a1d18" stroke-width=".6" opacity=".7"/>`; }
    } else {
      const g = uid(P + 'lid');
      o += `<defs><radialGradient id="${g}"><stop offset="0" stop-color="${s.l}" stop-opacity=".55"/><stop offset="1" stop-color="${s.l}" stop-opacity="0"/></radialGradient></defs>
        <ellipse cx="151" cy="226" rx="27" ry="11" fill="url(#${g})"/>
        <path d="M126 223 C138 210 166 210 178 222" stroke="${s.s}" stroke-width="1.7" fill="none" opacity=".45"/>`;
    }
    // delineado
    const line = open ? OPEN_LINE : CLOSED_LINE;
    const lineD = `M${line[0][0]} ${line[0][1]} C${line[1][0]} ${line[1][1]} ${line[2][0]} ${line[2][1]} ${line[3][0]} ${line[3][1]}`;
    const lnr = mk.liner || 'none';
    o += `<path d="${lineD}" stroke="#2d201b" stroke-width="${open ? 2.6 : 2.2}" fill="none" stroke-linecap="round"/>`;
    if (lnr !== 'none') {
      const lc = mk.linerC || '#140d0c';
      const w = lnr === 'grueso' ? 4.2 : 2.8;
      o += `<path d="${lineD}" stroke="${lc}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
      const [ox, oy] = line[0];
      if (lnr === 'gato' || lnr === 'grafico') o += `<path d="M${ox + 3} ${oy - 1} L${ox - 15} ${oy - (open ? 13 : 9)} L${ox + 5} ${oy - (open ? 5 : 3)} Z" fill="${lc}"/>`;
      if (lnr === 'grafico') o += `<path d="M${ox + 8} ${oy - 9} C${ox} ${oy - 13} ${ox - 8} ${oy - 15} ${ox - 18} ${oy - 20}" stroke="${lc}" stroke-width="1.6" fill="none"/>`;
    }
    o += lashSet(line, open, (p.lashSide ? p.lashSide[side] : p.lashes) || 'none', (p.seed || 3) + side * 7);
    return o;
  }
  function eyes(p, P, open) {
    return `<g>${eyeL(p, P, open, 0)}</g><g transform="${MIR}">${eyeL(p, P, open, 1)}</g>`;
  }
  const BROW = {
    natural: { i: [181, 212], k: [140, 198], t: [116, 209], ti: 9, tk: 7, tt: 2.5 },
    arqueada: { i: [181, 212], k: [137, 193], t: [116, 211], ti: 8, tk: 6.5, tt: 2 },
    recta: { i: [181, 211], k: [140, 203], t: [116, 208], ti: 9, tk: 7.5, tt: 3 },
    gruesa: { i: [182, 213], k: [140, 197], t: [115, 209], ti: 12, tk: 10, tt: 4 },
    fina: { i: [180, 211], k: [140, 197], t: [117, 209], ti: 5, tk: 4, tt: 1.5 },
    laminada: { i: [182, 213], k: [140, 196], t: [115, 209], ti: 12, tk: 10.5, tt: 4, up: 1 }
  };
  function browL(p, side) {
    const b = p.brows || {}; const B = BROW[b.shape] || BROW.natural;
    const col = (BROWC[b.color] || BROWC.castano)[1];
    const tk = .62, I = B.i, K = B.k, T = B.t;
    const C = [(K[0] - (1 - tk) ** 2 * I[0] - tk * tk * T[0]) / (2 * (1 - tk) * tk), (K[1] - (1 - tk) ** 2 * I[1] - tk * tk * T[1]) / (2 * (1 - tk) * tk)];
    const Q = t => [(1 - t) ** 2 * I[0] + 2 * (1 - t) * t * C[0] + t * t * T[0], (1 - t) ** 2 * I[1] + 2 * (1 - t) * t * C[1] + t * t * T[1]];
    const th = t => t < tk ? B.ti + (B.tk - B.ti) * (t / tk) : B.tk + (B.tt - B.tk) * ((t - tk) / (1 - tk));
    const up = [], dn = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, [x, y] = Q(t), [x2, y2] = Q(Math.min(1, t + .01)), [x0, y0] = Q(Math.max(0, t - .01));
      let nx = (y2 - y0), ny = -(x2 - x0); const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m; if (ny > 0) { nx = -nx; ny = -ny; }
      const h = th(t) / 2; up.push([x + nx * h, y + ny * h]); dn.push([x - nx * h * .9, y - ny * h * .9]);
    }
    let o = `<path d="${smooth(up)}${smooth(dn.reverse(), false)} Z" fill="${col}" opacity="${f(.42 + (b.fillS ? b.fillS[side] : (b.fill ?? .4)) * .52)}"/>`;
    const r = rng(41 + side); const n = Math.round(46 * (b.shape === 'fina' ? .6 : b.shape === 'gruesa' || b.shape === 'laminada' ? 1.4 : 1));
    for (let i = 0; i < n; i++) {
      const t = r(); const [x, y] = Q(t); const h = th(t);
      const off = (r() - .5) * h * .9;
      let ang = t < .22 || B.up ? -1.25 - r() * .3 : Math.atan2(Q(Math.min(1, t + .05))[1] - y, Q(Math.min(1, t + .05))[0] - x) - .25;
      const L = 5 + r() * 4;
      o += `<path d="M${f(x + (r() - .5) * 2)} ${f(y + off + 1.5)} l${f(Math.cos(ang) * L)} ${f(Math.sin(ang) * L)}" stroke="${dk(col, .3)}" stroke-width="${f(.45 + r() * .45)}" opacity=".6" stroke-linecap="round"/>`;
    }
    return o;
  }
  function brows(p) {
    let o = `<g>${browL(p, 0)}</g><g transform="${MIR}">${browL(p, 1)}</g>`;
    const col = (BROWC[(p.brows || {}).color] || BROWC.castano)[1];
    (p.brows?.strays || []).forEach((h, i) => { if (!h.gone) o += `<path data-stray="${i}" d="M${h.x} ${h.y} l${f(Math.cos(h.a) * 7)} ${f(Math.sin(h.a) * 7)}" stroke="${dk(col, .2)}" stroke-width="1.4" stroke-linecap="round"/>`; });
    return o;
  }

  /* ---------- LABIOS ---------- */
  function lips(p, P) {
    const s = SKIN[p.skin] || SKIN[1]; const mk = p.mk || {};
    const g = uid(P + 'lp');
    let o = `<defs><linearGradient id="${g}u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.lip}"/><stop offset="1" stop-color="${dk(s.lip, .25)}"/></linearGradient>
      <radialGradient id="${g}l" cx=".5" cy=".35" r=".65"><stop offset="0" stop-color="${lt(s.lip, .18)}"/><stop offset=".7" stop-color="${s.lip}"/><stop offset="1" stop-color="${dk(s.lip, .15)}"/></radialGradient>
      <radialGradient id="${g}h"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
      <path d="${UL}" fill="url(#${g}u)"/><path d="${LL}" fill="url(#${g}l)"/>`;
    const lp = mk.lip;
    if (lp && lp.c) {
      const c = lp.c;
      o += `<defs><linearGradient id="${g}cu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${dk(c, .28)}"/></linearGradient>
        <radialGradient id="${g}cl" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="${lt(c, lp.metal ? .45 : .15)}"/><stop offset=".7" stop-color="${c}"/><stop offset="1" stop-color="${dk(c, .2)}"/></radialGradient></defs>
        <g id="${P}lipC" opacity="${f(Math.min(1, lp.v || 0) * (lp.sheer ? .45 : .96))}"><path d="${UL}" fill="url(#${g}cu)"/><path d="${LL}" fill="url(#${g}cl)"/></g>`;
    }
    o += `<path d="M164 338 C178 340.5 190 340.5 200 341.5 C210 340.5 222 340.5 236 338" stroke="${dk(lp && lp.v > .5 ? lp.c : s.lip, .5)}" stroke-width="1.3" fill="none" opacity=".75"/>
      <path d="M170 334 C180 328 190 325.5 196 327" stroke="#fff" stroke-width="1" opacity=".25" fill="none"/>
      <ellipse cx="200" cy="351" rx="${mk.gloss ? 15 : 11}" ry="${mk.gloss ? 5 : 3.6}" fill="url(#${g}h)" opacity="${mk.gloss ? 1 : .6}"/>
      ${mk.gloss ? `<ellipse cx="190" cy="333" rx="6" ry="1.6" fill="#fff" opacity=".55"/>` : ''}
      <circle cx="164.5" cy="338" r="1.6" fill="${dk(s.s, .3)}" opacity=".5"/><circle cx="235.5" cy="338" r="1.6" fill="${dk(s.s, .3)}" opacity=".5"/>`;
    return o;
  }

  /* ---------- PIEL, IMPERFECCIONES, MAQUILLAJE ---------- */
  function skinFx(p, P) {
    const s = SKIN[p.skin] || SKIN[1]; const mk = p.mk || {};
    const g = uid(P + 'sk');
    let o = `<defs><clipPath id="${g}c"><path d="${FACE}"/></clipPath>
      <radialGradient id="${g}r"><stop offset="0" stop-color="#d9605d" stop-opacity=".55"/><stop offset="1" stop-color="#d9605d" stop-opacity="0"/></radialGradient>
      <radialGradient id="${g}gl" cx=".5" cy=".42" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <radialGradient id="${g}dc"><stop offset="0" stop-color="#5a3a5e" stop-opacity=".55"/><stop offset="1" stop-color="#5a3a5e" stop-opacity="0"/></radialGradient></defs><g clip-path="url(#${g}c)">`;
    o += `<path id="${P}dull" d="${FACE}" fill="#8f8070" opacity="${f((p.dull || 0) * .3)}"/>`;
    o += `<g id="${P}red" opacity="${f(p.red || 0)}"><ellipse cx="160" cy="292" rx="34" ry="20" fill="url(#${g}r)"/><ellipse cx="240" cy="292" rx="34" ry="20" fill="url(#${g}r)"/><ellipse cx="200" cy="290" rx="20" ry="16" fill="url(#${g}r)"/><ellipse cx="200" cy="168" rx="40" ry="14" fill="url(#${g}r)"/></g>`;
    o += `<g id="${P}circ" opacity="${f(p.circles || 0)}"><ellipse cx="151" cy="250" rx="24" ry="8" fill="url(#${g}dc)"/><ellipse cx="249" cy="250" rx="24" ry="8" fill="url(#${g}dc)"/></g>`;
    o += `<path id="${P}found" d="${FACE}" fill="${lt(s.b, .1)}" opacity="${f((mk.found || 0) * .35)}"/>`;
    o += `<ellipse id="${P}glow" cx="200" cy="250" rx="120" ry="150" fill="url(#${g}gl)" opacity="${f(p.glow || 0)}"/>`;
    o += '</g>';
    return o;
  }
  function imperf(p, P) {
    const s = SKIN[p.skin] || SKIN[1]; let o = '';
    const g = uid(P + 'im');
    o += `<defs><radialGradient id="${g}p"><stop offset="0" stop-color="#d4554e" stop-opacity=".8"/><stop offset=".6" stop-color="#d4554e" stop-opacity=".35"/><stop offset="1" stop-color="#d4554e" stop-opacity="0"/></radialGradient>
      <radialGradient id="${g}w" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="${lt(mix(s.s, '#9a7556', .4), .25)}"/><stop offset="1" stop-color="${dk(mix(s.s, '#7a5a40', .5), .2)}"/></radialGradient></defs>`;
    (p.imp || []).forEach((m, i) => {
      if (m.state === 'gone') return;
      if (m.t === 'pimple') {
        if (m.state === 'mark') o += `<circle data-imp="${i}" cx="${m.x}" cy="${m.y}" r="5" fill="url(#${g}p)" opacity=".55"/>`;
        else o += `<g data-imp="${i}"><circle cx="${m.x}" cy="${m.y}" r="9" fill="url(#${g}p)"/><circle cx="${m.x}" cy="${m.y}" r="3.4" fill="${mix(s.b, '#e07a6e', .5)}"/><circle cx="${m.x}" cy="${m.y - .4}" r="1.9" fill="#fbf0cf"/><circle cx="${m.x - .8}" cy="${m.y - 1.2}" r=".7" fill="#fff"/></g>`;
      } else if (m.t === 'wart') {
        const r = rng(i + 5); let bumps = '';
        for (let k = 0; k < 7; k++) bumps += `<circle cx="${f(m.x + (r() - .5) * 6)}" cy="${f(m.y + (r() - .5) * 6)}" r="${f(.8 + r())}" fill="${lt(mix(s.s, '#9a7556', .4), .15)}" opacity=".8"/>`;
        o += `<g data-imp="${i}" opacity="${f(m.hp ?? 1)}"><ellipse cx="${m.x + 1}" cy="${m.y + 2}" rx="6" ry="4" fill="#000" opacity=".15"/><circle cx="${m.x}" cy="${m.y}" r="${f(4.8 * (m.hp ?? 1) + 1)}" fill="url(#${g}w)"/>${bumps}</g>`;
      } else if (m.t === 'black') {
        const r = rng(i + 9); let dots = '';
        for (let k = 0; k < 9; k++) dots += `<circle cx="${f(m.x + (r() - .5) * 14)}" cy="${f(m.y + (r() - .5) * 8)}" r="${f(.6 + r() * .7)}" fill="#3a2a22" opacity="${f(.5 + r() * .4)}"/>`;
        o += `<g data-imp="${i}">${dots}</g>`;
      }
    });
    return o + waxFx(p, P);
  }
  // depilación: vellitos finos en cada zona y la rojez que deja el jalón
  function waxFx(p, P) {
    const w = p.wax; if (!w || !w.spots) return '';
    const bc = (BROWC[(p.brows || {}).color] || [])[1] || '#4a3626', id = uid(P + 'wx');
    let o = `<defs><radialGradient id="${id}"><stop offset="0" stop-color="#df5a50" stop-opacity=".75"/><stop offset=".65" stop-color="#df5a50" stop-opacity=".3"/><stop offset="1" stop-color="#df5a50" stop-opacity="0"/></radialGradient></defs>`;
    w.spots.forEach(s => {
      if ((s.red || 0) > .02) o += `<circle cx="${s.x}" cy="${s.y}" r="${f(s.r * .95)}" fill="url(#${id})" opacity="${f(s.red * .8)}"/>`;
      if (!s.pulled) (s.hairs || []).forEach(h => { o += `<path d="M${f(h.x)} ${f(h.y)}q${f(h.cx)} ${f(h.cy)} ${f(h.dx)} ${f(h.dy)}" stroke="${bc}" stroke-width=".95" stroke-linecap="round" fill="none" opacity=".56"/>`; });
    });
    return o;
  }
  function makeup(p, P) {
    const mk = p.mk || {}; let o = '';
    const g = uid(P + 'mk');
    const bl = mk.blush; const hlv = mk.hl || 0, ct = mk.contour || 0;
    o += `<defs><radialGradient id="${g}b"><stop offset="0" stop-color="${bl && bl.c || '#e88a9a'}" stop-opacity=".62"/><stop offset=".6" stop-color="${bl && bl.c || '#e88a9a'}" stop-opacity=".25"/><stop offset="1" stop-color="${bl && bl.c || '#e88a9a'}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${g}h"><stop offset="0" stop-color="${mk.hlC || '#fff6df'}" stop-opacity=".85"/><stop offset="1" stop-color="${mk.hlC || '#fff6df'}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${g}c"><stop offset="0" stop-color="#6b4430" stop-opacity=".4"/><stop offset="1" stop-color="#6b4430" stop-opacity="0"/></radialGradient></defs>`;
    o += `<g id="${P}ct" opacity="${f(ct)}"><ellipse cx="118" cy="300" rx="16" ry="40" transform="rotate(-25 118 300)" fill="url(#${g}c)"/><ellipse cx="282" cy="300" rx="16" ry="40" transform="rotate(25 282 300)" fill="url(#${g}c)"/></g>`;
    const bv = bl && bl.v ? bl.v : [0, 0];
    o += `<ellipse id="${P}bl0" cx="137" cy="290" rx="38" ry="24" transform="rotate(-16 137 290)" fill="url(#${g}b)" opacity="${f(bv[0])}"/>`;
    o += `<ellipse id="${P}bl1" cx="263" cy="290" rx="38" ry="24" transform="rotate(16 263 290)" fill="url(#${g}b)" opacity="${f(bv[1])}"/>`;
    o += `<g id="${P}hl" opacity="${f(hlv)}"><ellipse cx="143" cy="264" rx="24" ry="9" transform="rotate(-15 143 264)" fill="url(#${g}h)"/><ellipse cx="257" cy="264" rx="24" ry="9" transform="rotate(15 257 264)" fill="url(#${g}h)"/><ellipse cx="200" cy="262" rx="4.5" ry="20" fill="url(#${g}h)"/><ellipse cx="200" cy="323" rx="6" ry="3" fill="url(#${g}h)"/></g>`;
    return o;
  }
  function extras(p) {
    let o = '';
    const x = p.extras || {};
    if (x.patches) {
      o += `<defs><linearGradient id="ptg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe7a8"/><stop offset=".5" stop-color="#e2b75a"/><stop offset="1" stop-color="#c8963e"/></linearGradient></defs>`;
      const PA = typeof AIA !== 'undefined' && AIA.hasProp('p_parches1');
      x.patches.forEach((on, i) => { if (on && PA) o += `<g class="pop-in">${AIA.prop('p_parches' + (i + 1), i ? 255 : 145, 252, 38, i ? 90 : -90)}</g>`; else if (on) o += `<g transform="${i ? MIR + ' ' : ''}translate(-5 0)" class="pop-in"><path d="M120 243 C128 264 170 264 184 238 C172 247 134 251 120 243 Z" fill="url(#ptg)" opacity=".92"/><path d="M128 250 C142 258 162 257 174 248" stroke="#fff" stroke-width="1.4" opacity=".6" fill="none"/></g>`; });
    }
    if (x.cucumber) {
      o += `<defs><radialGradient id="cug"><stop offset="0" stop-color="#e8f4c4"/><stop offset=".72" stop-color="#c5e08c"/><stop offset=".86" stop-color="#9cc464"/><stop offset=".92" stop-color="#4f7d32"/><stop offset="1" stop-color="#3b6426"/></radialGradient></defs>`;
      if (typeof AIA !== 'undefined' && AIA.hasProp('p_pepino')) [146, 254].forEach((cx, i) => { o += `<g class="drop-in">${AIA.prop('p_pepino', cx, 230, 52, i ? 70 : 0)}</g>`; }); else
      [146, 254].forEach(cx => { let seeds = ''; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; seeds += `<ellipse cx="${f(cx + Math.cos(a) * 9)}" cy="${f(230 + Math.sin(a) * 9)}" rx="2.2" ry="1.2" transform="rotate(${f(a * 180 / Math.PI)} ${f(cx + Math.cos(a) * 9)} ${f(230 + Math.sin(a) * 9)})" fill="#f6fbe6" opacity=".8"/>`; } o += `<g class="drop-in"><circle cx="${cx}" cy="230" r="24" fill="url(#cug)"/>${seeds}<ellipse cx="${cx - 7}" cy="221" rx="8" ry="4" fill="#fff" opacity=".4"/></g>`; });
    }
    if (x.strip && typeof AIA !== 'undefined' && AIA.hasProp('p_tira')) o += `<g class="pop-in">${AIA.prop('p_tira', 200, 280, 60, 180)}</g>`; else if (x.strip) o += `<g class="pop-in" transform="translate(0 -12)"><path d="M180 268 C186 262 214 262 220 268 L224 300 C214 306 186 306 176 300 Z" fill="#f4eee4" stroke="#d9cdbd" stroke-width="1"/><path d="M186 272 L214 272" stroke="#fff" opacity=".7"/></g>`;
    return o;
  }

  /* ---------- ROPA ---------- */
  function fabricDefs(P, c, kind) {
    let d = `<linearGradient id="${P}fa" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dk(c, .22)}"/><stop offset=".3" stop-color="${lt(c, kind === 'satin' ? .22 : .08)}"/><stop offset=".5" stop-color="${c}"/><stop offset=".72" stop-color="${lt(c, kind === 'satin' ? .2 : .06)}"/><stop offset="1" stop-color="${dk(c, .25)}"/></linearGradient>`;
    if (kind === 'terry') d += `<pattern id="${P}pt" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.2" fill="#000" opacity=".06"/><circle cx="4" cy="3.8" r="1" fill="#fff" opacity=".6"/></pattern>`;
    if (kind === 'rib') d += `<pattern id="${P}pt" width="6" height="10" patternUnits="userSpaceOnUse"><rect width="3" height="10" fill="#000" opacity=".1"/><rect x="3" width="1" height="10" fill="#fff" opacity=".15"/></pattern>`;
    if (kind === 'sequin') d += `<pattern id="${P}pt" width="7" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="2.1" fill="#fff" opacity=".35"/><circle cx="5.5" cy="5" r="2.1" fill="#000" opacity=".15"/><circle cx="1.5" cy="1.4" r=".7" fill="#fff" opacity=".9"/></pattern>`;
    if (kind === 'lace') d += `<pattern id="${P}pt" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3" fill="none" stroke="#fff" stroke-width=".7" opacity=".45"/><circle cx="0" cy="0" r="1.2" fill="#fff" opacity=".4"/></pattern>`;
    return d;
  }
  const TOPS = {
    toalla: { k: 'terry', d: 'M0 520 L0 486 C60 476 120 471 200 473 C280 471 340 476 400 486 L400 520 Z', extra: 'M0 488 C70 478 130 474 200 476 C270 474 330 478 400 488' },
    tirantes: { k: 'satin', d: 'M0 520 L0 506 C40 502 90 497 140 497 C160 506 180 512 200 512 C220 512 240 506 260 497 C310 497 360 502 400 506 L400 520 Z', straps: [['M150 432 C148 460 144 480 142 498'], ['M250 432 C252 460 256 480 258 498']] },
    strapless: { k: 'satin', d: 'M0 520 L0 494 C50 486 108 482 150 486 C168 474 186 472 200 482 C214 472 232 474 250 486 C292 482 350 486 400 494 L400 520 Z' },
    hombros: { k: 'satin', d: 'M0 466 C60 474 130 484 200 486 C270 484 340 474 400 466 L400 520 L0 520 Z', ruffle: 1 },
    cuello: { k: 'rib', d: 'M156 382 C178 392 222 392 244 382 L252 432 C290 450 350 456 378 470 C396 480 400 500 400 520 L0 520 C0 500 4 480 22 470 C50 456 110 450 148 432 Z' },
    blazer: { k: 'plain', d: 'M150 432 C110 448 50 456 22 470 C4 480 0 500 0 520 L174 520 L168 470 L150 440 Z M250 432 C290 448 350 456 378 470 C396 480 400 500 400 520 L226 520 L232 470 L250 440 Z', inner: 'M150 436 C168 470 184 488 200 498 C216 488 232 470 250 436 L250 520 L150 520 Z' },
    halter: { k: 'satin', d: 'M0 520 L0 512 C70 506 120 504 150 506 L164 404 C172 410 178 414 180 418 C186 450 194 482 200 500 C206 482 214 450 220 418 C222 414 228 410 236 404 L250 506 C280 504 330 506 400 512 L400 520 Z' },
    corset: { k: 'sequin', d: 'M0 520 L0 494 C50 488 108 484 150 488 C168 476 186 474 200 486 C214 474 232 476 250 488 C292 484 350 488 400 494 L400 520 Z' },
    lentejuelas: { k: 'sequin', d: 'M0 520 L0 500 C40 488 80 470 120 452 C150 440 168 436 176 434 L232 506 C300 504 350 506 400 512 L400 520 Z' },
    encaje: { k: 'lace', d: 'M0 520 L0 474 C60 470 120 462 150 450 C168 470 186 478 200 480 C214 478 232 470 250 450 C280 462 340 470 400 474 L400 520 Z' }
  };
  function clothes(p, P) {
    const t = p.top; if (!t || !TOPS[t.id]) return '';
    const T = TOPS[t.id], c = t.id === 'toalla' ? '#f7f2f1' : (t.c || '#d98aa8');
    let o = `<defs>${fabricDefs(P, c, T.k)}</defs>`;
    if (T.inner) o += `<path d="${T.inner}" fill="${t.c2 || '#f6efe9'}"/><path d="${T.inner}" fill="none" stroke="#000" stroke-opacity=".08"/>`;
    if (T.straps) T.straps.forEach(s => { o += `<path d="${s[0]}" stroke="${dk(c, .1)}" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="${s[0]}" stroke="#fff" stroke-opacity=".35" stroke-width="1.2" fill="none"/>`; });
    o += `<path d="${T.d}" fill="url(#${P}fa)"/>`;
    if (T.k !== 'plain' && T.k !== 'satin') o += `<path d="${T.d}" fill="url(#${P}pt)"/>`;
    if (T.k === 'satin') o += `<path d="${T.d}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.4"/>`;
    o += `<path d="${T.d}" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="1"/>`;
    if (T.extra) o += `<path d="${T.extra}" stroke="#d9d0cc" stroke-width="2" fill="none"/>`;
    if (T.ruffle) { let r = 'M0 466'; for (let x = 0; x <= 400; x += 20) { const y = 466 + 20 * Math.sin(x / 400 * Math.PI) * 1.0; r += ` Q${x + 10} ${f(y + 9)} ${x + 20} ${f(466 + 20 * Math.sin((x + 20) / 400 * Math.PI))}`; } o += `<path d="${r}" stroke="${lt(c, .3)}" stroke-width="3" fill="none" opacity=".8"/>`; }
    if (t.id === 'blazer') o += `<path d="M150 440 L168 470 L160 486 L174 520" stroke="${dk(c, .35)}" stroke-width="2" fill="none"/><path d="M250 440 L232 470 L240 486 L226 520" stroke="${dk(c, .35)}" stroke-width="2" fill="none"/><circle cx="182" cy="512" r="3" fill="#d6b46a"/>`;
    if (t.id === 'cuello') o += `<path d="M156 382 C178 392 222 392 244 382" stroke="${dk(c, .3)}" stroke-width="2" fill="none"/>`;
    return o;
  }

  /* ---------- ACCESORIOS ---------- */
  function accessories(p, P) {
    const a = p.acc || {}; let o = '';
    const g = uid(P + 'ac');
    o += `<defs><radialGradient id="${g}pe" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f1e8e2"/><stop offset="1" stop-color="#c9bdb6"/></radialGradient>
      <linearGradient id="${g}go" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe9a6"/><stop offset=".45" stop-color="#d7ac52"/><stop offset="1" stop-color="#9b7330"/></linearGradient>
      <linearGradient id="${g}si" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#c8ccd6"/><stop offset="1" stop-color="#8a8f9c"/></linearGradient></defs>`;
    const earL = (s) => s + `<g transform="${MIR}">${s}</g>`;
    if (a.ear === 'perlas') o += earL(`<circle cx="88" cy="285" r="4.4" fill="url(#${g}pe)"/>`);
    if (a.ear === 'aros') o += earL(`<circle cx="86" cy="296" r="12" fill="none" stroke="url(#${g}go)" stroke-width="2.8"/>`);
    if (a.ear === 'diamantes') o += earL(`<circle cx="88" cy="284" r="3.6" fill="url(#${g}si)"/><path d="M88 277 L89 283 L95 284 L89 285 L88 291 L87 285 L81 284 L87 283 Z" fill="#fff" class="twinkle"/>`);
    if (a.ear === 'candelabro') o += earL(`<circle cx="88" cy="284" r="2.6" fill="url(#${g}go)"/><path d="M88 286 L88 300" stroke="url(#${g}go)" stroke-width="1.2"/><path d="M80 300 L96 300" stroke="url(#${g}go)" stroke-width="1.4"/><path d="M80 300 C77 308 80 314 80 314 C80 314 83 308 80 300 Z" fill="#e4b8c8" stroke="#b9875a" stroke-width=".6"/><path d="M88 300 C84 312 88 322 88 322 C88 322 92 312 88 300 Z" fill="#f3d2de" stroke="#b9875a" stroke-width=".6"/><path d="M96 300 C93 308 96 314 96 314 C96 314 99 308 96 300 Z" fill="#e4b8c8" stroke="#b9875a" stroke-width=".6"/>`);
    if (a.neck === 'choker') o += `<path d="M157 400 C178 412 222 412 243 400" stroke="#1d1416" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M160 398 C180 408 220 408 240 398" stroke="#fff" stroke-opacity=".18" stroke-width="1.5" fill="none"/><rect x="196.5" y="407" width="7" height="6" rx="1.5" fill="url(#${g}si)"/><circle cx="200" cy="420" r="6.2" fill="none" stroke="url(#${g}si)" stroke-width="2.4"/>`;
    if (a.neck === 'perlas') { let s = ''; for (let i = 0; i <= 22; i++) { const t = i / 22, x = 150 + 100 * t, y = 438 + Math.sin(t * Math.PI) * 40; s += `<circle cx="${f(x)}" cy="${f(y)}" r="3.8" fill="url(#${g}pe)"/>`; } o += s; }
    if (a.neck === 'cadena') o += `<path d="M156 432 C170 470 186 484 200 488 C214 484 230 470 244 432" stroke="url(#${g}go)" stroke-width="1.4" fill="none"/><path d="M200 490 C196 484 189 487 190 493 C191 498 200 504 200 504 C200 504 209 498 210 493 C211 487 204 484 200 490 Z" fill="url(#${g}go)"/>`;
    if (a.face === 'lentes') o += `<g opacity=".93"><rect x="116" y="212" width="70" height="42" rx="18" fill="#1b1417"/><rect x="214" y="212" width="70" height="42" rx="18" fill="#1b1417"/><path d="M186 226 C194 220 206 220 214 226" stroke="#1b1417" stroke-width="4" fill="none"/><path d="M116 224 L92 220 M284 224 L308 220" stroke="#1b1417" stroke-width="4"/><path d="M124 220 L146 246 M222 220 L244 246" stroke="#fff" stroke-opacity=".22" stroke-width="5"/></g>`;
    if (a.head === 'diadema') o += `<path d="M90 172 C94 70 306 70 310 172" stroke="${a.headC || '#c93d6f'}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M96 150 C110 80 290 80 304 150" stroke="#fff" stroke-opacity=".3" stroke-width="2" fill="none"/>`;
    if (a.head === 'tiara') o += `<path d="M140 104 L154 84 L166 100 L182 70 L200 96 L218 70 L234 100 L246 84 L260 104 C230 96 170 96 140 104 Z" fill="url(#${g}si)" stroke="#8a8f9c" stroke-width=".8"/><circle cx="200" cy="86" r="4" fill="#e85c8c"/><circle cx="182" cy="80" r="2.4" fill="#7fc8f0"/><circle cx="218" cy="80" r="2.4" fill="#7fc8f0"/><path d="M200 78 l1 5 5 1 -5 1 -1 5 -1 -5 -5 -1 5 -1 Z" fill="#fff" class="twinkle"/>`;
    if (a.head === 'mono') o += `<g transform="translate(292 112) rotate(20)"><path d="M0 0 C-22 -18 -30 2 -24 12 C-18 20 -6 10 0 0 Z" fill="#e05d8f"/><path d="M0 0 C22 -18 30 2 24 12 C18 20 6 10 0 0 Z" fill="#e05d8f"/><circle r="5" fill="#c23e72"/><path d="M-18 -6 C-12 -8 -6 -4 -3 0" stroke="#fff" stroke-opacity=".4" fill="none"/></g>`;
    if (a.head === 'flor') { let s = '<g transform="translate(98 176)">'; for (let k = 0; k < 6; k++) s += `<ellipse cx="0" cy="-9" rx="6" ry="10" transform="rotate(${k * 60})" fill="#fbd3e0" stroke="#e59ab4" stroke-width=".6"/>`; s += '<circle r="4.5" fill="#f2c45a"/></g>'; o += s; }
    return o;
  }

  /* ---------- RETRATO COMPLETO (estatico) ---------- */
  function portrait(p, opt = {}) {
    const P = uid('pt');
    const towel = !!opt.towel, open = opt.eyes !== 'closed';
    let s = '';
    if (opt.bg) s += `<image href="${toURL(bg(opt.bg))}" width="400" height="520"/>`;
    if (!towel) s += hairBack(p, P + 'k');
    s += bodyFace(p, P, { towel });
    s += dynInner(p, P + 'd', { towel, open, noTowelHair: towel });
    return svgDoc(s);
  }
  function dynInner(p, P, o) {
    let s = `<g>${skinFx(p, P)}</g><g>${imperf(p, P)}</g><g>${makeup(p, P)}</g><g>${eyes(p, P, o.open)}</g><g>${brows(p)}</g><g>${lips(p, P)}</g><g>${extras(p)}</g><g>${clothes(p, P)}</g>`;
    if (!o.towel) s += `<g>${hairFront(p, P)}</g>`;
    s += `<g>${accessories(p, P)}</g>`;
    return s;
  }

  /* ---------- MANO (uñas) ---------- */
  const FINGERS = [
    { x: 160, y: 340, a: -10, L: 150, w: 34 },
    { x: 202, y: 333, a: -2, L: 166, w: 35 },
    { x: 242, y: 337, a: 6, L: 152, w: 33 },
    { x: 279, y: 352, a: 17, L: 118, w: 28 },
    { x: 140, y: 425, a: -50, L: 118, w: 38 }
  ];
  function nailPath(shape, nw, yc, ye) {
    const h = nw / 2, base = `M${f(-h)} ${f(yc - 4)} Q0 ${f(yc + 5)} ${f(h)} ${f(yc - 4)}`;
    switch (shape) {
      case 'cuadrada': return base + ` L${f(h)} ${f(ye + 3)} Q${f(h)} ${f(ye)} ${f(h - 3)} ${f(ye)} L${f(-h + 3)} ${f(ye)} Q${f(-h)} ${f(ye)} ${f(-h)} ${f(ye + 3)} Z`;
      case 'almendra': return base + ` L${f(h)} ${f(ye + nw * .9)} Q${f(nw * .42)} ${f(ye + nw * .1)} 0 ${f(ye)} Q${f(-nw * .42)} ${f(ye + nw * .1)} ${f(-h)} ${f(ye + nw * .9)} Z`;
      case 'stiletto': return base + ` L${f(h)} ${f(ye + nw * 1.2)} Q${f(nw * .28)} ${f(ye + nw * .4)} 0 ${f(ye - 4)} Q${f(-nw * .28)} ${f(ye + nw * .4)} ${f(-h)} ${f(ye + nw * 1.2)} Z`;
      case 'coffin': return base + ` L${f(nw * .32)} ${f(ye)} L${f(-nw * .32)} ${f(ye)} Z`;
      default: return base + ` L${f(h)} ${f(ye + nw * .35)} A${f(h)} ${f(nw * .4)} 0 0 0 ${f(-h)} ${f(ye + nw * .35)} Z`;
    }
  }
  function nailGeo(i, n) {
    const F = FINGERS[i]; const ext = [3, 12, 24][n.len ?? 0];
    const nw = F.w * .7, yc = -F.L + F.w * 1.18, ye = -F.L + F.w * .1 - ext;
    return { F, nw, yc, ye, d: nailPath(n.shape || 'redonda', nw, yc, ye) };
  }
  function hand(p, P, o = {}) {
    const s = SKIN[p.skin] || SKIN[1], n = p.nails || {};
    let out = `<defs><linearGradient id="${P}fi" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${s.s}"/><stop offset=".3" stop-color="${s.b}"/><stop offset=".55" stop-color="${s.l}"/><stop offset="1" stop-color="${s.s}"/></linearGradient>
      <radialGradient id="${P}hb" cx=".45" cy=".3" r=".8"><stop offset="0" stop-color="${s.l}"/><stop offset=".6" stop-color="${s.b}"/><stop offset="1" stop-color="${s.s}"/></radialGradient>
      <linearGradient id="${P}tw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8dce6"/><stop offset="1" stop-color="#eab9ca"/></linearGradient>
      <pattern id="${P}tp" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.1" fill="#fff" opacity=".5"/><circle cx="4" cy="4" r=".9" fill="#c98aa0" opacity=".25"/></pattern></defs>
      <rect width="400" height="520" fill="url(#${P}tw)"/><rect width="400" height="520" fill="url(#${P}tp)"/>
      <ellipse cx="215" cy="500" rx="190" ry="60" fill="#b9788f" opacity=".25"/>`;
    const fingerSvg = i => {
      const F = FINGERS[i], w = F.w, L = F.L;
      const fp = `M${-w / 2} 24 L${f(-w * .46)} ${f(-L + w * .5)} A${f(w * .46)} ${f(w * .5)} 0 0 1 ${f(w * .46)} ${f(-L + w * .5)} L${w / 2} 24 Z`;
      const G = nailGeo(i, n);
      let nail = '';
      const painted = n.painted ? n.painted[i] : 0;
      const nat = '#f2cfc6';
      nail += `<path d="${G.d}" fill="${nat}"/><path d="M${f(-G.nw / 2)} ${f(-L + w * .22)} L${f(G.nw / 2)} ${f(-L + w * .22)}" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>`;
      if (n.old && !(n.cleaned && n.cleaned[i])) {
        nail += `<path d="${G.d}" fill="${n.old}" opacity=".95"/><circle cx="${f(-G.nw * .15)}" cy="${f(G.ye + 6)}" r="3.5" fill="${nat}"/><circle cx="${f(G.nw * .2)}" cy="${f(G.ye + 10)}" r="2.6" fill="${nat}"/><path d="M${f(G.nw * .3)} ${f(G.ye + 2)} l-4 6 4 3" fill="${nat}"/>`;
      }
      if (painted > 0 && n.color) {
        const cid = uid(P + 'nc');
        const top = G.ye - 6, bot = G.yc + 6, hgt = (bot - top) * Math.min(1, painted);
        nail += `<clipPath id="${cid}"><rect x="-30" y="${f(bot - hgt)}" width="60" height="${f(hgt)}"/></clipPath><g clip-path="url(#${cid})"><path d="${G.d}" fill="${n.color}"/>`;
        if (n.decor === 'cromo') nail += `<path d="${G.d}" fill="url(#chrome)" opacity=".75"/>`;
        nail += '</g>';
      }
      if (painted >= 1 && n.decor && n.decored && n.decored[i]) nail += decorSvg(n.decor, G, P, i);
      nail += `<path d="M${f(-G.nw * .28)} ${f(G.yc - 8)} Q${f(-G.nw * .32)} ${f((G.yc + G.ye) / 2)} ${f(-G.nw * .12)} ${f(G.ye + 6)}" stroke="#fff" stroke-width="2" stroke-opacity=".55" fill="none" stroke-linecap="round"/>`;
      nail += `<path d="${G.d}" fill="none" stroke="#000" stroke-opacity=".12"/>`;
      return `<g data-finger="${i}" transform="translate(${F.x} ${F.y}) rotate(${F.a})"><path d="${fp}" fill="url(#${P}fi)"/><path d="M${f(-w * .26)} ${f(-L * .4)} Q0 ${f(-L * .4 + 3)} ${f(w * .26)} ${f(-L * .4)}" stroke="${s.s}" stroke-width="1.2" opacity=".5" fill="none"/><path d="M${f(-w * .22)} ${f(-L * .69)} Q0 ${f(-L * .69 + 2.5)} ${f(w * .22)} ${f(-L * .69)}" stroke="${s.s}" stroke-width="1" opacity=".45" fill="none"/>${nail}</g>`;
    };
    out += `<defs><linearGradient id="chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#c9d3e8"/><stop offset=".5" stop-color="#ffffff"/><stop offset=".7" stop-color="#b6a3d8"/><stop offset="1" stop-color="#f3d3ec"/></linearGradient></defs>`;
    out += fingerSvg(4);
    out += `<path d="M150 520 C146 470 138 430 132 392 C126 362 132 342 146 334 C170 326 250 324 290 340 C302 350 304 370 298 392 C292 430 286 470 282 520 Z" fill="url(#${P}hb)"/>`;
    out += `<path d="M166 350 C180 380 190 420 194 470 M206 346 C214 380 222 420 224 470 M244 350 C246 390 250 430 250 470" stroke="${s.s}" stroke-width="3" opacity=".18" fill="none"/>`;
    [0, 1, 2, 3].forEach(i => out += fingerSvg(i));
    out += `<ellipse cx="190" cy="350" rx="70" ry="14" fill="${s.l}" opacity=".25"/>`;
    if (o.uv) out += `<g class="uv"><path d="M30 300 C30 120 370 120 370 300 Z" fill="#8b5cf6" opacity=".18"/><path d="M40 300 C40 140 360 140 360 300" stroke="#c4b5fd" stroke-width="6" fill="none" opacity=".7"/></g>`;
    return out;
  }
  function decorSvg(d, G, P, i) {
    const cx = 0, cy = (G.yc + G.ye) / 2;
    switch (d) {
      case 'frances': return `<clipPath id="${P}fr${i}"><path d="${G.d}"/></clipPath><g clip-path="url(#${P}fr${i})"><path d="M-20 ${f(G.ye + (G.yc - G.ye) * .28)} Q0 ${f(G.ye + (G.yc - G.ye) * .38)} 20 ${f(G.ye + (G.yc - G.ye) * .28)} L20 ${f(G.ye - 10)} L-20 ${f(G.ye - 10)} Z" fill="#fffaf6"/></g>`;
      case 'glitter': { const r = rng(i + 3); let s = `<clipPath id="${P}gl${i}"><path d="${G.d}"/></clipPath><g clip-path="url(#${P}gl${i})">`; for (let k = 0; k < 22; k++) s += `<circle cx="${f((r() - .5) * G.nw)}" cy="${f(G.ye + r() * (G.yc - G.ye))}" r="${f(.5 + r() * .9)}" fill="${r() < .5 ? '#fff' : '#f6d36b'}"/>`; return s + '</g>'; }
      case 'corazones': return `<path d="M0 ${f(cy + 3)} C-6 ${f(cy - 2)} -5 ${f(cy - 7)} 0 ${f(cy - 4)} C5 ${f(cy - 7)} 6 ${f(cy - 2)} 0 ${f(cy + 3)} Z" fill="#fff"/>`;
      case 'puntos': return `<circle cx="-3" cy="${f(cy - 5)}" r="1.8" fill="#fff"/><circle cx="3" cy="${f(cy + 1)}" r="1.8" fill="#fff"/><circle cx="-3" cy="${f(cy + 7)}" r="1.8" fill="#fff"/>`;
      case 'gemas': return `<path d="M0 ${f(G.yc - 14)} l5 5 -5 5 -5 -5 Z" fill="#cfeefc" stroke="#7fb8d8" stroke-width=".6"/><circle cx="-5" cy="${f(G.yc - 4)}" r="1.6" fill="#fff"/><circle cx="5" cy="${f(G.yc - 4)}" r="1.6" fill="#fff"/>`;
      case 'flores': { let s = `<g transform="translate(0 ${f(cy)})">`; for (let k = 0; k < 5; k++) s += `<ellipse cx="0" cy="-3.2" rx="2" ry="3.2" transform="rotate(${k * 72})" fill="#fff"/>`; return s + '<circle r="1.6" fill="#f2c45a"/></g>'; }
      default: return '';
    }
  }
  function nailCenter(i, n) { const G = nailGeo(i, n); const F = G.F; const a = F.a * Math.PI / 180; const ly = (G.yc + G.ye) / 2; return [F.x - ly * Math.sin(a), F.y + ly * Math.cos(a)]; }

  /* ---------- SALON (vista principal) ---------- */
  function floorQuads(cb) {
    const rows = [266, 276, 289, 306, 328, 356, 392, 440];
    const vpx = 200, vpy = 120;
    const X = (xb, y) => vpx + (xb - vpx) * (y - vpy) / (440 - vpy);
    let s = '';
    for (let r = 0; r < rows.length - 1; r++) for (let c = -8; c < 9; c++) {
      const xb0 = c * 70 - 360 + 200, xb1 = xb0 + 70, y0 = rows[r], y1 = rows[r + 1];
      s += cb(`M${f(X(xb0, y0))} ${y0} L${f(X(xb1, y0))} ${y0} L${f(X(xb1, y1))} ${y1} L${f(X(xb0, y1))} ${y1} Z`, r, c);
    }
    return s;
  }
  function room(st, opt = {}) {
    const P = uid('rm'); const lv = st.locale || 1;
    let s = `<defs>${blurDefs(P)}
      <linearGradient id="${P}sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".25" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
      <linearGradient id="${P}gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe9a6"/><stop offset=".5" stop-color="#d4a84f"/><stop offset="1" stop-color="#9b7330"/></linearGradient>
      <linearGradient id="${P}glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef6fb"/><stop offset=".5" stop-color="#cfe1ee"/><stop offset="1" stop-color="#e9f1f7"/></linearGradient>
      <linearGradient id="${P}chr" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d929c"/><stop offset=".4" stop-color="#f4f6f9"/><stop offset="1" stop-color="#7c818c"/></linearGradient>`;
    // papel tapiz
    const W = st.wall || 'liso';
    const WP = {
      liso: `<pattern id="${P}wp" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#ecdfd8"/></pattern>`,
      rayas: `<pattern id="${P}wp" width="36" height="40" patternUnits="userSpaceOnUse"><rect width="36" height="40" fill="#f9e3ea"/><rect width="12" height="40" fill="#f2c7d4"/><rect x="14" width="2" height="40" fill="#fff" opacity=".6"/></pattern>`,
      damasco: `<pattern id="${P}wp" width="56" height="74" patternUnits="userSpaceOnUse"><rect width="56" height="74" fill="#ead2dc"/><path d="M28 8 C36 20 44 24 48 37 C44 50 36 54 28 66 C20 54 12 50 8 37 C12 24 20 20 28 8 Z" fill="#dcb8c8"/><path d="M28 22 C32 30 36 32 38 37 C36 42 32 44 28 52 C24 44 20 42 18 37 C20 32 24 30 28 22 Z" fill="#ead2dc"/><circle cx="28" cy="37" r="3" fill="#d2a9bb"/><circle cx="0" cy="0" r="4" fill="#dcb8c8"/><circle cx="56" cy="74" r="4" fill="#dcb8c8"/></pattern>`,
      floral: `<pattern id="${P}wp" width="48" height="48" patternUnits="userSpaceOnUse"><rect width="48" height="48" fill="#fdf1f4"/><g transform="translate(12 12)">${[0, 72, 144, 216, 288].map(a => `<ellipse cy="-4" rx="3" ry="4.6" transform="rotate(${a})" fill="#f2a9bf"/>`).join('')}<circle r="2" fill="#f6cf6b"/></g><g transform="translate(36 36) scale(.8)">${[0, 72, 144, 216, 288].map(a => `<ellipse cy="-4" rx="3" ry="4.6" transform="rotate(${a})" fill="#c9b2e6"/>`).join('')}<circle r="2" fill="#f6cf6b"/></g><path d="M20 30 q6 -2 8 -8" stroke="#9cc49a" stroke-width="1.6" fill="none"/></pattern>`,
      marmol: `<pattern id="${P}wp" width="200" height="200" patternUnits="userSpaceOnUse"><rect width="200" height="200" fill="#f4f1ee"/><path d="M0 40 C40 60 60 20 110 50 C150 74 170 40 200 60" stroke="#cfc6c0" stroke-width="1.4" fill="none"/><path d="M0 140 C50 120 80 170 130 150 C160 138 180 160 200 150" stroke="#d9d0ca" stroke-width="1" fill="none"/><path d="M60 0 C70 40 50 70 80 120" stroke="#e0d8d2" fill="none"/></pattern>`,
      lila: `<pattern id="${P}wp" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="#ece3f7"/><circle cx="8" cy="8" r="3" fill="#d8c8ef"/><circle cx="23" cy="23" r="3" fill="#d8c8ef"/></pattern>`,
      deco: `<pattern id="${P}wp" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#173a35"/><path d="M0 40 A20 20 0 0 1 40 40 M6 40 A14 14 0 0 1 34 40 M12 40 A8 8 0 0 1 28 40 M-20 20 A20 20 0 0 1 20 20 M20 20 A20 20 0 0 1 60 20" stroke="#cda55a" stroke-width="1" fill="none" opacity=".8"/></pattern>`
    };
    s += (WP[W] || WP.liso) + '</defs>';
    s += `<rect width="400" height="270" fill="url(#${P}wp)"/><rect width="400" height="270" fill="url(#${P}sh)"/>`;
    // arquitectura por local
    if (lv === 1) {
      s += `<g opacity=".85"><rect x="0" y="0" width="84" height="64" fill="#b86b52"/>${Array.from({ length: 8 }, (_, r) => `<path d="M0 ${r * 8} H84" stroke="#e9d5c8" stroke-width="1.2"/>` + Array.from({ length: 4 }, (_, c) => `<path d="M${c * 22 + (r % 2) * 11} ${r * 8} v8" stroke="#e9d5c8" stroke-width="1.2"/>`).join('')).join('')}<path d="M84 0 C76 20 92 40 70 64 L0 64" fill="none" stroke="#c9b8ab" stroke-width="2"/></g>`;
      s += `<path d="M330 20 L336 40 L330 52 L338 70" stroke="#a89488" stroke-width="1.2" fill="none" opacity=".6"/>`;
      s += `<g><rect x="34" y="92" width="74" height="70" fill="url(#${P}glass)" stroke="#d8d2cc" stroke-width="5"/><path d="M52 92 V162 M71 92 V162 M90 92 V162" stroke="#9a948e" stroke-width="2.5"/></g>`;
    }
    if (lv >= 2) s += `<rect x="0" y="196" width="400" height="74" fill="#ffffff" opacity=".55"/>${[20, 120, 220, 320].map(x => `<rect x="${x}" y="206" width="60" height="52" rx="3" fill="none" stroke="#fff" stroke-width="2.5"/><rect x="${x}" y="206" width="60" height="52" rx="3" fill="none" stroke="#000" stroke-opacity=".08" stroke-width="1" transform="translate(1.5 1.5)"/>`).join('')}<rect x="0" y="192" width="400" height="6" fill="#fff"/>`;
    if (lv === 2) s += `<g><rect x="30" y="64" width="90" height="100" fill="url(#${P}glass)" stroke="#fff" stroke-width="6"/><path d="M75 64 V164 M30 114 H120" stroke="#fff" stroke-width="4"/><path d="M22 56 C40 90 34 140 22 176 L18 176 L18 56 Z M128 56 C110 90 116 140 128 176 L132 176 L132 56 Z" fill="#f1a3bd"/><rect x="14" y="52" width="122" height="6" rx="3" fill="#c9a06a"/></g>`;
    if (lv >= 3) s += `<rect x="0" y="0" width="400" height="12" fill="${lv >= 4 ? `url(#${P}gold)` : '#ffffff'}"/><rect x="0" y="12" width="400" height="3" fill="#000" opacity=".08"/>`;
    if (lv === 3) s += `<g><path d="M28 176 V96 A48 48 0 0 1 124 96 V176 Z" fill="url(#${P}glass)" stroke="#fff" stroke-width="6"/><path d="M76 48 V176 M28 120 H124" stroke="#fff" stroke-width="4"/></g>`;
    if (lv >= 4) {
      s += `<g><path d="M22 180 V90 A56 56 0 0 1 134 90 V180 Z" fill="${lv === 5 ? '#26324f' : `url(#${P}glass)`}" stroke="url(#${P}gold)" stroke-width="6"/>`;
      if (lv === 5) { s += `<path d="M28 176 V150 H40 V130 H52 V156 H62 V120 H76 V160 H88 V140 H100 V166 H112 V136 H128 V176 Z" fill="#141c33"/>`; const r = rng(8); for (let i = 0; i < 20; i++) s += `<rect x="${f(30 + r() * 96)}" y="${f(126 + r() * 44)}" width="2.4" height="3" fill="#f7d77a" opacity=".85"/>`; s += `<circle cx="104" cy="74" r="8" fill="#fbf3d0"/>`; }
      s += `<path d="M78 34 V180 M22 120 H134" stroke="url(#${P}gold)" stroke-width="3"/></g>`;
      s += `<path d="M10 24 C40 60 30 150 6 190 L0 190 L0 24 Z M146 24 C116 60 126 150 150 190 L156 190 L156 24 Z" fill="#b83a64" opacity=".92"/><rect x="0" y="18" width="160" height="8" rx="4" fill="url(#${P}gold)"/>`;
      s += `<rect x="0" y="0" width="14" height="270" fill="#f7f1ea"/><rect x="386" y="0" width="14" height="270" fill="#f7f1ea"/><rect x="0" y="0" width="14" height="270" fill="url(#${P}sh)"/><rect x="386" y="0" width="14" height="270" fill="url(#${P}sh)"/>`;
    }
    // letrero neon
    s += `<g class="neon"><text x="${lv >= 4 ? 262 : 240}" y="${lv === 1 ? 32 : 40}" text-anchor="middle" font-family="'Bodoni Moda', Georgia, serif" font-style="italic" font-size="${lv >= 3 ? 26 : 22}" fill="#ff7fb0" filter="url(#${P}b3)" opacity=".9">Ceci's Fashion</text><text x="${lv >= 4 ? 262 : 240}" y="${lv === 1 ? 32 : 40}" text-anchor="middle" font-family="'Bodoni Moda', Georgia, serif" font-style="italic" font-size="${lv >= 3 ? 26 : 22}" fill="#fff4f8">Ceci's Fashion</text></g>`;
    // piso
    const FL = st.floor || 'cemento';
    s += `<rect x="0" y="266" width="400" height="174" fill="${{ cemento: '#bcb3ad', madera: '#b07a4b', ajedrez: '#e9e4df', marmol: '#f2eeea', rosa: '#e9aac0', dorado: '#1d1a1c' }[FL] || '#bcb3ad'}"/>`;
    if (FL === 'madera') s += floorQuads((d, r, c) => `<path d="${d}" fill="${['#a8703f', '#b98252', '#9c6838', '#c08a58'][(r * 3 + c + 40) % 4]}" stroke="#7a4f2a" stroke-width=".6"/>`);
    if (FL === 'ajedrez') s += floorQuads((d, r, c) => `<path d="${d}" fill="${(r + c) % 2 ? '#2a2527' : '#f3efea'}"/>`);
    if (FL === 'marmol') s += floorQuads((d, r, c) => `<path d="${d}" fill="${(r + c) % 2 ? '#f4f1ee' : '#e9e3dd'}" stroke="#d8d0c8" stroke-width=".6"/>`);
    if (FL === 'dorado') s += floorQuads((d, r, c) => `<path d="${d}" fill="${(r + c) % 2 ? '#1f1c1e' : '#2b2729'}" stroke="#c49a4e" stroke-width=".8"/>`);
    if (FL === 'cemento') { const r = rng(4); for (let i = 0; i < 14; i++) s += `<ellipse cx="${f(r() * 400)}" cy="${f(280 + r() * 150)}" rx="${f(20 + r() * 40)}" ry="${f(4 + r() * 8)}" fill="#9d948e" opacity=".25"/>`; }
    if (FL === 'rosa') { const r = rng(2); for (let i = 0; i < 60; i++) s += `<circle cx="${f(r() * 400)}" cy="${f(270 + r() * 170)}" r="${f(1 + r() * 2)}" fill="#fff" opacity=".18"/>`; }
    s += `<rect x="0" y="262" width="400" height="8" fill="${lv >= 4 ? `url(#${P}gold)` : '#f6f1ec'}"/><rect x="0" y="270" width="400" height="30" fill="#000" opacity=".06"/>`;
    // alfombra
    const RG = st.rug || 'none';
    if (RG === 'redonda') s += `<ellipse cx="230" cy="372" rx="130" ry="30" fill="#f4b8cb"/><ellipse cx="230" cy="372" rx="116" ry="25" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 4"/>`;
    if (RG === 'pelo') { s += `<ellipse cx="230" cy="372" rx="136" ry="32" fill="#faf7f5"/>`; const r = rng(6); for (let i = 0; i < 70; i++) { const a = r() * Math.PI * 2, rr = r(); s += `<path d="M${f(230 + Math.cos(a) * 130 * rr)} ${f(372 + Math.sin(a) * 30 * rr)} l${f((r() - .5) * 6)} -5" stroke="#e5ddd8" stroke-width="1.2"/>`; } }
    if (RG === 'persa') s += `<rect x="100" y="344" width="260" height="56" rx="4" fill="#8e2643"/><rect x="110" y="350" width="240" height="44" rx="3" fill="none" stroke="#e3b866" stroke-width="2"/><path d="M180 372 L230 356 L280 372 L230 388 Z" fill="#1f3b6b" stroke="#e3b866"/><circle cx="230" cy="372" r="6" fill="#e3b866"/>`;
    // espejo
    const MI = st.mirror || 'simple';
    const mx = 262;
    if (MI === 'simple') s += `<rect x="${mx - 50}" y="60" width="100" height="128" fill="url(#${P}glass)" stroke="#bfc4cc" stroke-width="5"/>`;
    if (MI === 'redondo') s += `<circle cx="${mx}" cy="122" r="64" fill="url(#${P}glass)" stroke="url(#${P}gold)" stroke-width="7"/>`;
    if (MI === 'hollywood') { s += `<rect x="${mx - 62}" y="52" width="124" height="142" rx="6" fill="#f7f1ec" stroke="#e8ddd3" stroke-width="2"/><rect x="${mx - 48}" y="66" width="96" height="114" fill="url(#${P}glass)"/>`; for (let i = 0; i < 5; i++) { s += `<circle class="bulb" cx="${mx - 55}" cy="${70 + i * 26}" r="5" fill="#fff7d6"/><circle class="bulb" cx="${mx + 55}" cy="${70 + i * 26}" r="5" fill="#fff7d6"/>`; } for (let i = 0; i < 4; i++) s += `<circle class="bulb" cx="${mx - 33 + i * 22}" cy="59" r="5" fill="#fff7d6"/>`; }
    if (MI === 'barroco') s += `<ellipse cx="${mx}" cy="124" rx="58" ry="74" fill="url(#${P}glass)" stroke="url(#${P}gold)" stroke-width="10"/><path d="M${mx - 20} 46 C${mx - 10} 30 ${mx + 10} 30 ${mx + 20} 46 M${mx - 24} 202 C${mx - 10} 214 ${mx + 10} 214 ${mx + 24} 202" stroke="url(#${P}gold)" stroke-width="6" fill="none"/><circle cx="${mx}" cy="40" r="6" fill="url(#${P}gold)"/>`;
    s += `<path d="M${mx - 34} 90 L${mx - 10} 70 M${mx - 30} 116 L${mx + 6} 86" stroke="#fff" stroke-width="5" opacity=".6"/>`;
    // tocador
    s += `<rect x="${mx - 74}" y="196" width="148" height="12" rx="2" fill="${lv >= 3 ? '#f7f1ec' : '#d9c3b0'}"/><rect x="${mx - 70}" y="208" width="140" height="58" fill="${lv >= 3 ? '#efe6dd' : '#c9ad94'}"/><rect x="${mx - 70}" y="208" width="140" height="58" fill="url(#${P}sh)"/>`;
    s += `<rect x="${mx - 58}" y="176" width="10" height="20" rx="2" fill="#f19cbc"/><rect x="${mx - 44}" y="182" width="8" height="14" rx="2" fill="#8fc4e8"/><path d="M${mx + 36} 196 v-16 h12 v16 Z" fill="#f7d27b"/><circle cx="${mx + 54}" cy="190" r="6" fill="#e9b4d2"/><rect x="${mx + 22}" y="184" width="6" height="12" fill="#2b2326"/>`;
    // sillon de estilista
    const CH = st.chair || 'basica';
    const chC = { basica: '#2b2628', tapizada: '#e58fae', terciopelo: '#b43c69', trono: '#f2e3c8' }[CH] || '#2b2628';
    s += `<ellipse cx="${mx}" cy="352" rx="52" ry="9" fill="#000" opacity=".18"/><rect x="${mx - 5}" y="300" width="10" height="46" fill="url(#${P}chr)"/><ellipse cx="${mx}" cy="346" rx="38" ry="8" fill="url(#${P}chr)"/>`;
    if (CH === 'trono') s += `<path d="M${mx - 46} 284 C${mx - 56} 230 ${mx - 50} 180 ${mx} 170 C${mx + 50} 180 ${mx + 56} 230 ${mx + 46} 284 Z" fill="url(#${P}gold)"/><path d="M${mx - 36} 280 C${mx - 42} 236 ${mx - 38} 192 ${mx} 184 C${mx + 38} 192 ${mx + 42} 236 ${mx + 36} 280 Z" fill="#c23e72"/><path d="M${mx - 12} 170 l6 -12 6 8 6 -8 6 12 Z" fill="url(#${P}gold)"/>`;
    else s += `<rect x="${mx - 38}" y="${CH === 'basica' ? 214 : 206}" width="76" height="${CH === 'basica' ? 72 : 80}" rx="${CH === 'basica' ? 10 : 30}" fill="${chC}"/>`;
    if (CH === 'tapizada' || CH === 'terciopelo') for (let i = 0; i < 6; i++) s += `<circle cx="${mx - 20 + (i % 3) * 20}" cy="${232 + Math.floor(i / 3) * 24}" r="2.5" fill="${dk(chC, .3)}"/>`;
    s += `<rect x="${mx - 50}" y="282" width="100" height="22" rx="9" fill="${CH === 'trono' ? '#c23e72' : chC}"/><rect x="${mx - 56}" y="266" width="14" height="30" rx="6" fill="${CH === 'basica' ? '#3d3739' : CH === 'trono' ? `url(#${P}gold)` : dk(chC, .15)}"/><rect x="${mx + 42}" y="266" width="14" height="30" rx="6" fill="${CH === 'basica' ? '#3d3739' : CH === 'trono' ? `url(#${P}gold)` : dk(chC, .15)}"/><rect x="${mx - 50}" y="282" width="100" height="6" rx="3" fill="#fff" opacity=".15"/>`;
    // sofa
    const SO = st.sofa || 'banca';
    const sx = 30;
    if (SO === 'banca') s += `<rect x="${sx}" y="282" width="120" height="12" rx="3" fill="#a77a52"/><rect x="${sx + 8}" y="294" width="8" height="36" fill="#7d5a3b"/><rect x="${sx + 104}" y="294" width="8" height="36" fill="#7d5a3b"/><ellipse cx="${sx + 60}" cy="334" rx="66" ry="6" fill="#000" opacity=".12"/>`;
    else {
      const c = { sofa: '#f1a7c0', chaise: '#c94f7f', chester: '#2d6b58' }[SO];
      s += `<ellipse cx="${sx + 64}" cy="336" rx="74" ry="7" fill="#000" opacity=".15"/><rect x="${sx}" y="234" width="128" height="56" rx="${SO === 'chaise' ? 28 : 14}" fill="${dk(c, .1)}"/><rect x="${sx + 6}" y="276" width="116" height="30" rx="10" fill="${c}"/><rect x="${sx - 6}" y="262" width="22" height="50" rx="10" fill="${dk(c, .05)}"/><rect x="${sx + 112}" y="262" width="22" height="50" rx="10" fill="${dk(c, .05)}"/><rect x="${sx + 8}" y="310" width="6" height="18" fill="${SO === 'chester' ? '#d4a84f' : '#6b4a33'}"/><rect x="${sx + 114}" y="310" width="6" height="18" fill="${SO === 'chester' ? '#d4a84f' : '#6b4a33'}"/>`;
      if (SO === 'chester' || SO === 'chaise') for (let i = 0; i < 8; i++) s += `<circle cx="${sx + 16 + (i % 4) * 32}" cy="${248 + Math.floor(i / 4) * 16}" r="2" fill="${dk(c, .35)}"/>`;
      s += `<rect x="${sx + 16}" y="258" width="30" height="24" rx="8" fill="${lt(c, .4)}" transform="rotate(-8 ${sx + 31} 270)"/>`;
    }
    // planta
    const PL = st.plant || 'none';
    const px = 362;
    if (PL !== 'none') {
      s += `<ellipse cx="${px}" cy="330" rx="28" ry="5" fill="#000" opacity=".15"/>`;
      if (PL === 'suculenta') s += `<path d="M${px - 14} 306 h28 l-4 22 h-20 Z" fill="#e3b9a6"/>${[-8, 0, 8].map(d => `<ellipse cx="${px + d}" cy="300" rx="5" ry="9" fill="#7fb38a" transform="rotate(${d * 3} ${px + d} 300)"/>`).join('')}`;
      if (PL === 'monstera') { s += `<g class="sway" style="transform-origin:${px}px 300px">`; [[-30, 210], [0, 190], [26, 214], [-14, 240], [18, 246]].forEach(([dx, y]) => s += `<path d="M${px} 300 Q${px + dx * .5} ${y + 40} ${px + dx} ${y}" stroke="#3d7a4f" stroke-width="2" fill="none"/><ellipse cx="${px + dx}" cy="${y}" rx="18" ry="13" fill="#3f8a57" transform="rotate(${dx} ${px + dx} ${y})"/><path d="M${px + dx - 12} ${y} L${px + dx + 12} ${y}" stroke="#2c6b42" stroke-width="1.2"/>`); s += '</g>'; }
      if (PL === 'orquidea') s += `<path d="M${px} 300 C${px - 4} 260 ${px + 10} 230 ${px + 4} 200" stroke="#5c7a3c" stroke-width="2" fill="none"/>${[[4, 204], [10, 222], [2, 240], [12, 256]].map(([dx, y]) => `<g transform="translate(${px + dx} ${y})">${[0, 72, 144, 216, 288].map(a => `<ellipse cy="-5" rx="4" ry="6" transform="rotate(${a})" fill="#f4d4ec"/>`).join('')}<circle r="2.4" fill="#c2468b"/></g>`).join('')}<ellipse cx="${px - 10}" cy="300" rx="16" ry="5" fill="#4f8a4a" transform="rotate(-15 ${px - 10} 300)"/>`;
      if (PL === 'olivo') { s += `<path d="M${px} 304 C${px - 2} 270 ${px + 6} 240 ${px} 200" stroke="#7a5b3a" stroke-width="5" fill="none"/>`; const r = rng(3); for (let i = 0; i < 40; i++) s += `<ellipse cx="${f(px - 30 + r() * 60)}" cy="${f(160 + r() * 70)}" rx="6" ry="2.4" transform="rotate(${f(r() * 180)} ${f(px - 30 + r() * 60)} ${f(160 + r() * 70)})" fill="${r() < .5 ? '#7f9a6a' : '#98b382'}"/>`; }
      s += `<path d="M${px - 18} 300 h36 l-5 30 h-26 Z" fill="${lv >= 4 ? `url(#${P}gold)` : '#f5efe9'}"/><rect x="${px - 20}" y="298" width="40" height="5" rx="2" fill="${lv >= 4 ? '#c49a4e' : '#e2d8cf'}"/>`;
    }
    // lampara
    const LA = st.lamp || 'foco';
    const lx = 110;
    if (LA === 'foco') s += `<path d="M${lx} 0 V54" stroke="#3b3335" stroke-width="1.5"/><circle cx="${lx}" cy="62" r="9" fill="#fff6d8" class="glow"/><circle cx="${lx}" cy="62" r="26" fill="#fff4c4" opacity=".25" filter="url(#${P}b8)"/>`;
    if (LA === 'moderna') s += `<path d="M${lx} 0 V44" stroke="#3b3335" stroke-width="1.5"/><path d="M${lx - 30} 72 C${lx - 30} 48 ${lx + 30} 48 ${lx + 30} 72 Z" fill="#e7b2c4"/><ellipse cx="${lx}" cy="72" rx="30" ry="4" fill="#fff4d8"/><ellipse cx="${lx}" cy="110" rx="60" ry="40" fill="#fff4c4" opacity=".2" filter="url(#${P}b12)"/>`;
    if (LA === 'globo') s += `<path d="M${lx} 0 V40" stroke="#c49a4e" stroke-width="1.5"/><circle cx="${lx}" cy="62" r="22" fill="#fff8e6" opacity=".95"/><circle cx="${lx}" cy="62" r="40" fill="#fff4c4" opacity=".25" filter="url(#${P}b8)"/>`;
    if (LA === 'candelabro') { s += `<path d="M${lx} 0 V30" stroke="#c49a4e" stroke-width="2"/><path d="M${lx - 44} 54 C${lx - 30} 72 ${lx + 30} 72 ${lx + 44} 54" stroke="url(#${P}gold)" stroke-width="4" fill="none"/><path d="M${lx - 26} 44 C${lx - 14} 56 ${lx + 14} 56 ${lx + 26} 44" stroke="url(#${P}gold)" stroke-width="3" fill="none"/>`; for (let i = 0; i < 7; i++) { const x = lx - 42 + i * 14; s += `<path d="M${x} ${56 + Math.sin(i / 6 * Math.PI) * 10} l0 10" stroke="#e9eef8" stroke-width="1"/><path d="M${x} ${66 + Math.sin(i / 6 * Math.PI) * 10} l-3 6 3 6 3 -6 Z" fill="#eef6ff" class="twinkle" style="animation-delay:${i * .3}s"/>`; } s += `<ellipse cx="${lx}" cy="80" rx="70" ry="40" fill="#fff4c4" opacity=".22" filter="url(#${P}b12)"/>`; }
    // arte en pared (boutique+)
    if (lv >= 3) s += `<rect x="156" y="70" width="40" height="52" fill="#fff" stroke="url(#${P}gold)" stroke-width="4"/><path d="M162 112 C170 90 182 96 190 80" stroke="#e58fae" stroke-width="3" fill="none"/><circle cx="182" cy="86" r="5" fill="#f2c45a"/>`;
    return svgDoc(s, '0 0 400 440');
  }

  /* ---------- HERRAMIENTAS (cursor) ---------- */
  function tool(kind, color) {
    const c = color || '#e88aa8';
    const T = {
      brocha: `<path d="M38 38 L86 86" stroke="#f3a7c3" stroke-width="10" stroke-linecap="round"/><path d="M30 30 L42 42" stroke="url(#tm)" stroke-width="12"/><ellipse cx="16" cy="16" rx="13" ry="20" transform="rotate(-45 16 16)" fill="#fbf4ef"/><ellipse cx="13" cy="13" rx="10" ry="14" transform="rotate(-45 13 13)" fill="${c}" opacity=".85"/>`,
      pincel: `<path d="M34 34 L88 88" stroke="#f3a7c3" stroke-width="8" stroke-linecap="round"/><path d="M26 26 L38 38" stroke="url(#tm)" stroke-width="13"/><path d="M4 18 L18 4 L30 22 L22 30 Z" fill="${c}"/><path d="M8 16 L16 8" stroke="#fff" opacity=".5"/>`,
      pinzas: `<path d="M6 8 L70 60 L84 84" stroke="url(#tm)" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M8 6 L60 70 L84 84" stroke="url(#tm)" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      extractor: `<path d="M22 22 L84 84" stroke="url(#tm)" stroke-width="6" stroke-linecap="round"/><circle cx="12" cy="12" r="9" fill="none" stroke="url(#tm)" stroke-width="3.5"/><path d="M50 50 L84 84" stroke="#e58fae" stroke-width="9" stroke-linecap="round"/>`,
      laser: `<circle cx="8" cy="8" r="9" fill="#7fe3ff" opacity=".7"/><circle cx="8" cy="8" r="4" fill="#fff"/><path d="M16 16 L84 84" stroke="#f4f0f6" stroke-width="13" stroke-linecap="round"/><path d="M16 16 L26 26" stroke="#7fb8ff" stroke-width="13"/><circle cx="56" cy="56" r="3" fill="#e05d8f"/>`,
      esponja: `<rect x="-4" y="-4" width="52" height="36" rx="16" transform="rotate(-30 20 14)" fill="#f7b6c9"/><circle cx="12" cy="10" r="2.4" fill="#e897b1"/><circle cx="26" cy="6" r="2" fill="#e897b1"/><circle cx="22" cy="20" r="2.2" fill="#e897b1"/>`,
      algodon: `<circle cx="18" cy="18" r="22" fill="#fbfbfb" stroke="#e8e2e6" stroke-width="2"/><circle cx="18" cy="18" r="15" fill="none" stroke="#eee8ec" stroke-dasharray="2 3"/>`,
      crema: `<path d="M30 30 L84 84" stroke="#c9b8d8" stroke-width="8" stroke-linecap="round"/><path d="M4 20 C2 6 14 0 24 6 L32 26 C22 32 8 32 4 20 Z" fill="#f2ecf6"/><ellipse cx="14" cy="12" rx="9" ry="6" fill="#ffffff"/>`,
      labial: `<path d="M8 4 C18 0 26 10 24 20 L14 24 L4 14 Z" fill="${c}"/><path d="M14 24 L24 20 L34 30 L24 40 Z" fill="url(#tm)"/><path d="M28 34 L86 88" stroke="#1f1a1c" stroke-width="20" stroke-linecap="round"/><path d="M34 32 L82 80" stroke="#c9a46a" stroke-width="2"/>`,
      esmalte: `<path d="M24 24 L72 72" stroke="#2b2427" stroke-width="10" stroke-linecap="round"/><path d="M6 6 L22 22" stroke="${c}" stroke-width="6" stroke-linecap="round"/><rect x="62" y="62" width="30" height="30" rx="8" fill="${c}" opacity=".9"/>`,
      tinte: `<path d="M34 34 L88 88" stroke="#2b2427" stroke-width="8" stroke-linecap="round"/><path d="M0 22 L22 0 L36 20 L20 36 Z" fill="#3a3336"/><path d="M2 20 L20 2 L28 14 L14 28 Z" fill="${c}"/>`,
      pegamento: `<path d="M8 8 L18 18" stroke="#ddd" stroke-width="4"/><path d="M18 18 L84 84" stroke="#f4f0f6" stroke-width="14" stroke-linecap="round"/><path d="M30 30 L56 56" stroke="#c9a6e8" stroke-width="14"/>`,
      delineador: `<path d="M6 6 L20 20" stroke="#111" stroke-width="3"/><path d="M16 16 L84 84" stroke="#1f1a1c" stroke-width="10" stroke-linecap="round"/><path d="M50 50 L64 64" stroke="#c9a46a" stroke-width="10"/>`,
      peine: `<path d="M20 20 L86 86" stroke="#2b2427" stroke-width="9" stroke-linecap="round"/><path d="M4 12 L28 36" stroke="#e9c38a" stroke-width="12"/>`,
      mano: `<circle cx="10" cy="10" r="10" fill="#fff" opacity=".7"/>`
    };
    return `<svg viewBox="0 0 100 100" width="100" height="100"><defs><linearGradient id="tm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#c7ccd6"/><stop offset="1" stop-color="#8b909b"/></linearGradient></defs>${T[kind] || T.mano}</svg>`;
  }

  /* ---------- ICONOS UI (trazo) ---------- */
  const IC = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    bag: '<path d="M6 7h12l1.5 13a1 1 0 0 1-1 1.1h-13a1 1 0 0 1-1-1.1z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
    sofa: '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z"/><path d="M6 17v2M18 17v2"/>',
    store: '<path d="M3 21h18M5 21V9l7-5 7 5v12"/><path d="M10 21v-5h4v5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13"/><path d="M12 8C10 4 6.5 4 6.5 6.2 6.5 8 12 8 12 8zM12 8c2-4 5.5-4 5.5-1.8C17.5 8 12 8 12 8z"/>',
    star: '<path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    next: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    mute: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M22 9l-6 6M16 9l6 6"/>',
    crown: '<path d="M3 18h18M4 8l4 4 4-7 4 7 4-4-1.5 10h-13z"/>',
    sparkle: '<path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9z"/>',
    drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    brush: '<path d="M19 3l2 2-9 9-2-2z"/><path d="M10 12c-3 0-5 2-5 4.5 0 1.5-1 2.5-2 2.5 2.5 2 8 2 9-2 .5-2-.5-3.5-2-5z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    lips: '<path d="M2 12c3-3 6-5 8-4l2 1 2-1c2-1 5 1 8 4-3 4-6 6-10 6S5 16 2 12z"/><path d="M2 12h20"/>',
    hanger: '<path d="M12 7a2 2 0 1 1 2-2"/><path d="M12 7v1L3 15.5a1 1 0 0 0 .6 1.8h16.8a1 1 0 0 0 .6-1.8L12 8"/>',
    hair: '<path d="M6 20c-1-6-1-11 2-14s8-3 10 0 2 8 1 14"/><path d="M9 20c0-5 0-9 3-11M15 20c0-4-1-7-3-9"/>',
    nail: '<path d="M8 21V10a4 4 0 0 1 8 0v11"/><path d="M9.5 10a2.5 2.5 0 0 1 5 0v3h-5z"/>',
    brow: '<path d="M3 13c4-5 10-6 18-3"/><path d="M5 17c3-2 7-2.5 11-1"/>',
    lash: '<path d="M3 13c5 4 13 4 18 0"/><path d="M6 15l-2 3M9.5 16.5l-1 3.5M14.5 16.5l1 3.5M18 15l2 3"/>',
    leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19 14 10"/>',
    camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="12" cy="13.5" r="3.5"/><path d="M8 7l1.5-3h5L16 7"/>',
    trophy: '<path d="M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6v4H9z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z"/>',
    wax: '<rect x="5" y="4" width="9" height="15" rx="1.5"/><path d="M8 4v3h3V4M8.5 11h2M8.5 14h2M17 8h4M19 5l3 3-3 3M15 19l2 2"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.4-.7-.4-1.1 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>'
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || IC.sparkle}</svg>`;
  const coin = (sz = 20) => `<svg class="coin" width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="cg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".5" stop-color="#e3b247"/><stop offset="1" stop-color="#a87824"/></linearGradient></defs><circle cx="12" cy="12" r="11" fill="url(#cg)"/><circle cx="12" cy="12" r="8.4" fill="none" stroke="#fff6d6" stroke-opacity=".7" stroke-width="1"/><text x="12" y="16.3" text-anchor="middle" font-family="'Bodoni Moda',Georgia,serif" font-weight="700" font-style="italic" font-size="12" fill="#8a5d12">D</text></svg>`;

  return {
    SKIN, EYE, HAIRC, BROWC, LASH, BROW, TOPS, LEN, FACE, BODY, LIPS, UL, LL, EYE_HOLES, LIP_HOLE, BELOW_TOWEL, FINGERS,
    mix, dk, lt, rng, uid, toURL, svgDoc, bg, bodyFace, hairBack, hairFront, hairPaintPath, skinFx, imperf, makeup, eyes, brows, lips, extras, clothes, accessories, portrait, dynInner, hand, nailGeo, nailCenter, nailPath, room, tool, icon, coin
  };
})();
