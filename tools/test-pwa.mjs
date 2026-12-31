// PWA do Launcher web (31 dez 2026). Corre com: node tools/test-pwa.mjs
import assert from "node:assert";
import { existsSync, readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

const m = JSON.parse(read("site/manifest.webmanifest"));
assert.equal(m.display, "standalone");
assert.equal(m.scope, "./");
assert.ok(m.id && m.name && m.short_name && m.description);
assert.ok(m.icons.some((i) => i.purpose === "any"));
assert.ok(m.icons.some((i) => i.purpose === "maskable"));
for (const icon of m.icons)
  assert.ok(existsSync(new URL("../site/" + icon.src, import.meta.url)), icon.src);
assert.ok(m.shortcuts.some((s) => s.url.includes("demo.html")));

for (const page of ["index", "demo", "browser"]) {
  const t = read(`site/${page}.html`);
  assert.ok(t.includes('rel="manifest"'), page + " manifest");
  assert.ok(t.includes("assets/pwa.js"), page + " pwa.js");
  assert.ok(t.includes('name="theme-color"'), page + " theme-color");
}
const home = read("site/index.html");
assert.ok(home.includes('id="pwa-install"') && home.includes('data-i18n="pwa_install"'));
const i18n = read("site/assets/i18n.js");
assert.ok(i18n.includes("Install as an app") && i18n.includes("Instalar como app"), "PT/EN");
assert.ok(i18n.includes("Add to Home Screen") &&
  i18n.includes("Adicionar ao ecrã principal"), "dica iOS PT/EN");
const pwa = read("site/assets/pwa.js");
assert.ok(pwa.includes("beforeinstallprompt") && pwa.includes("appinstalled"));

const sw = read("site/sw.js");
assert.ok(sw.includes("ca-launcher-web-v3-pwa"));
assert.ok(sw.includes("fetch(request).catch"), "navegacao network-first");
assert.ok(sw.includes("url.origin !== self.location.origin"),
  "CheerpJ/skins/API nunca cacheados");
assert.ok(sw.includes("offline.html") && sw.includes("assets/pwa.js"));
assert.ok(sw.includes("k.startsWith(CACHE_PREFIX)"), "so apaga caches proprias");
const off = read("site/offline.html");
assert.ok(off.includes("You are offline") && off.includes("Estás offline"));
assert.ok(off.includes("Microsoft/Mojang"), "offline honesto sem login");
console.log("test-pwa (launcher) OK");
