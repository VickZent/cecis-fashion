// Empaqueta el visor de la fase 0 en tools/salon3d/dist/ (carpeta ignorada por git; no forma parte del juego).
// Uso: cd tools/salon3d && node build.mjs
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "dist");
const repo = join(here, "..", "..");

const needed = [
  join(here, "assets", "c1.glb"),
  join(here, "assets", "c1_trellis.glb"),
  join(here, "assets", "c1.face_uv.json"),
  join(repo, "www", "js", "art.js"),
  join(repo, "www", "js", "data.js"),
  join(repo, "www", "js", "cast.js"),
  join(here, "node_modules", "three", "examples", "jsm", "libs", "draco", "gltf"),
];
for (const p of needed) {
  if (!existsSync(p)) {
    console.error("falta " + p + " (corre `npm install` y construye el modelo con tools/salon3d/blender/build_character.py)");
    process.exit(1);
  }
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await build({
  entryPoints: [join(here, "viewer", "src", "main.js")],
  outfile: join(dist, "app.js"),
  bundle: true,
  format: "esm",
  target: "es2020",
  minify: true,
  legalComments: "none",
  logLevel: "warning",
});

cpSync(join(here, "viewer", "index.html"), join(dist, "index.html"));
cpSync(join(here, "assets", "c1.glb"), join(dist, "c1.glb"));
// Copia en base64 para hospedajes que no sirven .glb (el visor la usa solo si c1.glb no llega).
writeFileSync(join(dist, "c1.glb.txt"), readFileSync(join(here, "assets", "c1.glb")).toString("base64"));
cpSync(join(here, "assets", "c1.face_uv.json"), join(dist, "c1.face_uv.json"));
// Ruta B (clienta de TRELLIS, ?model=trellis): el mismo trato.
cpSync(join(here, "assets", "c1_trellis.glb"), join(dist, "c1_trellis.glb"));
writeFileSync(join(dist, "c1_trellis.glb.txt"), readFileSync(join(here, "assets", "c1_trellis.glb")).toString("base64"));
// El visor usa ART (paletas), DATA (colores de blusa) y CAST (la clienta c1) tal como estan en el juego.
for (const f of ["art.js", "data.js", "cast.js"]) cpSync(join(repo, "www", "js", f), join(dist, f));
// Decodificador Draco de Three.js (el .glb va comprimido con Draco).
cpSync(join(here, "node_modules", "three", "examples", "jsm", "libs", "draco", "gltf"), join(dist, "draco"), { recursive: true });

console.log("dist listo: " + dist);
