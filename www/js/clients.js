'use strict';
/* Ceci's Fashion - clientas, pedidos y calificacion */
const PIMPLE_SPOTS = [[150, 166], [240, 162], [126, 302], [274, 300], [142, 330], [258, 330], [206, 368], [176, 172], [226, 178], [110, 268], [290, 268], [192, 160]];
const WART_SPOTS = [[118, 322], [282, 312], [170, 158], [228, 366], [262, 172]];
const NAT_HAIR = ['negro', 'castOsc', 'castano', 'caramelo', 'rubio', 'pelirrojo'];
// nudos posibles en el cabello (mechones laterales y coronilla)
const TANGLE_SPOTS = [[62, 300], [52, 412], [338, 292], [348, 402], [132, 96], [270, 100], [70, 200], [330, 206]];
function makeTangle() { return { knots: shuffle(TANGLE_SPOTS).slice(0, ri(3, 5)).map(([x, y]) => ({ x: x + ri(-8, 8), y: y + ri(-8, 8), r: 34, v: 0, seed: ri(1, 9999) })) }; }
// depilación: puntos de cera con sus vellitos finos
function makeWax() {
  const spots = [], zs = shuffle(Object.keys(DATA.WAX_ZONES)).slice(0, ri(2, 3));
  zs.forEach(z => {
    const Z = DATA.WAX_ZONES[z];
    Z.spots.forEach(([x, y]) => {
      const hairs = [], n = ri(9, 13);
      for (let i = 0; i < n; i++) {
        const t = Math.random() * 6.283, d = Math.sqrt(Math.random()), hx = x + Math.cos(t) * Z.rx * d, hy = y + Math.sin(t) * Z.ry * d;
        const a = (Z.a + rnd(-28, 28)) * Math.PI / 180, L = rnd(5, 8), dx = Math.cos(a) * L, dy = Math.sin(a) * L, k = rnd(-1.4, 1.4);
        hairs.push({ x: hx, y: hy, dx, dy, cx: dx / 2 - dy / L * k, cy: dy / 2 + dx / L * k });
      }
      spots.push({ x, y, r: Z.r, z, sw: Z.sw, rot: Z.rot, red: 0, hairs });
    });
  });
  return { spots, type: null };
}

let lastArt = null;
function newPerson(needLong) {
  const ids = Object.keys(typeof CAST !== 'undefined' ? CAST : {}).filter(i => !needLong || CAST[i].long);
  if (ids.length) {
    const id = ids.length > 1 ? pick(ids.filter(i => i !== lastArt)) : ids[0], c = CAST[id]; lastArt = id;
    return {
      art: id, seed: ri(1, 99999), skin: c.skin, eye: c.eye,
      hair: { style: 'liso', len: 1, color: c.hair }, brows: { shape: 'natural', color: c.brow, fill: rnd(.28, .36) },
      lashes: 'none', mk: {}, extras: {}, top: { id: pick(['tirantes', 'cuello', 'hombros', 'strapless']), c: pick(DATA.CLOTH_COLORS) },
      acc: Math.random() < .5 ? { ear: 'perlas' } : {}, nails: { shape: 'redonda', len: 0 }
    };
  }
  const hc = pick(NAT_HAIR);
  return {
    seed: ri(1, 99999), skin: ri(0, 7), eye: pick(Object.keys(ART.EYE)),
    hair: { style: pick(['liso', 'ondas', 'chongo', 'coleta', 'bob', 'rizos', 'trenza']), len: ri(0, 2), color: hc },
    brows: { shape: 'natural', color: hc === 'rubio' ? 'rubio' : hc === 'pelirrojo' ? 'caoba' : pick(['castano', 'oscuro', 'negro']), fill: rnd(.28, .42) },
    lashes: 'none', mk: {}, extras: {}, top: { id: pick(['tirantes', 'cuello', 'hombros', 'strapless']), c: pick(DATA.CLOTH_COLORS) },
    acc: Math.random() < .5 ? { ear: 'perlas' } : {}, nails: { shape: 'redonda', len: 0 }
  };
}

