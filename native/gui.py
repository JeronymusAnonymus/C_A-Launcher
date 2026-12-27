#!/usr/bin/env python3
"""C_A Launcher — janela nativa (Tkinter), sem HTML e sem browser.

Aplicação normal de desktop: barra lateral, contas offline, versões
oficiais Mojang, servidores, mods e Definições. O motor (downloads
SHA1, Fabric, otimização, arranque Java) é o launcher.ts/binário,
chamado por CLI com JSON — esta janela não serve páginas nem abre
browser nenhum. Login Microsoft só no launcher oficial.
"""
import json
import os
import queue
import re
import subprocess
import sys
import threading
import tkinter as tk
import webbrowser
from tkinter import filedialog, messagebox, ttk

# A versao mostrada vem do motor (CA_LAUNCHER_VERSION, posta pelo
# launcher.ts ao abrir a janela): nunca mais fica presa numa versao
# antiga como aconteceu na 2.2.7/2.2.8 (janela dizia 2.2.6).
VERSION = os.environ.get("CA_LAUNCHER_VERSION") or "3.0.8"
# Liquid Glass: paineis translucidos (alpha da janela) + tons de vidro.
BG, PANEL, CARD, TEXT, MUTED, ACCENT, GREEN = (
    "#141a2a", "#1b2338", "#27314d", "#f2f5ff", "#aebbd8", "#5ac8fa", "#2fbf71")
GLASS_DEFAULT_OPACITY = 0.90  # 90% opaco: ve-se atraves, texto legivel
FONT = ("Segoe UI", 10)
FONT_SMALL = ("Segoe UI", 9)
# 3.0.3: o seletor de versao nunca nasce vazio num PC novo (antes so
# mostrava versoes ja instaladas, por isso no Windows do amigo estava
# vazio e nao havia nada para selecionar/guardar). Instalar/JOGAR
# descarrega a escolhida; as instaladas entram a frente destas.
FALLBACK_VERSIONS = ["26.4.1", "26.4", "26.3", "1.21.11", "1.21.10",
                     "1.21.8", "1.21.4", "1.21.1", "1.20.6", "1.20.1"]


def local_config_dir():
    """Mesma pasta de dados do motor (launcher.ts configDir)."""
    home = os.path.expanduser("~")
    if sys.platform.startswith("win"):
        return os.path.join(os.environ.get("APPDATA") or
                            os.path.join(home, "AppData", "Roaming"),
                            "C_A-Launcher")
    if sys.platform == "darwin":
        return os.path.join(home, "Library", "Application Support",
                            "C_A-Launcher")
    return os.path.join(os.environ.get("XDG_CONFIG_HOME") or
                        os.path.join(home, ".config"), "ca-launcher")


