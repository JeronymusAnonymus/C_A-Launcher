// C_A Launcher — native single-binary Minecraft launcher by C_A Studios.
// Original code and branding. Not affiliated with Mojang or Microsoft.
// Janela nativa Tkinter (gui.py embutido no binario); sem HTML, sem browser,
// sem servidor local. No Windows o Python+Tkinter vai EMBUTIDO no .exe
// (python-win-*.ts): nao e preciso ter Python instalado nem instalar nada.
// Java is still required to run Minecraft itself (the game is a Java program).
// @ts-nocheck
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, renameSync, statSync, createWriteStream, chmodSync, rmSync, symlinkSync, copyFileSync, lstatSync, openSync, closeSync, writeSync, readSync, appendFileSync } from "node:fs";
import { homedir, platform as osPlatform, arch as osArch, totalmem } from "node:os";
import { join, dirname, delimiter, basename } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { inflateRawSync, deflateSync } from "node:zlib";
import { CA_HUD_JAR_B64, CA_HUD_JAR_NAME } from "./ca-hud-jar.ts";
import { CA_HUD_263_JAR_B64, CA_HUD_263_JAR_NAME } from "./ca-hud-jar-263.ts";
import { CA_HUD_264_JAR_B64, CA_HUD_264_JAR_NAME } from "./ca-hud-jar-264.ts";
import { CA_TOTEM_DATAPACK_B64, CA_TOTEM_DATAPACK_NAME, CA_TOTEM_DATAPACK_SHA256 } from "./ca-datapack-totem.ts";
import { PY_WIN_B64_1 } from "./python-win-1.ts";
import { PY_WIN_B64_2 } from "./python-win-2.ts";
import { PY_WIN_B64_3 } from "./python-win-3.ts";
import { PY_WIN_B64_4 } from "./python-win-4.ts";

export const VERSION = "3.1.8";
export const MANIFEST_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
export const FABRIC_META = "https://meta.fabricmc.net/v2";

// ---------- versoes antigas ate Alpha (3.1.2) ----------
// O manifesto oficial Mojang traz old_alpha (a1.2.6, rd-...), old_beta
// (b1.7.3) e todas as releases. Agrupamos para o seletor nao ficar uma
// lista unica de 900+ versoes: recentes, snapshots, antigas (<=1.13.1),
// Beta e Alpha. Fabric oficial so existe a partir da 1.14: Alpha/Beta/
// antigas arrancam vanilla limpo (sem Fabric/Turbo/HUD/datapacks).
export type VersionGroup = "recentes" | "snapshots" | "antigas" | "beta" | "alpha";

/** "1.16.5" -> [1,16,5]; ids Alpha/Beta/snapshot -> null. */
export function numericVersion(id: string): number[] | null {
  const m = String(id).match(/^(\d+)\.(\d+)(?:\.(\d+))?$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : null;
}

export function isAlphaBetaId(id: string): boolean {
  return /^(a\d|b\d|rd-|c0\.|inf-|in-)/.test(String(id));
}

/** Grupo de uma entrada do manifesto Mojang ({id,type}). */
export function versionGroupOf(v: { id: string; type?: string }): VersionGroup {
  if (v.type === "old_alpha") return "alpha";
  if (v.type === "old_beta") return "beta";
  if (v.type === "snapshot") return "snapshots";
  const n = numericVersion(v.id);
  if (n && n[0] === 1 && n[1] <= 13) return "antigas";
  return "recentes";
}

export const VERSION_GROUP_LABELS: Record<VersionGroup, { pt: string; en: string }> = {
  recentes: { pt: "Versões recentes", en: "Recent versions" },
  snapshots: { pt: "Snapshots", en: "Snapshots" },
  antigas: { pt: "Antigas (1.0–1.13.1, vanilla)", en: "Old releases (1.0–1.13.1, vanilla)" },
  beta: { pt: "Beta (vanilla)", en: "Beta (vanilla)" },
  alpha: { pt: "Alpha (vanilla)", en: "Alpha (vanilla)" },
};

/** Manifesto -> grupos ordenados para o seletor (puro, testavel). */
export function groupManifestVersions(manifest: any) {
  const order: VersionGroup[] = ["recentes", "snapshots", "antigas", "beta", "alpha"];
  const groups = order.map((group) => ({
    group, labelPt: VERSION_GROUP_LABELS[group].pt,
    labelEn: VERSION_GROUP_LABELS[group].en, versions: [] as string[],
  }));
  const byGroup = new Map(groups.map((g) => [g.group, g]));
  for (const v of manifest?.versions ?? []) {
    if (!v?.id) continue;
    byGroup.get(versionGroupOf(v))!.versions.push(String(v.id));
  }
  return groups.filter((g) => g.versions.length > 0);
}

/** Fabric oficial existe a partir da 1.14 (e nas 26.x). */
export function supportsFabric(mcVersion: string): boolean {
  const n = numericVersion(mcVersion);
  if (!n) return false;
  return n[0] >= 26 || (n[0] === 1 && n[1] >= 14);
}

/** Alpha/Beta/antiga pre-Fabric: arranque vanilla limpo. */
export function isLegacyMc(mcVersion: string): boolean {
  return isAlphaBetaId(mcVersion) || !supportsFabric(mcVersion);
}

// ---------- pure logic (unit-tested) ----------

/** Deterministic offline UUID, same algorithm the game uses for offline players. */
export function offlineUuid(name: string): string {
  const hash = createHash("md5").update(`OfflinePlayer:${name}`, "utf8").digest();
  hash[6] = (hash[6] & 0x0f) | 0x30; // version 3
  hash[8] = (hash[8] & 0x3f) | 0x80; // IETF variant
  const h = hash.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function osName(p = process.platform): "windows" | "osx" | "linux" {
  if (p === "win32") return "windows";
  if (p === "darwin") return "osx";
  return "linux";
}

/** Evaluate Mojang library/argument rules for this OS/arch. */
export function rulesAllow(rules: any[] | undefined, os = osName(), arch = process.arch): boolean {
  if (!rules || rules.length === 0) return true;
  let allowed = false;
  for (const rule of rules) {
    let matches = true;
    if (rule.os?.name && rule.os.name !== os) matches = false;
    if (rule.os?.arch) {
      const want = rule.os.arch === "x86" ? "ia32" : rule.os.arch;
      if (want !== arch) matches = false;
    }
    if (rule.features) matches = false; // demo/custom-resolution features: off
    if (matches) allowed = rule.action === "allow";
  }
  return allowed;
}

/** Expand ${placeholder} tokens in launch arguments. Unknown tokens stay empty. */
export function expandArgs(args: string[], vars: Record<string, string>): string[] {
  return args.map((a) => a.replace(/\$\{([^}]+)\}/g, (_, k) => vars[k] ?? ""));
}

/** Flatten a Mojang arguments array (strings + rule objects) into strings. */
export function flattenArgs(list: any[] | undefined, os = osName(), arch = process.arch): string[] {
  const out: string[] = [];
  for (const item of list ?? []) {
    if (typeof item === "string") out.push(item);
    else if (item && rulesAllow(item.rules, os, arch)) {
      if (Array.isArray(item.value)) out.push(...item.value);
      else if (typeof item.value === "string") out.push(item.value);
    }
  }
  return out;
}

/** Maven coordinate "group:artifact:version[:classifier]" -> relative jar path. */
export function mavenPath(coord: string): string {
  const [group, artifact, version, classifier] = coord.split(":");
  const file = classifier ? `${artifact}-${version}-${classifier}.jar` : `${artifact}-${version}.jar`;
  return join(...group.split("."), artifact, version, file);
}

export function performanceFlags(preset: string): string[] {
  if (preset === "turbo" || preset === "performance") {
    return [
      "-XX:+UseG1GC", "-XX:+ParallelRefProcEnabled", "-XX:MaxGCPauseMillis=200",
      "-XX:+UnlockExperimentalVMOptions", "-XX:+DisableExplicitGC",
      "-XX:G1NewSizePercent=30", "-XX:G1MaxNewSizePercent=40",
      "-XX:G1HeapRegionSize=8M", "-XX:G1ReservePercent=20",
      "-XX:G1HeapWastePercent=5", "-XX:G1MixedGCCountTarget=4",
      "-XX:InitiatingHeapOccupancyPercent=15", "-XX:G1MixedGCLiveThresholdPercent=90",
      "-XX:G1RSetUpdatingPauseTimePercent=5", "-XX:SurvivorRatio=32",
      "-XX:+PerfDisableSharedMem", "-XX:MaxTenuringThreshold=1",
      ...(preset === "turbo" ? ["-XX:+UseStringDeduplication"] : []), // 2.2.12: sem AlwaysPreTouch (tocava o heap todo no arranque e o jogo ficava sem janela em PC lento)
    ];
  }
  if (preset === "balanced") return ["-XX:+UseG1GC", "-XX:MaxGCPauseMillis=200"];
  return [];
}

export interface Config {
  accounts: { name: string }[];
  activeAccount: string;
  selectedVersion: string;
  ramMb: number;
  javaPath: string;
  gameDir: string;
  width: number;
  height: number;
  jvmArgs: string;
  performance: string; // off | balanced | performance | turbo
  fpsPreset: string; // qualidade | equilibrado | fps-maximo | turbo
  turboMode: boolean; // Modo Turbo FPS maximo, ativado por defeito (2.2.6)
  instances: { name: string; version: string; modpack?: string; modpackVersion?: string;
    loader?: string; minecraft?: string; source?: string }[];
  activeInstance: string;
  servers: { name: string; address: string }[];
  optimizeByDefault: boolean;
  glassEnabled: boolean; // Liquid Glass transparente na janela nativa
  glassOpacity: number; // 0.70-1.00
  autoUpdate: boolean; // auto-update ao abrir (2.2.4)
  lastTab: string; // ultima aba aberta na janela (2.2.4)
  devConsoleOnPlay: boolean; // 3.0.0: abrir a consola dev ao carregar JOGAR
  language: string; // 3.0.9: idioma da janela "pt" (defeito) | "en"
  caPoints: { total:number; counted:Record<string,number>; history:{id:string;points:number;origin:string;at:string}[] };
}

export function defaultGameDir(p = process.platform, home = homedir()): string {
  if (p === "win32") return join(process.env.APPDATA ?? join(home, "AppData", "Roaming"), ".minecraft");
  if (p === "darwin") return join(home, "Library", "Application Support", "minecraft");
  return join(home, ".minecraft");
}

export function defaultConfig(): Config {
  return {
    accounts: [{ name: "Cao_Atrevido" }],
    activeAccount: "Cao_Atrevido",
    selectedVersion: "",
    ramMb: 4096,
    javaPath: "",
    gameDir: defaultGameDir(),
    width: 1280,
    height: 720,
    jvmArgs: "",
    performance: "turbo",
    fpsPreset: "turbo",
    turboMode: true,
    instances: [],
    activeInstance: "",
    servers: [{ name: "Umasimplescasa4ever (Aternos)", address: "Umasimplescasa4ever.aternos.me" }],
    optimizeByDefault: true,
    glassEnabled: true,
    glassOpacity: 0.9,
    autoUpdate: true,
    lastTab: "inicio",
    devConsoleOnPlay: false, // 3.1.0: consola escondida (Ctrl+7)
    language: "pt",
    caPoints: { total: 0, counted: {}, history: [] },
  };
}

export function mergeConfig(raw: any): Config {
  const d = defaultConfig();
  if (!raw || typeof raw !== "object") return d;
  const cfg = { ...d, ...raw };
  if (!Array.isArray(cfg.accounts) || cfg.accounts.length === 0) cfg.accounts = d.accounts;
  cfg.accounts = cfg.accounts.filter((a: any) => a && typeof a.name === "string" && a.name.trim())
    .map((a: any) => ({ name: a.name.trim().slice(0, 16) }));
  // 3.0.3: contas so com nomes vazios nao podem deixar o seletor vazio
  // (nem rebentar em accounts[0]).
  if (cfg.accounts.length === 0) cfg.accounts = d.accounts;
  if (typeof cfg.activeAccount !== "string") cfg.activeAccount = "";
  if (typeof cfg.selectedVersion !== "string") cfg.selectedVersion = "";
  if (!cfg.accounts.some((a) => a.name === cfg.activeAccount)) cfg.activeAccount = cfg.accounts[0].name;
  cfg.ramMb = Math.min(65536, Math.max(512, Number(cfg.ramMb) || d.ramMb));
  cfg.width = Math.min(7680, Math.max(320, Number(cfg.width) || d.width));
  cfg.height = Math.min(4320, Math.max(240, Number(cfg.height) || d.height));
  if (!["off", "balanced", "performance", "turbo"].includes(cfg.performance)) cfg.performance = "turbo";
  if (!["qualidade", "equilibrado", "fps-maximo", "turbo"].includes(cfg.fpsPreset)) cfg.fpsPreset = "turbo";
  // 2.2.6: Modo Turbo ativado por defeito. Config antiga (sem turboMode)
  // migra para Turbo; so fica desligado se o utilizador o desligar mesmo.
  cfg.turboMode = raw.turboMode !== false;
  if (cfg.turboMode) { cfg.fpsPreset = "turbo"; cfg.performance = "turbo"; }
  else { // 2.2.12: desligar o Turbo desliga mesmo as flags/preset Turbo
    if (cfg.performance === "turbo") cfg.performance = "performance";
    if (cfg.fpsPreset === "turbo") cfg.fpsPreset = "fps-maximo";
  }
  if (!Array.isArray(cfg.instances)) cfg.instances = [];
  cfg.instances = cfg.instances
    .filter((i: any) => i && typeof i.name === "string" && i.name.trim() && typeof i.version === "string")
    .map((i: any) => ({ name: i.name.trim().slice(0, 64), version: String(i.version),
      ...(i.modpack ? { modpack: String(i.modpack).slice(0, 80) } : {}),
      ...(i.modpackVersion ? { modpackVersion: String(i.modpackVersion).slice(0, 40) } : {}),
      ...(i.loader ? { loader: String(i.loader).slice(0, 24) } : {}),
      ...(i.minecraft ? { minecraft: String(i.minecraft).slice(0, 24) } : {}),
      ...(i.source ? { source: String(i.source).slice(0, 32) } : {}) }))
    .slice(0, 64);
  if (cfg.activeInstance && !cfg.instances.some((i: any) => i.name === cfg.activeInstance))
    cfg.activeInstance = "";
  if (!Array.isArray(cfg.servers)) cfg.servers = d.servers;
  cfg.servers = cfg.servers
    .filter((sv: any) => sv && typeof sv.address === "string" && parseServerAddress(sv.address))
    .map((sv: any) => ({ name: String(sv.name || sv.address).trim().slice(0, 48),
      address: parseServerAddress(sv.address)!.display }))
    .slice(0, 32);
  if (cfg.servers.length === 0) cfg.servers = d.servers;
  cfg.optimizeByDefault = cfg.optimizeByDefault !== false;
  cfg.glassEnabled = cfg.glassEnabled !== false;
  cfg.glassOpacity = Math.min(1, Math.max(0.7, Number(cfg.glassOpacity) || d.glassOpacity));
  cfg.autoUpdate = cfg.autoUpdate !== false;
  cfg.devConsoleOnPlay = cfg.devConsoleOnPlay === true; // 3.1.0 escondida por defeito
  cfg.language = cfg.language === "en" ? "en" : "pt"; // 3.0.9
  // 3.1.0: pasta .minecraft escolhida pelo utilizador (Definicoes).
  cfg.gameDir = typeof cfg.gameDir === "string" && cfg.gameDir.trim()
    ? cfg.gameDir.trim().slice(0, 1024) : d.gameDir;
  const cp:any=cfg.caPoints; cfg.caPoints={total:Math.max(0,Number(cp?.total)||0),counted:(cp&&typeof cp.counted==="object"&&!Array.isArray(cp.counted))?Object.fromEntries(Object.entries(cp.counted).filter(([k,v])=>k.includes(":")&&Number(v)>0).map(([k,v])=>[k.slice(0,160),Number(v)])):{},history:Array.isArray(cp?.history)?cp.history.filter((h:any)=>h&&typeof h.id==="string").slice(-200):[]};
  if (!["inicio","perfis","versoes","servidores","mods","definicoes","consola","datapacks","pontos"].includes(cfg.lastTab))
    cfg.lastTab = "inicio";
  // Legacy/secret fields from older versions never survive in config.
  for (const k of Object.keys(cfg)) if (/falix|apiKey/i.test(k)) delete (cfg as any)[k];
  return cfg;
}

/** Merge a child profile (Fabric/Forge/NeoForge) over its inheritsFrom parent. */
export function mergeProfiles(parent: any, child: any): any {
  const libs = new Map<string, any>();
  for (const lib of [...(parent.libraries ?? []), ...(child.libraries ?? [])]) {
    const parts = String(lib.name ?? "").split(":");
    libs.set(parts.length >= 2 ? `${parts[0]}:${parts[1]}:${parts[3] ?? ""}` : lib.name, lib);
  }
  return {
    ...parent,
    ...child,
    libraries: [...libs.values()],
    arguments: {
      game: [...(parent.arguments?.game ?? []), ...(child.arguments?.game ?? [])],
      jvm: [...(parent.arguments?.jvm ?? []), ...(child.arguments?.jvm ?? [])],
    },
    minecraftArguments: child.minecraftArguments ?? parent.minecraftArguments,
  };
}

// ---------- minimal ZIP (store writer + reader for natives) ----------

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

export function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zipStore(files: { name: string; data: Buffer }[]): Buffer {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const crc = crc32(f.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(f.data.length, 18);
    local.writeUInt32LE(f.data.length, 22); local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, f.data);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(f.data.length, 20);
    cen.writeUInt32LE(f.data.length, 24); cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += 30 + name.length + f.data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, end]);
}

