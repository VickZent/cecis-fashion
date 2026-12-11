'use strict';
/* Ceci's Fashion - estaciones: facial, imperfecciones, cejas, pestanas */
const STEPS = {};
const wants = (k, v) => !!(SV && SV.c.prefs.some(x => x.k === k && x.v === v));
const MIR = 'matrix(-1 0 0 1 400 0)';
function glueSvg(v) {
  const d = 'M124 233 C138 243 164 243 177 231';
  return [0, 1].map(i => `<g ${i ? `transform="${MIR}"` : ''} opacity="${v[i]}"><path d="${d}" stroke="#d8ecfa" stroke-width="3.6" stroke-linecap="round" fill="none"/><path d="${d}" stroke="#fff" stroke-width="1.2" stroke-linecap="round" fill="none"/></g>`).join('');
}

STEPS.skincare = sv => {
  const p = sv.p, out = [];
  out.push({
    id: 'cleanse', t: 'Limpieza profunda', view: 'face', tool: 'esponja', get clips() { return faceClips(); }, ph: 0,
    hint: 'Frota la esponja por todo el rostro para hacer espuma',
    tray() { return [{ note: this.done ? 'Piel limpia y fresca.' : this.ph ? 'Retira la espuma con el algodón hasta dejar la piel limpia.' : 'Cubre la cara de espuma. Los ojos y labios se protegen solos.' }]; },
    move(pt, last) {
      if (this.done) return; const PT = ST.paintC;
      if (!this.ph) {
        PT.stroke(last, pt, { r: 20, color: '#ffffff', alpha: .55, bubbles: 1 }); prog(PT.cov / .7 * .5);
        if (PT.cov >= .7) { this.ph = 1; PT.resetCov(); ST.setTool('algodon'); hint('Ahora retira la espuma con el algodón'); redrawTray(); SND.sparkle(); }
      } else {
        PT.stroke(last, pt, { r: 26, erase: 1, alpha: .85 }); const k = Math.min(1, PT.cov / .72);
        ST.set('dull', (1 - k) * (p.dull || 0) * .3); prog(.5 + k * .5);
        if (k >= 1) { p.dull = 0; PT.fadeOut(400); tween(600, t => ST.set('glow', t * .12)); p.glow = .12; ST.fx('sparkle', 200, 260, 14); SND.sparkle(); stepDone(); }
      }
    }
  });
  out.push({
    id: 'mask', t: 'Mascarilla', view: 'face', tool: 'brocha', sndMap: { brocha: 'cream' }, get clips() { return faceClips(); }, ph: 0,
    hint: 'Elige una mascarilla y aplícala con la brocha',
    setup() { this.sel = this.sel || DATA.MASKS[0]; ST.setTool('brocha', this.sel.c); },
    tray() {
      if (this.ph) return [{ note: this.done ? 'Piel luminosa e hidratada.' : this.ph === 1 ? 'Dejando reposar la mascarilla...' : 'Retira la mascarilla con el algodón.' }];
      return [{ label: 'Mascarillas', kit: 'skincare', items: DATA.MASKS.map(m => ({ id: m.id, n: m.n, sw: m.c, t: m.t, on: this.sel === m })), pick: it => { this.sel = DATA.MASKS.find(m => m.id === it.id); ST.setTool('brocha', this.sel.c); } }];
    },
    move(pt, last) {
      const PT = ST.paintC; if (this.done || this.ph === 1) return;
      if (!this.ph) {
        PT.stroke(last, pt, { r: 22, color: this.sel.c, alpha: .55, tex: 'cream', shim: this.sel.shim }); prog(PT.cov / .75 * .5);
        if (PT.cov >= .75) {
          this.ph = 1; redrawTray(); p.extras.cucumber = 1; ST.part('ex'); SND.pop(); ST.setTool(null); hint('Relájate... la mascarilla está actuando');
          ST.timer(3500, 'Reposando', () => { this.ph = 2; p.extras.cucumber = 0; ST.part('ex'); PT.resetCov(); ST.setTool('algodon'); hint('Retira la mascarilla con el algodón'); redrawTray(); });
        }
      } else {
        PT.stroke(last, pt, { r: 26, erase: 1, alpha: .85 }); prog(.5 + Math.min(1, PT.cov / .72) * .5);
        if (PT.cov >= .72) {
          PT.fadeOut(400); const g0 = p.glow || 0, g = Math.min(.42, .2 + this.sel.t * .07); p.glow = g;
          tween(700, t => ST.set('glow', g0 + t * (g - g0))); ST.fx('sparkle', 200, 250, 16); SND.sparkle(); stepDone();
        }
      }
    }
  });
  if (p.circles) {
    const spots = [[146, 252], [254, 252]];
    out.push({
      id: 'patch', t: 'Parches para ojeras', view: 'face', tool: 'mano', hint: 'Toca debajo de cada ojo para colocar los parches',
      setup() { p.extras.patches = [0, 0]; ST.rings(spots); },
      tray() { return [{ note: 'Los parches de hidrogel dorado desinflaman y borran las ojeras.' }]; },
      down(pt) {
        if (this.done || this.wait) return;
        spots.forEach((s, i) => { if (!p.extras.patches[i] && dist(pt, s) < 36) { p.extras.patches[i] = 1; ST.part('ex'); SND.pop(); vibrate(15); } });
        ST.rings(spots.filter((_, i) => !p.extras.patches[i])); prog(p.extras.patches.filter(Boolean).length / 2);
        if (p.extras.patches.every(Boolean)) {
          this.wait = 1; ST.timer(2500, 'Hidratando', () => {
            p.extras.patches = null; ST.part('ex'); const c0 = p.circles; p.circles = 0; tween(700, t => ST.set('circ', c0 * (1 - t)));
            spots.forEach(([x, y]) => ST.fx('sparkle', x, y, 8)); SND.sparkle(); stepDone();
          });
        }
      },
      leave() { ST.clearRings(); if (p.extras.patches) p.extras.patches = null; }
    });
  }
  return out;
};

