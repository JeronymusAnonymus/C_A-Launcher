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

import { CA_MODS, installCaMod, defaultConfig, VERSION } from "./launcher.ts";
import { CA_HUD_JAR_B64 } from "./ca-hud-jar.ts";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("1.5.0 Cao_Atrevido in-game mods listed and HUD jar installs", () => {
  expect(VERSION).toBe("1.6.0");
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

import {
  isAternosAddress, aternosStartPrompt, falixRequest, falixPower, falixCommand,
  normalizeFalixServer, normalizeFalixStatus, normalizeFalixLog, maskFalixKey, FalixError,
} from "./launcher.ts";

test("1.6.0 Aternos detection asks, never starts directly", () => {
  expect(isAternosAddress("Umasimplescasa4ever.aternos.me")).toBe(true);
  expect(isAternosAddress("play.example.com")).toBe(false);
  const p = aternosStartPrompt("Umasimplescasa4ever.aternos.me")!;
  expect(p.canStartDirectly).toBe(false);
  expect(p.question).toContain("inicie");
  expect(p.options.map((o) => o.id)).toEqual(["dawn", "falix", "later"]);
  expect(aternosStartPrompt("play.example.com")).toBeNull();
});

test("1.6.0 Falix key never in config/state shape", () => {
  const cfg: any = mergeConfig({ falixApiKey: "flx_live_secretsecret", falixServerId: 42 });
  expect(cfg.falixApiKey).toBeUndefined();
  expect(JSON.stringify(cfg)).not.toContain("flx_live_");
  expect(cfg.falixServerId).toBe(42);
  expect(maskFalixKey("flx_live_secretsecret")).not.toContain("secretsecret");
  expect(mergeConfig({ falixServerId: -1 }).falixServerId).toBeNull();
});

test("1.6.0 Falix power/command hit official API (mocked fetch)", async () => {
  const calls: any[] = [];
  const mock = async (url: string, init: any) => {
    calls.push({ url, init });
    return { ok: true, status: 202, json: async () => ({ data: { accepted: true } }) };
  };
  await falixPower("flx_live_testkey123", 7, "start", mock as any);
  expect(calls[0].url).toBe("https://client.falixnodes.net/api/v2/servers/7/power");
  expect(JSON.parse(calls[0].init.body)).toEqual({ signal: "start" });
  expect(calls[0].init.headers.Authorization).toBe("Bearer flx_live_testkey123");
  expect(calls[0].init.headers["Idempotency-Key"]).toBeTruthy();
  await falixCommand("flx_live_testkey123", 7, "/list", mock as any);
  expect(calls[1].url).toContain("/servers/7/commands");
  expect(JSON.parse(calls[1].init.body)).toEqual({ command: "list" });
  await expect(falixPower("k", 7, "kill", mock as any)).rejects.toThrow();
});

test("1.6.0 Falix verification_required surfaces action_url", async () => {
  const mock = async () => ({ ok: false, status: 403, json: async () => ({
    error: { code: "verification_required", message: "verify",
      action_url: "https://client.falixnodes.net/verify/x" } }) });
  try {
    await falixRequest("flx_live_testkey123", "/servers/7/power",
      { method: "POST", body: { signal: "start" } }, mock as any);
    throw new Error("should have thrown");
  } catch (e: any) {
    expect(e).toBeInstanceOf(FalixError);
    expect(e.code).toBe("verification_required");
    expect(e.actionUrl).toContain("falixnodes.net/verify");
  }
});

test("1.6.0 Falix normalization (mocked payloads)", () => {
  expect(normalizeFalixServer({ id: 7, name: "Casa", hostname: "casa.falixsrv.me",
    status: { state: "running" } }))
    .toEqual({ id: 7, name: "Casa", address: "casa.falixsrv.me", state: "running" });
  expect(normalizeFalixServer({ id: "x" })).toBeNull();
  expect(normalizeFalixStatus({ state: "running", cpu: 12 }).online).toBe(true);
  expect(normalizeFalixStatus({ state: "offline", node_ready: false }).online).toBe(false);
  expect(normalizeFalixLog({ lines: ["a", "b"] })).toEqual(["a", "b"]);
});