const famLabel = f => f;
function makePrefs(svcs) {
  const P = [], add = (svc, k, v, label, sw) => P.push({ svc, k, v, label, sw });
  if (svcs.includes('makeup')) {
    if (Math.random() < .85) { const it = pick(avail(DATA.LIPSTICKS, 'makeup')); add('makeup', 'lip', it.fam, 'Labios: ' + famLabel(it.fam), it.c); }
    if (Math.random() < .6) { const it = pick(avail(DATA.SHADOWS, 'makeup')); add('makeup', 'shadow', it.fam, 'Ojos: ' + famLabel(it.fam), it.c); }
  }
  if (svcs.includes('nails')) {
    const it = pick(avail(DATA.NAIL_COLORS, 'nails')); add('nails', 'nail', it.fam, 'Uñas: ' + it.fam, it.c);
    if (Math.random() < .5) { const sh = pick(avail(DATA.NAIL_SHAPES, 'nails')); add('nails', 'nailShape', sh.id, 'Forma: ' + sh.n.toLowerCase()); }
  }
  if (svcs.includes('lashes') && Math.random() < .75) { const l = pick(avail(DATA.LASHES, 'lashes')); add('lashes', 'lash', l.id, 'Pestañas: ' + l.n.toLowerCase()); }
  if (svcs.includes('brows') && Math.random() < .6) { const b = pick(avail(DATA.BROW_SHAPES, 'brows')); add('brows', 'brow', b.id, 'Cejas: ' + b.n.toLowerCase()); }
  if (svcs.includes('wax') && Math.random() < .6) { const w = pick(avail(DATA.WAX_TYPES, 'wax')); add('wax', 'waxType', w.id, 'Cera: ' + w.n.toLowerCase(), w.c); }
  if (svcs.includes('hair')) {
    const h = pick(avail(DATA.HAIR_COLORS, 'hair')); add('hair', 'hairColor', h.id, 'Cabello: ' + ART.HAIRC[h.id][0].toLowerCase(), ART.HAIRC[h.id][1]);
    if (Math.random() < .5 && !(typeof CAST !== 'undefined' && Object.keys(CAST).length)) { const s = pick(avail(DATA.HAIR_STYLES, 'hair')); add('hair', 'hairStyle', s.id, 'Peinado: ' + s.n.toLowerCase()); }
    const LL = avail(DATA.HAIR_LENS.filter(x => !(typeof CAST !== 'undefined' && Object.keys(CAST).length) || x.id > 1), 'hair');
    if (LL.length && Math.random() < .4) { const l = pick(LL); add('hair', 'hairLen', l.id, 'Largo: ' + l.n.toLowerCase()); }
  }
  if (svcs.includes('outfit')) {
    const own = DATA.CLOTHES.filter(c => ownsCloth(c.id));
    if (Math.random() < .7 && own.length) { const c = pick(own); add('outfit', 'top', c.id, 'Ropa: ' + c.n.toLowerCase()); }
    const oa = DATA.ACCS.filter(a => ownsAcc(a.key));
    if (Math.random() < .45 && oa.length) { const a = pick(oa); add('outfit', 'acc', a.slot + ':' + a.id, a.n); }
  }
  return P;
}