STEPS.imperf = sv => {
  const p = sv.p, imp = p.imp || [], out = [];
  const of = t => imp.filter(m => m.t === t);
  if (of('pimple').length) out.push({
    id: 'pimples', t: 'Adiós granitos', view: 'face', tool: 'extractor', hint: 'Toca cada granito con el extractor',
    setup() { this.rr(); }, rr() { ST.rings(of('pimple').filter(m => !m.state).map(m => [m.x, m.y])); },
    tray() { const n = of('pimple').filter(m => !m.state).length; return [{ note: n ? `Quedan ${n} granitos. Toca justo encima de cada uno.` : 'Sin granitos. Después la crema borrará las marquitas.' }]; },
    down(pt) {
      if (this.done) return; const m = of('pimple').find(m => !m.state && dist(pt, m) < 24); if (!m) return;
      m.state = 'mark'; ST.part('imp'); ST.fx('pop', m.x, m.y, 8); SND.pop(); vibrate(20); this.rr(); redrawTray();
      const left = of('pimple').filter(m => !m.state).length; prog(1 - left / of('pimple').length); if (!left) stepDone();
    },
    leave() { ST.clearRings(); }
  });
  const bl = imp.find(m => m.t === 'black');
  if (bl) out.push({
    id: 'black', t: 'Puntos negros', view: 'face', tool: 'mano', ph: 0, hint: 'Toca la nariz para colocar la banda limpiadora',
    setup() { ST.rings([[200, 272]]); },
    tray() { return [{ note: ['Toca la nariz para poner la banda.', 'Esperando a que la banda se adhiera...', 'Desliza hacia arriba para retirarla de un jalón.', 'Poros limpios.'][this.ph] }]; },
    down(pt) {
      if (this.done) return;
      if (!this.ph && dist(pt, [200, 286]) < 42) {
        this.ph = 1; ST.clearRings(); p.extras.strip = 1; ST.part('ex'); SND.pop(); redrawTray();
        ST.timer(1600, 'Adhiriendo', () => { this.ph = 2; hint('Desliza hacia arriba para retirar la banda'); redrawTray(); ST.rings([[200, 272]]); });
      } else if (this.ph === 2 && dist(pt, [200, 286]) < 60) this.y0 = pt.y;
    },
    move(pt) {
      if (this.ph === 2 && this.y0 != null && this.y0 - pt.y > 34) {
        this.ph = 3; this.y0 = null; p.extras.strip = 0; bl.state = 'gone'; ST.part('ex', 'imp'); ST.clearRings(); ST.peel(200, 286);
        SND.swish(); vibrate(30); ST.fx('sparkle', 200, 286, 8); redrawTray(); stepDone();
      }
    },
    up() { this.y0 = null; }, leave() { ST.clearRings(); if (p.extras.strip) { p.extras.strip = 0; } }
  });
  if (of('wart').length) out.push({
    id: 'warts', t: 'Retiro de verrugas', view: 'face', tool: 'laser', hint: 'Mantén el láser presionado sobre cada verruga',
    setup() { this.rr(); }, rr() { ST.rings(of('wart').filter(m => m.state !== 'gone').map(m => [m.x, m.y])); },
    tray() { return [{ note: 'El láser elimina la verruga poco a poco. No lo sueltes hasta que desaparezca.' }]; },
    hold(pt, dt) {
      if (this.done) return; const m = of('wart').find(m => m.state !== 'gone' && dist(pt, m) < 24); if (!m) return;
      m.hp = Math.max(0, (m.hp ?? 1) - dt / 1.2); this.acc = (this.acc || 0) + dt;
      if (this.acc > .08) { this.acc = 0; ST.part('imp'); ST.fx('laser', m.x, m.y, 3); SND.laser(); }
      if (m.hp <= 0) {
        m.state = 'gone'; ST.part('imp'); ST.fx('sparkle', m.x, m.y, 8); SND.sparkle(); vibrate(25); this.rr();
        const w = of('wart'), left = w.filter(x => x.state !== 'gone').length; prog(1 - left / w.length); if (!left) stepDone();
      }
    },
    leave() { ST.clearRings(); }
  });
  out.push({
    id: 'calm', t: 'Crema calmante', view: 'face', tool: 'crema', get clips() { return faceClips(); }, hint: 'Aplica la crema para desinflamar la piel',
    tray() { return [{ note: 'Cubre la piel con crema para borrar marcas y rojeces.' }]; },
    move(pt, last) {
      if (this.done) return; const PT = ST.paintC; PT.stroke(last, pt, { r: 24, color: '#fdf8fa', alpha: .38, tex: 'cream' });
      const k = Math.min(1, PT.cov / .55); prog(k); ST.set('red', (p.red || 0) * (1 - k));
      if (k >= 1) { imp.forEach(m => { if (m.state === 'mark') m.state = 'gone'; }); p.red = 0; ST.part('imp'); PT.fadeOut(900); ST.fx('sparkle', 200, 280, 12); SND.sparkle(); stepDone(); }
    }
  });
  return out;
};