export function unzipEntries(buf: Buffer): { name: string; data: Buffer }[] {
  const out: { name: string; data: Buffer }[] = [];
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const comp = buf.subarray(dataStart, dataStart + compSize);
    if (!name.endsWith("/")) {
      out.push({ name, data: method === 8 ? inflateRawSync(comp) : Buffer.from(comp) });
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

// ---------- config / paths ----------

export function configDir(): string {
  const home = homedir();
  if (process.platform === "win32") return join(process.env.APPDATA ?? join(home, "AppData", "Roaming"), "C_A-Launcher");
  if (process.platform === "darwin") return join(home, "Library", "Application Support", "C_A-Launcher");
  return join(process.env.XDG_CONFIG_HOME ?? join(home, ".config"), "ca-launcher");
}

const configPath = () => join(configDir(), "config.json");

export function loadConfig(): Config {
  try { return mergeConfig(JSON.parse(readFileSync(configPath(), "utf8"))); }
  catch { return defaultConfig(); }
}

// 3.0.3: gravacao atomica (tmp + rename) — fechar a meio nunca deixa
// config.json truncado. patchConfig relê do disco antes de aplicar,
// para uma gravacao antiga (ex.: ultima aba em thread) nao sobrescrever
// conta/versao guardadas entretanto por outro processo.
function saveConfigUnlocked(cfg: Config) {
  mkdirSync(configDir(), { recursive: true });
  const tmp = `${configPath()}.tmp-${process.pid}-${Date.now()}`;
  writeFileSync(tmp, JSON.stringify(cfg, null, 2));
  try { renameSync(tmp, configPath()); }
  catch { writeFileSync(configPath(), JSON.stringify(cfg, null, 2));
    try { rmSync(tmp, { force: true }); } catch { /* */ } }
}

// 3.0.3: lock entre processos. A janela lanca varios motores ao mesmo
// tempo (guardar aba/conta/versao, adicionar conta, refresh); sem lock,
// um processo lento gravava a config antiga por cima da conta/versao
// acabadas de guardar e o seletor voltava vazio.
export function withConfigLock<T>(fn: () => T): T {
  mkdirSync(configDir(), { recursive: true });
  const lock = join(configDir(), "config.lock");
  const deadline = Date.now() + 10000;
  let fd: number | null = null;
  while (fd === null) {
    try { fd = openSync(lock, "wx"); }
    catch (e: any) {
      if (e?.code !== "EEXIST") break;
      try { // lock esquecido por um processo morto nao bloqueia para sempre
        if (Date.now() - statSync(lock).mtimeMs > 10000) rmSync(lock, { force: true });
      } catch { /* outro processo libertou */ }
      if (Date.now() > deadline) break; // nunca ficar pendurado
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try { return fn(); }
  finally {
    if (fd !== null) {
      try { closeSync(fd); } catch { /* */ }
      try { rmSync(lock, { force: true }); } catch { /* */ }
    }
  }
}

export function saveConfig(cfg: Config) {
  withConfigLock(() => saveConfigUnlocked(cfg));
}

export function patchConfig(patch: Partial<Config>): Config {
  // Le + aplica + grava dentro do lock: nenhuma gravacao concorrente
  // (aba, conta, versao) se perde.
  return withConfigLock(() => {
    const next = mergeConfig({ ...loadConfig(), ...patch });
    saveConfigUnlocked(next);
    return next;
  });
}

export function addAccount(name: string): Config {
  return withConfigLock(() => {
    const fresh = loadConfig();
    if (!fresh.accounts.some((a) => a.name === name)) fresh.accounts.push({ name });
    fresh.activeAccount = name;
    saveConfigUnlocked(fresh);
    return fresh;
  });
}

/** 3.1.7 isolamento por perfil/versao (como outros launchers fazem):
 *  mods/config/saves de cada versao vivem em pasta propria do C_A
 *  Launcher, nao na .minecraft partilhada onde varios launchers se
 *  misturam e se pisam. versions/libraries/assets continuam na base
 *  partilhada (oficiais, reparados por SHA1). Nada e apagado. */
export function instanceGameDir(cfg: Config, instanceName?: string,
    versionId?: string): string {
  const inst = cfg.instances.find((i) => i.name === (instanceName ?? cfg.activeInstance));
  if (inst) return join(configDir(), "instances", inst.name.replace(/[^\w\- ]/g, "_"));
  // 3.1.8: a pasta isolada e por VERSAO DO MINECRAFT, nao pelo id do
  // perfil: vanilla 1.16.5 e fabric-loader-0.20.1-1.16.5 partilham a
  // mesma pasta (mods/config/options). Antes cada um tinha a sua e os
  // mods ativados na lista (versao selecionada) nao eram os lidos no
  // lancamento Fabric — parecia que o Launcher os desativava sempre.
  const v = mcVersionOf(String(versionId ?? cfg.selectedVersion ?? "principal"))
    .replace(/[^\w.\- ]/g, "_");
  return join(configDir(), "game", v);
}
/** Migracao segura para a pasta isolada: copia options/servers se
 *  ainda nao existirem e liga saves/resourcepacks da .minecraft
 *  partilhada (junction/symlink) para os mundos continuarem visiveis.
 *  Nunca apaga nem sobrescreve o que ja la estiver. */
export function prepareIsolatedGameDir(sharedDir: string, dir: string): string[] {
  const done: string[] = [];
  mkdirSync(dir, { recursive: true });
  if (sharedDir === dir) return done;
  for (const f of ["options.txt", "servers.dat", "optionsof.txt"]) {
    const src = join(sharedDir, f), dest = join(dir, f);
    try {
      if (!existsSync(dest) && existsSync(src)) { copyFileSync(src, dest); done.push(f); }
    } catch { /* opcional */ }
  }
  for (const d of ["saves", "resourcepacks", "screenshots"]) {
    const src = join(sharedDir, d), dest = join(dir, d);
    try {
      if (!existsSync(dest) && existsSync(src)) {
        symlinkSync(src, dest, process.platform === "win32" ? "junction" : "dir");
        done.push(`${d} (ligado)`);
      }
    } catch { try { mkdirSync(dest, { recursive: true }); } catch { /* ok */ } }
  }
  return done;
}

// ---------- Java ----------

/** 3.1.4: no Windows o jogo arranca com javaw.exe (sem janela de
 *  consola preta) quando ele existe ao lado do java.exe — sistema ou
 *  runtime Mojang descarregado. stdout/stderr continuam redirecionados
 *  para o game.log (handles herdados), por isso deteccao de janela,
 *  crash e auto-resolver funcionam igual. Sem javaw, fallback honesto
 *  para java.exe + windowsHide. Linux/macOS intocados. */
export function gameJavaPath(javaPath: string,
    plat: string = process.platform,
    exists: (p: string) => boolean = existsSync,
    pathEnv: string = process.env.PATH ?? ""): string {
  if (plat !== "win32" || !javaPath) return javaPath;
  if (/javaw\.exe$/i.test(javaPath)) return javaPath;
  if (/java\.exe$/i.test(javaPath)) {
    const w = javaPath.replace(/java\.exe$/i, "javaw.exe");
    return exists(w) ? w : javaPath;
  }
  if (/^java$/i.test(javaPath)) {
    for (const dir of pathEnv.split(";")) {
      if (dir && exists(join(dir, "javaw.exe"))) return join(dir, "javaw.exe");
    }
  }
  return javaPath;
}

export function probeJava(path: string): { path: string; version: string; major: number } | null {
  try {
    const r = spawnSync(path, ["-version"],
      { encoding: "utf8", timeout: 8000, windowsHide: true });
    const text = `${r.stderr ?? ""}${r.stdout ?? ""}`;
    const m = text.match(/version "([^"]+)"/);
    if (!m) return null;
    const major = m[1].startsWith("1.") ? Number(m[1].split(".")[1]) : Number(m[1].split(".")[0]);
    return { path, version: m[1], major };
  } catch { return null; }
}

export function javaCandidates(cfg: Config): string[] {
  const exe = process.platform === "win32" ? "java.exe" : "java";
  const out: string[] = [cfg.javaPath,
    process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", exe) : ""];
  // Runtimes oficiais Mojang ja descarregados pelo Launcher + JVMs do sistema
  for (const root of [join(configDir(), "runtime"), "/usr/lib/jvm",
      "/Library/Java/JavaVirtualMachines"]) {
    try {
      for (const name of readdirSync(root)) {
        out.push(join(root, name, "bin", exe),
          join(root, name, "Contents", "Home", "bin", exe));
      }
    } catch { /* pasta inexistente */ }
  }
  out.push("java");
  return [...new Set(out.filter(Boolean))];
}

export function findJava(cfg: Config): { path: string; version: string; major: number } | null {
  for (const c of javaCandidates(cfg)) {
    const j = probeJava(c);
    if (j) return j;
  }
  return null;
}

/** Java compativel: major EXATA. Java moderno parte Alpha/Beta/1.16.5
 *  (LWJGL/mods antigos) e Java velho nao arranca versoes novas; por isso
 *  nunca se aceita "maior acima" em silencio — descarrega-se o runtime
 *  oficial Mojang do componente certo (jre-legacy = Java 8). */
export function pickJava(javas: { path: string; version: string; major: number }[],
    requiredMajor: number) {
  return javas.find((j) => j.major === requiredMajor) ?? null;
}

/** Ultimo recurso (so Java >=17 e so se o runtime Mojang falhar). */
export function pickJavaFallback(javas: { path: string; version: string; major: number }[],
    requiredMajor: number) {
  if (requiredMajor < 17) return null;
  const ok = javas.filter((j) => j.major > requiredMajor)
    .sort((a, b) => a.major - b.major);
  return ok[0] ?? null;
}

export function findJavaFor(cfg: Config, requiredMajor: number) {
  // 3.1.8: parar no primeiro Java exato — sondar todos os JVM do
  // sistema (CI/PC com muitos Javas) demorava segundos a abrir.
  for (const c of javaCandidates(cfg)) {
    const j = probeJava(c);
    if (j && j.major === requiredMajor) return j;
  }
  return null;
}

/** Java pedido pelo perfil Mojang (26.x -> 25/epsilon; 1.21 -> 21/delta;
 *  Alpha/Beta/1.16.5 -> 8/jre-legacy). Perfis antigos sem javaVersion
 *  (ex.: 1.6.4) inferem-se pelo id/assets em vez de cair em Java 21. */
export function requiredJava(profile: any): { major: number; component: string } {
  const jv = profile?.javaVersion ?? {};
  if (Number(jv.majorVersion) && jv.component)
    return { major: Number(jv.majorVersion), component: String(jv.component) };
  const id = String(profile?.id ?? "");
  const n = numericVersion(mcVersionOf(id));
  if (isAlphaBetaId(id) || profile?.assets === "pre-1.6" || profile?.assets === "legacy"
      || (n && n[0] === 1 && n[1] <= 16))
    return { major: 8, component: "jre-legacy" };
  if (n && n[0] === 1 && n[1] === 17) return { major: 16, component: "java-runtime-alpha" };
  if (n && n[0] === 1 && (n[1] < 20 || (n[1] === 20 && n[2] <= 4)))
    return { major: 17, component: "java-runtime-gamma" };
  if (n && n[0] >= 26) return { major: 25, component: "java-runtime-epsilon" };
  return { major: Number(jv.majorVersion) || 21,
    component: String(jv.component || "java-runtime-delta") };
}

export const JAVA_RUNTIME_MANIFEST =
  "https://piston-meta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

export function javaRuntimeOsKey(p = process.platform, a = process.arch): string {
  if (p === "win32") return a === "arm64" ? "windows-arm64" : a === "ia32" ? "windows-x86" : "windows-x64";
  if (p === "darwin") return a === "arm64" ? "mac-os-arm64" : "mac-os";
  return a === "ia32" ? "linux-i386" : "linux";
}

/** Descarrega o runtime Java oficial Mojang do componente (SHA1 verificado). */
export async function installJavaRuntime(cfg: Config, component: string) {
  const destRoot = join(configDir(), "runtime", component);
  const exe = process.platform === "win32" ? "java.exe" : "java";
  const existing = probeJava(join(destRoot, "bin", exe));
  if (existing) return existing;
  job.kind = "java"; job.label = `A descarregar Java oficial Mojang (${component})`;
  job.done = 0; job.total = 0; job.error = ""; job.finished = false; job.running = true;
  try {
    const all = await (await fetch(JAVA_RUNTIME_MANIFEST)).json();
    const entry = all?.[javaRuntimeOsKey()]?.[component]?.[0];
    if (!entry?.manifest?.url) throw new Error(
      `Java oficial Mojang (${component}) indisponivel para este sistema ` +
      `(${javaRuntimeOsKey()}). Versoes Alpha/Beta/1.16.5 precisam de Java 8: ` +
      `instala um Java 8 e indica-o em Definicoes, ou joga uma versao recente.`);
    const manifest = await (await fetch(entry.manifest.url)).json();
    const files = Object.entries(manifest.files ?? {}) as [string, any][];
    job.total = files.length;
    for (const [rel, info] of files) {
      const dest = join(destRoot, rel);
      if (info.type === "directory") mkdirSync(dest, { recursive: true });
      else if (info.type === "link") {
        try { mkdirSync(dirname(dest), { recursive: true });
          if (!existsSync(dest)) symlinkSync(info.target, dest); } catch { /* link opcional */ }
      } else if (info.type === "file" && info.downloads?.raw?.url) {
        await download(info.downloads.raw.url, dest, info.downloads.raw.sha1);
        if (info.executable) try { chmodSync(dest, 0o755); } catch { /* windows */ }
      }
      job.done++;
    }
    const java = probeJava(join(destRoot, "bin", exe));
    if (!java) throw new Error(`Java ${component} descarregado mas nao arranca`);
    job.label = `Java ${java.version} pronto (${component})`;
    return java;
  } catch (e: any) { job.error = String(e?.message ?? e); throw e; }
  finally { job.running = false; job.finished = true; }
}

/** 3.1.8 migracao das pastas isoladas antigas (game/fabric-loader-…)
 *  para a pasta unica da versao MC (game/1.16.5): copia mods/config
 *  que ainda nao existam no destino, nunca apaga nem sobrescreve. */
export function migrateLegacyIsolatedDirs(cfg: Config, versionId?: string): string[] {
  const moved: string[] = [];
  try {
    const dest = instanceGameDir(cfg, undefined, versionId);
    const mc = mcVersionOf(String(versionId ?? cfg.selectedVersion ?? ""));
    const root = join(configDir(), "game");
    if (!existsSync(root)) return moved;
    for (const name of readdirSync(root)) {
      const src = join(root, name);
      if (src === dest || mcVersionOf(name) !== mc) continue;
      for (const sub of ["mods", "config"]) {
        const sdir = join(src, sub), ddir = join(dest, sub);
        if (!existsSync(sdir)) continue;
        mkdirSync(ddir, { recursive: true });
        for (const f of readdirSync(sdir)) {
          const sf = join(sdir, f), df = join(ddir, f);
          try {
            if (!existsSync(df) && statSync(sf).isFile()) {
              copyFileSync(sf, df); moved.push(`${sub}/${f}`);
            }
          } catch { /* opcional */ }
        }
      }
    }
  } catch { /* migracao nunca bloqueia */ }
  return moved;
}

/** Java certo para a versao: major exata no sistema, senao runtime
 *  oficial Mojang do componente (SHA1). Nunca Java moderno em Alpha. */
/** 3.1.5: Java <=8 (<=1.16, Alpha/Beta) prefere o runtime oficial
 *  Mojang exato (jre-legacy) ao Java de sistema: caso real T420
 *  31 Dec 2026, Java 8 de sistema + .minecraft partilhada com outro
 *  launcher = crash 255 sem saida mesmo so com Fabric API. */
export function preferMojangJava(requiredMajor: number): boolean {
  return requiredMajor <= 8;
}
export async function ensureJava(cfg: Config, profile: any) {
  const req = requiredJava(profile);
  if (preferMojangJava(req.major)) {
    try { return await installJavaRuntime(cfg, req.component); }
    catch { /* sem rede: cai para o Java de sistema exato abaixo */ }
  }
  // So sonda o runtime Mojang da versao + Java configurado: sondar
  // todos os JVM do sistema demorava segundos (e partia testes no CI).
  const exe = process.platform === "win32" ? "java.exe" : "java";
  const exact = [join(configDir(), "runtime", req.component, "bin", exe),
    cfg.javaPath,
    process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", exe) : ""]
    .filter(Boolean).map(probeJava)
    .find((j) => j && j.major === req.major) ?? null;
  if (exact) return exact;
  try {
    return await installJavaRuntime(cfg, req.component);
  } catch (e) {
    const fallback = pickJavaFallback(
      javaCandidates(cfg).map(probeJava).filter(Boolean) as any[], req.major);
    if (fallback) return fallback;
    throw e;
  }
}

// ---------- download / install ----------

export interface Job { kind: string; label: string; done: number; total: number; error: string; finished: boolean; running: boolean }
export const job: Job = { kind: "", label: "", done: 0, total: 0, error: "", finished: false, running: false };

function sha1(buf: Buffer): string { return createHash("sha1").update(buf).digest("hex"); }

async function download(url: string, dest: string, expectedSha1?: string,
    force = false): Promise<void> {
  if (!force && existsSync(dest) && expectedSha1) {
    if (sha1(readFileSync(dest)) === expectedSha1) return;
  } else if (!force && existsSync(dest) && statSync(dest).size > 0 && !expectedSha1) return;
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`download falhou (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (expectedSha1 && sha1(buf) !== expectedSha1) throw new Error(`SHA1 não confere: ${url}`);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, buf);
}

/** 3.1.5 reparacao: verifica SHA1 (quando existe) e re-descarrega o
 *  que estiver corrompido/ausente; sem SHA1 (libs Fabric) re-descarrega
 *  sempre em modo reparacao, porque ficheiro presente mas corrompido
 *  de outro launcher nunca era substituido. Nao apaga dados do
 *  utilizador: so substitui bibliotecas oficiais pelo original. */
export async function repairFiles(
    entries: { url: string; dest: string; sha1?: string }[],
    fetchFn: typeof fetch = fetch): Promise<string[]> {
  const repaired: string[] = [];
  for (const e of entries) {
    const ok = existsSync(e.dest) && statSync(e.dest).size > 0 &&
      (!e.sha1 || sha1(readFileSync(e.dest)) === e.sha1);
    if (ok && e.sha1) continue;
    const res = await fetchFn(e.url, { signal: AbortSignal.timeout(60000) } as any);
    if (!res.ok) throw new Error(`reparacao falhou (${res.status}): ${e.url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (e.sha1 && sha1(buf) !== e.sha1) throw new Error(`SHA1 não confere: ${e.url}`);
    if (!existsSync(e.dest) || sha1(readFileSync(e.dest)) !== sha1(buf))
      repaired.push(e.dest);
    mkdirSync(dirname(e.dest), { recursive: true });
    writeFileSync(e.dest, buf);
  }
  return repaired;
}

let manifestCache: any = null;
export async function fetchManifest(): Promise<any> {
  if (manifestCache) return manifestCache;
  const res = await fetch(MANIFEST_URL, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`manifesto Mojang indisponível (${res.status})`);
  manifestCache = await res.json();
  return manifestCache;
}

export function installedProfiles(gameDir: string): { id: string; type: string; inheritsFrom?: string }[] {
  const dir = join(gameDir, "versions");
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const jsonPath = join(dir, name, `${name}.json`);
    if (!existsSync(jsonPath)) continue;
    try {
      const j = JSON.parse(readFileSync(jsonPath, "utf8"));
      out.push({ id: j.id ?? name, type: j.type ?? "custom", inheritsFrom: j.inheritsFrom });
    } catch { /* skip broken profile */ }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

function loadProfile(gameDir: string, id: string, depth = 0): any {
  if (depth > 4) throw new Error(`inheritsFrom demasiado profundo: ${id}`);
  const p = join(gameDir, "versions", id, `${id}.json`);
  if (!existsSync(p)) throw new Error(`perfil não instalado: ${id}`);
  const json = JSON.parse(readFileSync(p, "utf8"));
  if (json.inheritsFrom) return mergeProfiles(loadProfile(gameDir, json.inheritsFrom, depth + 1), json);
  return json;
}

function nativesClassifier(lib: any): string | null {
  const key = lib.natives?.[osName()];
  if (!key) return null;
  return key.replace("${arch}", process.arch === "x64" ? "64" : "32");
}

/** Assets antigos: pre-1.6 (map_to_resources) vivem em <gameDir>/resources/;
 *  1.6 legacy (virtual) em assets/virtual/legacy/. Copia dos objects
 *  verificados por SHA1. Devolve a pasta ${game_assets} ou null. */
export function materializeLegacyAssets(baseDir: string, gameDir: string, profile: any): string | null {
  const indexId = profile?.assetIndex?.id ?? profile?.assets;
  if (!indexId) return null;
  const idxPath = join(baseDir, "assets", "indexes", `${indexId}.json`);
  if (!existsSync(idxPath)) return null;
  let idx: any;
  try { idx = JSON.parse(readFileSync(idxPath, "utf8")); } catch { return null; }
  if (!idx.virtual && !idx.map_to_resources) return null;
  const destRoot = idx.map_to_resources
    ? join(gameDir, "resources")
    : join(baseDir, "assets", "virtual", String(indexId));
  for (const [rel, obj] of Object.entries(idx.objects ?? {}) as [string, any][]) {
    const hash = String(obj?.hash ?? "");
    if (!/^[0-9a-f]{40}$/.test(hash)) continue;
    const src = join(baseDir, "assets", "objects", hash.slice(0, 2), hash);
    const dest = join(destRoot, ...rel.split("/"));
    try {
      if (existsSync(dest) && statSync(dest).size === Number(obj.size)) continue;
      if (!existsSync(src)) continue;
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(src, dest);
    } catch { /* asset em falta nao bloqueia o arranque */ }
  }
  return destRoot;
}

export async function installVersion(cfg: Config, versionId: string,
    opts: { assets?: boolean } = {}): Promise<void> {
  const gameDir = cfg.gameDir;
  job.kind = "install"; job.label = `A instalar ${versionId}`; job.done = 0; job.total = 0;
  job.error = ""; job.finished = false; job.running = true;
  try {
    const manifest = await fetchManifest();
    const entry = manifest.versions.find((v: any) => v.id === versionId);
    if (!entry) throw new Error(`versão desconhecida: ${versionId}`);
    const vDir = join(gameDir, "versions", versionId);
    mkdirSync(vDir, { recursive: true });
    const vJsonPath = join(vDir, `${versionId}.json`);
    await download(entry.url, vJsonPath, entry.sha1);
    const v = JSON.parse(readFileSync(vJsonPath, "utf8"));

    const tasks: (() => Promise<void>)[] = [];
    if (v.downloads?.client) {
      tasks.push(() => download(v.downloads.client.url, join(vDir, `${versionId}.jar`), v.downloads.client.sha1));
    }
    for (const lib of v.libraries ?? []) {
      if (!rulesAllow(lib.rules)) continue;
      const art = lib.downloads?.artifact;
      if (art) tasks.push(() => download(art.url, join(gameDir, "libraries", art.path), art.sha1));
      const cls = nativesClassifier(lib);
      const nat = cls ? lib.downloads?.classifiers?.[cls] : null;
      if (nat) tasks.push(() => download(nat.url, join(gameDir, "libraries", nat.path), nat.sha1));
    }
    // assets
    let assetObjects: [string, any][] = [];
    if (v.assetIndex && opts.assets !== false) {
      const idxPath = join(gameDir, "assets", "indexes", `${v.assetIndex.id}.json`);
      await download(v.assetIndex.url, idxPath, v.assetIndex.sha1);
      const idx = JSON.parse(readFileSync(idxPath, "utf8"));
      assetObjects = Object.entries(idx.objects ?? {});
    }
    job.total = tasks.length + assetObjects.length;
    const run = async (fn: () => Promise<void>) => { await fn(); job.done++; };
    const queue = [...tasks];
    for (const [, obj] of assetObjects) {
      const hash = (obj as any).hash as string;
      queue.push(() => download(
        `https://resources.download.minecraft.net/${hash.slice(0, 2)}/${hash}`,
        join(gameDir, "assets", "objects", hash.slice(0, 2), hash), hash));
    }
    // modest parallelism
    const workers = Array.from({ length: 8 }, async () => {
      while (queue.length) { const fn = queue.shift()!; await run(fn); }
    });
    await Promise.all(workers);
    materializeLegacyAssets(gameDir, gameDir, v); // Alpha/Beta/1.6 resources
    job.label = `${versionId} instalado`;
  } catch (e: any) {
    job.error = String(e?.message ?? e);
    throw e;
  } finally {
    job.running = false; job.finished = true;
  }
}

export async function installFabric(cfg: Config, mcVersionIn: string, exactLoader?: string): Promise<string> {
  // 3.1.8: aceitar id de perfil (fabric-loader-0.20.1-1.16.5) — a
  // versao do Minecraft e a ultima, nao a do loader (0.20.1).
  const mcVersion = mcVersionOf(mcVersionIn);
  if (!supportsFabric(mcVersion)) throw new Error(
    `Fabric oficial nao existe para ${mcVersion} (so a partir da 1.14). ` +
    `Alpha/Beta/versoes antigas arrancam vanilla limpo, sem mods Fabric.`);
  job.kind = "fabric"; job.label = `A instalar Fabric para ${mcVersion}`;
  job.done = 0; job.total = 2; job.error = ""; job.finished = false; job.running = true;
  try {
    // ensure vanilla base exists (Fabric profile inherits from it)
    if (!existsSync(join(cfg.gameDir, "versions", mcVersion, `${mcVersion}.json`))) {
      await installVersion(cfg, mcVersion, { assets: false });
      job.kind = "fabric"; job.running = true; job.finished = false;
    }
    const loadersRes = await fetch(`${FABRIC_META}/versions/loader/${mcVersion}`);
    if (!loadersRes.ok) throw new Error("Fabric não disponível para esta versão");
    const loaders = await loadersRes.json();
    const loader = exactLoader
      ? loaders.find((l: any) => l.loader?.version === exactLoader)
      : loaders.find((l: any) => l.loader?.stable) ?? loaders[0];
    if (!loader) throw new Error(exactLoader
      ? `Fabric Loader ${exactLoader} nao disponivel para ${mcVersion}`
      : "nenhum Fabric Loader encontrado");
    const loaderVersion = loader.loader.version;
    const profileId = `fabric-loader-${loaderVersion}-${mcVersion}`;
    const profRes = await fetch(`${FABRIC_META}/versions/loader/${mcVersion}/${loaderVersion}/profile/json`);
    if (!profRes.ok) throw new Error(`perfil Fabric indisponível (${profRes.status})`);
    const profile = await profRes.json();
    const dir = join(cfg.gameDir, "versions", profileId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${profileId}.json`), JSON.stringify(profile, null, 2));
    // download Fabric libraries (maven.fabricmc.net etc.)
    job.total = (profile.libraries?.length ?? 0) + 1; job.done = 1;
    for (const lib of profile.libraries ?? []) {
      if (!lib.url || !lib.name) continue;
      const rel = mavenPath(lib.name);
      const url = `${lib.url.replace(/\/?$/, "/")}${rel.split("\\").join("/")}`;
      await download(url, join(cfg.gameDir, "libraries", rel), undefined, true);
      job.done++;
    }
    job.label = `Fabric ${loaderVersion} instalado (${profileId})`;
    return profileId;
  } catch (e: any) {
    job.error = String(e?.message ?? e);
    throw e;
  } finally {
    job.running = false; job.finished = true;
  }
}



export const QUILT_META = "https://meta.quiltmc.org/v3";
export async function installQuilt(cfg: Config, mcVersion: string, exactLoader?: string): Promise<string> {
  if (!existsSync(join(cfg.gameDir, "versions", mcVersion, `${mcVersion}.json`)))
    await installVersion(cfg, mcVersion);
  const loadersRes = await fetch(`${QUILT_META}/versions/loader/${mcVersion}`);
  if (!loadersRes.ok) throw new Error("Quilt nao disponivel para esta versao");
  const loaders = await loadersRes.json();
  const loader = exactLoader
    ? loaders.find((l: any) => l.loader?.version === exactLoader)
    : loaders[0];
  if (!loader) throw new Error(`Quilt Loader ${exactLoader ?? ""} nao disponivel para ${mcVersion}`);
  const loaderVersion = loader.loader.version;
  const profileId = `quilt-loader-${loaderVersion}-${mcVersion}`;
  const profRes = await fetch(`${QUILT_META}/versions/loader/${mcVersion}/${loaderVersion}/profile/json`);
  if (!profRes.ok) throw new Error(`perfil Quilt indisponivel (${profRes.status})`);
  const profile = await profRes.json();
  const dir = join(cfg.gameDir, "versions", profileId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${profileId}.json`), JSON.stringify(profile, null, 2));
  for (const lib of profile.libraries ?? []) {
    if (!lib.url || !lib.name) continue;
    const rel = mavenPath(lib.name);
    await download(`${lib.url.replace(/\/?$/, "/")}${rel.split("\\").join("/")}`,
      join(cfg.gameDir, "libraries", rel));
  }
  return profileId;
}

/** Official Forge/NeoForge installer URL (pure, testable). */
export function forgeInstallerUrl(loader: string, mcVersion: string, loaderVersion: string): string {
  if (loader === "neoforge")
    return `https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/neoforge-${loaderVersion}-installer.jar`;
  return `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${loaderVersion}/forge-${mcVersion}-${loaderVersion}-installer.jar`;
}

export async function installForgeLike(cfg: Config, loader: string,
    mcVersion: string, loaderVersion: string): Promise<string> {
  // Reuse an already-installed matching profile when present.
  const existing = installedProfiles(cfg.gameDir).find((pr) =>
    pr.id.toLowerCase().includes(loader) && pr.id.includes(loaderVersion));
  if (existing) return existing.id;
  if (!existsSync(join(cfg.gameDir, "versions", mcVersion, `${mcVersion}.json`)))
    await installVersion(cfg, mcVersion);
  const java = await ensureJava(cfg, loadProfile(cfg.gameDir, mcVersion));
  const installer = join(configDir(), "cache", `${loader}-${mcVersion}-${loaderVersion}-installer.jar`);
  await download(forgeInstallerUrl(loader, mcVersion, loaderVersion), installer);
  mkdirSync(cfg.gameDir, { recursive: true });
  const profilesPath = join(cfg.gameDir, "launcher_profiles.json");
  if (!existsSync(profilesPath))
    writeFileSync(profilesPath, JSON.stringify({ profiles: {}, settings: {}, version: 3 }, null, 2));
  const r = spawnSync(java.path, ["-jar", installer, "--installClient", cfg.gameDir],
    { encoding: "utf8", timeout: 900000, windowsHide: true });
  const created = installedProfiles(cfg.gameDir).find((pr) =>
    pr.id.toLowerCase().includes(loader) && pr.id.includes(loaderVersion))
    ?? installedProfiles(cfg.gameDir).find((pr) =>
      pr.id.toLowerCase().includes(loader) && pr.id.includes(mcVersion));
  if (!created) throw new Error(
    `instalador oficial ${loader} nao criou perfil (codigo ${r.status}). ` +
    String(r.stderr || r.stdout || "").slice(-400));
  return created.id;
}

// ---------- servidores (estado + entrada direta) ----------
// Original C_A code. Server status is read through the public Minecraft
// server-list protocol (via the public mcsrvstat.us API, cached ~5 min).
// This never logs in to, clicks, or automates any hosting panel: starting
// an Aternos server automatically is only possible through Aternos' own
// official Dawn Launcher (link in the UI), per their terms.

export const DAWN_URL = "https://dawn.gg/aternos";
export const ATERNOS_PANEL_URL = "https://aternos.org/server/";
export const DAWN_HELP_URL = "https://support.aternos.org/en/1053-start-your-server-automatically-with-dawn-launcher";

/** Parse "host" or "host:port". Returns null for anything unsafe/invalid. */
export function parseServerAddress(raw: string): { host: string; port: number; display: string } | null {
  const text = String(raw ?? "").trim().toLowerCase();
  const m = text.match(/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)(?::(\d{1,5}))?$/);
  if (!m) return null;
  const port = m[2] ? Number(m[2]) : 25565;
  if (port < 1 || port > 65535) return null;
  return { host: m[1], port, display: port === 25565 ? m[1] : `${m[1]}:${port}` };
}

/** True for an Aternos-hosted address added to the server list. */
export function isAternosAddress(address: string): boolean {
  const parsed = parseServerAddress(address);
  return !!parsed && parsed.host.endsWith(".aternos.me");
}

/**
 * When an Aternos server is detected, the launcher asks before doing
 * anything. It can NEVER start it directly (that would automate the
 * Aternos panel, against their terms): the honest options are the
 * official Dawn Launcher, or the official Aternos panel opened
 * externally in the browser, clearly labelled and unaltered.
 */
export function aternosStartPrompt(address: string) {
  if (!isAternosAddress(address)) return null;
  return {
    address: parseServerAddress(address)!.display,
    question: "Detetei um servidor da Aternos. Queres que eu o inicie?",
    canStartDirectly: false,
    explanation: "Não posso iniciar diretamente um servidor da Aternos: " +
      "automatizar o painel deles viola os termos e pode banir a conta/mundo. " +
      "Posso abrir o Dawn oficial (inicia ao entrar) ou o painel oficial da " +
      "Aternos no navegador externo, sem alterações nem disfarce.",
    options: [
      { id: "dawn", label: "🌅 Abrir Dawn oficial", url: DAWN_URL },
      { id: "aternos", label: "🌐 Abrir painel oficial da Aternos", url: ATERNOS_PANEL_URL },
      { id: "later", label: "Agora não", url: null },
    ],
  };
}

/**
 * Direct-join arguments for the game client.
 * Minecraft >= 1.20: --quickPlayMultiplayer "host:port"
 * Older versions:    --server host --port port
 * (Fabric/Forge profile ids embed the game version, e.g. ...-1.21.4.)
 */
/** 3.1.8: 1.16.4/1.16.5 + conta offline = botoes Multiplayer/Realms
 *  cinzentos DENTRO do jogo. Causa provada no log (31 Dec 2026):
 *  authlib 2.1.28 checkPrivileges() pergunta a api.minecraftservices
 *  com o token; sem token Microsoft valido falha e o jogo desativa o
 *  multiplayer (controlos parentais). Nao e arg errado (userType
 *  legacy/token 0/uuid offline sao os certos) e nao se finge
 *  autenticacao: em versoes recentes o mesmo lancamento offline tem
 *  multiplayer (a falha nao bloqueia), e LAN/e4mc funcionam sempre.
 *  Rotas legitimas: launcher oficial com conta Microsoft, ou versao
 *  fora de 1.16.4/1.16.5 para servidores offline da mesma versao. */
export function offlineMultiplayerNote(mcVersion: string): string | null {
  const mc = mcVersionOf(mcVersion);
  if (mc !== "1.16.4" && mc !== "1.16.5") return null;
  return `Minecraft ${mc} com conta offline: o botao Multiplayer dentro ` +
    `do jogo fica cinzento (verificacao de privilegios da Mojang sem ` +
    `token Microsoft). Nao e erro teu nem do Launcher. Singleplayer, ` +
    `LAN e alojar com e4mc funcionam. Para servidores: usa o launcher ` +
    `oficial com a tua conta Microsoft, ou uma versao fora da ` +
    `1.16.4/1.16.5 num servidor offline da mesma versao. Servidores ` +
    `online-mode exigem sempre conta Microsoft oficial.`;
}

export function joinServerArgs(versionId: string, address: string): string[] {
  const parsed = parseServerAddress(address);
  if (!parsed) throw new Error(`endereço de servidor inválido: ${address}`);
  if (isAlphaBetaId(versionId) || isLegacyMc(mcVersionOf(versionId)))
    throw new Error("Entrada direta num servidor nao existe em Alpha/Beta/versoes antigas: " +
      "abre o jogo e usa Multijogador la dentro (servidor tem de ser da mesma versao).");
  const vm = String(versionId).match(/1\.(\d+)(?:\.(\d+))?/);
  const minor = vm ? Number(vm[1]) : 99;
  if (minor >= 20) return ["--quickPlayMultiplayer", `${parsed.host}:${parsed.port}`];
  return ["--server", parsed.host, "--port", String(parsed.port)];
}

export interface ServerStatus {
  address: string; online: boolean; playersOnline: number | null;
  playersMax: number | null; playerNames: string[]; version: string;
  motd: string; note: string;
}

/** Normalize a mcsrvstat.us v3 payload (pure, unit-tested). */
export function normalizeServerStatus(address: string, data: any): ServerStatus {
  const parsed = parseServerAddress(address);
  const display = parsed ? parsed.display : String(address);
  let online = data?.online === true;
  const motdRaw = data?.motd?.clean ?? data?.motd?.raw ?? [];
  const motd = (Array.isArray(motdRaw) ? motdRaw.join(" ") : String(motdRaw ?? ""))
    .replace(/§[0-9a-fk-or]/gi, "").trim().slice(0, 160);
  const names = Array.isArray(data?.players?.list)
    ? data.players.list.map((p: any) => String(p?.name ?? p ?? "")).filter(Boolean).slice(0, 32) : [];
  // Aternos answers with an "offline" placeholder server when stopped:
  // that is NOT the real server online.
  if (online && (/offline/i.test(String(data?.version ?? "")) ||
      /this server is offline|server is offline|servidor.*offline/i.test(motd))) {
    online = false;
  }
  let note = "Estado lido pelo protocolo público do Minecraft (cache de ~5 min).";
  if (!online && display.endsWith(".aternos.me")) {
    note = "Offline ou a arrancar. Para iniciar automaticamente usa o Dawn Launcher oficial da Aternos; o C_A Launcher não automatiza o painel da Aternos.";
  } else if (online && /aternos/i.test(motd) && /offline|starting|queue|fila/i.test(motd)) {
    note = "A Aternos respondeu, mas o servidor pode ainda estar a arrancar/na fila — confirma no Dawn/painel oficial.";
  }
  return {
    address: display, online,
    playersOnline: typeof data?.players?.online === "number" ? data.players.online : null,
    playersMax: typeof data?.players?.max === "number" ? data.players.max : null,
    playerNames: names,
    version: String(data?.version ?? "").slice(0, 64),
    motd, note,
  };
}

export async function fetchServerStatus(address: string): Promise<ServerStatus> {
  const parsed = parseServerAddress(address);
  if (!parsed) throw new Error(`endereço de servidor inválido: ${address}`);
  const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(parsed.display)}`, {
    headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` },
  });
  if (!res.ok) throw new Error(`estado do servidor indisponível (${res.status})`);
  return normalizeServerStatus(parsed.display, await res.json());
}


// ---------- launch ----------

export function buildLaunchCommand(cfg: Config, versionId: string, accountName: string, instanceName?: string, serverAddress?: string) {
  const gameDir = instanceGameDir(cfg, instanceName, versionId);
  const baseDir = cfg.gameDir; // versions/libraries/assets live in the main dir
  const profile = loadProfile(baseDir, versionId);
  const nativesDir = join(baseDir, "versions", versionId, "natives");
  mkdirSync(nativesDir, { recursive: true });
  mkdirSync(gameDir, { recursive: true });
  prepareIsolatedGameDir(baseDir, gameDir);

  const classpath: string[] = [];
  for (const lib of profile.libraries ?? []) {
    if (!rulesAllow(lib.rules)) continue;
    const art = lib.downloads?.artifact;
    const rel = art?.path ?? (lib.name ? mavenPath(lib.name) : null);
    if (rel) {
      const p = join(baseDir, "libraries", rel);
      if (existsSync(p)) classpath.push(p);
    }
    // extract natives
    const cls = nativesClassifier(lib);
    const nat = cls ? lib.downloads?.classifiers?.[cls] : null;
    if (nat) {
      const jarPath = join(baseDir, "libraries", nat.path);
      if (existsSync(jarPath)) {
        for (const entry of unzipEntries(readFileSync(jarPath))) {
          if (entry.name.startsWith("META-INF/")) continue;
          const dest = join(nativesDir, entry.name.split("/").pop()!);
          // 3.1.5: re-extrai sempre — native antigo/corrompido de
          // outro launcher ficava para sempre e matava o arranque.
          try { writeFileSync(dest, entry.data); } catch { /* em uso */ }
        }
      }
    }
  }
  const clientJar = join(baseDir, "versions", profile.jar ?? versionId, `${profile.jar ?? versionId}.jar`);
  const parentJar = profile.inheritsFrom
    ? join(baseDir, "versions", profile.inheritsFrom, `${profile.inheritsFrom}.jar`) : clientJar;
  classpath.push(existsSync(clientJar) ? clientJar : parentJar);

  const vars: Record<string, string> = {
    auth_player_name: accountName,
    version_name: versionId,
    game_directory: gameDir,
    assets_root: join(baseDir, "assets"),
    game_assets: materializeLegacyAssets(baseDir, gameDir, profile) ?? join(baseDir, "assets"),
    user_properties: "{}",
    assets_index_name: profile.assetIndex?.id ?? profile.assets ?? "legacy",
    auth_uuid: offlineUuid(accountName),
    auth_access_token: "0",
    auth_session: "0",
    clientid: "",
    auth_xuid: "",
    user_type: "legacy",
    version_type: profile.type ?? "release",
    natives_directory: nativesDir,
    launcher_name: "C_A-Launcher",
    launcher_version: VERSION,
    classpath: classpath.join(delimiter),
    resolution_width: String(cfg.width),
    resolution_height: String(cfg.height),
    library_directory: join(baseDir, "libraries"),
    classpath_separator: delimiter,
  };

  const jvmFromProfile = expandArgs(flattenArgs(profile.arguments?.jvm), vars)
    .filter((a) => !a.startsWith("-Xms") && !a.startsWith("-Xmx"));
  const extraJvm = cfg.jvmArgs.split(/\s+/).filter(Boolean);
  const jvmArgs = [
    `-Xms${Math.min(1024, cfg.ramMb)}M`, `-Xmx${cfg.ramMb}M`,
    ...performanceFlags(cfg.performance),
    ...extraJvm,
    ...jvmFromProfile,
  ];
  if (!jvmArgs.some((a) => a.startsWith("-Djava.library.path"))) {
    jvmArgs.push(`-Djava.library.path=${nativesDir}`);
  }
  if (!jvmArgs.includes("-cp") && !jvmArgs.includes("-classpath")) {
    jvmArgs.push("-cp", vars.classpath);
  }

  let gameArgs: string[];
  if (profile.arguments?.game) {
    gameArgs = expandArgs(flattenArgs(profile.arguments.game), vars);
  } else if (profile.minecraftArguments) {
    gameArgs = expandArgs(profile.minecraftArguments.split(/\s+/), vars);
  } else gameArgs = [];
  // Alpha/Beta nao conhecem --width/--height (launchwrapper rebenta).
  if (!gameArgs.includes("--width") && !isLegacyMc(mcVersionOf(versionId)))
    gameArgs.push("--width", String(cfg.width), "--height", String(cfg.height));
  if (serverAddress) gameArgs.push(...joinServerArgs(versionId, serverAddress));

  return { jvmArgs, mainClass: profile.mainClass as string, gameArgs, gameDir, vars };
}


// ---------- compatibilidade de mods (Fabric) ----------
// Um jar de outra versao (ex.: HUD 1.21) na pasta mods/ rebenta o arranque
// em 26.3 com "Incompatible mods found". Antes de jogar, jars incompativeis
// com a versao/Java alvo sao desativados (.disabled, reversivel) e os que
// voltam a ser compativeis sao reativados.
export function compareVersions(a: string, b: string): number {
  const pa = String(a).replace(/-.*$/, "").split(".").map((x) => parseInt(x) || 0);
  const pb = String(b).replace(/-.*$/, "").split(".").map((x) => parseInt(x) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

/** Intervalo Fabric: "*", "1.21.4", "~1.21.4", ">=1.21.4 <1.22-", ">=25", listas = OU. */
export function versionRangeAllows(range: any, version: string): boolean {
  if (range == null) return true;
  if (Array.isArray(range)) return range.some((r) => versionRangeAllows(r, version));
  const text = String(range).trim();
  if (!text || text === "*") return true;
  return text.split(/\s+/).every((part) => {
    const m = part.match(/^(>=|<=|>|<|~|\^|=)?(.+)$/);
    if (!m) return true;
    const op = m[1] ?? "=", want = m[2].replace(/-$/, "");
    // Wildcards Fabric: "26.4.x" / "1.21.*" = qualquer patch dessa serie.
    // Sem isto, o Sodium (minecraft "26.4.x") era desativado em 26.4.1 e os
    // mods que dependem dele (Iris, Sodium Extra...) rebentavam o arranque.
    if (/(^|\.)[xX*]$/.test(want)) {
      const base = want.split(".").slice(0, -1).join(".");
      const inSeries = version === base || version.startsWith(base + ".");
      if (op === "=" || op === "~" || op === "^") return inSeries;
      const cmpW = compareVersions(version, base);
      if (op === ">=") return cmpW >= 0;
      if (op === "<=") return inSeries || cmpW < 0;
      if (op === ">") return cmpW > 0 && !inSeries;
      if (op === "<") return cmpW < 0;
      return inSeries;
    }
    const cmp = compareVersions(version, want);
    if (op === ">=") return cmp >= 0;
    if (op === "<=") return cmp <= 0;
    if (op === ">") return cmp > 0;
    if (op === "<") return cmp < 0;
    if (op === "~" || op === "^") {
      const base = want.split(".").slice(0, 2).join(".");
      return cmp >= 0 && compareVersions(version, base) >= 0 &&
        version.split(".").slice(0, 2).join(".") === base;
    }
    return cmp === 0;
  });
}

export function fabricModCompatible(modJson: any, mcVersion: string, javaMajor: number): boolean {
  const dep = modJson?.depends ?? {};
  if (dep.minecraft != null && !versionRangeAllows(dep.minecraft, mcVersion)) return false;
  if (dep.java != null && !versionRangeAllows(dep.java, String(javaMajor))) return false;
  return true;
}

// 3.0.1: crash class_2561 (foto/log do Miguel, 26.4.1). Mods da era
// Yarn/intermediary (ex.: placeholder-api 2.5.2+1.21.3) declaram
// minecraft ">=1.21" e passavam na quarentena, mas as classes chamam
// net/minecraft/class_2561 (Text intermediary), que nao existe no
// Minecraft 26.x (nomes Mojang, sem intermediary): ClassNotFoundException
// no entrypoint, janela nunca abre. Se o alvo e 26+ e o mod nao declara
// essa era, jar com referencias class_#### e incompativel.
export function jarUsesIntermediaryNames(jarPath: string): boolean {
  try {
    for (const e of unzipEntries(readFileSync(jarPath))) {
      if (!/\.(class|json)$/.test(e.name)) continue;
      if (e.data.includes("net/minecraft/class_")) return true;
    }
  } catch { /* jar ilegivel: nao mexer */ }
  return false;
}

export function modJarCompatible(jarPath: string, modJson: any,
    mcVersion: string, javaMajor: number): boolean {
  if (!fabricModCompatible(modJson, mcVersion, javaMajor)) return false;
  const major = parseInt(String(mcVersion).split(".")[0]) || 0;
  if (major >= 26) {
    const declared = JSON.stringify(modJson?.depends?.minecraft ?? "");
    if (!declared.includes(String(major)) && jarUsesIntermediaryNames(jarPath))
      return false;
  }
  return true;
}

export function readFabricModJson(jarPath: string): any | null {
  try {
    const entry = unzipEntries(readFileSync(jarPath))
      .find((e) => e.name === "fabric.mod.json");
    return entry ? JSON.parse(entry.data.toString("utf8")) : null;
  } catch { return null; }
}

/** Desativa jars incompativeis e reativa os compativeis. Devolve o que mudou.
 *  3.0.1: tambem deduplica o mesmo mod id ativo duas vezes (log do Miguel:
 *  cloth-config 26.3+26.4, dynamic-fps 26.3+26.4, krypton 0.3.2+0.3.3,
 *  moreculling 26.3+26.4 ao mesmo tempo, porque trocar de versao reativava
 *  o jar antigo sem desligar o novo). Fica o jar da serie alvo / mais novo;
 *  os outros vao para .disabled (reversivel, voltam ao trocar de versao). */
export function quarantineIncompatibleMods(modsDir: string, mcVersion: string, javaMajor: number) {
  const disabled: string[] = [], enabled: string[] = [], duplicates: string[] = [];
  if (!existsSync(modsDir)) return { disabled, enabled, duplicates };
  // ids ja ativos e compativeis: nao reativar duplicado desativado deles
  const activeIds = new Set<string>();
  for (const file of readdirSync(modsDir)) {
    if (!file.endsWith(".jar")) continue;
    const j = readFabricModJson(join(modsDir, file));
    if (j?.id && modJarCompatible(join(modsDir, file), j, mcVersion, javaMajor))
      activeIds.add(String(j.id));
  }
  for (const file of readdirSync(modsDir)) {
    const isJar = file.endsWith(".jar"), isOff = file.endsWith(".jar.disabled");
    if (!isJar && !isOff) continue;
    const modJson = readFabricModJson(join(modsDir, file));
    if (!modJson) continue; // sem fabric.mod.json legivel: nao mexer
    const autoOff = readAutoDisabled(modsDir)
      .some((r: any) => r.file === file.replace(/\.disabled$/, "") && r.mc === mcVersion);
    // 3.1.8: registo de quarentena antiga NAO volta a desativar um jar
    // que esta ATIVO — se esta .jar outra vez, foi o utilizador que o
    // reativou (lista de mods ou explorador) e a escolha dele vence.
    // O registo so impede a reativacao automatica de jars .disabled.
    if (isJar && autoOff) clearAutoDisabled(modsDir, file);
    const ok = !(autoOff && isOff) &&
      modJarCompatible(join(modsDir, file), modJson, mcVersion, javaMajor);
    try {
      if (isJar && !ok) { renameSync(join(modsDir, file), join(modsDir, `${file}.disabled`)); disabled.push(file); }
      else if (isOff && ok && !(modJson.id && activeIds.has(String(modJson.id)))) { renameSync(join(modsDir, file), join(modsDir, file.replace(/\.disabled$/, ""))); enabled.push(file); if (modJson.id) activeIds.add(String(modJson.id)); }
    } catch { /* ficheiro em uso: Fabric avisa, nao bloquear o arranque */ }
  }
  // Deduplicar: um so jar ativo por mod id.
  const series = String(mcVersion).split(".").slice(0, 2).join(".");
  const byId = new Map<string, { file: string; json: any }[]>();
  for (const file of readdirSync(modsDir)) {
    if (!file.endsWith(".jar")) continue;
    const json = readFabricModJson(join(modsDir, file));
    if (!json?.id) continue;
    const list = byId.get(String(json.id)) ?? [];
    list.push({ file, json }); byId.set(String(json.id), list);
  }
  const score = (file: string, json: any) => {
    let n = 0;
    const hay = `${file} ${json.version ?? ""}`;
    if (hay.includes(mcVersion)) n += 200;
    else if (hay.includes(series)) n += 100;
    if (JSON.stringify(json.depends?.minecraft ?? "").includes(series)) n += 50;
    return n;
  };
  for (const list of byId.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => score(b.file, b.json) - score(a.file, a.json) ||
      compareVersions(String(b.json.version ?? "0"), String(a.json.version ?? "0")));
    for (const { file } of list.slice(1)) {
      try {
        renameSync(join(modsDir, file), join(modsDir, `${file}.disabled`));
        disabled.push(file); duplicates.push(file);
      } catch { /* em uso */ }
    }
  }
  return { disabled, enabled, duplicates };
}


// Dependencias em falta (2.2.7): se mods ativos dependem de um id que nao
// esta ativo (ex.: Sodium desativado/apagado e Iris/Sodium Extra a pedir
// sodium >=0.9.4), o Fabric mostra "Incompatible mods found" e nao abre.
// Antes de jogar: reativa jar compativel desativado, senao descarrega do
// Modrinth; se mesmo assim faltar (sem rede), desativa os dependentes
// (reversivel) para o jogo abrir na mesma em vez de ficar pendurado.
const DEP_IGNORE = new Set(["minecraft", "java", "fabricloader",
  "quilt_loader", "quilted_fabric_api", "fabric-api-base"]);
export function modrinthSlugForDep(id: string): string {
  if (id === "fabric" || /^fabric-.*-api-v\d+$/.test(id) ||
      id.startsWith("fabric-")) return "fabric-api";
  if (id === "cloth-config2") return "cloth-config";
  return id;
}
function providedModIds(jarPath: string, depth = 0): Map<string, string> {
  const out = new Map<string, string>();
  try {
    const entries = unzipEntries(readFileSync(jarPath));
    const main = entries.find((e) => e.name === "fabric.mod.json");
    if (main) {
      const j = JSON.parse(main.data.toString("utf8"));
      if (j.id) out.set(String(j.id), String(j.version ?? ""));
      for (const p of j.provides ?? []) out.set(String(p), String(j.version ?? ""));
    }
    if (depth < 2) for (const e of entries)
      if (/^META-INF\/jars\/.*\.jar$/.test(e.name)) {
        try {
          const inner = unzipEntries(e.data)
            .find((x) => x.name === "fabric.mod.json");
          if (inner) {
            const j = JSON.parse(inner.data.toString("utf8"));
            if (j.id) out.set(String(j.id), String(j.version ?? ""));
            for (const p of j.provides ?? []) out.set(String(p), String(j.version ?? ""));
          }
        } catch { /* jar interno ilegivel: ignorar */ }
      }
  } catch { /* jar ilegivel: nao mexer */ }
  return out;
}
export async function ensureModDependencies(modsDir: string, mcVersion: string,
    javaMajor: number, opts: {
      resolveDep?: (slug: string, mc: string) => Promise<any>;
      fetchFile?: (url: string, dest: string, sha1?: string) => Promise<void>;
    } = {}) {
  const installed: string[] = [], reactivated: string[] = [],
    disabledDependents: string[] = [];
  if (!existsSync(modsDir)) return { installed, reactivated, disabledDependents, missing: [] as string[] };
  const scan = () => {
    const provided = new Map<string, string>();
    const active: { file: string; json: any }[] = [];
    for (const file of readdirSync(modsDir)) {
      if (!file.endsWith(".jar")) continue;
      for (const [id, v] of providedModIds(join(modsDir, file))) provided.set(id, v);
      const json = readFabricModJson(join(modsDir, file));
      if (json) active.push({ file, json });
    }
    const missing = new Map<string, any>();
    for (const { json } of active)
      for (const [id, range] of Object.entries(json.depends ?? {})) {
        if (DEP_IGNORE.has(id)) continue;
        const have = provided.get(id);
        if (have === undefined || (have && !versionRangeAllows(range, have)))
          missing.set(id, range);
      }
    return { provided, active, missing };
  };
  for (let round = 0; round < 3; round++) {
    const { missing } = scan();
    if (!missing.size) break;
    let progressed = false;
    for (const id of missing.keys()) {
      // 1) jar desativado compativel que fornece o id: reativar
      let done = false;
      for (const file of readdirSync(modsDir)) {
        if (!file.endsWith(".jar.disabled")) continue;
        const json = readFabricModJson(join(modsDir, file));
        if (!json || !modJarCompatible(join(modsDir, file), json, mcVersion, javaMajor)) continue;
        if (!providedModIds(join(modsDir, file)).has(id)) continue;
        try {
          renameSync(join(modsDir, file), join(modsDir, file.replace(/\.disabled$/, "")));
          clearAutoDisabled(modsDir, file);
          reactivated.push(file); done = true; progressed = true;
        } catch { /* em uso */ }
        break;
      }
      if (done) continue;
      // 2) descarregar do Modrinth (slug = id na maioria dos mods)
      try {
        const slug = modrinthSlugForDep(id);
        const file = opts.resolveDep ? await opts.resolveDep(slug, mcVersion)
          : await resolvePerfMod(slug, mcVersion);
        if (!file) continue;
        const fetchFile = opts.fetchFile ??
          ((url: string, d: string, sha1?: string) => download(url, d, sha1));
        await fetchFile(file.url, join(modsDir, file.filename), file.sha1);
        installed.push(file.filename); progressed = true;
      } catch { /* sem rede/sem versao: tratado abaixo */ }
    }
    if (!progressed) break;
  }
  // 3) continua em falta: desativar dependentes p/ o jogo abrir
  const { active, missing } = scan();
  if (missing.size) for (const { file, json } of active) {
    const needs = Object.keys(json.depends ?? {}).some((id) => missing.has(id));
    if (!needs) continue;
    try {
      renameSync(join(modsDir, file), join(modsDir, `${file}.disabled`));
      disabledDependents.push(file);
    } catch { /* em uso */ }
  }
  return { installed, reactivated, disabledDependents, missing: [...missing.keys()] };
}

// HUD Cao_Atrevido multi-versao: um jar por versao do Minecraft, compilado
// pela matrix do workflow (mods/cao-atrevido-hud/hud-matrix-workflow.txt) e
// publicado na Release hud-v1.7.0. Os jars 26.3/26.4 vao embutidos no
// Launcher (3.0.8, HUD 1.6: comando /stopandexit desliga o servidor e
// fecha o Minecraft; 1.5: F8 modo, F9 copiar XYZ, bussola, velocidade,
// relogio+dimensao, sessao, durabilidade, CPS LMB/RMB, keystrokes com
// moldura+ESPACO, vida baixa); os outros descarregam da Release oficial,
// com fallback para hud-v1.4.0 enquanto o workflow 1.6.0 nao for colado
// (a matrix antiga recompila os jars 1.4.0 ja com as cenas novas).
// Sem build para a versao, o datapack HUD funciona em qualquer versao.
export const CA_HUD_VERSION = "1.7.0";
export const CA_HUD_RELEASE =
  "https://github.com/JeronymusAnonymus/C_A-Launcher/releases/download/hud-v1.7.0";
export const CA_HUD_RELEASE_FALLBACK =
  "https://github.com/JeronymusAnonymus/C_A-Launcher/releases/download/hud-v1.4.0";
export const CA_HUD_BUILDS = [
  { mc: "1.20.1", range: ">=1.20 <1.20.2" },
  { mc: "1.20.6", range: ">=1.20.5 <1.21-" },
  { mc: "1.21.1", range: ">=1.21 <1.21.2" },
  { mc: "1.21.4", range: ">=1.21.2 <1.21.5", embedded: true },
  { mc: "1.21.8", range: ">=1.21.5 <1.21.9" },
  { mc: "1.21.10", range: ">=1.21.9 <1.21.11" },
  { mc: "1.21.11", range: ">=1.21.11 <1.22-" },
  { mc: "26.3", range: "~26.3", embedded: true },
  { mc: "26.4", range: "~26.4", embedded: true },
] as const;
export function caHudBuildFor(mcVersion: string) {
  return CA_HUD_BUILDS.find((b) => versionRangeAllows(b.range, mcVersion)) ?? null;
}
export const CA_HUD_MC_RANGE = CA_HUD_BUILDS.map((b) => b.range).join(" || ");
export function caHudCompatible(mcVersion: string): boolean {
  return caHudBuildFor(mcVersion) !== null;
}
export function caHudJarName(mc: string): string {
  return `cao-atrevido-hud-${CA_HUD_VERSION}+mc${mc}.jar`;
}

/**
 * HUD Cao_Atrevido OPCIONAL (2.2.11, pedido do Miguel: "Tira o
 * obrigatorio" — suspeita de que o HUD impedia o Minecraft de abrir).
 * Ja NAO entra sozinho ao jogar nem se reativa: so instala quando o
 * utilizador pede (Mods / --install-ca-hud) e da para desligar em Mods.
 * Esta funcao e esse caminho manual: garante o jar certo da versao no
 * mods/ do perfil, remove jars HUD de outras versoes, descarrega da
 * Release se faltar e garante a Fabric API.
 * So Fabric/Quilt carregam mods Fabric: vanilla/Forge/NeoForge nao podem
 * correr o HUD (skipped honesto).
 */
export async function ensureCaHud(cfg: Config, opts: {
    mc: string; gameDir?: string; loader?: string;
    fetchFile?: (url: string, dest: string) => Promise<void>;
  }) {
  const mc = opts.mc;
  const build = caHudBuildFor(mc);
  if (!build) return { ok: false, skipped: "sem-build", mc,
    note: `Sem jar HUD para Minecraft ${mc}.` };
  const loader = String(opts.loader ?? "").toLowerCase();
  if (loader && loader !== "fabric" && loader !== "quilt")
    return { ok: false, skipped: "loader", mc, loader,
      note: `HUD e mod Fabric: perfil ${loader} nao o consegue carregar.` };
  const modsDir = join(opts.gameDir ?? instanceGameDir(cfg), "mods");
  mkdirSync(modsDir, { recursive: true });
  const embeddedB64 = build.mc === "26.3" ? CA_HUD_263_JAR_B64
    : build.mc === "26.4" ? CA_HUD_264_JAR_B64
    : ("embedded" in build && build.embedded) ? CA_HUD_JAR_B64 : null;
  const file = build.mc === "26.3" ? CA_HUD_263_JAR_NAME
    : build.mc === "26.4" ? CA_HUD_264_JAR_NAME
    : caHudJarName(build.mc);
  const dest = join(modsDir, file);
  try {
    // 3.0.5: instalar em Mods ATUALIZA o jar (antes, jar existente ficava
    // para sempre e as cenas novas do HUD nunca chegavam a quem ja o tinha).
    let source = "ja-estava";
    const wasDisabled = existsSync(`${dest}.disabled`);
    if (build.mc === "26.3" || build.mc === "26.4") {
      writeFileSync(dest, Buffer.from(embeddedB64!, "base64"));
      source = wasDisabled ? "reativado" : "embutido";
      if (wasDisabled) rmSync(`${dest}.disabled`, { force: true });
    } else {
      const fetchFile = opts.fetchFile ?? ((url: string, d: string) => download(url, d));
      try {
        await fetchFile(`${CA_HUD_RELEASE}/${file}`, dest);
        source = "release";
      } catch {
        try {
          // workflow 1.6.0 ainda nao colado: a matrix antiga publica os
          // jars novos com nome 1.4.0 na Release hud-v1.4.0
          await fetchFile(
            `${CA_HUD_RELEASE_FALLBACK}/cao-atrevido-hud-1.4.0+mc${build.mc}.jar`, dest);
          source = "release-fallback";
        } catch (e) {
          if (embeddedB64) { // 1.21.4 embutido, sem rede
            writeFileSync(dest, Buffer.from(embeddedB64, "base64"));
            source = "embutido";
          } else if (existsSync(dest) && statSync(dest).size > 0) {
            source = "ja-estava"; // sem rede: fica o que ja la estava
          } else if (wasDisabled) {
            renameSync(`${dest}.disabled`, dest);
            source = "reativado";
          } else throw e;
        }
      }
      if (wasDisabled && source !== "reativado")
        rmSync(`${dest}.disabled`, { force: true });
    }
    // Remove jars HUD de outras versoes (ativos ou nao) p/ nao rebentar.
    for (const f of readdirSync(modsDir))
      if (f !== file && /^cao-atrevido-hud-.*\.jar(\.disabled)?$/.test(f))
        rmSync(join(modsDir, f), { force: true });
    // Fabric API e dependencia do HUD: garante se faltar (sem bloquear).
    let api = "ja-estava";
    const hasApi = readdirSync(modsDir).some((f) => /^fabric-api.*\.jar$/.test(f));
    if (!hasApi) {
      try {
        const apiFile = await resolvePerfMod("fabric-api", mc);
        if (!apiFile) throw new Error(`sem Fabric API para ${mc} no Modrinth`);
        const fetchFile = opts.fetchFile ??
          ((url: string, d: string) => download(url, d, apiFile.sha1));
        await fetchFile(apiFile.url, join(modsDir, apiFile.filename));
        api = apiFile.filename;
      } catch (e: any) { api = `falhou: ${e?.message ?? e}`; }
    }
    return { ok: true, mandatory: false, path: dest, file, mc, build: build.mc, source, api };
  } catch (e: any) {
    return { ok: false, mandatory: false, mc, build: build.mc, file,
      error: String(e?.message ?? e),
      note: "HUD opcional nao instalou desta vez (rede/Release?); tenta outra vez em Mods." };
  }
}

/**
 * 2.2.8: o jogo deixou de poder morrer em silencio. Antes o Launcher
 * lancava o Java detached, devolvia "ok" logo e a janela dizia ✓ mesmo
 * se o processo fechasse no segundo seguinte sem janela nem erro (o
 * stdout ia por pipe para um processo que ja tinha saido). Agora o log
 * vai direto para ficheiro (fd), esperamos uns segundos a ver se o
 * processo vive, se morrer logo tentamos outra vez sem flags Turbo e,
 * se morrer outra vez, o erro aparece com o fim do game.log.
 */
export function watchLaunchProcess(child: any, graceMs = 6000):
    Promise<{ exited: boolean; code: number | null; signal: string | null; error: string }> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: any) => { if (!done) { done = true; clearTimeout(t); resolve(r); } };
    const t = setTimeout(() =>
      finish({ exited: false, code: null, signal: null, error: "" }), graceMs);
    child.once("error", (e: any) =>
      finish({ exited: true, code: null, signal: null, error: String(e?.message ?? e) }));
    child.once("exit", (code: number | null, signal: string | null) =>
      finish({ exited: true, code, signal, error: "" }));
  });
}

