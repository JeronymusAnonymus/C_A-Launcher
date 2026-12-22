#!/usr/bin/env python3
"""C_A Launcher — a legitimate Minecraft launcher companion by C_A Studios.

Honest scope:
- Microsoft account sign-in happens ONLY in the official Minecraft Launcher /
  official Microsoft pages. This app never asks for or stores your password.
- The offline profile is just a local display name for launchers/servers that
  support offline mode. It does NOT bypass ownership: you need to own
  Minecraft: Java Edition. Online (premium) servers require the official login.
- This app detects and launches launchers you already installed (official
  Minecraft, Lunar Client, Prism/MultiMC, TLauncher if present), checks Java,
  lists installed versions, manages RAM preference and the mods folder.
"""
from __future__ import annotations

import json
import os
import platform
import re
import shutil
import subprocess
import sys
import urllib.request
import threading
import webbrowser
from pathlib import Path

APP_NAME = "C_A Launcher"
VERSION = "0.3.0"
DEFAULT_USER = "Cao_Atrevido"
DEFAULT_THEME = "liquid-glass"
# Liquid Glass (predefinido): vidro translucido simulado no Tkinter
# (sem blur real da janela) — camadas claras, aro especular, pilulas.
LIQUID_GLASS = {
    "bg": "#101820", "side": "#1b2836", "panel": "#243447",
    "glass": "#2c4258", "glass_light": "#3d5a76",
    "rim": "#9fd8ff", "specular": "#eaf7ff",
    "accent": "#4ade80", "accent_dark": "#1d6b45",
    "text": "#f2f8fc", "muted": "#b8cbdb", "line": "#4a6a86",
}

OFFICIAL_LOGIN_URL = "https://www.minecraft.net/en-us/login"
OFFICIAL_DOWNLOAD_URL = "https://www.minecraft.net/en-us/download"
MICROSOFT_ACCOUNT_URL = "https://account.microsoft.com/"
SKIN_URL = "https://minotar.net/helm/{user}/120.png"

# Fallback list shown when no local versions are found (informational only).
KNOWN_VERSIONS = ["1.21.4", "1.21.3", "1.21.1", "1.20.6", "1.20.4",
                  "1.20.1", "1.19.4", "1.18.2", "1.16.5", "1.12.2", "1.8.9"]


# ---------------------------------------------------------------- paths
def home() -> Path:
    return Path.home()


def minecraft_dir(system: str | None = None, home_dir: Path | None = None) -> Path:
    system = system or platform.system()
    h = home_dir or home()
    if system == "Windows":
        appdata = os.environ.get("APPDATA")
        return (Path(appdata) if appdata else h / "AppData" / "Roaming") / ".minecraft"
    if system == "Darwin":
        return h / "Library" / "Application Support" / "minecraft"
    return h / ".minecraft"


def config_dir(system: str | None = None, home_dir: Path | None = None) -> Path:
    system = system or platform.system()
    h = home_dir or home()
    if system == "Windows":
        appdata = os.environ.get("APPDATA")
        return (Path(appdata) if appdata else h / "AppData" / "Roaming") / "C_A-Launcher"
    if system == "Darwin":
        return h / "Library" / "Application Support" / "C_A-Launcher"
    xdg = os.environ.get("XDG_CONFIG_HOME")
    return (Path(xdg) if xdg else h / ".config") / "ca-launcher"


def config_path(**kw) -> Path:
    return config_dir(**kw) / "config.json"


DEFAULT_CONFIG = {"username": DEFAULT_USER, "ram_gb": 4, "version": "",
                  "launcher": "", "java_args": "", "accounts": [DEFAULT_USER],
                  "theme": DEFAULT_THEME}


def load_config(path: Path | None = None) -> dict:
    path = path or config_path()
    cfg = dict(DEFAULT_CONFIG)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            cfg.update({k: v for k, v in data.items() if k in DEFAULT_CONFIG})
    except (OSError, ValueError):
        pass
    cfg["theme"] = cfg.get("theme") or DEFAULT_THEME
    cfg["ram_gb"] = clamp_ram(cfg.get("ram_gb", 4))
    accounts = cfg.get("accounts")
    if not isinstance(accounts, list) or not accounts:
        accounts = [cfg["username"]]
    cfg["accounts"] = [str(a) for a in accounts if str(a).strip()]
    if cfg["username"] not in cfg["accounts"]:
        cfg["accounts"].insert(0, cfg["username"])
    return cfg


def save_config(cfg: dict, path: Path | None = None) -> Path:
    path = path or config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    clean = {k: cfg.get(k, DEFAULT_CONFIG[k]) for k in DEFAULT_CONFIG}
    clean["ram_gb"] = clamp_ram(clean["ram_gb"])
    if not isinstance(clean.get("accounts"), list) or not clean["accounts"]:
        clean["accounts"] = [clean["username"]]
    path.write_text(json.dumps(clean, indent=2, ensure_ascii=False) + "\n",
                    encoding="utf-8")
    return path


def clamp_ram(value) -> int:
    try:
        return max(1, min(32, int(value)))
    except (TypeError, ValueError):
        return 4


def java_args_for_ram(ram_gb) -> str:
    ram = clamp_ram(ram_gb)
    return f"-Xms{max(1, ram // 2)}G -Xmx{ram}G"


# ---------------------------------------------------------------- detection
def _candidates(system: str, h: Path) -> dict[str, list[Path]]:
    if system == "Windows":
        pf = Path(os.environ.get("ProgramFiles", r"C:\Program Files"))
        local = Path(os.environ.get("LOCALAPPDATA", h / "AppData" / "Local"))
        return {
            "Minecraft (oficial)": [
                pf / "Minecraft Launcher" / "MinecraftLauncher.exe",
                local / "Programs" / "Minecraft Launcher" / "MinecraftLauncher.exe",
                h / "AppData" / "Local" / "Microsoft" / "WindowsApps" / "MinecraftLauncher.exe",
            ],
            "Lunar Client": [
                local / "Programs" / "Lunar Client" / "Lunar Client.exe",
                h / ".lunarclient" / "Lunar Client.exe",
            ],
            "Prism Launcher": [local / "Programs" / "PrismLauncher" / "prismlauncher.exe"],
            "TLauncher (não oficial)": [h / "AppData" / "Roaming" / ".tlauncher" / "TLauncher.exe"],
        }
    if system == "Darwin":
        apps = Path("/Applications")
        return {
            "Minecraft (oficial)": [apps / "Minecraft.app"],
            "Lunar Client": [apps / "Lunar Client.app"],
            "Prism Launcher": [apps / "Prism Launcher.app"],
            "TLauncher (não oficial)": [apps / "TLauncher.app"],
        }
    return {
        "Minecraft (oficial)": [h / ".minecraft" / "launcher" / "minecraft-launcher",
                                Path("/usr/bin/minecraft-launcher"),
                                Path("/opt/minecraft-launcher/minecraft-launcher")],
        "Lunar Client": [h / ".lunarclient" / "lunarclient",
                         Path("/usr/bin/lunarclient"),
                         h / ".local" / "bin" / "lunarclient"],
        "Prism Launcher": [Path("/usr/bin/prismlauncher"), h / ".local" / "bin" / "prismlauncher"],
        "TLauncher (não oficial)": [h / ".tlauncher" / "TLauncher.jar"],
    }


