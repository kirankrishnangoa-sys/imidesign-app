import { build } from "esbuild";
import { cpSync, mkdirSync, existsSync } from "node:fs";
const watch = process.argv.includes("--watch");
mkdirSync("dist", { recursive: true });
for (const f of ["index.html", "styles.css", ".htaccess", "manifest.webmanifest", "sw.js"]) cpSync("public/" + f, "dist/" + f);
cpSync("public/icons", "dist/icons", { recursive: true });
if (!existsSync("dist/config.js")) cpSync("public/config.js", "dist/config.js"); // never overwrite your keys
await build({ entryPoints: ["src/main.jsx"], bundle: true, minify: true, sourcemap: false, target: ["es2020", "safari14"], outfile: "dist/app.js",
  jsx: "automatic", jsxImportSource: "preact", legalComments: "none", logLevel: "info" });