const browThumb = id => `<svg viewBox="108 184 84 40"><rect x="100" y="170" width="100" height="70" fill="#f3d6c4"/>${ART.brows({ brows: { shape: id, color: 'oscuro', fill: .95 } })}</svg>`;
const lashThumb = id => `<svg viewBox="112 202 76 50"><rect x="100" y="190" width="100" height="80" fill="#f0cdb2"/>${ART.eyes({ skin: 1, eye: 'cafe', lashes: id, mk: {}, seed: 3 }, 'lt' + id, true)}</svg>`;

STEPS.brows = sv => {
  const p = sv.p, b = p.brows, out = [];
  if ((b.strays || []).length) out.push({
    id: 'pluck', t: 'Depilado de cejas', view: 'face', tool: 'pinzas', hint: 'Toca cada vellito suelto con las pinzas',
    setup() { this.rr(); }, rr() { ST.rings(b.strays.filter(h => !h.gone).map(h => [h.x, h.y])); },
    tray() { const n = b.strays.filter(h => !h.gone).length; return [{ note: n ? `Quedan ${n} vellitos fuera de lugar.` : 'Cejas limpias.' }]; },
    down(pt) {
      if (this.done) return; const h = b.strays.find(h => !h.gone && dist(pt, h) < 20); if (!h) return;
      h.gone = 1; ST.part('brows'); ST.fx('hair', h.x, h.y, 2); SND.pluck(); vibrate(10); this.rr(); redrawTray();
      const left = b.strays.filter(x => !x.gone).length; prog(1 - left / b.strays.length); if (!left) stepDone();
    },
    leave() { ST.clearRings(); }
  });
  out.push({
    id: 'bshape', t: 'Diseño de ceja', view: 'face', hint: 'Elige la forma perfecta para su rostro',
    tray() { return [{ label: 'Forma', kit: 'brows', items: DATA.BROW_SHAPES.map(s => ({ id: s.id, n: s.n, html: browThumb(s.id), t: s.t, wanted: wants('brow', s.id), on: this.done && b.shape === s.id })), pick: it => { b.shape = it.id; ST.part('brows'); ST.fx('sparkle', 150, 204, 5); ST.fx('sparkle', 250, 204, 5); SND.sparkle(); stepDone(); } }]; }
  });
  out.push({
    id: 'bfill', t: 'Relleno y color', view: 'face', tool: 'pincel', sndMap: { pincel: 'pencil' }, hint: 'Rellena cada ceja con el pincel',
    setup() { this.Z = this.Z || [{ x: 145, y: 196, r: 34, k: 4, v: 0 }, { x: 255, y: 196, r: 34, k: 4, v: 0 }]; this.f0 = this.f0 ?? (b.fill ?? .35); b.fillS = this.Z.map(z => this.f0 + z.v * (.95 - this.f0)); ST.setTool('pincel', ART.BROWC[b.color][1]); },
    tray() { return [{ label: 'Tono', kit: 'brows', items: DATA.BROW_COLORS.map(c => ({ id: c.id, n: ART.BROWC[c.id][0], sw: ART.BROWC[c.id][1], t: c.t, on: b.color === c.id })), pick: it => { b.color = it.id; ST.setTool('pincel', ART.BROWC[it.id][1]); ST.part('brows'); } }]; },
    move(pt, last) {
      if (this.done || !rub(this.Z, pt, last)) return;
      b.fillS = this.Z.map(z => this.f0 + z.v * (.95 - this.f0)); this.n = (this.n || 0) + 1; if (this.n % 3 === 0) ST.part('brows');
      SND.brush(); prog((this.Z[0].v + this.Z[1].v) / 2);
      if (this.Z.every(z => z.v >= 1)) { b.fill = .95; ST.part('brows'); ST.fx('sparkle', 150, 204, 5); ST.fx('sparkle', 250, 204, 5); SND.sparkle(); stepDone(); }
    }
  });
  return out;
};