def detect_launchers(system: str | None = None, home_dir: Path | None = None,
                     exists=None) -> list[dict]:
    """Return [{name, path, official}] for installed launchers found."""
    system = system or platform.system()
    h = home_dir or home()
    exists = exists or (lambda p: p.exists())
    found = []
    for name, paths in _candidates(system, h).items():
        for p in paths:
            if exists(p):
                found.append({"name": name, "path": str(p),
                              "official": name.startswith("Minecraft")})
                break
        else:
            # PATH lookup for Linux/macOS binaries
            exe = {"Minecraft (oficial)": "minecraft-launcher",
                   "Lunar Client": "lunarclient",
                   "Prism Launcher": "prismlauncher"}.get(name)
            if exe and system != "Windows":
                on_path = shutil.which(exe)
                if on_path:
                    found.append({"name": name, "path": on_path,
                                  "official": name.startswith("Minecraft")})
    return found


def installed_versions(mc_dir: Path | None = None) -> list[str]:
    mc_dir = mc_dir or minecraft_dir()
    versions_dir = mc_dir / "versions"
    found = []
    try:
        for child in sorted(versions_dir.iterdir()):
            if child.is_dir() and (child / f"{child.name}.json").exists():
                found.append(child.name)
    except OSError:
        pass
    return found


def mods_dir(mc_dir: Path | None = None) -> Path:
    return (mc_dir or minecraft_dir()) / "mods"


def list_mods(mc_dir: Path | None = None) -> list[str]:
    try:
        return sorted(p.name for p in mods_dir(mc_dir).iterdir()
                      if p.is_file() and p.suffix.lower() == ".jar")
    except OSError:
        return []


def parse_java_version(output: str) -> str | None:
    m = re.search(r'version "([^"]+)"', output or "")
    if m:
        return m.group(1)
    m = re.search(r"openjdk (\d[\w.\-]*)", output or "")
    return m.group(1) if m else None


def check_java(runner=None) -> dict:
    runner = runner or subprocess.run
    java = shutil.which("java")
    if not java:
        return {"found": False, "version": None, "path": None,
                "hint": "Java não encontrado. O launcher oficial traz o seu próprio Java; "
                        "para mods/servidores instala Temurin 21 (adoptium.net)."}
    try:
        proc = runner([java, "-version"], capture_output=True, text=True, timeout=10)
        version = parse_java_version((proc.stderr or "") + (proc.stdout or ""))
    except Exception:
        version = None
    return {"found": True, "version": version, "path": java, "hint": ""}


def launch_command(entry: dict, system: str | None = None) -> list[str]:
    system = system or platform.system()
    path = entry["path"]
    if system == "Darwin" and path.endswith(".app"):
        return ["open", "-a", path]
    if path.endswith(".jar"):
        return [shutil.which("java") or "java", "-jar", path]
    return [path]


def open_folder(path: Path, system: str | None = None, popen=None) -> list[str]:
    system = system or platform.system()
    path.mkdir(parents=True, exist_ok=True)
    if system == "Windows":
        cmd = ["explorer", str(path)]
    elif system == "Darwin":
        cmd = ["open", str(path)]
    else:
        cmd = ["xdg-open", str(path)]
    (popen or subprocess.Popen)(cmd)
    return cmd


def fetch_skin_png(username: str, opener=None, timeout: int = 8) -> bytes | None:
    """Download the head render for a username (minotar). None on failure."""
    user = re.sub(r"[^A-Za-z0-9_]", "", username or "") or DEFAULT_USER
    url = SKIN_URL.format(user=user)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "C_A-Launcher/" + VERSION})
        with (opener or urllib.request.urlopen)(req, timeout=timeout) as resp:
            data = resp.read()
        return data if data[:8] == b"\x89PNG\r\n\x1a\n" else None
    except Exception:
        return None


# ---------------------------------------------------------------- engine real
# Download oficial Mojang (piston-meta) + arranque Java direto.
# Offline: token "0", UUID offline deterministico — so singleplayer/LAN/
# servidores offline. Online premium exige login Microsoft oficial
# (launcher oficial ou app Azure propria; nunca pedimos password).
import hashlib
import uuid
import zipfile

PISTON_MANIFEST = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json"
ASSETS_BASE = "https://resources.download.minecraft.net"
FABRIC_META = "https://meta.fabricmc.net/v2/versions/loader"


def _fetch(url, opener=None, timeout=30):
    req = urllib.request.Request(url, headers={"User-Agent": "C_A-Launcher/" + VERSION})
    with (opener or urllib.request.urlopen)(req, timeout=timeout) as resp:
        return resp.read()


def fetch_json(url, opener=None):
    return json.loads(_fetch(url, opener).decode("utf-8"))


def remote_versions(opener=None):
    """[(id, type, url)] do manifesto oficial Mojang."""
    data = fetch_json(PISTON_MANIFEST, opener)
    return [(v["id"], v.get("type", "release"), v["url"])
            for v in data.get("versions", [])]


def offline_uuid(username):
    """UUID offline igual ao Java UUID.nameUUIDFromBytes('OfflinePlayer:'+nome)."""
    digest = bytearray(hashlib.md5(("OfflinePlayer:" + username).encode()).digest())
    digest[6] = (digest[6] & 0x0F) | 0x30
    digest[8] = (digest[8] & 0x3F) | 0x80
    return str(uuid.UUID(bytes=bytes(digest)))