/** 2.2.10: marcadores no game.log de que a JANELA do jogo ja existe.
 * A graca fixa de 6s da 2.2.8 nao chegava num PC lento: o Fabric pode
 * demorar >6s a carregar mods e morrer depois, outra vez em silencio
 * (Miguel no C_A OS: "diz que sim mas nao [abre]", sem caixa de erro).
 * Agora vigiamos ate aparecer um destes marcadores, o processo morrer,
 * ou passar o limite (120s). "Backend library: LWJGL" e escrito logo
 * apos a janela ser criada; os outros sao rede de seguranca. */
export const WINDOW_MARKERS = [
  "Backend library: LWJGL",
  "OpenGL Vendor",
  "Reloading ResourceManager",
  "Sound engine started",
  "Setting user:",
  "LWJGL Version:", // Alpha/Beta
  "Starting up SoundSystem", // Alpha/Beta
];

export function gameLogWindowMarker(logPath: string, fromOffset = 0): string {
  try {
    const size = statSync(logPath).size;
    if (size <= fromOffset) return "";
    const fd = openSync(logPath, "r");
    try {
      const len = Math.min(size - fromOffset, 512 * 1024);
      const buf = Buffer.alloc(len);
      readSync(fd, buf, 0, len, fromOffset);
      const text = buf.toString("utf8");
      return WINDOW_MARKERS.find((m) => text.includes(m)) ?? "";
    } finally { try { closeSync(fd); } catch { /* ja fechado */ } }
  } catch { return ""; }
}


/** 3.0.10 auto-resolver mods: erro de mods NAO e janela/sucesso.
 * Antes "Incompatible mods found"/"A mod crashed" contavam como janela
 * vista e o erro do Fabric ficava a frente do utilizador. Agora sao
 * falha resolvivel: mata esse arranque, desativa o culpado (reversivel)
 * e relanca sozinho, sem modal. So se nao resolver e que o erro aparece. */
export const MOD_ERROR_MARKERS = [
  "Incompatible mods found", "A mod crashed",
  "Mod resolution failed", "Mixin apply failed",
  "Failed to load mods", "Errors were encountered while loading mods",
];
export function modErrorMarkerInText(text: string): string {
  return MOD_ERROR_MARKERS.find((m) => text.includes(m)) ?? "";
}
export function gameLogSegment(logPath: string, fromOffset = 0): string {
  try {
    const size = statSync(logPath).size;
    if (size <= fromOffset) return "";
    const fd = openSync(logPath, "r");
    try {
      const len = Math.min(size - fromOffset, 1024 * 1024);
      const buf = Buffer.alloc(len);
      readSync(fd, buf, 0, len, fromOffset);
      return buf.toString("utf8");
    } finally { try { closeSync(fd); } catch { /* fechado */ } }
  } catch { return ""; }
}
/** Ids culpados nomeados no log/crash. Ignora ids do sistema. */
export function parseModErrorCulprits(text: string): string[] {
  const out = new Set<string>();
  const ignore = new Set(["minecraft","java","fabricloader","fabric","fabric-api","quilt_loader"]);
  const add = (id: any) => { const s=String(id??"").trim().toLowerCase();
    if (/^[a-z0-9_.-]+$/.test(s) && !ignore.has(s)) out.add(s); };
  for (const m of text.matchAll(/Mod '[^']+' \(([a-z0-9_.-]+)\)/gi)) add(m[1]);
  for (const m of text.matchAll(/Suspected Mods?:\s*([^\n]+)/gi))
    for (const part of m[1].split(/[,\s]+/)) add(part.replace(/\(.*$/,""));
  for (const m of text.matchAll(/mod id[:\s']+([a-z0-9_.-]+)/gi)) add(m[1]);
  for (const m of text.matchAll(/Mixin apply failed[^\n]*?\[([a-z0-9_.-]+)\]/gi)) add(m[1]);
  // "X requires Y" / "X conflicts with Y": culpado e X (quem pede/conflita)
  for (const m of text.matchAll(/^\s*-?\s*([a-z0-9_.-]+)\s+(?:requires|conflicts with|breaks)\s+/gim)) add(m[1]);
  return [...out];
}
export function autoDisabledPath(modsDir: string) {
  return join(modsDir, ".ca-auto-disabled.json");
}
export function readAutoDisabled(modsDir: string): any[] {
  try { const v = JSON.parse(readFileSync(autoDisabledPath(modsDir), "utf8"));
    return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Apaga o registo de quarentena de um ficheiro (reativacao manual). */
export function clearAutoDisabled(modsDir: string, file: string): void {
  try {
    const base = file.replace(/\.disabled$/, "");
    const cur = readAutoDisabled(modsDir).filter((r: any) => r.file !== base);
    writeFileSync(autoDisabledPath(modsDir), JSON.stringify(cur, null, 2));
  } catch { /* registo nunca bloqueia */ }
}
function recordAutoDisabled(modsDir: string, mc: string, files: string[], ids: string[]) {
  try {
    const cur = readAutoDisabled(modsDir);
    for (const file of files) cur.push({ file, mc, ids, at: new Date().toISOString() });
    writeFileSync(autoDisabledPath(modsDir), JSON.stringify(cur, null, 2));
  } catch { /* registo nunca bloqueia */ }
}
/** Desativa jars que fornecem ids + quem depende deles. Reversivel. */
export function disableModsByIds(modsDir: string, ids: string[], mc = ""): string[] {
  if (!existsSync(modsDir) || !ids.length) return [];
  const wanted = new Set(ids.map((i) => i.toLowerCase()));
  const disabled: string[] = [];
  for (let round = 0; round < 4; round++) {
    let changed = false;
    for (const file of readdirSync(modsDir)) {
      if (!file.endsWith(".jar")) continue;
      const json = readFabricModJson(join(modsDir, file));
      const provides = [...providedModIds(join(modsDir, file)).keys()];
      const depends = Object.keys(json?.depends ?? {});
      if (!provides.some((i) => wanted.has(i.toLowerCase())) &&
          !depends.some((i) => wanted.has(i.toLowerCase()))) continue;
      try {
        renameSync(join(modsDir, file), join(modsDir, file + ".disabled"));
        disabled.push(file); changed = true;
        for (const i of provides) wanted.add(i.toLowerCase());
      } catch { /* em uso */ }
    }
    if (!changed) break;
  }
  if (disabled.length) recordAutoDisabled(modsDir, mc, disabled, ids);
  return disabled;
}
/** Sem culpado nomeado: desativa metade dos nao-essenciais (bissecao). */
export function disableHalfMods(modsDir: string, mc = ""): string[] {
  if (!existsSync(modsDir)) return [];
  const essential = new Set(["fabric-api","fabric","cao-atrevido-hud"]);
  const candidates = readdirSync(modsDir).filter((f) => f.endsWith(".jar"))
    .filter((f) => { const j = readFabricModJson(join(modsDir, f));
      return j?.id && !essential.has(String(j.id)); }).sort();
  if (!candidates.length) return [];
  const half = candidates.slice(0, Math.max(1, Math.ceil(candidates.length / 2)));
  const disabled: string[] = [];
  for (const file of half) try {
    renameSync(join(modsDir, file), join(modsDir, file + ".disabled"));
    disabled.push(file);
  } catch { /* em uso */ }
  if (disabled.length) recordAutoDisabled(modsDir, mc, disabled, ["(bissecao)"]);
  return disabled;
}

/** 3.1.3: crash nativo sem janela (codigo 255, sem marcador de erro de
 * mods) tambem e resolvivel. Caso real 31 Dec 2026: 1.16.5 Fabric/Turbo
 * num Lenovo T420 (Intel HD Graphics 3000, OpenGL antigo) morria sem
 * janela e o auto-resolver nunca entrava, porque so disparava com
 * marcadores tipo "Incompatible mods found". Mods graficos sao os
 * primeiros suspeitos em GPU antiga (Sodium pede OpenGL mais novo do
 * que a HD 3000 da no Windows); desativa-los (reversivel) e relancar
 * chega, sem tirar os mods leves (Lithium/FerriteCore/Krypton...). */
export const RISKY_GRAPHICS_MOD_IDS = [
  "sodium", "modernfix", "entityculling", "dynamic-fps",
  "immediatelyfast", "moreculling", "badoptimizations", "iris",
];
export function disableRiskyGraphicsMods(modsDir: string, mc = ""): string[] {
  return disableModsByIds(modsDir, RISKY_GRAPHICS_MOD_IDS, mc);
}
/** Texto do crash-report mais recente da sessao (culpados nomeados). */
export function latestCrashReportText(gameDir: string, sinceMs = 0): string {
  try {
    const dir = join(gameDir, "crash-reports");
    const files = readdirSync(dir).filter((f) => f.endsWith(".txt"))
      .map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs }))
      .filter((x) => x.t >= sinceMs - 5000)
      .sort((a, b) => b.t - a.t);
    if (!files.length) return "";
    return readFileSync(join(dir, files[0].f), "utf8").slice(0, 256 * 1024);
  } catch { return ""; }
}
/** Crash sem janela que o auto-resolver deve tentar resolver sozinho. */
/** 3.1.8: crash de GPU/Vulkan nao e mods. Caso real 31 Dec 2026:
 *  Minecraft 26.4 num PC com Intel HD Graphics 3000: mods Fabric
 *  carregaram todos, mas nao ha Vulkan (vulkan-1.dll em falta,
 *  "Failed to create backend Vulkan") e o fallback OpenGL aborta
 *  (glGenFramebuffers). Desativar mods nao resolve hardware: o
 *  auto-resolver nao quarentena nada e o erro sugere versao
 *  compativel com a grafica (ex.: 1.16.5). */
export const GPU_CRASH_MARKERS = [
  "Failed to create backend Vulkan", "vulkan-1.dll", "vkCreateInstance",
  "VK_ERROR", "glGenFramebuffers", "Failed to create OpenGL context",
  "OpenGL context", "GLFW error", "No OpenGL context",
];
export function gpuCrashMarkerInText(text: string): string {
  return GPU_CRASH_MARKERS.find((m) => text.includes(m)) ?? "";
}
export function gpuCrashAdvice(mc: string, marker: string): string {
  return `O Minecraft ${mc} nao arrancou por limite da placa grafica ` +
    `deste PC (${marker}): esta versao pede Vulkan/OpenGL mais novo ` +
    `do que a grafica tem. Nao sao os mods — nenhum foi desativado. ` +
    `Joga uma versao compativel com esta grafica, por exemplo 1.16.5 ` +
    `(Fabric + Turbo), ou usa outro PC para o ${mc}.`;
}

export function isResolvableCrash(watch: any, loader: string, legacy: boolean): boolean {
  if (legacy || (loader !== "fabric" && loader !== "quilt")) return false;
  if (watch.windowSeen) return false;
  return !!(watch.modError || watch.exited || watch.timedOut);
}

export function watchLaunchUntilWindow(child: any, logPath: string,
    fromOffset = 0, timeoutMs = 120000):
    Promise<{ exited: boolean; code: number | null; signal: string | null;
              error: string; windowSeen: boolean; marker: string; timedOut: boolean; modError: string }> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: any) => {
      if (done) return; done = true;
      clearInterval(poll); clearTimeout(t);
      resolve({ windowSeen: false, marker: "", timedOut: false, modError: "", ...r });
    };
    const check = () => {
      const modError = modErrorMarkerInText(gameLogSegment(logPath, fromOffset));
      if (modError) { finish({ exited: false, code: null, signal: null, error: "",
        windowSeen: false, marker: "", modError }); return; }
      const marker = gameLogWindowMarker(logPath, fromOffset);
      if (marker) finish({ exited: false, code: null, signal: null, error: "",
        windowSeen: true, marker });
    };
    const poll = setInterval(check, 250);
    const t = setTimeout(() => {
      check();
      finish({ exited: false, code: null, signal: null, error: "", timedOut: true });
    }, Math.max(0, timeoutMs));
    child.once("error", (e: any) =>
      finish({ exited: true, code: null, signal: null, error: String(e?.message ?? e) }));
    child.once("exit", (code: number | null, signal: string | null) => {
      // pode ter escrito o marcador e fechado logo a seguir: janela houve
      const modError = modErrorMarkerInText(gameLogSegment(logPath, fromOffset));
      const marker = modError ? "" : gameLogWindowMarker(logPath, fromOffset);
      finish({ exited: true, code, signal, error: "",
        windowSeen: !!marker, marker, modError });
    });
    check();
  });
}

/** Ambiente do jogo: no C_A OS/Linux, se o DISPLAY se perdeu pelo caminho
 * (dock -> cao-launcher -> motor -> Java), o GLFW morre sem janela.
 * Recupera :0 quando o socket X existe. */
export function gameEnv(env: any = process.env, platform = process.platform): any {
  const out = { ...env };
  if (platform === "linux") {
    if (!out.DISPLAY && existsSync("/tmp/.X11-unix/X0")) out.DISPLAY = ":0";
    const xauth = join(homedir(), ".Xauthority");
    if (!out.XAUTHORITY && existsSync(xauth)) out.XAUTHORITY = xauth;
  }
  return out;
}

export function gameLogTail(logPath: string, maxLines = 8, maxChars = 450,
    fromOffset = 0): string {
  try {
    // 3.1.3: com fromOffset, so a sessao/tentativa atual. Antes o tail
    // lia o ficheiro acumulado inteiro e o "ERRO final" mostrava um
    // crash antigo (26.4.1 de 28 Dec) em vez do crash 1.16.5 atual.
    const text = fromOffset > 0
      ? gameLogSegment(logPath, fromOffset)
      : readFileSync(logPath, "utf8");
    const lines = text.trimEnd().split(/\r?\n/)
      .filter((l) => l.trim()).slice(-maxLines);
    if (!lines.length)
      return fromOffset > 0
        ? "(sem saida do jogo nesta tentativa — morreu antes de escrever no registo)"
        : "(sem registo)";
    const tail = lines.join("\n");
    return tail.length > maxChars ? "…" + tail.slice(-maxChars) : tail;
  } catch { return "(sem registo)"; }
}
/** Consola dev: game.log so desde o ultimo marcador de tentativa. */
export function gameLogConsoleTail(logPath: string, maxLines = 160): string {
  const text = logTailLines(logPath, 4000, 256 * 1024);
  const marker = "\n=== C_A Launcher ";
  const idx = text.lastIndexOf(marker);
  const session = idx >= 0 ? text.slice(idx + 1) : text;
  return session.split(/\r?\n/).slice(-maxLines).join("\n");
}


