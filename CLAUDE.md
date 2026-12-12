# Ceci's Fashion: notas para quien continúe el proyecto

Juego web de salón de belleza de Vick (usuario de GitHub VickZent). Hablarle siempre en español. Sin emojis dentro de la interfaz del juego.

## Lo que Vick pidió y sigue vigente
- Arte "semirrealista 2D con acabado de ilustración digital (pintura suave o airbrush)". Nada de caras con acabado fotográfico.
- Personajes originales. No copiar de forma idéntica el arte del juego de referencia.
- Todo el arte nuevo se genera con Gemini desde el navegador integrado. Si Gemini llega a su límite (unas 10 imágenes por ventana), el respaldo es Leonardo AI (plan gratuito).
- Los diseños de clientas actuales (c1, c2, c3) se quedan. No crear clientas nuevas hasta que él lo pida.
- Seguir puliendo el juego hasta que quede "perfecto".

## Estructura (carpeta `www/`, sin build)
- `index.html` carga los scripts en este orden: art, cast, toolart, aiart, data, core, snd, clients, stations, stations2, stations3, svc, screens, pwa, main.
- `js/data.js`: catálogos y balance (LOCALES, SERVICES, ORDER, KITS, WAX_TYPES, WAX_ZONES, MASKS, etc.).
- `js/core.js`: utilidades, estado guardado `S`, `Stage` (escenario con capas y punteros), `Paint` (lienzo de pintura con cobertura y texturas), `PARTS` (capas dinámicas de la cara).
- `js/snd.js`: motor de sonido ASMR en Web Audio (`SND.rub`, `SND.rip`, `SND.spray`, etc.). El frotado sigue la velocidad del dedo.
- `js/clients.js`: generación de clientas (`makeClient`, `makeWax`, `makeTangle`), preferencias y calificación.
- `js/stations.js`, `stations2.js`, `stations3.js`: los pasos de cada servicio (`STEPS.<servicio>`). `stations3.js` tiene depilación y desenredado.
- `js/svc.js`: bandeja de opciones, flujo del servicio, revelación antes/después. Un paso puede llevar `keep: 1` para conservar la pintura del paso anterior y `pfx` para un filtro CSS sobre el lienzo.
- `js/art.js` (dibujo vectorial, iconos) y `js/aiart.js` (retrato con imágenes pintadas, herramientas y productos pintados, cabello enredado).
- `js/cast.js` y `js/toolart.js` los genera el script de recorte; no se editan a mano.
- `img/cast`, `img/cloth`, `img/acc`, `img/tools`: imágenes pintadas en webp. `sw.js` lista los archivos que se precargan (hay que añadir ahí cada archivo nuevo).

### Cómo añadir un servicio nuevo
1. `data.js`: entrada en `SERVICES`, en `ORDER`, un `KITS` con el mismo nombre si lleva nivel de herramientas, y el local donde se desbloquea en `LOCALES`.
2. Icono en `ART.icon` (objeto `IC` en `art.js`).
3. `clients.js`: datos de la clienta en `makeClient`, preferencias en `makePrefs` y su `case` en `prefMet`.
4. `STEPS.<id> = sv => [ ...pasos ]` en `stations*.js`. Cada paso tiene `id, t, view, tool, hint, setup, tray, down/move/up/hold, leave`. Terminar con `stepDone()`.
5. Si algo se dibuja sobre la cara, agregarlo a `ART.imperf` o a una parte nueva en `PARTS` para que también salga en el antes/después.
6. Añadir el script a `index.html` y a `sw.js`.

## Probar
- Servir `www/` con `python3 -m http.server 8766` y abrirlo con Playwright usando `/usr/bin/google-chrome`, viewport 390x844.
- Atajos útiles en la consola de la página: `S.review = true` (todo desbloqueado), `makeClient()`, `startService(c)`, `SV`, `ST`.
- Hacer una pasada completa de todos los servicios antes de publicar. Hay que mirar capturas, no solo que no haya errores.

## Publicar
- Hacer push a `main`. Render publica `www/` y pone el SHA del commit en `sw.js` (`VERSION`). Tarda unos 170 segundos.
- Para verificar, abrir el sitio en el navegador integrado y ejecutar `fetch('/sw.js',{cache:'no-store'})`; el `VERSION` debe ser el SHA nuevo. El sandbox de Claude no alcanza `onrender.com` por el proxy.
- El APK de Android solo se recompila al cambiar `capacitor.config.json`, `package.json`, `android-res/` o el workflow. Carga el sitio de Render, así que los cambios web no requieren APK nuevo.
- Sitio: https://cecis-fashion.onrender.com. Repo: github.com/VickZent/cecis-fashion.

## Arte con Gemini (cómo se hizo)
- Se piden hojas de objetos en una cuadrícula con fondo turquesa liso (#20b2c4). Las partes que deben poder teñirse van en verde puro (#00c800).
- El script `tools/recortar_hojas.py` recorta cada pieza, quita el fondo, separa la capa tintable (`<nombre>_t.webp`) del cuerpo (`<nombre>_b.webp`), calcula el ancla de cada herramienta y regenera `www/js/toolart.js` y la lista de `www/sw.js`. Uso: `python3 tools/recortar_hojas.py <hoja.png> <A|B|C>` (necesita `opencv-python-headless` y `numpy`). Las hojas A y B son de 4x3 piezas y la C de 3x3; para una hoja nueva se añade su lista en `SHEETS` y su tamaño en `GRID`.
- `tools/tool_meta.json` acumula los datos de todas las piezas. Hay que subirlo al repo después de cada corrida, si no, una corrida futura borraría piezas anteriores de `toolart.js`.
- La hoja C (cera, banda, calentador, aloe, spray, cepillo, aceite, scrunchie) se cortó con este script; volver a correrlo sobre su PNG deja los archivos idénticos.
- Gemini entrega las imágenes por descarga del navegador; Vick tiene que aceptar la descarga. Solo se pueden traer a la sesión los archivos `cf_*.png` que se acaban de generar, por ruta exacta.

## Estado
Hecho y publicado: clientas pintadas, ropa y accesorios, herramientas y productos pintados, sonidos ASMR, texturas, depilación con cera (cera, banda, jalón, calmante), cabello enredado (spray, cepillo, peine).

Pendiente o por decidir con Vick:
- Fondos de cada local, portada e ícono del juego.
- Clientas nuevas (solo cuando él lo pida).
- Imágenes pintadas todavía sin usar: `p_scrunchie` (liga de satín) y `p_calentador` (calentador de cera).
- Revisar con un teléfono real el volumen y la sensación de los sonidos y del jalón de la cera.

## Reglas de seguridad de este proyecto
- Nunca escribir contraseñas, claves ni tokens en archivos del repo. Las contraseñas las escribe Vick.
- La carpeta Descargas de Vick tiene archivos personales: no listarla ni leerla. Solo staging por ruta exacta de imágenes recién generadas.
- No borrar ni tocar tokens o claves de otros proyectos (por ejemplo los de Conquián).
