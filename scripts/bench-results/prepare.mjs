// Prepara una bóveda y un perfil nuevos. Abrir con Obsidian --user-data-dir=".../profile".
import { build } from "esbuild";
import { builtinModules } from "node:module";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { resolve, join } from "node:path";
const name = process.argv[2];
if (!name || !/^[a-zA-Z0-9-]+$/.test(name)) throw Error("Indica un identificador nuevo para la medición.");
const mode = process.argv[3] ?? "fixture";
if (!["fixture", "maintenance"].includes(mode)) throw Error("Elige fixture o maintenance.");
const base = resolve("dist", "bench-" + name);
await mkdir(resolve("dist"), { recursive: true });
await mkdir(base); // Nunca sustituir una medición ni un perfil existente.
const vault = join(base, "vault"), profile = join(base, "profile");
const config = join(vault, ".obsidian"), plugin = join(config, "plugins", "results-benchmark");
await mkdir(plugin, { recursive: true });
await mkdir(profile);
const json = (path, value) => writeFile(path, JSON.stringify(value), "utf8");
await json(join(profile, "obsidian.json"), { vaults: { "a001b002c003d004": { path: vault, ts: Date.now(), open: true } } });
await json(join(config, "app.json"), { safeMode: false });
await json(join(config, "community-plugins.json"), ["results-benchmark"]);
await json(join(plugin, "manifest.json"), { id: "results-benchmark", name: "Resultados sintéticos", author: "Zotero Library", description: "Medición local", minAppVersion: "1.15.0", version: "1.0.0", isDesktopOnly: true });
await build({ entryPoints: [`scripts/bench-results/${mode}.mjs`], bundle: true, format: "cjs", platform: "node", target: "es2020", external: ["obsidian", "electron", ...builtinModules], outfile: join(plugin, "main.js") });
await copyFile("styles.css", join(plugin, "styles.css"));
console.log(profile);