/**
 * 3.0.0 — Consola de dev: ver o que esta a acontecer, ao vivo.
 * Pedido do Miguel depois de o Minecraft nao arrancar sem janela nem
 * erro visivel ("Cria consola de dev no Launcher para ver o que esta
 * acontecer"). Dois registos na pasta de config:
 *  - dev.log: o que o LAUNCHER faz (versao, Java, loader, mods em
 *    quarentena/dependencias, cada tentativa, pid, janela vista?,
 *    retry sem Turbo, erro final);
 *  - game.log: stdout/stderr do Minecraft (ja existia desde a 2.2.8).
 * A janela (separador Consola dev, Ctrl+7) le os dois com
 * --dev-console a cada segundo e mostra-os ao vivo; JOGAR abre a
 * consola por defeito. Tambem da para parar um Minecraft pendurado
 * invisivel (--kill-game, so o pid registado em game.pid.json).
 */
export function devLogPath(dir = configDir()): string { return join(dir, "dev.log"); }
export function gameLogPath(dir = configDir()): string { return join(dir, "game.log"); }

export function devLog(message: string, dir = configDir()): void {
  try {
    mkdirSync(dir, { recursive: true });
    const path = devLogPath(dir);
    // Nao crescer para sempre: acima de ~512 KB fica so a cauda.
    try {
      if (statSync(path).size > 512 * 1024)
        writeFileSync(path, logTailLines(path, 400, 128 * 1024) + "\n");
    } catch { /* ainda nao existe */ }
    appendFileSync(path, `[${new Date().toISOString()}] ${message}\n`);
  } catch { /* registo nunca bloqueia jogar */ }
}

export function logTailLines(path: string, maxLines = 200, maxChars = 30000): string {
  try {
    const size = statSync(path).size;
    if (!size) return "";
    const len = Math.min(size, 256 * 1024);
    const fd = openSync(path, "r");
    let text = "";
    try {
      const buf = Buffer.alloc(len);
      readSync(fd, buf, 0, len, size - len);
      text = buf.toString("utf8");
    } finally { try { closeSync(fd); } catch { /* ja fechado */ } }
    const lines = text.trimEnd().split(/\r?\n/).slice(-maxLines).join("\n");
    return lines.length > maxChars ? "…" + lines.slice(-maxChars) : lines;
  } catch { return ""; }
}

export function devConsoleState(cfg: Config, dir = configDir(), now = Date.now()) {
  let game: any = { pid: null, alive: false, windowSeen: false,
    versionId: "", startedAt: null, ageMs: null };
  try {
    const prev = JSON.parse(readFileSync(join(dir, "game.pid.json"), "utf8"));
    if (prev?.pid) {
      let alive = false;
      try { process.kill(prev.pid, 0); alive = true; } catch { /* morto */ }
      game = { pid: prev.pid, alive, windowSeen: !!prev.windowSeen,
        versionId: prev.versionId ?? "", startedAt: prev.startedAt ?? null,
        ageMs: prev.startedAt ? now - Number(prev.startedAt) : null };
    }
  } catch { /* nunca arrancou */ }
  const mods = listMods(instanceGameDir(cfg));
  return {
    version: VERSION,
    time: new Date(now).toISOString(),
    platform: process.platform,
    display: process.env.DISPLAY ?? "",
    configDir: dir,
    gameLogPath: gameLogPath(dir),
    devLogPath: devLogPath(dir),
    game,
    config: {
      selectedVersion: cfg.selectedVersion, activeInstance: cfg.activeInstance,
      activeAccount: cfg.activeAccount, turboMode: cfg.turboMode,
      fpsPreset: cfg.fpsPreset, performance: cfg.performance,
      ramMb: cfg.ramMb, optimizeByDefault: cfg.optimizeByDefault,
      gameDir: instanceGameDir(cfg),
    },
    mods: {
      enabled: mods.filter((m) => m.enabled).map((m) => m.file),
      disabled: mods.filter((m) => !m.enabled).map((m) => m.file),
    },
    devTail: logTailLines(devLogPath(dir), 120),
    gameTail: gameLogConsoleTail(gameLogPath(dir), 160),
  };
}

/** Para o Minecraft registado (pendurado invisivel). So esse pid. */
export function killGame(dir = configDir()) {
  try {
    const prev = JSON.parse(readFileSync(join(dir, "game.pid.json"), "utf8"));
    if (!prev?.pid) return { killed: false, pid: null, note: "sem Minecraft registado" };
    try { process.kill(prev.pid, 0); }
    catch { return { killed: false, pid: prev.pid, note: "ja nao estava a correr" }; }
    process.kill(prev.pid, "SIGTERM");
    devLog(`consola dev: Minecraft pid ${prev.pid} parado pelo utilizador (SIGTERM)`, dir);
    return { killed: true, pid: prev.pid, note: "Minecraft parado. Carrega JOGAR outra vez." };
  } catch (e: any) {
    return { killed: false, pid: null, note: String(e?.message ?? e) };
  }
}

/** 3.1.5: reparacao automatica da versao apos crash sem saida.
 *  Re-verifica (SHA1) e re-descarrega perfil/client/bibliotecas/natives
 *  vanilla + perfil e bibliotecas Fabric/Quilt, limpa os natives
 *  extraidos da versao (pasta nossa, re-extraidos no arranque) e
 *  devolve o que foi reparado. Nao toca em mundos/mods/options. */
export async function repairVersion(cfg: Config, versionId: string,
    mc: string, loader: string): Promise<string[]> {
  const repaired: string[] = [];
  devLog(`reparacao: a verificar ${versionId} (base ${mc}, loader=${loader})...`);
  await installVersion(cfg, mc, { assets: false });
  const m = versionId.match(/^(?:fabric|quilt)-loader-([^-]+)-/);
  if (loader === "fabric") await installFabric(cfg, mc, m?.[1]);
  else if (loader === "quilt") await installQuilt(cfg, mc, m?.[1]);
  const nativesDir = join(cfg.gameDir, "versions", versionId, "natives");
  try {
    for (const f of readdirSync(nativesDir)) {
      rmSync(join(nativesDir, f), { force: true });
      repaired.push(`natives/${f}`);
    }
  } catch { /* sem natives extraidos */ }
  devLog(`reparacao: versao verificada/re-descarregada; natives limpos=${repaired.length}`);
  return repaired;
}
/** Crash morreu antes de escrever qualquer saida do jogo. */
export function crashWithoutOutput(logPath: string, offset: number): boolean {
  return gameLogSegment(logPath, offset).trim() === "";
}

export async function launchGame(cfg: Config, versionId: string, accountName: string, instanceName?: string, dryRun = false, serverAddress?: string) {
  const profile = loadProfile(cfg.gameDir, versionId);
  let java = await ensureJava(cfg, profile);
  const mc = mcVersionOf(versionId);
  const inst = cfg.instances.find((i) => i.name === (instanceName ?? cfg.activeInstance));
  const loader = inst?.loader ||
    (/fabric/i.test(versionId) ? "fabric" : /quilt/i.test(versionId) ? "quilt"
     : /neoforge/i.test(versionId) ? "neoforge" : /forge/i.test(versionId) ? "forge" : "vanilla");
  // 2.2.11: HUD opcional — nao entra sozinho ao jogar (pedido do Miguel).
  // Quem o quiser instala em Mods; quem o tiver pode desliga-lo em Mods.
  const hud = { ok: false, mandatory: false, skipped: "opcional", mc,
    note: "HUD Cao_Atrevido opcional: nao entra sozinho ao jogar." };
  devLog(`JOGAR pedido: versao=${versionId} mc=${mc} loader=${loader} conta=${accountName} ` +
    `perfil=${instanceName ?? cfg.activeInstance ?? "Principal"} turbo=${cfg.turboMode} ` +
    `preset=${cfg.fpsPreset} performance=${cfg.performance} ram=${cfg.ramMb}MB ` +
    `java=${java.version} (${java.path}) DISPLAY=${process.env.DISPLAY ?? "(sem)"}`);
  migrateLegacyIsolatedDirs(cfg, versionId);
  const modsDirLaunch = join(instanceGameDir(cfg, instanceName, versionId), "mods");
  // 3.1.2: Alpha/Beta/antigas = vanilla limpo. Sem quarentena (desativava
  // mods Fabric legitimos), sem dependencias, sem options Turbo modernos.
  const legacy = isLegacyMc(mc) && loader === "vanilla";
  const quarantined = legacy
    ? { disabled: [], enabled: [] }
    : quarantineIncompatibleMods(modsDirLaunch, mc, java.major);
  const dependencies = (!legacy && (loader === "fabric" || loader === "quilt"))
    ? await ensureModDependencies(modsDirLaunch, mc, java.major)
    : { installed: [], reactivated: [], disabledDependents: [], missing: [] };
  devLog(`mods: quarentena=${JSON.stringify(quarantined)} dependencias=${JSON.stringify(dependencies)}`);
  if (!legacy) {
    try { applyOptionsProfile(instanceGameDir(cfg, instanceName, versionId), cfg.fpsPreset); } catch { /* non-fatal */ }
  }
  const cmd = buildLaunchCommand(cfg, versionId, accountName, instanceName, serverAddress);
  const argv = [...cmd.jvmArgs, cmd.mainClass, ...cmd.gameArgs];
  if (dryRun) return { java: java.path, javaVersion: java.version, hud, quarantined, dependencies, argv, gameDir: cmd.gameDir };
  mkdirSync(configDir(), { recursive: true });
  mkdirSync(cmd.gameDir, { recursive: true });
  const logPath = join(configDir(), "game.log");
  const pidPath = join(configDir(), "game.pid.json");
  // 2.2.10: vigiar ate a janela existir (marcador no log), nao so 6s.
  const watchMs = Math.max(0, Number(
    process.env.CA_LAUNCH_WATCH_MS ?? process.env.CA_LAUNCH_GRACE_MS ?? 75000) || 0);
  // Instancia unica: clicar JOGAR outra vez com o jogo vivo (mas atras da
  // janela/dock) empilhava Javas invisiveis. Vivo com janela = avisar.
  // Vivo ha muito sem janela = pendurado invisivel: matar e arrancar de novo.
  try {
    const prev = JSON.parse(readFileSync(pidPath, "utf8"));
    if (prev?.pid && prev.pid !== process.pid) {
      let alive = false;
      try { process.kill(prev.pid, 0); alive = true; } catch { /* morto */ }
      const ageMs = Date.now() - Number(prev.startedAt || 0);
      if (alive && (prev.windowSeen || ageMs < 20000)) { // 2.2.12: vivo sem janela ha >20s = pendurado invisivel, mata e arranca de novo
        devLog(`ja esta a correr: pid=${prev.pid} janela=${!!prev.windowSeen} idade=${Math.round(ageMs / 1000)}s — nao arranco outra copia`);
        return { alreadyRunning: true, pid: prev.pid, versionId: prev.versionId,
          windowSeen: !!prev.windowSeen, logPath, hud, quarantined, dependencies };
      }
      if (alive) { try { process.kill(prev.pid, "SIGTERM"); } catch { /* ja morto */ } }
    }
  } catch { /* sem pidfile: primeiro arranque */ }
  const attempt = async (attemptCfg: Config, label: string,
      vid: string = versionId) => {
    const c = buildLaunchCommand(attemptCfg, vid, accountName, instanceName, serverAddress);
    const a = [...c.jvmArgs, c.mainClass, ...c.gameArgs];
    const fd = openSync(logPath, "a");
    try {
      writeSync(fd, `\n=== C_A Launcher ${VERSION} · ${vid} · ${accountName} · ${label} · ${new Date().toISOString()} ===\n`);
      const offset = statSync(logPath).size;
      // 3.1.4: javaw.exe + windowsHide — sem janela de consola Java
      // preta a cada lancamento/relancamento do auto-resolver.
      const child = spawn(gameJavaPath(java.path), a,
        { cwd: c.gameDir, detached: true, env: gameEnv(),
          windowsHide: true, stdio: ["ignore", fd, fd] });
      devLog(`tentativa (${label}): Java pid=${child.pid} a vigiar janela ate ${Math.round(watchMs / 1000)}s...`);
      const watch = await watchLaunchUntilWindow(child, logPath, offset, watchMs);
      devLog(`tentativa (${label}): janela=${watch.windowSeen}` +
        (watch.marker ? ` marcador="${watch.marker}"` : "") +
        ` saiu=${watch.exited} codigo=${watch.code ?? watch.signal ?? "-"} timeout=${watch.timedOut}` +
        (watch.error ? ` erro=${watch.error}` : ""));
      if (!watch.exited) child.unref();
      return { child, watch, argv: a, gameDir: c.gameDir, offset };
    } finally { try { closeSync(fd); } catch { /* ja fechado */ } }
  };
  const playCfg = legacy ? { ...cfg, performance: "off" } : cfg;
  let r = await attempt(playCfg, legacy ? "vanilla antigo (sem Turbo)" : `performance=${cfg.performance}`);
  let fallback = "";
  const autoFixedMods: string[] = [];
  // 3.0.10 + 3.1.3: erro de mods E crash nativo sem janela (codigo
  // 255, ex. Sodium em grafica antiga) resolvem-se sozinhos, sem
  // mostrar erro: culpado nomeado > mods graficos de risco > bissecao.
  // Erro so depois de esgotar as tentativas (max. 6 relancamentos).
  const launchStartedAt = Date.now();
  // 3.1.5: crash SEM SAIDA nao e mods — e perfil/bibliotecas/natives
  // partilhados ou corrompidos, ou Java de sistema. Reparar primeiro,
  // trocar para Java Mojang oficial e relancar antes de desativar mods.
  let repaired = false;
  if (isResolvableCrash(r.watch, loader, legacy) &&
      crashWithoutOutput(logPath, r.offset)) {
    try {
      await repairVersion(cfg, versionId, mc, loader);
      const req = requiredJava(profile);
      java = await installJavaRuntime(cfg, req.component).catch(() => java);
      repaired = true;
      devLog(`reparacao feita; a relancar com Java ${java.version} (${java.path})`);
      r = await attempt({ ...playCfg, performance: "balanced" },
        "apos reparacao da versao + Java Mojang");
    } catch (e: any) {
      devLog(`reparacao falhou: ${e?.message ?? e} — segue auto-resolver`);
    }
  }
  let gpuCrash = gpuCrashMarkerInText(gameLogSegment(logPath, r.offset));
  for (let round = 0; round < 6 && !gpuCrash && isResolvableCrash(r.watch, loader, legacy); round++) {
    if (!r.watch.exited) { try { r.child.kill("SIGTERM"); } catch { /* morto */ } }
    const segment = gameLogSegment(logPath, r.offset);
    gpuCrash = gpuCrashMarkerInText(segment);
    if (gpuCrash) break; // hardware: nao desativar mods
    const culprits = parseModErrorCulprits(
      segment + "\n" + latestCrashReportText(cmd.gameDir, launchStartedAt));
    let disabled = culprits.length
      ? disableModsByIds(modsDirLaunch, culprits, mc) : [];
    let how = "culpado nomeado";
    if (!disabled.length) {
      disabled = disableRiskyGraphicsMods(modsDirLaunch, mc);
      how = "mods graficos de risco (grafica antiga?)";
    }
    if (!disabled.length) {
      disabled = disableHalfMods(modsDirLaunch, mc);
      how = "bissecao";
    }
    devLog(`auto-resolver: erro="${r.watch.modError || `crash sem janela codigo=${r.watch.code ?? r.watch.signal ?? "?"}`}" ` +
      `via=${how} culpados=${JSON.stringify(culprits)} desativados=${JSON.stringify(disabled)}`);
    if (!disabled.length) break;
    autoFixedMods.push(...disabled);
    fallback = "auto-resolver";
    r = await attempt({ ...playCfg, performance: "balanced" },
      `auto-resolver ${round + 1} (sem ${disabled.length} mod(s))`);
  }
  if (r.watch.modError && !legacy) {
    if (!r.watch.exited) { try { r.child.kill("SIGTERM"); } catch { /* morto */ } }
    devLog(`ERRO mods nao resolvido apos auto-resolver. Ultimas linhas desta tentativa:\n${gameLogTail(logPath, 14, 900, r.offset)}`);
    throw new Error(`Minecraft nao abriu por erro de mods (${r.watch.modError}) ` +
      `mesmo depois de desativar automaticamente ${autoFixedMods.join(", ") || "nenhum"}. ` +
      `Ultimas linhas desta tentativa:\n${gameLogTail(logPath, 14, 900, r.offset)}`);
  }
  if (!r.watch.windowSeen && (r.watch.exited || r.watch.timedOut) &&
      (cfg.performance === "turbo" || cfg.performance === "performance") &&
      !autoFixedMods.length) {
    if (!r.watch.exited) { try { r.child.kill("SIGTERM"); } catch { /* ja morto */ } }
    fallback = "sem-turbo";
    devLog("sem janela com flags Turbo: a tentar outra vez sem flags Turbo");
    r = await attempt({ ...cfg, performance: "balanced" }, "retry sem flags Turbo");
  }
  // 3.1.5 fallback final honesto: Fabric/Quilt morreu mesmo apos
  // reparacao+auto-resolver -> vanilla da mesma versao, avisando.
  let vanillaFallback = false;
  if ((r.watch.exited || r.watch.timedOut) && !r.watch.windowSeen &&
      (loader === "fabric" || loader === "quilt") && mc !== versionId) {
    if (!r.watch.exited) { try { r.child.kill("SIGTERM"); } catch { /* ja morto */ } }
    devLog(`fallback vanilla: ${loader} nao arrancou; a tentar vanilla ${mc}`);
    try {
      await installVersion(cfg, mc, { assets: false });
      const rv = await attempt({ ...cfg, performance: "balanced" },
        `fallback vanilla ${mc}`, mc);
      if (rv.watch.windowSeen || !rv.watch.exited) {
        r = rv; vanillaFallback = true; fallback = "vanilla";
      }
    } catch (e: any) { devLog(`fallback vanilla falhou: ${e?.message ?? e}`); }
  }
  gpuCrash = gpuCrash || gpuCrashMarkerInText(gameLogSegment(logPath, r.offset));
  if (gpuCrash && (r.watch.exited || r.watch.timedOut) && !r.watch.windowSeen) {
    devLog(`crash GPU/Vulkan (${gpuCrash}): mods intactos, sem quarentena`);
    throw new Error(gpuCrashAdvice(mc, gpuCrash) +
      `\nUltimas linhas desta tentativa:\n${gameLogTail(logPath, 8, 700, r.offset)}`);
  }
  if ((r.watch.exited || r.watch.timedOut) && !r.watch.windowSeen) {
    if (!r.watch.exited) { try { r.child.kill("SIGTERM"); } catch { /* ja morto */ } }
    devLog(`ERRO final: Minecraft nao abriu janela. Ultimas linhas desta tentativa:\n${gameLogTail(logPath, 14, 900, r.offset)}`);
    const why = r.watch.error || (r.watch.timedOut
      ? "sem janela no registo dentro do limite" : `codigo ${r.watch.code ?? r.watch.signal ?? "?"}`);
    throw new Error(
      `Minecraft fechou ao arrancar (${why}) e nao abriu janela` +
      (autoFixedMods.length
        ? `, mesmo depois de desativar automaticamente: ${autoFixedMods.join(", ")} (reativa em Mods se quiseres)` : "") +
      `. Ultimas linhas desta tentativa:\n${gameLogTail(logPath, 14, 900, r.offset)}`);
  }
  devLog(`Minecraft a correr: pid=${r.child.pid} janela=${r.watch.windowSeen}` +
    (fallback ? ` fallback=${fallback}` : ""));
  try {
    writeFileSync(pidPath, JSON.stringify({ pid: r.child.pid,
      startedAt: Date.now(), windowSeen: r.watch.windowSeen, versionId }));
  } catch { /* pidfile e so ajuda, nunca bloqueia jogar */ }
  // 3.1.8: aviso visivel do que foi desativado e porque — nunca em
  // silencio. So apos crash real desta tentativa (auto-resolver) ou
  // quarentena de incompatibilidade; reativar em Mods vence sempre.
  const warnings: string[] = [];
  if (vanillaFallback) warnings.push(
    `O Fabric nao arrancou neste PC mesmo depois da reparacao automatica, ` +
    `por isso abri o Minecraft ${mc} vanilla (sem mods). ` +
    `Os teus mundos e mods nao foram apagados.`);
  if (autoFixedMods.length) warnings.push(
    `O jogo crashou ao arrancar e desativei automaticamente: ` +
    `${autoFixedMods.join(", ")}. Podes reativa-los em Mods — a tua ` +
    `ativacao manual fica e nao volta a ser desativada sem novo crash.`);
  if (quarantined.disabled.length) warnings.push(
    `Mods incompativeis com o Minecraft ${mc} desativados (reversivel ` +
    `em Mods): ${quarantined.disabled.join(", ")}.`);
  const mpNote = offlineMultiplayerNote(mc);
  if (mpNote && !serverAddress) warnings.push(mpNote);
  if (r.watch.timedOut && !r.watch.windowSeen) warnings.push(
    "O Minecraft esta a correr mas a janela ainda nao apareceu no registo. " +
    "Espera um pouco e ve a dock / Alt+Tab; se nao aparecer, fecha-o e " +
    "carrega JOGAR outra vez.");
  return { java: java.path, javaVersion: java.version, hud, quarantined, dependencies, autoFixedMods,
    argv: r.argv, gameDir: r.gameDir, pid: r.child.pid, logPath,
    windowSeen: r.watch.windowSeen,
    ...(warnings.length ? { warning: warnings.join("\n\n") } : {}),
    ...(fallback ? { fallback } : {}) };
}

// ---------- mods & C_A exclusive content ----------

export function listMods(gameDir: string) {
  const dir = join(gameDir, "mods");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".jar") || f.endsWith(".jar.disabled"))
    .map((f) => ({ file: f, name: f.replace(/\.jar(\.disabled)?$/, ""), enabled: f.endsWith(".jar") }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function toggleMod(gameDir: string, file: string): void {
  const safe = file.split(/[\\/]/).pop()!;
  // 2.2.11: HUD opcional, desliga-se como qualquer mod.
  const dir = join(gameDir, "mods");
  if (safe.endsWith(".jar.disabled")) {
    renameSync(join(dir, safe), join(dir, safe.replace(/\.disabled$/, "")));
    // 3.1.8: ativacao manual vence quarentena antiga — sem isto a
    // quarentena voltava a desativar o mod em todos os lancamentos.
    clearAutoDisabled(dir, safe);
  }
  else if (safe.endsWith(".jar")) renameSync(join(dir, safe), join(dir, `${safe}.disabled`));
  else throw new Error("ficheiro inválido");
}

export const CA_MODS = [
  { id: "cao-atrevido-hud", name: "★ Cao_Atrevido Ecrã Inicial + HUD + Capa (mod in-game)", kind: "fabric-mod",
    description: "Mod Fabric multi-versao OPCIONAL (1.20.1-1.21.11, 26.3 e 26.4/26.4.1, jar certo por versao; instala so se pedires em Mods e da para desligar) Cao_Atrevido: ecrã inicial C_A com wallpaper rotativo (5 temas) dentro do jogo (F7 volta ao clássico), HUD 1.5 FPS/coordenadas/bioma/CPS LMB/RMB, bussola, velocidade, relogio+dimensao, sessao, vida/armadura, aviso durabilidade, keystrokes WASD+rato+ESPACO, zoom manter C, toggle sprint V, F6 mostra/esconde, F8 modo Completo/Compacto/So FPS, F9 copia coordenadas, capa personalizada desenhada no separador Criar. Requer Fabric + Fabric API (FPS Boost instala)." },
  { id: "cao-hud-datapack", name: "★ Cao_Atrevido Coordenadas (datapack)", kind: "datapack",
    description: "Datapack Cao_Atrevido sem mods: /function cao_hud:coords mostra XYZ, boas-vindas douradas. Para vanilla/servidores." },
  { id: "ca-starter", name: "★ C_A Starter Pack", kind: "datapack",
    description: "Datapack exclusivo C_A Studios: mensagem de boas-vindas e kit inicial no mundo." },
  { id: "ca-liquid-glass-rp", name: "★ C_A Liquid Glass", kind: "resourcepack",
    description: "Resourcepack exclusivo C_A Studios com textos Liquid Glass em português." },
];

function caModFiles(id: string): { name: string; data: Buffer }[] {
  if (id === "ca-starter") {
    return [
      { name: "pack.mcmeta", data: Buffer.from(JSON.stringify({
        pack: { pack_format: 48, description: "C_A Starter Pack — C_A Studios" } }, null, 2)) },
      { name: "data/ca_starter/function/welcome.mcfunction", data: Buffer.from(
        'tellraw @a {"text":"Bem-vindo ao mundo C_A! — C_A Studios","color":"gold"}\n') },
      { name: "data/minecraft/tags/function/load.json", data: Buffer.from(
        JSON.stringify({ values: ["ca_starter:welcome"] }, null, 2)) },
    ];
  }
  if (id === "cao-hud-datapack") {
    return [
      { name: "pack.mcmeta", data: Buffer.from(JSON.stringify({
        pack: { pack_format: 48, description: "Cao_Atrevido Coordenadas — C_A Studios" } }, null, 2)) },
      { name: "data/cao_hud/function/coords.mcfunction", data: Buffer.from(
        'tellraw @s [{"text":"★ Cao_Atrevido XYZ: ","color":"gold"},{"nbt":"Pos","entity":"@s"}]\n') },
      { name: "data/cao_hud/function/welcome.mcfunction", data: Buffer.from(
        'tellraw @a {"text":"★ Cao_Atrevido HUD datapack ativo — /function cao_hud:coords","color":"gold"}\n') },
      { name: "data/minecraft/tags/function/load.json", data: Buffer.from(
        JSON.stringify({ values: ["cao_hud:welcome"] }, null, 2)) },
    ];
  }
  if (id === "ca-liquid-glass-rp") {
    return [
      { name: "pack.mcmeta", data: Buffer.from(JSON.stringify({
        pack: { pack_format: 34, description: "C_A Liquid Glass — C_A Studios" } }, null, 2)) },
      { name: "assets/minecraft/lang/pt_pt.json", data: Buffer.from(JSON.stringify({
        "menu.singleplayer": "Jogar (C_A)", "menu.multiplayer": "Multijogador (C_A)",
        "menu.options": "Definições", "menu.quit": "Sair" }, null, 2)) },
    ];
  }
  throw new Error(`mod C_A desconhecido: ${id}`);
}

export function installCaMod(cfg: Config, id: string, world?: string): string {
  const mod = CA_MODS.find((m) => m.id === id);
  if (!mod) throw new Error(`mod C_A desconhecido: ${id}`);
  const gameDir = instanceGameDir(cfg);
  if (mod.kind === "fabric-mod") {
    const mc = mcVersionOf(cfg.selectedVersion || "1.21.4");
    const build = caHudBuildFor(mc);
    if (!build) throw new Error(
      `Sem jar HUD para Minecraft ${mc} (builds: ${CA_HUD_BUILDS.map((b) => b.mc).join(", ")}). ` +
      "Usa o datapack HUD, que funciona em qualquer versao, ou escolhe uma versao com build. " +
      "Nao foi instalado para nao rebentar o arranque (Incompatible mods).");
    if (!("embedded" in build && build.embedded)) throw new Error(
      `HUD para ${mc} descarrega da Release (usa --install-ca-hud).`);
    const embeddedName = build.mc === "26.3" ? CA_HUD_263_JAR_NAME
      : build.mc === "26.4" ? CA_HUD_264_JAR_NAME : CA_HUD_JAR_NAME;
    const embeddedB64 = build.mc === "26.3" ? CA_HUD_263_JAR_B64
      : build.mc === "26.4" ? CA_HUD_264_JAR_B64 : CA_HUD_JAR_B64;
    const dest = join(gameDir, "mods", embeddedName);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, Buffer.from(embeddedB64, "base64"));
    return dest;
  }
  const zip = zipStore(caModFiles(id));
  let dest: string;
  if (mod.kind === "datapack") {
    if (!world) throw new Error("escolhe um mundo para o datapack");
    const safeWorld = world.split(/[\\/]/).pop()!;
    dest = join(gameDir, "saves", safeWorld, "datapacks", `${id}.zip`);
  } else {
    dest = join(gameDir, "resourcepacks", `${id}.zip`);
  }
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, zip);
  return dest;
}

/** HUD para a versao selecionada (opcional: so a pedido do utilizador). */
export async function installCaHud(cfg: Config) {
  const mc = mcVersionOf(cfg.selectedVersion || "1.21.4");
  const inst = cfg.instances.find((i) => i.name === cfg.activeInstance);
  const r = await ensureCaHud(cfg, { mc, loader: inst?.loader || "fabric" });
  if (!r.ok) throw new Error(r.note ?? r.error ??
    `Sem jar HUD para Minecraft ${mc} (builds: ${CA_HUD_BUILDS.map((b) => b.mc).join(", ")}).`);
  return r;
}

export function listWorlds(gameDir: string): string[] {
  const dir = join(gameDir, "saves");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => {
    try { return statSync(join(dir, n)).isDirectory(); } catch { return false; }
  });
}

// ---------- Zona Datapacks C_A (3.0.6) ----------
// Catalogo extensivel (datapacks/catalog.json no repo): os proximos
// datapacks entram com uma entrada nova + zip embutido (pequenos, sem
// rede nem Release). Primeiro: C_A Totem, verificado em servidor
// vanilla real 26.3/26.4.1. Instalar = copiar o zip (sem extrair)
// para saves/<mundo>/datapacks/ do perfil ativo; descarregar = guardar
// o zip para a pasta datapacks de um servidor/mundo. Nunca apaga mundos nem outros packs.
export const DATAPACK_CATALOG = [
  { id: "ca-totem", name: "C_A Totem", minecraft: "26.3-26.4.1",
    file: CA_TOTEM_DATAPACK_NAME, sha256: CA_TOTEM_DATAPACK_SHA256,
    description: "Totem dourado do Cao_Atrevido: segurar da Resistencia + " +
      "Regeneracao; se te salvar da morte, poder extra. Receita: totem no " +
      "centro, blocos de ouro nos cantos, netherite nos lados. " +
      "Com cheats: /function ca_totem:give",
    descriptionEn: "Cao_Atrevido's golden totem: holding it gives " +
      "Resistance + Regeneration; if it saves you from death, extra " +
      "power. Recipe: totem in the centre, gold blocks in the corners, " +
      "netherite on the sides. With cheats: /function ca_totem:give" },
] as const;
export function datapackById(id: string) {
  const pack = DATAPACK_CATALOG.find((d) => d.id === id);
  if (!pack) throw new Error(`datapack desconhecido: ${id} (ve --list-datapacks)`);
  return pack;
}
export function datapackBytes(id: string): Buffer {
  datapackById(id);
  const bytes = Buffer.from(CA_TOTEM_DATAPACK_B64, "base64");
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== CA_TOTEM_DATAPACK_SHA256)
    throw new Error("datapack embutido corrompido (SHA-256 nao confere)");
  return bytes;
}
/** Mundos do perfil ativo + datapacks C_A ja instalados em cada um. */
export function datapacksState(cfg: Config, gameDir = instanceGameDir(cfg)) {
  const worlds = listWorlds(gameDir).map((world) => {
    const dir = join(gameDir, "saves", world, "datapacks");
    let installed: string[] = [];
    try { installed = readdirSync(dir).filter((f) => f.endsWith(".zip")); }
    catch { /* mundo sem pasta datapacks ainda */ }
    return { world, datapacksDir: dir, installed,
      caInstalled: DATAPACK_CATALOG.filter((d) => installed.includes(d.file))
        .map((d) => d.id) };
  });
  return { catalog: DATAPACK_CATALOG.map((d) => ({ ...d })), gameDir, worlds };
}
function safeWorldDir(gameDir: string, world: string): string {
  const name = String(world ?? "").trim();
  if (!name || name.includes("/") || name.includes("\\") || name === "." || name === "..")
    throw new Error("nome de mundo invalido");
  const dir = join(gameDir, "saves", name);
  if (!existsSync(dir) || !statSync(dir).isDirectory())
    throw new Error(`mundo nao encontrado: ${name} (mundos: ${listWorlds(gameDir).join(", ") || "nenhum — cria um mundo primeiro"})`);
  return dir;
}
export function installDatapack(cfg: Config, id: string,
    opts: { world?: string; gameDir?: string } = {}) {
  const pack = datapackById(id);
  const gameDir = opts.gameDir ?? instanceGameDir(cfg);
  const worlds = listWorlds(gameDir);
  const world = opts.world ?? worlds[0];
  if (!world) throw new Error("sem mundos neste perfil — cria/abre um mundo no Minecraft primeiro, ou usa --download-datapack");
  const dir = join(safeWorldDir(gameDir, world), "datapacks");
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, pack.file);
  const already = existsSync(dest);
  writeFileSync(dest, datapackBytes(id));
  devLog(`datapack ${id} instalado no mundo ${world}: ${dest}`);
  return { ok: true, id, name: pack.name, world, path: dest, updated: already,
    note: "Entra no mundo e faz /reload (ou reentra). Confirma com /datapack list." };
}
export function removeDatapack(cfg: Config, id: string,
    opts: { world?: string; gameDir?: string } = {}) {
  const pack = datapackById(id);
  const gameDir = opts.gameDir ?? instanceGameDir(cfg);
  const world = opts.world ?? listWorlds(gameDir)[0];
  if (!world) throw new Error("sem mundos neste perfil");
  const dest = join(safeWorldDir(gameDir, world), "datapacks", pack.file);
  const existed = existsSync(dest);
  if (existed) rmSync(dest, { force: true });
  return { ok: true, id, world, removed: existed, path: dest };
}
export function downloadDatapack(id: string,
    opts: { destDir?: string } = {}) {
  const pack = datapackById(id);
  const dir = opts.destDir ?? join(homedir(), "Downloads");
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, pack.file);
  writeFileSync(dest, datapackBytes(id));
  return { ok: true, id, name: pack.name, path: dest,
    note: "Zip pronto: poe sem extrair em <mundo>/datapacks/ e faz /reload ou restart." };
}


