'use strict';
/* Ceci's Fashion - depilación con cera y desenredado del cabello */

// ---------- Depilación: cera tibia, banda, jalón y calmante ----------
STEPS.wax = sv => {
  const p = sv.p, w = p.wax, sp = w.spots, out = [];
  const T = () => DATA.WAX_TYPES.find(t => t.id === w.type);
  const CALM = [{ id: 'aloe', n: 'Gel de aloe', c: '#cdeab8', t: 1, k: 'p_aloe' }, { id: 'aceite', n: 'Aceite calmante', c: '#f1c46e', t: 2, k: 'p_aceite' }];
  const pan = x => (x / 400 * 2 - 1) * .75;
  // bandas pegadas que aún no se han jalado
  const strips = () => ST.overlay(sp.map((s, i) => s.strip && !s.pulled ? `<g data-sp="${i}" class="pop-in">${AIA.prop('p_banda', s.x, s.y, s.sw, s.rot)}</g>` : '').join(''));
  const WFX = 'drop-shadow(0 1.7px 1.3px rgba(95,55,10,.55))';
  const ringsFor = pred => ST.rings(sp.filter(pred).map(s => [s.x, s.y]));

  out.push({
    id: 'wwax', t: 'Cera tibia', view: 'face', tool: 'espatula', pfx: WFX, get clips() { return faceClips(); }, hint: 'Elige una cera y cúbrela sobre cada zona con vellitos',
    setup() { this.Z = this.Z || sp.map(s => ({ x: s.x, y: s.y, r: s.r, k: 3, v: 0 })); if (w.type) ST.setTool('espatula', T().c); this.rr(); },
    rr() { ST.rings(this.Z.filter(z => z.v < 1).map(z => [z.x, z.y])); },
    tray() {
      return [{ label: 'Cera', kit: 'wax', items: DATA.WAX_TYPES.map(t => ({ id: t.id, n: t.n, sw: t.c, glit: !!t.shim, t: t.t, wanted: wants('waxType', t.id), on: w.type === t.id })), pick: it => { w.type = it.id; ST.setTool('espatula', T().c); renderReq(); } },
        { note: `Zonas cubiertas: ${this.Z.filter(z => z.v >= 1).length} de ${this.Z.length}.` }];
    },
    move(pt, last) {
      if (this.done) return; if (!w.type) return needPick();
      if (!this.Z.some(z => dist(pt, z) < z.r + 2)) return;
      const C = T(); ST.paintC.stroke(last, pt, { r: 9, color: C.c, alpha: .95, tex: 'wax', shim: C.shim });
      const before = this.Z.filter(z => z.v >= 1).length;
      if (rub(this.Z, pt, last)) {
        prog(this.Z.reduce((a, z) => a + z.v, 0) / this.Z.length);
        const now = this.Z.filter(z => z.v >= 1).length;
        if (now > before) { SND.squish(pan(pt.x)); ST.fx('puff', pt.x, pt.y, 4); vibrate(12); this.rr(); redrawTray(); }
        if (now === this.Z.length) { ST.clearRings(); ST.fx('sparkle', 200, 300, 6); stepDone(); }
      }
    },
    leave() { ST.clearRings(); }
  });

  out.push({
    id: 'wstrip', t: 'Banda de tela', view: 'face', keep: 1, pfx: WFX, hint: 'Toca cada zona con cera para pegar una banda y alisarla',
    setup() { strips(); this.rr(); },
    rr() { ringsFor(s => !s.strip); },
    tray() { return [{ note: `Bandas pegadas: ${sp.filter(s => s.strip).length} de ${sp.length}.` }]; },
    down(pt) {
      if (this.done) return; const s = sp.find(s => !s.strip && dist(pt, s) < s.r + 8); if (!s) return;
      s.strip = 1; strips(); SND.pat(pan(s.x)); ST.fx('puff', s.x, s.y, 3); vibrate(10); this.rr(); redrawTray();
      const n = sp.filter(x => x.strip).length; prog(n / sp.length); if (n === sp.length) stepDone();
    },
    leave() { ST.clearRings(); }
  });

  out.push({
    id: 'wpull', t: 'Jalón rápido', view: 'face', keep: 1, pfx: WFX, hint: 'Desliza el dedo muy rápido sobre cada banda: ¡de un solo tirón!',
    setup() { strips(); this.rr(); },
    rr() { ringsFor(s => s.strip && !s.pulled); },
    tray() { return [{ note: `Zonas listas: ${sp.filter(s => s.pulled).length} de ${sp.length}. Entre más rápido jales, menos duele.` }]; },
    down(pt) {
      this.o = pt; this.t0 = performance.now(); this.s = this.done ? null : sp.find(s => s.strip && !s.pulled && dist(pt, s) < s.r + 12) || null;
      this.g = this.s ? ST.ovEl.querySelector(`[data-sp="${sp.indexOf(this.s)}"]`) : null;
      if (this.g) { this.g.classList.remove('pop-in'); this.g.style.transition = ''; this.g.style.transformBox = 'fill-box'; this.g.style.transformOrigin = 'center'; }
    },
    move(pt) {
      if (this.done || !this.s) return; const d = dist(pt, this.o), dt = performance.now() - this.t0;
      // la banda se estira con el dedo antes de despegarse
      if (this.g) this.g.style.transform = `translate(${(pt.x - this.o.x) * .3}px,${(pt.y - this.o.y) * .3}px) rotate(${Math.min(1, d / 32) * 4}deg)`;
      if (d < 32) return;
      if (dt <= 190) { this.pull(this.s, pt.x - this.o.x, pt.y - this.o.y); return; }
      // muy lento: avisa, la banda regresa y vuelve a medir desde aquí
      this.o = pt; this.t0 = performance.now(); const n = performance.now();
      if (this.g) { this.g.style.transition = 'transform .15s'; this.g.style.transform = ''; }
      if (n - (this.msg || 0) > 1800) { this.msg = n; toast('¡Más rápido! De un solo tirón'); SND.error(); }
    },
    up() { if (this.g) { this.g.style.transition = 'transform .2s'; this.g.style.transform = ''; } this.s = null; this.g = null; },
    pull(s, dx, dy) {
      const g = this.g, m = Math.hypot(dx, dy) || 1; this.s = null; this.g = null;
      s.pulled = 1; s.red = 1; s.strip = 1;
      if (g && g.animate) { g.style.transition = ''; g.animate([{ opacity: 1 }, { transform: `translate(${dx / m * 90}px,${dy / m * 90}px) rotate(${dx > 0 ? 40 : -40}deg)`, opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).onfinish = () => g.remove(); } else if (g) g.remove();
      ST.paintC.wipe(s.x, s.y, s.r + 16, sp.filter(o => o !== s)); ST.part('imp'); ST.fx('hair', s.x, s.y, 7); ST.fx('puff', s.x, s.y, 3);
      SND.rip(pan(s.x)); vibrate(35); this.rr(); redrawTray();
      const n = sp.filter(x => x.pulled).length; prog(n / sp.length); if (n === sp.length) { ST.fx('sparkle', 200, 300, 8); stepDone(); }
    },
    leave() { ST.clearRings(); }
  });

  out.push({
    id: 'wcalm', t: 'Calmar la piel', view: 'face', tool: 'crema', get clips() { return faceClips(); }, hint: 'Pasa el producto por las zonas enrojecidas',
    setup() { this.sel = this.sel || 'aloe'; this.Z = this.Z || sp.map(s => ({ x: s.x, y: s.y, r: s.r + 6, k: 2.6, v: 0 })); ST.setTool('crema', this.C().c); this.rr(); },
    C() { return CALM.find(c => c.id === this.sel); },
    rr() { ST.rings(this.Z.filter(z => z.v < 1).map(z => [z.x, z.y])); },
    tray() { return [{ label: 'Calmante', kit: 'wax', items: CALM.map(c => ({ id: c.id, n: c.n, html: AIA.product(c.k, c.c) || '', t: c.t, on: this.sel === c.id })), pick: it => { this.sel = it.id; ST.setTool('crema', this.C().c); } }]; },
    move(pt, last) {
      if (this.done) return; const C = this.C(); if (!this.Z.some(z => z.v < 1 && dist(pt, z) < z.r + 6)) return;
      ST.paintC.stroke(last, pt, { r: 15, color: C.c, alpha: .5, tex: C.id === 'aceite' ? 'wax' : 'cream' });
      if (rub(this.Z, pt, last)) {
        this.Z.forEach((z, i) => { sp[i].red = 1 - z.v; }); this.n = (this.n || 0) + 1; if (this.n % 3 === 0) ST.part('imp');
        prog(this.Z.reduce((a, z) => a + z.v, 0) / this.Z.length);
        if (this.Z.every(z => z.v >= 1)) { sp.forEach(s => { s.red = 0; }); ST.part('imp'); ST.clearRings(); ST.paintC.fadeOut(900); ST.fx('sparkle', 200, 290, 12); SND.sparkle(); stepDone(); }
      }
    },
    leave() { ST.clearRings(); }
  });
  return out;
};

// ---------- Cabello enredado: spray, cepillo o peine sobre cada nudo ----------
function detangleStep(sv) {
  const p = sv.p, t = p.tangle, pan = x => (x / 400 * 2 - 1) * .75;
  const TOOLS = [{ id: 'spray', n: 'Spray' }, { id: 'cepillo', n: 'Cepillo' }, { id: 'peine', n: 'Peine' }];
  return {
    id: 'detangle', t: 'Desenredar', view: 'open', tool: 'cepillo', hint: 'Rocía el spray sobre los nudos y cepilla con suavidad',
    setup() { this.tl = this.tl || 'cepillo'; t.knots.forEach(k => { k.k = k.k || 3.6; k.r = 34; }); this.rr(); },
    rr() { ST.rings(t.knots.filter(k => (k.v || 0) < 1).map(k => [k.x, k.y])); },
    tray() {
      const n = t.knots.filter(k => (k.v || 0) >= 1).length;
      return [{ label: 'Herramienta', items: TOOLS.map(o => ({ id: o.id, n: o.n, html: AIA.product(o.id) || '', on: this.tl === o.id })), pick: it => { this.tl = it.id; ST.setTool(it.id); } },
        { note: `Nudos sueltos: ${n} de ${t.knots.length}. El spray los hace más fáciles de cepillar.` }];
    },
    down(pt) {
      if (this.done || this.tl !== 'spray') return;
      SND.spray(pan(pt.x)); ST.fx('puff', pt.x, pt.y, 8); let hit = 0;
      t.knots.forEach(k => { if (dist(pt, k) < 62 && !k.wet) { k.wet = 1; k.k = 1.6; hit++; } });
      if (hit) { ST.fx('sparkle', pt.x, pt.y, 4); vibrate(10); }
    },
    move(pt, last) {
      if (this.done || this.tl === 'spray') return;
      if (!rub(t.knots, pt, last)) return;
      this.n = (this.n || 0) + 1; if (this.n % 2 === 0) ST.part('tg');
      const fin = t.knots.filter(k => (k.v || 0) >= 1 && !k.free);
      fin.forEach(k => { k.free = 1; SND.knot(pan(k.x)); ST.fx('sparkle', k.x, k.y, 6); vibrate(18); this.rr(); redrawTray(); });
      prog(t.knots.reduce((a, k) => a + (k.v || 0), 0) / t.knots.length);
      if (t.knots.every(k => (k.v || 0) >= 1)) { p.tangle = null; ST.part('tg'); ST.clearRings(); ST.fx('sparkle', 200, 120, 14); SND.sparkle(); stepDone(); }
    },
    leave() { ST.clearRings(); }
  };
}
