# Ceci's Fashion

Juego de salón de belleza para el navegador: faciales, imperfecciones, cejas, pestañas, maquillaje, cabello, uñas y vestuario. Atiende clientas, gana dafcoins y fama, mejora tus herramientas, decora tu salón y múdate a locales más grandes.

- **Web / iPhone:** la carpeta `www/` se publica como sitio estático en Render. En iPhone se agrega a inicio desde Safari (Compartir → Agregar a inicio).
- **Android:** GitHub Actions genera `cecis-fashion.apk` con Capacitor y lo publica en *Releases*. El APK carga la versión publicada en Render, así que los cambios llegan solos con el aviso **Actualizar**.

## Publicar cambios
Sube los cambios a `main`. Render vuelve a publicar `www/` y el juego muestra el aviso de nueva versión. El APK solo se vuelve a compilar cuando cambian `capacitor.config.json`, `package.json`, `android-res/` o el workflow.

## Render (sitio estático)
- Build command: `sed -i "s/__BUILD__/${RENDER_GIT_COMMIT:-dev}/" www/sw.js`
- Publish directory: `www`
