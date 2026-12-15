# Licencias de lo que usa la prueba de arte 3D

Verificado el 2026-12-15. Si cambia algo, se vuelve a verificar la fila y se actualiza la fecha.

| Herramienta o activo | Licencia | Fuente verificada | Verificado | Como se usa aqui |
|---|---|---|---|---|
| MPFB2, datos (malla base, huesos y pesos de Mixamo) | CC0 1.0 (dominio publico) | `LICENSE.md` seccion C y `LICENSE.ASSETS.md` del repositorio de MPFB2, commit `232321450cb8f1090efb30dd70465c6749dc94d6` | 2026-12-15 | Se leen 3 archivos de datos (`base.obj`, `rig.mixamo.json`, `weights.mixamo.json`). El `.glb` resultante se puede usar sin restricciones. |
| MPFB2, codigo | GPL-3 | `LICENSE.md` seccion B y `LICENSE.CODE.md` del mismo commit | 2026-12-15 | **No se usa ni se copia.** Ningun archivo de este repositorio deriva de el (ruta B). |
| Blender (modulo `bpy` 5.0.1) | GPL-3.0 | metadatos del paquete `bpy` instalado (`GPL-3.0`) y https://www.blender.org/about/license/ | 2026-12-15 | Herramienta de generacion, fuera del repositorio. La pagina oficial dice que lo que se crea con Blender es propiedad de quien lo crea, incluido el uso comercial; los `.glb` no heredan la GPL. |
| Three.js 0.187.0 | MIT | campo `license` del paquete `three` instalado | 2026-12-15 | Se empaqueta en el visor de prueba (`tools/salon3d/dist/`, no se publica). Al publicarlo en el juego hay que conservar el aviso MIT. |
| esbuild 0.28.2 | MIT | campo `license` del paquete `esbuild` instalado | 2026-12-15 | Solo herramienta de empaquetado; no entra al juego. |
| Mixamo (personajes y animaciones de Adobe) | Terminos de Adobe: uso gratuito, sin regalias, en proyectos personales, comerciales y sin fines de lucro (incluye videojuegos) | https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html | 2026-12-15 | **No se usa en esta fase** (ver abajo). Requiere un Adobe ID. La pagina no dice nada sobre atribucion, reventa o redistribucion de los archivos, ni sobre entrenar modelos de IA: si se usa en la fase 1, antes se revisan los terminos completos de Adobe. |

## Ruta de animaciones usada en la fase 0

Las acciones `idle`, `walk` y `sit` de `assets/c1.glb` son **claves propias hechas en Blender** con
`blender/build_character.py --until anim` (la ruta de respaldo del plan): no vienen de Mixamo ni de otra fuente externa,
y por eso no arrastran ninguna licencia. Usan los mismos nombres de hueso `mixamorig:*`, asi que se pueden cambiar por clips
de Mixamo mas adelante sin tocar el modelo.
