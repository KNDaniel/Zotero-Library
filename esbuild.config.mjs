import esbuild from "esbuild";
import process from "process";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { builtinModules } from "node:module";

const prod = process.argv[2] === "production";
const root = dirname(fileURLToPath(import.meta.url));

// Obsidian descarga tres adjuntos. El aviso acompaña al JavaScript instalado.
const notices = prod ? await Promise.all(["LICENSE", "THIRD-PARTY-NOTICES.md"].map(
  name => readFile(resolve(root, name), "utf8"),
)) : [];
const licenseText = notices.join("\n").replace(/\r\n/g, "\n").replaceAll("*/", "* /");

const context = await esbuild.context({
  absWorkingDir: root,
  entryPoints: [resolve(root, "src/main.ts")],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*", ...builtinModules, ...builtinModules.map((name) => `node:${name}`)],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: prod ? false : "inline",
  treeShaking: true,
  minify: prod,
  footer: prod ? { js: `/*!\n${licenseText}\n*/` } : undefined,
  outfile: resolve(root, "main.js"),
});

if (prod) {
  await context.rebuild();
  process.exit(0);
} else {
  await context.watch();
}
