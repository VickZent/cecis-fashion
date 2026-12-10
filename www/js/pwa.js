'use strict';
/* Ceci's Fashion - instalacion como app y aviso de nueva version */
const PWA = (() => {
  const ua = navigator.userAgent, app = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const standalone = app || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let prompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; });
  window.addEventListener('appinstalled', () => { prompt = null; });
  function showUpdate(go) {
    if (document.getElementById('upd')) return;
    const d = document.createElement('div'); d.id = 'upd'; d.className = 'upd';
    d.innerHTML = '<span><b>Nueva versión disponible</b><small>Trae mejoras y correcciones</small></span><button class="btn gold" type="button">Actualizar</button>';
    d.querySelector('button').onclick = () => { try { if (typeof save === 'function' && S) save(); } catch (e) { } d.querySelector('button').textContent = 'Actualizando...'; go(); };
    (document.getElementById('app') || document.body).appendChild(d);
  }
  const top = (() => { try { return window.self === window.top; } catch (e) { return false; } })();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && top) {
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; location.reload(); });
    navigator.serviceWorker.register('sw.js').then(reg => {
      const ask = w => showUpdate(() => w.postMessage('skip'));
      if (reg.waiting && navigator.serviceWorker.controller) ask(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ask(w); });
      });
      const check = () => reg.update().catch(() => { });
      setInterval(check, 20 * 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    }).catch(() => { });
  }
  const APK = 'https://github.com/VickZent/cecis-fashion/releases/latest/download/cecis-fashion.apk';
  return {
    app, ios, android, standalone, APK, web: top && location.protocol === 'https:',
    canPrompt: () => !!prompt,
    install: () => { if (!prompt) return Promise.resolve(false); const p = prompt; prompt = null; p.prompt(); return p.userChoice.then(c => c.outcome === 'accepted').catch(() => false); }
  };
})();