// ---------- Pontos C_A por advancements (3.0.7) ----------
export const CA_UNLOCKS=[
 {points:100,name:"Tema Liquid Glass Dourado",nameEn:"Golden Liquid Glass theme"},
 {points:250,name:"Capa C_A especial + título Explorador C_A",nameEn:"Special C_A cape + C_A Explorer title"},
 {points:500,name:"Ecrãs de título extra do HUD + moldura keystrokes especial",nameEn:"Extra HUD title screens + special keystrokes frame"},
 {points:1000,name:"Badge ★ no perfil + tema 1000 FPS",nameEn:"★ badge on profile + 1000 FPS theme"},
 {points:2000,name:"Datapack C_A antecipado + wallpaper C_A OS especial",nameEn:"Early C_A datapack + special C_A OS wallpaper"},
 {points:5000,name:"Título Lenda C_A + capa lendária + Hall of Fame",nameEn:"C_A Legend title + legendary cape + Hall of Fame"}] as const;
export function advancementPoints(id:string):{points:number;origin:string}{
 const ns=id.split(":")[0];
 if(ns==="cao_atrevido") return {points:15,origin:"HUD C_A"};
 if(ns==="ca_totem"||ns.startsWith("ca_")) return {points:20,origin:"Datapack C_A"};
 if(/adventure\/(kill_all_mobs|adventuring_time|hero_of_the_village)|end\/(kill_dragon|elytra)|nether\/(all_potions|create_full_beacon|explore_nether)|husbandry\/(complete_catalogue|balanced_diet)/.test(id)) return {points:50,origin:"Minecraft (desafio)"};
 return {points:10,origin:"Minecraft"};
}
export function scanAdvancements(gameDir:string):string[]{
 const ids=new Set<string>(); const saves=join(gameDir,"saves");
 let worlds:string[]=[]; try{worlds=readdirSync(saves)}catch{return[]}
 for(const w of worlds){const dir=join(saves,w,"advancements");let files:string[]=[];try{files=readdirSync(dir)}catch{continue}
  for(const f of files.filter(x=>x.endsWith(".json"))){try{const data=JSON.parse(readFileSync(join(dir,f),"utf8"));
   for(const [id,v] of Object.entries<any>(data)) if(v&&(v.done===true)) ids.add(id);}catch{}}}
 return [...ids].sort();
}
export function syncCaPoints(cfg:Config,opts:{gameDir?:string;save?:boolean}={}){
 const gameDir=opts.gameDir??instanceGameDir(cfg);
 const found=scanAdvancements(gameDir); const counted={...cfg.caPoints.counted};
 const fresh:{id:string;points:number;origin:string;at:string}[]=[];
 for(const id of found){if(counted[id])continue;const a=advancementPoints(id);counted[id]=a.points;
  fresh.push({id,points:a.points,origin:a.origin,at:new Date().toISOString()});}
 const total=Object.values(counted).reduce((a,b)=>a+b,0);
 const next={total,counted,history:[...cfg.caPoints.history,...fresh].slice(-200)};
 if(opts.save!==false && fresh.length) patchConfig({caPoints:next});
 const unlocks=CA_UNLOCKS.map(u=>({...u,unlocked:total>=u.points}));
 return {total,found:found.length,newAdvancements:fresh,newPoints:fresh.reduce((a,x)=>a+x.points,0),
  history:next.history.slice(-30).reverse(),unlocks,
  nextUnlock:unlocks.find(u=>!u.unlocked)??null,gameDir,
  note:"Conta advancements dos mundos locais do perfil ativo, uma vez cada. Servidores externos só contam se o mundo/registo estiver acessível ao Launcher.",
  noteEn:"Counts advancements from the active profile's local worlds, once each. External servers only count if the world/record is accessible to the Launcher."};
}

// ---------- Otimização / FPS Boost ----------
// Performance mods are third-party open-source projects, downloaded from the
// official Modrinth API. Credits: Sodium (CaffeineMC), Lithium (CaffeineMC),
// FerriteCore (malte0811), EntityCulling (tr7zw), ImmediatelyFast (RaphiMC),
// ModernFix (embeddedt). No FPS number is guaranteed: the gain depends on the PC.

export const PERF_MODS = [
  { slug: "fabric-api", name: "Fabric API", author: "FabricMC", what: "Biblioteca base dos mods Fabric (necessária)" },
  { slug: "sodium", name: "Sodium", author: "CaffeineMC", what: "Motor de renderização muito mais rápido" },
  { slug: "lithium", name: "Lithium", author: "CaffeineMC", what: "Otimiza a lógica do jogo (tick, física, IA)" },
  { slug: "ferrite-core", name: "FerriteCore", author: "malte0811", what: "Reduz uso de memória RAM" },
  { slug: "entityculling", name: "EntityCulling", author: "tr7zw", what: "Não desenha entidades escondidas atrás de paredes" },
  { slug: "immediatelyfast", name: "ImmediatelyFast", author: "RaphiMC", what: "Renderização de texto/UI mais rápida" },
  { slug: "modernfix", name: "ModernFix", author: "embeddedt", what: "Arranque mais rápido e menos memória" },
  { slug: "krypton", name: "Krypton", author: "astei", what: "Rede/pacotes mais leves (menos lag de rede)" },
  { slug: "noisium", name: "Noisium", author: "Steveplays", what: "Geração de mundo mais rápida" },
  { slug: "dynamic-fps", name: "Dynamic FPS", author: "juliand665 / LostLuma", what: "Poupa CPU/GPU quando o jogo está em segundo plano" },
  { slug: "moreculling", name: "MoreCulling", author: "FX / 1Foxy2", what: "Não desenha faces de blocos escondidas" },
  { slug: "badoptimizations", name: "BadOptimizations", author: "thosea", what: "Micro-otimizações variadas de renderização" },
  { slug: "fastquit", name: "FastQuit", author: "contaria", what: "Sair de mundos/servidores muito mais rápido" },
  { slug: "cloth-config", name: "Cloth Config", author: "shedaniel", what: "Biblioteca de config exigida por MoreCulling/FastQuit" },
];

// Singleplayer hosting: official e4mc mod (by vgskye, MIT) downloaded from
// Modrinth with SHA1, never bundled/redistributed by C_A. Only the host
// installs it; friends join vanilla via the public domain shown in chat
// after Open to LAN. Anyone with the domain can try to join while hosting.
export const HOST_MOD = {
  slug: "e4mc", name: "e4mc — alojar mundo singleplayer", author: "vgskye",
  license: "MIT", projectUrl: "https://modrinth.com/mod/e4mc",
  what: "Abre o teu mundo singleplayer a todos: Esc → Abrir para LAN → aparece um domínio público no chat para partilhar. Sem port-forward. Só o anfitrião instala; amigos entram vanilla. O endereço só funciona enquanto estiveres no mundo, e quem tiver o domínio pode tentar entrar — partilha só com quem queres.",
};

export const FPS_PRESETS: Record<string, any> = {
  "qualidade": {
    label: "Qualidade", jvm: "balanced",
    options: { renderDistance: 16, simulationDistance: 12, graphicsMode: 2, particles: 0,
      entityDistanceScaling: 1.0, enableVsync: true, maxFps: 260, biomeBlendRadius: 2,
      mipmapLevels: 4, ao: true, entityShadows: true, clouds: "true" },
  },
  "equilibrado": {
    label: "Equilibrado", jvm: "performance",
    options: { renderDistance: 12, simulationDistance: 10, graphicsMode: 1, particles: 1,
      entityDistanceScaling: 0.75, enableVsync: false, maxFps: 260, biomeBlendRadius: 1,
      mipmapLevels: 2, ao: true, entityShadows: false, clouds: "fast" },
  },
  "turbo": {
    label: "🚀 Turbo — FPS Máximo", jvm: "turbo",
    options: { renderDistance: 6, simulationDistance: 5, graphicsMode: 0, particles: 2,
      entityDistanceScaling: 0.5, enableVsync: false, maxFps: 260, biomeBlendRadius: 0,
      mipmapLevels: 0, ao: false, entityShadows: false, clouds: "false",
      fancyGraphics: false, viewBobbing: false, menuBackgroundBlurriness: 0 },
  },
  "fps-maximo": {
    label: "FPS Máximo", jvm: "performance",
    options: { renderDistance: 8, simulationDistance: 6, graphicsMode: 0, particles: 2,
      entityDistanceScaling: 0.5, enableVsync: false, maxFps: 260, biomeBlendRadius: 0,
      mipmapLevels: 0, ao: false, entityShadows: false, clouds: "false" },
  },
};

/** Suggested RAM (MB) from total system memory. */
export function suggestRamMb(totalBytes = totalmem()): number {
  const gb = totalBytes / (1024 ** 3);
  if (gb <= 4) return 2048;
  if (gb <= 8) return 4096;
  if (gb <= 16) return 6144;
  return 8192;
}

/** Build options.txt lines for a preset, preserving unknown existing keys. */
export function optionsForPreset(preset: string, existing = ""): string {
  const p = FPS_PRESETS[preset] ?? FPS_PRESETS["turbo"];
  const map = new Map<string, string>();
  for (const line of existing.split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) map.set(line.slice(0, i), line.slice(i + 1));
  }
  for (const [k, v] of Object.entries(p.options)) map.set(k, String(v));
  return [...map.entries()].map(([k, v]) => `${k}:${v}`).join("\n") + "\n";
}

export function applyOptionsProfile(gameDir: string, preset: string): { backup: string | null } {
  mkdirSync(gameDir, { recursive: true });
  const path = join(gameDir, "options.txt");
  const backupPath = join(gameDir, "options.txt.ca-backup");
  let existing = "";
  let backup: string | null = null;
  if (existsSync(path)) {
    existing = readFileSync(path, "utf8");
    if (!existsSync(backupPath)) { writeFileSync(backupPath, existing); backup = backupPath; }
  }
  writeFileSync(path, optionsForPreset(preset, existing));
  return { backup };
}

export function restoreOptions(gameDir: string): boolean {
  const backupPath = join(gameDir, "options.txt.ca-backup");
  if (!existsSync(backupPath)) return false;
  writeFileSync(join(gameDir, "options.txt"), readFileSync(backupPath));
  return true;
}

/** Pick the best Modrinth file from a version list (pure, testable). */
export function pickModrinthFile(versions: any[]): { url: string; filename: string; sha1?: string; sha512?: string; versionNumber: string; dependencies: any[] } | null {
  const sorted = [...(versions ?? [])].sort((a, b) =>
    String(b.date_published ?? "").localeCompare(String(a.date_published ?? "")));
  for (const v of sorted) {
    const file = (v.files ?? []).find((f: any) => f.primary) ?? (v.files ?? [])[0];
    if (file?.url && file?.filename) {
      return { url: file.url, filename: file.filename,
        sha1: file.hashes?.sha1, sha512: file.hashes?.sha512,
        versionNumber: v.version_number ?? "", dependencies: v.dependencies ?? [] };
    }
  }
  return null;
}