def _os_name(system=None):
    return {"Windows": "windows", "Darwin": "osx"}.get(system or platform.system(), "linux")


def _arch():
    m = platform.machine().lower()
    return "arm64" if m in ("arm64", "aarch64") else "x86_64" if m in ("x86_64", "amd64") else m


def rules_allow(rules, system=None, features=None):
    if not rules:
        return True
    allowed = False
    for rule in rules:
        ok = True
        os_rule = rule.get("os") or {}
        if os_rule.get("name") and os_rule["name"] != _os_name(system):
            ok = False
        if os_rule.get("arch") and os_rule["arch"] not in (_arch(), "x86" if _arch() == "x86_64" else ""):
            ok = False
        for feat, want in (rule.get("features") or {}).items():
            if bool((features or {}).get(feat, False)) != bool(want):
                ok = False
        if ok:
            allowed = rule.get("action") == "allow"
    return allowed


def _sha1_ok(path, sha1):
    if not path.exists():
        return False
    if not sha1:
        return path.stat().st_size > 0
    h = hashlib.sha1()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest() == sha1


def download_file(url, dest, sha1=None, opener=None, progress=None, label=""):
    dest = Path(dest)
    if _sha1_ok(dest, sha1):
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    data = _fetch(url, opener, timeout=120)
    if sha1 and hashlib.sha1(data).hexdigest() != sha1:
        raise ValueError(f"SHA1 nao confere: {label or url}")
    tmp = dest.with_suffix(dest.suffix + ".part")
    tmp.write_bytes(data)
    tmp.replace(dest)
    if progress:
        progress(label or dest.name)
    return dest


def version_json_path(mc_dir, version_id):
    return Path(mc_dir) / "versions" / version_id / f"{version_id}.json"


def load_version_meta(mc_dir, version_id):
    return json.loads(version_json_path(mc_dir, version_id).read_text(encoding="utf-8"))


def resolve_meta(mc_dir, version_id, _seen=None):
    """Meta com inheritsFrom fundido (Fabric/Forge -> vanilla pai)."""
    meta = load_version_meta(mc_dir, version_id)
    parent_id = meta.get("inheritsFrom")
    if not parent_id or parent_id == version_id:
        return meta
    _seen = _seen or set()
    if version_id in _seen:
        raise ValueError("inheritsFrom circular")
    _seen.add(version_id)
    parent = resolve_meta(mc_dir, parent_id, _seen)
    merged = dict(parent)
    for key, value in meta.items():
        if key == "libraries":
            seen, libs = set(), []
            for lib in list(value) + list(parent.get("libraries", [])):
                name = lib.get("name", "")
                if name not in seen:
                    seen.add(name); libs.append(lib)
            merged[key] = libs
        elif key == "arguments":
            args = {k: list(v) for k, v in (parent.get("arguments") or {}).items()}
            for k, v in (value or {}).items():
                args[k] = args.get(k, []) + list(v)
            merged[key] = args
        else:
            merged[key] = value
    merged["id"] = version_id
    merged["_parent"] = parent_id
    return merged


def profile_type(version_id, meta=None):
    text = (version_id + " " + str((meta or {}).get("mainClass", ""))).lower()
    if "fabric" in text:
        return "fabric"
    if "neoforge" in text:
        return "neoforge"
    if "forge" in text:
        return "forge"
    return "vanilla"


def detect_profiles(mc_dir=None):
    mc_dir = Path(mc_dir or minecraft_dir())
    out = []
    for vid in installed_versions(mc_dir):
        try:
            meta = load_version_meta(mc_dir, vid)
        except Exception:
            meta = {}
        out.append({"id": vid, "type": profile_type(vid, meta),
                    "inheritsFrom": meta.get("inheritsFrom"),
                    "mainClass": meta.get("mainClass")})
    return out


def install_version(version_id, mc_dir=None, opener=None, progress=None):
    """Descarrega versao+client+libraries+natives+assets oficiais."""
    mc_dir = Path(mc_dir or minecraft_dir())
    mc_dir.mkdir(parents=True, exist_ok=True)
    meta_path = version_json_path(mc_dir, version_id)
    if not meta_path.exists():
        entry = next((v for v in remote_versions(opener) if v[0] == version_id), None)
        if not entry:
            raise ValueError(f"Versao desconhecida no manifesto Mojang: {version_id}")
        meta_path.parent.mkdir(parents=True, exist_ok=True)
        meta_path.write_bytes(_fetch(entry[2], opener))
    meta = load_version_meta(mc_dir, version_id)
    if meta.get("inheritsFrom") and not version_json_path(mc_dir, meta["inheritsFrom"]).exists():
        install_version(meta["inheritsFrom"], mc_dir, opener, progress)
    full = resolve_meta(mc_dir, version_id)
    # client jar (do pai se perfil modded nao tiver downloads)
    client = (full.get("downloads") or {}).get("client") or {}
    jar_id = full.get("_parent") or version_id
    jar = mc_dir / "versions" / jar_id / f"{jar_id}.jar"
    if client.get("url"):
        download_file(client["url"], jar, client.get("sha1"), opener, progress, "client.jar")
    natives_dir = mc_dir / "versions" / version_id / "natives"
    natives_dir.mkdir(parents=True, exist_ok=True)
    classpath = []
    for lib in full.get("libraries", []):
        if not rules_allow(lib.get("rules")):
            continue
        downloads = lib.get("downloads") or {}
        artifact = downloads.get("artifact")
        if artifact and artifact.get("url"):
            dest = mc_dir / "libraries" / artifact["path"]
            download_file(artifact["url"], dest, artifact.get("sha1"), opener, progress, lib.get("name", ""))
            classpath.append(dest)
        classifiers = downloads.get("classifiers") or {}
        natives = lib.get("natives") or {}
        key = natives.get(_os_name())
        if key:
            key = key.replace("${arch}", "64" if _arch() == "x86_64" else "32")
            nat = classifiers.get(key)
            if nat and nat.get("url"):
                dest = mc_dir / "libraries" / nat["path"]
                download_file(nat["url"], dest, nat.get("sha1"), opener, progress, "natives")
                with zipfile.ZipFile(dest) as zf:
                    for name in zf.namelist():
                        if not name.startswith("META-INF/") and not name.endswith("/"):
                            target = natives_dir / Path(name).name
                            target.write_bytes(zf.read(name))
    # assets
    asset_index = full.get("assetIndex") or {}
    index_id = asset_index.get("id") or full.get("assets") or "legacy"
    index_path = mc_dir / "assets" / "indexes" / f"{index_id}.json"
    if asset_index.get("url"):
        download_file(asset_index["url"], index_path, asset_index.get("sha1"), opener, progress, "assets index")
    if index_path.exists():
        objects = json.loads(index_path.read_text(encoding="utf-8")).get("objects", {})
        for name, obj in objects.items():
            h = obj["hash"]
            download_file(f"{ASSETS_BASE}/{h[:2]}/{h}",
                          mc_dir / "assets" / "objects" / h[:2] / h,
                          h, opener, progress, name)
    if progress:
        progress("pronto")
    return {"id": version_id, "type": profile_type(version_id, full),
            "jar": str(jar), "libraries": len(classpath),
            "natives": str(natives_dir), "assets_index": index_id}


