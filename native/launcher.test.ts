// Fresh tests for C_A Launcher pure logic. Run: bun test
import { test, expect } from "bun:test";
import {
  offlineUuid, rulesAllow, expandArgs, flattenArgs, mavenPath,
  performanceFlags, mergeConfig, mergeProfiles, crc32, zipStore, unzipEntries,
  optionsForPreset, suggestRamMb, pickModrinthFile, FPS_PRESETS, PERF_MODS,
} from "./launcher.ts";

test("offline UUID is deterministic, version 3, IETF variant", () => {
  const a = offlineUuid("Cao_Atrevido");
  expect(a).toBe(offlineUuid("Cao_Atrevido"));
  expect(a).not.toBe(offlineUuid("Steve"));
  expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-3[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("rulesAllow respects OS rules", () => {
  expect(rulesAllow(undefined, "linux")).toBe(true);
  expect(rulesAllow([{ action: "allow", os: { name: "windows" } }], "linux")).toBe(false);
  expect(rulesAllow([{ action: "allow", os: { name: "windows" } }], "windows")).toBe(true);
  expect(rulesAllow([{ action: "allow" }, { action: "disallow", os: { name: "osx" } }], "osx")).toBe(false);
  expect(rulesAllow([{ action: "allow" }, { action: "disallow", os: { name: "osx" } }], "linux")).toBe(true);
});

test("expandArgs replaces placeholders, unknown -> empty", () => {
  expect(expandArgs(["--name", "${auth_player_name}", "${nope}"], { auth_player_name: "Cao_Atrevido" }))
    .toEqual(["--name", "Cao_Atrevido", ""]);
});

test("flattenArgs applies rules and arrays", () => {
  const args = ["-cp", { rules: [{ action: "allow", os: { name: "osx" } }], value: ["-XstartOnFirstThread"] },
    { rules: [{ action: "allow", os: { name: "windows" } }], value: "-Dwin=true" }];
  expect(flattenArgs(args, "linux")).toEqual(["-cp"]);
  expect(flattenArgs(args, "osx")).toEqual(["-cp", "-XstartOnFirstThread"]);
});

test("mavenPath builds jar path", () => {
  expect(mavenPath("net.fabricmc:fabric-loader:0.16.9")).toContain("fabric-loader-0.16.9.jar");
  expect(mavenPath("org.lwjgl:lwjgl:3.3.3:natives-linux")).toContain("lwjgl-3.3.3-natives-linux.jar");
});

test("performance flags: G1GC preset, off is empty", () => {
  expect(performanceFlags("off")).toEqual([]);
  expect(performanceFlags("performance")).toContain("-XX:+UseG1GC");
  expect(performanceFlags("balanced")).toContain("-XX:+UseG1GC");
});

test("mergeConfig sanitizes and clamps", () => {
  const cfg = mergeConfig({ ramMb: 999999, fpsPreset: "bogus", accounts: [{ name: "Steve" }],
    activeAccount: "Nobody", performance: "performance" });
  expect(cfg.ramMb).toBe(65536);
  expect(cfg.fpsPreset).toBe("equilibrado");
  expect(cfg.activeAccount).toBe("Steve");
  expect(cfg.performance).toBe("performance");
  expect(mergeConfig(null).accounts[0].name).toBe("Cao_Atrevido");
});

test("mergeProfiles: child wins, libraries dedupe, args concat", () => {
  const parent = { id: "1.21", mainClass: "net.minecraft.client.main.Main",
    libraries: [{ name: "a:b:1" }, { name: "c:d:1" }],
    arguments: { game: ["--a"], jvm: ["-X"] }, assetIndex: { id: "17" } };
  const child = { id: "fabric", inheritsFrom: "1.21", mainClass: "net.fabricmc.loader.Main",
    libraries: [{ name: "c:d:2" }, { name: "e:f:1" }],
    arguments: { game: ["--b"], jvm: [] } };
  const merged = mergeProfiles(parent, child);
  expect(merged.mainClass).toBe("net.fabricmc.loader.Main");
  expect(merged.libraries.map((l: any) => l.name).sort()).toEqual(["a:b:1", "c:d:2", "e:f:1"]);
  expect(merged.arguments.game).toEqual(["--a", "--b"]);
  expect(merged.assetIndex.id).toBe("17");
});

test("zipStore/unzipEntries round-trip + crc32 known value", () => {
  expect(crc32(Buffer.from("123456789"))).toBe(0xcbf43926);
  const zip = zipStore([
    { name: "pack.mcmeta", data: Buffer.from("{}") },
    { name: "data/x/function/welcome.mcfunction", data: Buffer.from("say ola\n") },
  ]);
  const entries = unzipEntries(zip);
  expect(entries.map((e) => e.name)).toEqual(["pack.mcmeta", "data/x/function/welcome.mcfunction"]);
  expect(entries[1].data.toString()).toBe("say ola\n");
});

test("optionsForPreset: FPS Máximo lowers render distance, keeps unknown keys", () => {
  const out = optionsForPreset("fps-maximo", "renderDistance:32\ncustomKey:hello\nenableVsync:true\n");
  expect(out).toContain("renderDistance:8");
  expect(out).toContain("enableVsync:false");
  expect(out).toContain("customKey:hello");
  expect(out).toContain("maxFps:260");
  const quality = optionsForPreset("qualidade");
  expect(quality).toContain("renderDistance:16");
  expect(FPS_PRESETS["equilibrado"].jvm).toBe("performance");
});

test("suggestRamMb scales with system RAM", () => {
  const gb = 1024 ** 3;
  expect(suggestRamMb(4 * gb)).toBe(2048);
  expect(suggestRamMb(8 * gb)).toBe(4096);
  expect(suggestRamMb(16 * gb)).toBe(6144);
  expect(suggestRamMb(64 * gb)).toBe(8192);
});

test("pickModrinthFile picks newest primary file with hashes (mocked Modrinth)", () => {
  const versions = [
    { version_number: "0.5.0", date_published: "2024-01-01T00:00:00Z",
      files: [{ url: "https://cdn.modrinth.com/old.jar", filename: "old.jar", primary: true,
        hashes: { sha1: "aaa" } }] },
    { version_number: "0.6.0", date_published: "2025-01-01T00:00:00Z",
      files: [{ url: "https://cdn.modrinth.com/src.jar", filename: "src.jar", primary: false },
        { url: "https://cdn.modrinth.com/sodium.jar", filename: "sodium.jar", primary: true,
          hashes: { sha1: "bbb", sha512: "ccc" } }] },
  ];
  const picked = pickModrinthFile(versions);
  expect(picked?.filename).toBe("sodium.jar");
  expect(picked?.sha1).toBe("bbb");
  expect(pickModrinthFile([])).toBeNull();
  expect(PERF_MODS.map((m) => m.slug)).toContain("sodium");
});

import { CA_MODS, installCaMod, defaultConfig, mergeConfig, VERSION } from "./launcher.ts";
import { CA_HUD_JAR_B64 } from "./ca-hud-jar.ts";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("1.5.0 Cao_Atrevido in-game mods listed and HUD jar installs", () => {
  expect(VERSION).toBe("2.2.2");
  const hud = CA_MODS.find((m) => m.id === "cao-atrevido-hud");
  expect(hud?.kind).toBe("fabric-mod");
  expect(CA_MODS.some((m) => m.id === "cao-hud-datapack")).toBe(true);
  const jar = Buffer.from(CA_HUD_JAR_B64, "base64");
  expect(jar.subarray(0, 2).toString()).toBe("PK");
  const cfg = defaultConfig();
  cfg.gameDir = mkdtempSync(join(tmpdir(), "ca-launcher-"));
  cfg.activeInstance = "";
  const dest = installCaMod(cfg, "cao-atrevido-hud");
  expect(existsSync(dest)).toBe(true);
  expect(readFileSync(dest).equals(jar)).toBe(true);
});


import { parseServerAddress, joinServerArgs, normalizeServerStatus } from "./launcher.ts";

test("1.5.0 server address parsing rejects unsafe input", () => {
  expect(parseServerAddress("Umasimplescasa4ever.aternos.me")?.display)
    .toBe("umasimplescasa4ever.aternos.me");
  expect(parseServerAddress("play.example.com:25566")?.port).toBe(25566);
  expect(parseServerAddress("play.example.com:25565")?.display).toBe("play.example.com");
  expect(parseServerAddress("localhost")).toBeNull();
  expect(parseServerAddress("a b.com; rm -rf")).toBeNull();
  expect(parseServerAddress("example.com:99999")).toBeNull();
  expect(parseServerAddress("https://example.com")).toBeNull();
});

test("1.5.0 direct-join args: quickPlay >=1.20, legacy before", () => {
  expect(joinServerArgs("1.21.4", "umasimplescasa4ever.aternos.me"))
    .toEqual(["--quickPlayMultiplayer", "umasimplescasa4ever.aternos.me:25565"]);
  expect(joinServerArgs("fabric-loader-0.16.9-1.21.4", "play.example.com:25566"))
    .toEqual(["--quickPlayMultiplayer", "play.example.com:25566"]);
  expect(joinServerArgs("1.16.5", "play.example.com"))
    .toEqual(["--server", "play.example.com", "--port", "25565"]);
  expect(() => joinServerArgs("1.21.4", "bad address")).toThrow();
});

test("1.5.0 server status normalization (mocked mcsrvstat)", () => {
  const on = normalizeServerStatus("umasimplescasa4ever.aternos.me", {
    online: true, version: "1.21.4",
    players: { online: 2, max: 20, list: [{ name: "Cao_Atrevido" }, { name: "Amigo" }] },
    motd: { clean: ["§aCasa", "do Miguel"] },
  });
  expect(on.online).toBe(true);
  expect(on.playersOnline).toBe(2);
  expect(on.playerNames).toEqual(["Cao_Atrevido", "Amigo"]);
  expect(on.motd).toBe("Casa do Miguel");
  const placeholder = normalizeServerStatus("umasimplescasa4ever.aternos.me", {
    online: true, version: "● Offline",
    players: { online: 0, max: 20 },
    motd: { clean: ["This server is offline."] },
  });
  expect(placeholder.online).toBe(false);
  const off = normalizeServerStatus("umasimplescasa4ever.aternos.me", { online: false });
  expect(off.online).toBe(false);
  expect(off.note).toContain("Dawn");
  // default config ships Miguel's Aternos server entry
  expect(defaultConfig().servers[0].address).toBe("Umasimplescasa4ever.aternos.me");
  expect(mergeConfig({ servers: [{ name: "X", address: "bad address" }] }).servers[0].address)
    .toBe("Umasimplescasa4ever.aternos.me");
});

import { isAternosAddress, aternosStartPrompt } from "./launcher.ts";

test("1.6.1 Aternos detection asks, never starts directly", () => {
  expect(isAternosAddress("Umasimplescasa4ever.aternos.me")).toBe(true);
  expect(isAternosAddress("play.example.com")).toBe(false);
  const p = aternosStartPrompt("Umasimplescasa4ever.aternos.me")!;
  expect(p.canStartDirectly).toBe(false);
  expect(p.question).toContain("inicie");
  expect(p.options.map((o) => o.id)).toEqual(["dawn", "aternos", "later"]);
  expect(p.options[1].url).toBe("https://aternos.org/server/");
  expect(aternosStartPrompt("play.example.com")).toBeNull();
});

test("1.6.1 legacy integration fields are stripped from config", () => {
  const legacy = "fal" + "ix";
  const cfg: any = mergeConfig({ [legacy + "ApiKey"]: "secret", [legacy + "ServerId"]: 42 });
  expect(JSON.stringify(cfg).toLowerCase()).not.toContain(legacy);
  expect(JSON.stringify(cfg)).not.toContain("secret");
});

test("1.7.0 host singleplayer via official e4mc with credit", async () => {
  const src = await Bun.file(new URL("./launcher.ts", import.meta.url)).text();
  const ui = await Bun.file(new URL("./gui.py", import.meta.url)).text();
  expect(src).toContain('slug: "e4mc"');
  expect(src).toContain("vgskye");
  expect(src).toContain("installHostMod");
  expect(src).toContain("--host");
  expect(ui).toContain("Alojar mundo (e4mc)");
  expect(ui).toContain("tkinter");
});

import { packFormat, buildPackFiles, validateCapePng, pngEncode, vtVersion,
  flattenVtCategories, modrinthFacets, normalizeModrinthHit, mcVersionOf,
  curseForgeKeyState, PERF_MODS as PERF2 } from "./launcher.ts";

test("1.8.0 pack creator builds valid RP/DP files", () => {
  expect(packFormat("1.21.4", "resourcepack")).toBe(46);
  expect(packFormat("1.21.4", "datapack")).toBe(61);
  const rp = buildPackFiles({ kind: "resourcepack", name: "O Meu Pack", mcVersion: "1.21.4",
    menu: { singleplayer: "Jogar!" }, splashes: ["C_A!"] });
  const names = rp.map((f) => f.name);
  expect(names).toContain("pack.mcmeta"); expect(names).toContain("pack.png");
  expect(names).toContain("assets/minecraft/texts/splashes.txt");
  const dp = buildPackFiles({ kind: "datapack", name: "Kit Inicial", mcVersion: "1.21.4",
    welcome: "Olá", kit: ["diamond_sword"], recipe: { ingredients: ["dirt", "stick"], result: "diamond", count: 2 } });
  expect(dp.map((f) => f.name)).toContain("data/kit_inicial/function/kit.mcfunction");
  expect(dp.map((f) => f.name)).toContain("data/kit_inicial/recipe/criado.json");
});

test("1.8.0 cape PNG validation 64x32", () => {
  const png = pngEncode(64, 32, Buffer.alloc(64 * 32 * 4, 200));
  expect(validateCapePng(png)).toEqual({ width: 64, height: 32 });
  expect(() => validateCapePng(Buffer.from("not png"))).toThrow();
  expect(() => validateCapePng(pngEncode(10, 10, Buffer.alloc(400)))).toThrow();
});

test("1.8.0 Vanilla Tweaks flatten + version", () => {
  expect(vtVersion("1.21.4")).toBe("1.21");
  const flat = flattenVtCategories({ categories: [{ category: "Survival",
    packs: [{ name: "multiplayer sleep", display: "Multiplayer Sleep", description: "<b>1</b> dorme" }],
    categories: [{ category: "GUI", packs: [{ name: "DarkUI", display: "Dark UI" }] }] }] });
  expect(flat[0].packs[0].name).toBe("multiplayer sleep");
  expect(flat[0].packs[0].description).toBe("1 dorme");
  expect(flat[1].packs[0].category).toBe("GUI");
});

test("1.8.0 Modrinth facets/hit + CurseForge needs own key", () => {
  expect(JSON.parse(modrinthFacets("mod", "1.21.4", "fabric")))
    .toEqual([["project_type:mod"], ["versions:1.21.4"], ["categories:fabric"]]);
  const hit = normalizeModrinthHit({ slug: "sodium", title: "Sodium", project_type: "mod", downloads: 5 });
  expect(hit.url).toBe("https://modrinth.com/mod/sodium");
  expect(curseForgeKeyState().note).toContain("console.curseforge.com");
});

test("1.8.0 optimization default all profiles, credits, no guarantee", async () => {
  expect(defaultConfig().optimizeByDefault).toBe(true);
  expect(mergeConfig({ optimizeByDefault: false }).optimizeByDefault).toBe(false);
  expect(mcVersionOf("fabric-loader-0.16.10-1.21.4")).toBe("1.21.4");
  expect(PERF2.length).toBeGreaterThanOrEqual(12);
  expect(PERF2.every((m) => m.author && m.slug)).toBe(true);
  const src = await Bun.file(new URL("./launcher.ts", import.meta.url)).text();
  expect(src).toContain("ensureOptimization");
  expect(src).toContain("Sem garantia de FPS");
  expect(VERSION).toBe("2.2.2");
});

test("2.0.0 janela nativa sem HTML, sem browser, sem servidor local", async () => {
  const src = await Bun.file(new URL("./launcher.ts", import.meta.url)).text();
  const gui = await Bun.file(new URL("./gui.py", import.meta.url)).text();
  expect(src).not.toContain("UI_HTML");
  expect(src).not.toContain("Bun.serve");
  expect(src).not.toContain("47615");
  expect(src).not.toContain("text/html");
  expect(src).toContain("openGui");
  expect(gui).toContain("import tkinter");
  expect(gui).toContain("JOGAR");
  expect(gui).toContain("padding=(8, 3)"); // botoes pequenos
  expect(gui).not.toContain("<html");
  expect(VERSION).toBe("2.2.2");
});

import { versionRangeAllows, fabricModCompatible, caHudCompatible, requiredJava,
  pickJava, javaRuntimeOsKey, quarantineIncompatibleMods } from "./launcher.ts";
import { mkdirSync, writeFileSync, readdirSync } from "node:fs";

test("2.0.1/2.0.2 incompatibilidade foto 26.3: HUD 1.21 fora, Java 25, cloth-config", () => {
  expect(VERSION).toBe("2.2.2");
  expect(mcVersionOf("26.3")).toBe("26.3");
  expect(mcVersionOf("fabric-loader-0.20.1-26.3")).toBe("26.3");
  expect(mcVersionOf("fabric-loader-0.16.10-1.21.4")).toBe("1.21.4");
  // HUD exige >=1.21.4 <1.22- : compativel 1.21.4, incompativel 26.3
  expect(versionRangeAllows(">=1.21.4 <1.22-", "1.21.4")).toBe(true);
  expect(versionRangeAllows(">=1.21.4 <1.22-", "26.3")).toBe(false);
  expect(caHudCompatible("26.3")).toBe(false);
  expect(caHudCompatible("1.21.4")).toBe(true);
  // mods 26.3 exigem Java >=25; Java 21 da foto nao serve
  expect(fabricModCompatible({ depends: { minecraft: "26.3", java: ">=25" } }, "26.3", 21)).toBe(false);
  expect(fabricModCompatible({ depends: { minecraft: "26.3", java: ">=25" } }, "26.3", 25)).toBe(true);
  expect(requiredJava({ javaVersion: { component: "java-runtime-epsilon", majorVersion: 25 } }))
    .toEqual({ major: 25, component: "java-runtime-epsilon" });
  expect(requiredJava({ javaVersion: { component: "java-runtime-delta", majorVersion: 21 } }).major).toBe(21);
  const javas = [{ path: "j21", version: "21", major: 21 }, { path: "j25", version: "25", major: 25 }];
  expect(pickJava(javas, 25)?.path).toBe("j25");
  expect(pickJava(javas, 21)?.path).toBe("j21");
  expect(pickJava([javas[0]], 25)).toBeNull();
  expect(javaRuntimeOsKey("linux", "x64")).toBe("linux");
  // cloth-config nos perf mods + dependencias Modrinth transportadas
  expect(PERF_MODS.map((m) => m.slug)).toContain("cloth-config");
  const picked = pickModrinthFile([{ date_published: "2026-11-08", version_number: "1.9.2",
    files: [{ url: "u", filename: "moreculling.jar", primary: true, hashes: { sha1: "x" } }],
    dependencies: [{ project_id: "9s6osm5g", dependency_type: "required" }] }]);
  expect(picked?.dependencies[0].project_id).toBe("9s6osm5g");
});

test("2.0.1/2.0.2 quarantine desativa jar incompativel e reativa compativel", () => {
  const dir = mkdtempSync(join(tmpdir(), "ca-mods-"));
  const jar = (mc: string) => zipStore([{ name: "fabric.mod.json",
    data: Buffer.from(JSON.stringify({ id: "x", depends: { minecraft: mc, java: ">=21" } })) }]);
  writeFileSync(join(dir, "hud-1.21.jar"), jar(">=1.21.4 <1.22-"));
  writeFileSync(join(dir, "sodium-26.3.jar"), jar("26.3"));
  const r = quarantineIncompatibleMods(dir, "26.3", 25);
  expect(r.disabled).toContain("hud-1.21.jar");
  expect(readdirSync(dir)).toContain("hud-1.21.jar.disabled");
  expect(readdirSync(dir)).toContain("sodium-26.3.jar");
  const r2 = quarantineIncompatibleMods(dir, "1.21.4", 21);
  expect(r2.enabled).toContain("hud-1.21.jar.disabled");
  expect(readdirSync(dir)).toContain("hud-1.21.jar");
});

test("2.0.2 Liquid Glass transparente por defeito, clamp 0.7-1", () => {
  const d = defaultConfig();
  expect(d.glassEnabled).toBe(true);
  expect(d.glassOpacity).toBe(0.9);
  expect(mergeConfig({ glassOpacity: 0.2 }).glassOpacity).toBe(0.7);
  expect(mergeConfig({ glassOpacity: 5 }).glassOpacity).toBe(1);
  expect(mergeConfig({ glassEnabled: false }).glassEnabled).toBe(false);
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain('attributes("-alpha"');
  expect(gui).toContain("Liquid Glass transparente");
});

import { isSafePackPath, parseMrpackIndex, mrpackClientFiles, mrpackLoader,
  modpackInstanceName, forgeInstallerUrl, installMrpackBuffer } from "./launcher.ts";
import { readFileSync as readFs, existsSync as existsFs } from "node:fs";
import { join as joinPath } from "node:path";

function mrpackFixture() {
  const index = {
    formatVersion: 1, game: "minecraft", versionId: "1.0.0", name: "Pack Teste",
    files: [
      { path: "mods/sodium.jar", hashes: { sha1: "a".repeat(40) },
        env: { client: "required", server: "required" },
        downloads: ["https://cdn.modrinth.com/sodium.jar"], fileSize: 3 },
      { path: "mods/server-only.jar", hashes: { sha1: "b".repeat(40) },
        env: { client: "unsupported", server: "required" },
        downloads: ["https://cdn.modrinth.com/server.jar"], fileSize: 3 },
    ],
    dependencies: { minecraft: "1.21.4", "fabric-loader": "0.16.9" },
  };
  return zipStore([
    { name: "modrinth.index.json", data: Buffer.from(JSON.stringify(index)) },
    { name: "overrides/config/pack.toml", data: Buffer.from("a=1\n") },
    { name: "client-overrides/config/pack.toml", data: Buffer.from("a=2\n") },
    { name: "server-overrides/config/server.toml", data: Buffer.from("s=1\n") },
    { name: "overrides/../evil.txt", data: Buffer.from("evil") },
  ]);
}

test("2.1.0 modpack .mrpack: parse, env cliente, loader, caminhos seguros", () => {
  const idx = parseMrpackIndex(mrpackFixture());
  expect(idx.name).toBe("Pack Teste");
  expect(mrpackClientFiles(idx).map((f: any) => f.path)).toEqual(["mods/sodium.jar"]);
  expect(mrpackLoader(idx)).toEqual({ loader: "fabric", version: "0.16.9", minecraft: "1.21.4" });
  expect(mrpackLoader({ dependencies: { minecraft: "1.20.1", forge: "47.2.0" } }).loader).toBe("forge");
  expect(mrpackLoader({ dependencies: { minecraft: "1.21.1", neoforge: "21.1.0" } }).loader).toBe("neoforge");
  expect(isSafePackPath("mods/a.jar")).toBe(true);
  expect(isSafePackPath("../evil")).toBe(false);
  expect(isSafePackPath("/etc/passwd")).toBe(false);
  expect(isSafePackPath("C:\\evil")).toBe(false);
  expect(forgeInstallerUrl("forge", "1.20.1", "47.2.0")).toContain("forge-1.20.1-47.2.0-installer.jar");
  expect(forgeInstallerUrl("neoforge", "1.21.1", "21.1.0")).toContain("neoforge-21.1.0-installer.jar");
  expect(modpackInstanceName("Pack", ["Pack"], "outro", [])).toBe("Pack 2");
  expect(modpackInstanceName("Pack Novo", ["Pack"], "pack",
    [{ name: "Pack", version: "x", modpack: "pack" }])).toBe("Pack");
});

test("2.1.0 modpack instala em instancia propria com overrides (sem rede)", async () => {
  const cfg = defaultConfig();
  const base = mkdtempSync(joinPath(process.env.TMPDIR || "/tmp", "ca-modpack-"));
  const r = await installMrpackBuffer(cfg, mrpackFixture(), "pack-teste", {
    baseDir: base,
    installProfile: async () => "fabric-loader-0.16.9-1.21.4",
    fetchFile: async (_urls: string[], dest: string) => {
      mkdirSync(joinPath(dest, ".."), { recursive: true });
      writeFileSync(dest, "jar");
    },
  });
  expect(r.instance).toBe("Pack Teste");
  expect(r.files).toBe(1); // server-only fora
  expect(cfg.activeInstance).toBe("Pack Teste");
  expect(cfg.selectedVersion).toBe("fabric-loader-0.16.9-1.21.4");
  expect(cfg.instances[0].modpack).toBe("pack-teste");
  const dir = joinPath(base, "Pack Teste");
  expect(existsFs(joinPath(dir, "mods/sodium.jar"))).toBe(true);
  expect(readFs(joinPath(dir, "config/pack.toml"), "utf8")).toBe("a=2\n"); // client ganha
  expect(existsFs(joinPath(dir, "config/server.toml"))).toBe(false);
  expect(existsFs(joinPath(base, "evil.txt"))).toBe(false);
  expect(existsFs(joinPath(dir, "ca-modpack.json"))).toBe(true);
});

import { caHudBuildFor, caHudCompatible, caHudJarName, CA_HUD_BUILDS } from "./launcher.ts";
test("2.1.0 HUD todas as versoes: jar certo por versao", () => {
  expect(caHudBuildFor("1.20.1")?.mc).toBe("1.20.1");
  expect(caHudBuildFor("1.21.1")?.mc).toBe("1.21.1");
  expect(caHudBuildFor("1.21.4")?.mc).toBe("1.21.4");
  expect(caHudBuildFor("1.21.7")?.mc).toBe("1.21.8");
  expect(caHudBuildFor("1.21.10")?.mc).toBe("1.21.10");
  expect(caHudBuildFor("1.21.11")?.mc).toBe("1.21.11");
  expect(caHudBuildFor("26.4")?.mc).toBe("26.4");
  expect(caHudBuildFor("26.4.1")?.mc).toBe("26.4");
  expect(caHudCompatible("26.3")).toBe(false); // sem jar 26.x: datapack HUD
  expect(caHudJarName("1.21.8")).toBe("cao-atrevido-hud-1.4.0+mc1.21.8.jar");
  expect(CA_HUD_BUILDS.length).toBe(8);
});

test("2.2.2 Windows: Python+Tkinter embutido, sem instalar Python", async () => {
  const src = await Bun.file(new URL("./launcher.ts", import.meta.url)).text();
  expect(src).toContain("probePython");
  expect(src).toContain("CA_PY_OK");
  expect(src).toContain("ensureEmbeddedPython");
  expect(src).toContain("python-embedded");
  expect(src).not.toContain("installPythonWindows");
  expect(src).not.toContain("python.org/ftp");
  expect(src).toContain("pythonw.exe");
  expect(src).toContain("waitEnter");
  const { embeddedPythonZip, unzipEntries, EMBEDDED_PYTHON_SHA256 } =
    await import("./launcher.ts");
  const { createHash } = await import("node:crypto");
  const zip = embeddedPythonZip();
  expect(zip.length).toBeGreaterThan(5_000_000);
  expect(createHash("sha256").update(zip).digest("hex"))
    .toBe(EMBEDDED_PYTHON_SHA256);
  const names = unzipEntries(zip).map((e: any) => e.name);
  for (const need of ["pythonw.exe", "python.exe", "DLLs/_tkinter.pyd",
      "DLLs/tcl86t.dll", "DLLs/tk86t.dll", "Lib/tkinter/__init__.py",
      "LICENSE.txt"])
    expect(names).toContain(need);
  const { pythonCandidates } = await import("./launcher.ts");
  const win = pythonCandidates("win32");
  expect(win).toContainEqual(["py", "-3"]);
  expect(win.indexOf(win.find((c: string[]) => c[0] === "py")!))
    .toBeLessThan(win.findIndex((c: string[]) => c[0] === "python3"));
});
