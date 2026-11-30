/**
 * Builds the public verifier into ONE self-contained file: dist/index.html (inline JS + CSS, no external requests
 * except the chain RPC and the TAR's dataUri). Open it from disk or serve it from any static host (GitHub Pages).
 *
 *   pnpm --filter @vula/web-verifier build
 *   VULA_DEFAULT_TAR=urn:tar:eip155.… to change the pre-filled TAR id
 */
import { build, type Plugin } from "esbuild";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SHADOWNET_TAR = "urn:tar:eip155.127823:6a993a937dd8bc469e48dc2bcf327ef5c9d3f927";

/** node:crypto -> @noble shim (SHA-256, Ed25519 verify). Nothing else from Node may reach the bundle. */
const browserCrypto: Plugin = {
  name: "browser-crypto",
  setup(b) {
    b.onResolve({ filter: /^(node:)?crypto$/ }, () => ({ path: resolve(here, "src/shims/node-crypto.ts") }));
    b.onResolve({ filter: /^node:/ }, (a) => ({ errors: [{ text: `${a.path} imported by ${a.importer}: not available in the browser bundle` }] }));
  },
};

const result = await build({
  entryPoints: [resolve(here, "src/main.ts")],
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  minify: true,
  write: false,
  legalComments: "none",
  plugins: [browserCrypto],
  inject: [resolve(here, "src/shims/buffer.ts")],
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
});

const js = result.outputFiles[0]!.text.replace(/<\/script/gi, "<\\/script");
const samplePath = resolve(here, "samples/sample.proof.json");
const sample = existsSync(samplePath) ? JSON.parse(readFileSync(samplePath, "utf8")) : null;
const config =
  `window.VULA_DEFAULT_TAR=${JSON.stringify(process.env.VULA_DEFAULT_TAR || SHADOWNET_TAR)};` +
  `window.VULA_SAMPLE_PROOF=${JSON.stringify(sample).replace(/</g, "\\u003c")};`;

const html = readFileSync(resolve(here, "src/index.html"), "utf8")
  .replace("/*VULA_CONFIG*/", () => config)
  .replace("/*VULA_APP*/", () => js);
mkdirSync(resolve(here, "dist"), { recursive: true });
writeFileSync(resolve(here, "dist/index.html"), html);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(0)} KiB  (sample proof: ${sample ? "yes" : "no"})`);