function makeClient() {
  const L = LOC(), all = unlockedSvcs();
  const vip = !!(L.vip && Math.random() < .3) || (S.review && Math.random() < .15), star = !!(L.star && Math.random() < .18);
  let svcs;
  if (!S.served && !S.review) svcs = ['skincare', 'makeup'];
  else { const n = Math.min(all.length, 2 + Math.floor(S.locale / 2) + (vip || star ? 1 : 0) - (Math.random() < .3 ? 1 : 0)); svcs = shuffle(all).slice(0, Math.max(2, n)); }
  svcs = DATA.ORDER.filter(s => svcs.includes(s));
  const p = newPerson(svcs.includes('hair'));
  if (svcs.includes('skincare')) { p.dull = .75; if (Math.random() < .6) p.circles = .85; }
  if (svcs.includes('imperf')) {
    p.imp = shuffle(PIMPLE_SPOTS).slice(0, ri(3, 5)).map(([x, y]) => ({ t: 'pimple', x, y }));
    if (Math.random() < .75) p.imp.push({ t: 'black', x: 200, y: 279 });
    if (Math.random() < .7) shuffle(WART_SPOTS).slice(0, ri(1, 2)).forEach(([x, y]) => p.imp.push({ t: 'wart', x, y, hp: 1 }));
    p.red = .3;
  }
  if (svcs.includes('brows')) {
    p.brows.strays = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < 4; i++) {
      const up = Math.random() < .5, x = rnd(118, 172), y = up ? rnd(176, 182) : rnd(209, 214);
      p.brows.strays.push({ x: Math.round(s ? 400 - x : x), y: Math.round(y), a: up ? rnd(-2.4, -.8) : rnd(.8, 2.4) });
    }
  }
  if (svcs.includes('wax')) p.wax = makeWax();
  if (svcs.includes('hair') && p.art && Math.random() < .5) p.tangle = makeTangle();
  if (svcs.includes('nails')) p.nails.old = pick(['#c8102e', '#6e1a33', '#3d6cc9', '#1d1a1c', '#d6ae55']);
  const name = pick(DATA.NAMES), occ = star || vip ? pick(DATA.VIP_OCC) : pick(DATA.OCCASIONS);
  const c = { name, occ, svcs, p, vip, star, prefs: makePrefs(svcs), id: ri(1, 1e9) };
  c.pay = payFor(c); return c;
}

function prefMet(pr, p) {
  const mk = p.mk || {}, n = p.nails || {};
  switch (pr.k) {
    case 'lip': return !!(mk.lip && mk.lip.fam === pr.v && mk.lip.v >= .8);
    case 'shadow': return !!(mk.shadow && mk.shadow.fam === pr.v && Math.min(...mk.shadow.v) >= .8);
    case 'nail': return n.fam === pr.v && (n.painted || []).filter(x => x >= 1).length >= 5;
    case 'nailShape': return n.shape === pr.v;
    case 'lash': return !!(p.lashSide && p.lashSide[0] === pr.v && p.lashSide[1] === pr.v);
    case 'brow': return (p.brows || {}).shape === pr.v;
    case 'waxType': return !!(p.wax && p.wax.type === pr.v);
    case 'hairColor': return p.hair.color === pr.v;
    case 'hairStyle': return p.hair.style === pr.v;
    case 'hairLen': return p.hair.len === pr.v;
    case 'top': return (p.top || {}).id === pr.v;
    case 'acc': { const [slot, id] = pr.v.split(':'); return (p.acc || {})[slot] === id; }
  }
  return false;
}

function scoreService(SV) {
  const c = SV.c, per = {};
  c.svcs.forEach(s => {
    const st = SV.steps.filter(x => x.svc === s), req = st.filter(x => !x.opt), optDone = st.filter(x => x.opt && x.done).length;
    const comp = req.length ? req.filter(x => x.done).length / req.length : 1;
    const prefs = c.prefs.filter(x => x.svc === s), pm = prefs.length ? prefs.filter(x => prefMet(x, SV.p)).length / prefs.length : null;
    per[s] = Math.min(1, (pm === null ? comp : comp * .6 + pm * .4) + optDone * .05);
  });
  const vals = Object.values(per), avg = vals.reduce((a, b) => a + b, 0) / (vals.length || 1);
  const stars = clamp(Math.round(avg * 5 + .15), 1, 5);
  const base = c.pay, tipPct = stars >= 3 ? ((stars - 1) * 6 + ambience() + charisma()) / 100 : 0;
  const tip = Math.round(base * tipPct * (c.vip || c.star ? 1.3 : 1));
  const earn = stars <= 1 ? Math.round(base * .5) : base;
  const fame = stars <= 2 ? 0 : stars + (stars === 5 ? 2 : 0) + (c.vip ? 3 : 0) + (c.star ? 6 : 0);
  return { per, stars, base: earn, tip, total: earn + tip, fame, comment: pick(DATA.COMMENTS[stars]) };
}