def install_fabric(mc_version, loader_version=None, mc_dir=None, opener=None, progress=None):
    """Perfil Fabric oficial via meta.fabricmc.net (depois install_version)."""
    mc_dir = Path(mc_dir or minecraft_dir())
    if not loader_version:
        loaders = fetch_json(f"{FABRIC_META}/{mc_version}", opener)
        loader_version = loaders[0]["loader"]["version"]
    profile = fetch_json(f"{FABRIC_META}/{mc_version}/{loader_version}/profile/json", opener)
    vid = profile["id"]
    path = version_json_path(mc_dir, vid)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(profile, indent=2), encoding="utf-8")
    install_version(vid, mc_dir, opener, progress)
    return vid


def _expand_args(raw_args, placeholders, system=None, features=None):
    out = []
    for item in raw_args or []:
        if isinstance(item, str):
            values = [item]
        elif isinstance(item, dict) and rules_allow(item.get("rules"), system, features):
            v = item.get("value", [])
            values = [v] if isinstance(v, str) else list(v)
        else:
            continue
        for value in values:
            for key, repl in placeholders.items():
                value = value.replace("${" + key + "}", str(repl))
            out.append(value)
    return out


def build_launch_command(version_id, username, mc_dir=None, ram_gb=4, java=None,
                         access_token="0", user_type="legacy", width=1280, height=720):
    """Comando Java completo (lista argv) para a versao/perfil instalado."""
    mc_dir = Path(mc_dir or minecraft_dir())
    full = resolve_meta(mc_dir, version_id)
    jar_id = full.get("_parent") or version_id
    natives = mc_dir / "versions" / version_id / "natives"
    classpath = []
    for lib in full.get("libraries", []):
        if not rules_allow(lib.get("rules")):
            continue
        artifact = (lib.get("downloads") or {}).get("artifact")
        if artifact and artifact.get("path"):
            classpath.append(str(mc_dir / "libraries" / artifact["path"]))
    classpath.append(str(mc_dir / "versions" / jar_id / f"{jar_id}.jar"))
    sep = ";" if platform.system() == "Windows" else ":"
    index_id = (full.get("assetIndex") or {}).get("id") or full.get("assets") or "legacy"
    placeholders = {
        "auth_player_name": username, "version_name": version_id,
        "game_directory": str(mc_dir), "assets_root": str(mc_dir / "assets"),
        "assets_index_name": index_id,
        "auth_uuid": offline_uuid(username) if access_token == "0" else "",
        "auth_access_token": access_token, "user_type": user_type,
        "version_type": full.get("type", "release"),
        "natives_directory": str(natives), "launcher_name": "C_A-Launcher",
        "launcher_version": VERSION, "classpath": sep.join(classpath),
        "resolution_width": width, "resolution_height": height,
        "library_directory": str(mc_dir / "libraries"),
        "classpath_separator": sep,
    }
    java = java or shutil.which("java") or "java"
    cmd = [java, f"-Xms{max(1, clamp_ram(ram_gb)//2)}G", f"-Xmx{clamp_ram(ram_gb)}G"]
    jvm_raw = (full.get("arguments") or {}).get("jvm")
    if jvm_raw:
        cmd += _expand_args(jvm_raw, placeholders)
    else:
        cmd += [f"-Djava.library.path={natives}", "-cp", sep.join(classpath)]
    if "-cp" not in cmd and "--class-path" not in cmd:
        cmd += ["-cp", sep.join(classpath)]
    cmd.append(full["mainClass"])
    game_raw = (full.get("arguments") or {}).get("game")
    if game_raw:
        cmd += _expand_args(game_raw, placeholders,
                            features={"has_custom_resolution": True})
    elif full.get("minecraftArguments"):
        cmd += _expand_args(full["minecraftArguments"].split(), placeholders)
    return cmd


def launch_game(version_id, username, mc_dir=None, ram_gb=4, popen=None, **kw):
    cmd = build_launch_command(version_id, username, mc_dir, ram_gb, **kw)
    (popen or subprocess.Popen)(cmd, cwd=str(mc_dir or minecraft_dir()))
    return cmd


MICROSOFT_AUTH_GUIDANCE = (
    "Conta Microsoft/online: faz login no launcher oficial da Mojang/Microsoft "
    "(botao Login Microsoft oficial) — este launcher nunca pede a password e "
    "nao traz client-id Azure. O arranque direto aqui usa conta offline "
    "(singleplayer, LAN e servidores offline). Para servidores premium, "
    "joga pelo launcher oficial com a tua conta que possui o jogo.")

# ------------------------------------------------- mods exclusivos C_A
CA_MODS = [
    {"id": "cao-atrevido-world", "name": "Cao Atrevido — World Expansion",
     "kind": "datapack", "source": "github",
     "url": "https://codeload.github.com/JeronymusAnonymus/minecraft-datapack/zip/refs/heads/main",
     "inner": "cao_atrevido_pack",
     "desc": "Datapack do Miguel: dimensoes, biomas, funcoes e advancements (em progresso)."},
    {"id": "ca-starter", "name": "C_A Starter Pack", "kind": "datapack",
     "source": "bundled", "folder": "ca-starter",
     "desc": "Datapack exclusivo C_A Studios incluido no launcher (boas-vindas)."},
    {"id": "ca-liquid-glass-rp", "name": "C_A Liquid Glass Resourcepack",
     "kind": "resourcepack", "source": "bundled", "folder": "ca-liquid-glass-rp",
     "desc": "Resourcepack exclusivo C_A Studios incluido no launcher."},
]