export async function resolvePerfMod(slug: string, mcVersion: string) {
  const q = new URLSearchParams({
    loaders: JSON.stringify(["fabric"]),
    game_versions: JSON.stringify([mcVersion]),
  });
  const res = await fetch(`https://api.modrinth.com/v2/project/${slug}/version?${q}`, {
    headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`Modrinth indisponível para ${slug} (${res.status})`);
  const picked = pickModrinthFile(await res.json());
  if (picked) return picked;
  // Patch novo (26.4.1) sem ficheiro proprio: o da serie (26.4) serve.
  const m = mcVersion.match(/^(\d+)\.(\d+)\.\d+$/);
  if (m && Number(m[1]) >= 26) return resolvePerfMod(slug, `${m[1]}.${m[2]}`);
  return null;
}

/** Dependencias obrigatorias Modrinth (ex.: cloth-config) recursivas. */
export async function installModrinthDependencies(modsDir: string, file: any,
    mcVersion: string, seen = new Set<string>()): Promise<string[]> {
  const installed: string[] = [];
  for (const dep of file?.dependencies ?? []) {
    if (dep.dependency_type !== "required" || !dep.project_id) continue;
    if (seen.has(dep.project_id)) continue;
    seen.add(dep.project_id);
    const depFile = await resolvePerfMod(dep.project_id, mcVersion);
    if (!depFile) throw new Error(`dependencia Modrinth sem versao para ${mcVersion}: ${dep.project_id}`);
    mkdirSync(modsDir, { recursive: true });
    await download(depFile.url, join(modsDir, depFile.filename), depFile.sha1);
    installed.push(depFile.filename);
    installed.push(...await installModrinthDependencies(modsDir, depFile, mcVersion, seen));
  }
  return installed;
}

/**
 * One-click FPS Boost: Fabric + performance mods into the instance mods folder
 * + optimized options.txt. Returns per-mod results (honest about failures).
 */
export async function installFpsBoost(cfg: Config, mcVersionIn: string, preset = cfg.fpsPreset) {
  const mcVersion = mcVersionOf(mcVersionIn); // perfil Fabric -> MC
  job.kind = "fps-boost"; job.label = `Otimização FPS para ${mcVersion}`;
  job.done = 0; job.total = PERF_MODS.length + 2; job.error = "";
  job.finished = false; job.running = true;
  const results: { slug: string; ok: boolean; detail: string }[] = [];
  try {
    const profileId = await installFabric(cfg, mcVersion);
    job.kind = "fps-boost"; job.running = true; job.finished = false;
    job.total = PERF_MODS.length + 2; job.done = 1;
    const modsDir = join(instanceGameDir(cfg, undefined, profileId), "mods");
    mkdirSync(modsDir, { recursive: true });
    prepareIsolatedGameDir(cfg.gameDir, instanceGameDir(cfg, undefined, profileId));
    for (const mod of PERF_MODS) {
      try {
        const file = await resolvePerfMod(mod.slug, mcVersion);
        if (!file) { results.push({ slug: mod.slug, ok: false, detail: "sem versão compatível" }); }
        else {
          await download(file.url, join(modsDir, file.filename), file.sha1);
          const deps = await installModrinthDependencies(modsDir, file, mcVersion);
          results.push({ slug: mod.slug, ok: true,
            detail: file.filename + (deps.length ? ` + dependencias: ${deps.join(", ")}` : "") });
        }
      } catch (e: any) {
        results.push({ slug: mod.slug, ok: false, detail: String(e?.message ?? e) });
      }
      job.done++;
      job.label = `Otimização: ${mod.name}`;
    }
    const javaMajorBoost = requiredJava(loadProfile(cfg.gameDir, mcVersion)).major;
    quarantineIncompatibleMods(modsDir, mcVersion, javaMajorBoost);
    await ensureModDependencies(modsDir, mcVersion, javaMajorBoost);
    const { backup } = applyOptionsProfile(instanceGameDir(cfg, undefined, profileId), preset);
    job.done++;
    cfg.performance = FPS_PRESETS[preset]?.jvm ?? "turbo";
    cfg.selectedVersion = profileId;
    saveConfig(cfg);
    job.label = "Otimização FPS pronta";
    return { profileId, results, backup };
  } catch (e: any) {
    job.error = String(e?.message ?? e);
    throw e;
  } finally {
    job.running = false; job.finished = true;
  }
}

/** Install official e4mc (Fabric) for hosting singleplayer worlds. */
export async function installHostMod(cfg: Config, mcVersionIn: string) {
  const mcVersion = mcVersionOf(mcVersionIn);
  job.kind = "host-mod"; job.label = `Alojamento singleplayer (e4mc) para ${mcVersion}`;
  job.done = 0; job.total = 2; job.error = ""; job.finished = false; job.running = true;
  try {
    const profileId = await installFabric(cfg, mcVersion);
    job.kind = "host-mod"; job.running = true; job.finished = false; job.total = 2; job.done = 1;
    const file = await resolvePerfMod(HOST_MOD.slug, mcVersion);
    if (!file) throw new Error(`e4mc sem versão Fabric compatível com ${mcVersion}`);
    const modsDir = join(instanceGameDir(cfg, undefined, profileId), "mods");
    mkdirSync(modsDir, { recursive: true });
    const dest = join(modsDir, file.filename);
    await download(file.url, dest, file.sha1);
    job.done = 2; job.label = "Alojamento pronto: abre o mundo → Esc → Abrir para LAN";
    cfg.selectedVersion = profileId; saveConfig(cfg);
    return { profileId, file: file.filename, versionNumber: file.versionNumber, path: dest,
      credit: `e4mc por ${HOST_MOD.author} (${HOST_MOD.license}) via Modrinth`,
      steps: ["JOGAR com o perfil Fabric", "Abre o teu mundo singleplayer", "Esc → Abrir para LAN → Iniciar mundo LAN", "Copia o domínio público do chat e manda aos amigos", "Amigos: Multijogador → Ligação direta → colar domínio"] };
  } catch (e: any) { job.error = String(e?.message ?? e); throw e; }
  finally { job.running = false; job.finished = true; }
}


// ---------- Criar: capas, packs, Vanilla Tweaks, Modrinth/CurseForge ----------
// Original C_A Studios code. Third-party content is downloaded from the
// official Vanilla Tweaks / Modrinth / CurseForge services, never bundled.

export function packFormat(mcVersion: string, kind: "resourcepack" | "datapack"): number {
  const m = String(mcVersion).match(/1\.(\d+)(?:\.(\d+))?/);
  const minor = m ? Number(m[1]) : 21, patch = m?.[2] ? Number(m[2]) : 0;
  if (kind === "resourcepack") {
    if (minor >= 21 && patch >= 4) return 46;
    if (minor >= 21) return 34;
    if (minor === 20 && patch >= 5) return 32;
    if (minor === 20) return 15;
    return 9;
  }
  if (minor >= 21 && patch >= 4) return 61;
  if (minor >= 21) return 48;
  if (minor === 20 && patch >= 5) return 41;
  if (minor === 20) return 15;
  return 10;
}

export function safePackName(raw: string): string {
  const n = String(raw ?? "").trim().replace(/[^\w\- ]/g, "").replace(/\s+/g, "-").slice(0, 48);
  if (!n) throw new Error("dá um nome ao pack");
  return n;
}

/** Minimal PNG encoder (RGBA) for pack.png icons generated in the launcher. */
export function pngEncode(width: number, height: number, rgba: Buffer): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

export function packIconPng(color = "#2fbf71", accent = "#ffd166"): Buffer {
  const S = 64, rgba = Buffer.alloc(S * S * 4);
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = hex(/^#[0-9a-f]{6}$/i.test(color) ? color : "#2fbf71");
  const [ar, ag, ab] = hex(/^#[0-9a-f]{6}$/i.test(accent) ? accent : "#ffd166");
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = (y * S + x) * 4, border = x < 4 || y < 4 || x >= S - 4 || y >= S - 4;
    const star = Math.abs(x - 32) + Math.abs(y - 32) < 14;
    const c = star ? [ar, ag, ab] : border ? [ar, ag, ab] : [r, g, b];
    rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2]; rgba[i + 3] = 255;
  }
  return pngEncode(S, S, rgba);
}

export function enableResourcePack(gameDir: string, fileName: string): void {
  mkdirSync(gameDir, { recursive: true });
  const path = join(gameDir, "options.txt");
  let text = existsSync(path) ? readFileSync(path, "utf8") : "";
  const entry = `file/${fileName}`;
  const m = text.match(/^resourcePacks:\[(.*)\]$/m);
  let list: string[] = [];
  if (m) { try { list = JSON.parse(`[${m[1]}]`); } catch { list = []; } }
  if (!list.includes("vanilla")) list.unshift("vanilla");
  if (!list.includes(entry)) list.push(entry);
  const line = `resourcePacks:${JSON.stringify(list)}`;
  text = m ? text.replace(/^resourcePacks:\[.*\]$/m, line) : text + (text.endsWith("\n") || !text ? "" : "\n") + line + "\n";
  writeFileSync(path, text);
}

export interface PackSpec {
  kind: "resourcepack" | "datapack"; name: string; description?: string;
  mcVersion?: string; world?: string; color?: string;
  menu?: { singleplayer?: string; multiplayer?: string; options?: string; quit?: string };
  splashes?: string[]; welcome?: string; kit?: string[];
  recipe?: { ingredients: string[]; result: string; count?: number };
  commands?: string[];
}

export function buildPackFiles(spec: PackSpec): { name: string; data: Buffer }[] {
  const name = safePackName(spec.name);
  const ns = name.toLowerCase().replace(/-/g, "_").slice(0, 32);
  const mc = spec.mcVersion || "1.21.4";
  const files = [
    { name: "pack.mcmeta", data: Buffer.from(JSON.stringify({ pack: {
      pack_format: packFormat(mc, spec.kind),
      description: String(spec.description || `${name} — criado no C_A Launcher`).slice(0, 120) } }, null, 2)) },
    { name: "pack.png", data: packIconPng(spec.color) },
  ];
  if (spec.kind === "resourcepack") {
    const lang: Record<string, string> = {};
    const menu = spec.menu ?? {};
    if (menu.singleplayer) lang["menu.singleplayer"] = menu.singleplayer.slice(0, 48);
    if (menu.multiplayer) lang["menu.multiplayer"] = menu.multiplayer.slice(0, 48);
    if (menu.options) lang["menu.options"] = menu.options.slice(0, 48);
    if (menu.quit) lang["menu.quit"] = menu.quit.slice(0, 48);
    lang["menu.title"] = name;
    files.push({ name: "assets/minecraft/lang/pt_pt.json", data: Buffer.from(JSON.stringify(lang, null, 2)) });
    files.push({ name: "assets/minecraft/lang/en_us.json", data: Buffer.from(JSON.stringify(lang, null, 2)) });
    const splashes = (spec.splashes ?? []).map((x) => String(x).trim().slice(0, 80)).filter(Boolean).slice(0, 30);
    if (splashes.length) files.push({ name: "assets/minecraft/texts/splashes.txt",
      data: Buffer.from(splashes.join("\n") + "\n") });
  } else {
    const welcome = String(spec.welcome || `Bem-vindo ao ${name}!`).replace(/["\\]/g, "").slice(0, 120);
    files.push({ name: `data/${ns}/function/welcome.mcfunction`, data: Buffer.from(
      `tellraw @a {"text":"★ ${welcome}","color":"gold"}\n`) });
    files.push({ name: "data/minecraft/tags/function/load.json", data: Buffer.from(
      JSON.stringify({ values: [`${ns}:welcome`] }, null, 2)) });
    files.push({ name: `data/${ns}/function/coords.mcfunction`, data: Buffer.from(
      'tellraw @s [{"text":"★ XYZ: ","color":"gold"},{"nbt":"Pos","entity":"@s"}]\n') });
    const kit = (spec.kit ?? []).map((x) => String(x).trim().toLowerCase())
      .filter((x) => /^[a-z0-9_]+(:[a-z0-9_/]+)?$/.test(x)).slice(0, 16);
    if (kit.length) files.push({ name: `data/${ns}/function/kit.mcfunction`, data: Buffer.from(
      kit.map((item) => `give @s ${item.includes(":") ? item : "minecraft:" + item}`).join("\n") + "\n") });
    const cmds = (spec.commands ?? []).map((x) => String(x).trim().replace(/^\//, ""))
      .filter((x) => x && !/[;\n\r]/.test(x)).slice(0, 40);
    if (cmds.length) files.push({ name: `data/${ns}/function/extra.mcfunction`,
      data: Buffer.from(cmds.join("\n") + "\n") });
    if (spec.recipe?.result && spec.recipe.ingredients?.length) {
      const id = (x: string) => { const v = String(x).trim().toLowerCase();
        if (!/^[a-z0-9_]+(:[a-z0-9_/]+)?$/.test(v)) throw new Error(`item inválido: ${x}`);
        return v.includes(":") ? v : `minecraft:${v}`; };
      files.push({ name: `data/${ns}/recipe/criado.json`, data: Buffer.from(JSON.stringify({
        type: "minecraft:crafting_shapeless",
        ingredients: spec.recipe.ingredients.slice(0, 9).map((x) => ({ item: id(x) })),
        result: { id: id(spec.recipe.result), count: Math.min(64, Math.max(1, spec.recipe.count ?? 1)) },
      }, null, 2)) });
    }
  }
  return files;
}

export function createPack(cfg: Config, spec: PackSpec): { path: string; enabled: string } {
  const name = safePackName(spec.name);
  const zip = zipStore(buildPackFiles(spec));
  const gameDir = instanceGameDir(cfg);
  let dest: string, enabled: string;
  if (spec.kind === "resourcepack") {
    dest = join(gameDir, "resourcepacks", `${name}.zip`);
    mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, zip);
    enableResourcePack(gameDir, `${name}.zip`);
    enabled = "Resource pack ativado automaticamente (options.txt). No jogo: Opções → Resource Packs para confirmar.";
  } else {
    if (!spec.world) throw new Error("escolhe um mundo para o datapack");
    const world = spec.world.split(/[\\/]/).pop()!;
    dest = join(gameDir, "saves", world, "datapacks", `${name}.zip`);
    mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, zip);
    enabled = `Datapack no mundo ${world}: entra no mundo e faz /reload (ou /datapack list).`;
  }
  return { path: dest, enabled };
}

// --- Capas (cape) in-game: textura 64x32 desenhada no Launcher, o mod
// Cao_Atrevido renderiza-a no jogador (só tu a vês no teu cliente;
// outros jogadores só a veem se tiverem o mesmo mod+textura). ---
export function validateCapePng(buf: Buffer): { width: number; height: number } {
  if (buf.length < 33 || buf.length > 512 * 1024) throw new Error("capa PNG inválida (tamanho)");
  if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error("capa tem de ser PNG");
  const width = buf.readUInt32BE(16), height = buf.readUInt32BE(20);
  if (![[64, 32], [128, 64], [256, 128]].includes([width, height].join() as any) &&
      !(width === height * 2 && width >= 64 && width <= 256)) {
    throw new Error(`capa tem de ser 64x32 (ou múltiplo), não ${width}x${height}`);
  }
  return { width, height };
}

export function capePaths(cfg: Config) {
  const dir = join(instanceGameDir(cfg), "config");
  return { dir, png: join(dir, "cao-cape.png"), json: join(dir, "cao-cape.json") };
}

export function saveCape(cfg: Config, pngBase64: string): { path: string; modPath: string } {
  const buf = Buffer.from(String(pngBase64).replace(/^data:image\/png;base64,/, ""), "base64");
  validateCapePng(buf);
  const { dir, png, json } = capePaths(cfg);
  mkdirSync(dir, { recursive: true });
  writeFileSync(png, buf);
  writeFileSync(json, JSON.stringify({ enabled: true, account: cfg.activeAccount }, null, 2));
  const modPath = installCaMod(cfg, "cao-atrevido-hud");
  return { path: png, modPath };
}

export function capeState(cfg: Config) {
  const { png, json } = capePaths(cfg);
  let enabled = false;
  try { enabled = JSON.parse(readFileSync(json, "utf8")).enabled === true; } catch { /* none */ }
  return { exists: existsSync(png), enabled: enabled && existsSync(png),
    note: "A capa aparece in-game no teu jogador (mod Cao_Atrevido). Outros só a veem se tiverem o mesmo mod e textura — não é uma capa oficial Mojang." };
}

export function removeCape(cfg: Config): boolean {
  const { png, json } = capePaths(cfg);
  let removed = false;
  for (const f of [png, json]) if (existsSync(f)) { rmSync(f); removed = true; }
  return removed;
}

// --- Vanilla Tweaks (vanillatweaks.net): picker + download automáticos ---
export const VT_TYPES = {
  datapacks: { file: "dpcategories", endpoint: "zipdatapacks", label: "Data Packs" },
  resourcepacks: { file: "rpcategories", endpoint: "zipresourcepacks", label: "Resource Packs" },
  craftingtweaks: { file: "ctcategories", endpoint: "zipcraftingtweaks", label: "Crafting Tweaks" },
} as const;
export type VtType = keyof typeof VT_TYPES;

export function vtVersion(mcVersion: string): string {
  const m = String(mcVersion).match(/1\.(\d+)/);
  if (!m) throw new Error(`versão Minecraft inválida: ${mcVersion}`);
  return `1.${m[1]}`;
}

export function flattenVtCategories(data: any): { category: string; packs: any[] }[] {
  const out: { category: string; packs: any[] }[] = [];
  const walk = (cats: any[], prefix: string) => {
    for (const c of cats ?? []) {
      const cat = prefix ? `${prefix}` : String(c.category ?? "");
      const packs = (c.packs ?? []).map((p: any) => ({
        name: String(p.name), display: String(p.display ?? p.name),
        description: String(p.description ?? "").replace(/<[^>]+>/g, "").slice(0, 240),
        category: String(c.category ?? cat), version: String(p.version ?? ""),
      }));
      if (packs.length) out.push({ category: String(c.category ?? cat), packs });
      walk(c.categories ?? [], cat);
    }
  };
  walk(data?.categories ?? [], "");
  return out;
}

export async function fetchVtCategories(type: VtType, mcVersion: string) {
  const v = vtVersion(mcVersion);
  const res = await fetch(`https://vanillatweaks.net/assets/resources/json/${v}/${VT_TYPES[type].file}.json`,
    { headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!res.ok) throw new Error(`Vanilla Tweaks sem lista para ${v} (${res.status}) — escolhe outra versão`);
  return { version: v, type, categories: flattenVtCategories(await res.json()) };
}

/** packs: { Categoria: ["nome", ...] } — nomes internos do Vanilla Tweaks. */
export async function installVanillaTweaks(cfg: Config, type: VtType, mcVersion: string,
    packs: Record<string, string[]>, world?: string) {
  const clean: Record<string, string[]> = {};
  let count = 0;
  for (const [cat, names] of Object.entries(packs ?? {})) {
    const list = (names ?? []).map(String).filter(Boolean).slice(0, 200);
    if (list.length) { clean[cat] = list; count += list.length; }
  }
  if (!count) throw new Error("escolhe pelo menos um tweak");
  const v = vtVersion(mcVersion);
  const body = new URLSearchParams({ packs: JSON.stringify(clean), version: v });
  const res = await fetch(`https://vanillatweaks.net/assets/server/${VT_TYPES[type].endpoint}.php`, {
    method: "POST", body, headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!res.ok) throw new Error(`Vanilla Tweaks recusou (${res.status})`);
  const answer = await res.json().catch(() => null);
  if (!answer?.link) throw new Error("Vanilla Tweaks não devolveu link de download");
  const link = String(answer.link).replace(/\\\//g, "/");
  const dl = await fetch(`https://vanillatweaks.net${link.startsWith("/") ? link : "/" + link}`,
    { headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!dl.ok) throw new Error(`download Vanilla Tweaks falhou (${dl.status})`);
  const zip = Buffer.from(await dl.arrayBuffer());
  const fileName = link.split("/").pop() || "VanillaTweaks.zip";
  const gameDir = instanceGameDir(cfg);
  const installed: string[] = [];
  if (type === "resourcepacks") {
    const dest = join(gameDir, "resourcepacks", fileName);
    mkdirSync(dirname(dest), { recursive: true }); writeFileSync(dest, zip);
    enableResourcePack(gameDir, fileName);
    installed.push(dest);
  } else {
    if (!world) throw new Error("escolhe um mundo para os datapacks Vanilla Tweaks");
    const safeWorld = world.split(/[\\/]/).pop()!;
    const dir = join(gameDir, "saves", safeWorld, "datapacks");
    mkdirSync(dir, { recursive: true });
    // Datapack bundle is UNZIP_ME: inner zips are the real datapacks.
    let inner: { name: string; data: Buffer }[] = [];
    try { inner = unzipEntries(zip).filter((e) => e.name.toLowerCase().endsWith(".zip")); } catch { inner = []; }
    if (inner.length) {
      for (const e of inner) {
        const dest = join(dir, e.name.split("/").pop()!);
        writeFileSync(dest, e.data); installed.push(dest);
      }
    } else {
      const dest = join(dir, fileName); writeFileSync(dest, zip); installed.push(dest);
    }
  }
  return { count, files: installed, fileName,
    note: type === "resourcepacks" ? "Ativado automaticamente em options.txt."
      : "Entra no mundo e faz /reload para ativar." };
}

// --- Modrinth: pesquisar + instalar (API pública, sem chave) ---
export function modrinthFacets(type: string, mcVersion?: string, loader?: string): string {
  const facets: string[][] = [];
  if (["mod", "resourcepack", "datapack", "shader", "modpack"].includes(type)) facets.push([`project_type:${type}`]);
  if (mcVersion) facets.push([`versions:${mcVersion}`]);
  if (loader && type === "mod") facets.push([`categories:${loader}`]);
  return JSON.stringify(facets);
}

export function normalizeModrinthHit(h: any) {
  return { slug: String(h.slug), title: String(h.title), description: String(h.description ?? "").slice(0, 200),
    type: String(h.project_type), downloads: Number(h.downloads ?? 0),
    icon: h.icon_url ?? null, url: `https://modrinth.com/${h.project_type}/${h.slug}` };
}

export async function searchModrinth(query: string, type = "mod", mcVersion = "", loader = "fabric") {
  const q = new URLSearchParams({ query: String(query).slice(0, 80), limit: "24",
    facets: modrinthFacets(type, mcVersion || undefined, loader || undefined) });
  const res = await fetch(`https://api.modrinth.com/v2/search?${q}`,
    { headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!res.ok) throw new Error(`Modrinth indisponível (${res.status})`);
  const data = await res.json();
  return { hits: (data.hits ?? []).map(normalizeModrinthHit), total: data.total_hits ?? 0 };
}

export async function installModrinth(cfg: Config, slug: string, type: string,
    mcVersion: string, world?: string) {
  if (type === "modpack") return installModpack(cfg, slug, mcVersion);
  const loaders = type === "mod" ? ["fabric"] : type === "datapack" ? ["datapack"] :
    type === "resourcepack" ? ["minecraft"] : type === "shader" ? ["iris", "optifine"] : [];
  const q = new URLSearchParams({ game_versions: JSON.stringify([mcVersion]) });
  if (loaders.length) q.set("loaders", JSON.stringify(loaders));
  const res = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/version?${q}`,
    { headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!res.ok) throw new Error(`Modrinth indisponível (${res.status})`);
  const file = pickModrinthFile(await res.json());
  if (!file) throw new Error(`sem versão compatível com ${mcVersion}`);
  const gameDir = instanceGameDir(cfg);
  let dest: string;
  if (type === "mod") dest = join(gameDir, "mods", file.filename);
  else if (type === "resourcepack") dest = join(gameDir, "resourcepacks", file.filename);
  else if (type === "shader") dest = join(gameDir, "shaderpacks", file.filename);
  else if (type === "datapack") {
    if (!world) throw new Error("escolhe um mundo para o datapack");
    dest = join(gameDir, "saves", world.split(/[\\/]/).pop()!, "datapacks", file.filename);
  } else throw new Error(`tipo não instalável aqui: ${type} (abre no Modrinth)`);
  mkdirSync(dirname(dest), { recursive: true });
  await download(file.url, dest, file.sha1);
  const dependencies = type === "mod"
    ? await installModrinthDependencies(join(gameDir, "mods"), file, mcVersion) : [];
  if (type === "resourcepack") enableResourcePack(gameDir, file.filename);
  return { path: dest, file: file.filename, versionNumber: file.versionNumber, dependencies };
}


// --- Modrinth modpacks (.mrpack): pesquisar + instalar em instancia propria ---
// Formato oficial Modrinth: zip com modrinth.index.json (files com hashes
// sha1/sha512 + downloads, dependencies minecraft/fabric-loader/forge/
// neoforge/quilt-loader) e overrides/ + client-overrides/. Ficheiros sao
// descarregados das URLs do indice e verificados por SHA1; nada e
// redistribuido pelo C_A. Caminhos fora da instancia sao recusados.

export function isSafePackPath(raw: string): boolean {
  const p = String(raw ?? "").replace(/\\/g, "/");
  if (!p || p.startsWith("/") || /^[a-zA-Z]:/.test(p) || p.includes("\0")) return false;
  return p.split("/").every((seg) => seg !== "" && seg !== "." && seg !== "..");
}

export function parseMrpackIndex(buf: Buffer): any {
  const entry = unzipEntries(buf).find((e) => e.name === "modrinth.index.json");
  if (!entry) throw new Error("modpack invalido: falta modrinth.index.json");
  const idx = JSON.parse(entry.data.toString("utf8"));
  if (idx.game !== "minecraft" || !idx.dependencies?.minecraft)
    throw new Error("modpack invalido: sem dependencia minecraft");
  if (!Array.isArray(idx.files)) idx.files = [];
  for (const f of idx.files) {
    if (!isSafePackPath(f.path)) throw new Error(`modpack recusado: caminho inseguro ${f.path}`);
    if (!Array.isArray(f.downloads) || !f.downloads.length)
      throw new Error(`modpack invalido: ${f.path} sem downloads`);
  }
  return idx;
}

/** Files for this (client) side: skip env.client === "unsupported". */
export function mrpackClientFiles(idx: any): any[] {
  return (idx.files ?? []).filter((f: any) => f.env?.client !== "unsupported");
}

export function mrpackLoader(idx: any): { loader: string; version: string; minecraft: string } {
  const d = idx.dependencies ?? {};
  const minecraft = String(d.minecraft);
  for (const key of ["fabric-loader", "quilt-loader", "neoforge", "forge"]) {
    if (d[key]) return { loader: key.replace("-loader", ""), version: String(d[key]), minecraft };
  }
  return { loader: "vanilla", version: "", minecraft };
}

export function modpackInstanceName(name: string, existing: string[], slug?: string,
    instances: any[] = []): string {
  const same = slug ? instances.find((i) => i.modpack === slug) : null;
  if (same) return same.name; // atualizar o mesmo modpack reutiliza a instancia
  const base = String(name || slug || "Modpack").replace(/[^\w\- ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 48) || "Modpack";
  if (!existing.includes(base)) return base;
  for (let n = 2; n < 100; n++) if (!existing.includes(`${base} ${n}`)) return `${base} ${n}`;
  return `${base} ${Date.now()}`;
}

async function downloadAny(urls: string[], dest: string, sha1Expected?: string): Promise<void> {
  let last: any = null;
  for (const url of urls) {
    try { await download(url, dest, sha1Expected); return; }
    catch (e) { last = e; try { rmSync(dest, { force: true }); } catch { /* */ } }
  }
  throw last ?? new Error(`download falhou: ${dest}`);
}

export interface MrpackHooks {
  installProfile?: (cfg: Config, idx: any) => Promise<string>;
  fetchFile?: (urls: string[], dest: string, sha1?: string) => Promise<void>;
  baseDir?: string; // tests: instance root override
}

export async function installMrpackBuffer(cfg: Config, buf: Buffer,
    slug = "", hooks: MrpackHooks = {}) {
  const idx = parseMrpackIndex(buf);
  const { loader, version: loaderVersion, minecraft } = mrpackLoader(idx);
  job.kind = "modpack"; job.label = `A instalar modpack ${idx.name ?? slug}`;
  job.done = 0; job.error = ""; job.finished = false; job.running = true;
  try {
    const profileId = hooks.installProfile
      ? await hooks.installProfile(cfg, idx)
      : loader === "fabric" ? await installFabric(cfg, minecraft, loaderVersion)
      : loader === "quilt" ? await installQuilt(cfg, minecraft, loaderVersion)
      : loader === "forge" || loader === "neoforge"
        ? await installForgeLike(cfg, loader, minecraft, loaderVersion)
      : (await installVersion(cfg, minecraft), minecraft);
    const name = modpackInstanceName(idx.name, cfg.instances.map((i) => i.name), slug, cfg.instances);
    const instDir = hooks.baseDir
      ? join(hooks.baseDir, name.replace(/[^\w\- ]/g, "_"))
      : join(configDir(), "instances", name.replace(/[^\w\- ]/g, "_"));
    mkdirSync(instDir, { recursive: true });
    const files = mrpackClientFiles(idx);
    job.total = files.length + 1; job.done = 0;
    const installedPaths: string[] = [];
    const queue = [...files];
    const fetchFile = hooks.fetchFile ?? downloadAny;
    const workers = Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const f = queue.shift()!;
        const dest = join(instDir, ...String(f.path).split("/"));
        mkdirSync(dirname(dest), { recursive: true });
        await fetchFile(f.downloads, dest, f.hashes?.sha1);
        installedPaths.push(String(f.path));
        job.done++; job.label = `Modpack ${idx.name}: ${job.done}/${files.length}`;
      }
    });
    await Promise.all(workers);
    // overrides/ then client-overrides/ (client wins); server-overrides skipped.
    let overrides = 0;
    for (const prefix of ["overrides/", "client-overrides/"]) {
      for (const e of unzipEntries(buf)) {
        if (!e.name.startsWith(prefix)) continue;
        const rel = e.name.slice(prefix.length);
        if (!rel || !isSafePackPath(rel)) continue;
        const dest = join(instDir, ...rel.split("/"));
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, e.data); overrides++;
        if (!installedPaths.includes(rel)) installedPaths.push(rel);
      }
    }
    // Update cleanup: delete files the previous version installed that are gone now.
    const manifestPath = join(instDir, "ca-modpack.json");
    try {
      const prev = JSON.parse(readFileSync(manifestPath, "utf8"));
      for (const old of prev.files ?? []) {
        if (!installedPaths.includes(old) && isSafePackPath(old))
          rmSync(join(instDir, ...String(old).split("/")), { force: true });
      }
    } catch { /* first install */ }
    writeFileSync(manifestPath, JSON.stringify({
      slug, name: idx.name, versionId: idx.versionId, minecraft, loader, loaderVersion,
      profileId, files: installedPaths.sort(),
    }, null, 2));
    const record = { name, version: profileId, loader, minecraft, source: "modrinth",
      ...(slug ? { modpack: slug } : {}),
      ...(idx.versionId ? { modpackVersion: String(idx.versionId) } : {}) };
    const at = cfg.instances.findIndex((i) => i.name === name);
    if (at >= 0) cfg.instances[at] = record; else cfg.instances.push(record);
    cfg.activeInstance = name;
    cfg.selectedVersion = profileId;
    if (!hooks.baseDir) saveConfig(cfg);
    job.done = job.total; job.label = `Modpack ${idx.name} instalado`;
    return { instance: name, profileId, minecraft, loader, loaderVersion,
      versionId: idx.versionId ?? "", files: files.length, overrides, dir: instDir,
      note: "Instancia propria criada e ativa. JOGAR arranca este modpack; " +
        "a otimizacao automatica nao mexe nos mods do modpack." };
  } catch (e: any) {
    job.error = String(e?.message ?? e);
    throw e;
  } finally { job.running = false; job.finished = true; }
}

export async function installModpack(cfg: Config, slug: string, mcVersion = "") {
  const q = new URLSearchParams();
  if (mcVersion) q.set("game_versions", JSON.stringify([mcVersion]));
  const res = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(slug)}/version?${q}`,
    { headers: { "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!res.ok) throw new Error(`Modrinth indisponivel (${res.status})`);
  const versions = (await res.json()).filter((v: any) =>
    (v.files ?? []).some((f: any) => String(f.filename).endsWith(".mrpack")));
  const file = pickModrinthFile(versions);
  if (!file || !file.filename.endsWith(".mrpack"))
    throw new Error(`sem modpack .mrpack${mcVersion ? ` para ${mcVersion}` : ""}: ${slug}`);
  const cache = join(configDir(), "cache", file.filename.split(/[\\/]/).pop()!);
  await download(file.url, cache, file.sha1);
  return installMrpackBuffer(cfg, readFileSync(cache), slug);
}

export async function installModpackFile(cfg: Config, path: string) {
  if (!String(path).toLowerCase().endsWith(".mrpack"))
    throw new Error("ficheiro .mrpack esperado");
  return installMrpackBuffer(cfg, readFileSync(path), "");
}

// --- CurseForge: API oficial exige chave própria (console.curseforge.com).
// A chave fica só local (600), nunca no repo/config/partilha. Sem chave,
// só link para pesquisar no site oficial. ---
export const CURSEFORGE_CONSOLE_URL = "https://console.curseforge.com/";
const curseKeyPath = () => join(configDir(), "curseforge-key.txt");
export function curseForgeKeyState() {
  return { hasKey: existsSync(curseKeyPath()),
    note: "A API do CurseForge exige uma chave própria gratuita (console.curseforge.com). Cola-a aqui: fica só neste aparelho, nunca é partilhada nem vai para o GitHub. Sem chave, usa o botão para pesquisar no site oficial." };
}
export function saveCurseForgeKey(key: string): void {
  const k = String(key ?? "").trim();
  if (k.length < 10 || k.length > 200 || /\s/.test(k)) throw new Error("chave CurseForge inválida");
  mkdirSync(configDir(), { recursive: true });
  writeFileSync(curseKeyPath(), k, { mode: 0o600 });
  try { chmodSync(curseKeyPath(), 0o600); } catch { /* windows */ }
}
function readCurseForgeKey(): string {
  try { return readFileSync(curseKeyPath(), "utf8").trim(); } catch { return ""; }
}

export async function searchCurseForge(query: string, mcVersion = "") {
  const key = readCurseForgeKey();
  if (!key) return { needsKey: true, hits: [], consoleUrl: CURSEFORGE_CONSOLE_URL,
    websiteSearch: `https://www.curseforge.com/minecraft/search?search=${encodeURIComponent(query)}`,
    note: curseForgeKeyState().note };
  const q = new URLSearchParams({ gameId: "432", searchFilter: String(query).slice(0, 80),
    pageSize: "24", sortField: "2", sortOrder: "desc" });
  if (mcVersion) q.set("gameVersion", mcVersion);
  const res = await fetch(`https://api.curseforge.com/v1/mods/search?${q}`,
    { headers: { "x-api-key": key, "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (res.status === 401 || res.status === 403) throw new Error("chave CurseForge recusada — verifica em console.curseforge.com");
  if (!res.ok) throw new Error(`CurseForge indisponível (${res.status})`);
  const data = await res.json();
  return { needsKey: false, hits: (data.data ?? []).map((m: any) => ({
    id: m.id, slug: String(m.slug), title: String(m.name),
    description: String(m.summary ?? "").slice(0, 200), downloads: Number(m.downloadCount ?? 0),
    icon: m.logo?.thumbnailUrl ?? null, url: m.links?.websiteUrl ?? `https://www.curseforge.com/minecraft/mc-mods/${m.slug}`,
  })) };
}

export async function installCurseForge(cfg: Config, modId: number, mcVersion: string) {
  const key = readCurseForgeKey();
  if (!key) throw new Error("precisas da tua chave CurseForge (grátis em console.curseforge.com)");
  const q = new URLSearchParams({ gameVersion: mcVersion, modLoaderType: "4", pageSize: "10" });
  const res = await fetch(`https://api.curseforge.com/v1/mods/${Number(modId)}/files?${q}`,
    { headers: { "x-api-key": key, "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!res.ok) throw new Error(`CurseForge indisponível (${res.status})`);
  const files = (await res.json()).data ?? [];
  const file = files.find((f: any) => f.downloadUrl) ?? files[0];
  if (!file) throw new Error(`sem ficheiro Fabric para ${mcVersion}`);
  if (!file.downloadUrl) throw new Error("o autor desligou downloads por API — descarrega no site oficial do CurseForge");
  const dest = join(instanceGameDir(cfg), "mods", String(file.fileName).split(/[\\/]/).pop()!);
  mkdirSync(dirname(dest), { recursive: true });
  await download(file.downloadUrl, dest);
  return { path: dest, file: file.fileName };
}


// --- Perfis persistentes + importar modpacks de outros launchers (2.2.3) ---
// Um "perfil" e uma instancia propria e persistente: pasta separada em
// configDir()/instances/<nome> (mods, config, saves, options proprios) +
// registo guardado no config.json. Sobrevive a fechar o Launcher e a
// apagar o ficheiro descarregado, porque o programa se instala no PC
// (ver installApp) e os dados vivem em configDir(), nunca nos Downloads.
// Formatos importaveis de outros launchers:
//  - Modrinth .mrpack (ja existia; --import-modpack tambem aceita)
//  - CurseForge: zip exportado (manifest.json + overrides/) e pasta de
//    instancia da app CurseForge. Os mods referenciados no manifest so
//    descarregam pela API oficial com a chave propria do utilizador
//    (gratis, so local); sem chave importa os overrides e diz quantos
//    mods faltam - nunca finge que ficou completo.
//  - Prism Launcher / MultiMC: zip exportado ou pasta de instancia
//    (instance.cfg + mmc-pack.json + .minecraft/ com os mods incluidos).
//  - Zip generico com mods/ (+config/...) de qualquer launcher, e pasta
//    .minecraft. A versao vem do pack ou de --mc / campo na janela.
// Seguranca: caminhos fora do perfil recusados, ficheiros de conta de
// outros launchers (launcher_accounts.json etc.) nunca sao copiados,
// symlinks ignorados, pastas pesadas do jogo base (libraries/versions/
// assets/logs) nao sao duplicadas - o perfil usa as do gameDir principal.

export interface ProfileRecord {
  name: string; version: string; modpack?: string; modpackVersion?: string;
  loader?: string; minecraft?: string; source?: string;
}

export function profileDir(name: string, baseDir?: string): string {
  return join(baseDir ?? join(configDir(), "instances"),
    name.replace(/[^\w\- ]/g, "_"));
}

export function listProfiles(cfg: Config) {
  return cfg.instances.map((i) => ({ ...i, dir: profileDir(i.name),
    active: i.name === cfg.activeInstance }));
}

export function upsertProfile(cfg: Config, record: ProfileRecord, baseDir?: string) {
  const at = cfg.instances.findIndex((i) => i.name === record.name);
  if (at >= 0) cfg.instances[at] = { ...cfg.instances[at], ...record };
  else cfg.instances.push(record);
  cfg.activeInstance = record.name;
  cfg.selectedVersion = record.version;
  mkdirSync(profileDir(record.name, baseDir), { recursive: true });
  if (!baseDir) saveConfig(cfg);
  return record;
}

/** Criar perfil manual (versao/perfil ja instalado ou versao Mojang). */
export function createProfile(cfg: Config, name: string, version: string,
    opts: { loader?: string; minecraft?: string; baseDir?: string } = {}) {
  const clean = String(name ?? "").replace(/[^\w\- ]/g, " ").replace(/\s+/g, " ")
    .trim().slice(0, 48);
  if (!clean) throw new Error("nome de perfil invalido");
  if (!String(version ?? "").trim()) throw new Error("versao em falta para o perfil");
  const unique = modpackInstanceName(clean, cfg.instances.map((i) => i.name));
  return upsertProfile(cfg, { name: unique, version: String(version).trim(),
    loader: opts.loader ?? "", minecraft: opts.minecraft ?? mcVersionOf(String(version)),
    source: "manual" }, opts.baseDir);
}

export function selectProfile(cfg: Config, name: string) {
  if (!name || name === "Principal") {
    cfg.activeInstance = ""; saveConfig(cfg);
    return { activeInstance: "", note: "Perfil principal ativo." };
  }
  const inst = cfg.instances.find((i) => i.name === name);
  if (!inst) throw new Error(`perfil nao existe: ${name}`);
  cfg.activeInstance = inst.name; cfg.selectedVersion = inst.version;
  saveConfig(cfg);
  return { activeInstance: inst.name, version: inst.version,
    note: `Perfil ${inst.name} ativo (guardado; fica assim ao reabrir).` };
}

/** Apaga o registo do perfil. Os ficheiros so vao com apagarFicheiros. */
export function deleteProfile(cfg: Config, name: string, apagarFicheiros = false,
    baseDir?: string) {
  const at = cfg.instances.findIndex((i) => i.name === name);
  if (at < 0) throw new Error(`perfil nao existe: ${name}`);
  cfg.instances.splice(at, 1);
  if (cfg.activeInstance === name) cfg.activeInstance = "";
  let filesRemoved = false;
  if (apagarFicheiros) {
    rmSync(profileDir(name, baseDir), { recursive: true, force: true });
    filesRemoved = true;
  }
  if (!baseDir) saveConfig(cfg);
  return { deleted: name, filesRemoved,
    note: filesRemoved ? "Perfil e ficheiros apagados."
      : "Perfil removido da lista; os ficheiros ficaram guardados na pasta do perfil." };
}

const IMPORT_SKIP_DIRS = new Set(["libraries", "versions", "assets", "logs",
  "crash-reports", ".fabric", "natives", "runtime", "cache", ".git"]);
const IMPORT_SKIP_FILES = new Set(["launcher_accounts.json",
  "launcher_profiles.json", "launcher_msa_credentials.bin", "usercache.json",
  "usernamecache.json", ".ca-modpack.json"]);

export function importRelAllowed(rel: string): boolean {
  const parts = String(rel).replace(/\\/g, "/").split("/").filter(Boolean);
  if (!parts.length || !isSafePackPath(parts.join("/"))) return false;
  if (parts.some((seg) => IMPORT_SKIP_DIRS.has(seg.toLowerCase()))) return false;
  if (IMPORT_SKIP_FILES.has(parts[parts.length - 1].toLowerCase())) return false;
  return true;
}

/** Que formato e este conjunto de caminhos (zip ou pasta)? Puro/testavel. */
export function detectImportFormat(paths: string[]): string {
  const norm = paths.map((p) => String(p).replace(/\\/g, "/").replace(/^\.\//, ""));
  const has = (suffix: string) => norm.some((p) => p === suffix || p.endsWith("/" + suffix));
  if (has("modrinth.index.json")) return "modrinth";
  if (has("mmc-pack.json") || has("instance.cfg")) return "prism-multimc";
  if (has("manifest.json")) return "curseforge";
  if (norm.some((p) => /(^|\/)mods\/[^/]+\.jar(\.disabled)?$/i.test(p))) return "generic";
  if (norm.some((p) => /(^|\/)(config|resourcepacks|shaderpacks|saves)\//.test(p)))
    return "generic";
  return "unknown";
}

/** manifest.json do CurseForge -> dados do pack. Puro/testavel. */
export function parseCurseForgeManifest(raw: any) {
  const m = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!m || m.manifestType !== "minecraftModpack" || !m.minecraft?.version)
    throw new Error("manifest CurseForge invalido (sem minecraftModpack/versao)");
  const loaderId = String(m.minecraft.modLoaders?.[0]?.id ?? "");
  const lm = loaderId.match(/^(forge|fabric|neoforge|quilt)-(.+)$/i);
  return {
    name: String(m.name ?? "Modpack CurseForge"),
    version: String(m.version ?? ""),
    minecraft: String(m.minecraft.version),
    loader: lm ? lm[1].toLowerCase() : "vanilla",
    loaderVersion: lm ? lm[2] : "",
    overrides: String(m.overrides ?? "overrides"),
    files: (Array.isArray(m.files) ? m.files : [])
      .filter((f: any) => Number(f?.projectID) > 0 && Number(f?.fileID) > 0)
      .map((f: any) => ({ projectID: Number(f.projectID), fileID: Number(f.fileID),
        required: f.required !== false })),
  };
}

/** mmc-pack.json (Prism/MultiMC) + instance.cfg -> dados. Puro/testavel. */
export function parseMmcPack(raw: any, instanceCfg = "") {
  const pack = typeof raw === "string" ? JSON.parse(raw) : raw;
  const comps = Array.isArray(pack?.components) ? pack.components : [];
  const byUid = (uid: string) => comps.find((c: any) => c?.uid === uid)?.version ?? "";
  const minecraft = String(byUid("net.minecraft") ?? "");
  if (!minecraft) throw new Error("mmc-pack.json invalido (sem net.minecraft)");
  const loaders: [string, string][] = [
    ["fabric", "net.fabricmc.fabric-loader"],
    ["quilt", "org.quiltmc.quilt-loader"],
    ["neoforge", "net.neoforged"],
    ["forge", "net.minecraftforge"],
  ];
  let loader = "vanilla", loaderVersion = "";
  for (const [name, uid] of loaders) {
    const v = byUid(uid);
    if (v) { loader = name; loaderVersion = String(v); break; }
  }
  const nameMatch = String(instanceCfg).match(/^name=(.+)$/m);
  return { name: (nameMatch?.[1] ?? "Modpack Prism/MultiMC").trim(),
    minecraft, loader, loaderVersion };
}

export async function installLoaderProfile(cfg: Config, loader: string,
    minecraft: string, loaderVersion = ""): Promise<string> {
  if (loader === "fabric") return installFabric(cfg, minecraft, loaderVersion || undefined);
  if (loader === "quilt") return installQuilt(cfg, minecraft, loaderVersion || undefined);
  if (loader === "forge" || loader === "neoforge") {
    if (!loaderVersion) throw new Error(`versao do ${loader} em falta no pack`);
    return installForgeLike(cfg, loader, minecraft, loaderVersion);
  }
  await installVersion(cfg, minecraft);
  return minecraft;
}

export interface ImportHooks {
  installProfile?: (cfg: Config, loader: string, minecraft: string,
    loaderVersion: string) => Promise<string>;
  fetchCurseFile?: (projectID: number, fileID: number, modsDir: string) => Promise<string>;
  baseDir?: string;
}

async function fetchCurseForgePackFile(projectID: number, fileID: number,
    modsDir: string): Promise<string> {
  const key = readCurseForgeKey();
  if (!key) throw new Error("sem-chave");
  const res = await fetch(
    `https://api.curseforge.com/v1/mods/${projectID}/files/${fileID}`,
    { headers: { "x-api-key": key, "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!res.ok) throw new Error(`CurseForge ${res.status}`);
  const file = (await res.json())?.data;
  if (!file?.downloadUrl)
    throw new Error("autor desligou downloads por API");
  const name = basename(String(file.fileName ?? `${fileID}.jar`));
  mkdirSync(modsDir, { recursive: true });
  await download(file.downloadUrl, join(modsDir, name));
  return name;
}

/** Escreve entradas (rel -> dados) no perfil, com as regras de seguranca. */
function writeImportedEntries(dir: string, entries: { rel: string; data: Buffer }[]) {
  let written = 0, mods = 0;
  for (const e of entries) {
    if (!importRelAllowed(e.rel)) continue;
    const dest = join(dir, ...e.rel.split("/"));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, e.data);
    written++;
    if (/^mods\/[^/]+\.jar$/i.test(e.rel)) mods++;
  }
  return { written, mods };
}

function finishImport(cfg: Config, meta: { name: string; loader: string;
    loaderVersion: string; minecraft: string; source: string; version?: string },
    profileId: string, dir: string, stats: any, hooks: ImportHooks) {
  const record: ProfileRecord = { name: meta.name, version: profileId,
    loader: meta.loader, minecraft: meta.minecraft, source: meta.source,
    ...(meta.version ? { modpackVersion: meta.version } : {}) };
  upsertProfile(cfg, record, hooks.baseDir);
  writeFileSync(join(dir, "ca-profile.json"), JSON.stringify({
    ...record, loaderVersion: meta.loaderVersion, importedAt: new Date().toISOString(),
    ...stats,
  }, null, 2));
  return { profile: meta.name, instance: meta.name, profileId,
    minecraft: meta.minecraft, loader: meta.loader,
    loaderVersion: meta.loaderVersion, source: meta.source, dir, ...stats };
}

/** Importar um ficheiro de modpack de outro launcher (.mrpack/.zip). */
export async function importModpackFile(cfg: Config, path: string,
    opts: { mcVersion?: string; name?: string } = {}, hooks: ImportHooks = {}) {
  const buf = readFileSync(path);
  const entries = unzipEntries(buf);
  if (entries.length > 30000) throw new Error("pack demasiado grande (demasiados ficheiros)");
  const names = entries.map((e) => e.name.replace(/\\/g, "/"));
  const format = detectImportFormat(names);
  if (format === "modrinth") return installMrpackBuffer(cfg, buf, "", hooks as any);
  const installProfile = hooks.installProfile ??
    ((c: Config, loader: string, mc: string, lv: string) =>
      installLoaderProfile(c, loader, mc, lv));

  if (format === "curseforge") {
    const manifestEntry = entries.find((e) =>
      e.name.replace(/\\/g, "/").endsWith("manifest.json"))!;
    const prefix = manifestEntry.name.replace(/\\/g, "/").slice(0, -"manifest.json".length);
    const meta = parseCurseForgeManifest(manifestEntry.data.toString("utf8"));
    const profileId = await installProfile(cfg, meta.loader, meta.minecraft, meta.loaderVersion);
    const name = modpackInstanceName(opts.name || meta.name,
      cfg.instances.map((i) => i.name));
    const dir = profileDir(name, hooks.baseDir);
    mkdirSync(dir, { recursive: true });
    const overridesPrefix = `${prefix}${meta.overrides}/`;
    const stats = writeImportedEntries(dir, entries
      .filter((e) => e.name.replace(/\\/g, "/").startsWith(overridesPrefix))
      .map((e) => ({ rel: e.name.replace(/\\/g, "/").slice(overridesPrefix.length),
        data: e.data })));
    // Mods referenciados: API oficial CurseForge com a chave do utilizador.
    let downloaded = 0; const missing: string[] = [];
    const fetchFile = hooks.fetchCurseFile ?? fetchCurseForgePackFile;
    for (const f of meta.files) {
      try { await fetchFile(f.projectID, f.fileID, join(dir, "mods")); downloaded++; }
      catch { missing.push(`${f.projectID}/${f.fileID}`); }
    }
    const result = finishImport(cfg, { name, loader: meta.loader,
      loaderVersion: meta.loaderVersion, minecraft: meta.minecraft,
      source: "curseforge", version: meta.version }, profileId, dir,
      { files: stats.written, modsInOverrides: stats.mods, modsDownloaded: downloaded,
        modsMissing: missing.length }, hooks);
    return { ...result, complete: missing.length === 0,
      note: missing.length === 0
        ? "Perfil CurseForge importado e ativo. JOGAR arranca este perfil."
        : `Perfil criado com os overrides, mas faltam ${missing.length} mods do ` +
          "CurseForge: a API oficial exige a tua chave gratuita " +
          "(console.curseforge.com, fica so neste PC) ou o autor desligou " +
          "downloads por API. Cola a chave e importa outra vez, ou mete os " +
          "jars em mods/ do perfil. Nao esta completo ainda." };
  }

  if (format === "prism-multimc") {
    const mmc = entries.find((e) => e.name.replace(/\\/g, "/").endsWith("mmc-pack.json"));
    const cfgEntry = entries.find((e) => e.name.replace(/\\/g, "/").endsWith("instance.cfg"));
    if (!mmc) throw new Error("instancia Prism/MultiMC sem mmc-pack.json");
    const meta = parseMmcPack(mmc.data.toString("utf8"),
      cfgEntry?.data.toString("utf8") ?? "");
    const profileId = await installProfile(cfg, meta.loader, meta.minecraft, meta.loaderVersion);
    const name = modpackInstanceName(opts.name || meta.name,
      cfg.instances.map((i) => i.name));
    const dir = profileDir(name, hooks.baseDir);
    mkdirSync(dir, { recursive: true });
    const gameRoot = names.find((n) => /(^|\/)\.minecraft\//.test(n)) ? ".minecraft/"
      : names.find((n) => /(^|\/)minecraft\//.test(n)) ? "minecraft/" : "";
    const stats = writeImportedEntries(dir, entries
      .map((e) => ({ name: e.name.replace(/\\/g, "/"), data: e.data }))
      .filter((e) => gameRoot && e.name.includes(gameRoot))
      .map((e) => ({ rel: e.name.slice(e.name.indexOf(gameRoot) + gameRoot.length),
        data: e.data })));
    const result = finishImport(cfg, { name, loader: meta.loader,
      loaderVersion: meta.loaderVersion, minecraft: meta.minecraft,
      source: "prism-multimc" }, profileId, dir,
      { files: stats.written, mods: stats.mods }, hooks);
    return { ...result, complete: true,
      note: "Perfil Prism/MultiMC importado e ativo (mods/config/saves incluidos). JOGAR arranca este perfil." };
  }

  if (format === "generic") {
    // Raiz do pack: prefixo antes de mods/ (ou .minecraft/, overrides/).
    const modsPath = names.find((n) => /(^|\/)mods\/[^/]+\.jar$/i.test(n)) ?? "";
    let root = modsPath ? modsPath.slice(0, modsPath.toLowerCase().indexOf("mods/")) : "";
    if (root.endsWith(".minecraft/") || root.endsWith("overrides/")) { /* ok */ }
    const minecraft = opts.mcVersion ||
      (basename(path).match(/\d+\.\d+(?:\.\d+)?/)?.[0] ?? "");
    if (!minecraft) throw new Error(
      "nao consegui saber a versao do Minecraft deste pack: escolhe a " +
      "versao no Inicio (ou --mc <versao>) e importa outra vez");
    const loader = entries.some((e) => /fabric/i.test(e.name)) ? "fabric" : "fabric";
    const profileId = await installProfile(cfg, loader, minecraft, "");
    const baseName = opts.name || basename(path).replace(/\.(zip|mrpack)$/i, "");
    const name = modpackInstanceName(baseName, cfg.instances.map((i) => i.name));
    const dir = profileDir(name, hooks.baseDir);
    mkdirSync(dir, { recursive: true });
    const stats = writeImportedEntries(dir, entries
      .map((e) => ({ name: e.name.replace(/\\/g, "/"), data: e.data }))
      .filter((e) => !root || e.name.startsWith(root))
      .map((e) => ({ rel: root ? e.name.slice(root.length) : e.name, data: e.data })));
    const result = finishImport(cfg, { name, loader, loaderVersion: "",
      minecraft, source: "generic-zip" }, profileId, dir,
      { files: stats.written, mods: stats.mods }, hooks);
    return { ...result, complete: stats.mods > 0,
      note: "Perfil importado do zip e ativo. Loader assumido: Fabric " +
        "(o zip nao dizia). Se o pack era Forge/NeoForge, diz-me a versao " +
        "que eu ajusto o perfil." };
  }

  throw new Error("formato nao reconhecido: aceito .mrpack (Modrinth), zip " +
    "CurseForge (manifest.json), zip Prism/MultiMC e zip com mods/");
}

/** Importar uma pasta de instancia de outro launcher (ou .minecraft). */
export async function importProfileFolder(cfg: Config, folder: string,
    opts: { mcVersion?: string; name?: string } = {}, hooks: ImportHooks = {}) {
  if (!existsSync(folder) || !statSync(folder).isDirectory())
    throw new Error(`pasta nao existe: ${folder}`);
  const rels: string[] = [];
  const walk = (dir: string, rel: string, depth: number) => {
    if (depth > 8 || rels.length > 30000) return;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const r = rel ? `${rel}/${entry}` : entry;
      let st: any;
      try { st = lstatSync(full); } catch { continue; }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) {
        if (!IMPORT_SKIP_DIRS.has(entry.toLowerCase())) walk(full, r, depth + 1);
      } else rels.push(r);
    }
  };
  walk(folder, "", 0);
  const format = detectImportFormat(rels);
  const installProfile = hooks.installProfile ??
    ((c: Config, loader: string, mc: string, lv: string) =>
      installLoaderProfile(c, loader, mc, lv));
  let meta: any = null;
  let gameRoot = "";
  if (format === "prism-multimc") {
    const mmcRel = rels.find((r) => r.endsWith("mmc-pack.json"));
    const cfgRel = rels.find((r) => r.endsWith("instance.cfg"));
    if (!mmcRel) throw new Error("pasta Prism/MultiMC sem mmc-pack.json");
    meta = { ...parseMmcPack(readFileSync(join(folder, mmcRel), "utf8"),
      cfgRel ? readFileSync(join(folder, cfgRel), "utf8") : ""),
      source: "prism-multimc" };
    gameRoot = rels.some((r) => r.startsWith(".minecraft/")) ? ".minecraft/"
      : rels.some((r) => r.startsWith("minecraft/")) ? "minecraft/" : "";
  } else if (format === "curseforge") {
    const manRel = rels.find((r) => r.endsWith("manifest.json"))!;
    meta = { ...parseCurseForgeManifest(readFileSync(join(folder, manRel), "utf8")),
      source: "curseforge" };
    // Pasta de instancia da app CurseForge: os mods ja la estao.
    gameRoot = manRel.slice(0, -"manifest.json".length);
  } else if (format === "generic") {
    const minecraft = opts.mcVersion || "";
    if (!minecraft) throw new Error(
      "pasta sem versao conhecida: escolhe a versao no Inicio (ou --mc) e importa outra vez");
    meta = { name: basename(folder), minecraft, loader: "fabric",
      loaderVersion: "", source: "folder" };
    gameRoot = rels.some((r) => r.startsWith(".minecraft/")) ? ".minecraft/" : "";
  } else {
    throw new Error("pasta nao reconhecida: esperava instancia Prism/MultiMC, " +
      "CurseForge ou pasta com mods/");
  }
  const profileId = await installProfile(cfg, meta.loader, meta.minecraft,
    meta.loaderVersion ?? "");
  const name = modpackInstanceName(opts.name || meta.name,
    cfg.instances.map((i) => i.name));
  const dir = profileDir(name, hooks.baseDir);
  mkdirSync(dir, { recursive: true });
  let written = 0, mods = 0;
  for (const rel of rels) {
    if (gameRoot && !rel.startsWith(gameRoot)) continue;
    const target = gameRoot ? rel.slice(gameRoot.length) : rel;
    if (!target || target === "manifest.json" || target === "mmc-pack.json" ||
        target === "instance.cfg" || !importRelAllowed(target)) continue;
    const dest = join(dir, ...target.split("/"));
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(folder, ...rel.split("/")), dest);
    written++;
    if (/^mods\/[^/]+\.jar$/i.test(target)) mods++;
  }
  const result = finishImport(cfg, { name, loader: meta.loader,
    loaderVersion: meta.loaderVersion ?? "", minecraft: meta.minecraft,
    source: meta.source, version: meta.version }, profileId, dir,
    { files: written, mods }, hooks);
  return { ...result, complete: true,
    note: "Perfil importado da pasta e ativo. A pasta original nao foi alterada." };
}


// --- Otimização por defeito em todos os perfis ---
// Objetivo: diferença de FPS enorme face ao vanilla. Sem garantia de
// números: depende do PC. Mods de terceiros open-source via Modrinth,
// créditos em PERF_MODS/UI/README. Desligável nas Definições.
export function mcVersionOf(profileId: string): string {
  const id = String(profileId);
  if (isAlphaBetaId(id)) return id; // a1.2.6 nao e "1.2.6"
  const all = id.match(/\d+\.\d+(?:\.\d+)?/g);
  return all?.length ? all[all.length - 1] : id;
}

/** 3.1.6: selecao vanilla e vanilla de verdade. Bug real 31 Dec
 *  2026: escolher 1.16.5 vanilla abria Fabric na mesma porque a
 *  otimizacao por defeito convertia a versao em perfil fabric-loader
 *  sem o utilizador pedir — nem testar vanilla/fallback dava. Turbo
 *  continua a aplicar opcoes/JVM; Fabric+mods so com perfil Fabric
 *  escolhido ou botao Otimizar explicito. */
export function isVanillaSelection(versionId: string): boolean {
  return !/(fabric|quilt|forge|neoforge)/i.test(versionId);
}
export async function ensureOptimization(cfg: Config, profileId: string) {
  const mc = mcVersionOf(profileId);
  if (!supportsFabric(mc)) throw new Error(
    `Sem otimizacao Fabric em ${mc}: Alpha/Beta/antigas sao vanilla limpo.`);
  const result = await installFpsBoost(cfg, mc, cfg.fpsPreset);
  return { ...result, mcVersion: mc,
    note: "🚀 Modo Turbo ativo por defeito: FPS máximo (render 6, sem vsync, maxFps ilimitado, JVM Turbo) + Fabric + mods de performance (créditos nos Mods). Objetivo 1000 FPS. Sem garantia de FPS — depende do PC/mundo. Desliga o Turbo em Definições se preferires qualidade." };
}

// ---------- estado + CLI ----------

/** Java mostrado na janela: o EXATO da versao selecionada (1.16.5 ->
 *  Java 8 Mojang), nao o primeiro Java do sistema (ex.: 25). */
export function javaForSelected(cfg: Config) {
  const mc = mcVersionOf(cfg.selectedVersion || "");
  let req = { major: 21, component: "java-runtime-delta" };
  try { req = requiredJava(loadProfile(cfg.gameDir, cfg.selectedVersion)); }
  catch { req = requiredJava({ id: mc }); }
  // So sonda o runtime Mojang da versao + Java configurado: sondar
  // todos os JVM do sistema demorava segundos (e partia testes no CI).
  const exe = process.platform === "win32" ? "java.exe" : "java";
  const exact = [join(configDir(), "runtime", req.component, "bin", exe),
    cfg.javaPath,
    process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", exe) : ""]
    .filter(Boolean).map(probeJava)
    .find((j) => j && j.major === req.major) ?? null;
  return { ...(exact ?? { path: "", version: "", major: req.major }),
    requiredMajor: req.major, component: req.component, mc,
    display: exact
      ? `${exact.version} (Java ${req.major} para Minecraft ${mc})`
      : `Java ${req.major} oficial Mojang para Minecraft ${mc} (descarrega ao jogar)` };
}
function state(cfg: Config) {
  migrateLegacyIsolatedDirs(cfg);
  return {
    version: VERSION,
    config: cfg,
    java: javaForSelected(cfg),
    suggestedRamMb: suggestRamMb(),
    profiles: installedProfiles(cfg.gameDir),
    instances: cfg.instances,
    profilesList: listProfiles(cfg),
    installedApp: appInstallPaths(),
    mods: listMods(instanceGameDir(cfg)),
    caMods: CA_MODS,
    perfMods: PERF_MODS,
    hostMod: HOST_MOD,
    cape: capeState(cfg),
    curseForge: curseForgeKeyState(),
    vtTypes: VT_TYPES,
    presets: FPS_PRESETS,
    worlds: listWorlds(cfg.gameDir),
    datapacks: datapacksState(cfg),
    dawnUrl: DAWN_URL, aternosPanelUrl: ATERNOS_PANEL_URL, dawnHelpUrl: DAWN_HELP_URL,
    aternosPrompts: cfg.servers.map((sv) => aternosStartPrompt(sv.address)).filter(Boolean),
    job: { ...job },
    install: (() => { const p = appInstallPaths();
      return { exe: p.exe, dir: p.dir, dataDir: configDir(),
        installed: existsSync(p.exe) }; })(),
  };
}


// ---------- instalacao persistente no PC (2.2.3) ----------
// Abrir o Launcher descarregado instala-o a serio, sem admin:
//  Windows: %LOCALAPPDATA%\Programs\C_A-Launcher\C_A-Launcher.exe +
//    atalhos Ambiente de Trabalho/Menu Iniciar + entrada em
//    Definicoes > Aplicacoes (desinstalar). Depois relanca da copia
//    instalada; o ficheiro dos Downloads pode ser apagado.
//  Linux: ~/.local/share/ca-launcher/C_A-Launcher + .desktop nas
//    aplicacoes. macOS: ~/Applications/C_A Launcher.app.
// Abrir um .exe mais novo fora da pasta instalada atualiza a copia
// instalada no sitio. Os dados (contas, perfis, mods, definicoes) vivem
// em configDir() e nunca sao tocados pela instalacao/atualizacao.
// --portable (ou CA_LAUNCHER_PORTABLE=1) nao instala. Se a instalacao
// falhar, abre portatil na mesma e diz o erro - nunca fica pendurado.

/** Ambiente de Trabalho real do Windows: com OneDrive, Desktop vive
 *  dentro da pasta OneDrive (3.0.3 — atalho ia para pasta invisivel). */
export function windowsDesktopDir(
    env: Record<string, string | undefined> = process.env, home = homedir()): string {
  const od = env.OneDriveConsumer || env.OneDrive || env.OneDriveCommercial;
  return od ? join(od, "Desktop") : join(home, "Desktop");
}

export function appInstallPaths(p = process.platform,
    env: Record<string, string | undefined> = process.env, home = homedir()) {
  if (p === "win32") {
    const local = env.LOCALAPPDATA ?? join(home, "AppData", "Local");
    const dir = join(local, "Programs", "C_A-Launcher");
    return { dir, exe: join(dir, "C_A-Launcher.exe"),
      desktopShortcut: join(windowsDesktopDir(env, home), "C_A Launcher.lnk"),
      startMenuShortcut: join(env.APPDATA ?? join(home, "AppData", "Roaming"),
        "Microsoft", "Windows", "Start Menu", "Programs", "C_A Launcher.lnk") };
  }
  if (p === "darwin") {
    const app = join(home, "Applications", "C_A Launcher.app");
    return { dir: app, exe: join(app, "Contents", "MacOS", "C_A-Launcher"),
      desktopShortcut: "", startMenuShortcut: "" };
  }
  const dir = join(env.XDG_DATA_HOME ?? join(home, ".local", "share"), "ca-launcher");
  return { dir, exe: join(dir, "C_A-Launcher"),
    desktopShortcut: join(env.XDG_DATA_HOME ?? join(home, ".local", "share"),
      "applications", "ca-launcher.desktop"),
    startMenuShortcut: "" };
}

export function shouldSelfInstall(opts: { platform?: string; execPath: string;
    argv1?: string; env?: Record<string, string | undefined>; home?: string;
    argv?: string[] }): boolean {
  const env = opts.env ?? process.env;
  if (env.CA_LAUNCHER_PORTABLE === "1" || env.CA_LAUNCHER_INSTALLED_LAUNCH === "1")
    return false;
  if ((opts.argv ?? []).includes("--portable")) return false;
  if (!opts.argv1 || opts.argv1.endsWith(".ts")) return false; // dev (bun run)
  const installed = appInstallPaths(opts.platform ?? process.platform, env,
    opts.home).exe;
  const norm = (s: string) => s.replace(/\\/g, "/").toLowerCase();
  if (norm(opts.execPath) === norm(installed)) return false; // ja instalado
  // Instalacao de sistema (C_A OS / pacote): nao duplicar para a home.
  if (/^\/(usr|opt|etc)\//.test(opts.execPath)) return false;
  return true;
}

export function linuxDesktopEntry(exe: string): string {
  return `[Desktop Entry]
Type=Application
Name=C_A Launcher
Comment=Launcher de Minecraft - C_A Studios
Exec="${exe}"
Terminal=false
Categories=Game;
StartupWMClass=C_A Launcher
`;
}

export function macInfoPlist(version = VERSION): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>C_A Launcher</string>
<key>CFBundleDisplayName</key><string>C_A Launcher</string>
<key>CFBundleIdentifier</key><string>pt.castudios.ca-launcher</string>
<key>CFBundleVersion</key><string>${version}</string>
<key>CFBundleShortVersionString</key><string>${version}</string>
<key>CFBundleExecutable</key><string>C_A-Launcher</string>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>
`;
}

/** Script PowerShell que cria os atalhos .lnk (sem admin). Puro/testavel. */
export function windowsShortcutScript(exe: string, shortcuts: string[]): string {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  const lines = ["$ws = New-Object -ComObject WScript.Shell"];
  for (const lnk of shortcuts) {
    lines.push(`$s = $ws.CreateShortcut(${q(lnk)})`,
      `$s.TargetPath = ${q(exe)}`,
      `$s.WorkingDirectory = ${q(dirname(exe))}`,
      `$s.Description = 'C_A Launcher - C_A Studios'`,
      "$s.Save()");
  }
  return lines.join("\n");
}

export function windowsUninstallKey(): string {
  return "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\C_A-Launcher";
}

/** Instala/atualiza o programa no PC. Devolve onde ficou. */
export function installApp(opts: { execPath?: string; platform?: string;
    env?: Record<string, string | undefined>; home?: string; version?: string } = {}) {
  const version = opts.version ?? VERSION;
  const p = opts.platform ?? process.platform;
  const env = opts.env ?? process.env;
  const self = opts.execPath ?? process.execPath;
  const paths = appInstallPaths(p, env, opts.home);
  mkdirSync(dirname(paths.exe), { recursive: true });
  const sameFile = (() => {
    try {
      return existsSync(paths.exe) &&
        statSync(paths.exe).size === statSync(self).size &&
        createHash("sha256").update(readFileSync(paths.exe)).digest("hex") ===
        createHash("sha256").update(readFileSync(self)).digest("hex");
    } catch { return false; }
  })();
  if (!sameFile && self.replace(/\\/g, "/").toLowerCase() !==
      paths.exe.replace(/\\/g, "/").toLowerCase()) {
    const tmp = `${paths.exe}.tmp-${process.pid}`;
    copyFileSync(self, tmp);
    if (statSync(tmp).size !== statSync(self).size)
      throw new Error("copia instalada ficou incompleta");
    try { renameSync(tmp, paths.exe); }
    catch { // destino em uso (versao antiga aberta): guarda ao lado
      renameSync(tmp, `${paths.exe}.new`);
      throw new Error("fecha o C_A Launcher aberto e abre outra vez para atualizar");
    }
  }
  try { chmodSync(paths.exe, 0o755); } catch { /* windows */ }
  // 3.0.3: verificar a copia instalada (existe + tamanho/hash iguais
  // ao original) antes de dizer que instalou.
  const verified = (() => {
    try {
      if (!existsSync(paths.exe)) return false;
      if (self.replace(/\\/g, "/").toLowerCase() ===
          paths.exe.replace(/\\/g, "/").toLowerCase()) return true;
      return statSync(paths.exe).size === statSync(self).size &&
        createHash("sha256").update(readFileSync(paths.exe)).digest("hex") ===
        createHash("sha256").update(readFileSync(self)).digest("hex");
    } catch { return false; }
  })();
  if (!verified) throw new Error("copia instalada nao verificou (hash/tamanho)");
  const shortcuts: string[] = [];
  if (p === "win32") {
    for (const lnk of [paths.desktopShortcut, paths.startMenuShortcut]) {
      try { mkdirSync(dirname(lnk), { recursive: true }); shortcuts.push(lnk); }
      catch { /* sem essa pasta, segue */ }
    }
    if (shortcuts.length) {
      const script = join(configDir(), "criar-atalhos.ps1");
      mkdirSync(configDir(), { recursive: true });
      writeFileSync(script, windowsShortcutScript(paths.exe, shortcuts));
      spawnSync("powershell.exe",
        ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script],
        { timeout: 30000, windowsHide: true });
    }
    const key = windowsUninstallKey();
    const reg = (name: string, value: string) => spawnSync("reg.exe",
      ["add", key, "/v", name, "/t", "REG_SZ", "/d", value, "/f"],
      { timeout: 15000, windowsHide: true });
    reg("DisplayName", "C_A Launcher");
    reg("DisplayVersion", version);
    reg("Publisher", "C_A Studios");
    reg("InstallLocation", paths.dir);
    reg("DisplayIcon", paths.exe);
    reg("UninstallString", `"${paths.exe}" --uninstall-app`);
    reg("QuietUninstallString", `"${paths.exe}" --uninstall-app`);
  } else if (p === "darwin") {
    writeFileSync(join(paths.dir, "Contents", "Info.plist"), macInfoPlist(version));
  } else {
    mkdirSync(dirname(paths.desktopShortcut), { recursive: true });
    writeFileSync(paths.desktopShortcut, linuxDesktopEntry(paths.exe));
    try { chmodSync(paths.desktopShortcut, 0o755); } catch { /* */ }
    shortcuts.push(paths.desktopShortcut);
  }
  try { devLog(`instalacao ${version} verificada: exe=${paths.exe} ` +
    `atalhos=${JSON.stringify(shortcuts)} dados=${configDir()}`); } catch { /* */ }
  return { installed: true, verified, version, dir: paths.dir, exe: paths.exe,
    shortcuts, dataDir: configDir(),
    note: "Launcher instalado no PC (sem admin). Os dados ficam em " +
      `${configDir()} e nao sao apagados ao atualizar. ` +
      "O ficheiro descarregado pode ser apagado." };
}

/** Desinstala o programa + atalhos. Dados so com apagarDados explicito. */
export function uninstallApp(opts: { apagarDados?: boolean; platform?: string;
    env?: Record<string, string | undefined>; home?: string } = {}) {
  const p = opts.platform ?? process.platform;
  const paths = appInstallPaths(p, opts.env ?? process.env, opts.home);
  for (const lnk of [paths.desktopShortcut, paths.startMenuShortcut]) {
    if (lnk) try { rmSync(lnk, { force: true }); } catch { /* */ }
  }
  if (p === "win32") {
    spawnSync("reg.exe", ["delete", windowsUninstallKey(), "/f"],
      { timeout: 15000, windowsHide: true });
    // O .exe em execucao nao se apaga a si proprio: apaga apos sair.
    const child = spawn("cmd.exe", ["/c",
      `timeout /t 2 /nobreak >nul & rmdir /s /q "${paths.dir}"`],
      { detached: true, stdio: "ignore", windowsHide: true });
    child.unref();
  } else {
    rmSync(paths.dir, { recursive: true, force: true });
  }
  let dataRemoved = false;
  if (opts.apagarDados) {
    rmSync(configDir(), { recursive: true, force: true });
    dataRemoved = true;
  }
  return { uninstalled: true, dir: paths.dir, dataRemoved,
    note: dataRemoved ? "Programa e dados apagados."
      : `Programa desinstalado. Os dados (contas, perfis, mods) ficaram em ${configDir()}.` };
}

/** Na abertura da janela: instala/atualiza e relanca da copia instalada.
 *  Devolve true se relancou (esta copia deve sair). Nunca bloqueia a
 *  abertura: em erro, avisa na consola e abre portatil. */
export function maybeSelfInstallAndRelaunch(argv: string[]): boolean {
  if (!shouldSelfInstall({ execPath: process.execPath,
      argv1: process.argv[1], argv })) return false;
  try {
    console.log("C_A Launcher: a instalar no PC (sem admin, os teus dados ficam)...");
    const r = installApp();
    // 3.0.3: confirmar que a copia instalada arranca (--version) antes
    // de sair; se falhar, abre portatil e mostra o erro em vez de
    // desaparecer em silencio (amigo no Windows: "nao instalou").
    const probe = spawnSync(r.exe, ["--version"],
      { encoding: "utf8", timeout: 20000, windowsHide: true });
    if (probe.status !== 0 || !String(probe.stdout ?? "").includes(VERSION)) {
      console.error(`Copia instalada em ${r.exe} nao arrancou ` +
        `(codigo ${probe.status}). A abrir portatil; dados em ${r.dataDir}.`);
      try { devLog(`relancamento instalado FALHOU: ${r.exe} codigo=${probe.status}`); } catch { /* */ }
      return false;
    }
    console.log(`Instalado e verificado em ${r.exe} (dados em ${r.dataDir}). ` +
      "A abrir da copia instalada...");
    const child = spawn(r.exe, argv.filter((a) => a !== "--portable"),
      { detached: true, stdio: "ignore",
        env: { ...process.env, CA_LAUNCHER_INSTALLED_LAUNCH: "1" } });
    child.unref();
    return true;
  } catch (e: any) {
    console.error(`Nao consegui instalar no PC (${e?.message ?? e}). ` +
      "A abrir na mesma (portatil); os dados continuam guardados.");
    return false;
  }
}

// ---------- auto-update ao abrir (2.2.4) ----------
// Ao abrir a janela (fechar e abrir chega), procura a Release mais
// recente no GitHub. Se houver versao maior: descarrega o binario da
// plataforma, verifica SHA-256 contra o SHA256SUMS.txt da Release,
// instala por cima da copia instalada (dados intactos) e relanca ja
// atualizado. Sem rede / erro / ja atualizado: abre normalmente,
// nunca fica pendurado. Desligavel em Definicoes (autoUpdate),
// --no-auto-update ou CA_LAUNCHER_NO_AUTO_UPDATE=1. Portatil e
// instalacao de sistema (C_A OS) nao se auto-atualizam: o C_A Update
// trata desses. So o binario compilado se atualiza (dev .ts nao).

export const UPDATE_REPO = "JeronymusAnonymus/C_A-Launcher";
export const UPDATE_API =
  `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;

export function compareVersions(a: string, b: string): number {
  const pa = String(a).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

export function updateAssetName(p = process.platform, arch = process.arch): string {
  if (p === "win32") return "C_A-Launcher-windows-x64.exe";
  if (p === "darwin") return arch === "arm64"
    ? "C_A-Launcher-macos-arm64" : "C_A-Launcher-macos-x64";
  return "C_A-Launcher-linux-x64";
}

/** Release JSON do GitHub -> update disponivel ou null. Puro/testavel. */
export function pickUpdate(release: any, current = VERSION,
    p = process.platform, arch = process.arch) {
  const tag = String(release?.tag_name ?? "");
  const version = tag.replace(/^v/i, "");
  if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
  if (compareVersions(version, current) <= 0) return null;
  const assets = Array.isArray(release?.assets) ? release.assets : [];
  const name = updateAssetName(p, arch);
  const asset = assets.find((a: any) => a?.name === name &&
    typeof a?.browser_download_url === "string" &&
    a.browser_download_url.startsWith("https://github.com/"));
  if (!asset) return null;
  const sums = assets.find((a: any) => a?.name === "SHA256SUMS.txt" &&
    typeof a?.browser_download_url === "string");
  return { version, tag, assetName: name, url: asset.browser_download_url,
    size: Number(asset.size) || 0,
    sumsUrl: sums?.browser_download_url ?? "" };
}

export function sha256FromSums(text: string, assetName: string): string {
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.trim().match(/^([a-f0-9]{64})\s+\*?(.+)$/i);
    if (m && m[2].trim() === assetName) return m[1].toLowerCase();
  }
  return "";
}

export function shouldAutoUpdate(opts: { argv?: string[];
    env?: Record<string, string | undefined>; argv1?: string;
    execPath?: string; config?: { autoUpdate?: boolean } }): boolean {
  const env = opts.env ?? process.env;
  if (env.CA_LAUNCHER_NO_AUTO_UPDATE === "1") return false;
  if (env.CA_LAUNCHER_JUST_UPDATED === "1") return false; // anti-loop
  if ((opts.argv ?? []).includes("--no-auto-update")) return false;
  if ((opts.argv ?? []).includes("--portable")) return false;
  if (env.CA_LAUNCHER_PORTABLE === "1") return false;
  if (opts.config && opts.config.autoUpdate === false) return false;
  if (!opts.argv1 || opts.argv1.endsWith(".ts")) return false; // dev
  if (/^\/(usr|opt|etc)\//.test(opts.execPath ?? process.execPath)) return false;
  return true;
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { signal: ctl.signal, headers: {
      "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}`,
      Accept: "application/vnd.github+json" } });
  } finally { clearTimeout(timer); }
}

export function updateFromTag(tag: string, current = VERSION,
    p = process.platform, arch = process.arch) {
  const version = String(tag).replace(/^v/i, "");
  if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
  if (compareVersions(version, current) <= 0) return null;
  const name = updateAssetName(p, arch);
  const base = `https://github.com/${UPDATE_REPO}/releases/download/v${version}`;
  return { version, tag: `v${version}`, assetName: name,
    url: `${base}/${name}`, size: 0, sumsUrl: `${base}/SHA256SUMS.txt` };
}

export function latestLauncherTagFromAtom(atom: string): string {
  const tags = [...String(atom).matchAll(/releases\/tag\/(v\d+\.\d+\.\d+)/g)]
    .map((m) => m[1]);
  tags.sort((a, b) => compareVersions(b, a));
  return tags[0] ?? "";
}

export async function checkForUpdate(current = VERSION) {
  // Sem API (rate limit 60/h por IP partilhado) e sem releases/latest
  // (a Release do HUD podia ser a mais recente): feed atom das
  // releases, maior tag vX.Y.Z do Launcher.
  const r = await fetchWithTimeout(
    `https://github.com/${UPDATE_REPO}/releases.atom`, 8000);
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  const tag = latestLauncherTagFromAtom(await r.text());
  if (!tag) throw new Error("sem release do Launcher no feed");
  const update = updateFromTag(tag, current);
  return { current, latest: tag.replace(/^v/i, ""),
    updateAvailable: !!update, update };
}

/** Descarrega + verifica + instala. Devolve o exe instalado.
 *  fetchImpl injetavel para testes sem rede. */
export async function downloadAndInstallUpdate(update: any,
    fetchImpl: typeof fetch = fetch) {
  const dir = join(configDir(), "update");
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, update.assetName);
  const r = await fetchImpl(update.url, { headers: {
    "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
  if (!r.ok) throw new Error(`download do update falhou (${r.status})`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1024 * 1024) throw new Error("update descarregado demasiado pequeno");
  if (update.size && buf.length !== update.size)
    throw new Error("update incompleto (tamanho nao bate)");
  if (update.sumsUrl) {
    const sr = await fetchImpl(update.sumsUrl, { headers: {
      "User-Agent": `C_A-Studios/C_A-Launcher/${VERSION}` } });
    if (sr.ok) {
      const want = sha256FromSums(await sr.text(), update.assetName);
      const got = createHash("sha256").update(buf).digest("hex");
      if (want && want !== got) throw new Error("SHA-256 do update nao bate - nao instalo");
    }
  }
  writeFileSync(dest, buf);
  try { chmodSync(dest, 0o755); } catch { /* windows */ }
  const installed = installApp({ execPath: dest, version: update.version });
  return { ...installed, downloaded: dest };
}

/** Na abertura: se houver update, instala e relanca atualizado.
 *  Devolve true se relancou (esta copia deve sair). */
export async function maybeAutoUpdateAndRelaunch(argv: string[],
    cfg: Config): Promise<boolean> {
  if (!shouldAutoUpdate({ argv, argv1: process.argv[1], config: cfg }))
    return false;
  try {
    const { update } = await checkForUpdate();
    if (!update) return false;
    console.log(`C_A Launcher: nova versao ${update.version} ` +
      `(tens a ${VERSION}). A descarregar e atualizar sozinho...`);
    const r = await downloadAndInstallUpdate(update);
    console.log(`Atualizado para ${update.version}. A abrir ja atualizado...`);
    const child = spawn(r.exe, argv.filter((a) => a !== "--no-auto-update"),
      { detached: true, stdio: "ignore",
        env: { ...process.env, CA_LAUNCHER_JUST_UPDATED: "1",
          CA_LAUNCHER_INSTALLED_LAUNCH: "1" } });
    child.unref();
    return true;
  } catch (e: any) {
    console.error(`Auto-update nao deu (${e?.message ?? e}). ` +
      "A abrir na mesma com a versao atual.");
    return false;
  }
}


// ---------- janela nativa (sem HTML) ----------

// gui.py vai embutido no binario compilado; em desenvolvimento le-se do disco.
async function guiSource(): Promise<string> {
  try {
    const mod = await import("./gui.py", { with: { type: "text" } });
    if (typeof mod.default === "string" && mod.default.includes("LauncherApp")) return mod.default;
  } catch { /* fallback disco */ }
  const { fileURLToPath } = await import("node:url");
  return readFileSync(join(dirname(fileURLToPath(import.meta.url)), "gui.py"), "utf8");
}

/** Python 3.13.18 portatil Windows x64 com Tkinter, embutido no .exe
 *  (python-build-standalone, podado; ver native/embed-python-windows.sh).
 *  Na primeira abertura e extraido para a pasta do Launcher e reutilizado;
 *  nunca instala Python no sistema nem descarrega nada. */
export const EMBEDDED_PYTHON_SHA256 =
  "806f41dcbb0b679031e1d57405d111b9977b9ed9c128248dd8eb0e19b9b9d239";

export function embeddedPythonZip(): Buffer {
  return Buffer.from(PY_WIN_B64_1 + PY_WIN_B64_2 + PY_WIN_B64_3 + PY_WIN_B64_4, "base64");
}

export function embeddedPythonDir(): string {
  return join(configDir(), "python-embedded");
}

/** Extrai (uma vez) o Python embutido e devolve [pythonw.exe], ou null.
 *  O probe usa python.exe: o pythonw nao tem stdout para confirmar. */
export function ensureEmbeddedPython(): string[] | null {
  if (process.platform !== "win32") return null;
  const dir = embeddedPythonDir();
  const pythonw = join(dir, "pythonw.exe");
  const python = join(dir, "python.exe");
  const marker = join(dir, ".ca-embedded-ok");
  try {
    if (existsSync(pythonw) && existsSync(marker) &&
        readFileSync(marker, "utf8").trim() === EMBEDDED_PYTHON_SHA256 &&
        probePython([python])) return [pythonw];
  } catch { /* extrair outra vez */ }
  const zip = embeddedPythonZip();
  const hash = createHash("sha256").update(zip).digest("hex");
  if (hash !== EMBEDDED_PYTHON_SHA256) throw new Error("Python embutido corrompido");
  console.log("C_A Launcher: a preparar a janela (primeira abertura)...");
  const tmp = `${dir}.tmp-${process.pid}`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  for (const e of unzipEntries(zip)) {
    const name = e.name.replace(/\\/g, "/");
    if (name.startsWith("/") || name.split("/").includes("..")) continue;
    const dest = join(tmp, ...name.split("/"));
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, e.data);
  }
  writeFileSync(join(tmp, ".ca-embedded-ok"), EMBEDDED_PYTHON_SHA256);
  rmSync(dir, { recursive: true, force: true });
  renameSync(tmp, dir);
  if (!probePython([python])) throw new Error("Python embutido nao arrancou");
  return [pythonw];
}

/** Comandos Python candidatos. No Windows, "python3"/"python" podem ser o
 *  atalho falso da Microsoft Store (abre a loja e sai logo) — por isso cada
 *  candidato e testado a serio (import tkinter) antes de ser usado. */
export function pythonCandidates(p = process.platform): string[][] {
  if (p !== "win32") return [["python3"], ["python"]];
  const out: string[][] = [];
  const roots = [
    join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"),
      "Programs", "Python"),
    "C:\\Python313", "C:\\Python312", "C:\\Python311",
  ];
  for (const root of roots) {
    try {
      for (const name of readdirSync(root).sort().reverse()) {
        const exe = join(root, name, "pythonw.exe");
        if (existsSync(exe)) out.push([exe]);
        const exe2 = join(root, name, "python.exe");
        if (existsSync(exe2)) out.push([exe2]);
      }
    } catch { /* pasta inexistente */ }
    for (const exeName of ["pythonw.exe", "python.exe"]) {
      const exe = join(root, exeName);
      if (existsSync(exe)) out.push([exe]);
    }
  }
  out.push(["py", "-3"], ["python"], ["python3"]);
  return out;
}

export function probePython(cmd: string[]): boolean {
  try {
    const r = spawnSync(cmd[0], [...cmd.slice(1), "-c",
      "import tkinter,sys;print('CA_PY_OK',sys.version_info[0])"],
      { encoding: "utf8", timeout: 8000, windowsHide: true });
    return r.status === 0 && String(r.stdout ?? "").includes("CA_PY_OK 3");
  } catch { return false; }
}

export function findPython(): string[] | null {
  for (const cmd of pythonCandidates()) if (probePython(cmd)) return cmd;
  return null;
}

async function waitEnter() {
  // Duplo clique no .exe: sem isto a consola fecha e o erro desaparece.
  if (!process.stdin.isTTY) return;
  console.log("\nPrime Enter para fechar.");
  process.stdin.resume();
  await new Promise<void>((resolve) => {
    process.stdin.once("data", () => resolve());
    setTimeout(resolve, 120_000);
  });
}

export async function openGui(): Promise<number> {
  mkdirSync(configDir(), { recursive: true });
  const guiPath = join(configDir(), "gui.py");
  writeFileSync(guiPath, await guiSource());
  const self = process.argv[1] && !process.argv[1].endsWith(".ts")
    ? [process.execPath]
    : [process.execPath, process.argv[1]];
  const env = { ...process.env, CA_LAUNCHER_ENGINE: JSON.stringify(self),
    CA_LAUNCHER_VERSION: VERSION };
  let py: string[] | null = null;
  if (process.platform === "win32") {
    try { py = ensureEmbeddedPython(); } catch (e: any) {
      console.error(`Erro no Python embutido: ${e?.message ?? e}`);
    }
  }
  if (!py) py = findPython();
  if (!py) {
    console.error("Erro: nao consegui abrir a janela do Launcher.");
    console.error("Manda uma foto deste erro. CLI: --help");
    await waitEnter();
    return 1;
  }
  if (process.platform === "win32") {
    // pythonw = sem consola: a janela fica e o terminal fecha-se.
    const cmd = [...py];
    if (/python\.exe$/i.test(cmd[0])) {
      const w = cmd[0].replace(/python\.exe$/i, "pythonw.exe");
      if (existsSync(w)) cmd[0] = w;
    }
    const child = spawn(cmd[0], [...cmd.slice(1), guiPath],
      { env, detached: true, stdio: "ignore", windowsHide: true });
    let exited: number | null = null;
    child.on("error", () => { exited = 1; });
    child.on("close", (c) => { exited = c ?? 0; });
    await new Promise((r) => setTimeout(r, 1800));
    if (exited === null) { child.unref(); return 0; }
    if (exited === 0) return 0;
    console.error("A janela fechou logo. A tentar outra vez a mostrar o erro...");
    const retry = spawn(py[0], [...py.slice(1), guiPath], { env, stdio: "inherit" });
    const code: number = await new Promise((resolve) => {
      retry.on("error", () => resolve(1));
      retry.on("close", (c) => resolve(c ?? 0));
    });
    if (code !== 0) await waitEnter();
    return code;
  }
  const child = spawn(py[0], [...py.slice(1), guiPath], { env, stdio: "inherit" });
  return await new Promise((resolve) => {
    child.on("error", () => resolve(1));
    child.on("close", (c) => resolve(c ?? 0));
  });
}

// ---------- prova neste PC / self-test (3.1.1) ----------
// O amigo no Windows nao tem de adivinhar: --self-test (ou o botao em
// Definicoes) verifica instalacao, Python+Tkinter embutido, conta/
// versao/pasta .minecraft guardadas e a logica de auto-update (mock,
// sem rede), e escreve um relatorio .txt que ele pode enviar ao
// Miguel. Nao altera a config real (o round-trip de persistencia usa
// um ficheiro temporario) e nao inclui segredos/passwords (nao ha
// nenhuns na config). Exit code 1 se uma verificacao critica falhar.

export function selectVersion(version: string): Config {
  const v = String(version).trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._+\-]{0,63}$/.test(v))
    throw new Error("versao invalida");
  return patchConfig({ selectedVersion: v });
}

export function setGameDir(dir: string): Config {
  const d = String(dir).trim().slice(0, 1024);
  if (!d) throw new Error("pasta .minecraft vazia");
  return patchConfig({ gameDir: d });
}

export function setLanguage(language: string): Config {
  const l = String(language).trim().toLowerCase();
  if (l !== "pt" && l !== "en") throw new Error("idioma invalido (pt|en)");
  return patchConfig({ language: l });
}

export interface SelfTestCheck {
  name: string; ok: boolean; critical: boolean; detail: string;
}

export async function runSelfTest(opts: { out?: string;
    guiProbe?: boolean } = {}) {
  const checks: SelfTestCheck[] = [];
  const add = (name: string, ok: boolean, critical: boolean,
    detail: string) => checks.push({ name, ok, critical, detail });
  const cfg = loadConfig();
  const paths = appInstallPaths();
  const dataDir = configDir();

  add("versao", /^\d+\.\d+\.\d+$/.test(VERSION), true,
    `C_A Launcher ${VERSION} (${process.platform}/${process.arch})`);

  // Pasta de dados gravavel (contas/versao vivem aqui).
  try {
    mkdirSync(dataDir, { recursive: true });
    const probe = join(dataDir, ".self-test-write");
    writeFileSync(probe, "ok");
    const back = readFileSync(probe, "utf8");
    rmSync(probe, { force: true });
    add("pasta-de-dados-gravavel", back === "ok", true, dataDir);
  } catch (e: any) {
    add("pasta-de-dados-gravavel", false, true,
      `${dataDir}: ${e?.message ?? e}`);
  }

  add("conta-guardada",
    !!cfg.activeAccount &&
      cfg.accounts.some((a) => a.name === cfg.activeAccount), true,
    `conta ativa=${cfg.activeAccount || "(nenhuma)"} ` +
      `contas=${cfg.accounts.map((a) => a.name).join(",")}`);
  add("versao-selecionada-guardada", !!cfg.selectedVersion, false,
    cfg.selectedVersion
      ? `versao=${cfg.selectedVersion}`
      : "nenhuma versao selecionada ainda (escolhe uma na janela)");
  add("pasta-minecraft", !!cfg.gameDir.trim(), true,
    `gameDir=${cfg.gameDir} existe=${existsSync(cfg.gameDir)}`);
  add("definicoes", ["pt", "en"].includes(cfg.language), true,
    `idioma=${cfg.language} turbo=${cfg.turboMode} ` +
      `autoUpdate=${cfg.autoUpdate} consolaDevAoJogar=${cfg.devConsoleOnPlay}`);

  // Persistencia: gravar+reler conta/versao/pasta num ficheiro
  // temporario com a mesma mergeConfig do arranque. Nao toca na
  // config real do utilizador.
  try {
    const tmp = join(dataDir, ".self-test-config.json");
    const wanted = mergeConfig({ ...cfg,
      selectedVersion: cfg.selectedVersion || "1.21.4" });
    writeFileSync(tmp, JSON.stringify(wanted, null, 2));
    const reread = mergeConfig(JSON.parse(readFileSync(tmp, "utf8")));
    rmSync(tmp, { force: true });
    add("persistencia-conta-versao-pasta",
      reread.activeAccount === wanted.activeAccount &&
        reread.selectedVersion === wanted.selectedVersion &&
        reread.gameDir === wanted.gameDir, true,
      `conta=${reread.activeAccount} versao=${reread.selectedVersion} ` +
        `pasta=${reread.gameDir}`);
  } catch (e: any) {
    add("persistencia-conta-versao-pasta", false, true,
      String(e?.message ?? e));
  }

  add("instalacao-no-pc", existsSync(paths.exe), false,
    existsSync(paths.exe)
      ? `instalado em ${paths.exe}`
      : `ainda nao instalado em ${paths.exe} (abre o .exe descarregado ` +
        "uma vez; ele instala-se sozinho, sem admin)");

  // Python+Tkinter embutido: critico no Windows (e a janela), so
  // aviso nas outras plataformas (o zip Windows nao e usado la).
  const isWin = process.platform === "win32";
  try {
    const zip = embeddedPythonZip();
    const hash = createHash("sha256").update(zip).digest("hex");
    const hashOk = zip.length > 5_000_000 && hash === EMBEDDED_PYTHON_SHA256;
    add("python-embutido-integridade", hashOk, isWin,
      `zip=${zip.length} bytes sha256=${hash.slice(0, 16)}... ` +
        (hashOk ? "bate com o esperado"
          : isWin ? "NAO bate - build sem Python embutido, nao publicar"
            : "zip Windows nao usado nesta plataforma"));
    if (isWin && hashOk) {
      const py = ensureEmbeddedPython();
      add("python-embutido-arranca-tkinter", !!py && probePython(py), true,
        py ? py.join(" ") : "ensureEmbeddedPython devolveu null");
      if (opts.guiProbe && py) {
        const r = spawnSync(py[0], [...py.slice(1), "-c",
          "import tkinter; r=tkinter.Tk(); r.withdraw(); " +
          "r.update_idletasks(); r.destroy(); print('CA_TK_OK')"],
          { encoding: "utf8", timeout: 20000, windowsHide: true });
        add("janela-tk-cria-e-fecha",
          r.status === 0 && String(r.stdout ?? "").includes("CA_TK_OK"),
          false,
          `codigo=${r.status} ${String(r.stderr ?? "").slice(0, 200)}`);
      }
    }
  } catch (e: any) {
    add("python-embutido", false, isWin, String(e?.message ?? e));
  }

  try {
    const gui = await guiSource();
    add("janela-nativa-embutida",
      gui.includes("LauncherApp") && !gui.includes("<html"), true,
      `gui.py ${gui.length} caracteres, sem HTML`);
  } catch (e: any) {
    add("janela-nativa-embutida", false, true, String(e?.message ?? e));
  }

  // Auto-update sem rede: fixture de Release mais nova/mais velha +
  // SHA256SUMS + feed atom (ignora releases do HUD).
  try {
    const [maj, min, pat] = VERSION.split(".").map(Number);
    const newer = `${maj}.${min}.${pat + 1}`;
    const fakeHash = "a".repeat(64);
    const release = { tag_name: `v${newer}`, assets: [
      { name: "C_A-Launcher-windows-x64.exe",
        browser_download_url:
          `https://github.com/${UPDATE_REPO}/releases/download/` +
          `v${newer}/C_A-Launcher-windows-x64.exe`, size: 123 },
      { name: "SHA256SUMS.txt",
        browser_download_url:
          `https://github.com/${UPDATE_REPO}/releases/download/` +
          `v${newer}/SHA256SUMS.txt` } ] };
    const picked = pickUpdate(release, VERSION, "win32", "x64");
    const older = pickUpdate({ ...release, tag_name: "v0.0.1" },
      VERSION, "win32", "x64");
    const sums = sha256FromSums(
      `${fakeHash}  C_A-Launcher-windows-x64.exe\n`,
      "C_A-Launcher-windows-x64.exe");
    const atom = latestLauncherTagFromAtom(
      `<link href="https://github.com/${UPDATE_REPO}/releases/tag/` +
      `hud-v9.9.9"/><link href="https://github.com/${UPDATE_REPO}/` +
      `releases/tag/v${newer}"/>`);
    add("auto-update-mock-sem-rede",
      picked?.version === newer && older === null &&
        sums === fakeHash && atom === `v${newer}`, true,
      `nova=${picked?.version ?? "-"} antigaIgnorada=${older === null} ` +
        `sha256sums=${sums === fakeHash} feed=${atom}`);
  } catch (e: any) {
    add("auto-update-mock-sem-rede", false, true,
      String(e?.message ?? e));
  }

  const java = findJava(cfg);
  add("java", !!java, false, java
    ? `${java.path} (${java.version})`
    : "sem Java ainda - o runtime oficial Mojang descarrega ao jogar");

  const ok = checks.every((c) => !c.critical || c.ok);
  const reportPath = opts.out
    ? String(opts.out)
    : join(dataDir, "relatorio-self-test.txt");
  const report = {
    ok, version: VERSION, platform: process.platform, arch: process.arch,
    at: new Date().toISOString(), execPath: process.execPath,
    configDir: dataDir, configPath: configPath(),
    account: cfg.activeAccount, selectedVersion: cfg.selectedVersion,
    gameDir: cfg.gameDir, language: cfg.language,
    turboMode: cfg.turboMode, autoUpdate: cfg.autoUpdate,
    install: { exe: paths.exe, dir: paths.dir,
      installed: existsSync(paths.exe),
      desktopShortcut: paths.desktopShortcut,
      startMenuShortcut: paths.startMenuShortcut },
    checks, reportPath,
    note: "Relatorio do --self-test. Sem passwords nem segredos. " +
      "CI Windows nao e o PC real do amigo: isto prova este PC.",
  };
  const lines = [
    `C_A Launcher ${VERSION} - relatorio de teste neste PC`,
    `Data: ${report.at}  Sistema: ${report.platform}/${report.arch}`,
    `Resultado: ${ok ? "OK" : "FALHOU (ver linhas FALHA criticas)"}`,
    `Conta guardada: ${report.account || "(nenhuma)"}`,
    `Versao selecionada guardada: ${report.selectedVersion || "(nenhuma)"}`,
    `Pasta do Minecraft: ${report.gameDir}`,
    `Dados do Launcher: ${dataDir}`,
    `Programa instalado: ${report.install.installed ? paths.exe : "nao"}`,
    "",
    ...checks.map((c) =>
      `[${c.ok ? "OK" : c.critical ? "FALHA" : "AVISO"}] ${c.name}: ${c.detail}`),
    "",
    "Envia este ficheiro ao Miguel se algo falhar. " +
      "Nao tem passwords nem segredos.",
  ];
  try {
    mkdirSync(dirname(reportPath), { recursive: true });
    writeFileSync(reportPath, lines.join("\n") + "\n");
  } catch (e: any) {
    add("relatorio-gravado", false, true,
      `${reportPath}: ${e?.message ?? e}`);
    report.ok = false;
  }
  return report;
}

const HELP = `C_A Launcher ${VERSION} — C_A Studios (aplicacao nativa, sem HTML)

Uso:
  ca-launcher                 abre a janela nativa do Launcher
  ca-launcher --check         diagnostico JSON (Java, perfis, mods, config)
  ca-launcher --self-test [--out <ficheiro>] [--gui-probe]  prova neste PC: instalacao, Python+Tkinter embutido, conta/versao/pasta guardadas, auto-update (mock sem rede); escreve relatorio .txt para enviar
  ca-launcher --select-version <v> / --set-game-dir <pasta> / --set-language <pt|en>  guardar escolha (persistente)
  ca-launcher --list-versions lista versoes oficiais Mojang agrupadas (recentes/snapshots/antigas/Beta/Alpha)
  ca-launcher --install <v>   instala versao oficial (piston-meta, SHA1)
  ca-launcher --install-fabric <v>
  ca-launcher --fps-boost <v> [--preset qualidade|equilibrado|fps-maximo|turbo]
  ca-launcher --launch <v> [--offline <nome>] [--join <servidor>] [--dry-run]
  ca-launcher --launch-smart <v>  como --launch, com otimizacao por defeito
  ca-launcher --servers / --server-status [endereco]
  ca-launcher --profiles / --ca-mods
  ca-launcher --search <texto> [--type mod|modpack|resourcepack|datapack] [--mc <v>]
  ca-launcher --install-modpack <slug> [--mc <v>]  modpack Modrinth (.mrpack) em instancia propria
  ca-launcher --install-modpack-file <ficheiro.mrpack>
  ca-launcher --import-modpack <ficheiro.zip|.mrpack> [--mc <v>]  CurseForge/Prism/MultiMC/zip com mods -> perfil persistente
  ca-launcher --import-profile <pasta> [--mc <v>]   pasta de instancia de outro launcher -> perfil
  ca-launcher --list-profiles / --create-profile <nome> <versao> / --select-profile <nome> / --delete-profile <nome> [--apagar-ficheiros]
  ca-launcher --install-app   instala/atualiza o Launcher no PC (sem admin); --uninstall-app [--apagar-dados]; --portable nao instala
  ca-launcher --check-update  procura versao nova no GitHub (JSON); --update-now descarrega/instala/relanca; --no-auto-update abre sem atualizar
  ca-launcher --install-ca-hud   HUD Cao_Atrevido para a versao selecionada
  ca-launcher --list-datapacks   zona Datapacks C_A (catalogo + mundos + instalados)
  ca-launcher --install-datapack <id> [--world <nome>]   instala no mundo (saves/<mundo>/datapacks/)
  ca-launcher --download-datapack <id>   guarda o zip em Downloads
  ca-launcher --points   sincroniza Pontos C_A dos advancements
  ca-launcher --remove-datapack <id> [--world <nome>]
  ca-launcher --dev-console      consola de dev JSON (dev.log + game.log + processo + mods)
  ca-launcher --kill-game        para o Minecraft registado (pendurado invisivel)
  ca-launcher --host <v>      Fabric + e4mc oficial
  ca-launcher --help

Honesto: o Java certo por versao (26.x=25, 1.21=21, 1.16.5/Alpha/Beta=8 jre-legacy) vem do runtime oficial Mojang se faltar; Alpha/Beta/antigas sao vanilla limpo sem Fabric/Turbo/HUD; a janela nao precisa de Python instalado
  (no Windows o Python+Tkinter vai embutido no .exe; no C_A OS ja vem). Login Microsoft so no launcher oficial.`;

export async function main(argv = process.argv.slice(2)) {
  const arg = (flag: string) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : undefined; };
  let cfg = loadConfig();
  if (argv.includes("--help") || argv.includes("-h")) { console.log(HELP); return; }
  if (argv.includes("--version")) { console.log(VERSION); return; }
  if (argv.includes("--self-test")) {
    const report = await runSelfTest({ out: arg("--out"),
      guiProbe: argv.includes("--gui-probe") });
    console.log(JSON.stringify(report, null, 2));
    if (!report.ok) process.exitCode = 1;
    return;
  }
  if (arg("--select-version")) {
    const next = selectVersion(String(arg("--select-version")));
    console.log(JSON.stringify({ ok: true, selectedVersion: next.selectedVersion,
      activeAccount: next.activeAccount, gameDir: next.gameDir }, null, 2));
    return;
  }
  if (arg("--set-game-dir")) {
    const next = setGameDir(String(arg("--set-game-dir")));
    console.log(JSON.stringify({ ok: true, gameDir: next.gameDir,
      activeAccount: next.activeAccount,
      selectedVersion: next.selectedVersion }, null, 2));
    return;
  }
  if (arg("--set-language")) {
    const next = setLanguage(String(arg("--set-language")));
    console.log(JSON.stringify({ ok: true, language: next.language }, null, 2));
    return;
  }
  if (argv.includes("--install-app")) {
    console.log(JSON.stringify(installApp(), null, 2)); return;
  }
  if (argv.includes("--uninstall-app")) {
    console.log(JSON.stringify(uninstallApp(
      { apagarDados: argv.includes("--apagar-dados") }), null, 2)); return;
  }
  if (argv.includes("--check-update")) {
    console.log(JSON.stringify(await checkForUpdate(), null, 2)); return;
  }
  if (argv.includes("--update-now")) {
    const { update } = await checkForUpdate();
    if (!update) { console.log(JSON.stringify({ updated: false, current: VERSION,
      note: "Ja tens a versao mais recente." }, null, 2)); return; }
    const r = await downloadAndInstallUpdate(update);
    console.log(JSON.stringify({ updated: true, version: update.version,
      exe: r.exe, note: "Atualizado. Abre o C_A Launcher outra vez." }, null, 2));
    return;
  }
  if (argv.includes("--list-profiles")) {
    console.log(JSON.stringify(listProfiles(cfg), null, 2)); return;
  }
  if (arg("--create-profile")) {
    const i = argv.indexOf("--create-profile");
    const rec = createProfile(cfg, String(argv[i + 1] ?? ""), String(argv[i + 2] ?? ""));
    console.log(JSON.stringify({ profile: rec, dir: profileDir(rec.name) }, null, 2));
    return;
  }
  if (arg("--select-profile")) {
    console.log(JSON.stringify(selectProfile(cfg, String(arg("--select-profile"))), null, 2));
    return;
  }
  if (arg("--delete-profile")) {
    console.log(JSON.stringify(deleteProfile(cfg, String(arg("--delete-profile")),
      argv.includes("--apagar-ficheiros")), null, 2));
    return;
  }
  if (arg("--import-modpack")) {
    console.log(JSON.stringify(await importModpackFile(cfg,
      String(arg("--import-modpack")), { mcVersion: arg("--mc") ?? "" }), null, 2));
    return;
  }
  if (arg("--import-profile")) {
    console.log(JSON.stringify(await importProfileFolder(cfg,
      String(arg("--import-profile")), { mcVersion: arg("--mc") ?? "" }), null, 2));
    return;
  }
  if (argv.includes("--points")||argv.includes("--sync-points")) {
    console.log(JSON.stringify(syncCaPoints(cfg), null, 2)); return;
  }
  if (argv.includes("--list-datapacks")) {
    console.log(JSON.stringify(datapacksState(cfg), null, 2)); return;
  }
  if (arg("--install-datapack")) {
    console.log(JSON.stringify(installDatapack(cfg,
      String(arg("--install-datapack")), { world: arg("--world") }), null, 2));
    return;
  }
  if (arg("--download-datapack")) {
    console.log(JSON.stringify(downloadDatapack(
      String(arg("--download-datapack"))), null, 2));
    return;
  }
  if (arg("--remove-datapack")) {
    console.log(JSON.stringify(removeDatapack(cfg,
      String(arg("--remove-datapack")), { world: arg("--world") }), null, 2));
    return;
  }
  if (argv.includes("--check")) { console.log(JSON.stringify(state(cfg), null, 2)); return; }
  if (argv.includes("--dev-console")) {
    console.log(JSON.stringify(devConsoleState(cfg), null, 2)); return;
  }
  if (argv.includes("--kill-game")) {
    console.log(JSON.stringify(killGame(), null, 2)); return;
  }
  if (argv.includes("--profiles")) { console.log(JSON.stringify(installedProfiles(cfg.gameDir), null, 2)); return; }
  if (argv.includes("--ca-mods")) { console.log(JSON.stringify(CA_MODS, null, 2)); return; }
  if (argv.includes("--list-versions")) {
    const m = await fetchManifest();
    const groups = groupManifestVersions(m);
    console.log(JSON.stringify({ latest: m.latest,
      versions: groups[0]?.versions ?? [], groups,
      counts: Object.fromEntries(groups.map((g) => [g.group, g.versions.length])) }, null, 2));
    return;
  }
  if (arg("--install")) {
    const v = arg("--install")!;
    await installVersion(cfg, v);
    patchConfig({ selectedVersion: v }); // 3.0.3: seletor fica na instalada
    console.log(job.label); return;
  }
  if (arg("--install-fabric")) {
    const profileId = await installFabric(cfg, arg("--install-fabric")!);
    patchConfig({ selectedVersion: profileId });
    console.log(profileId); return;
  }
  if (arg("--search")) {
    console.log(JSON.stringify(await searchModrinth(arg("--search")!, arg("--type") ?? "mod", arg("--mc") ?? ""), null, 2));
    return;
  }
  if (arg("--host")) {
    const r = await installHostMod(cfg, arg("--host")!);
    console.log(JSON.stringify(r, null, 2)); return;
  }
  if (arg("--fps-boost")) {
    const r = await installFpsBoost(cfg, arg("--fps-boost")!, arg("--preset") ?? cfg.fpsPreset);
    if (r?.profileId) patchConfig({ selectedVersion: r.profileId });
    console.log(JSON.stringify(r, null, 2)); return;
  }
  if (argv.includes("--servers")) { console.log(JSON.stringify(cfg.servers, null, 2)); return; }
  if (argv.includes("--server-status")) {
    const addr = arg("--server-status") ?? cfg.servers[0]?.address ?? "";
    console.log(JSON.stringify(await fetchServerStatus(addr), null, 2)); return;
  }
  if (arg("--launch")) {
    const name = arg("--offline") ?? cfg.activeAccount;
    const r = await launchGame(cfg, arg("--launch")!, name, undefined, argv.includes("--dry-run"), arg("--join"));
    console.log(JSON.stringify(r, null, 2)); return;
  }
  if (arg("--set-config")) {
    const patch = JSON.parse(arg("--set-config")!);
    const next = patchConfig(patch);
    console.log(JSON.stringify(state(next), null, 2)); return;
  }
  if (arg("--add-account")) {
    const name = String(arg("--add-account")).trim().slice(0, 16);
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error("nome invalido (3-16 letras/numeros/_)");
    cfg = addAccount(name);
    console.log(JSON.stringify(state(cfg), null, 2)); return;
  }
  if (arg("--add-server")) {
    const i = argv.indexOf("--add-server");
    const parsed = parseServerAddress(String(argv[i + 2] ?? ""));
    if (!parsed) throw new Error("endereco invalido (ex.: o-meu-server.aternos.me)");
    const name = String(argv[i + 1] ?? "").trim().slice(0, 48) || parsed.display;
    if (!cfg.servers.some((sv) => sv.address === parsed.display)) {
      cfg.servers.push({ name, address: parsed.display });
    }
    saveConfig(cfg); console.log(JSON.stringify(state(cfg), null, 2)); return;
  }
  if (arg("--toggle-mod")) {
    toggleMod(instanceGameDir(cfg), String(arg("--toggle-mod")));
    console.log(JSON.stringify(state(cfg), null, 2)); return;
  }
  if (arg("--install-modpack")) {
    console.log(JSON.stringify(await installModpack(cfg,
      String(arg("--install-modpack")), arg("--mc") ?? ""), null, 2));
    return;
  }
  if (arg("--install-modpack-file")) {
    console.log(JSON.stringify(await installModpackFile(cfg,
      String(arg("--install-modpack-file"))), null, 2));
    return;
  }
  if (argv.includes("--install-ca-hud")) {
    console.log(JSON.stringify(await installCaHud(cfg), null, 2));
    return;
  }
  if (arg("--install-ca-mod")) {
    const id = String(arg("--install-ca-mod"));
    if (id === "cao-atrevido-hud") {
      console.log(JSON.stringify(await installCaHud(cfg), null, 2));
    } else {
      console.log(JSON.stringify({ path: installCaMod(cfg, id) }, null, 2));
    }
    return;
  }
  if (arg("--install-modrinth")) {
    const i = argv.indexOf("--install-modrinth");
    console.log(JSON.stringify(await installModrinth(cfg, String(argv[i + 1]),
      String(argv[i + 2] || "mod"), String(argv[i + 3] || "1.21.4")), null, 2));
    return;
  }
  if (arg("--launch-smart")) {
    let version = String(arg("--launch-smart"));
    const name = arg("--offline") ?? cfg.activeAccount;
    // 3.0.3: guardar conta+versao ANTES de jogar — fechar sem jogar
    // (ou crash) ja nao perde a escolha (amigo no Windows).
    cfg = patchConfig({ activeAccount: name, selectedVersion: version,
      accounts: cfg.accounts.some((a) => a.name === name)
        ? cfg.accounts : [...cfg.accounts, { name }] });
    let optimization: any = null;
    const activeInst = cfg.instances.find((i) => i.name === cfg.activeInstance);
    if (activeInst && version === activeInst.version &&
        (activeInst.modpack || (activeInst.source && activeInst.source !== "manual") ||
         (activeInst.loader && activeInst.loader !== "fabric" && activeInst.loader !== "vanilla"))) {
      optimization = { skipped: "perfil-modpack",
        note: "Perfil de modpack ativo: otimizacao automatica desligada para nao mexer nos mods do pack." };
    } else if (!supportsFabric(mcVersionOf(version))) {
      optimization = { skipped: "versao-antiga-vanilla",
        note: `${version} e Alpha/Beta/antiga: arranca vanilla limpo com Java 8 oficial Mojang, ` +
          "sem Fabric/Turbo/HUD/datapacks (nao existem para esta versao). " +
          "Sons antigos podem faltar e skins/capas podem nao aparecer; " +
          "multiplayer so em servidores da mesma versao." };
    } else if (isVanillaSelection(version)) {
      optimization = { skipped: "vanilla-escolhido",
        note: `${version} vanilla escolhido: arranca vanilla de verdade ` +
          "(Turbo aplica opcoes/JVM, nao troca o loader). " +
          "Para Fabric+mods, escolhe o perfil Fabric ou carrega Otimizar." };
      devLog(`vanilla escolhido (${version}): sem conversao para Fabric`);
    } else if (cfg.optimizeByDefault) {
      devLog(`otimizacao por defeito para ${version} (preset ${cfg.fpsPreset})...`);
      try {
        optimization = await ensureOptimization(cfg, version);
        devLog(`otimizacao pronta: perfil=${optimization.profileId}`);
        version = optimization.profileId;
        cfg = patchConfig({ selectedVersion: version });
      } catch (e: any) {
        devLog(`otimizacao falhou: ${e?.message ?? e} — arranca sem ela`);
        optimization = { error: String(e?.message ?? e),
          note: "Otimizacao falhou (rede?) — a arrancar sem ela desta vez." };
      }
    }
    const r = await launchGame(cfg, version, name, undefined, false, arg("--join"));
    console.log(JSON.stringify({ launched: true, version, optimization, ...r }, null, 2));
    return;
  }
  // Sem argumentos (ou --gui): auto-update ao abrir (2.2.4), instala no
  // PC se preciso e abre a janela nativa. Nada de HTML/browser/servidor.
  if (await maybeAutoUpdateAndRelaunch(argv, cfg)) return;
  if (maybeSelfInstallAndRelaunch(argv)) return;
  process.exitCode = await openGui();
}

if (import.meta.main) {
  main().catch((e) => { console.error(`Erro: ${e?.message ?? e}`); process.exit(1); });
}
