'use strict';
/* Ceci's Fashion - arranque */
load();
goTitle();
document.addEventListener('visibilitychange', () => { if (document.hidden && S) save(); });
document.addEventListener('pointerdown', () => SND.unlock(), { once: true });