def read_local_config():
    try:
        with open(os.path.join(local_config_dir(), "config.json"),
                  encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def write_local_config(patch, add_account=None):
    """3.0.4: a janela grava conta/versao DIRETAMENTE no config.json.

    No Windows do amigo os seletores ficavam vazios e nada guardava:
    dependiam do motor responder ao --check/--add-account, e se esse
    spawn falhava/demorava, a janela nunca preenchia nem guardava.
    Agora conta+versao persistem mesmo com o motor morto; o motor
    continua a ser avisado em segundo plano (sincroniza o resto)."""
    try:
        cfg = read_local_config()
        cfg.update(patch)
        if add_account:
            accounts = [a for a in cfg.get("accounts", [])
                        if isinstance(a, dict) and a.get("name")]
            if not any(a["name"] == add_account for a in accounts):
                accounts.append({"name": add_account})
            cfg["accounts"] = accounts
            cfg["activeAccount"] = add_account
        folder = local_config_dir()
        os.makedirs(folder, exist_ok=True)
        tmp = os.path.join(folder, "config.json.tmp-gui")
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(cfg, fh, indent=2)
        os.replace(tmp, os.path.join(folder, "config.json"))
        return True
    except Exception:
        return False


def engine_cmd():
    raw = os.environ.get("CA_LAUNCHER_ENGINE", "")
    if raw:
        try:
            cmd = json.loads(raw)
            if isinstance(cmd, list) and cmd:
                return [str(c) for c in cmd]
        except ValueError:
            pass
    here = os.path.dirname(os.path.abspath(__file__))
    for name in ("C_A-Launcher", "C_A-Launcher.exe",
                 "C_A-Launcher-linux-x64", "C_A-Launcher-windows-x64.exe"):
        path = os.path.join(here, name)
        if os.path.isfile(path):
            return [path]
    ts = os.path.join(here, "launcher.ts")
    if os.path.isfile(ts):
        return ["bun", ts]
    return ["ca-launcher"]


class Engine:
    # Escritas de config serializadas: varios motores ao mesmo tempo
    # (aba/conta/versao) sobrescreviam-se e o seletor voltava vazio.
    _write_lock = threading.Lock()
    _WRITE_FLAGS = ("--set-config", "--add-account", "--add-server")

    def __init__(self):
        self.cmd = engine_cmd()

    def call(self, *args, timeout=1800):
        if args and args[0] in self._WRITE_FLAGS:
            with self._write_lock:
                return self._call(*args, timeout=timeout)
        return self._call(*args, timeout=timeout)

    def _call(self, *args, timeout=1800):
        kwargs = {}
        if hasattr(subprocess, "CREATE_NO_WINDOW"):
            kwargs["creationflags"] = subprocess.CREATE_NO_WINDOW
        proc = subprocess.run(self.cmd + list(args), capture_output=True,
                              text=True, encoding="utf-8", errors="replace",
                              stdin=subprocess.DEVNULL, timeout=timeout,
                              **kwargs)
        out = (proc.stdout or "").strip()
        if proc.returncode != 0:
            raise RuntimeError((proc.stderr or out or "motor falhou").strip()[-1500:])
        try:
            return json.loads(out) if out else {}
        except ValueError:
            return {"text": out}


class LauncherApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("C_A Launcher — C_A Studios")
        self.geometry("980x640")
        self.minsize(820, 540)
        self.configure(bg=BG)
        self.glass_enabled = True
        self.glass_opacity = GLASS_DEFAULT_OPACITY
        self._apply_glass()
        self.engine = Engine()
        self.state = {}
        self._refresh_gen = 0
        self._queue = queue.Queue()
        self.after(80, self._drain)
        self._style()
        self._build()
        self.refresh()

    def _apply_glass(self):
        """Liquid Glass transparente: alpha real da janela quando o
        compositor suporta (X11/Windows/macOS); sem suporte, fica opaco
        com os tons de vidro - nunca crasha nem fica invisivel."""
        opacity = self.glass_opacity if self.glass_enabled else 1.0
        opacity = min(1.0, max(0.70, float(opacity)))
        try:
            self.attributes("-alpha", opacity)
        except tk.TclError:
            pass
        return opacity

    # ---------- aspeto: botões pequenos ----------
    def _style(self):
        style = ttk.Style(self)
        try:
            style.theme_use("clam")
        except tk.TclError:
            pass
        style.configure(".", background=BG, foreground=TEXT, font=FONT)
        style.configure("TFrame", background=BG)
        style.configure("Panel.TFrame", background=PANEL)
        style.configure("Card.TFrame", background=CARD)
        style.configure("TLabel", background=BG, foreground=TEXT)
        style.configure("Muted.TLabel", background=BG, foreground=MUTED, font=FONT_SMALL)
        style.configure("Title.TLabel", font=("Segoe UI", 20, "bold"))
        style.configure("H.TLabel", font=("Segoe UI", 13, "bold"))
        # Botões pequenos: padding curto, letra 9-10.
        style.configure("TButton", background=CARD, foreground=TEXT,
                        font=FONT_SMALL, padding=(8, 3), borderwidth=0)
        style.map("TButton", background=[("active", "#2a3350")])
        style.configure("Nav.TButton", background=PANEL, font=FONT_SMALL,
                        padding=(8, 4), anchor="w")
        style.map("Nav.TButton", background=[("active", CARD)])
        style.configure("NavActive.TButton", background=ACCENT,
                        foreground="#06283d", font=("Segoe UI", 9, "bold"),
                        padding=(8, 4), anchor="w")
        style.map("NavActive.TButton", background=[("active", ACCENT)])
        style.configure("Play.TButton", background=GREEN, foreground="#06281a",
                        font=("Segoe UI", 13, "bold"), padding=(22, 7))
        style.map("Play.TButton", background=[("active", "#45d98a")])
        style.configure("TEntry", fieldbackground=CARD, foreground=TEXT,
                        insertcolor=TEXT, padding=4)
        style.configure("TCombobox", fieldbackground=CARD, background=CARD,
                        foreground=TEXT, padding=3, arrowcolor=TEXT)
        style.map("TCombobox",
                  fieldbackground=[("readonly", CARD), ("disabled", CARD)],
                  foreground=[("readonly", TEXT)],
                  selectbackground=[("readonly", CARD)],
                  selectforeground=[("readonly", TEXT)])
        self.option_add("*TCombobox*Listbox.background", CARD)
        self.option_add("*TCombobox*Listbox.foreground", TEXT)
        style.configure("TCheckbutton", background=BG, foreground=TEXT, font=FONT_SMALL)
        style.configure("Treeview", background=CARD, fieldbackground=CARD,
                        foreground=TEXT, rowheight=22, font=FONT_SMALL)
        style.configure("Treeview.Heading", background=PANEL, foreground=MUTED,
                        font=FONT_SMALL, padding=(6, 3))

    def _build(self):
        side = ttk.Frame(self, style="Panel.TFrame", width=168)
        side.pack(side="left", fill="y")
        side.pack_propagate(False)
        ttk.Label(side, text="⛏ C_A", font=("Segoe UI", 17, "bold"),
                  background=PANEL).pack(anchor="w", padx=14, pady=(14, 0))
        ttk.Label(side, text="Launcher " + VERSION, style="Muted.TLabel",
                  background=PANEL).pack(anchor="w", padx=14, pady=(0, 12))
        self.pages = {}
        self.nav_buttons = {}
        self.current_tab = "inicio"
        self._tab_loaded = False
        self.body = ttk.Frame(self)
        self.body.pack(side="right", fill="both", expand=True)
        tabs = (("inicio", "⌂  Início"), ("perfis", "▦  Perfis"),
                ("versoes", "⬇  Versões"),
                ("servidores", "◉  Servidores"), ("mods", "✦  Mods"),
                ("definicoes", "⚙  Definições"),
                ("consola", ">_  Consola dev"),
                ("datapacks", "🗿  Datapacks"),
                ("pontos", "🏆  Pontos C_A"))
        for i, (key, label) in enumerate(tabs, start=1):
            btn = ttk.Button(side, text=label, style="Nav.TButton",
                             command=lambda k=key: self.show(k))
            btn.pack(fill="x", padx=10, pady=2)
            self.nav_buttons[key] = btn
            self.bind_all("<Control-Key-%d>" % i,
                          lambda _e, k=key: self.show(k))
            frame = ttk.Frame(self.body, padding=18)
            self.pages[key] = frame
        ttk.Label(side, text="Ctrl+1…9 muda de aba.",
                  style="Muted.TLabel", background=PANEL).pack(
                      anchor="w", padx=14, pady=(10, 0))
        ttk.Label(side, text="Liquid Glass.\nJanela nativa, sem HTML.", style="Muted.TLabel",
                  background=PANEL).pack(side="bottom", anchor="w", padx=14, pady=12)
        self.status = tk.StringVar(value="A carregar…")
        ttk.Label(self.body, textvariable=self.status,
                  style="Muted.TLabel").pack(side="bottom", anchor="w", padx=18, pady=6)
        self._page_inicio()
        self._page_perfis()
        self._page_versoes()
        self._page_servidores()
        self._page_mods()
        self._page_definicoes()
        self._page_consola()
        self._page_datapacks()
        self._page_pontos()
        self.show("inicio")
        self.after(1000, self._dev_poll)

    def show(self, key):
        if key not in self.pages:
            key = "inicio"
        self.current_tab = key
        for frame in self.pages.values():
            frame.pack_forget()
        self.pages[key].pack(fill="both", expand=True)
        for tab_key, btn in self.nav_buttons.items():
            btn.configure(style="NavActive.TButton" if tab_key == key
                          else "Nav.TButton")
        # Guarda a ultima aba (so depois de carregar, para nao
        # sobrescrever a guardada com o arranque).
        if key == "datapacks" and hasattr(self, "datapacks"):
            self.refresh_datapacks()
        if key == "pontos" and hasattr(self, "points_text"):
            self.refresh_points()
        if getattr(self, "_tab_loaded", False):
            threading.Thread(target=self._save_tab, args=(key,),
                             daemon=True).start()

    def _save_tab(self, key):
        try:
            self.engine.call("--set-config", json.dumps({"lastTab": key}),
                             timeout=30)
        except Exception:
            pass

    # ---------- páginas ----------
    def _page_inicio(self):
        p = self.pages["inicio"]
        ttk.Label(p, text="Minecraft, do teu jeito.", style="Title.TLabel").pack(anchor="w")
        ttk.Label(p, text="Versões oficiais Mojang, Fabric e otimização por defeito. "
                          "Conta Microsoft só no launcher oficial — nunca pedimos a password.",
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=(4, 16))
        row = ttk.Frame(p); row.pack(anchor="w", pady=4)
        ttk.Label(row, text="Conta offline:").pack(side="left")
        self.account = ttk.Combobox(row, width=20, state="readonly")
        self.account.pack(side="left", padx=8)
        # 3.0.3: selecionar guarda logo (antes so o Perfil guardava).
        self.account.bind("<<ComboboxSelected>>",
                          lambda _e: self._save_selection())
        self.new_account = ttk.Entry(row, width=18)
        self.new_account.pack(side="left")
        self.new_account.bind("<Return>", lambda _e: self.add_account())
        ttk.Button(row, text="Adicionar", command=self.add_account).pack(side="left", padx=6)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=4)
        ttk.Label(row2, text="Versão:").pack(side="left")
        self.version = ttk.Combobox(row2, width=24, state="readonly")
        self.version.pack(side="left", padx=8)
        self.version.bind("<<ComboboxSelected>>",
                          lambda _e: self._save_selection())
        # 3.0.4: seletores preenchidos JA ao abrir, do config local —
        # nunca esperar pelo motor (se o --check falhar no Windows,
        # ficavam vazios/readonly e nao dava nem escolher versao).
        _cfg = read_local_config()
        _accounts = [a["name"] for a in _cfg.get("accounts", [])
                     if isinstance(a, dict) and a.get("name")]
        _active = _cfg.get("activeAccount") or ""
        if _active and _active not in _accounts:
            _accounts.append(_active)
        if not _accounts:
            _accounts = ["Cao_Atrevido"]
        self.account["values"] = _accounts
        self.account.set(_active if _active in _accounts else _accounts[0])
        _selected = _cfg.get("selectedVersion") or ""
        _versions = ([_selected] if _selected else []) + \
            [v for v in FALLBACK_VERSIONS if v != _selected]
        self.version["values"] = _versions
        self.version.set(_versions[0])
        ttk.Button(row2, text="Instalar", command=lambda: self.install(False)).pack(side="left", padx=3)
        ttk.Button(row2, text="Instalar Fabric", command=lambda: self.install(True)).pack(side="left", padx=3)
        ttk.Button(row2, text="Otimizar", command=self.optimize).pack(side="left", padx=3)
        row3 = ttk.Frame(p); row3.pack(anchor="w", pady=4)
        ttk.Label(row3, text="Perfil:").pack(side="left")
        self.instance = ttk.Combobox(row3, width=28, state="readonly")
        self.instance.pack(side="left", padx=8)
        self.instance.bind("<<ComboboxSelected>>", lambda _e: self.pick_instance())
        self.java_label = ttk.Label(p, text="", style="Muted.TLabel")
        self.java_label.pack(anchor="w", pady=(12, 2))
        play = ttk.Frame(p); play.pack(anchor="w", pady=14)
        ttk.Button(play, text="▶  JOGAR", style="Play.TButton",
                   command=lambda: self.play()).pack(side="left")
        ttk.Button(play, text="Login Microsoft (oficial)",
                   command=lambda: webbrowser.open(
                       "https://www.minecraft.net/en-us/login")).pack(side="left", padx=10)
        ttk.Label(p, text="Offline: singleplayer, LAN e servidores offline. "
                          "Servidores premium exigem conta que possui o jogo.",
                  style="Muted.TLabel").pack(anchor="w")

    def _page_perfis(self):
        p = self.pages["perfis"]
        ttk.Label(p, text="Perfis (modpacks guardados no PC)",
                  style="H.TLabel").pack(anchor="w")
        ttk.Label(p, text="Cada perfil tem mods, config e mundos próprios e "
                          "fica guardado mesmo ao fechar o Launcher. Importa "
                          "modpacks descarregados de outros launchers: "
                          "Modrinth (.mrpack), CurseForge (.zip), Prism/"
                          "MultiMC (.zip ou pasta) ou zip com mods/.",
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=(4, 10))
        self.profiles = ttk.Treeview(
            p, columns=("nome", "mc", "loader", "origem"), show="headings", height=9)
        for col, label, width in (("nome", "Perfil", 260), ("mc", "Minecraft", 110),
                                  ("loader", "Loader", 110), ("origem", "Origem", 160)):
            self.profiles.heading(col, text=label)
            self.profiles.column(col, width=width)
        self.profiles.pack(fill="both", expand=True, pady=6)
        row = ttk.Frame(p); row.pack(anchor="w", pady=4)
        ttk.Button(row, text="Importar modpack (ficheiro)…",
                   command=self.import_modpack_file).pack(side="left", padx=3)
        ttk.Button(row, text="Importar pasta de outro launcher…",
                   command=self.import_profile_folder).pack(side="left", padx=3)
        ttk.Button(row, text="Usar perfil selecionado",
                   command=self.use_profile).pack(side="left", padx=3)
        ttk.Button(row, text="Apagar perfil",
                   command=self.delete_profile).pack(side="left", padx=3)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=8)
        ttk.Label(row2, text="Novo perfil:").pack(side="left")
        self.new_profile_name = ttk.Entry(row2, width=24)
        self.new_profile_name.pack(side="left", padx=6)
        ttk.Label(row2, text="Versão:").pack(side="left")
        self.new_profile_version = ttk.Entry(row2, width=16)
        self.new_profile_version.pack(side="left", padx=6)
        ttk.Button(row2, text="Criar perfil",
                   command=self.create_profile).pack(side="left", padx=3)
        ttk.Label(p, text="CurseForge: os mods do manifest descarregam pela API "
                          "oficial com a tua chave gratuita (console.curseforge.com). "
                          "Sem chave, o perfil é criado com os overrides e o "
                          "Launcher diz quantos mods faltam — não finge completo.",
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=8)


    def _page_versoes(self):
        p = self.pages["versoes"]
        ttk.Label(p, text="Versões oficiais", style="H.TLabel").pack(anchor="w")
        self.versions = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                                   selectbackground=ACCENT, height=16, borderwidth=0)
        self.versions.pack(fill="both", expand=True, pady=10)
        row = ttk.Frame(p); row.pack(anchor="w")
        ttk.Button(row, text="Atualizar lista", command=self.load_versions).pack(side="left", padx=3)
        ttk.Button(row, text="Instalar selecionada",
                   command=lambda: self.install(False, self._selected_version())).pack(side="left", padx=3)
        ttk.Button(row, text="Fabric na selecionada",
                   command=lambda: self.install(True, self._selected_version())).pack(side="left", padx=3)

    def _page_servidores(self):
        p = self.pages["servidores"]
        ttk.Label(p, text="Servidores", style="H.TLabel").pack(anchor="w")
        self.servers = ttk.Treeview(p, columns=("nome", "endereco", "estado"),
                                    show="headings", height=10)
        for col, label, width in (("nome", "Nome", 240), ("endereco", "Endereço", 280),
                                  ("estado", "Estado", 220)):
            self.servers.heading(col, text=label)
            self.servers.column(col, width=width)
        self.servers.pack(fill="both", expand=True, pady=10)
        row = ttk.Frame(p); row.pack(anchor="w")
        self.server_name = ttk.Entry(row, width=20); self.server_name.pack(side="left", padx=3)
        self.server_addr = ttk.Entry(row, width=28); self.server_addr.pack(side="left", padx=3)
        ttk.Button(row, text="Adicionar servidor", command=self.add_server).pack(side="left", padx=3)
        ttk.Button(row, text="Ver estado", command=self.server_status).pack(side="left", padx=3)
        ttk.Button(row, text="Entrar", command=self.join_server).pack(side="left", padx=3)
        ttk.Label(p, text="Servidor Aternos: arranca-o no painel oficial/Dawn antes de entrar.",
                  style="Muted.TLabel").pack(anchor="w", pady=8)

    def _page_mods(self):
        p = self.pages["mods"]
        ttk.Label(p, text="Mods instalados", style="H.TLabel").pack(anchor="w")
        self.mods = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                               selectbackground=ACCENT, height=12, borderwidth=0)
        self.mods.pack(fill="both", expand=True, pady=10)
        row = ttk.Frame(p); row.pack(anchor="w")
        ttk.Button(row, text="Ligar/desligar selecionado",
                   command=self.toggle_mod).pack(side="left", padx=3)
        ttk.Button(row, text="Alojar mundo (e4mc)",
                   command=self.host).pack(side="left", padx=3)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=8)
        self.mod_query = ttk.Entry(row2, width=24); self.mod_query.pack(side="left", padx=3)
        self.mod_type = ttk.Combobox(row2, width=12, state="readonly",
                                     values=["Mods", "Modpacks"])
        self.mod_type.set("Mods"); self.mod_type.pack(side="left", padx=3)
        ttk.Button(row2, text="Pesquisar Modrinth", command=self.search_mods).pack(side="left", padx=3)
        ttk.Label(p, text="Modpacks Modrinth (.mrpack) instalam em instância própria, "
                          "com o loader e a versão do pack.",
                  style="Muted.TLabel").pack(anchor="w")
        self.mod_results = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                                      selectbackground=ACCENT, height=6, borderwidth=0)
        self.mod_results.pack(fill="both", expand=True)
        self._mod_hits = []
        ttk.Button(p, text="Instalar resultado selecionado",
                   command=self.install_modrinth).pack(anchor="w", pady=6)

    def _page_definicoes(self):
        p = self.pages["definicoes"]
        ttk.Label(p, text="Definições", style="H.TLabel").pack(anchor="w", pady=(0, 12))
        ttk.Label(p, text="RAM (MB):").pack(anchor="w")
        self.ram = tk.IntVar(value=4096)
        ttk.Scale(p, from_=1024, to=16384, variable=self.ram,
                  orient="horizontal", length=320).pack(anchor="w")
        self.ram_label = ttk.Label(p, text="", style="Muted.TLabel")
        self.ram_label.pack(anchor="w")
        self.ram.trace_add("write", lambda *_: self.ram_label.config(
            text=str(int(self.ram.get())) + " MB"))
        self.turbo_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(p, text="🚀 Modo Turbo — FPS máximo (ativado por defeito, objetivo 1000 FPS)",
                        variable=self.turbo_var).pack(anchor="w", pady=(10, 2))
        ttk.Label(p, text="Render 6, sem vsync, FPS ilimitado, JVM Turbo + mods de performance. Sem garantia — depende do PC.",
                  style="Muted.TLabel").pack(anchor="w")
        self.optimize_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(p, text="Otimização por defeito (Fabric + mods de performance)",
                        variable=self.optimize_var).pack(anchor="w", pady=10)
        ttk.Label(p, text="Preset de FPS:").pack(anchor="w")
        self.preset = ttk.Combobox(p, values=["qualidade", "equilibrado", "fps-maximo", "turbo"],
                                   state="readonly", width=20)
        self.preset.pack(anchor="w", pady=4)
        self.auto_update_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(
            p, text="Atualizar o Launcher sozinho ao abrir "
                    "(fechar e abrir chega)",
            variable=self.auto_update_var).pack(anchor="w", pady=(14, 2))
        ttk.Label(p, text="Versão atual: " + VERSION +
                  ". Sem rede, abre na mesma com esta versão.",
                  style="Muted.TLabel").pack(anchor="w")
        # 3.0.3: onde ficou instalado + onde estao os dados (preenchido
        # no refresh a partir do estado do motor).
        self.install_label = ttk.Label(p, text="", style="Muted.TLabel",
                                       wraplength=640)
        self.install_label.pack(anchor="w", pady=(2, 0))
        self.glass_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(p, text="Liquid Glass transparente (vidro)",
                        variable=self.glass_var,
                        command=self._glass_changed).pack(anchor="w", pady=(14, 2))
        ttk.Label(p, text="Transparência do vidro:").pack(anchor="w")
        self.glass_scale = tk.IntVar(value=int(GLASS_DEFAULT_OPACITY * 100))
        ttk.Scale(p, from_=70, to=100, variable=self.glass_scale,
                  orient="horizontal", length=320,
                  command=lambda _v: self._glass_changed()).pack(anchor="w")
        self.glass_label = ttk.Label(p, text="", style="Muted.TLabel")
        self.glass_label.pack(anchor="w")
        self._glass_changed()
        ttk.Button(p, text="Guardar definições", command=self.save_settings).pack(
            anchor="w", pady=12)
        ttk.Label(p, text="Java 21 é necessário para correr o Minecraft. "
                          "Sem garantia de FPS — depende do PC.",
                  style="Muted.TLabel").pack(anchor="w")

    def _page_consola(self):
        """3.0.0 — Consola de dev: registo ao vivo do Launcher (dev.log)
        + do Minecraft (game.log) + estado do processo, para ver o que
        esta a acontecer quando o jogo nao abre. JOGAR abre-a por defeito."""
        p = self.pages["consola"]
        ttk.Label(p, text=">_ Consola de dev — o que está a acontecer",
                  style="H.TLabel").pack(anchor="w")
        ttk.Label(p, text="Ao vivo (atualiza a cada segundo): o que o Launcher "
                          "faz ao arrancar + o registo do Minecraft. Se o jogo "
                          "não abrir, é aqui que se vê porquê — copia o registo "
                          "e manda foto/texto.",
                  style="Muted.TLabel", wraplength=680).pack(anchor="w", pady=(4, 8))
        self.dev_status = ttk.Label(p, text="A ler registo…", style="Muted.TLabel")
        self.dev_status.pack(anchor="w", pady=(0, 6))
        frame = ttk.Frame(p)
        frame.pack(fill="both", expand=True)
        self.dev_text = tk.Text(frame, bg="#0b0f1a", fg="#c8f7c5",
                                font=("Consolas", 9), borderwidth=0,
                                wrap="none", state="disabled")
        scroll = ttk.Scrollbar(frame, orient="vertical",
                               command=self.dev_text.yview)
        self.dev_text.configure(yscrollcommand=scroll.set)
        self.dev_text.pack(side="left", fill="both", expand=True)
        scroll.pack(side="right", fill="y")
        self._dev_last = ""
        self._dev_fetching = False
        row = ttk.Frame(p); row.pack(anchor="w", pady=8)
        ttk.Button(row, text="Atualizar agora",
                   command=self.refresh_dev_console).pack(side="left", padx=3)
        ttk.Button(row, text="Copiar registo",
                   command=self.copy_dev_console).pack(side="left", padx=3)
        ttk.Button(row, text="Parar Minecraft (pendurado)",
                   command=self.kill_game).pack(side="left", padx=3)
        self.dev_follow_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(row, text="Seguir ao vivo",
                        variable=self.dev_follow_var).pack(side="left", padx=8)
        self.dev_on_play_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(row, text="Abrir consola ao jogar",
                        variable=self.dev_on_play_var,
                        command=self._dev_on_play_changed).pack(side="left", padx=3)


    def _page_datapacks(self):
        """3.0.6 — Zona Datapacks C_A: descarregar/instalar os datapacks
        do Cao_Atrevido (C_A Totem e os proximos) sem sair do Launcher.
        Instalar copia o zip para saves/<mundo>/datapacks/ do perfil
        ativo; descarregar guarda o zip."""
        p = self.pages["datapacks"]
        ttk.Label(p, text="🗿 Datapacks C_A", style="H.TLabel").pack(anchor="w")
        ttk.Label(p, text="Os datapacks do Cao_Atrevido, prontos a instalar "
                          "num mundo teu ou a descarregar para um servidor. "
                          "Novos datapacks aparecem aqui.",
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=(4, 10))
        self.datapacks = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                                    selectbackground=ACCENT, height=6,
                                    borderwidth=0)
        self.datapacks.pack(fill="both", expand=True, pady=6)
        self._datapack_ids = ["ca-totem"]
        self.datapacks.insert(
            "end", "🗿 C_A Totem — Minecraft 26.3–26.4.1 — totem dourado: "
                   "segurar dá Resistência + Regeneração; salvar-te dá poder extra")
        self.datapacks.selection_set(0)
        self.datapack_desc = ttk.Label(
            p, text="Receita: totem no centro, blocos de ouro nos cantos, "
                    "lingotes de netherite nos lados. Com cheats: "
                    "/function ca_totem:give",
            style="Muted.TLabel", wraplength=640)
        self.datapack_desc.pack(anchor="w", pady=(2, 8))
        row = ttk.Frame(p); row.pack(anchor="w", pady=4)
        ttk.Label(row, text="Mundo:").pack(side="left")
        self.datapack_world = ttk.Combobox(row, width=28, state="readonly")
        self.datapack_world.pack(side="left", padx=8)
        ttk.Button(row, text="Atualizar mundos",
                   command=self.refresh_datapacks).pack(side="left", padx=3)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=8)
        ttk.Button(row2, text="Instalar no mundo selecionado",
                   command=self.install_datapack).pack(side="left", padx=3)
        ttk.Button(row2, text="Só descarregar",
                   command=self.download_datapack).pack(side="left", padx=3)
        ttk.Button(row2, text="Abrir pasta datapacks",
                   command=self.open_datapacks_folder).pack(side="left", padx=3)
        ttk.Button(row2, text="Remover do mundo",
                   command=self.remove_datapack).pack(side="left", padx=3)
        self.datapack_status = ttk.Label(p, text="", style="Muted.TLabel",
                                         wraplength=640)
        self.datapack_status.pack(anchor="w", pady=6)

    def _page_pontos(self):
        p=self.pages["pontos"]
        ttk.Label(p,text="🏆 Pontos C_A",style="H.TLabel").pack(anchor="w")
        ttk.Label(p,text="Cada advancement novo dá pontos: Minecraft 10, desafio 50, HUD C_A 15, datapack C_A 20. Uma vez cada.",style="Muted.TLabel",wraplength=640).pack(anchor="w",pady=(4,10))
        self.points_text=tk.Text(p,bg=CARD,fg=TEXT,font=FONT_SMALL,height=18,borderwidth=0,wrap="word")
        self.points_text.pack(fill="both",expand=True,pady=6)
        ttk.Button(p,text="Sincronizar agora",command=self.refresh_points).pack(anchor="w",pady=6)
    def refresh_points(self):
        def done(d):
            lines=["Total: %s Pontos C_A"%d.get("total",0)]
            if d.get("newPoints"): lines.append("+%s pontos — %s advancements novos"%(d["newPoints"],len(d.get("newAdvancements",[]))))
            lines.append("")
            for u in d.get("unlocks",[]): lines.append("%s %s pontos — %s"%("✓" if u.get("unlocked") else "🔒",u.get("points"),u.get("name")))
            lines += ["","Histórico:"]
            for h in d.get("history",[])[:15]: lines.append("+%s  %s  (%s)"%(h.get("points"),h.get("id"),h.get("origin")))
            lines += ["",d.get("note","")]
            self.points_text.delete("1.0","end");self.points_text.insert("end","\n".join(lines))
        self.run_async("Pontos C_A",lambda:self.engine.call("--points",timeout=60),done,quiet=True,
            on_error=lambda e:self.points_text.insert("end","Motor não respondeu."))

    def _selected_datapack(self):
        sel = self.datapacks.curselection()
        idx = sel[0] if sel else 0
        return self._datapack_ids[idx] if idx < len(self._datapack_ids) else "ca-totem"

    def refresh_datapacks(self):
        def done(data):
            catalog = data.get("catalog", []) if isinstance(data, dict) else []
            if catalog:
                self._datapack_ids = [d.get("id", "") for d in catalog]
                self.datapacks.delete(0, "end")
                for d in catalog:
                    self.datapacks.insert(
                        "end", "🗿 %s — Minecraft %s — %s" % (
                            d.get("name", "?"), d.get("minecraft", "?"),
                            (d.get("description", "") or "")[:90]))
                self.datapacks.selection_set(0)
            worlds = data.get("worlds", []) if isinstance(data, dict) else []
            names = [w.get("world", "") for w in worlds if w.get("world")]
            current = self.datapack_world.get()
            self.datapack_world["values"] = names
            if names:
                self.datapack_world.set(current if current in names else names[0])
            installed = []
            for w in worlds:
                for pid in w.get("caInstalled", []):
                    installed.append("%s em %s ✓" % (pid, w.get("world")))
            self.datapack_status.config(text=(
                "Instalado: " + ", ".join(installed) if installed else
                "Ainda não instalado em nenhum mundo deste perfil."
                if names else
                "Sem mundos neste perfil — cria um mundo no Minecraft "
                "primeiro, ou usa Só descarregar."))
        self.run_async("Datapacks",
                       lambda: self.engine.call("--list-datapacks", timeout=60),
                       done, quiet=True,
                       on_error=lambda _e: self.datapack_status.config(
                           text="Motor não respondeu — tenta Atualizar mundos."))

    def install_datapack(self):
        world = self.datapack_world.get().strip()
        args = ["--install-datapack", self._selected_datapack()]
        if world:
            args += ["--world", world]
        def done(result):
            self.datapack_status.config(text=(
                "Instalado ✓ no mundo %s. Entra no mundo e faz /reload "
                "(confirma com /datapack list)." % result.get("world", "?")))
            self.refresh_datapacks()
        self.run_async("A instalar datapack",
                       lambda: self.engine.call(*args, timeout=60), done)

    def download_datapack(self):
        def done(result):
            self.datapack_status.config(text=(
                "Descarregado ✓ %s — põe sem extrair em <mundo>/datapacks/ "
                "e faz /reload ou Restart." %
                result.get("path", "?")))
        self.run_async("A descarregar datapack",
                       lambda: self.engine.call(
                           "--download-datapack", self._selected_datapack(),
                           timeout=60), done)

    def remove_datapack(self):
        world = self.datapack_world.get().strip()
        args = ["--remove-datapack", self._selected_datapack()]
        if world:
            args += ["--world", world]
        self.run_async("A remover datapack",
                       lambda: self.engine.call(*args, timeout=60),
                       lambda _r: self.refresh_datapacks())

    def open_datapacks_folder(self):
        world = self.datapack_world.get().strip()
        def done(data):
            worlds = data.get("worlds", []) if isinstance(data, dict) else []
            folder = ""
            for w in worlds:
                if w.get("world") == world:
                    folder = w.get("datapacksDir", "")
            if not folder and worlds:
                folder = worlds[0].get("datapacksDir", "")
            if folder:
                os.makedirs(folder, exist_ok=True)
                if sys.platform.startswith("win"):
                    os.startfile(folder)  # noqa: S606 - pasta do utilizador
                elif sys.platform == "darwin":
                    subprocess.Popen(["open", folder])
                else:
                    subprocess.Popen(["xdg-open", folder])
                self.datapack_status.config(text="Pasta: " + folder)
            else:
                self.datapack_status.config(
                    text="Sem mundos neste perfil ainda.")
        self.run_async("Datapacks",
                       lambda: self.engine.call("--list-datapacks", timeout=60),
                       done, quiet=True)

    def _dev_on_play_changed(self):
        self._save({"devConsoleOnPlay": bool(self.dev_on_play_var.get())})

    def _dev_poll(self):
        if getattr(self, "current_tab", "") == "consola":
            self.refresh_dev_console()
        self.after(1000, self._dev_poll)

    def refresh_dev_console(self):
        if getattr(self, "_dev_fetching", False):
            return
        self._dev_fetching = True

        def work():
            try:
                data = self.engine.call("--dev-console", timeout=30)
            except Exception as error:
                self._queue.put(lambda e=error: self._dev_failed(e))
                return
            self._queue.put(lambda: self._dev_show(data))
        threading.Thread(target=work, daemon=True).start()

    def _dev_failed(self, error):
        self._dev_fetching = False
        self.dev_status.config(text="Consola: motor não respondeu (" +
                               str(error)[:120] + ")")

    def _dev_show(self, data):
        self._dev_fetching = False
        game = data.get("game", {}) if isinstance(data, dict) else {}
        cfg = data.get("config", {}) if isinstance(data, dict) else {}
        mods = data.get("mods", {}) if isinstance(data, dict) else {}
        if game.get("alive"):
            estado = ("Minecraft a correr · pid %s · janela %s · há %ss" % (
                game.get("pid"), "vista ✓" if game.get("windowSeen") else "ainda não",
                int((game.get("ageMs") or 0) / 1000)))
        elif game.get("pid"):
            estado = "Minecraft parado (último pid %s)" % game.get("pid")
        else:
            estado = "Minecraft ainda não arrancou nesta sessão"
        self.dev_status.config(text=estado + " · versão " +
                               str(cfg.get("selectedVersion") or "?") +
                               " · Turbo " + ("ligado" if cfg.get("turboMode") else "desligado") +
                               " · mods ativos %d / desligados %d" % (
                                   len(mods.get("enabled", [])),
                                   len(mods.get("disabled", []))))
        text = ("=== Launcher (dev.log) ===\n" + (data.get("devTail") or "(vazio)") +
                "\n\n=== Minecraft (game.log) ===\n" +
                (data.get("gameTail") or "(vazio — o jogo ainda não escreveu nada)") +
                "\n\n=== Mods ativos ===\n" +
                ("\n".join(mods.get("enabled", [])) or "(nenhum)") +
                "\n=== Mods desligados ===\n" +
                ("\n".join(mods.get("disabled", [])) or "(nenhum)") + "\n")
        if text == self._dev_last:
            return
        self._dev_last = text
        self.dev_text.configure(state="normal")
        self.dev_text.delete("1.0", "end")
        self.dev_text.insert("1.0", text)
        self.dev_text.configure(state="disabled")
        if self.dev_follow_var.get():
            self.dev_text.see("end")

    def copy_dev_console(self):
        text = self.dev_text.get("1.0", "end").strip()
        if not text:
            return
        self.clipboard_clear()
        self.clipboard_append(text)
        self.status.set("Registo copiado ✓ cola onde quiseres")

    def kill_game(self):
        if not messagebox.askyesno(
                "C_A Launcher",
                "Parar o Minecraft registado? Usa isto se ele estiver "
                "pendurado sem janela. Mundos não guardados podem perder "
                "o progresso desde o último save."):
            return
        self.run_async("A parar Minecraft",
                       lambda: self.engine.call("--kill-game", timeout=30),
                       lambda _r: self.refresh_dev_console())


    # ---------- motor ----------
    def _drain(self):
        try:
            while True:
                callback = self._queue.get_nowait()
                callback()
        except queue.Empty:
            pass
        self.after(80, self._drain)

    def run_async(self, label, fn, done=None, on_error=None, quiet=False):
        self.status.set(label + "…")

        def work():
            try:
                result = fn()
            except Exception as error:  # mostra, nunca crasha a janela
                def fail(e=error):
                    self.status.set("Erro")
                    if on_error:
                        on_error(e)
                    if not quiet:
                        messagebox.showerror("C_A Launcher", str(e))
                self._queue.put(fail)
                return
            self._queue.put(lambda: (self.status.set(label + " ✓"),
                                     done(result) if done else None))
        threading.Thread(target=work, daemon=True).start()

    def refresh(self):
        # 3.0.3: um refresh lento/antigo nunca sobrescreve um mais novo
        # (era assim que o seletor voltava vazio depois de adicionar).
        self._refresh_gen += 1
        gen = self._refresh_gen

        def done(state):
            if gen != self._refresh_gen:
                return  # chegou tarde: ja ha estado mais recente no ecra
            self._apply_state(state)
        # 3.0.4: refresh falhar nao apaga seletores nem abre modal —
        # conta/versao ja estao no ecra e guardadas localmente.
        self.run_async("A carregar",
                       lambda: self.engine.call("--check", timeout=60), done,
                       on_error=lambda _e: self.status.set(
                           "Motor não respondeu — conta/versão guardadas "
                           "neste PC ✓"),
                       quiet=True)

    def _apply_state(self, state):
        # Estado aplicado diretamente invalida refreshes pendentes.
        self._refresh_gen += 1
        self.state = state or {}
        cfg = self.state.get("config", {}) or {}
        # Conta: nunca apagar o que esta no seletor se o estado vier
        # vazio/antigo; a conta acabada de adicionar fica visivel.
        current_account = self.account.get().strip()
        accounts = [a.get("name", "") for a in cfg.get("accounts", [])
                    if isinstance(a, dict) and a.get("name")]
        for name in (cfg.get("activeAccount", ""), current_account):
            if name and name not in accounts:
                accounts.append(name)
        if not accounts:
            accounts = ["Cao_Atrevido"]
        self.account["values"] = accounts
        active = cfg.get("activeAccount", "")
        self.account.set(active if active in accounts else
                         (current_account if current_account in accounts
                          else accounts[0]))
        # Versao: instaladas + guardada + conhecidas (nunca vazio).
        current_version = self.version.get().strip()
        selected = cfg.get("selectedVersion", "") or ""
        values = []
        for value in ([p.get("id", "") for p in self.state.get("profiles", [])
                       if isinstance(p, dict)] +
                      [selected, current_version] + FALLBACK_VERSIONS):
            if value and value not in values:
                values.append(value)
        self.version["values"] = values
        self.version.set(selected if selected in values else
                         (current_version if current_version in values
                          else values[0]))
        java = self.state.get("java")
        inst = self.state.get("install", {})
        if inst:
            self.install_label.config(text=(
                "Instalado em: " + str(inst.get("exe", "?")) +
                (" ✓" if inst.get("installed") else " (ainda não)") +
                "\nOs teus dados (conta, versão, perfis): " +
                str(inst.get("dataDir", "?"))))
        self.java_label.config(text=("Java: " + str(java.get("version"))) if java
                               else "Java não encontrado — instala Java 21 para jogar.")
        self.ram.set(int(cfg.get("ramMb", 4096)))
        self.optimize_var.set(bool(cfg.get("optimizeByDefault", True)))
        self.turbo_var.set(cfg.get("turboMode", True) is not False)
        self.preset.set(cfg.get("fpsPreset", "turbo"))
        self.auto_update_var.set(cfg.get("autoUpdate", True) is not False)
        self.dev_on_play_var.set(cfg.get("devConsoleOnPlay", True) is not False)
        if not self._tab_loaded:
            self._tab_loaded = True
            self.show(cfg.get("lastTab", "inicio"))
        self.glass_var.set(cfg.get("glassEnabled", True) is not False)
        try:
            self.glass_scale.set(int(round(float(
                cfg.get("glassOpacity", GLASS_DEFAULT_OPACITY)) * 100)))
        except (TypeError, ValueError):
            self.glass_scale.set(int(GLASS_DEFAULT_OPACITY * 100))
        self._glass_changed()
        self.servers.delete(*self.servers.get_children())
        for server in cfg.get("servers", []):
            self.servers.insert("", "end", values=(server.get("name", ""),
                                                    server.get("address", ""), ""))
        instances = cfg.get("instances", [])
        names = ["Principal"] + [i.get("name", "") for i in instances]
        self.instance["values"] = names
        self.instance.set(cfg.get("activeInstance") or "Principal")
        self._instances = instances
        self.profiles.delete(*self.profiles.get_children())
        for prof in cfg.get("instances", []):
            mark = "● " if prof.get("name") == cfg.get("activeInstance") else ""
            self.profiles.insert("", "end", values=(
                mark + prof.get("name", ""), prof.get("minecraft", ""),
                prof.get("loader", ""), prof.get("source", "modrinth")))
        self.mods.delete(0, "end")
        for mod in self.state.get("mods", []):
            name = mod.get("file") or mod.get("name") or str(mod)
            self.mods.insert("end", ("● " if mod.get("enabled", True) else "○ ") + name)

    def _save_selection(self):
        # Guarda conta+versao sem refresh (nao mexe no que esta a ver).
        patch = {}
        if self.account.get().strip():
            patch["activeAccount"] = self.account.get().strip()
        if self.version.get().strip():
            patch["selectedVersion"] = self.version.get().strip()
        if patch:
            write_local_config(patch)  # 3.0.4: local primeiro, ja
            threading.Thread(
                target=lambda: self._save_quiet(patch), daemon=True).start()

    def _save_quiet(self, patch):
        try:
            self.engine.call("--set-config", json.dumps(patch), timeout=30)
        except Exception:
            pass

    def _save(self, patch, label="A guardar"):
        self.run_async(label, lambda: self.engine.call(
            "--set-config", json.dumps(patch)),
            lambda r: self._apply_state(r) if isinstance(r, dict) and r.get("config")
            else self.refresh())

    def add_account(self):
        name = self.new_account.get().strip()
        if not re.fullmatch(r"[A-Za-z0-9_]{3,16}", name):
            messagebox.showerror("C_A Launcher",
                                 "Nome inválido (3-16 letras/números/_, sem espaços).")
            return
        # 3.0.3: fica logo no seletor (nao espera pelo motor/refresh,
        # que no Windows e lento e fazia parecer que nao guardou).
        values = list(self.account["values"] or [])
        if name not in values:
            values.append(name)
        self.account["values"] = values
        self.account.set(name)
        self.new_account.delete(0, "end")
        # 3.0.4: grava ja no config local (nao depende do motor).
        write_local_config({"selectedVersion": self.version.get().strip()}
                           if self.version.get().strip() else {},
                           add_account=name)
        self.status.set("Conta " + name + " guardada ✓")

        def done(result):
            if isinstance(result, dict) and result.get("config"):
                self._apply_state(result)
            # Garante que continua selecionada mesmo se o estado vier antigo.
            vals = list(self.account["values"] or [])
            if name not in vals:
                vals.append(name)
                self.account["values"] = vals
            self.account.set(name)
            self.status.set("Conta " + name + " guardada ✓")
        self.run_async("Conta", lambda: self.engine.call("--add-account", name),
                       done, quiet=True,
                       on_error=lambda _e: self.status.set(
                           "Conta " + name + " guardada neste PC ✓"))

    def _selected_version(self):
        sel = self.versions.curselection()
        return self.versions.get(sel[0]) if sel else self.version.get()

    def load_versions(self):
        def done(data):
            self.versions.delete(0, "end")
            for version in data.get("versions", []):
                self.versions.insert("end", version)
        self.run_async("Versões Mojang",
                       lambda: self.engine.call("--list-versions"), done)

    def install(self, fabric, version=None):
        version = (version or self.version.get()).strip()
        if not version:
            messagebox.showinfo("C_A Launcher", "Escolhe uma versão primeiro (separador Versões).")
            return
        self.version.set(version)
        self._save_selection()  # 3.0.3: guarda a escolha antes de instalar
        flag = "--install-fabric" if fabric else "--install"
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", version)
        target = mc.group(0) if fabric and mc else version
        self.run_async("A instalar " + target,
                       lambda: self.engine.call(flag, target),
                       lambda _r: self.refresh())

    def optimize(self):
        version = self.version.get().strip()
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", version or "")
        if not mc:
            messagebox.showinfo("C_A Launcher", "Escolhe/instala uma versão primeiro.")
            return
        self.run_async("Otimização", lambda: self.engine.call(
            "--fps-boost", mc.group(0)), lambda _r: self.refresh())

    def play(self, join=None):
        version = self.version.get().strip()
        if not version:
            messagebox.showinfo("C_A Launcher",
                                "Instala uma versão primeiro (separador Versões).")
            return
        account = (self.account.get().strip() or
                   self.new_account.get().strip() or "Cao_Atrevido")
        if account not in list(self.account["values"] or []):
            self.account["values"] = list(self.account["values"] or []) + [account]
        self.account.set(account)
        # 3.0.0: JOGAR abre a consola dev para ver o arranque ao vivo.
        if self.dev_on_play_var.get():
            self.show("consola")
            self.refresh_dev_console()
        args = ["--launch-smart", version, "--offline", account]
        self._save_selection()  # 3.0.3: grava antes de jogar
        if join:
            args += ["--join", join]
        def done(result):
            if isinstance(result, dict) and result.get("alreadyRunning"):
                self.status.set("Minecraft já está a correr")
                messagebox.showinfo(
                    "C_A Launcher",
                    "O Minecraft já está a correr — vê a dock ou carrega "
                    "Alt+Tab para trazer a janela para a frente. Não "
                    "arranquei outra cópia.")
                return
            self.status.set("Minecraft a arrancar ✓")
            self.refresh_dev_console()
            if isinstance(result, dict) and result.get("warning"):
                messagebox.showinfo("C_A Launcher", str(result["warning"]))
            if isinstance(result, dict) and result.get("fallback"):
                messagebox.showinfo(
                    "C_A Launcher",
                    "O Minecraft fechou com as flags Turbo neste PC, "
                    "por isso arrancou outra vez sem elas.")
        self.run_async("A arrancar Minecraft",
                       lambda: self.engine.call(*args, timeout=900), done)

    def add_server(self):
        addr = self.server_addr.get().strip()
        if not addr:
            return
        self.run_async("Servidor", lambda: self.engine.call(
            "--add-server", self.server_name.get().strip() or addr, addr),
            lambda _r: self.refresh())

    def _selected_server(self):
        sel = self.servers.selection()
        return self.servers.item(sel[0], "values") if sel else None

    def server_status(self):
        row = self._selected_server()
        if not row:
            return

        def done(data):
            estado = ("online · " + str(data.get("players", "?")) + " jogadores"
                      if data.get("online") else "offline")
            self.servers.item(self.servers.selection()[0],
                              values=(row[0], row[1], estado))
        self.run_async("Estado", lambda: self.engine.call(
            "--server-status", row[1], timeout=60), done)

    def join_server(self):
        row = self._selected_server()
        if row:
            self.play(join=row[1])

    def toggle_mod(self):
        sel = self.mods.curselection()
        if not sel:
            return
        name = self.mods.get(sel[0])[2:]
        self.run_async("Mod", lambda: self.engine.call("--toggle-mod", name),
                       lambda _r: self.refresh())

    def install_ca_mods(self):
        def work():
            for mod in self.state.get("caMods", []):
                self.engine.call("--install-ca-mod", mod["id"])
            return {}
        self.run_async("Mods C_A", work, lambda _r: self.refresh())

    def host(self):
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", self.version.get() or "")
        if not mc:
            messagebox.showinfo("C_A Launcher", "Escolhe uma versão primeiro.")
            return
        self.run_async("e4mc", lambda: self.engine.call("--host", mc.group(0)),
                       lambda _r: self.refresh())

    def pick_instance(self):
        name = self.instance.get()
        if name == "Principal":
            self._save({"activeInstance": ""})
            return
        for inst in getattr(self, "_instances", []):
            if inst.get("name") == name:
                self._save({"activeInstance": name,
                            "selectedVersion": inst.get("version", "")})
                return

    def _selected_profile(self):
        sel = self.profiles.selection()
        if not sel:
            return ""
        return self.profiles.item(sel[0], "values")[0].replace("● ", "", 1)

    def _mc_hint(self):
        match = re.search(r"\d+\.\d+(?:\.\d+)?", self.version.get() or "")
        return match.group(0) if match else ""

    def _import_done(self, result):
        note = (result or {}).get("note", "")
        if note:
            messagebox.showinfo("C_A Launcher", note)
        self.refresh()

    def import_modpack_file(self):
        path = filedialog.askopenfilename(
            title="Modpack de outro launcher",
            filetypes=[("Modpacks", "*.mrpack *.zip"), ("Todos", "*.*")])
        if not path:
            return
        args = ["--import-modpack", path]
        if self._mc_hint():
            args += ["--mc", self._mc_hint()]
        self.run_async("A importar modpack",
                       lambda: self.engine.call(*args, timeout=3600),
                       self._import_done)

    def import_profile_folder(self):
        path = filedialog.askdirectory(
            title="Pasta da instância (Prism/MultiMC/CurseForge/.minecraft)")
        if not path:
            return
        args = ["--import-profile", path]
        if self._mc_hint():
            args += ["--mc", self._mc_hint()]
        self.run_async("A importar perfil",
                       lambda: self.engine.call(*args, timeout=3600),
                       self._import_done)

    def create_profile(self):
        name = self.new_profile_name.get().strip()
        version = self.new_profile_version.get().strip() or self.version.get().strip()
        if not name or not version:
            messagebox.showinfo("C_A Launcher",
                                "Escreve o nome do perfil e a versão.")
            return
        self.run_async("Perfil", lambda: self.engine.call(
            "--create-profile", name, version), lambda _r: self.refresh())

    def use_profile(self):
        name = self._selected_profile()
        if name:
            self.run_async("Perfil", lambda: self.engine.call(
                "--select-profile", name), lambda _r: self.refresh())

    def delete_profile(self):
        name = self._selected_profile()
        if not name:
            return
        apagar = messagebox.askyesnocancel(
            "C_A Launcher",
            "Apagar o perfil " + name + "?\n\n"
            "Sim = apaga também os ficheiros (mods/mundos do perfil).\n"
            "Não = tira da lista e guarda os ficheiros.\n"
            "Cancelar = não faz nada.")
        if apagar is None:
            return
        args = ["--delete-profile", name]
        if apagar:
            args.append("--apagar-ficheiros")
        self.run_async("Perfil", lambda: self.engine.call(*args),
                       lambda _r: self.refresh())


    def search_mods(self):
        query = self.mod_query.get().strip()
        if not query:
            return
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", self.version.get() or "")

        def done(data):
            self._mod_hits = data.get("hits", data if isinstance(data, list) else [])
            self.mod_results.delete(0, "end")
            for hit in self._mod_hits:
                self.mod_results.insert("end", hit.get("title", hit.get("slug", "?")))
        kind = "modpack" if self.mod_type.get() == "Modpacks" else "mod"
        self.run_async("Modrinth", lambda: self.engine.call(
            "--search", query, "--type", kind, "--mc", mc.group(0) if mc else ""), done)

    def install_modrinth(self):
        sel = self.mod_results.curselection()
        if not sel or sel[0] >= len(self._mod_hits):
            return
        hit = self._mod_hits[sel[0]]
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", self.version.get() or "")
        if self.mod_type.get() == "Modpacks" or hit.get("type") == "modpack":
            self.run_async("Modpack Modrinth", lambda: self.engine.call(
                "--install-modpack", hit.get("slug", ""), timeout=3600),
                lambda _r: self.refresh())
            return
        self.run_async("Modrinth", lambda: self.engine.call(
            "--install-modrinth", hit.get("slug", ""), "mod",
            mc.group(0) if mc else "1.21.4"), lambda _r: self.refresh())

    def _glass_changed(self):
        self.glass_enabled = bool(self.glass_var.get())
        self.glass_opacity = int(self.glass_scale.get()) / 100.0
        self._apply_glass()
        self.glass_label.config(text=(
            "Vidro a " + str(int(self.glass_scale.get())) + "% opaco"
            if self.glass_enabled else "Vidro desligado (janela opaca)"))

    def save_settings(self):
        patch = {"ramMb": int(self.ram.get()),
                 "optimizeByDefault": bool(self.optimize_var.get()),
                 "turboMode": bool(self.turbo_var.get()),
                 "fpsPreset": "turbo" if self.turbo_var.get() else (self.preset.get() or "fps-maximo"),
                 "autoUpdate": bool(self.auto_update_var.get()),
                 "lastTab": self.current_tab,
                 "glassEnabled": bool(self.glass_var.get()),
                 "glassOpacity": int(self.glass_scale.get()) / 100.0}
        # 3.0.3: nunca gravar conta/versao vazias por cima das guardadas.
        if self.account.get().strip():
            patch["activeAccount"] = self.account.get().strip()
        if self.version.get().strip():
            patch["selectedVersion"] = self.version.get().strip()
        self._save(patch)


def main():
    if "--version" in sys.argv:
        print(VERSION)
        return 0
    LauncherApp().mainloop()
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception:
        import traceback
        log = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                           "launcher-gui-error.log")
        try:
            with open(log, "a", encoding="utf-8") as fh:
                fh.write(traceback.format_exc() + "\n")
        except OSError:
            pass
        traceback.print_exc()
        try:
            messagebox.showerror(
                "C_A Launcher",
                "A janela nao conseguiu abrir. Erro guardado em:\n" + log)
        except Exception:
            pass
        raise SystemExit(1)
