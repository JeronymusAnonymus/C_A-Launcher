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
  expect(cfg.fpsPreset).toBe("turbo"); // 2.2.6 Turbo por defeito
  expect(cfg.activeAccount).toBe("Steve");
  expect(cfg.performance).toBe("turbo");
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
  expect(VERSION).toBe("3.1.8");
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
  expect(VERSION).toBe("3.1.8");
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
  expect(VERSION).toBe("3.1.8");
});

import { versionRangeAllows, fabricModCompatible, caHudCompatible, requiredJava,
  pickJava, javaRuntimeOsKey, quarantineIncompatibleMods, ensureModDependencies } from "./launcher.ts";
import { mkdirSync, writeFileSync, readdirSync, renameSync } from "node:fs";

test("2.0.1/2.0.2 incompatibilidade foto 26.3: HUD 1.21 fora, Java 25, cloth-config", () => {
  expect(VERSION).toBe("3.1.8");
  expect(mcVersionOf("26.3")).toBe("26.3");
  expect(mcVersionOf("fabric-loader-0.20.1-26.3")).toBe("26.3");
  expect(mcVersionOf("fabric-loader-0.16.10-1.21.4")).toBe("1.21.4");
  // jar 1.21 nao serve em 26.3; desde 2.2.5 ha jar 26.3 proprio
  expect(versionRangeAllows(">=1.21.4 <1.22-", "1.21.4")).toBe(true);
  expect(versionRangeAllows(">=1.21.4 <1.22-", "26.3")).toBe(false);
  expect(caHudCompatible("26.3")).toBe(true);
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
  expect(caHudBuildFor("26.3")?.mc).toBe("26.3"); // 2.2.5: jar 26.3 proprio
  expect(caHudCompatible("26.3")).toBe(true);
  expect(caHudJarName("1.21.8")).toBe("cao-atrevido-hud-1.7.0+mc1.21.8.jar");
  expect(CA_HUD_BUILDS.length).toBe(9);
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

import { appInstallPaths, shouldSelfInstall, linuxDesktopEntry, macInfoPlist,
  windowsShortcutScript, windowsUninstallKey, detectImportFormat,
  parseCurseForgeManifest, parseMmcPack, importRelAllowed,
  importModpackFile, importProfileFolder, createProfile, deleteProfile,
  listProfiles, installApp, uninstallApp } from "./launcher.ts";

test("2.2.3 instala mesmo no PC: caminhos, atalhos, portatil, ja instalado", () => {
  const win = appInstallPaths("win32",
    { LOCALAPPDATA: "C:\\Users\\x\\AppData\\Local",
      APPDATA: "C:\\Users\\x\\AppData\\Roaming" }, "C:\\Users\\x");
  expect(win.exe).toContain("Programs");
  expect(win.exe).toContain("C_A-Launcher.exe");
  expect(win.desktopShortcut).toContain("Desktop");
  expect(win.startMenuShortcut).toContain("Start Menu");
  const lin = appInstallPaths("linux", {}, "/home/x");
  expect(lin.exe).toBe("/home/x/.local/share/ca-launcher/C_A-Launcher");
  expect(lin.desktopShortcut).toContain("applications/ca-launcher.desktop");
  expect(linuxDesktopEntry(lin.exe)).toContain('Exec="/home/x/.local/share/ca-launcher/C_A-Launcher"');
  expect(macInfoPlist()).toContain("pt.castudios.ca-launcher");
  const script = windowsShortcutScript(win.exe, [win.desktopShortcut]);
  expect(script).toContain("CreateShortcut");
  expect(script).toContain("C_A-Launcher.exe");
  expect(windowsUninstallKey()).toContain("Uninstall\\C_A-Launcher");
  // descarregado -> instala; ja instalado/portatil/dev/sistema -> nao
  expect(shouldSelfInstall({ platform: "win32", home: "C:\\Users\\x",
    env: { LOCALAPPDATA: "C:\\Users\\x\\AppData\\Local" },
    execPath: "C:\\Users\\x\\Downloads\\C_A-Launcher-windows-x64.exe",
    argv1: "C:\\Users\\x\\Downloads\\C_A-Launcher-windows-x64.exe" })).toBe(true);
  expect(shouldSelfInstall({ platform: "win32", home: "C:\\Users\\x",
    env: { LOCALAPPDATA: "C:\\Users\\x\\AppData\\Local" },
    execPath: win.exe, argv1: win.exe })).toBe(false);
  expect(shouldSelfInstall({ platform: "linux", home: "/home/x", env: {},
    execPath: "/home/x/Downloads/C_A-Launcher", argv1: "x",
    argv: ["--portable"] })).toBe(false);
  expect(shouldSelfInstall({ platform: "linux", home: "/home/x",
    env: { CA_LAUNCHER_PORTABLE: "1" },
    execPath: "/home/x/Downloads/C_A-Launcher", argv1: "x" })).toBe(false);
  expect(shouldSelfInstall({ platform: "linux", home: "/home/x", env: {},
    execPath: "/usr/bin/ca-launcher", argv1: "x" })).toBe(false);
  expect(shouldSelfInstall({ platform: "linux", home: "/home/x", env: {},
    execPath: "/home/x/.bun/bin/bun", argv1: "native/launcher.ts" })).toBe(false);
});

test("2.2.3 installApp/uninstallApp Linux: copia, .desktop, dados intactos", () => {
  const home = mkdtempSync(joinPath(process.env.TMPDIR || "/tmp", "ca-inst-"));
  const fakeExe = joinPath(home, "Downloads", "C_A-Launcher");
  mkdirSync(joinPath(home, "Downloads"), { recursive: true });
  writeFileSync(fakeExe, "#!/bin/sh\necho launcher\n");
  const r = installApp({ execPath: fakeExe, platform: "linux", env: {}, home });
  expect(r.installed).toBe(true);
  expect(existsFs(r.exe)).toBe(true);
  expect(readFs(r.exe, "utf8")).toContain("echo launcher");
  expect(existsFs(joinPath(home,
    ".local/share/applications/ca-launcher.desktop"))).toBe(true);
  // atualizar no sitio: exe novo substitui a copia instalada
  writeFileSync(fakeExe, "#!/bin/sh\necho launcher novo\n");
  installApp({ execPath: fakeExe, platform: "linux", env: {}, home });
  expect(readFs(r.exe, "utf8")).toContain("launcher novo");
  const u = uninstallApp({ platform: "linux", env: {}, home });
  expect(u.dataRemoved).toBe(false);
  expect(existsFs(r.exe)).toBe(false);
});

test("2.2.3 perfis: criar/listar/apagar guarda campos no config", () => {
  const cfg = defaultConfig();
  const base = mkdtempSync(joinPath(process.env.TMPDIR || "/tmp", "ca-prof-"));
  const rec = createProfile(cfg, "Meu Pack", "fabric-loader-0.16.9-1.21.4",
    { loader: "fabric", minecraft: "1.21.4", baseDir: base });
  expect(rec.name).toBe("Meu Pack");
  expect(cfg.activeInstance).toBe("Meu Pack");
  expect(listProfiles(cfg)[0].source).toBe("manual");
  const merged = mergeConfig(JSON.parse(JSON.stringify(cfg)));
  expect(merged.instances[0].loader).toBe("fabric");
  expect(merged.instances[0].minecraft).toBe("1.21.4");
  expect(merged.instances[0].source).toBe("manual");
  const del = deleteProfile(cfg, "Meu Pack", false, base);
  expect(del.filesRemoved).toBe(false);
  expect(cfg.instances.length).toBe(0);
  expect(existsFs(joinPath(base, "Meu Pack"))).toBe(true); // ficheiros ficam
});

test("2.2.3 importar: deteccao CurseForge/Prism/generico + parse", () => {
  expect(detectImportFormat(["manifest.json", "overrides/config/a.toml"]))
    .toBe("curseforge");
  expect(detectImportFormat(["instance.cfg", "mmc-pack.json",
    ".minecraft/mods/a.jar"])).toBe("prism-multimc");
  expect(detectImportFormat(["modrinth.index.json"])).toBe("modrinth");
  expect(detectImportFormat(["mods/a.jar", "config/b.toml"])).toBe("generic");
  expect(detectImportFormat(["readme.txt"])).toBe("unknown");
  const cf = parseCurseForgeManifest({ manifestType: "minecraftModpack",
    name: "Pack CF", version: "1.2", overrides: "overrides",
    minecraft: { version: "1.20.1",
      modLoaders: [{ id: "forge-47.2.0", primary: true }] },
    files: [{ projectID: 1, fileID: 2, required: true }, { projectID: 0 }] });
  expect(cf).toMatchObject({ name: "Pack CF", minecraft: "1.20.1",
    loader: "forge", loaderVersion: "47.2.0" });
  expect(cf.files.length).toBe(1);
  const mmc = parseMmcPack({ components: [
    { uid: "net.minecraft", version: "1.21.4" },
    { uid: "net.fabricmc.fabric-loader", version: "0.16.9" }] },
    "name=Pack Prism\n");
  expect(mmc).toEqual({ name: "Pack Prism", minecraft: "1.21.4",
    loader: "fabric", loaderVersion: "0.16.9" });
  expect(importRelAllowed("mods/a.jar")).toBe(true);
  expect(importRelAllowed("../evil")).toBe(false);
  expect(importRelAllowed("launcher_accounts.json")).toBe(false);
  expect(importRelAllowed("libraries/x.jar")).toBe(false);
  expect(importRelAllowed("saves/mundo/level.dat")).toBe(true);
});

test("2.2.3 importar zip CurseForge/Prism/generico cria perfil (sem rede)", async () => {
  const hooks = { installProfile: async (_c: any, loader: string, mc: string) =>
    `${loader}-${mc}` };
  // CurseForge: overrides entram, mod referenciado descarrega via hook
  const cfg1 = defaultConfig();
  const base1 = mkdtempSync(joinPath(process.env.TMPDIR || "/tmp", "ca-cf-"));
  const cfZip = joinPath(base1, "pack-cf.zip");
  writeFileSync(cfZip, zipStore([
    { name: "manifest.json", data: Buffer.from(JSON.stringify({
      manifestType: "minecraftModpack", name: "Pack CF", version: "1.0",
      overrides: "overrides",
      minecraft: { version: "1.20.1", modLoaders: [{ id: "forge-47.2.0" }] },
      files: [{ projectID: 10, fileID: 20, required: true }] })) },
    { name: "overrides/config/pack.toml", data: Buffer.from("x=1\n") },
    { name: "overrides/launcher_accounts.json", data: Buffer.from("segredo") },
  ]));
  const r1: any = await importModpackFile(cfg1, cfZip, {}, { ...hooks,
    baseDir: base1,
    fetchCurseFile: async (_p: number, _f: number, modsDir: string) => {
      mkdirSync(modsDir, { recursive: true });
      writeFileSync(joinPath(modsDir, "mod.jar"), "jar");
      return "mod.jar";
    } });
  expect(r1.complete).toBe(true);
  expect(r1.source).toBe("curseforge");
  expect(cfg1.activeInstance).toBe("Pack CF");
  expect(cfg1.instances[0].loader).toBe("forge");
  expect(existsFs(joinPath(base1, "Pack CF", "mods/mod.jar"))).toBe(true);
  expect(existsFs(joinPath(base1, "Pack CF", "config/pack.toml"))).toBe(true);
  expect(existsFs(joinPath(base1, "Pack CF", "launcher_accounts.json"))).toBe(false);
  // Sem chave/download: perfil criado mas honesto, nao completo
  const cfg2 = defaultConfig();
  const r2: any = await importModpackFile(cfg2, cfZip, {}, { ...hooks,
    baseDir: base1,
    fetchCurseFile: async () => { throw new Error("sem-chave"); } });
  expect(r2.complete).toBe(false);
  expect(r2.modsMissing).toBe(1);
  expect(r2.note).toContain("Nao esta completo");
  // Prism/MultiMC zip com .minecraft
  const cfg3 = defaultConfig();
  const base3 = mkdtempSync(joinPath(process.env.TMPDIR || "/tmp", "ca-prism-"));
  const prismZip = joinPath(base3, "instancia.zip");
  writeFileSync(prismZip, zipStore([
    { name: "instance.cfg", data: Buffer.from("name=Pack Prism\n") },
    { name: "mmc-pack.json", data: Buffer.from(JSON.stringify({ components: [
      { uid: "net.minecraft", version: "1.21.4" },
      { uid: "net.fabricmc.fabric-loader", version: "0.16.9" }] })) },
    { name: ".minecraft/mods/a.jar", data: Buffer.from("jar") },
    { name: ".minecraft/saves/mundo/level.dat", data: Buffer.from("mundo") },
    { name: ".minecraft/libraries/x.jar", data: Buffer.from("lib") },
  ]));
  const r3: any = await importModpackFile(cfg3, prismZip, {},
    { ...hooks, baseDir: base3 });
  expect(r3.complete).toBe(true);
  expect(r3.mods).toBe(1);
  expect(existsFs(joinPath(base3, "Pack Prism", "saves/mundo/level.dat"))).toBe(true);
  expect(existsFs(joinPath(base3, "Pack Prism", "libraries/x.jar"))).toBe(false);
  // Zip generico com mods/ + versao dada
  const cfg4 = defaultConfig();
  const base4 = mkdtempSync(joinPath(process.env.TMPDIR || "/tmp", "ca-gen-"));
  const genZip = joinPath(base4, "meu-pack.zip");
  writeFileSync(genZip, zipStore([
    { name: "mods/b.jar", data: Buffer.from("jar") },
    { name: "config/b.toml", data: Buffer.from("y=2\n") },
    { name: "../evil.txt", data: Buffer.from("evil") },
  ]));
  const r4: any = await importModpackFile(cfg4, genZip,
    { mcVersion: "1.21.1" }, { ...hooks, baseDir: base4 });
  expect(r4.profile).toBe("meu-pack");
  expect(r4.minecraft).toBe("1.21.1");
  expect(existsFs(joinPath(base4, "evil.txt"))).toBe(false);
  // Pasta .minecraft generica
  const cfg5 = defaultConfig();
  const folder = joinPath(base4, "outro-launcher");
  mkdirSync(joinPath(folder, "mods"), { recursive: true });
  writeFileSync(joinPath(folder, "mods/c.jar"), "jar");
  const r5: any = await importProfileFolder(cfg5, folder,
    { mcVersion: "1.21.4" }, { ...hooks, baseDir: base4 });
  expect(r5.mods).toBe(1);
  expect(existsFs(joinPath(folder, "mods/c.jar"))).toBe(true); // original intacta
});

import { compareVersions, pickUpdate, sha256FromSums, shouldAutoUpdate,
  updateAssetName, mergeConfig as mergeCfg224 } from "./launcher.ts";
import { createHash as hash224 } from "node:crypto";

test("2.2.4 auto-update: versoes, asset da plataforma, pickUpdate", () => {
  expect(compareVersions("2.2.4", "2.2.3")).toBeGreaterThan(0);
  expect(compareVersions("v2.2.4", "2.2.4")).toBe(0);
  expect(compareVersions("2.2.3", "2.2.4")).toBeLessThan(0);
  expect(updateAssetName("win32", "x64")).toBe("C_A-Launcher-windows-x64.exe");
  expect(updateAssetName("darwin", "arm64")).toBe("C_A-Launcher-macos-arm64");
  expect(updateAssetName("linux", "x64")).toBe("C_A-Launcher-linux-x64");
  const rel = { tag_name: "v9.9.9", assets: [
    { name: "C_A-Launcher-windows-x64.exe", size: 123,
      browser_download_url: "https://github.com/x/y/releases/download/v9.9.9/C_A-Launcher-windows-x64.exe" },
    { name: "SHA256SUMS.txt",
      browser_download_url: "https://github.com/x/y/releases/download/v9.9.9/SHA256SUMS.txt" }] };
  const up: any = pickUpdate(rel, "2.2.4", "win32", "x64");
  expect(up.version).toBe("9.9.9");
  expect(up.sumsUrl).toContain("SHA256SUMS.txt");
  expect(pickUpdate(rel, "9.9.9", "win32", "x64")).toBeNull(); // ja atualizado
  expect(pickUpdate({ tag_name: "hud-v1.4.0", assets: [] }, "2.2.4")).toBeNull();
  const h = hash224("sha256").update("abc").digest("hex");
  expect(sha256FromSums(`${h}  C_A-Launcher-windows-x64.exe\n`, "C_A-Launcher-windows-x64.exe")).toBe(h);
  expect(sha256FromSums(`${h}  outro\n`, "C_A-Launcher-windows-x64.exe")).toBe("");
});

test("2.2.4 auto-update: quando nao atualizar + config", () => {
  const base = { argv: [] as string[], env: {}, argv1: "/home/u/C_A-Launcher",
    execPath: "/home/u/.local/share/ca-launcher/C_A-Launcher",
    config: { autoUpdate: true } };
  expect(shouldAutoUpdate(base)).toBe(true);
  expect(shouldAutoUpdate({ ...base, argv: ["--no-auto-update"] })).toBe(false);
  expect(shouldAutoUpdate({ ...base, argv: ["--portable"] })).toBe(false);
  expect(shouldAutoUpdate({ ...base, env: { CA_LAUNCHER_JUST_UPDATED: "1" } })).toBe(false);
  expect(shouldAutoUpdate({ ...base, config: { autoUpdate: false } })).toBe(false);
  expect(shouldAutoUpdate({ ...base, argv1: "native/launcher.ts" })).toBe(false);
  expect(shouldAutoUpdate({ ...base, execPath: "/usr/bin/ca-launcher" })).toBe(false);
  const cfg = mergeCfg224({ autoUpdate: false, lastTab: "mods" });
  expect(cfg.autoUpdate).toBe(false);
  expect(cfg.lastTab).toBe("mods");
  expect(mergeCfg224({ lastTab: "bogus" }).lastTab).toBe("inicio");
  expect(mergeCfg224({}).autoUpdate).toBe(true);
});

import { latestLauncherTagFromAtom, updateFromTag } from "./launcher.ts";
test("2.2.4 auto-update: feed atom ignora release do HUD", () => {
  const atom = "releases/tag/hud-v1.4.0 releases/tag/v2.2.3 releases/tag/v2.2.4";
  expect(latestLauncherTagFromAtom(atom)).toBe("v2.2.4");
  const up: any = updateFromTag("v2.2.5", "2.2.4", "win32", "x64");
  expect(up.url).toContain("/releases/download/v2.2.5/C_A-Launcher-windows-x64.exe");
  expect(up.sumsUrl).toContain("SHA256SUMS.txt");
  expect(updateFromTag("v2.2.4", "2.2.4")).toBeNull();
});

import { ensureCaHud, toggleMod } from "./launcher.ts";
import { writeFileSync as writeFs225, readdirSync as readDir225 } from "node:fs";
test("2.2.11 HUD opcional: instala a pedido, da para desligar", async () => {
  const cfg = defaultConfig();
  const dir = mkdtempSync(join(tmpdir(), "ca-hud225-"));
  cfg.gameDir = dir; cfg.activeInstance = "";
  const mods = join(dir, "mods");
  const { mkdirSync: mk225 } = await import("node:fs");
  mk225(mods, { recursive: true });
  writeFs225(join(mods, "fabric-api-0.169.4+26.3.jar"), "api");
  // jar certo desativado + jar de outra versao: reativa o certo, remove o outro
  writeFs225(join(mods, "cao-atrevido-hud-1.7.0+mc26.3.jar.disabled"), "hud263");
  writeFs225(join(mods, "cao-atrevido-hud-1.4.0+mc1.21.4.jar"), "velho");
  const r: any = await ensureCaHud(cfg, { mc: "26.3", gameDir: dir, loader: "fabric" });
  expect(r.ok).toBe(true); expect(r.source).toBe("reativado"); expect(r.mandatory).toBe(false);
  expect(readDir225(mods).sort()).toEqual(
    ["cao-atrevido-hud-1.7.0+mc26.3.jar", "fabric-api-0.169.4+26.3.jar"]);
  // 2.2.11: da para desligar (e religar) como qualquer mod
  toggleMod(dir, "cao-atrevido-hud-1.7.0+mc26.3.jar");
  expect(existsSync(join(mods, "cao-atrevido-hud-1.7.0+mc26.3.jar"))).toBe(false);
  expect(existsSync(join(mods, "cao-atrevido-hud-1.7.0+mc26.3.jar.disabled"))).toBe(true);
  toggleMod(dir, "cao-atrevido-hud-1.7.0+mc26.3.jar.disabled");
  expect(existsSync(join(mods, "cao-atrevido-hud-1.7.0+mc26.3.jar"))).toBe(true);
  // falta o jar: descarrega da Release (fetch falso)
  const dir2 = mkdtempSync(join(tmpdir(), "ca-hud225b-"));
  mk225(join(dir2, "mods"), { recursive: true });
  writeFs225(join(dir2, "mods", "fabric-api-x.jar"), "api");
  const urls: string[] = [];
  const r2: any = await ensureCaHud(cfg, { mc: "26.3", gameDir: dir2,
    loader: "quilt", fetchFile: async (url, dest) => { urls.push(url); writeFs225(dest, "hud"); } });
  expect(r2.ok).toBe(true); expect(r2.source).toBe("embutido"); // 26.3 vai dentro do Launcher
  expect(urls.length).toBe(0);
  expect(readFileSync(join(dir2, "mods", "cao-atrevido-hud-1.7.0+mc26.3.jar"))
    .subarray(0, 2).toString()).toBe("PK");
  // versao sem jar embutido: descarrega da Release
  const dir3 = mkdtempSync(join(tmpdir(), "ca-hud225c-"));
  mk225(join(dir3, "mods"), { recursive: true });
  writeFs225(join(dir3, "mods", "fabric-api-x.jar"), "api");
  const r4: any = await ensureCaHud(cfg, { mc: "1.21.11", gameDir: dir3,
    loader: "fabric", fetchFile: async (url, dest) => { urls.push(url); writeFs225(dest, "hud"); } });
  expect(r4.ok).toBe(true); expect(r4.source).toBe("release");
  expect(urls[0]).toContain("hud-v1.7.0/cao-atrevido-hud-1.7.0+mc1.21.11.jar");
  // Forge nao carrega mod Fabric: skipped honesto, sem tocar
  const r3: any = await ensureCaHud(cfg, { mc: "26.3", gameDir: dir2, loader: "forge" });
  expect(r3.ok).toBe(false); expect(r3.skipped).toBe("loader");
});

test("2.2.11 arranque nao impoe o HUD", () => {
  const ts = readFileSync(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(ts).not.toContain("ensureCaHudMandatory");
  const launch = ts.slice(ts.indexOf("export async function launchGame"),
    ts.indexOf("// ---------- mods & C_A exclusive content ----------"));
  expect(launch).not.toContain("ensureCaHud(");
  expect(launch).toContain('skipped: "opcional"');
  expect(ts).not.toContain("nao da para desligar");
});

test("2.2.6 Modo Turbo FPS maximo ativado por defeito", () => {
  const d = defaultConfig();
  expect(d.turboMode).toBe(true);
  expect(d.fpsPreset).toBe("turbo");
  expect(d.performance).toBe("turbo");
  expect(d.optimizeByDefault).toBe(true);
  // config antiga sem turboMode migra para Turbo mesmo em equilibrado
  const old = mergeConfig({ fpsPreset: "equilibrado", performance: "balanced" });
  expect(old.turboMode).toBe(true);
  expect(old.fpsPreset).toBe("turbo");
  expect(old.performance).toBe("turbo");
  // desligar mesmo respeita a escolha
  const off = mergeConfig({ turboMode: false, fpsPreset: "qualidade", performance: "balanced" });
  expect(off.turboMode).toBe(false);
  expect(off.fpsPreset).toBe("qualidade");
  expect(off.performance).toBe("balanced");
  const out = optionsForPreset("turbo", "renderDistance:32\nenableVsync:true\ncustomKey:hello\n");
  expect(out).toContain("renderDistance:6");
  expect(out).toContain("simulationDistance:5");
  expect(out).toContain("enableVsync:false");
  expect(out).toContain("maxFps:260");
  expect(out).toContain("clouds:false");
  expect(out).toContain("customKey:hello");
  expect(FPS_PRESETS["turbo"].jvm).toBe("turbo");
  expect(performanceFlags("turbo")).not.toContain("-XX:+AlwaysPreTouch"); // 2.2.12
  expect(performanceFlags("turbo")).toContain("-XX:+UseG1GC");
});

test("2.2.7 Sodium 26.4.x nao e desativado em 26.4.1 + dependencias garantidas", async () => {
  // foto do Miguel: Sodium declara minecraft "26.4.x"; em 26.4.1 era
  // desativado e Iris/Sodium Extra rebentavam com "sodium is missing"
  expect(versionRangeAllows("26.4.x", "26.4.1")).toBe(true);
  expect(versionRangeAllows("26.4.x", "26.4")).toBe(true);
  expect(versionRangeAllows("26.4.x", "26.5")).toBe(false);
  expect(versionRangeAllows("1.21.x", "1.21.11")).toBe(true);
  expect(fabricModCompatible({ depends: { minecraft: "26.4.x" } }, "26.4.1", 25)).toBe(true);
  const dir = mkdtempSync(join(tmpdir(), "ca-sodium-"));
  const jar = (id: string, depends: any, version = "1.0") => zipStore([
    { name: "fabric.mod.json", data: Buffer.from(JSON.stringify({ id, version, depends })) }]);
  // Sodium desativado pela versao antiga + Iris ativo a depender dele
  writeFileSync(join(dir, "sodium-fabric-0.9.4+mc26.4.jar.disabled"),
    jar("sodium", { minecraft: "26.4.x" }, "0.9.4+mc26.4"));
  writeFileSync(join(dir, "iris.jar"), jar("iris", { minecraft: "~26.4", sodium: ">=0.9.3-" }));
  const q = quarantineIncompatibleMods(dir, "26.4.1", 25);
  expect(q.enabled).toContain("sodium-fabric-0.9.4+mc26.4.jar.disabled");
  expect(readdirSync(dir)).toContain("sodium-fabric-0.9.4+mc26.4.jar");
  // Sodium apagado: ensure descarrega (fake) em vez de rebentar
  const dir2 = mkdtempSync(join(tmpdir(), "ca-sodium2-"));
  writeFileSync(join(dir2, "sodium-extra.jar"),
    jar("sodium-extra", { minecraft: "~26.4", sodium: ">=0.9.4+mc26.4" }));
  const r = await ensureModDependencies(dir2, "26.4.1", 25, {
    resolveDep: async (slug: string) => slug === "sodium"
      ? { url: "u", filename: "sodium-fabric-0.9.4+mc26.4.jar" } : null,
    fetchFile: async (_u: string, dest: string) =>
      writeFileSync(dest, jar("sodium", { minecraft: "26.4.x" }, "0.9.4+mc26.4")),
  });
  expect(r.installed).toContain("sodium-fabric-0.9.4+mc26.4.jar");
  expect(r.disabledDependents).toEqual([]);
  expect(readdirSync(dir2)).toContain("sodium-extra.jar");
  // Sem rede e sem Sodium: dependente desativa, jogo abre na mesma
  const dir3 = mkdtempSync(join(tmpdir(), "ca-sodium3-"));
  writeFileSync(join(dir3, "iris.jar"), jar("iris", { sodium: ">=0.9.3-" }));
  const r3 = await ensureModDependencies(dir3, "26.4.1", 25, {
    resolveDep: async () => null,
  });
  expect(r3.missing).toContain("sodium");
  expect(r3.disabledDependents).toContain("iris.jar");
  expect(readdirSync(dir3)).toContain("iris.jar.disabled");
});

import { watchLaunchProcess, gameLogTail } from "./launcher.ts";
import { spawn as spawn228 } from "node:child_process";

test("2.2.8 jogo que morre logo nao passa em silencio", async () => {
  // processo que sai ja com erro: detetado dentro da graca
  const dead = spawn228(process.execPath,
    ["-e", "console.error('boom arranque'); process.exit(3)"],
    { stdio: ["ignore", "pipe", "pipe"] });
  const w1 = await watchLaunchProcess(dead, 5000);
  expect(w1.exited).toBe(true);
  expect(w1.code).toBe(3);
  // processo vivo apos a graca: arranque considerado bom
  const alive = spawn228(process.execPath,
    ["-e", "setTimeout(() => {}, 30000)"],
    { stdio: ["ignore", "pipe", "pipe"] });
  const w2 = await watchLaunchProcess(alive, 300);
  expect(w2.exited).toBe(false);
  alive.kill();
  // java inexistente: erro de spawn tambem conta como morte
  const noJava = spawn228("/nao/existe/java-cao", [], { stdio: "ignore" });
  const w3 = await watchLaunchProcess(noJava, 5000);
  expect(w3.exited).toBe(true);
  expect(w3.error.length).toBeGreaterThan(0);
  // fim do game.log para a caixa de erro
  const dir = mkdtempSync(join(tmpdir(), "ca-log-"));
  const logPath = join(dir, "game.log");
  writeFileSync(logPath, Array.from({ length: 30 }, (_, i) => `linha ${i}`).join("\n"));
  const tail = gameLogTail(logPath);
  expect(tail).toContain("linha 29");
  expect(tail).not.toContain("linha 0\n");
  expect(gameLogTail(join(dir, "nada.log"))).toBe("(sem registo)");
});

import { VERSION } from "./launcher.ts";

test("2.2.9 versao da janela nunca diverge do motor", () => {
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  // janela le a versao do motor ao abrir (env posta pelo openGui)
  expect(gui).toContain('os.environ.get("CA_LAUNCHER_VERSION")');
  const ts = readFileSync(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(ts).toContain("CA_LAUNCHER_VERSION: VERSION");
  // fallback da janela == VERSION do motor == package.json
  const guiFallback = gui.match(/CA_LAUNCHER_VERSION"\) or "([0-9.]+)"/)?.[1];
  expect(guiFallback).toBe(VERSION);
  const pkg = JSON.parse(readFileSync(join(import.meta.dir, "..", "package.json"), "utf8"));
  expect(pkg.version).toBe(VERSION);
});

import { watchLaunchUntilWindow, gameLogWindowMarker, gameEnv } from "./launcher.ts";
import { appendFileSync } from "node:fs";

test("2.2.10 vigia ate a janela existir, morte tardia nao passa em silencio", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ca-watch-"));
  const logPath = join(dir, "game.log");
  writeFileSync(logPath, "arranque antigo\nBackend library: LWJGL version 3\n");
  const offset = readFileSync(logPath).length;
  // marcador antigo (antes do offset) nao conta
  expect(gameLogWindowMarker(logPath, offset)).toBe("");
  // processo vivo que escreve o marcador tarde: janela detetada
  const slowScript = join(dir, "slow.mjs");
  writeFileSync(slowScript,
    `import { appendFileSync } from "node:fs";` +
    `setTimeout(() => appendFileSync(${JSON.stringify(logPath)}, ` +
    `"[main/INFO]: Backend library: LWJGL version 3.3\\n"), 400);` +
    `setTimeout(() => {}, 30000);`);
  const slow = spawn228(process.execPath, [slowScript],
    { stdio: ["ignore", "pipe", "pipe"] });
  const w1 = await watchLaunchUntilWindow(slow, logPath, offset, 10000);
  expect(w1.windowSeen).toBe(true);
  expect(w1.exited).toBe(false);
  slow.kill();
  // processo que morre tarde (>graca antiga) sem janela: erro, nao silencio
  const late = spawn228(process.execPath,
    ["-e", "setTimeout(() => { console.error('crash mod tardio'); process.exit(1); }, 600);"],
    { stdio: ["ignore", "pipe", "pipe"] });
  const w2 = await watchLaunchUntilWindow(late, logPath, offset + 99999, 10000);
  expect(w2.exited).toBe(true);
  expect(w2.windowSeen).toBe(false);
  // vivo sem marcador ate ao limite: timedOut (aviso na janela, nao ✓ cego)
  const hung = spawn228(process.execPath,
    ["-e", "setTimeout(() => {}, 30000);"],
    { stdio: ["ignore", "pipe", "pipe"] });
  const w3 = await watchLaunchUntilWindow(hung, logPath, offset + 99999, 500);
  expect(w3.timedOut).toBe(true);
  expect(w3.windowSeen).toBe(false);
  hung.kill();
  // DISPLAY perdido no Linux recupera :0 se o socket X existir
  const env = gameEnv({ PATH: "/usr/bin" }, "linux");
  if (existsSync("/tmp/.X11-unix/X0")) expect(env.DISPLAY).toBe(":0");
  expect(gameEnv({ DISPLAY: ":1" }, "linux").DISPLAY).toBe(":1");
});

test("2.2.12 sem AlwaysPreTouch e Turbo desligado desliga mesmo", () => {
  expect(performanceFlags("turbo")).not.toContain("-XX:+AlwaysPreTouch");
  const off = mergeConfig({ turboMode: false, performance: "turbo", fpsPreset: "turbo" });
  expect(off.performance).toBe("performance");
  expect(off.fpsPreset).toBe("fps-maximo");
  const ts = readFileSync(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(ts).toContain("r.watch.timedOut");
  expect(ts).toContain("pendurado invisivel");
});

import { devLog, devLogPath, devConsoleState, killGame, logTailLines } from "./launcher.ts";
import { mkdirSync as mkdirSync300 } from "node:fs";

test("3.0.0 consola de dev: dev.log, estado ao vivo, parar pendurado", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ca-dev-"));
  devLog("JOGAR pedido: versao=fabric-26.4.1", dir);
  devLog("tentativa: janela=false saiu=true codigo=1", dir);
  expect(readFileSync(devLogPath(dir), "utf8")).toContain("JOGAR pedido");
  expect(logTailLines(devLogPath(dir), 1)).toContain("codigo=1");
  expect(logTailLines(join(dir, "nada.log"))).toBe("");
  // estado: processo vivo registado + game.log + mods
  const cfg = defaultConfig();
  cfg.gameDir = mkdtempSync(join(tmpdir(), "ca-dev-game-"));
  const isoMods = join(instanceGameDir(cfg), "mods"); // 3.1.7 isolado
  mkdirSync300(isoMods, { recursive: true });
  writeFileSync(join(isoMods, "sodium.jar"), "x");
  writeFileSync(join(isoMods, "hud.jar.disabled"), "x");
  writeFileSync(join(dir, "game.log"), "[main/INFO]: Backend library: LWJGL\n");
  const child = spawn228(process.execPath,
    ["-e", "setTimeout(() => {}, 30000)"], { stdio: "ignore" });
  writeFileSync(join(dir, "game.pid.json"), JSON.stringify(
    { pid: child.pid, startedAt: Date.now() - 5000, windowSeen: false,
      versionId: "fabric-26.4.1" }));
  const st = devConsoleState(cfg, dir);
  expect(st.version).toBe("3.1.8");
  expect(st.game.alive).toBe(true);
  expect(st.game.windowSeen).toBe(false);
  expect(st.game.ageMs).toBeGreaterThanOrEqual(5000);
  expect(st.devTail).toContain("JOGAR pedido");
  expect(st.gameTail).toContain("Backend library: LWJGL");
  expect(st.mods.enabled).toContain("sodium.jar");
  expect(st.mods.disabled).toContain("hud.jar.disabled");
  expect(st.config.turboMode).toBe(true);
  // parar pendurado: so o pid registado
  const killed = killGame(dir);
  expect(killed.killed).toBe(true);
  await new Promise((r) => child.once("exit", r));
  expect(killGame(dir).killed).toBe(false); // ja morto: nao finge
  expect(readFileSync(devLogPath(dir), "utf8")).toContain("parado pelo utilizador");
  // config: consola abre ao jogar por defeito, desligar respeita
  expect(defaultConfig().devConsoleOnPlay).toBe(false); // 3.1.0 escondida
  expect(mergeConfig({}).devConsoleOnPlay).toBe(false);
  expect(mergeConfig({ devConsoleOnPlay: false }).devConsoleOnPlay).toBe(false);
  expect(mergeConfig({ lastTab: "consola" }).lastTab).toBe("consola");
  // janela: separador Consola dev, Ctrl+7, JOGAR abre a consola
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain('"tab_consola": ">_  Consola dev"');
  expect(gui).toContain("Ctrl+1…9");
  expect(gui).toContain('self.show("consola")');
  expect(gui).toContain("--dev-console");
  expect(gui).toContain("--kill-game");
  const ts = readFileSync(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(ts).toContain('"--dev-console"');
  expect(ts).toContain("devLog(`JOGAR pedido:");
});

test("3.0.1 crash class_2561: era Yarn fora do 26.x + duplicados deduplicados", () => {
  expect(VERSION).toBe("3.1.8");
  const dir = mkdtempSync(join(tmpdir(), "ca-dup-"));
  const jar = (id: string, version: string, depends: any, cls = "") => zipStore([
    { name: "fabric.mod.json", data: Buffer.from(JSON.stringify({ id, version, depends })) },
    ...(cls ? [{ name: "x/Main.class", data: Buffer.from(cls) }] : [])]);
  // log real do Miguel 26.4.1: placeholder-api 1.21.3 chama class_2561
  writeFileSync(join(dir, "placeholder-api-2.5.2+1.21.3.jar"),
    jar("placeholder-api", "2.5.2+1.21.3", { minecraft: ">=1.21" },
      "net/minecraft/class_2561"));
  // duplicados ativos das duas series + krypton duas versoes
  writeFileSync(join(dir, "cloth-config-fabric-26.3.172.jar"),
    jar("cloth-config", "26.3.172", { minecraft: ">=26.3" }));
  writeFileSync(join(dir, "cloth-config-fabric-26.4.173.jar"),
    jar("cloth-config", "26.4.173", { minecraft: ">=26.4" }));
  writeFileSync(join(dir, "dynamic-fps-3.11.11+minecraft-26.3.0-fabric.jar"),
    jar("dynamic_fps", "3.11.11", { minecraft: ">=26.3" }));
  writeFileSync(join(dir, "dynamic-fps-3.11.11+minecraft-26.4.0-fabric.jar"),
    jar("dynamic_fps", "3.11.11", { minecraft: ">=26.4" }));
  writeFileSync(join(dir, "krypton-0.3.2.jar"), jar("krypton", "0.3.2", { minecraft: "*" }));
  writeFileSync(join(dir, "krypton-0.3.3.jar"), jar("krypton", "0.3.3", { minecraft: "*" }));
  // mod 26 legitimo sem depends.minecraft e sem class_: fica
  writeFileSync(join(dir, "sodium-fabric-0.9.4+mc26.4.jar"),
    jar("sodium", "0.9.4+mc26.4", { minecraft: "26.4.x" }, "net/minecraft/network/chat/Component"));
  const q = quarantineIncompatibleMods(dir, "26.4.1", 25);
  const files = readdirSync(dir);
  expect(q.disabled).toContain("placeholder-api-2.5.2+1.21.3.jar");
  expect(files).toContain("cloth-config-fabric-26.4.173.jar");
  expect(files).toContain("cloth-config-fabric-26.3.172.jar.disabled");
  expect(files).toContain("dynamic-fps-3.11.11+minecraft-26.4.0-fabric.jar");
  expect(files).toContain("dynamic-fps-3.11.11+minecraft-26.3.0-fabric.jar.disabled");
  expect(files).toContain("krypton-0.3.3.jar");
  expect(files).toContain("krypton-0.3.2.jar.disabled");
  expect(files).toContain("sodium-fabric-0.9.4+mc26.4.jar");
  expect(q.duplicates.length).toBe(3);
  // idempotente: segunda passagem nao mexe em nada
  const q2 = quarantineIncompatibleMods(dir, "26.4.1", 25);
  expect(q2.disabled).toEqual([]);
  expect(q2.enabled).toEqual([]);
});

test("3.0.3 Windows persistencia: conta/versao guardadas, config atomico, instalacao verificada", async () => {
  expect(VERSION).toBe("3.1.8");
  const { windowsDesktopDir, patchConfig, loadConfig, saveConfig } =
    await import("./launcher.ts");
  // Ambiente de Trabalho real com OneDrive redirecionado
  expect(windowsDesktopDir({ OneDrive: "C:\\Users\\x\\OneDrive" }, "C:\\Users\\x"))
    .toContain("OneDrive");
  expect(windowsDesktopDir({}, "/home/x")).toBe(join("/home/x", "Desktop"));
  const win = appInstallPaths("win32",
    { LOCALAPPDATA: "C:\\L", APPDATA: "C:\\R", OneDrive: "C:\\Users\\x\\OneDrive" },
    "C:\\Users\\x");
  expect(win.desktopShortcut).toContain("OneDrive");
  // config atomico + patch rele do disco (nao sobrescreve o recente)
  const home = mkdtempSync(join(tmpdir(), "ca-cfg-"));
  const prevXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = home;
  try {
    patchConfig({ activeAccount: "AmigoWin", selectedVersion: "26.4.1",
      accounts: [{ name: "AmigoWin" }] });
    patchConfig({ lastTab: "mods" }); // gravacao antiga nao apaga conta/versao
    const cfg = loadConfig();
    expect(cfg.activeAccount).toBe("AmigoWin");
    expect(cfg.selectedVersion).toBe("26.4.1");
    expect(cfg.lastTab).toBe("mods");
    saveConfig(cfg);
    const leftovers = readdirSync(join(home, "ca-launcher"))
      .filter((f) => f.includes(".tmp-"));
    expect(leftovers).toEqual([]);
  } finally {
    if (prevXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = prevXdg;
  }
  // installApp verifica a copia (hash) e devolve verified+dataDir
  const fakeExe = join(home, "fake-bin");
  writeFileSync(fakeExe, "binario-falso-3.0.3");
  const r = installApp({ execPath: fakeExe, platform: "linux", env: {}, home });
  expect(r.verified).toBe(true);
  expect(r.dataDir).toContain("ca-launcher");
  // janela: selecionar conta/versao guarda, Enter adiciona, JOGAR grava antes
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain('self.account.bind("<<ComboboxSelected>>"');
  expect(gui).toContain('self.version.bind("<<ComboboxSelected>>"');
  expect(gui).toContain('self.new_account.bind("<Return>"');
  expect(gui).toContain("self._save_selection()  # 3.0.3");
  expect(gui).toContain("Instalado em: ");
  const ts = readFileSync(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(ts).toContain("guardar conta+versao ANTES de jogar");
  expect(ts).toContain('"--version"');
});

test("3.0.3 seletor nunca vazio: lock config, addAccount, fallback versoes", async () => {
  expect(VERSION).toBe("3.1.8");
  const { addAccount, patchConfig, loadConfig, mergeConfig } =
    await import("./launcher.ts");
  const home = mkdtempSync(join(tmpdir(), "ca-sel-"));
  const prevXdg = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = home;
  try {
    // adicionar conta guarda + fica ativa; patch antigo nao a apaga
    addAccount("AmigoWin");
    patchConfig({ lastTab: "mods" });
    patchConfig({ selectedVersion: "26.4.1" });
    const cfg = loadConfig();
    expect(cfg.accounts.map((a: any) => a.name)).toContain("AmigoWin");
    expect(cfg.activeAccount).toBe("AmigoWin");
    expect(cfg.selectedVersion).toBe("26.4.1");
    expect(existsSync(join(home, "ca-launcher", "config.lock"))).toBe(false);
  } finally {
    if (prevXdg === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = prevXdg;
  }
  // config estragada (contas vazias) nao deixa seletor vazio nem rebenta
  const bad = mergeConfig({ accounts: [{ name: "  " }], activeAccount: null,
    selectedVersion: null });
  expect(bad.accounts.length).toBeGreaterThan(0);
  expect(bad.activeAccount).toBe(bad.accounts[0].name);
  expect(bad.selectedVersion).toBe("");
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain("FALLBACK_VERSIONS");
  expect(gui).toContain("_refresh_gen");
  expect(gui).toContain("fica logo no seletor");
  expect(gui).toContain('encoding="utf-8"');
  const ts = readFileSync(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(ts).toContain("withConfigLock");
  expect(ts).toContain("patchConfig({ selectedVersion: profileId })");
});

test("3.0.4 janela guarda conta/versao local sem motor", () => {
  expect(VERSION).toBe("3.1.8");
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  // seletores preenchidos ao abrir do config local, nao do --check
  expect(gui).toContain("write_local_config");
  expect(gui).toContain("read_local_config()");
  expect(gui).toContain("seletores preenchidos JA ao abrir");
  expect(gui).toContain("quiet=True");
  expect(gui).toContain('"C_A-Launcher"');
});

test("3.0.5 HUD 1.5: instalar atualiza jar, 26.4 embutido, fallback 1.4.0", async () => {
  const cfg = defaultConfig();
  const { mkdirSync: mk305 } = await import("node:fs");
  // 26.4.1: jar 1.6.0 embutido, substitui o 1.4.0 que ja la estava
  const dir = mkdtempSync(join(tmpdir(), "ca-hud305-"));
  cfg.gameDir = dir; cfg.activeInstance = "";
  mk305(join(dir, "mods"), { recursive: true });
  writeFs225(join(dir, "mods", "fabric-api-x.jar"), "api");
  writeFs225(join(dir, "mods", "cao-atrevido-hud-1.4.0+mc26.4.jar"), "velho");
  const r: any = await ensureCaHud(cfg, { mc: "26.4.1", gameDir: dir, loader: "fabric" });
  expect(r.ok).toBe(true); expect(r.source).toBe("embutido");
  expect(r.file).toBe("cao-atrevido-hud-1.7.0+mc26.4.jar");
  expect(existsSync(join(dir, "mods", "cao-atrevido-hud-1.4.0+mc26.4.jar"))).toBe(false);
  expect(readFileSync(join(dir, "mods", r.file)).subarray(0, 2).toString()).toBe("PK");
  // versao de Release: 1.6.0 falha (workflow por colar) -> fallback 1.4.0
  const dir2 = mkdtempSync(join(tmpdir(), "ca-hud305b-"));
  mk305(join(dir2, "mods"), { recursive: true });
  writeFs225(join(dir2, "mods", "fabric-api-x.jar"), "api");
  const urls: string[] = [];
  const r2: any = await ensureCaHud(cfg, { mc: "1.21.11", gameDir: dir2, loader: "fabric",
    fetchFile: async (url, dest) => {
      urls.push(url);
      if (url.includes("hud-v1.7.0")) throw new Error("404");
      writeFs225(dest, "hud-novo-nome-velho");
    } });
  expect(r2.ok).toBe(true); expect(r2.source).toBe("release-fallback");
  expect(urls[1]).toContain("hud-v1.4.0/cao-atrevido-hud-1.4.0+mc1.21.11.jar");
  // fonte do mod tem as cenas novas nas tres eras
  for (const src of ["src", "src26", "src26_3"]) {
    const java = readFileSync(join(import.meta.dir, "..", "mods", "cao-atrevido-hud",
      src, "main", "java", "pt", "caostudios", "caoatrevido", "CaoAtrevidoHud.java"), "utf8");
    expect(java).toContain("hudMode");
    expect(java).toContain("renderCompass");
    expect(java).toContain("ESPAÇO");
  }
});

test("3.0.7 zona Datapacks: catalogo, zip embutido, instalar/remover/descarregar", async () => {
  expect(VERSION).toBe("3.1.8");
  const { DATAPACK_CATALOG, datapackBytes, datapacksState, installDatapack,
    removeDatapack, downloadDatapack } = await import("./launcher.ts");
  const { mkdirSync: mk306, writeFileSync: wf306 } = await import("node:fs");
  const { createHash: ch306 } = await import("node:crypto");
  // catalogo extensivel no repo bate com o motor
  const catalog = JSON.parse(readFileSync(
    join(import.meta.dir, "..", "datapacks", "catalog.json"), "utf8"));
  expect(catalog.datapacks[0].id).toBe("ca-totem");
  expect(DATAPACK_CATALOG[0].id).toBe(catalog.datapacks[0].id);
  expect(DATAPACK_CATALOG[0].file).toBe(catalog.datapacks[0].file);
  // zip embutido integro (SHA-256 do C_A Totem verificado)
  const bytes = datapackBytes("ca-totem");
  expect(bytes.subarray(0, 2).toString()).toBe("PK");
  expect(ch306("sha256").update(bytes).digest("hex"))
    .toBe("93760540aacee7c6cb1d47429d3ad2e31c0c1a0af5f7f96d51a77339cc3ad9b0");
  expect(() => datapackBytes("nao-existe")).toThrow();
  // mundo fake: instalar cria saves/<mundo>/datapacks/ca-totem-datapack.zip
  const cfg = defaultConfig();
  const dir = mkdtempSync(join(tmpdir(), "ca-dp306-"));
  cfg.gameDir = dir; cfg.activeInstance = "";
  mk306(join(dir, "saves", "Lab"), { recursive: true });
  let st: any = datapacksState(cfg, dir);
  expect(st.worlds[0].world).toBe("Lab");
  expect(st.worlds[0].caInstalled).toEqual([]);
  const r: any = installDatapack(cfg, "ca-totem", { world: "Lab", gameDir: dir });
  expect(r.ok).toBe(true); expect(r.updated).toBe(false);
  expect(existsSync(join(dir, "saves", "Lab", "datapacks",
    "ca-totem-datapack.zip"))).toBe(true);
  st = datapacksState(cfg, dir);
  expect(st.worlds[0].caInstalled).toEqual(["ca-totem"]);
  // reinstalar atualiza; mundo inexistente/traversal dao erro claro
  expect(installDatapack(cfg, "ca-totem", { world: "Lab", gameDir: dir }).updated)
    .toBe(true);
  expect(() => installDatapack(cfg, "ca-totem",
    { world: "NaoExiste", gameDir: dir })).toThrow(/mundo nao encontrado/);
  expect(() => installDatapack(cfg, "ca-totem",
    { world: "../fora", gameDir: dir })).toThrow();
  // remover + descarregar para pasta destino
  expect(removeDatapack(cfg, "ca-totem", { world: "Lab", gameDir: dir }).removed)
    .toBe(true);
  const dl: any = downloadDatapack("ca-totem", { destDir: join(dir, "Downloads") });
  expect(existsSync(dl.path)).toBe(true);
  // aba Datapacks Ctrl+8 na janela nativa
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain('"tab_datapacks": "🗿  Datapacks"');
  expect(gui).toContain("Ctrl+1…9");
  expect(gui).toContain("--install-datapack");
  expect(gui).toContain("--download-datapack");
});

import { syncCaPoints, advancementPoints } from "./launcher.ts";
test("3.0.7 Pontos C_A: advancements uma vez, desbloqueios, sem botao exclusivos/Aternos", () => {
  expect(VERSION).toBe("3.1.8");
  expect(advancementPoints("minecraft:story/root").points).toBe(10);
  expect(advancementPoints("cao_atrevido:root").points).toBe(15);
  expect(advancementPoints("ca_totem:salvou").points).toBe(20);
  const cfg=defaultConfig(); const dir=mkdtempSync(join(tmpdir(),"ca-pts-"));
  const adv=join(dir,"saves","Lab","advancements");
  require("fs").mkdirSync(adv,{recursive:true});
  require("fs").writeFileSync(join(adv,"u.json"),JSON.stringify({
    "minecraft:story/root":{done:true},"cao_atrevido:root":{done:true},
    "ca_totem:salvou":{done:true},"minecraft:story/mine_stone":{done:false}}));
  const r:any=syncCaPoints(cfg,{gameDir:dir,save:false});
  expect(r.total).toBe(45); expect(r.newPoints).toBe(45);
  cfg.caPoints={total:45,counted:{"minecraft:story/root":10,"cao_atrevido:root":15,"ca_totem:salvou":20},history:[]};
  expect(syncCaPoints(cfg,{gameDir:dir,save:false}).newPoints).toBe(0);
  const gui=readFileSync(join(import.meta.dir,"gui.py"),"utf8");
  expect(gui).toContain("Pontos C_A"); expect(gui).not.toContain("Mods exclusivos C_A");
  expect(gui).not.toContain("Só descarregar (Aternos)");
});

test("3.0.8 HUD 1.6.0 /stopandexit nas tres eras", () => {
  expect(VERSION).toBe("3.1.8");
  const base = join(import.meta.dir, "..", "mods", "cao-atrevido-hud");
  const yarn = readFileSync(join(base, "src/main/java/pt/caostudios/caoatrevido/CaoAtrevidoHud.java"), "utf8");
  expect(yarn).toContain('ClientCommandManager.literal("stopandexit")');
  expect(yarn).toContain('sendChatCommand("stop")');
  expect(yarn).toContain("scheduleStop()");
  for (const era of ["src26", "src26_3"]) {
    const src = readFileSync(join(base, era, "main/java/pt/caostudios/caoatrevido/CaoAtrevidoHud.java"), "utf8");
    expect(src).toContain('ClientCommands.literal("stopandexit")');
    expect(src).toContain('connection.sendCommand("stop")');
    expect(src).toContain("hasSingleplayerServer()");
  }
  // jars embutidos 26.3/26.4 sao o HUD 1.7.0 com o comando la dentro
  for (const f of ["ca-hud-jar-263.ts", "ca-hud-jar-264.ts"]) {
    const ts = readFileSync(join(import.meta.dir, f), "utf8");
    expect(ts).toContain("cao-atrevido-hud-1.7.0+mc");
    const b64 = [...ts.matchAll(/"([A-Za-z0-9+/=]{40,})"/g)].map(m => m[1]).join("");
    const jar = Buffer.from(b64, "base64");
    expect(jar.subarray(0, 2).toString()).toBe("PK");
    // descomprime as entradas do jar (diretorio central) e procura o comando
    const zlib = require("zlib"); let found = false;
    for (let o = 0; o + 46 < jar.length; o++) {
      if (jar.readUInt32LE(o) !== 0x02014b50) continue;
      const method = jar.readUInt16LE(o + 10), csize = jar.readUInt32LE(o + 20);
      const nlen = jar.readUInt16LE(o + 28), elen = jar.readUInt16LE(o + 30);
      const clen = jar.readUInt16LE(o + 32), lho = jar.readUInt32LE(o + 42);
      const lnlen = jar.readUInt16LE(lho + 26), lelen = jar.readUInt16LE(lho + 28);
      const data = jar.subarray(lho + 30 + lnlen + lelen, lho + 30 + lnlen + lelen + csize);
      try { const raw = method === 8 ? zlib.inflateRawSync(data) : data;
        if (raw.includes(Buffer.from("stopandexit"))) found = true; } catch {}
      o += 46 + nlen + elen + clen - 1;
    }
    expect(found).toBe(true);
    expect(jar.includes(Buffer.from("data/cao_atrevido/advancement/root.json"))).toBe(true);
  }
});

test("3.0.9 ingles PT/EN: defeito portugues, toggle persiste, UI completa", () => {
  expect(VERSION).toBe("3.1.8");
  expect(defaultConfig().language).toBe("pt");
  expect(mergeConfig({ language: "en" }).language).toBe("en");
  expect(mergeConfig({ language: "fr" }).language).toBe("pt");
  expect(mergeConfig({}).language).toBe("pt");
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  const block = (lang: string) => {
    const m = gui.match(new RegExp('"' + lang + '": \\{([\\s\\S]*?)\\n \\},'));
    return [...m![1].matchAll(/"([a-z0-9_]+)":/g)].map(x => x[1]);
  };
  const pt = block("pt"), en = block("en");
  expect(pt.length).toBeGreaterThan(150);
  expect([...en].sort()).toEqual([...pt].sort());
  expect(gui).toContain('values=["Português", "English"]');
  expect(gui).toContain('write_local_config({"language": lang})');
  expect(gui).toContain("_language_changed");
  expect(gui).toContain('"language": self.language');
  for (const t of ['"tab_inicio": "⌂  Home"', '"play": "▶  PLAY"',
                   '"tab_definicoes": "⚙  Settings"',
                   '"tab_pontos": "🏆  C_A Points"'])
    expect(gui).toContain(t);
  const catalog = JSON.parse(readFileSync(
    join(import.meta.dir, "..", "datapacks", "catalog.json"), "utf8"));
  expect(catalog.datapacks[0].descriptionEn).toContain("golden totem");
});

test("3.0.10 Hub C_A + auto-resolver mods sem mostrar erro", async () => {
  expect(VERSION).toBe("3.1.8");
  const base = join(import.meta.dir, "..", "mods", "cao-atrevido-hud");
  for (const era of ["src", "src26", "src26_3"]) {
    const hub = readFileSync(join(base, era,
      "main/java/pt/caostudios/caoatrevido/CaHubScreen.java"), "utf8");
    expect(hub.length).toBeGreaterThan(1000);
    const title = readFileSync(join(base, era,
      "main/java/pt/caostudios/caoatrevido/CaTitleScreen.java"), "utf8");
    expect(title).toContain("Hub C_A");
  }
  const { WINDOW_MARKERS, MOD_ERROR_MARKERS, parseModErrorCulprits,
    disableModsByIds, modErrorMarkerInText } = await import("./launcher.ts");
  expect(WINDOW_MARKERS).not.toContain("Incompatible mods found");
  expect(MOD_ERROR_MARKERS).toContain("Incompatible mods found");
  expect(modErrorMarkerInText("blah Incompatible mods found")).toBe("Incompatible mods found");
  expect(parseModErrorCulprits("Mod 'Bad Mod' (badmod) requires sodium"))
    .toContain("badmod");
  expect(parseModErrorCulprits("- iris requires sodium >=0.9")).toContain("iris");
  // disable culprit + dependent, reversible, registry written
  const dir = mkdtempSync(join(tmpdir(), "ca-autofix-"));
  const mods = join(dir, "mods"); mkdirSync(mods);
  const mkJar = (file: string, json: any) => {
    const { execSync } = require("child_process");
    const stage = mkdtempSync(join(tmpdir(), "ca-jar-"));
    writeFileSync(join(stage, "fabric.mod.json"), JSON.stringify(json));
    execSync(`cd ${stage} && zip -q ${join(mods, file)} fabric.mod.json`);
  };
  mkJar("bad.jar", { id: "badmod", version: "1", depends: { minecraft: "*" } });
  mkJar("dep.jar", { id: "depmod", version: "1", depends: { badmod: "*" } });
  mkJar("good.jar", { id: "goodmod", version: "1", depends: { minecraft: "*" } });
  const disabled = disableModsByIds(mods, ["badmod"], "26.4.1");
  expect(disabled.sort()).toEqual(["bad.jar", "dep.jar"]);
  expect(existsSync(join(mods, "good.jar"))).toBe(true);
  expect(existsSync(join(mods, ".ca-auto-disabled.json"))).toBe(true);
  const gui = readFileSync(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain("fixing_mods");
  expect(gui).toContain("Fixing mods automatically");
});

// ---------- 3.1.2 versoes antigas ate Alpha + 1.16.5 mods ----------
import { groupManifestVersions, versionGroupOf, supportsFabric, isLegacyMc,
  isAlphaBetaId, pickJavaFallback, materializeLegacyAssets, joinServerArgs,
  installFabric } from "./launcher.ts";
import { existsSync as existsFs2, readFileSync as readFs2 } from "node:fs";

test("3.1.2 grupos do manifesto: recentes/snapshots/antigas/Beta/Alpha", () => {
  const manifest = { versions: [
    { id: "26.4.1", type: "release" }, { id: "1.21.4", type: "release" },
    { id: "1.16.5", type: "release" }, { id: "1.12.2", type: "release" },
    { id: "1.0", type: "release" }, { id: "24w01a", type: "snapshot" },
    { id: "b1.7.3", type: "old_beta" }, { id: "a1.2.6", type: "old_alpha" },
    { id: "rd-132211", type: "old_alpha" },
  ] };
  const groups = groupManifestVersions(manifest);
  const by = Object.fromEntries(groups.map((g) => [g.group, g.versions]));
  expect(by.recentes).toEqual(["26.4.1", "1.21.4", "1.16.5"]);
  expect(by.antigas).toEqual(["1.12.2", "1.0"]);
  expect(by.beta).toEqual(["b1.7.3"]);
  expect(by.alpha).toEqual(["a1.2.6", "rd-132211"]);
  expect(versionGroupOf({ id: "b1.8.1", type: "old_beta" })).toBe("beta");
  expect(groups[0].labelPt).toContain("recentes");
});

test("3.1.2 Fabric so >=1.14; Alpha/Beta/antigas vanilla; mcVersionOf nao parte a1.2.6", () => {
  expect(supportsFabric("1.16.5")).toBe(true);
  expect(supportsFabric("1.14.4")).toBe(true);
  expect(supportsFabric("1.12.2")).toBe(false);
  expect(supportsFabric("a1.2.6")).toBe(false);
  expect(supportsFabric("26.4.1")).toBe(true);
  expect(isLegacyMc("a1.2.6")).toBe(true);
  expect(isLegacyMc("b1.7.3")).toBe(true);
  expect(isLegacyMc("1.16.5")).toBe(false);
  expect(isAlphaBetaId("rd-132211")).toBe(true);
  expect(mcVersionOf("a1.2.6")).toBe("a1.2.6");
  expect(mcVersionOf("b1.7.3")).toBe("b1.7.3");
  expect(mcVersionOf("fabric-loader-0.20.1-1.16.5")).toBe("1.16.5");
});

test("3.1.2 Java exata: Alpha/1.16.5=8 jre-legacy, nunca Java moderno", () => {
  expect(requiredJava({ id: "a1.2.6", javaVersion: { component: "jre-legacy", majorVersion: 8 } }))
    .toEqual({ major: 8, component: "jre-legacy" });
  expect(requiredJava({ id: "1.16.5", javaVersion: { component: "jre-legacy", majorVersion: 8 } }).major).toBe(8);
  // perfil antigo sem javaVersion (1.6.4 real) nao cai em Java 21
  expect(requiredJava({ id: "1.6.4", assets: "legacy" }))
    .toEqual({ major: 8, component: "jre-legacy" });
  expect(requiredJava({ id: "b1.7.3", assets: "pre-1.6" }).major).toBe(8);
  const javas = [{ path: "j8", version: "1.8.0_51", major: 8 },
    { path: "j21", version: "21", major: 21 }, { path: "j25", version: "25", major: 25 }];
  expect(pickJava(javas, 8)?.path).toBe("j8");
  expect(pickJava(javas.slice(1), 8)).toBeNull(); // descarrega jre-legacy
  expect(pickJava(javas, 21)?.path).toBe("j21");
  expect(pickJavaFallback(javas, 8)).toBeNull();
  expect(pickJavaFallback(javas, 17)?.path).toBe("j21");
});

test("3.1.2 assets legacy materializam resources/ e virtual/", () => {
  const base = mkdtempSync(join(tmpdir(), "ca-legacy-"));
  const hash = "a".repeat(40);
  mkdirSync(join(base, "assets", "indexes"), { recursive: true });
  mkdirSync(join(base, "assets", "objects", "aa"), { recursive: true });
  writeFileSync(join(base, "assets", "objects", "aa", hash), "som");
  writeFileSync(join(base, "assets", "indexes", "pre-1.6.json"), JSON.stringify({
    map_to_resources: true,
    objects: { "sound/step/grass1.ogg": { hash, size: 3 } },
  }));
  const gameDir = join(base, "jogo");
  const dir = materializeLegacyAssets(base, gameDir,
    { assetIndex: { id: "pre-1.6" }, assets: "pre-1.6" });
  expect(dir).toBe(join(gameDir, "resources"));
  expect(readFs2(join(gameDir, "resources", "sound", "step", "grass1.ogg"), "utf8")).toBe("som");
  writeFileSync(join(base, "assets", "indexes", "legacy.json"), JSON.stringify({
    virtual: true, objects: { "icons/icon_16x16.png": { hash, size: 3 } },
  }));
  const vdir = materializeLegacyAssets(base, gameDir, { assetIndex: { id: "legacy" } });
  expect(vdir).toBe(join(base, "assets", "virtual", "legacy"));
  expect(existsFs2(join(vdir!, "icons", "icon_16x16.png"))).toBe(true);
  // indice moderno: nada a materializar
  writeFileSync(join(base, "assets", "indexes", "1.16.json"),
    JSON.stringify({ objects: {} }));
  expect(materializeLegacyAssets(base, gameDir, { assetIndex: { id: "1.16" } })).toBeNull();
});

test("3.1.2 Fabric recusado em Alpha com erro honesto; join direto idem", async () => {
  const cfg = defaultConfig();
  await expect(installFabric(cfg, "a1.2.6")).rejects.toThrow(/vanilla limpo/);
  await expect(installFabric(cfg, "1.12.2")).rejects.toThrow(/1\.14/);
  expect(() => joinServerArgs("a1.2.6", "play.example.com")).toThrow(/Multijogador/);
  expect(joinServerArgs("1.16.5", "play.example.com"))
    .toEqual(["--server", "play.example.com", "--port", "25565"]);
});

test("3.1.2 janela: Alpha/Beta agrupadas PT/EN, aviso vanilla", () => {
  const gui = readFs2(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain('"versions_note"');
  expect(gui).toContain("Alpha/Beta/antigas");
  expect(gui).toContain("Alpha/Beta/old releases");
  expect(gui).toContain("labelEn");
  expect(gui).toContain('"a1.2.6"');
  expect(gui).toContain('"1.16.5"');
});

// ---------- 3.1.3 crash 1.16.5 HD3000: auto-resolver + log da sessao ----------
import { gameLogConsoleTail, isResolvableCrash, disableRiskyGraphicsMods,
  RISKY_GRAPHICS_MOD_IDS, latestCrashReportText } from "./launcher.ts";

test("3.1.3 erro mostra so a tentativa atual, nunca crash antigo", () => {
  const dir = mkdtempSync(join(tmpdir(), "ca-sessao-"));
  const logPath = join(dir, "game.log");
  const old = "crash antigo 26.4.1 Vulkan\n".repeat(50);
  writeFileSync(logPath, old);
  const offset = old.length;
  appendFileSync(logPath, "Loading Minecraft 1.16.5\nSodium GL error\n");
  const tail = gameLogTail(logPath, 14, 900, offset);
  expect(tail).toContain("1.16.5");
  expect(tail).not.toContain("26.4.1");
  // tentativa sem saida: mensagem honesta, nao linhas antigas
  expect(gameLogTail(logPath, 14, 900, offset + 9999)).toContain("sem saida");
  // consola dev: so desde o ultimo marcador
  writeFileSync(logPath,
    "\n=== C_A Launcher 3.1.2 · 26.4.1 · Cao · performance=turbo · x ===\nvelho\n" +
    "\n=== C_A Launcher 3.1.3 · fabric-1.16.5 · Cao · performance=turbo · y ===\nnovo 1.16.5\n");
  const consoleTail = gameLogConsoleTail(logPath);
  expect(consoleTail).toContain("novo 1.16.5");
  expect(consoleTail).not.toContain("velho");
});

test("3.1.3 crash nativo 255 sem janela dispara auto-resolver", () => {
  const crash = { windowSeen: false, exited: true, code: 255,
    signal: null, timedOut: false, modError: "" };
  expect(isResolvableCrash(crash, "fabric", false)).toBe(true);
  expect(isResolvableCrash({ ...crash, modError: "A mod crashed" }, "fabric", false)).toBe(true);
  expect(isResolvableCrash({ ...crash, windowSeen: true }, "fabric", false)).toBe(false);
  expect(isResolvableCrash(crash, "vanilla", false)).toBe(false);
  expect(isResolvableCrash(crash, "fabric", true)).toBe(false);
  expect(RISKY_GRAPHICS_MOD_IDS).toContain("sodium");
  expect(RISKY_GRAPHICS_MOD_IDS).toContain("modernfix");
  expect(RISKY_GRAPHICS_MOD_IDS).not.toContain("lithium");
  // desativa graficos de risco, mantem leves; reversivel + registo
  const dir = mkdtempSync(join(tmpdir(), "ca-risco-"));
  const mods = join(dir, "mods"); mkdirSync(mods);
  const mkJar = (file: string, id: string) => {
    const { execSync } = require("child_process");
    const stage = mkdtempSync(join(tmpdir(), "ca-jar-"));
    writeFileSync(join(stage, "fabric.mod.json"),
      JSON.stringify({ id, version: "1", depends: { minecraft: "*" } }));
    execSync(`cd ${stage} && zip -q ${join(mods, file)} fabric.mod.json`);
  };
  mkJar("sodium-fabric-mc1.16.5-0.2.0.jar", "sodium");
  mkJar("modernfix-fabric-5.18.0.jar", "modernfix");
  mkJar("lithium-fabric-mc1.16.5-0.6.6.jar", "lithium");
  mkJar("ferritecore-2.1.1.jar", "ferritecore");
  const disabled = disableRiskyGraphicsMods(mods, "1.16.5");
  expect(disabled.sort()).toEqual(
    ["modernfix-fabric-5.18.0.jar", "sodium-fabric-mc1.16.5-0.2.0.jar"]);
  expect(existsSync(join(mods, "lithium-fabric-mc1.16.5-0.6.6.jar"))).toBe(true);
  expect(existsSync(join(mods, "sodium-fabric-mc1.16.5-0.2.0.jar.disabled"))).toBe(true);
  // crash-report recente da sessao e lido para culpados
  const gd = mkdtempSync(join(tmpdir(), "ca-crash-"));
  mkdirSync(join(gd, "crash-reports"));
  writeFileSync(join(gd, "crash-reports", "crash-1.txt"),
    "Suspected Mods: sodium (sodium)");
  expect(latestCrashReportText(gd, Date.now() - 1000)).toContain("sodium");
  expect(latestCrashReportText(gd, Date.now() + 60000)).toBe("");
});

// ---------- 3.1.4 sem janela de consola Java no Windows ----------
import { gameJavaPath } from "./launcher.ts";

test("3.1.4 Windows usa javaw.exe ao lado do java.exe (sem consola preta)", () => {
  const sim = join("C:", "Java", "jre8", "bin", "java.exe");
  const simW = join("C:", "Java", "jre8", "bin", "javaw.exe");
  expect(gameJavaPath(sim, "win32", (p) => p === simW)).toBe(simW);
  // runtime Mojang descarregado: mesmo comportamento
  const moj = join("C:", "Users", "x", "runtime", "jre-legacy", "bin", "java.exe");
  expect(gameJavaPath(moj, "win32", () => true))
    .toBe(moj.replace(/java\.exe$/, "javaw.exe"));
  // sem javaw: fallback honesto para java.exe (windowsHide no spawn)
  expect(gameJavaPath(sim, "win32", () => false)).toBe(sim);
  // ja javaw: intocado
  expect(gameJavaPath(simW, "win32", () => false)).toBe(simW);
  // java do PATH: procura javaw.exe no PATH
  const dir = join("C:", "Java", "bin");
  expect(gameJavaPath("java", "win32",
    (p) => p === join(dir, "javaw.exe"), dir)).toBe(join(dir, "javaw.exe"));
  expect(gameJavaPath("java", "win32", () => false, dir)).toBe("java");
  // Linux/macOS intocados
  expect(gameJavaPath("/usr/lib/jvm/java-8/bin/java", "linux", () => true))
    .toBe("/usr/lib/jvm/java-8/bin/java");
  expect(gameJavaPath("/Library/Java/bin/java", "darwin", () => true))
    .toBe("/Library/Java/bin/java");
  // spawn do jogo esconde a janela e mantem log por fd
  const src = readFs2(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(src).toContain("spawn(gameJavaPath(java.path), a,");
  expect(src).toContain("windowsHide: true, stdio:");
});

// ---------- 3.1.5 reparacao versao + Java Mojang + fallback vanilla ----------
import { repairFiles, preferMojangJava, crashWithoutOutput } from "./launcher.ts";
import { createHash as hash315 } from "node:crypto";

test("3.1.5 reparacao re-descarrega biblioteca corrompida/ausente (SHA1)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ca-repair-"));
  const good = Buffer.from("biblioteca-oficial-boa");
  const goodSha = hash315("sha1").update(good).digest("hex");
  const corrupt = join(dir, "lwjgl.jar");
  const missing = join(dir, "fabric-loader.jar");
  const fine = join(dir, "fine.jar");
  writeFileSync(corrupt, "lixo-de-outro-launcher");
  writeFileSync(fine, good);
  let fetches = 0;
  const fakeFetch = async () => { fetches++;
    return { ok: true, status: 200,
      arrayBuffer: async () => good.buffer.slice(
        good.byteOffset, good.byteOffset + good.byteLength) }; };
  const repaired = await repairFiles([
    { url: "https://example.invalid/lwjgl.jar", dest: corrupt, sha1: goodSha },
    { url: "https://example.invalid/fabric-loader.jar", dest: missing },
    { url: "https://example.invalid/fine.jar", dest: fine, sha1: goodSha },
  ], fakeFetch as any);
  expect(readFileSync(corrupt).equals(good)).toBe(true);
  expect(readFileSync(missing).equals(good)).toBe(true);
  expect(repaired.sort()).toEqual([corrupt, missing].sort());
  expect(fetches).toBe(2); // ficheiro bom com SHA1 nao re-descarrega
});

test("3.1.5 Java Mojang preferido ate 1.16; crash sem saida detetado", () => {
  expect(preferMojangJava(8)).toBe(true);
  expect(preferMojangJava(16)).toBe(false);
  expect(preferMojangJava(21)).toBe(false);
  const dir = mkdtempSync(join(tmpdir(), "ca-nout-"));
  const log = join(dir, "game.log");
  writeFileSync(log, "=== tentativa ===\n");
  const off = readFileSync(log).length;
  expect(crashWithoutOutput(log, off)).toBe(true);
  writeFileSync(log, "=== tentativa ===\n[main/INFO]: Setting user: Cao\n");
  expect(crashWithoutOutput(log, off)).toBe(false);
  const src = readFs2(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(src).toContain("repairVersion(cfg, versionId, mc, loader)");
  expect(src).toContain("fallback vanilla");
  expect(src).toContain("re-extrai sempre");
});

// ---------- 3.1.6 vanilla escolhido nao vira Fabric ----------
import { isVanillaSelection } from "./launcher.ts";
test("3.1.6 selecionar vanilla lanca vanilla (sem conversao Fabric)", () => {
  expect(isVanillaSelection("1.16.5")).toBe(true);
  expect(isVanillaSelection("1.21.4")).toBe(true);
  expect(isVanillaSelection("26.4.1")).toBe(true);
  expect(isVanillaSelection("fabric-loader-0.20.1-1.16.5")).toBe(false);
  expect(isVanillaSelection("quilt-loader-0.26-1.21")).toBe(false);
  expect(isVanillaSelection("forge-1.16.5-36.2.0")).toBe(false);
  const src = readFs2(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(src).toContain('skipped: "vanilla-escolhido"');
  expect(src.indexOf("isVanillaSelection(version)"))
    .toBeLessThan(src.indexOf("cfg.optimizeByDefault) {", src.indexOf("--launch-smart")));
});

// ---------- 3.1.7 isolamento por versao/perfil ----------
import { prepareIsolatedGameDir, instanceGameDir } from "./launcher.ts";
test("3.1.7 gameDir isolado por versao, migracao sem apagar nada", () => {
  const cfg: any = { instances: [], activeInstance: "", selectedVersion: "1.16.5",
    gameDir: "/partilhada/.minecraft" };
  const a = instanceGameDir(cfg, undefined, "1.16.5");
  const b = instanceGameDir(cfg, undefined, "fabric-loader-0.20.1-1.16.5");
  expect(a).toBe(b); // 3.1.8: mesma pasta por versao MC
  expect(a).not.toContain(".minecraft");
  expect(a.endsWith(join("game", "1.16.5"))).toBe(true);
  const shared = mkdtempSync(join(tmpdir(), "ca-shared-"));
  const iso = join(mkdtempSync(join(tmpdir(), "ca-iso-")), "1.16.5");
  writeFileSync(join(shared, "options.txt"), "renderDistance:8\n");
  mkdirSync(join(shared, "saves", "Mundo1"), { recursive: true });
  writeFileSync(join(shared, "saves", "Mundo1", "level.dat"), "mundo");
  const done = prepareIsolatedGameDir(shared, iso);
  expect(done).toContain("options.txt");
  expect(readFileSync(join(iso, "options.txt"), "utf8")).toContain("renderDistance");
  expect(existsSync(join(iso, "saves", "Mundo1", "level.dat"))).toBe(true);
  // segunda vez nao sobrescreve nem apaga
  writeFileSync(join(iso, "options.txt"), "meu\n");
  prepareIsolatedGameDir(shared, iso);
  expect(readFileSync(join(iso, "options.txt"), "utf8")).toBe("meu\n");
  expect(existsSync(join(shared, "options.txt"))).toBe(true);
});

// ---------- 3.1.8 parse perfil Fabric + quarentena manual + multi ----------
import { offlineMultiplayerNote, clearAutoDisabled, readAutoDisabled,
  disableModsByIds, javaForSelected } from "./launcher.ts";
test("3.1.8 fabric-loader-0.20.1-1.16.5 e MC 1.16.5, Fabric aceite, Java 8", () => {
  expect(mcVersionOf("fabric-loader-0.20.1-1.16.5")).toBe("1.16.5");
  expect(supportsFabric(mcVersionOf("fabric-loader-0.20.1-1.16.5"))).toBe(true);
  expect(requiredJava({ id: "fabric-loader-0.20.1-1.16.5" }))
    .toEqual({ major: 8, component: "jre-legacy" });
  const cfg: any = { instances: [], activeInstance: "",
    selectedVersion: "fabric-loader-0.20.1-1.16.5",
    gameDir: "/nao-existe/.minecraft", javaPath: "" };
  const j = javaForSelected(cfg);
  expect(j.requiredMajor).toBe(8);
  expect(j.display).toContain("Java 8");
  expect(j.display).toContain("1.16.5");
  // GUI: parse nao pode voltar ao primeiro numero (0.20.1)
  const gui = readFs2(join(import.meta.dir, "gui.py"), "utf8");
  expect(gui).toContain("def mc_version_of");
  expect(gui).not.toContain('re.search(r"\\d+\\.\\d+(?:\\.\\d+)?", self.version.get()');
  expect(gui).toContain("mp_1165_note");
});
test("3.1.8 ativacao manual vence quarentena antiga, nao volta a desativar", () => {
  const dir = mkdtempSync(join(tmpdir(), "ca-manual-"));
  const mods = join(dir, "mods"); mkdirSync(mods, { recursive: true });
  const jar = zipStore([{ name: "fabric.mod.json", data: Buffer.from(
    JSON.stringify({ id: "sodium", version: "0.4", depends: { minecraft: "1.16.5" } })) }]);
  writeFileSync(join(mods, "sodium.jar"), jar);
  // crash real: auto-resolver desativa + regista
  expect(disableModsByIds(mods, ["sodium"], "1.16.5")).toEqual(["sodium.jar"]);
  expect(readAutoDisabled(mods).length).toBe(1);
  // quarentena nao reativa sozinha o .disabled registado
  quarantineIncompatibleMods(mods, "1.16.5", 8);
  expect(existsSync(join(mods, "sodium.jar.disabled"))).toBe(true);
  // utilizador reativa na lista: fica ativo nos lancamentos seguintes
  toggleMod(dir, "sodium.jar.disabled");
  expect(readAutoDisabled(mods)).toEqual([]);
  const q = quarantineIncompatibleMods(mods, "1.16.5", 8);
  expect(q.disabled).toEqual([]);
  expect(existsSync(join(mods, "sodium.jar"))).toBe(true);
  // mesmo reativando no explorador (rename manual) com registo presente
  disableModsByIds(mods, ["sodium"], "1.16.5");
  renameSync(join(mods, "sodium.jar.disabled"), join(mods, "sodium.jar"));
  const q2 = quarantineIncompatibleMods(mods, "1.16.5", 8);
  expect(q2.disabled).toEqual([]);
  expect(existsSync(join(mods, "sodium.jar"))).toBe(true);
  expect(readAutoDisabled(mods)).toEqual([]);
});
test("3.1.8 nota multiplayer offline so 1.16.4/1.16.5, honesta", () => {
  expect(offlineMultiplayerNote("1.16.5")).toContain("cinzento");
  expect(offlineMultiplayerNote("fabric-loader-0.20.1-1.16.5")).toContain("Microsoft");
  expect(offlineMultiplayerNote("1.16.4")).toContain("LAN");
  expect(offlineMultiplayerNote("1.21.4")).toBeNull();
  expect(offlineMultiplayerNote("26.4.1")).toBeNull();
});

import { gpuCrashMarkerInText, gpuCrashAdvice } from "./launcher.ts";
test("3.1.8 crash GPU/Vulkan classificado, nao e mods", () => {
  expect(gpuCrashMarkerInText("Failed to create backend Vulkan: vulkan-1.dll missing"))
    .toContain("Vulkan");
  expect(gpuCrashMarkerInText("abort in glGenFramebuffers")).toBe("glGenFramebuffers");
  expect(gpuCrashMarkerInText("Incompatible mods found")).toBe("");
  const advice = gpuCrashAdvice("26.4", "vulkan-1.dll");
  expect(advice).toContain("Nao sao os mods");
  expect(advice).toContain("1.16.5");
  const src = readFs2(join(import.meta.dir, "launcher.ts"), "utf8");
  expect(src).toContain("hardware: nao desativar mods");
});
