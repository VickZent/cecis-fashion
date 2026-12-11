'use strict';
/* Ceci's Fashion - nucleo: utilidades, estado, sonido, escenario y pintura */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a), ri = (a, b) => Math.floor(rnd(a, b + 1)), pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Math.round(n).toLocaleString('es-MX');
const clone = o => JSON.parse(JSON.stringify(o));
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dist = (a, b) => Math.hypot((a.x ?? a[0]) - (b.x ?? b[0]), (a.y ?? a[1]) - (b.y ?? b[1]));
const vibrate = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };
const IC = ART.icon, COIN = ART.coin;
const today = () => new Date().toISOString().slice(0, 10);
function rub(Z, pt, last) {
  let ch = false; const d = Math.min(30, dist(pt, last));
  Z.forEach(z => { if (z.v < 1 && dist(pt, z) < z.r) { z.v = Math.min(1, z.v + d / (z.r * z.k)); ch = true; } });
  return ch;
}
function tween(ms, fn, done) {
  const t0 = performance.now();
  const step = now => { const t = Math.min(1, (now - t0) / ms); fn(t * t * (3 - 2 * t)); if (t < 1) requestAnimationFrame(step); else if (done) done(); };
  requestAnimationFrame(step);
}

/* ---------- estado ---------- */
const SAVE_KEY = 'cecisFashion.v1';
function defaultMe() {
  return { art: 'c1', seed: 7, skin: 1, eye: 'cafe', hair: { style: 'liso', len: 1, color: 'caramelo' }, brows: { shape: 'arqueada', color: 'castano', fill: .65 }, lashes: 'clasicas',
    mk: { shadow: { c: '#e39bb0', v: [.85, .85] }, lip: { c: '#e0788f', v: 1 }, blush: { c: '#ef8ea4', v: [.75, .75] }, liner: 'fino', hl: .5 }, top: { id: 'tirantes', c: '#c93d6f' }, acc: { ear: 'perlas' }, glow: .15 };
}
function defaults() {
  const owned = { clothes: ['tirantes', 'cuello'], acc: ['perlas'], decor: {} }, decor = {};
  Object.keys(DATA.DECOR).forEach(k => { const id = DATA.DECOR[k].items[0][0]; owned.decor[k] = [id]; decor[k] = id; });
  return { v: 1, coins: DATA.START_COINS, fame: 0, locale: 1, kits: {}, owned, decor, me: defaultMe(), name: 'Ceci', created: false, codeUsed: false, sound: true, review: false, served: 0, stars5: 0, lastDay: '', earned: 0 };
}
let S = null;
function load() {
  let d = null; try { d = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { }
  const D = defaults(); S = Object.assign(D, d || {});
  const D2 = defaults();
  S.owned = Object.assign(D2.owned, S.owned || {}); S.owned.decor = Object.assign(defaults().owned.decor, S.owned.decor || {});
  S.decor = Object.assign(D2.decor, S.decor || {}); S.kits = S.kits || {};
  paintMe(S.me);
}
// Partidas anteriores: la estilista dibujada pasa al rostro pintado más parecido (se conserva su maquillaje, ropa y accesorios)
function paintMe(me) {
  if (!me || typeof CAST === 'undefined' || (me.art && CAST[me.art])) return;
  const ids = Object.keys(CAST); if (!ids.length) return;
  const id = ids.reduce((b, i) => Math.abs(CAST[i].skin - me.skin) < Math.abs(CAST[b].skin - me.skin) ? i : b, ids[0]), c = CAST[id];
  me.art = id; me.skin = c.skin; me.eye = c.eye;
  me.hair = { style: 'liso', len: me.hair && me.hair.len >= 2 && c.long ? me.hair.len : 1, color: c.hair };
  me.brows = Object.assign({ shape: 'natural', fill: .5 }, me.brows || {}, { color: c.brow, strays: [] });
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { } }

const LOC = () => DATA.LOCALES[S.locale - 1];
const kitT = k => S.review ? 3 : (k ? (S.kits[k] || 1) : 3);
const avail = (list, k) => list.filter(o => (o.t || 1) <= kitT(k));
function unlockedSvcs() {
  const out = []; DATA.LOCALES.forEach(l => { if (l.id <= S.locale || S.review) out.push(...l.svc); });
  return DATA.ORDER.filter(s => out.includes(s));
}
const ownsCloth = id => S.review || S.owned.clothes.includes(id);
const ownsAcc = key => S.review || S.owned.acc.includes(key);
function ambience() {
  let a = 0; Object.keys(DATA.DECOR).forEach(k => { const it = DATA.DECOR[k].items.find(i => i[0] === S.decor[k]); if (it) a += it[3]; });
  return Math.min(60, a + (S.locale - 1) * 4);
}
function charisma(me = S.me) {
  let s = 0; const c = DATA.CLOTHES.find(x => x.id === (me.top || {}).id); if (c) s += c.style;
  Object.entries(me.acc || {}).forEach(([slot, id]) => { const a = DATA.ACCS.find(x => x.slot === slot && x.id === id); if (a) s += a.style; });
  const mk = me.mk || {}; if (mk.lip) s += 2; if (mk.shadow) s += 1; if (me.lashes && me.lashes !== 'none') s += 1;
  return Math.min(30, Math.round(s * 1.5));
}
function payFor(c) {
  let b = 0; c.svcs.forEach(s => { const sv = DATA.SERVICES[s]; b += sv.base * DATA.KIT_MULT[kitT(sv.kit) - 1]; });
  b *= LOC().mult; if (c.star) b *= 2.2; else if (c.vip) b *= 1.6;
  return Math.round(b);
}
const PCACHE = new Map();
function portraitURL(p, opt, key) {
  if (key && PCACHE.has(key)) return PCACHE.get(key);
  const u = ART.toURL(ART.portrait(p, opt)); if (key) { if (PCACHE.size > 60) PCACHE.clear(); PCACHE.set(key, u); } return u;
}

/* ---------- escenario ---------- */
const VIEWS = { face: { towel: true, eyes: 'closed', bg: 'pillow' }, open: { towel: false, eyes: 'open', bg: 'studio' }, look: { towel: false, eyes: 'open', bg: 'studio', tall: true }, hand: { mode: 'hand' } };
const PARTS = {
  skin: (p, P) => ART.skinFx(p, P), imp: (p, P) => ART.imperf(p, P), mk: (p, P) => ART.makeup(p, P),
  eyes: (p, P, v) => ART.eyes(p, P, v.eyes !== 'closed'), brows: p => ART.brows(p), lips: (p, P) => ART.lips(p, P),
  ex: p => ART.extras(p), cl: (p, P) => ART.clothes(p, P), hair: (p, P, v) => v.towel ? '' : ART.hairFront(p, P), tg: (p, P, v) => v.towel ? '' : AIA.tangle(p, P), acc: (p, P) => ART.accessories(p, P)
};
let stageN = 0;
class Stage {
  constructor(el) {
    this.el = el; this.h = {}; this.lock = false; this.H = 520; this.tall = false;
    el.innerHTML = `<img class="ly" data-l="bg" alt=""><svg class="ly" data-l="back" viewBox="0 0 400 520"></svg><img class="ly" data-l="base" alt=""><svg class="ly" data-l="dyn" viewBox="0 0 400 520"></svg><canvas class="ly" data-l="paint" width="600" height="780"></canvas><svg class="ly" data-l="ov" viewBox="0 0 400 520"></svg><div class="ly" data-l="fx"></div><div class="toolC"></div>`;
    ['bg', 'back', 'base', 'dyn', 'paint'].forEach(k => this[k] = el.querySelector(`[data-l="${k}"]`)); this.ovEl = el.querySelector('[data-l="ov"]'); this.fxEl = el.querySelector('[data-l="fx"]');
    this.toolEl = el.querySelector('.toolC'); this.paintC = new Paint(this.paint);
    const end = e => { if (!this.down) return; this.down = false; this.tl = 0; SND.rubEnd(); if (e.pointerType !== 'mouse') this.toolEl.classList.remove('on'); if (!this.lock && this.h.up) this.h.up(this.pt(e)); };
    el.addEventListener('pointerdown', e => {
      SND.unlock(); if (this.lock) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { }
      const pt = this.pt(e); this.down = true; this.last = pt; this.cur = pt; this.moveTool(pt);
      if (this.h.down) this.h.down(pt); if (this.h.hold) this.holdLoop();
    });
    el.addEventListener('pointermove', e => {
      const pt = this.pt(e); this.cur = pt;
      if (this.down || e.pointerType === 'mouse') this.moveTool(pt);
      if (this.down && !this.lock && this.h.move) {
        this.h.move(pt, this.last);
        // sonido ASMR: sigue la velocidad del dedo y se desplaza a izquierda o derecha según donde toques
        const k = this.sk();
        if (k) { const now = performance.now(), dt = Math.max(6, now - (this.tl || now - 16)); this.tl = now; SND.rub(k, dist(pt, this.last) / dt * 16, (pt.x / 400 * 2 - 1) * .75); }
      }
      this.last = pt;
    });
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') this.toolEl.classList.remove('on'); });
  }
  pt(e) { const r = this.el.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * 400, y: (e.clientY - r.top) / r.height * this.H }; }
  moveTool(pt) {
    if (!this.toolKind) return; const w = this.el.clientWidth / 400;
    this.toolEl.style.transform = `translate(${pt.x * w - 5}px,${pt.y * w - 5}px)`; this.toolEl.classList.add('on');
  }
  sk() { return (this.sndMap && this.sndMap[this.toolKind]) || this.toolKind; }
  setTool(kind, color) { this.toolKind = kind; this.toolEl.innerHTML = kind ? ART.tool(kind, color) : ''; if (!kind) this.toolEl.classList.remove('on'); }
  holdLoop() { let t0 = performance.now(); const loop = now => { if (!this.down) return; const dt = Math.min(.05, (now - t0) / 1000); t0 = now; if (!this.lock && this.h.hold) { this.h.hold(this.cur, dt); const k = this.sk(); if (k) SND.rub(k, 9, (this.cur.x / 400 * 2 - 1) * .75); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
  show(p, view) {
    this.p = p; this.v = view; this.P = 'g' + (++stageN) + '_';
    this.el.animate && this.el.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' });
    // vista alta: el retrato continúa hacia abajo para ver la prenda completa
    this.tall = !!view.tall && AIA.canTall(p); this.H = this.tall ? AIA.H2 : 520; AIA.setTall(this.tall);
    this.el.querySelectorAll('svg.ly').forEach(s => s.setAttribute('viewBox', `0 0 400 ${this.H}`)); this.paint.style.display = this.tall ? 'none' : '';
    if (view.mode === 'hand') {
      this.bg.style.display = this.base.style.display = 'none'; this.back.innerHTML = ''; this.renderHand(); return;
    }
    AIA.setTowel(view.towel); this.paint.style.mixBlendMode = '';
    const g = AIA.geo(p);
    if (g) {
      this.bg.style.display = this.base.style.display = 'none'; this.back.innerHTML = '';
      this.dyn.innerHTML = `<g data-k="base">${AIA.base(g)}</g>` + Object.keys(PARTS).map(k => `<g data-k="${k}">${PARTS[k](p, this.P, view)}</g>`).join('');
      return;
    }
    this.bg.style.display = this.base.style.display = '';
    this.bg.src = ART.toURL(ART.bg(view.bg)); this.base.src = ART.toURL(ART.svgDoc(ART.bodyFace(p, this.P + 'b', { towel: view.towel })));
    this.back.innerHTML = view.towel ? '' : ART.hairBack(p, this.P + 'k');
    this.dyn.innerHTML = Object.keys(PARTS).map(k => `<g data-k="${k}">${PARTS[k](p, this.P, view)}</g>`).join('');
  }
  renderHand(uv) { this.dyn.innerHTML = ART.hand(this.p, this.P, { uv }); }
  part(...ks) {
    AIA.setTowel(this.v.towel); AIA.setTall(this.tall); const g = AIA.geo(this.p);
    if (g && (ks.includes('back') || ks.includes('hair'))) { const b = this.dyn.querySelector('[data-k="base"]'); if (b) b.innerHTML = AIA.base(g); ks = ks.filter(k => k !== 'back'); }
    ks.forEach(k => { if (k === 'back') { this.back.innerHTML = this.v.towel ? '' : ART.hairBack(this.p, this.P + 'k'); return; } const g = this.dyn.querySelector(`[data-k="${k}"]`); if (g) g.innerHTML = PARTS[k](this.p, this.P, this.v); });
  }
  set(id, op) { this.dyn.querySelectorAll(`#${this.P + id}, [data-o="${this.P + id}"]`).forEach(n => n.setAttribute('opacity', Math.round(op * 1000) / 1000)); }
  pc(x, y) { return [x / 4 + '%', y / (this.H / 100) + '%']; }
  fx(kind, x, y, n = 8) {
    const C = { sparkle: ['#ffffff', '#ffe9a8', '#ffd1e1'], pop: ['#fff3c4', '#f8c9c9', '#ffffff'], puff: ['#ffffff', '#f6eef1'], hair: ['#3a2a22'], laser: ['#7fe3ff', '#ffffff', '#c9f4ff'], dust: ['#f3e3d3', '#ffffff'] }[kind] || ['#fff'];
    for (let i = 0; i < n; i++) {
      const e = document.createElement('i'); e.className = 'pt' + (kind === 'sparkle' ? ' star' : ''); const [l, t] = this.pc(x, y);
      e.style.left = l; e.style.top = t; e.style.background = pick(C); const a = Math.random() * Math.PI * 2, d = rnd(18, kind === 'sparkle' ? 60 : 40);
      e.style.setProperty('--dx', Math.cos(a) * d + 'px'); e.style.setProperty('--dy', Math.sin(a) * d + (kind === 'hair' ? 30 : 0) + 'px');
      if (kind === 'hair') { e.style.width = '2px'; e.style.height = '9px'; e.style.borderRadius = '2px'; }
      this.fxEl.appendChild(e); setTimeout(() => e.remove(), 850);
    }
  }
  rings(list) { this.clearRings(); list.forEach(([x, y]) => { const e = document.createElement('div'); e.className = 'ring'; [e.style.left, e.style.top] = this.pc(x, y); this.fxEl.appendChild(e); }); }
  clearRings() { $$('.ring', this.fxEl).forEach(e => e.remove()); }
  timer(ms, label, cb) {
    this.lock = true; const e = document.createElement('div'); e.className = 'timer';
    e.innerHTML = `<svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="46" fill="rgba(44,20,34,.55)" stroke="rgba(255,255,255,.35)"/><circle class="tf" cx="55" cy="55" r="46" stroke="#f3c84f" stroke-linecap="round" stroke-dasharray="289" stroke-dashoffset="289" transform="rotate(-90 55 55)"/><text x="55" y="52" text-anchor="middle" fill="#fff" font-size="26" font-weight="800" font-family="Nunito,sans-serif" class="tn"></text><text x="55" y="72" text-anchor="middle" fill="#fff" font-size="10.5" font-weight="700" font-family="Nunito,sans-serif">${esc(label)}</text></svg>`;
    this.el.parentNode.appendChild(e); const tf = $('.tf', e), tn = $('.tn', e); let lastS = -1;
    tween(ms, t => { tf.setAttribute('stroke-dashoffset', 289 * (1 - t)); const s = Math.ceil(ms / 1000 * (1 - t)); if (s !== lastS) { lastS = s; tn.textContent = s; SND.tick(); } }, () => { e.remove(); this.lock = false; cb && cb(); });
  }
  peel(x, y) { const e = document.createElement('div'); e.className = 'peel'; const [l, t] = this.pc(x - 24, y - 20); e.style.left = l; e.style.top = t; this.fxEl.appendChild(e); setTimeout(() => e.remove(), 900); }
  overlay(html) { this.ovEl.innerHTML = html || ''; }
}

/* ---------- capa de pintura con cobertura ---------- */
class Paint {
  constructor(cv) { this.cv = cv; this.ctx = cv.getContext('2d'); this.sp = new Map(); this.cells = []; this.idx = null; }
  setup(clips) {
    this.clips = (clips || []).map(c => ({ p: new Path2D(c.d), rule: c.rule || 'nonzero' }));
    const ctx = this.ctx; ctx.setTransform(1, 0, 0, 1, 0, 0); this.cells = []; this.idx = new Int32Array(67 * 87).fill(-1);
    for (let gy = 0; gy < 87; gy++) for (let gx = 0; gx < 67; gx++) {
      const x = gx * 6 + 3, y = gy * 6 + 3;
      if (this.clips.every(c => ctx.isPointInPath(c.p, x, y, c.rule))) { this.idx[gy * 67 + gx] = this.cells.length; this.cells.push(0); }
    }
    this.cov = 0; this.n = 0;
  }
  resetCov() { this.cells.fill(0); this.n = 0; this.cov = 0; }
  sprite(color, r) {
    const k = color + r; if (this.sp.has(k)) return this.sp.get(k);
    const s = Math.ceil(r * 1.5) * 2, c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d'), g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    let h = color.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16), rgb = `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`;
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(.55, `rgba(${rgb},1)`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(0, 0, s, s); this.sp.set(k, c); return c;
  }
  stroke(a, b, o) {
    const ctx = this.ctx, r = o.r || 22, sp = this.sprite(o.color || '#fff', r), d = dist(a, b), n = Math.max(1, Math.ceil(d / (r * .3)));
    ctx.save(); ctx.setTransform(1.5, 0, 0, 1.5, 0, 0); this.clips.forEach(c => ctx.clip(c.p, c.rule));
    ctx.globalCompositeOperation = o.erase ? 'destination-out' : 'source-over'; ctx.globalAlpha = o.alpha ?? .5;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; ctx.drawImage(sp, x - sp.width / 2, y - sp.height / 2);
      this.mark(x, y, r * .85);
    }
    if (!o.erase) { if (o.bubbles) this.foam(a, b, r); if (o.tex) this.tex(o.tex, a, b, r, o); }
    ctx.restore(); this.cov = this.cells.length ? this.n / this.cells.length : 0;
  }
  // espuma: grumos blancos con sombrita y burbujas con brillo
  foam(a, b, r) {
    const ctx = this.ctx, d = dist(a, b), n = Math.max(1, Math.round(d / (r * .5))), disc = (x, y, rr) => { ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill(); };
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n, cx = a.x + (b.x - a.x) * t, cy = a.y + (b.y - a.y) * t;
      for (let k = 0; k < 2; k++) {
        const rr = rnd(r * .16, r * .4), x = cx + rnd(-r, r) * .85, y = cy + rnd(-r, r) * .85;
        ctx.globalAlpha = .2; ctx.fillStyle = '#8f8aa8'; disc(x + rr * .2, y + rr * .32, rr * 1.04);
        ctx.globalAlpha = .96; ctx.fillStyle = '#fff'; disc(x, y, rr);
        ctx.globalAlpha = .5; ctx.fillStyle = '#e3ecf8'; disc(x + rr * .25, y + rr * .3, rr * .55); ctx.fillStyle = '#fff'; disc(x - rr * .2, y - rr * .25, rr * .5);
      }
      if (Math.random() < .55) {
        const rr = rnd(2, 6), x = cx + rnd(-r, r) * .9, y = cy + rnd(-r, r) * .9, g = ctx.createRadialGradient(x, y, rr * .3, x, y, rr);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.75, 'rgba(235,245,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,.95)');
        ctx.globalAlpha = .9; ctx.fillStyle = g; disc(x, y, rr);
        ctx.globalAlpha = .95; ctx.fillStyle = '#fff'; disc(x - rr * .35, y - rr * .38, Math.max(.7, rr * .2));
        ctx.globalAlpha = .35; ctx.strokeStyle = '#ffb8d6'; ctx.lineWidth = .6; ctx.beginPath(); ctx.arc(x, y, rr * .8, .3, 1.5); ctx.stroke();
      }
    }
  }
  // cremas, mascarillas, tinte y cera: vetas de la brocha, brillo húmedo y destellos
  tex(kind, a, b, r, o) {
    const ctx = this.ctx, d = dist(a, b); if (d < 1.5) return; const nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d;
    const line = (off, w, col, al) => { ctx.globalAlpha = al; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a.x + nx * off, a.y + ny * off); ctx.lineTo(b.x + nx * off, b.y + ny * off); ctx.stroke(); };
    const dark = ART.dk(o.color || '#888888', .3);
    if (kind === 'dye') {
      for (let i = -2; i <= 2; i++) line(i * r * .26 + rnd(-1, 1), .8 + Math.random() * .6, i % 2 ? '#ffffff' : dark, .13);
      return;
    }
    line(r * .34, 1.6, '#ffffff', kind === 'wax' ? .45 : .26); line(-r * .42, 2.4, '#ffffff', .12); line(r * .02, 1.4, dark, .17); line(-r * .12, .8, dark, .12);
    if (kind === 'wax') {
      ctx.globalAlpha = .34; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(b.x - r * .2, b.y - r * .25, r * .22, r * .1, -.5, 0, 7); ctx.fill();
      line(-r * .3, 2.6, '#ffffff', .22); line(r * .5, 1.2, dark, .22);
      if (Math.random() < .5) { ctx.globalAlpha = .75; ctx.beginPath(); ctx.ellipse(b.x + rnd(-r, r) * .5, b.y + rnd(-r, r) * .5, r * .12, r * .06, -.6, 0, 7); ctx.fill(); }
    }
    if (o.shim) for (let i = 0; i < 3; i++) {
      const x = b.x + rnd(-r, r) * .8, y = b.y + rnd(-r, r) * .8, q = rnd(.6, 1.5);
      ctx.globalAlpha = rnd(.5, 1); ctx.fillStyle = Math.random() < .5 ? '#fff' : '#fff0b8'; ctx.beginPath(); ctx.arc(x, y, q, 0, 7); ctx.fill();
      if (Math.random() < .25) { ctx.globalAlpha = .7; ctx.fillRect(x - q * 2.2, y - .3, q * 4.4, .6); ctx.fillRect(x - .3, y - q * 2.2, .6, q * 4.4); }
    }
  }
  mark(x, y, r) {
    const x0 = Math.max(0, Math.floor((x - r) / 6)), x1 = Math.min(66, Math.floor((x + r) / 6)), y0 = Math.max(0, Math.floor((y - r) / 6)), y1 = Math.min(86, Math.floor((y + r) / 6));
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const i = this.idx[gy * 67 + gx]; if (i < 0 || this.cells[i]) continue;
      const cx = gx * 6 + 3, cy = gy * 6 + 3; if ((cx - x) ** 2 + (cy - y) ** 2 < r * r) { this.cells[i] = 1; this.n++; }
    }
  }
  // borra un parche de pintura (la cera jalada) con borde suave; solo la parte más cercana a (x,y) que a los otros puntos
  wipe(x, y, r, others) {
    const ctx = this.ctx; ctx.save(); ctx.setTransform(1.5, 0, 0, 1.5, 0, 0); ctx.globalCompositeOperation = 'destination-out';
    (others || []).forEach(o => {
      const dx = x - o.x, dy = y - o.y, m = Math.hypot(dx, dy) || 1, nx = dx / m, ny = dy / m, mx = (x + o.x) / 2, my = (y + o.y) / 2, px = -ny, py = nx;
      ctx.beginPath(); ctx.moveTo(mx + px * 600, my + py * 600); ctx.lineTo(mx - px * 600, my - py * 600); ctx.lineTo(mx - px * 600 + nx * 600, my - py * 600 + ny * 600); ctx.lineTo(mx + px * 600 + nx * 600, my + py * 600 + ny * 600); ctx.closePath(); ctx.clip();
    });
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.86, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
  }
  clear() { this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, 600, 780); this.cv.style.opacity = ''; this.cv.style.transition = ''; }
  fadeOut(ms = 600, cb) { this.cv.style.transition = `opacity ${ms}ms`; this.cv.style.opacity = '0'; setTimeout(() => { this.clear(); cb && cb(); }, ms); }
}
const faceClips = () => (typeof ST !== 'undefined' && ST.p && AIA.faceClip(ST.p)) || [{ d: ART.FACE + ' ' + ART.EYE_HOLES + ' ' + ART.LIP_HOLE, rule: 'evenodd' }, { d: ART.BELOW_TOWEL }];