def ca_mods_catalog():
    return [dict(m) for m in CA_MODS]


def list_worlds(mc_dir=None):
    saves = Path(mc_dir or minecraft_dir()) / "saves"
    try:
        return sorted(d.name for d in saves.iterdir() if d.is_dir())
    except OSError:
        return []


def _zip_folder(folder, dest_zip):
    dest_zip.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        for path in sorted(Path(folder).rglob("*")):
            if path.is_file():
                zf.write(path, path.relative_to(folder))
    return dest_zip


def install_ca_mod(mod_id, mc_dir=None, world=None, opener=None, bundled_root=None):
    """Instala mod/datapack/resourcepack exclusivo C_A.

    datapack -> saves/<world>/datapacks (ou .minecraft/ca-datapacks se
    nao houver mundo, para copiares); resourcepack -> resourcepacks/;
    kind mod -> mods/. Devolve caminho instalado."""
    mc_dir = Path(mc_dir or minecraft_dir())
    mod = next((m for m in CA_MODS if m["id"] == mod_id), None)
    if not mod:
        raise ValueError(f"Mod C_A desconhecido: {mod_id}")
    if mod["kind"] == "datapack":
        worlds = list_worlds(mc_dir)
        chosen = world or (worlds[0] if worlds else None)
        dest_dir = (mc_dir / "saves" / chosen / "datapacks") if chosen else (mc_dir / "ca-datapacks")
    elif mod["kind"] == "resourcepack":
        dest_dir = mc_dir / "resourcepacks"
    else:
        dest_dir = mc_dir / "mods"
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{mod['id']}.zip"
    if mod["source"] == "bundled":
        root = Path(bundled_root or Path(__file__).resolve().parent / "ca_mods")
        _zip_folder(root / mod["folder"], dest)
    else:
        data = _fetch(mod["url"], opener, timeout=120)
        import io
        with zipfile.ZipFile(io.BytesIO(data)) as src, \
                zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as out:
            marker = "/" + mod["inner"] + "/"
            wrote = 0
            for name in src.namelist():
                if marker in name and not name.endswith("/"):
                    out.writestr(name.split(marker, 1)[1], src.read(name)); wrote += 1
            if not wrote:
                raise ValueError("Datapack nao encontrado no ZIP do GitHub")
    return dest