STEPS.lashes = sv => {
  const p = sv.p, F = sv.flags, out = [], eyesAt = [[146, 236], [254, 236]];
  p.lashSide = p.lashSide || [p.lashes || 'none', p.lashes || 'none'];
  out.push({
    id: 'lstyle', t: 'Elige las pestañas', view: 'face', hint: 'Escoge el estilo de extensiones',
    tray() { return [{ label: 'Estilo', kit: 'lashes', items: DATA.LASHES.map(l => ({ id: l.id, n: l.n, html: lashThumb(l.id), t: l.t, wanted: wants('lash', l.id), on: F.lash === l.id })), pick: it => { F.lash = it.id; SND.tap(); stepDone(); } }]; }
  });
  out.push({
    id: 'glue', t: 'Adhesivo', view: 'face', tool: 'pegamento', hint: 'Pasa el adhesivo sobre la línea de cada párpado',
    setup() { this.Z = this.Z || [{ x: 146, y: 236, r: 30, k: 3.5, v: 0 }, { x: 254, y: 236, r: 30, k: 3.5, v: 0 }]; ST.overlay(glueSvg(this.Z.map(z => z.v))); },
    tray() { return [{ note: 'Una capa fina de adhesivo a lo largo de la línea de pestañas.' }]; },
    move(pt, last) {
      if (this.done || !rub(this.Z, pt, last)) return; ST.overlay(glueSvg(this.Z.map(z => z.v))); SND.brush(); prog((this.Z[0].v + this.Z[1].v) / 2);
      if (this.Z.every(z => z.v >= 1)) { SND.sparkle(); stepDone(); }
    }
  });
  out.push({
    id: 'lapply', t: 'Coloca las pestañas', view: 'face', tool: 'pinzas', hint: 'Toca cada ojo para colocar las extensiones',
    setup() { if (!F.lash) F.lash = 'natural'; this.on = this.on || [0, 0]; ST.rings(eyesAt.filter((_, i) => !this.on[i])); ST.overlay(glueSvg([1 - this.on[0], 1 - this.on[1]])); },
    tray() { return [{ note: 'Toca un ojo y luego el otro para colocar las extensiones.' }]; },
    down(pt) {
      if (this.done) return;
      eyesAt.forEach((s, i) => { if (!this.on[i] && dist(pt, s) < 40) { this.on[i] = 1; p.lashSide[i] = F.lash; ST.part('eyes'); ST.fx('sparkle', s[0], s[1], 8); SND.sparkle(); vibrate(15); } });
      ST.rings(eyesAt.filter((_, i) => !this.on[i])); ST.overlay(glueSvg([1 - this.on[0], 1 - this.on[1]])); prog((this.on[0] + this.on[1]) / 2);
      if (this.on[0] && this.on[1]) { p.lashes = F.lash; stepDone(); }
    },
    leave() { ST.clearRings(); ST.overlay(''); }
  });
  return out;
};
