'use strict';
/* Ceci's Fashion - sonido ASMR sintetizado (Web Audio, sin archivos).
   Dos capas: sonidos puntuales (toques, brillos, popeos, tirón de cera) y sonidos de frotado
   que siguen la velocidad del dedo y se panoramizan según dónde toques. */
const SND = (() => {
  let ctx = null, master = null, comp = null, lastRub = 0, noiseDur = 3;
  const LOUD = 2.3; // volumen general (los valores de cada sonido son relativos)
  const bufs = {}, st = {}, beds = {};
  const on = () => typeof S !== 'undefined' && S && S.sound && ctx;
  const R = Math.random;

  function mkNoise(kind) {
    const n = Math.floor(ctx.sampleRate * noiseDur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = R() * 2 - 1;
      if (kind === 'white') d[i] = w;
      else if (kind === 'pink') { b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852; b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926; }
      else { last = (last + .02 * w) / 1.02; d[i] = last * 3.5; }
    }
    // el final se mezcla con el principio para que el bucle no haga clic
    const f = Math.floor(ctx.sampleRate * .02); for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i] * (1 - k) + d[i] * k; }
    return b;
  }
  function unlock() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 2;
        comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 24; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .18;
        master.connect(comp); comp.connect(ctx.destination);
        ['white', 'pink', 'brown'].forEach(k => bufs[k] = mkNoise(k));
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }
  const panner = p => { if (!p || !ctx.createStereoPanner) return master; const n = ctx.createStereoPanner(); n.pan.value = clamp(p, -1, 1); n.connect(master); return n; };

  /* ---- bloques básicos ---- */
  function tone(fr, d = .12, type = 'sine', vol = .1, when = 0, slide = 0, pan = 0) {
    if (!on()) return; const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(fr, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, fr * slide), t + d);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol * 1.6, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g).connect(panner(pan)); o.start(t); o.stop(t + d + .03);
  }
  // ráfaga corta de ruido filtrado: la unidad con la que se hacen casi todos los sonidos
  function burst(o) {
    if (!on()) return; const t = ctx.currentTime + (o.when || 0), dur = o.dur || .03, b = bufs[o.buf || 'white'];
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; fl.type = o.type || 'bandpass'; fl.frequency.setValueAtTime(o.f || 3000, t); fl.Q.value = o.q ?? 1;
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, t + dur);
    const at = o.att ?? Math.min(.006, dur * .3), ty = o.type || 'bandpass', q = o.q ?? 1;
    // un filtro estrecho deja pasar poca energía: se compensa para que todos los sonidos tengan un volumen parecido
    const v = (o.vol || .04) * LOUD * (ty === 'bandpass' ? 1 + Math.max(0, q - 1) * .55 : 1);
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(panner(o.pan));
    s.start(t, R() * (noiseDur - dur - .2), dur + .05);
  }

  /* ---- perfiles de frotado: cada herramienta suena distinto ---- */
  // g(s, pan): s = velocidad normalizada (0..1.5); rate = granos por segundo a velocidad 1
  const PROF = {
    // espuma: burbujitas diminutas y algún estallido más grave
    foam: { rate: 46, vol: 1, bed: { buf: 'white', type: 'bandpass', f: 5200, q: .6, v: .012 }, g(s, p) {
      burst({ f: 4200 + R() * 5000, q: 3 + R() * 4, dur: .008 + R() * .018, vol: .03 * (.35 + s), pan: p });
      if (R() < .22) burst({ buf: 'pink', f: 1100 + R() * 900, f2: 380 + R() * 200, q: 4, dur: .035, vol: .035 * (.4 + s), pan: p });
    } },
    // crema y mascarilla: chapoteo húmedo y pegajoso
    cream: { rate: 15, vol: 1, bed: { buf: 'pink', type: 'lowpass', f: 700, q: .7, v: .03 }, g(s, p) {
      burst({ buf: 'pink', type: 'bandpass', f: 800 + R() * 500, f2: 260 + R() * 120, q: 2.2, dur: .09 + R() * .06, vol: .07 * (.4 + s), att: .02, pan: p });
      if (R() < .5) burst({ f: 3500 + R() * 2500, q: 6, dur: .01, vol: .03 * (.5 + s), pan: p, when: .04 + R() * .05 });
    } },
    // algodón: roce seco, suave y ancho
    cotton: { rate: 22, vol: 1, bed: { buf: 'pink', type: 'bandpass', f: 1900, q: .5, v: .05 }, g(s, p) {
      burst({ buf: 'pink', f: 1400 + R() * 1400, q: .6, dur: .1 + R() * .05, vol: .045 * (.4 + s), att: .03, pan: p });
    } },
    // esponja de base: toquecitos blandos
    sponge: { rate: 14, vol: 1, bed: null, g(s, p) {
      burst({ buf: 'pink', f: 1100 + R() * 500, q: .9, dur: .07, vol: .06 * (.4 + s), att: .012, pan: p });
      burst({ f: 3800, q: 2, dur: .02, vol: .018 * s, pan: p, when: .01 });
    } },
    // brochas de polvo: cerdas finas, aire
    powder: { rate: 30, vol: 1, bed: { buf: 'white', type: 'highpass', f: 5600, q: .5, v: .02 }, g(s, p) {
      burst({ type: 'highpass', f: 4500 + R() * 1800, q: .5, dur: .05 + R() * .03, vol: .02 * (.4 + s), att: .015, pan: p });
      if (R() < .35) burst({ buf: 'pink', f: 1700, q: .8, dur: .08, vol: .03 * s, att: .03, pan: p });
    } },
    // pincel de ceja / lápiz: raspado fino
    pencil: { rate: 34, vol: 1, bed: null, g(s, p) { burst({ type: 'highpass', f: 3200 + R() * 2200, q: .8, dur: .028, vol: .022 * (.4 + s), pan: p }); } },
    // labial: deslizar de cera, redondo y bajo
    wax: { rate: 13, vol: 1, bed: { buf: 'brown', type: 'lowpass', f: 600, q: .7, v: .025 }, g(s, p) {
      burst({ buf: 'pink', f: 700 + R() * 300, f2: 450, q: 2.4, dur: .1, vol: .045 * (.4 + s), att: .025, pan: p });
      if (R() < .3) burst({ f: 6000, q: 8, dur: .006, vol: .02, pan: p });
    } },
    // esmalte: pincelada lenta y húmeda
    polish: { rate: 10, vol: 1, bed: null, g(s, p) {
      burst({ buf: 'pink', f: 1500, f2: 520, q: 1.4, dur: .14, vol: .05 * (.4 + s), att: .04, pan: p });
      burst({ type: 'highpass', f: 5200, q: .6, dur: .05, vol: .012 * s, pan: p });
    } },
    // pegamento de pestañas: apenas un chirrido húmedo
    glue: { rate: 12, vol: 1, bed: null, g(s, p) {
      burst({ buf: 'pink', f: 2300, f2: 1500, q: 4, dur: .09, vol: .06 * (.4 + s), att: .02, pan: p });
    } },
    // peine: los dientes pasan uno tras otro
    comb: { rate: 62, vol: 1, bed: { buf: 'pink', type: 'bandpass', f: 2600, q: .6, v: .02 }, g(s, p) {
      burst({ f: 3300 + R() * 1500, q: 7, dur: .007, vol: .045 * (.5 + s), pan: p });
      if (R() < .12) burst({ buf: 'pink', f: 1000, q: .7, dur: .12, vol: .03 * s, att: .05, pan: p });
    } },
    // espátula con cera: arrastre denso
    spread: { rate: 9, vol: 1, bed: { buf: 'brown', type: 'lowpass', f: 420, q: .8, v: .04 }, g(s, p) {
      burst({ buf: 'brown', type: 'lowpass', f: 520, f2: 200, q: 1.5, dur: .16, vol: .085 * (.4 + s), att: .04, pan: p });
      if (R() < .4) burst({ f: 2800 + R() * 1200, q: 6, dur: .012, vol: .022, pan: p, when: .06 });
    } },
    // cepillo ancho: cerdas más largas y suaves
    brush: { rate: 26, vol: 1, bed: { buf: 'pink', type: 'bandpass', f: 2200, q: .5, v: .03 }, g(s, p) {
      burst({ buf: 'pink', f: 2000 + R() * 1300, q: .8, dur: .08 + R() * .04, vol: .04 * (.4 + s), att: .02, pan: p });
    } }
  };
  const ALIAS = { esponja: 'foam', algodon: 'cotton', brocha: 'powder', pincel: 'pencil', crema: 'cream', labial: 'wax', esmalte: 'polish', tinte: 'cream', pegamento: 'glue', peine: 'comb', espatula: 'spread', cepillo: 'brush' };

  /* ---- capa continua (cuerpo del sonido): un ruido en bucle cuyo volumen sigue al dedo ---- */
  function bed(kind, def) {
    let b = beds[kind]; if (b) return b;
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = bufs[def.buf]; s.loop = true; fl.type = def.type; fl.frequency.value = def.f; fl.Q.value = def.q; g.gain.value = 0;
    const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    s.connect(fl); fl.connect(g); if (pn) { g.connect(pn); pn.connect(master); } else g.connect(master);
    s.start(0, R() * 1.5); return (beds[kind] = { g, fl, pn, def });
  }
  function laserBed() {
    if (beds.laser) return beds.laser;
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.value = 118; o2.type = 'square'; o2.frequency.value = 236.7; fl.type = 'lowpass'; fl.frequency.value = 900; fl.Q.value = 4;
    lfo.frequency.value = 31; lg.gain.value = .5; g.gain.value = 0; const base = ctx.createGain(); base.gain.value = .5;
    lfo.connect(lg); lg.connect(base.gain); o.connect(fl); o2.connect(fl); fl.connect(base); base.connect(g); g.connect(master); o.start(); o2.start(); lfo.start();
    return (beds.laser = { g, fl, def: { v: .028 } });
  }
  let watch = 0;
  function watchdog() {
    if (watch) return;
    watch = setInterval(() => {
      const idle = performance.now() - lastRub > 140; let any = false;
      Object.values(beds).forEach(b => { if (idle) b.g.gain.setTargetAtTime(0, ctx.currentTime, .05); if (b.g.gain.value > .0008) any = true; });
      if (idle && !any) { clearInterval(watch); watch = 0; }
    }, 90);
  }
  function rub(kind, speed, pan = 0) {
    if (!on() || !kind) return; kind = ALIAS[kind] || kind; const now = performance.now();
    lastRub = now; const s = clamp(speed / 12, 0, 1.5);
    if (kind === 'laser') { const b = laserBed(); b.g.gain.setTargetAtTime(b.def.v * LOUD, ctx.currentTime, .05); b.fl.frequency.setTargetAtTime(700 + 500 * s, ctx.currentTime, .1); watchdog(); return; }
    const P = PROF[kind]; if (!P) return; const state = st[kind] || (st[kind] = { acc: 0, t: now }); const dt = Math.min(.12, (now - state.t) / 1000); state.t = now;
    if (P.bed) { const b = bed(kind, P.bed); b.g.gain.setTargetAtTime(P.bed.v * LOUD * Math.min(1.2, s * 1.1), ctx.currentTime, .035); if (b.pn) b.pn.pan.setTargetAtTime(clamp(pan, -1, 1), ctx.currentTime, .05); b.fl.frequency.setTargetAtTime(P.bed.f * (.8 + s * .5), ctx.currentTime, .06); watchdog(); }
    if (s < .04) return;
    state.acc += P.rate * dt * Math.min(1.3, .35 + s);
    let guard = 0; while (state.acc >= 1 && guard++ < 6) { state.acc -= 1; P.g(Math.min(1.2, s), pan); }
  }
  function rubEnd() { lastRub = 0; Object.values(beds).forEach(b => b.g.gain.setTargetAtTime(0, ctx.currentTime, .06)); Object.keys(st).forEach(k => st[k].acc = 0); }
  // pasada única (para pasos que pintan con un toque en vez de arrastrar)
  function stroke(kind, pan = 0) {
    if (!on() || !kind) return; if (performance.now() - lastRub < 220) return;
    const n = 7; for (let i = 0; i < n; i++) setTimeout(() => rub(kind, 9 + R() * 4, pan), i * 38); setTimeout(() => { lastRub = 0; }, n * 38 + 60);
  }

  /* ---- sonidos puntuales ---- */
  const API = {
    unlock, rub, rubEnd, stroke,
    tap: () => { burst({ f: 2600, q: 3, dur: .022, vol: .05 }); tone(540, .05, 'triangle', .035, 0, .8); },
    // granito: chasquido húmedo
    pop: pan => { tone(310, .09, 'sine', .13, 0, .4, pan); burst({ buf: 'pink', type: 'lowpass', f: 1400, f2: 500, dur: .07, vol: .09, pan }); burst({ f: 3800, q: 4, dur: .012, vol: .04, pan, when: .01 }); },
    // vellito arrancado: clic fino
    pluck: pan => { burst({ f: 3600, q: 5, dur: .011, vol: .12, pan }); tone(1750, .05, 'triangle', .05, .004, .5, pan); },
    sparkle: () => { const sc = [1568, 1760, 2093, 2349, 2637, 3136]; for (let i = 0; i < 5; i++) { const f = sc[Math.floor(R() * sc.length)] * (R() < .3 ? 1 : 1), w = i * .06 + R() * .03; tone(f, .5, 'sine', .028, w); tone(f * 2.01, .3, 'sine', .01, w); } },
    coin: () => { tone(988, .07, 'square', .035); tone(1319, .22, 'square', .035, .07); burst({ f: 6500, q: 5, dur: .03, vol: .02, when: .07 }); },
    success: () => { [523, 659, 784, 1047].forEach((f, i) => { tone(f, .5, 'triangle', .07, i * .09); tone(f * 2, .35, 'sine', .018, i * .09); }); },
    swish: pan => burst({ buf: 'pink', f: 500, f2: 3200, q: .9, dur: .3, vol: .08, att: .1, pan }),
    buy: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, .18, 'triangle', .06, i * .05)); burst({ f: 7000, q: 4, dur: .05, vol: .02, when: .15 }); },
    error: () => { tone(200, .22, 'sine', .08, 0, .6); burst({ buf: 'brown', type: 'lowpass', f: 300, dur: .12, vol: .08 }); },
    tick: () => burst({ f: 3200, q: 4, dur: .014, vol: .07 }),
    laser: () => { },
    // el tirón de la banda: tela que se despega, con un clic seco al final
    rip: pan => {
      burst({ f: 4200, q: 3, dur: .02, vol: .07, pan });
      for (let i = 0; i < 16; i++) burst({ f: 1300 + i * 170 + R() * 400, q: 1.6, dur: .028, vol: .075 * (1 - i / 22), pan, when: .012 + i * .0165 + R() * .008 });
      burst({ buf: 'pink', f: 700, f2: 3600, q: .9, dur: .32, vol: .05, att: .06, pan, when: .01 });
      tone(150, .09, 'sine', .09, .28, .5, pan); burst({ f: 2400, q: 5, dur: .012, vol: .06, pan, when: .3 });
    },
    // cera tibia al ponerla: un chasquido blando
    squish: pan => { burst({ buf: 'brown', type: 'lowpass', f: 700, f2: 220, dur: .16, vol: .11, att: .03, pan }); burst({ f: 3000, q: 6, dur: .01, vol: .03, pan, when: .08 }); },
    // spray: tres soplidos de neblina
    spray: pan => { for (let i = 0; i < 3; i++) burst({ type: 'highpass', f: 3800, q: .5, dur: .42, vol: .05, att: .02, pan, when: i * .16 }); burst({ buf: 'pink', f: 1200, q: .6, dur: .5, vol: .02, pan }); },
    // palmadita sobre la piel
    pat: pan => { tone(170, .07, 'sine', .1, 0, .6, pan); burst({ buf: 'pink', type: 'lowpass', f: 900, dur: .05, vol: .07, pan }); },
    // nudo que se suelta
    knot: pan => { burst({ f: 2200, q: 5, dur: .018, vol: .1, pan }); burst({ buf: 'pink', f: 1800, f2: 900, q: 1, dur: .14, vol: .09, att: .02, pan, when: .02 }); },
    // legado: paso de brocha puntual; si ya hay frotado continuo no suma nada
    brush: () => { if (performance.now() - lastRub < 220) return; stroke(typeof ST !== 'undefined' && ST && ST.sk && ST.sk() || 'powder'); }
  };
  API.stroke = stroke;
  return API;
})();