# ---------------------------------------------------------------- GUI
def build_gui(root=None):  # pragma: no cover - exercised via Xvfb screenshot
    import tkinter as tk
    from tkinter import messagebox, ttk

    root = root or tk.Tk()
    root.title(f"{APP_NAME} {VERSION}")
    root.geometry("920x580")
    root.minsize(820, 520)

    cfg = load_config()
    launchers = detect_launchers()
    local_versions = installed_versions()
    versions = local_versions or list(KNOWN_VERSIONS)
    java = check_java()
    mods = list_mods()

    # Liquid Glass por defeito (vidro simulado: camadas + aro claro).
    g = LIQUID_GLASS
    bg, side, panel = g["bg"], g["side"], g["panel"]
    accent, accent_dark = g["accent"], g["accent_dark"]
    text, muted, line = g["text"], g["muted"], g["line"]
    root.configure(bg=bg)

    style = ttk.Style(root)
    try:
        style.theme_use("clam")
    except tk.TclError:
        pass
    style.configure("TFrame", background=bg)
    style.configure("Side.TFrame", background=side, relief="solid", borderwidth=1, bordercolor=line)
    style.configure("Panel.TFrame", background=panel, relief="solid", borderwidth=1, bordercolor=line)
    style.configure("TLabel", background=bg, foreground=text, font=("TkDefaultFont", 10))
    style.configure("Muted.TLabel", background=bg, foreground=muted, font=("TkDefaultFont", 9))
    style.configure("Title.TLabel", background=bg, foreground=text,
                    font=("TkDefaultFont", 22, "bold"))
    style.configure("H2.TLabel", background=bg, foreground=text,
                    font=("TkDefaultFont", 14, "bold"))
    style.configure("Side.TLabel", background=side, foreground=text)
    style.configure("SideMuted.TLabel", background=side, foreground=muted,
                    font=("TkDefaultFont", 9))
    style.configure("Brand.TLabel", background=side, foreground=accent,
                    font=("TkDefaultFont", 16, "bold"))
    style.configure("Panel.TLabel", background=panel, foreground=text)
    style.configure("PanelTitle.TLabel", background=panel, foreground=text, font=("TkDefaultFont", 22, "bold"))
    style.configure("PanelMuted.TLabel", background=panel, foreground=muted,
                    font=("TkDefaultFont", 9))
    style.configure("Nav.TButton", background=side, foreground=text, relief="flat",
                    anchor="w", padding=(14, 10), font=("TkDefaultFont", 11))
    style.configure("NavActive.TButton", background=g["glass_light"], foreground="#eafff1", borderwidth=1, bordercolor=g["rim"],
                    relief="flat", anchor="w", padding=(14, 10),
                    font=("TkDefaultFont", 11, "bold"))
    style.configure("Play.TButton", background=accent, foreground="#06130b",
                    font=("TkDefaultFont", 14, "bold"), padding=12, relief="flat")
    style.configure("TButton", padding=9, background=g["glass"], foreground=text,
                    relief="flat", borderwidth=1, bordercolor=line)
    style.map("TButton", background=[("active", g["glass_light"])])
    style.configure("TCombobox", fieldbackground=g["glass"], background=g["glass"],
                    foreground=text, arrowcolor=text, bordercolor=line, padding=6)
    style.map("TCombobox", fieldbackground=[("readonly", g["glass"])],
              foreground=[("readonly", text)])
    style.configure("TEntry", fieldbackground=g["glass"], foreground=text,
                    bordercolor=line, padding=6)
    style.configure("Horizontal.TScale", background=bg, troughcolor=g["glass"])
    style.map("Nav.TButton", background=[("active", g["glass"])])
    style.map("Play.TButton", background=[("active", "#6ee7a0")])

    user_var = tk.StringVar(value=cfg["username"])
    launcher_var = tk.StringVar(
        value=(cfg["launcher"] if cfg["launcher"] in [l["name"] for l in launchers]
               else (launchers[0]["name"] if launchers else "Nenhum detetado")))
    version_var = tk.StringVar(value=cfg["version"] or versions[0])
    ram_var = tk.IntVar(value=cfg["ram_gb"])
    status = tk.StringVar(value="Pronto a jogar.")

    def persist():
        cfg.update(username=user_var.get().strip() or DEFAULT_USER,
                   ram_gb=int(ram_var.get()), version=version_var.get(),
                   launcher=launcher_var.get(),
                   java_args=java_args_for_ram(ram_var.get()))
        name = cfg["username"]
        if name not in cfg.get("accounts", []):
            cfg["accounts"] = list(cfg.get("accounts", [])) + [name]
        save_config(cfg)

    def _busy(fn, done_msg):
        def work():
            try:
                result = fn(lambda label: root.after(0, status.set, f"A descarregar {label}…"))
                root.after(0, status.set, done_msg(result))
            except Exception as exc:
                root.after(0, status.set, f"Erro: {exc}")
                root.after(0, messagebox.showerror, APP_NAME, str(exc))
        threading.Thread(target=work, daemon=True).start()

    def install_selected():
        persist(); vid = version_var.get()
        status.set(f"A instalar {vid} (Mojang oficial)…")
        _busy(lambda prog: install_version(vid, progress=prog),
              lambda r: f"{vid} instalada: {r['libraries']} bibliotecas, assets {r['assets_index']}.")

    def install_fabric_selected():
        persist(); vid = version_var.get()
        status.set(f"A instalar Fabric para {vid}…")
        def fn(prog):
            profile = install_fabric(vid, progress=prog)
            root.after(0, version_var.set, profile)
            return profile
        _busy(fn, lambda r: f"Fabric pronto: {r}. Carrega JOGAR.")

    def play():
        """JOGAR direto: descarrega (se preciso) e arranca Java offline."""
        persist(); vid = version_var.get(); user = user_var.get().strip() or DEFAULT_USER
        if not check_java()["found"]:
            messagebox.showerror(APP_NAME, "Java nao encontrado. Instala Temurin 21 (adoptium.net) "
                                 "ou usa o launcher oficial, que traz o seu Java.")
            return
        status.set(f"A preparar {vid} para {user}…")
        def fn(prog):
            install_version(vid, progress=prog)
            return launch_game(vid, user, ram_gb=int(ram_var.get()))
        _busy(fn, lambda cmd: f"Minecraft {vid} a arrancar como {user} (offline).")

    def play_external():
        persist()
        entry = next((l for l in launchers if l["name"] == launcher_var.get()), None)
        if not entry:
            status.set("Nenhum launcher externo detetado.")
            if messagebox.askyesno(APP_NAME, "Abrir pagina oficial de download?"):
                webbrowser.open(OFFICIAL_DOWNLOAD_URL)
            return
        subprocess.Popen(launch_command(entry))
        status.set(f"A abrir {entry['name']}… login Microsoft la dentro.")

    def copy_launch_command():
        try:
            cmd = build_launch_command(version_var.get(), user_var.get().strip() or DEFAULT_USER,
                                       ram_gb=int(ram_var.get()))
            root.clipboard_clear(); root.clipboard_append(" ".join(cmd))
            status.set("Comando de arranque copiado.")
        except Exception as exc:
            status.set(f"Instala a versao primeiro ({exc}).")

    # ---------------------------------------------------------- sidebar
    sidebar = ttk.Frame(root, style="Side.TFrame", padding=(16, 18), width=210)
    sidebar.pack(side="left", fill="y")
    sidebar.pack_propagate(False)
    ttk.Label(sidebar, text="⛏  C_A", style="Brand.TLabel").pack(anchor="w")
    ttk.Label(sidebar, text="LAUNCHER", style="SideMuted.TLabel").pack(anchor="w", pady=(0, 22))

    content = ttk.Frame(root, padding=(26, 22))
    content.pack(side="left", fill="both", expand=True)

    pages: dict[str, ttk.Frame] = {}
    nav_buttons: dict[str, ttk.Button] = {}

    def show(name: str):
        for key, frame in pages.items():
            frame.pack_forget()
            nav_buttons[key].configure(style="Nav.TButton")
        pages[name].pack(fill="both", expand=True)
        nav_buttons[name].configure(style="NavActive.TButton")

    for key, label in [("inicio", "⌂   Início"), ("versoes", "▦   Versões"),
                       ("mods", "🧩  Mods"), ("definicoes", "⚙   Definições")]:
        btn = ttk.Button(sidebar, text=label, style="Nav.TButton",
                         command=lambda k=key: show(k))
        btn.pack(fill="x", pady=2)
        nav_buttons[key] = btn
        pages[key] = ttk.Frame(content)

    # Sidebar footer: profile + play
    footer = ttk.Frame(sidebar, style="Side.TFrame")
    footer.pack(side="bottom", fill="x")
    skin_label = ttk.Label(footer, text="⛏", style="Side.TLabel",
                           font=("TkDefaultFont", 40))
    skin_label.pack(pady=(0, 2))
    ttk.Label(footer, textvariable=user_var, style="Side.TLabel",
              font=("TkDefaultFont", 11, "bold")).pack()
    ttk.Label(footer, text="perfil offline local", style="SideMuted.TLabel").pack(pady=(0, 10))
    ttk.Button(footer, text="▶   JOGAR", style="Play.TButton", command=play).pack(fill="x")
    ttk.Label(footer, textvariable=status, style="SideMuted.TLabel",
              wraplength=178).pack(anchor="w", pady=(8, 0))

    def refresh_skin():
        data = fetch_skin_png(user_var.get())
        if data:
            try:
                img = tk.PhotoImage(data=data)
                skin_label.configure(image=img, text="")
                skin_label.image = img
                try:
                    home_skin.configure(image=img, text="")
                    home_skin.image = img
                except Exception:
                    pass
                return
            except tk.TclError:
                pass
        skin_label.configure(text="⛏", image="")

    root.after(300, refresh_skin)

    def card(parent, title, body):
        frame = ttk.Frame(parent, style="Panel.TFrame", padding=14)
        frame.pack(fill="x", pady=6)
        ttk.Label(frame, text=title, style="Panel.TLabel",
                  font=("TkDefaultFont", 11, "bold")).pack(anchor="w")
        ttk.Label(frame, text=body, style="PanelMuted.TLabel",
                  wraplength=600).pack(anchor="w", pady=(3, 0))
        return frame

    # ---------------------------------------------------------- Início
    p = pages["inicio"]
    hero = ttk.Frame(p, style="Panel.TFrame", padding=14)
    hero.pack(fill="x", pady=(0, 12))
    home_skin = ttk.Label(hero, text="⛏", style="Panel.TLabel", font=("TkDefaultFont", 54))
    home_skin.pack(side="left", padx=(0, 14))
    hero_text = ttk.Frame(hero, style="Panel.TFrame"); hero_text.pack(side="left", fill="x", expand=True)
    ttk.Label(hero_text, text="Olá, " + (cfg["username"] or DEFAULT_USER) + " 👋",
              style="PanelTitle.TLabel").pack(anchor="w")
    ttk.Label(hero_text, text="Skin da conta offline ativa · Liquid Glass",
              style="PanelMuted.TLabel").pack(anchor="w")
    ttk.Button(hero_text, text="↻ Atualizar skin", command=lambda: refresh_skin()).pack(anchor="w", pady=(8, 0))
    ttk.Label(p, text="JOGAR descarrega da Mojang oficial e arranca direto (offline). "
                      "Login Microsoft sempre no launcher oficial.",
              style="Muted.TLabel", wraplength=620).pack(anchor="w", pady=(4, 14))
    ttk.Label(p, text="Launcher instalado").pack(anchor="w")
    ttk.Combobox(p, textvariable=launcher_var, state="readonly",
                 values=[l["name"] for l in launchers] or ["Nenhum detetado"]).pack(
        fill="x", pady=(3, 10))
    ttk.Label(p, text="Versão").pack(anchor="w")
    ttk.Combobox(p, textvariable=version_var, values=versions,
                 state="readonly").pack(fill="x", pady=(3, 6))
    found = ", ".join(l["name"] for l in launchers) or "nenhum ainda"
    card(p, "Detetado neste PC", f"Launchers: {found}\n"
         f"Versões locais: {len(local_versions)} · Mods: {len(mods)} · "
         f"Java: {java['version'] if java['found'] else 'não encontrado no PATH'}")
    card(p, "Conta Microsoft (oficial)", MICROSOFT_AUTH_GUIDANCE)
    row = ttk.Frame(p)
    row.pack(fill="x", pady=8)
    ttk.Button(row, text="Login Microsoft (oficial)",
               command=lambda: webbrowser.open(OFFICIAL_LOGIN_URL)).pack(
        side="left", expand=True, fill="x", padx=(0, 4))
    ttk.Button(row, text="Descarregar Minecraft oficial",
               command=lambda: webbrowser.open(OFFICIAL_DOWNLOAD_URL)).pack(
        side="left", expand=True, fill="x", padx=(4, 0))
    row2 = ttk.Frame(p); row2.pack(fill="x", pady=4)
    for label, cmd in [("⬇ Instalar versão", install_selected),
                       ("🧩 Instalar Fabric", install_fabric_selected),
                       ("↗ Launcher externo", play_external)]:
        ttk.Button(row2, text=label, command=cmd).pack(
            side="left", expand=True, fill="x", padx=2)
    row3 = ttk.Frame(p); row3.pack(fill="x", pady=4)
    for label, cmd in [("📁 Pasta .minecraft", lambda: open_folder(minecraft_dir())),
                       ("🧩 Pasta mods", lambda: open_folder(mods_dir())),
                       ("⧉ Copiar comando", copy_launch_command)]:
        ttk.Button(row3, text=label, command=cmd).pack(
            side="left", expand=True, fill="x", padx=2)

    # ---------------------------------------------------------- Versões
    p = pages["versoes"]
    ttk.Label(p, text="Versões", style="Title.TLabel").pack(anchor="w")
    ttk.Label(p, text=("Instaladas em " + str(minecraft_dir() / "versions"))
              if local_versions else
              "Nenhuma versão local encontrada — lista conhecida; instala pelo launcher oficial.",
              style="Muted.TLabel", wraplength=620).pack(anchor="w", pady=(4, 12))
    listbox = tk.Listbox(p, bg=g["glass"], highlightbackground=line, highlightthickness=1, fg=text, selectbackground=accent_dark,
                         relief="flat", font=("TkDefaultFont", 11), height=14)
    for v in versions:
        listbox.insert("end", "  " + v + ("   ● instalada" if v in local_versions else ""))
    if version_var.get() in versions:
        listbox.selection_set(versions.index(version_var.get()))
    listbox.pack(fill="both", expand=True)
    listbox.bind("<<ListboxSelect>>", lambda _e: version_var.set(
        versions[listbox.curselection()[0]]) if listbox.curselection() else None)
    vrow = ttk.Frame(p); vrow.pack(fill="x", pady=8)
    ttk.Button(vrow, text="⬇ Instalar selecionada", command=install_selected).pack(
        side="left", expand=True, fill="x", padx=2)
    ttk.Button(vrow, text="▶ Jogar selecionada", command=play).pack(
        side="left", expand=True, fill="x", padx=2)
    ttk.Button(vrow, text="📁 Abrir pasta versions",
               command=lambda: open_folder(minecraft_dir() / "versions")).pack(
        side="left", expand=True, fill="x", padx=2)
    profiles = detect_profiles()
    if profiles:
        card(p, "Perfis detetados", "\n".join(
            f"{x['id']} · {x['type']}" + (f" (de {x['inheritsFrom']})" if x["inheritsFrom"] else "")
            for x in profiles))

    # ---------------------------------------------------------- Mods
    p = pages["mods"]
    ttk.Label(p, text="Mods", style="Title.TLabel").pack(anchor="w")
    ttk.Label(p, text=f"{len(mods)} mod(s) em {mods_dir()}",
              style="Muted.TLabel", wraplength=620).pack(anchor="w", pady=(4, 12))
    modbox = tk.Listbox(p, bg=g["glass"], highlightbackground=line, highlightthickness=1, fg=text, selectbackground=accent_dark,
                        relief="flat", font=("TkDefaultFont", 11), height=12)
    for m in mods or ["(sem mods — põe ficheiros .jar na pasta de mods)"]:
        modbox.insert("end", "  🧩 " + m)
    modbox.pack(fill="both", expand=True)
    mrow = ttk.Frame(p); mrow.pack(fill="x", pady=10)
    ttk.Button(mrow, text="📁 Abrir pasta de mods",
               command=lambda: open_folder(mods_dir())).pack(side="left", expand=True, fill="x", padx=2)
    ttk.Button(mrow, text="🧩 Instalar Fabric", command=install_fabric_selected).pack(
        side="left", expand=True, fill="x", padx=2)
    ttk.Button(mrow, text="▶ Jogar com mods", command=play).pack(
        side="left", expand=True, fill="x", padx=2)
    card(p, "★ Mods exclusivos C_A", "Datapacks/resourcepacks do Miguel/C_A Studios. "
         "Datapack vai para o primeiro mundo (saves/.../datapacks); resourcepack para resourcepacks/.")
    for mod in ca_mods_catalog():
        mframe = ttk.Frame(p, style="Panel.TFrame", padding=10)
        mframe.pack(fill="x", pady=4)
        ttk.Label(mframe, text=f"{mod['name']} · {mod['kind']}", style="Panel.TLabel",
                  font=("TkDefaultFont", 11, "bold")).pack(anchor="w")
        ttk.Label(mframe, text=mod["desc"], style="PanelMuted.TLabel", wraplength=560).pack(anchor="w")
        ttk.Button(mframe, text="⬇ Instalar " + mod["name"],
                   command=lambda mid=mod["id"], name=mod["name"]: _busy(
                       lambda prog, mid=mid: install_ca_mod(mid),
                       lambda dest, name=name: f"{name} instalado em {dest}")).pack(anchor="w", pady=(6, 0))
    ttk.Label(p, text="Fabric instala-se aqui; perfis Forge/NeoForge ja instalados sao detetados "
                      "e arrancam pelo JOGAR. Poe os .jar na pasta mods.",
              style="Muted.TLabel", wraplength=620).pack(anchor="w")

    # ---------------------------------------------------------- Definições
    p = pages["definicoes"]
    ttk.Label(p, text="Definições", style="Title.TLabel").pack(anchor="w", pady=(0, 14))
    ttk.Label(p, text="Conta offline ativa").pack(anchor="w")
    account_box = ttk.Combobox(p, textvariable=user_var, state="readonly",
                               values=cfg.get("accounts", [DEFAULT_USER]))
    account_box.pack(fill="x", pady=(3, 10))
    account_box.bind("<<ComboboxSelected>>", lambda _e: refresh_skin())
    ttk.Label(p, text="Nova conta offline (nome)").pack(anchor="w")
    ttk.Entry(p, textvariable=user_var).pack(fill="x", pady=(3, 4))
    ttk.Button(p, text="Atualizar skin", command=refresh_skin).pack(anchor="w", pady=(0, 14))
    ram_label = ttk.Label(p, text=f"RAM: {cfg['ram_gb']} GB  ({java_args_for_ram(cfg['ram_gb'])})")
    ram_label.pack(anchor="w")
    ttk.Scale(p, from_=1, to=16, variable=ram_var,
              command=lambda _v: ram_label.configure(
                  text=f"RAM: {ram_var.get()} GB  ({java_args_for_ram(ram_var.get())})")).pack(
        fill="x", pady=(3, 14))
    java_text = (f"Java {java['version'] or '?'} — {java['path']}" if java["found"]
                 else "Java não encontrado no PATH (o launcher oficial traz o dele).")
    card(p, "Java", java_text)
    card(p, "Onde ficam as definições", str(config_path()))
    ttk.Button(p, text="Guardar definições",
               command=lambda: (persist(), status.set("Definições guardadas."))).pack(
        fill="x", pady=10)
    drow = ttk.Frame(p); drow.pack(fill="x", pady=4)
    ttk.Button(drow, text="📁 Pasta .minecraft",
               command=lambda: open_folder(minecraft_dir())).pack(side="left", expand=True, fill="x", padx=2)
    ttk.Button(drow, text="⧉ Copiar comando", command=copy_launch_command).pack(
        side="left", expand=True, fill="x", padx=2)
    ttk.Button(drow, text="↗ Conta Microsoft",
               command=lambda: webbrowser.open(MICROSOFT_ACCOUNT_URL)).pack(
        side="left", expand=True, fill="x", padx=2)
    ttk.Label(p, text="Precisas de possuir Minecraft: Java Edition. Não afiliado à Mojang/Microsoft.",
              style="Muted.TLabel", wraplength=620).pack(anchor="w")

    show("inicio")
    root.protocol("WM_DELETE_WINDOW", lambda: (persist(), root.destroy()))
    return root


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--help" in argv or "-h" in argv:
        print("C_A Launcher", VERSION)
        print("  --check | --list-versions | --profiles")
        print("  --install <versao> | --install-fabric <versao>")
        print("  --launch <versao> --offline <nome> [--dry-run]")
        return 0
    def opt(name, default=None):
        return argv[argv.index(name) + 1] if name in argv and argv.index(name) + 1 < len(argv) else default
    if "--list-versions" in argv:
        for vid, typ, _url in remote_versions()[:40]:
            print(vid, typ)
        return 0
    if "--ca-mods" in argv:
        print(json.dumps(ca_mods_catalog(), indent=2, ensure_ascii=False)); return 0
    if "--install-ca-mod" in argv:
        print(install_ca_mod(opt("--install-ca-mod"), world=opt("--world"))); return 0
    if "--profiles" in argv:
        print(json.dumps(detect_profiles(), indent=2, ensure_ascii=False)); return 0
    if "--install" in argv:
        print(json.dumps(install_version(opt("--install"),
              progress=lambda label: print("...", label)), indent=2, ensure_ascii=False))
        return 0
    if "--install-fabric" in argv:
        print(install_fabric(opt("--install-fabric"),
              progress=lambda label: print("...", label))); return 0
    if "--launch" in argv:
        vid, user = opt("--launch"), opt("--offline", DEFAULT_USER)
        cfg = load_config()
        if "--dry-run" in argv:
            print(" ".join(build_launch_command(vid, user, ram_gb=cfg["ram_gb"])))
        else:
            install_version(vid, progress=lambda label: print("...", label))
            print(" ".join(launch_game(vid, user, ram_gb=cfg["ram_gb"])))
        return 0
    if "--check" in argv:
        print(json.dumps({"version": VERSION, "launchers": detect_launchers(),
                          "versions": installed_versions(), "java": check_java(),
                          "mods": list_mods(), "config": load_config()},
                         indent=2, ensure_ascii=False))
        return 0
    build_gui().mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
