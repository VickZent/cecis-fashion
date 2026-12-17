# Licencias de lo que usa la prueba de arte 3D

Verificado el 2026-12-15. Si cambia algo, se vuelve a verificar la fila y se actualiza la fecha.

| Herramienta o activo | Licencia | Fuente verificada | Verificado | Como se usa aqui |
|---|---|---|---|---|
| MPFB2, datos (malla base, huesos y pesos de Mixamo) | CC0 1.0 (dominio publico) | `LICENSE.md` seccion C y `LICENSE.ASSETS.md` del repositorio de MPFB2, commit `232321450cb8f1090efb30dd70465c6749dc94d6` | 2026-12-15 | Se leen 3 archivos de datos (`base.obj`, `rig.mixamo.json`, `weights.mixamo.json`). El `.glb` resultante se puede usar sin restricciones. |
| MPFB2, codigo | GPL-3 | `LICENSE.md` seccion B y `LICENSE.CODE.md` del mismo commit | 2026-12-15 | **No se usa ni se copia.** Ningun archivo de este repositorio deriva de el (ruta B). |
| Blender (modulo `bpy` 5.0.1) | GPL-3.0 | metadatos del paquete `bpy` instalado (`GPL-3.0`) y https://www.blender.org/about/license/ | 2026-12-15 | Herramienta de generacion, fuera del repositorio. La pagina oficial dice que lo que se crea con Blender es propiedad de quien lo crea, incluido el uso comercial; los `.glb` no heredan la GPL. |
| Three.js 0.187.0 | MIT | campo `license` del paquete `three` instalado | 2026-12-15 | Se empaqueta en el visor de prueba (`tools/salon3d/dist/`, no se publica). Al publicarlo en el juego hay que conservar el aviso MIT. |
| esbuild 0.28.2 | MIT | campo `license` del paquete `esbuild` instalado | 2026-12-15 | Solo herramienta de empaquetado; no entra al juego. |
| Decodificador Draco (de Google, incluido en `three/examples/jsm/libs/draco`) | Apache-2.0 | https://github.com/google/draco (el repositorio dice Apache-2.0) | 2026-12-15 | Se copia a `dist/draco/` para descomprimir el `.glb` en el visor de prueba (`.wasm` y respaldo en JavaScript). Si se publica en el juego, conservar el aviso de la licencia Apache-2.0. |
| TRELLIS (Microsoft; modelo `TRELLIS-image-large`, imagen a 3D) | MIT (la ficha del modelo en Hugging Face dice `license: mit` y el repositorio `microsoft/TRELLIS` también) | https://huggingface.co/JeffreyXiang/TRELLIS-image-large/blob/main/README.md y https://github.com/microsoft/trellis | 2026-12-16 | Se usó desde un Space de Hugging Face con la cuenta gratis de Vick para convertir la imagen de la clienta en `assets/source/clienta1_trellis_source.glb`. El resultado es un archivo nuestro; no se copia código de TRELLIS al repositorio. |
| Imágenes generadas con Gemini (cuerpo completo y primer plano de la clienta, a partir de la imagen de Vick) | Google dice que no reclama la propiedad del contenido generado ("Google won't claim ownership"); sale de los términos del API de Gemini y de la nota sobre los Términos de Servicio de Google de 2024, no de los términos de la app de Gemini que usó Vick | https://ai.google.dev/gemini-api/terms-archive/terms_12_20_24 y https://9to5google.com/2024/04/16/google-tos-ai/ | 2026-12-16 | `assets/source/clienta1_face_closeup.jpg`. **Por confirmar antes de publicar el juego:** leer los términos de la app de Gemini con la cuenta de Vick (los de arriba son los del API) y conservar la imagen original de Vick como origen. |
| Tripo (modelo mostrado por Vick) | Plan gratis: modelos públicos y de uso no comercial, sin exportar | verificado en la sesión del 2026-12-16 en la propia cuenta | 2026-12-16 | **No se usa.** No se pagó ni se evitó ninguna restricción; ningún archivo de Tripo está en el repositorio. |
| Mixamo (personajes y animaciones de Adobe) | Terminos de Adobe: uso gratuito, sin regalias, en proyectos personales, comerciales y sin fines de lucro (incluye videojuegos) | https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html | 2026-12-15 | **No se usa en esta fase** (ver abajo). Requiere un Adobe ID. La pagina no dice nada sobre atribucion, reventa o redistribucion de los archivos, ni sobre entrenar modelos de IA: si se usa en la fase 1, antes se revisan los terminos completos de Adobe. |

## Ruta de animaciones usada en la fase 0

Las acciones `idle`, `walk` y `sit` de `assets/c1.glb` son **claves propias hechas en Blender** con
`blender/build_character.py --until anim` (la ruta de respaldo del plan): no vienen de Mixamo ni de otra fuente externa,
y por eso no arrastran ninguna licencia. Usan los mismos nombres de hueso `mixamorig:*`, asi que se pueden cambiar por clips
de Mixamo mas adelante sin tocar el modelo.

## Lo que no es licencia pero conviene saber (verificado el 2026-12-15)

- El visor de prueba y el tablero (`tools/salon3d/dist/`, `tools/salon3d/board/`) no se publican en el juego ni en Render.
  Solo el visor se subio como pagina privada de Claude para que Vick lo abra en su celular.
- La pagina privada no sirve archivos `.glb`: ahi la clienta viaja como `c1.glb.txt` (el mismo archivo en base64) y el visor la decodifica.
  El juego sirve el `.glb` normal.
