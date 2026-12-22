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
import webbrowser
from pathlib import Path

APP_NAME = "C_A Launcher"
VERSION = "0.1.0"
DEFAULT_USER = "Cao_Atrevido"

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
                  "launcher": "", "java_args": "", "accounts": [DEFAULT_USER]}


def load_config(path: Path | None = None) -> dict:
    path = path or config_path()
    cfg = dict(DEFAULT_CONFIG)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            cfg.update({k: v for k, v in data.items() if k in DEFAULT_CONFIG})
    except (OSError, ValueError):
        pass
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

    # Original C_A Studios palette: deep slate, grass-green accent, amber hint.
    bg, side, panel = "#0d1117", "#121a23", "#18222d"
    accent, accent_dark = "#4ade80", "#14532d"
    text, muted, line = "#eef4f8", "#93a7b8", "#243447"
    root.configure(bg=bg)

    style = ttk.Style(root)
    try:
        style.theme_use("clam")
    except tk.TclError:
        pass
    style.configure("TFrame", background=bg)
    style.configure("Side.TFrame", background=side)
    style.configure("Panel.TFrame", background=panel)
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
    style.configure("PanelMuted.TLabel", background=panel, foreground=muted,
                    font=("TkDefaultFont", 9))
    style.configure("Nav.TButton", background=side, foreground=text, relief="flat",
                    anchor="w", padding=(14, 10), font=("TkDefaultFont", 11))
    style.configure("NavActive.TButton", background=accent_dark, foreground="#eafff1",
                    relief="flat", anchor="w", padding=(14, 10),
                    font=("TkDefaultFont", 11, "bold"))
    style.configure("Play.TButton", background=accent, foreground="#06130b",
                    font=("TkDefaultFont", 14, "bold"), padding=12, relief="flat")
    style.configure("TButton", padding=7)
    style.map("Nav.TButton", background=[("active", panel)])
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

    def play():
        persist()
        entry = next((l for l in launchers if l["name"] == launcher_var.get()), None)
        if not entry:
            status.set("Nenhum launcher detetado — descarrega o oficial.")
            if messagebox.askyesno(APP_NAME, "Não encontrei Minecraft/Lunar instalado.\n"
                                   "Abrir a página oficial de download?"):
                webbrowser.open(OFFICIAL_DOWNLOAD_URL)
            return
        try:
            subprocess.Popen(launch_command(entry))
            status.set(f"A abrir {entry['name']}… faz login Microsoft lá dentro.")
        except OSError as exc:
            messagebox.showerror(APP_NAME, f"Não consegui abrir: {exc}")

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
    ttk.Label(p, text="Olá, " + (cfg["username"] or DEFAULT_USER) + " 👋",
              style="Title.TLabel").pack(anchor="w")
    ttk.Label(p, text="Escolhe o launcher e a versão, depois carrega JOGAR. "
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
    card(p, "Conta Microsoft (oficial)",
         "Este launcher nunca pede a tua password. O login faz-se no launcher "
         "oficial da Mojang/Microsoft; o perfil offline é só um nome local e "
         "não entra em servidores online.")
    row = ttk.Frame(p)
    row.pack(fill="x", pady=8)
    ttk.Button(row, text="Login Microsoft (oficial)",
               command=lambda: webbrowser.open(OFFICIAL_LOGIN_URL)).pack(
        side="left", expand=True, fill="x", padx=(0, 4))
    ttk.Button(row, text="Descarregar Minecraft oficial",
               command=lambda: webbrowser.open(OFFICIAL_DOWNLOAD_URL)).pack(
        side="left", expand=True, fill="x", padx=(4, 0))

    # ---------------------------------------------------------- Versões
    p = pages["versoes"]
    ttk.Label(p, text="Versões", style="Title.TLabel").pack(anchor="w")
    ttk.Label(p, text=("Instaladas em " + str(minecraft_dir() / "versions"))
              if local_versions else
              "Nenhuma versão local encontrada — lista conhecida; instala pelo launcher oficial.",
              style="Muted.TLabel", wraplength=620).pack(anchor="w", pady=(4, 12))
    listbox = tk.Listbox(p, bg=panel, fg=text, selectbackground=accent_dark,
                         relief="flat", font=("TkDefaultFont", 11), height=14)
    for v in versions:
        listbox.insert("end", "  " + v + ("   ● instalada" if v in local_versions else ""))
    if version_var.get() in versions:
        listbox.selection_set(versions.index(version_var.get()))
    listbox.pack(fill="both", expand=True)
    listbox.bind("<<ListboxSelect>>", lambda _e: version_var.set(
        versions[listbox.curselection()[0]]) if listbox.curselection() else None)

    # ---------------------------------------------------------- Mods
    p = pages["mods"]
    ttk.Label(p, text="Mods", style="Title.TLabel").pack(anchor="w")
    ttk.Label(p, text=f"{len(mods)} mod(s) em {mods_dir()}",
              style="Muted.TLabel", wraplength=620).pack(anchor="w", pady=(4, 12))
    modbox = tk.Listbox(p, bg=panel, fg=text, selectbackground=accent_dark,
                        relief="flat", font=("TkDefaultFont", 11), height=12)
    for m in mods or ["(sem mods — põe ficheiros .jar na pasta de mods)"]:
        modbox.insert("end", "  🧩 " + m)
    modbox.pack(fill="both", expand=True)
    ttk.Button(p, text="Abrir pasta de mods",
               command=lambda: open_folder(mods_dir())).pack(fill="x", pady=10)
    ttk.Label(p, text="Mods precisam de Fabric/Forge na versão certa — instala-os "
                      "pelo launcher que usas; aqui só geres a pasta.",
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
    ttk.Label(p, text="Precisas de possuir Minecraft: Java Edition. Não afiliado à Mojang/Microsoft.",
              style="Muted.TLabel", wraplength=620).pack(anchor="w")

    show("inicio")
    root.protocol("WM_DELETE_WINDOW", lambda: (persist(), root.destroy()))
    return root


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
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
