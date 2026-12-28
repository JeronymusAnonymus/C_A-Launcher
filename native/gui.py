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
VERSION = os.environ.get("CA_LAUNCHER_VERSION") or "3.0.10"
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


# 3.0.9: PT/EN. Portugues por defeito; English completo na janela
# (AlternativeTo recusa apps sem suporte a ingles). A escolha guarda-se
# no config.json (language: "pt"|"en") e aplica-se ao momento,
# reconstruindo a janela sem perder conta/versao/perfil selecionados.
LANGUAGES = ("pt", "en")
LANG = "pt"
STRINGS = {
 "pt": {
  "tab_inicio": "⌂  Início", "tab_perfis": "▦  Perfis",
  "tab_versoes": "⬇  Versões", "tab_servidores": "◉  Servidores",
  "tab_mods": "✦  Mods", "tab_definicoes": "⚙  Definições",
  "tab_consola": ">_  Consola dev", "tab_datapacks": "🗿  Datapacks",
  "tab_pontos": "🏆  Pontos C_A",
  "ctrl_hint": "Ctrl+1…9 muda de aba.",
  "glass_hint": "Liquid Glass.\nNativa, sem HTML.",
  "language": "🌐 Idioma / Language:",
  "loading": "A carregar…",
  "home_title": "Minecraft, do teu jeito.",
  "home_sub": "Versões oficiais Mojang, Fabric e otimização por defeito. Conta Microsoft só no launcher oficial — nunca pedimos a password.",
  "offline_account": "Conta offline:", "add": "Adicionar",
  "version": "Versão:", "install": "Instalar",
  "install_fabric": "Instalar Fabric", "optimize": "Otimizar",
  "profile": "Perfil:", "play": "▶  JOGAR",
  "ms_login": "Login Microsoft (oficial)",
  "offline_note": "Offline: singleplayer, LAN e servidores offline. Servidores premium exigem conta que possui o jogo.",
  "profiles_title": "Perfis (modpacks guardados no PC)",
  "profiles_sub": "Cada perfil tem mods, config e mundos próprios e fica guardado mesmo ao fechar o Launcher. Importa modpacks descarregados de outros launchers: Modrinth (.mrpack), CurseForge (.zip), Prism/MultiMC (.zip ou pasta) ou zip com mods/.",
  "col_profile": "Perfil", "col_origin": "Origem",
  "import_file": "Importar modpack (ficheiro)…",
  "import_folder": "Importar pasta de outro launcher…",
  "use_profile": "Usar perfil selecionado", "delete_profile": "Apagar perfil",
  "new_profile": "Novo perfil:", "create_profile": "Criar perfil",
  "curseforge_note": "CurseForge: os mods do manifest descarregam pela API oficial com a tua chave gratuita (console.curseforge.com). Sem chave, o perfil é criado com os overrides e o Launcher diz quantos mods faltam — não finge completo.",
  "versions_title": "Versões oficiais", "refresh_list": "Atualizar lista",
  "install_selected": "Instalar selecionada",
  "fabric_selected": "Fabric na selecionada",
  "servers_title": "Servidores", "col_name": "Nome",
  "col_address": "Endereço", "col_state": "Estado",
  "add_server": "Adicionar servidor", "check_state": "Ver estado",
  "join": "Entrar",
  "aternos_note": "Servidor Aternos: arranca-o no painel oficial/Dawn antes de entrar.",
  "mods_title": "Mods instalados",
  "toggle_mod": "Ligar/desligar selecionado", "host_e4mc": "Alojar mundo (e4mc)",
  "search_modrinth": "Pesquisar Modrinth",
  "modpacks_note": "Modpacks Modrinth (.mrpack) instalam em instância própria, com o loader e a versão do pack.",
  "install_result": "Instalar resultado selecionado",
  "settings_title": "Definições",
  "turbo": "🚀 Modo Turbo — FPS máximo (ativado por defeito, objetivo 1000 FPS)",
  "turbo_note": "Render 6, sem vsync, FPS ilimitado, JVM Turbo + mods de performance. Sem garantia — depende do PC.",
  "optimize_default": "Otimização por defeito (Fabric + mods de performance)",
  "fps_preset": "Preset de FPS:",
  "auto_update": "Atualizar o Launcher sozinho ao abrir (fechar e abrir chega)",
  "current_version": "Versão atual: {v}. Sem rede, abre na mesma com esta versão.",
  "glass": "Liquid Glass transparente (vidro)",
  "glass_transparency": "Transparência do vidro:",
  "glass_opaque": "Vidro a {n}% opaco",
  "glass_off": "Vidro desligado (janela opaca)",
  "save_settings": "Guardar definições",
  "java_note": "Java 21 é necessário para correr o Minecraft. Sem garantia de FPS — depende do PC.",
  "dev_title": ">_ Consola de dev — o que está a acontecer",
  "dev_sub": "Ao vivo (atualiza a cada segundo): o que o Launcher faz ao arrancar + o registo do Minecraft. Se o jogo não abrir, é aqui que se vê porquê — copia o registo e manda foto/texto.",
  "reading_log": "A ler registo…", "refresh_now": "Atualizar agora",
  "copy_log": "Copiar registo", "stop_mc": "Parar Minecraft (pendurado)",
  "follow_live": "Seguir ao vivo", "dev_on_play": "Abrir consola ao jogar",
  "datapacks_title": "🗿 Datapacks C_A",
  "datapacks_sub": "Os datapacks do Cao_Atrevido, prontos a instalar num mundo teu ou a descarregar para um servidor. Novos datapacks aparecem aqui.",
  "totem_line": "🗿 C_A Totem — Minecraft 26.3–26.4.1 — totem dourado: segurar dá Resistência + Regeneração; salvar-te dá poder extra",
  "totem_desc": "Receita: totem no centro, blocos de ouro nos cantos, lingotes de netherite nos lados. Com cheats: /function ca_totem:give",
  "world": "Mundo:", "refresh_worlds": "Atualizar mundos",
  "install_world": "Instalar no mundo selecionado",
  "download_only": "Só descarregar", "open_dp_folder": "Abrir pasta datapacks",
  "remove_world": "Remover do mundo",
  "points_title": "🏆 Pontos C_A",
  "points_sub": "Cada advancement novo dá pontos: Minecraft 10, desafio 50, HUD C_A 15, datapack C_A 20. Uma vez cada.",
  "sync_now": "Sincronizar agora",
  "points_total": "Total: {n} Pontos C_A",
  "points_new": "+{n} pontos — {c} advancements novos",
  "points_unlock": "{mark} {n} pontos — {name}",
  "history": "Histórico:", "engine_no_answer": "Motor não respondeu.",
  "installed_in": "Instalado: {list}",
  "not_installed_world": "Ainda não instalado em nenhum mundo deste perfil.",
  "no_worlds_dp": "Sem mundos neste perfil — cria um mundo no Minecraft primeiro, ou usa Só descarregar.",
  "engine_retry_worlds": "Motor não respondeu — tenta Atualizar mundos.",
  "dp_installed": "Instalado ✓ no mundo {w}. Entra no mundo e faz /reload (confirma com /datapack list).",
  "dp_downloaded": "Descarregado ✓ {path} — põe sem extrair em <mundo>/datapacks/ e faz /reload ou Restart.",
  "folder": "Pasta: {path}", "no_worlds_yet": "Sem mundos neste perfil ainda.",
  "dev_engine_fail": "Consola: motor não respondeu ({e})",
  "mc_running": "Minecraft a correr · pid {pid} · janela {win} · há {s}s",
  "win_seen": "vista ✓", "win_not_yet": "ainda não",
  "mc_stopped": "Minecraft parado (último pid {pid})",
  "mc_not_started": "Minecraft ainda não arrancou nesta sessão",
  "dev_state": "{estado} · versão {v} · Turbo {turbo} · mods ativos {on} / desligados {off}",
  "on": "ligado", "off": "desligado",
  "dev_launcher_log": "=== Launcher (dev.log) ===",
  "dev_game_log": "=== Minecraft (game.log) ===",
  "dev_empty": "(vazio)",
  "dev_game_empty": "(vazio — o jogo ainda não escreveu nada)",
  "dev_mods_on": "=== Mods ativos ===", "dev_mods_off": "=== Mods desligados ===",
  "dev_none": "(nenhum)",
  "log_copied": "Registo copiado ✓ cola onde quiseres",
  "kill_confirm": "Parar o Minecraft registado? Usa isto se ele estiver pendurado sem janela. Mundos não guardados podem perder o progresso desde o último save.",
  "stopping_mc": "A parar Minecraft", "error": "Erro",
  "engine_saved_local": "Motor não respondeu — conta/versão guardadas neste PC ✓",
  "installed_at": "Instalado em: {exe}{mark}\nOs teus dados (conta, versão, perfis): {data}",
  "not_yet_mark": " (ainda não)",
  "java_missing": "Java não encontrado — instala Java 21 para jogar.",
  "saving": "A guardar", "invalid_name": "Nome inválido (3-16 letras/números/_, sem espaços).",
  "account_saved": "Conta {name} guardada ✓",
  "account_saved_local": "Conta {name} guardada neste PC ✓",
  "account_label": "Conta",
  "mojang_versions": "Versões Mojang",
  "pick_version_tab": "Escolhe uma versão primeiro (separador Versões).",
  "installing": "A instalar {v}", "optimization": "Otimização",
  "pick_install_version": "Escolhe/instala uma versão primeiro.",
  "install_version_first": "Instala uma versão primeiro (separador Versões).",
  "mc_already": "Minecraft já está a correr",
  "mc_already_msg": "O Minecraft já está a correr — vê a dock ou carrega Alt+Tab para trazer a janela para a frente. Não arranquei outra cópia.",
  "mc_starting": "Minecraft a arrancar ✓",
  "turbo_fallback": "O Minecraft fechou com as flags Turbo neste PC, por isso arrancou outra vez sem elas.",
  "fixing_mods": "A ajustar mods automaticamente…",
   "starting_mc": "A arrancar Minecraft", "server_label": "Servidor",
  "state_label": "Estado", "players": "online · {n} jogadores",
  "mod_label": "Mod", "ca_mods_label": "Mods C_A",
  "pick_version": "Escolhe uma versão primeiro.",
  "profile_label": "Perfil", "importing_modpack": "A importar modpack",
  "importing_profile": "A importar perfil",
  "modpack_dialog": "Modpack de outro launcher",
  "all_files": "Todos",
  "folder_dialog": "Pasta da instância (Prism/MultiMC/CurseForge/.minecraft)",
  "profile_name_version": "Escreve o nome do perfil e a versão.",
  "delete_profile_q": "Apagar o perfil {name}?\n\nSim = apaga também os ficheiros (mods/mundos do perfil).\nNão = tira da lista e guarda os ficheiros.\nCancelar = não faz nada.",
  "modpack_label": "Modpack Modrinth",
  "datapacks_label": "Datapacks", "points_label": "Pontos C_A",
  "installing_dp": "A instalar datapack", "downloading_dp": "A descarregar datapack",
  "removing_dp": "A remover datapack",
  "window_fail": "A janela nao conseguiu abrir. Erro guardado em:\n{log}",
  "engine_failed": "motor falhou",
 },
 "en": {
  "tab_inicio": "⌂  Home", "tab_perfis": "▦  Profiles",
  "tab_versoes": "⬇  Versions", "tab_servidores": "◉  Servers",
  "tab_mods": "✦  Mods", "tab_definicoes": "⚙  Settings",
  "tab_consola": ">_  Dev console", "tab_datapacks": "🗿  Datapacks",
  "tab_pontos": "🏆  C_A Points",
  "ctrl_hint": "Ctrl+1…9 switches tab.",
  "glass_hint": "Liquid Glass.\nNative, no HTML.",
  "language": "🌐 Idioma / Language:",
  "loading": "Loading…",
  "home_title": "Minecraft, your way.",
  "home_sub": "Official Mojang versions, Fabric and optimization by default. Microsoft account only in the official launcher — we never ask for your password.",
  "offline_account": "Offline account:", "add": "Add",
  "version": "Version:", "install": "Install",
  "install_fabric": "Install Fabric", "optimize": "Optimize",
  "profile": "Profile:", "play": "▶  PLAY",
  "ms_login": "Microsoft login (official)",
  "offline_note": "Offline: singleplayer, LAN and offline servers. Premium servers require an account that owns the game.",
  "profiles_title": "Profiles (modpacks saved on this PC)",
  "profiles_sub": "Each profile has its own mods, config and worlds and stays saved when you close the Launcher. Import modpacks downloaded from other launchers: Modrinth (.mrpack), CurseForge (.zip), Prism/MultiMC (.zip or folder) or a zip with mods/.",
  "col_profile": "Profile", "col_origin": "Origin",
  "import_file": "Import modpack (file)…",
  "import_folder": "Import folder from another launcher…",
  "use_profile": "Use selected profile", "delete_profile": "Delete profile",
  "new_profile": "New profile:", "create_profile": "Create profile",
  "curseforge_note": "CurseForge: manifest mods download through the official API with your own free key (console.curseforge.com). Without a key, the profile is created with the overrides and the Launcher says how many mods are missing — it never pretends to be complete.",
  "versions_title": "Official versions", "refresh_list": "Refresh list",
  "install_selected": "Install selected",
  "fabric_selected": "Fabric on selected",
  "servers_title": "Servers", "col_name": "Name",
  "col_address": "Address", "col_state": "Status",
  "add_server": "Add server", "check_state": "Check status",
  "join": "Join",
  "aternos_note": "Aternos server: start it in the official panel/Dawn before joining.",
  "mods_title": "Installed mods",
  "toggle_mod": "Enable/disable selected", "host_e4mc": "Host world (e4mc)",
  "search_modrinth": "Search Modrinth",
  "modpacks_note": "Modrinth modpacks (.mrpack) install into their own instance, with the pack's loader and version.",
  "install_result": "Install selected result",
  "settings_title": "Settings",
  "turbo": "🚀 Turbo Mode — maximum FPS (on by default, goal 1000 FPS)",
  "turbo_note": "Render distance 6, no vsync, unlimited FPS, Turbo JVM + performance mods. No guarantee — it depends on your PC.",
  "optimize_default": "Optimization by default (Fabric + performance mods)",
  "fps_preset": "FPS preset:",
  "auto_update": "Update the Launcher by itself on open (close and reopen is enough)",
  "current_version": "Current version: {v}. With no network, it still opens with this version.",
  "glass": "Transparent Liquid Glass (glass)",
  "glass_transparency": "Glass transparency:",
  "glass_opaque": "Glass at {n}% opaque",
  "glass_off": "Glass off (opaque window)",
  "save_settings": "Save settings",
  "java_note": "Java 21 is required to run Minecraft. No FPS guarantee — it depends on your PC.",
  "dev_title": ">_ Dev console — what is happening",
  "dev_sub": "Live (updates every second): what the Launcher does while starting + the Minecraft log. If the game does not open, this is where you see why — copy the log and send a photo/text.",
  "reading_log": "Reading log…", "refresh_now": "Refresh now",
  "copy_log": "Copy log", "stop_mc": "Stop Minecraft (hung)",
  "follow_live": "Follow live", "dev_on_play": "Open console when playing",
  "datapacks_title": "🗿 C_A Datapacks",
  "datapacks_sub": "Cao_Atrevido's datapacks, ready to install into one of your worlds or download for a server. New datapacks appear here.",
  "totem_line": "🗿 C_A Totem — Minecraft 26.3–26.4.1 — golden totem: holding it gives Resistance + Regeneration; if it saves you, extra power",
  "totem_desc": "Recipe: totem in the centre, gold blocks in the corners, netherite ingots on the sides. With cheats: /function ca_totem:give",
  "world": "World:", "refresh_worlds": "Refresh worlds",
  "install_world": "Install into selected world",
  "download_only": "Download only", "open_dp_folder": "Open datapacks folder",
  "remove_world": "Remove from world",
  "points_title": "🏆 C_A Points",
  "points_sub": "Each new advancement gives points: Minecraft 10, challenge 50, C_A HUD 15, C_A datapack 20. Once each.",
  "sync_now": "Sync now",
  "points_total": "Total: {n} C_A Points",
  "points_new": "+{n} points — {c} new advancements",
  "points_unlock": "{mark} {n} points — {name}",
  "history": "History:", "engine_no_answer": "Engine did not respond.",
  "installed_in": "Installed: {list}",
  "not_installed_world": "Not installed in any world of this profile yet.",
  "no_worlds_dp": "No worlds in this profile — create a world in Minecraft first, or use Download only.",
  "engine_retry_worlds": "Engine did not respond — try Refresh worlds.",
  "dp_installed": "Installed ✓ in world {w}. Enter the world and run /reload (check with /datapack list).",
  "dp_downloaded": "Downloaded ✓ {path} — put it unextracted in <world>/datapacks/ and run /reload or Restart.",
  "folder": "Folder: {path}", "no_worlds_yet": "No worlds in this profile yet.",
  "dev_engine_fail": "Console: engine did not respond ({e})",
  "mc_running": "Minecraft running · pid {pid} · window {win} · for {s}s",
  "win_seen": "seen ✓", "win_not_yet": "not yet",
  "mc_stopped": "Minecraft stopped (last pid {pid})",
  "mc_not_started": "Minecraft has not started in this session yet",
  "dev_state": "{estado} · version {v} · Turbo {turbo} · mods on {on} / off {off}",
  "on": "on", "off": "off",
  "dev_launcher_log": "=== Launcher (dev.log) ===",
  "dev_game_log": "=== Minecraft (game.log) ===",
  "dev_empty": "(empty)",
  "dev_game_empty": "(empty — the game has not written anything yet)",
  "dev_mods_on": "=== Mods on ===", "dev_mods_off": "=== Mods off ===",
  "dev_none": "(none)",
  "log_copied": "Log copied ✓ paste it wherever you like",
  "kill_confirm": "Stop the recorded Minecraft? Use this if it is hung with no window. Unsaved worlds may lose progress since the last save.",
  "stopping_mc": "Stopping Minecraft", "error": "Error",
  "engine_saved_local": "Engine did not respond — account/version saved on this PC ✓",
  "installed_at": "Installed at: {exe}{mark}\nYour data (account, version, profiles): {data}",
  "not_yet_mark": " (not yet)",
  "java_missing": "Java not found — install Java 21 to play.",
  "saving": "Saving", "invalid_name": "Invalid name (3-16 letters/numbers/_, no spaces).",
  "account_saved": "Account {name} saved ✓",
  "account_saved_local": "Account {name} saved on this PC ✓",
  "account_label": "Account",
  "mojang_versions": "Mojang versions",
  "pick_version_tab": "Choose a version first (Versions tab).",
  "installing": "Installing {v}", "optimization": "Optimization",
  "pick_install_version": "Choose/install a version first.",
  "install_version_first": "Install a version first (Versions tab).",
  "mc_already": "Minecraft is already running",
  "mc_already_msg": "Minecraft is already running — check the dock or press Alt+Tab to bring its window to the front. I did not start another copy.",
  "mc_starting": "Minecraft starting ✓",
  "turbo_fallback": "Minecraft closed with the Turbo flags on this PC, so it started again without them.",
  "fixing_mods": "Fixing mods automatically…",
   "starting_mc": "Starting Minecraft", "server_label": "Server",
  "state_label": "Status", "players": "online · {n} players",
  "mod_label": "Mod", "ca_mods_label": "C_A Mods",
  "pick_version": "Choose a version first.",
  "profile_label": "Profile", "importing_modpack": "Importing modpack",
  "importing_profile": "Importing profile",
  "modpack_dialog": "Modpack from another launcher",
  "all_files": "All files",
  "folder_dialog": "Instance folder (Prism/MultiMC/CurseForge/.minecraft)",
  "profile_name_version": "Write the profile name and version.",
  "delete_profile_q": "Delete profile {name}?\n\nYes = also deletes its files (profile mods/worlds).\nNo = removes it from the list and keeps the files.\nCancel = does nothing.",
  "modpack_label": "Modrinth modpack",
  "datapacks_label": "Datapacks", "points_label": "C_A Points",
  "installing_dp": "Installing datapack", "downloading_dp": "Downloading datapack",
  "removing_dp": "Removing datapack",
  "window_fail": "The window could not open. Error saved in:\n{log}",
  "engine_failed": "engine failed",
 },
}


def tr(key, **fmt):
    text = STRINGS.get(LANG, STRINGS["pt"]).get(key) or STRINGS["pt"].get(key, key)
    return text.format(**fmt) if fmt else text


def initial_language():
    env = os.environ.get("CA_LAUNCHER_LANGUAGE", "").strip().lower()
    if env in LANGUAGES:
        return env
    lang = str(read_local_config().get("language") or "pt").lower()
    return lang if lang in LANGUAGES else "pt"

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
            raise RuntimeError((proc.stderr or out or tr("engine_failed")).strip()[-1500:])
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
        global LANG
        LANG = initial_language()
        self.language = LANG
        self._dev_poll_started = False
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
        # 3.0.9: reconstruivel para trocar PT/EN ao momento.
        for attr in ("_side", "body"):
            old = getattr(self, attr, None)
            if old is not None:
                old.destroy()
        side = ttk.Frame(self, style="Panel.TFrame", width=168)
        self._side = side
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
        tabs = tuple((key, tr("tab_" + key)) for key in
                     ("inicio", "perfis", "versoes", "servidores", "mods",
                      "definicoes", "consola", "datapacks", "pontos"))
        for i, (key, label) in enumerate(tabs, start=1):
            btn = ttk.Button(side, text=label, style="Nav.TButton",
                             command=lambda k=key: self.show(k))
            btn.pack(fill="x", padx=10, pady=2)
            self.nav_buttons[key] = btn
            self.bind_all("<Control-Key-%d>" % i,
                          lambda _e, k=key: self.show(k))
            frame = ttk.Frame(self.body, padding=18)
            self.pages[key] = frame
        ttk.Label(side, text=tr("ctrl_hint"),
                  style="Muted.TLabel", background=PANEL).pack(
                      anchor="w", padx=14, pady=(10, 0))
        ttk.Label(side, text=tr("glass_hint"), style="Muted.TLabel",
                  background=PANEL).pack(side="bottom", anchor="w", padx=14, pady=12)
        # 3.0.9: idioma visivel na barra lateral (PT por defeito).
        self.lang_var = tk.StringVar(
            value="English" if self.language == "en" else "Português")
        lang_box = ttk.Combobox(side, textvariable=self.lang_var, width=14,
                                state="readonly",
                                values=["Português", "English"])
        lang_box.pack(side="bottom", anchor="w", padx=14, pady=(0, 2))
        lang_box.bind("<<ComboboxSelected>>", lambda _e: self._language_changed())
        ttk.Label(side, text=tr("language"), style="Muted.TLabel",
                  background=PANEL).pack(side="bottom", anchor="w", padx=14,
                                         pady=(12, 2))
        self.status = tk.StringVar(value=tr("loading"))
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
        self.show(getattr(self, "current_tab", "inicio"))
        if not self._dev_poll_started:
            self._dev_poll_started = True
            self.after(1000, self._dev_poll)

    def _language_changed(self):
        lang = "en" if self.lang_var.get() == "English" else "pt"
        if lang == self.language:
            return
        global LANG
        LANG = lang
        self.language = lang
        # Guarda ja no config local (sem depender do motor) + avisa motor.
        write_local_config({"language": lang})
        threading.Thread(target=lambda: self._save_quiet(
            {"language": lang}), daemon=True).start()
        keep_tab = self.current_tab
        self._tab_loaded = False
        self._build()
        if self.state:
            self._apply_state(self.state)
        self.show(keep_tab)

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
        ttk.Label(p, text=tr("home_title"), style="Title.TLabel").pack(anchor="w")
        ttk.Label(p, text=tr("home_sub"),
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=(4, 16))
        row = ttk.Frame(p); row.pack(anchor="w", pady=4)
        ttk.Label(row, text=tr("offline_account")).pack(side="left")
        self.account = ttk.Combobox(row, width=20, state="readonly")
        self.account.pack(side="left", padx=8)
        # 3.0.3: selecionar guarda logo (antes so o Perfil guardava).
        self.account.bind("<<ComboboxSelected>>",
                          lambda _e: self._save_selection())
        self.new_account = ttk.Entry(row, width=18)
        self.new_account.pack(side="left")
        self.new_account.bind("<Return>", lambda _e: self.add_account())
        ttk.Button(row, text=tr("add"), command=self.add_account).pack(side="left", padx=6)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=4)
        ttk.Label(row2, text=tr("version")).pack(side="left")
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
        ttk.Button(row2, text=tr("install"), command=lambda: self.install(False)).pack(side="left", padx=3)
        ttk.Button(row2, text=tr("install_fabric"), command=lambda: self.install(True)).pack(side="left", padx=3)
        ttk.Button(row2, text=tr("optimize"), command=self.optimize).pack(side="left", padx=3)
        row3 = ttk.Frame(p); row3.pack(anchor="w", pady=4)
        ttk.Label(row3, text=tr("profile")).pack(side="left")
        self.instance = ttk.Combobox(row3, width=28, state="readonly")
        self.instance.pack(side="left", padx=8)
        self.instance.bind("<<ComboboxSelected>>", lambda _e: self.pick_instance())
        self.java_label = ttk.Label(p, text="", style="Muted.TLabel")
        self.java_label.pack(anchor="w", pady=(12, 2))
        play = ttk.Frame(p); play.pack(anchor="w", pady=14)
        ttk.Button(play, text=tr("play"), style="Play.TButton",
                   command=lambda: self.play()).pack(side="left")
        ttk.Button(play, text=tr("ms_login"),
                   command=lambda: webbrowser.open(
                       "https://www.minecraft.net/en-us/login")).pack(side="left", padx=10)
        ttk.Label(p, text=tr("offline_note"),
                  style="Muted.TLabel").pack(anchor="w")

    def _page_perfis(self):
        p = self.pages["perfis"]
        ttk.Label(p, text=tr("profiles_title"),
                  style="H.TLabel").pack(anchor="w")
        ttk.Label(p, text=tr("profiles_sub"),
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=(4, 10))
        self.profiles = ttk.Treeview(
            p, columns=("nome", "mc", "loader", "origem"), show="headings", height=9)
        for col, label, width in (("nome", tr("col_profile"), 260), ("mc", "Minecraft", 110),
                                  ("loader", "Loader", 110), ("origem", tr("col_origin"), 160)):
            self.profiles.heading(col, text=label)
            self.profiles.column(col, width=width)
        self.profiles.pack(fill="both", expand=True, pady=6)
        row = ttk.Frame(p); row.pack(anchor="w", pady=4)
        ttk.Button(row, text=tr("import_file"),
                   command=self.import_modpack_file).pack(side="left", padx=3)
        ttk.Button(row, text=tr("import_folder"),
                   command=self.import_profile_folder).pack(side="left", padx=3)
        ttk.Button(row, text=tr("use_profile"),
                   command=self.use_profile).pack(side="left", padx=3)
        ttk.Button(row, text=tr("delete_profile"),
                   command=self.delete_profile).pack(side="left", padx=3)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=8)
        ttk.Label(row2, text=tr("new_profile")).pack(side="left")
        self.new_profile_name = ttk.Entry(row2, width=24)
        self.new_profile_name.pack(side="left", padx=6)
        ttk.Label(row2, text=tr("version")).pack(side="left")
        self.new_profile_version = ttk.Entry(row2, width=16)
        self.new_profile_version.pack(side="left", padx=6)
        ttk.Button(row2, text=tr("create_profile"),
                   command=self.create_profile).pack(side="left", padx=3)
        ttk.Label(p, text=tr("curseforge_note"),
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=8)


    def _page_versoes(self):
        p = self.pages["versoes"]
        ttk.Label(p, text=tr("versions_title"), style="H.TLabel").pack(anchor="w")
        self.versions = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                                   selectbackground=ACCENT, height=16, borderwidth=0)
        self.versions.pack(fill="both", expand=True, pady=10)
        row = ttk.Frame(p); row.pack(anchor="w")
        ttk.Button(row, text=tr("refresh_list"), command=self.load_versions).pack(side="left", padx=3)
        ttk.Button(row, text=tr("install_selected"),
                   command=lambda: self.install(False, self._selected_version())).pack(side="left", padx=3)
        ttk.Button(row, text=tr("fabric_selected"),
                   command=lambda: self.install(True, self._selected_version())).pack(side="left", padx=3)

    def _page_servidores(self):
        p = self.pages["servidores"]
        ttk.Label(p, text=tr("servers_title"), style="H.TLabel").pack(anchor="w")
        self.servers = ttk.Treeview(p, columns=("nome", "endereco", "estado"),
                                    show="headings", height=10)
        for col, label, width in (("nome", tr("col_name"), 240), ("endereco", tr("col_address"), 280),
                                  ("estado", tr("col_state"), 220)):
            self.servers.heading(col, text=label)
            self.servers.column(col, width=width)
        self.servers.pack(fill="both", expand=True, pady=10)
        row = ttk.Frame(p); row.pack(anchor="w")
        self.server_name = ttk.Entry(row, width=20); self.server_name.pack(side="left", padx=3)
        self.server_addr = ttk.Entry(row, width=28); self.server_addr.pack(side="left", padx=3)
        ttk.Button(row, text=tr("add_server"), command=self.add_server).pack(side="left", padx=3)
        ttk.Button(row, text=tr("check_state"), command=self.server_status).pack(side="left", padx=3)
        ttk.Button(row, text=tr("join"), command=self.join_server).pack(side="left", padx=3)
        ttk.Label(p, text=tr("aternos_note"),
                  style="Muted.TLabel").pack(anchor="w", pady=8)

    def _page_mods(self):
        p = self.pages["mods"]
        ttk.Label(p, text=tr("mods_title"), style="H.TLabel").pack(anchor="w")
        self.mods = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                               selectbackground=ACCENT, height=12, borderwidth=0)
        self.mods.pack(fill="both", expand=True, pady=10)
        row = ttk.Frame(p); row.pack(anchor="w")
        ttk.Button(row, text=tr("toggle_mod"),
                   command=self.toggle_mod).pack(side="left", padx=3)
        ttk.Button(row, text=tr("host_e4mc"),
                   command=self.host).pack(side="left", padx=3)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=8)
        self.mod_query = ttk.Entry(row2, width=24); self.mod_query.pack(side="left", padx=3)
        self.mod_type = ttk.Combobox(row2, width=12, state="readonly",
                                     values=["Mods", "Modpacks"])
        self.mod_type.set("Mods"); self.mod_type.pack(side="left", padx=3)
        ttk.Button(row2, text=tr("search_modrinth"), command=self.search_mods).pack(side="left", padx=3)
        ttk.Label(p, text=tr("modpacks_note"),
                  style="Muted.TLabel").pack(anchor="w")
        self.mod_results = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                                      selectbackground=ACCENT, height=6, borderwidth=0)
        self.mod_results.pack(fill="both", expand=True)
        self._mod_hits = []
        ttk.Button(p, text=tr("install_result"),
                   command=self.install_modrinth).pack(anchor="w", pady=6)

    def _page_definicoes(self):
        p = self.pages["definicoes"]
        ttk.Label(p, text=tr("settings_title"), style="H.TLabel").pack(anchor="w", pady=(0, 12))
        ttk.Label(p, text="RAM (MB):").pack(anchor="w")
        self.ram = tk.IntVar(value=4096)
        ttk.Scale(p, from_=1024, to=16384, variable=self.ram,
                  orient="horizontal", length=320).pack(anchor="w")
        self.ram_label = ttk.Label(p, text="", style="Muted.TLabel")
        self.ram_label.pack(anchor="w")
        self.ram.trace_add("write", lambda *_: self.ram_label.config(
            text=str(int(self.ram.get())) + " MB"))
        self.turbo_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(p, text=tr("turbo"),
                        variable=self.turbo_var).pack(anchor="w", pady=(10, 2))
        ttk.Label(p, text=tr("turbo_note"),
                  style="Muted.TLabel").pack(anchor="w")
        self.optimize_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(p, text=tr("optimize_default"),
                        variable=self.optimize_var).pack(anchor="w", pady=10)
        ttk.Label(p, text=tr("fps_preset")).pack(anchor="w")
        self.preset = ttk.Combobox(p, values=["qualidade", "equilibrado", "fps-maximo", "turbo"],
                                   state="readonly", width=20)
        self.preset.pack(anchor="w", pady=4)
        self.auto_update_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(
            p, text=tr("auto_update"),
            variable=self.auto_update_var).pack(anchor="w", pady=(14, 2))
        ttk.Label(p, text=tr("current_version", v=VERSION),
                  style="Muted.TLabel").pack(anchor="w")
        # 3.0.3: onde ficou instalado + onde estao os dados (preenchido
        # no refresh a partir do estado do motor).
        self.install_label = ttk.Label(p, text="", style="Muted.TLabel",
                                       wraplength=640)
        self.install_label.pack(anchor="w", pady=(2, 0))
        self.glass_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(p, text=tr("glass"),
                        variable=self.glass_var,
                        command=self._glass_changed).pack(anchor="w", pady=(14, 2))
        ttk.Label(p, text=tr("glass_transparency")).pack(anchor="w")
        self.glass_scale = tk.IntVar(value=int(GLASS_DEFAULT_OPACITY * 100))
        ttk.Scale(p, from_=70, to=100, variable=self.glass_scale,
                  orient="horizontal", length=320,
                  command=lambda _v: self._glass_changed()).pack(anchor="w")
        self.glass_label = ttk.Label(p, text="", style="Muted.TLabel")
        self.glass_label.pack(anchor="w")
        self._glass_changed()
        ttk.Label(p, text=tr("language")).pack(anchor="w", pady=(14, 2))
        lang_set = ttk.Combobox(p, textvariable=self.lang_var, width=16,
                                state="readonly",
                                values=["Português", "English"])
        lang_set.pack(anchor="w", pady=4)
        lang_set.bind("<<ComboboxSelected>>",
                      lambda _e: self._language_changed())
        ttk.Button(p, text=tr("save_settings"), command=self.save_settings).pack(
            anchor="w", pady=12)
        ttk.Label(p, text=tr("java_note"),
                  style="Muted.TLabel").pack(anchor="w")

    def _page_consola(self):
        """3.0.0 — Consola de dev: registo ao vivo do Launcher (dev.log)
        + do Minecraft (game.log) + estado do processo, para ver o que
        esta a acontecer quando o jogo nao abre. JOGAR abre-a por defeito."""
        p = self.pages["consola"]
        ttk.Label(p, text=tr("dev_title"),
                  style="H.TLabel").pack(anchor="w")
        ttk.Label(p, text=tr("dev_sub"),
                  style="Muted.TLabel", wraplength=680).pack(anchor="w", pady=(4, 8))
        self.dev_status = ttk.Label(p, text=tr("reading_log"), style="Muted.TLabel")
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
        ttk.Button(row, text=tr("refresh_now"),
                   command=self.refresh_dev_console).pack(side="left", padx=3)
        ttk.Button(row, text=tr("copy_log"),
                   command=self.copy_dev_console).pack(side="left", padx=3)
        ttk.Button(row, text=tr("stop_mc"),
                   command=self.kill_game).pack(side="left", padx=3)
        self.dev_follow_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(row, text=tr("follow_live"),
                        variable=self.dev_follow_var).pack(side="left", padx=8)
        self.dev_on_play_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(row, text=tr("dev_on_play"),
                        variable=self.dev_on_play_var,
                        command=self._dev_on_play_changed).pack(side="left", padx=3)


    def _page_datapacks(self):
        """3.0.6 — Zona Datapacks C_A: descarregar/instalar os datapacks
        do Cao_Atrevido (C_A Totem e os proximos) sem sair do Launcher.
        Instalar copia o zip para saves/<mundo>/datapacks/ do perfil
        ativo; descarregar guarda o zip."""
        p = self.pages["datapacks"]
        ttk.Label(p, text=tr("datapacks_title"), style="H.TLabel").pack(anchor="w")
        ttk.Label(p, text=tr("datapacks_sub"),
                  style="Muted.TLabel", wraplength=640).pack(anchor="w", pady=(4, 10))
        self.datapacks = tk.Listbox(p, bg=CARD, fg=TEXT, font=FONT_SMALL,
                                    selectbackground=ACCENT, height=6,
                                    borderwidth=0)
        self.datapacks.pack(fill="both", expand=True, pady=6)
        self._datapack_ids = ["ca-totem"]
        self.datapacks.insert(
            "end", tr("totem_line"))
        self.datapacks.selection_set(0)
        self.datapack_desc = ttk.Label(
            p, text=tr("totem_desc"),
            style="Muted.TLabel", wraplength=640)
        self.datapack_desc.pack(anchor="w", pady=(2, 8))
        row = ttk.Frame(p); row.pack(anchor="w", pady=4)
        ttk.Label(row, text=tr("world")).pack(side="left")
        self.datapack_world = ttk.Combobox(row, width=28, state="readonly")
        self.datapack_world.pack(side="left", padx=8)
        ttk.Button(row, text=tr("refresh_worlds"),
                   command=self.refresh_datapacks).pack(side="left", padx=3)
        row2 = ttk.Frame(p); row2.pack(anchor="w", pady=8)
        ttk.Button(row2, text=tr("install_world"),
                   command=self.install_datapack).pack(side="left", padx=3)
        ttk.Button(row2, text=tr("download_only"),
                   command=self.download_datapack).pack(side="left", padx=3)
        ttk.Button(row2, text=tr("open_dp_folder"),
                   command=self.open_datapacks_folder).pack(side="left", padx=3)
        ttk.Button(row2, text=tr("remove_world"),
                   command=self.remove_datapack).pack(side="left", padx=3)
        self.datapack_status = ttk.Label(p, text="", style="Muted.TLabel",
                                         wraplength=640)
        self.datapack_status.pack(anchor="w", pady=6)

    def _page_pontos(self):
        p=self.pages["pontos"]
        ttk.Label(p,text=tr("points_title"),style="H.TLabel").pack(anchor="w")
        ttk.Label(p,text=tr("points_sub"),style="Muted.TLabel",wraplength=640).pack(anchor="w",pady=(4,10))
        self.points_text=tk.Text(p,bg=CARD,fg=TEXT,font=FONT_SMALL,height=18,borderwidth=0,wrap="word")
        self.points_text.pack(fill="both",expand=True,pady=6)
        ttk.Button(p,text=tr("sync_now"),command=self.refresh_points).pack(anchor="w",pady=6)
    def refresh_points(self):
        def done(d):
            lines=[tr("points_total", n=d.get("total",0))]
            if d.get("newPoints"): lines.append(tr("points_new", n=d["newPoints"], c=len(d.get("newAdvancements",[]))))
            lines.append("")
            for u in d.get("unlocks",[]): lines.append(tr("points_unlock", mark="✓" if u.get("unlocked") else "🔒", n=u.get("points"), name=(u.get("nameEn") if LANG=="en" and u.get("nameEn") else u.get("name"))))
            lines += ["",tr("history")]
            for h in d.get("history",[])[:15]: lines.append("+%s  %s  (%s)"%(h.get("points"),h.get("id"),h.get("origin")))
            lines += ["",(d.get("noteEn") if LANG=="en" and d.get("noteEn") else d.get("note",""))]
            self.points_text.delete("1.0","end");self.points_text.insert("end","\n".join(lines))
        self.run_async(tr("points_label"),lambda:self.engine.call("--points",timeout=60),done,quiet=True,
            on_error=lambda e:self.points_text.insert("end",tr("engine_no_answer")))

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
                            ((d.get("descriptionEn") if LANG == "en"
                              and d.get("descriptionEn")
                              else d.get("description", "")) or "")[:90]))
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
                    installed.append("%s · %s ✓" % (pid, w.get("world")))
            self.datapack_status.config(text=(
                tr("installed_in", list=", ".join(installed)) if installed else
                tr("not_installed_world") if names else tr("no_worlds_dp")))
        self.run_async(tr("datapacks_label"),
                       lambda: self.engine.call("--list-datapacks", timeout=60),
                       done, quiet=True,
                       on_error=lambda _e: self.datapack_status.config(
                           text=tr("engine_retry_worlds")))

    def install_datapack(self):
        world = self.datapack_world.get().strip()
        args = ["--install-datapack", self._selected_datapack()]
        if world:
            args += ["--world", world]
        def done(result):
            self.datapack_status.config(text=tr(
                "dp_installed", w=result.get("world", "?")))
            self.refresh_datapacks()
        self.run_async(tr("installing_dp"),
                       lambda: self.engine.call(*args, timeout=60), done)

    def download_datapack(self):
        def done(result):
            self.datapack_status.config(text=tr(
                "dp_downloaded", path=result.get("path", "?")))
        self.run_async(tr("downloading_dp"),
                       lambda: self.engine.call(
                           "--download-datapack", self._selected_datapack(),
                           timeout=60), done)

    def remove_datapack(self):
        world = self.datapack_world.get().strip()
        args = ["--remove-datapack", self._selected_datapack()]
        if world:
            args += ["--world", world]
        self.run_async(tr("removing_dp"),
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
                self.datapack_status.config(text=tr("folder", path=folder))
            else:
                self.datapack_status.config(text=tr("no_worlds_yet"))
        self.run_async(tr("datapacks_label"),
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
        self.dev_status.config(text=tr("dev_engine_fail",
                                       e=str(error)[:120]))

    def _dev_show(self, data):
        self._dev_fetching = False
        game = data.get("game", {}) if isinstance(data, dict) else {}
        cfg = data.get("config", {}) if isinstance(data, dict) else {}
        mods = data.get("mods", {}) if isinstance(data, dict) else {}
        if game.get("alive"):
            estado = tr("mc_running", pid=game.get("pid"),
                        win=tr("win_seen") if game.get("windowSeen")
                        else tr("win_not_yet"),
                        s=int((game.get("ageMs") or 0) / 1000))
        elif game.get("pid"):
            estado = tr("mc_stopped", pid=game.get("pid"))
        else:
            estado = tr("mc_not_started")
        self.dev_status.config(text=tr(
            "dev_state", estado=estado,
            v=str(cfg.get("selectedVersion") or "?"),
            turbo=tr("on") if cfg.get("turboMode") else tr("off"),
            on=len(mods.get("enabled", [])),
            off=len(mods.get("disabled", []))))
        text = (tr("dev_launcher_log") + "\n" +
                (data.get("devTail") or tr("dev_empty")) +
                "\n\n" + tr("dev_game_log") + "\n" +
                (data.get("gameTail") or tr("dev_game_empty")) +
                "\n\n" + tr("dev_mods_on") + "\n" +
                ("\n".join(mods.get("enabled", [])) or tr("dev_none")) +
                "\n" + tr("dev_mods_off") + "\n" +
                ("\n".join(mods.get("disabled", [])) or tr("dev_none")) + "\n")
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
        self.status.set(tr("log_copied"))

    def kill_game(self):
        if not messagebox.askyesno(
                "C_A Launcher",
                tr("kill_confirm")):
            return
        self.run_async(tr("stopping_mc"),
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
                    self.status.set(tr("error"))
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
        self.run_async(tr("loading").rstrip("…"),
                       lambda: self.engine.call("--check", timeout=60), done,
                       on_error=lambda _e: self.status.set(
                           tr("engine_saved_local")),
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
            self.install_label.config(text=tr(
                "installed_at", exe=str(inst.get("exe", "?")),
                mark=" ✓" if inst.get("installed") else tr("not_yet_mark"),
                data=str(inst.get("dataDir", "?"))))
        self.java_label.config(text=("Java: " + str(java.get("version"))) if java
                               else tr("java_missing"))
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
        # 3.0.9: se o motor trouxer outro idioma guardado, segue-o.
        _lang = str(cfg.get("language") or "").lower()
        if (_lang in LANGUAGES and _lang != self.language
                and not os.environ.get("CA_LAUNCHER_LANGUAGE")):
            self.lang_var.set("English" if _lang == "en" else "Português")
            self._language_changed()
            return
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

    def _save(self, patch, label=None):
        label = label or tr("saving")
        self.run_async(label, lambda: self.engine.call(
            "--set-config", json.dumps(patch)),
            lambda r: self._apply_state(r) if isinstance(r, dict) and r.get("config")
            else self.refresh())

    def add_account(self):
        name = self.new_account.get().strip()
        if not re.fullmatch(r"[A-Za-z0-9_]{3,16}", name):
            messagebox.showerror("C_A Launcher",
                                 tr("invalid_name"))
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
        self.status.set(tr("account_saved", name=name))

        def done(result):
            if isinstance(result, dict) and result.get("config"):
                self._apply_state(result)
            # Garante que continua selecionada mesmo se o estado vier antigo.
            vals = list(self.account["values"] or [])
            if name not in vals:
                vals.append(name)
                self.account["values"] = vals
            self.account.set(name)
            self.status.set(tr("account_saved", name=name))
        self.run_async(tr("account_label"), lambda: self.engine.call("--add-account", name),
                       done, quiet=True,
                       on_error=lambda _e: self.status.set(
                           tr("account_saved_local", name=name)))

    def _selected_version(self):
        sel = self.versions.curselection()
        return self.versions.get(sel[0]) if sel else self.version.get()

    def load_versions(self):
        def done(data):
            self.versions.delete(0, "end")
            for version in data.get("versions", []):
                self.versions.insert("end", version)
        self.run_async(tr("mojang_versions"),
                       lambda: self.engine.call("--list-versions"), done)

    def install(self, fabric, version=None):
        version = (version or self.version.get()).strip()
        if not version:
            messagebox.showinfo("C_A Launcher", tr("pick_version_tab"))
            return
        self.version.set(version)
        self._save_selection()  # 3.0.3: guarda a escolha antes de instalar
        flag = "--install-fabric" if fabric else "--install"
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", version)
        target = mc.group(0) if fabric and mc else version
        self.run_async(tr("installing", v=target),
                       lambda: self.engine.call(flag, target),
                       lambda _r: self.refresh())

    def optimize(self):
        version = self.version.get().strip()
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", version or "")
        if not mc:
            messagebox.showinfo("C_A Launcher", tr("pick_install_version"))
            return
        self.run_async(tr("optimization"), lambda: self.engine.call(
            "--fps-boost", mc.group(0)), lambda _r: self.refresh())

    def play(self, join=None):
        version = self.version.get().strip()
        if not version:
            messagebox.showinfo("C_A Launcher",
                                tr("install_version_first"))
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
                self.status.set(tr("mc_already"))
                messagebox.showinfo(
                    "C_A Launcher",
                    tr("mc_already_msg"))
                return
            self.status.set(tr("fixing_mods") if isinstance(result, dict) and result.get("autoFixedMods") else tr("mc_starting"))
            self.refresh_dev_console()
            if isinstance(result, dict) and result.get("warning"):
                messagebox.showinfo("C_A Launcher", str(result["warning"]))
            if isinstance(result, dict) and result.get("fallback"):
                messagebox.showinfo(
                    "C_A Launcher",
                    tr("turbo_fallback"))
        self.run_async(tr("starting_mc"),
                       lambda: self.engine.call(*args, timeout=900), done)

    def add_server(self):
        addr = self.server_addr.get().strip()
        if not addr:
            return
        self.run_async(tr("server_label"), lambda: self.engine.call(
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
            estado = (tr("players", n=data.get("players", "?"))
                      if data.get("online") else "offline")
            self.servers.item(self.servers.selection()[0],
                              values=(row[0], row[1], estado))
        self.run_async(tr("state_label"), lambda: self.engine.call(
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
        self.run_async(tr("mod_label"), lambda: self.engine.call("--toggle-mod", name),
                       lambda _r: self.refresh())

    def install_ca_mods(self):
        def work():
            for mod in self.state.get("caMods", []):
                self.engine.call("--install-ca-mod", mod["id"])
            return {}
        self.run_async(tr("ca_mods_label"), work, lambda _r: self.refresh())

    def host(self):
        mc = re.search(r"\d+\.\d+(?:\.\d+)?", self.version.get() or "")
        if not mc:
            messagebox.showinfo("C_A Launcher", tr("pick_version"))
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
            title=tr("modpack_dialog"),
            filetypes=[("Modpacks", "*.mrpack *.zip"), (tr("all_files"), "*.*")])
        if not path:
            return
        args = ["--import-modpack", path]
        if self._mc_hint():
            args += ["--mc", self._mc_hint()]
        self.run_async(tr("importing_modpack"),
                       lambda: self.engine.call(*args, timeout=3600),
                       self._import_done)

    def import_profile_folder(self):
        path = filedialog.askdirectory(
            title=tr("folder_dialog"))
        if not path:
            return
        args = ["--import-profile", path]
        if self._mc_hint():
            args += ["--mc", self._mc_hint()]
        self.run_async(tr("importing_profile"),
                       lambda: self.engine.call(*args, timeout=3600),
                       self._import_done)

    def create_profile(self):
        name = self.new_profile_name.get().strip()
        version = self.new_profile_version.get().strip() or self.version.get().strip()
        if not name or not version:
            messagebox.showinfo("C_A Launcher",
                                tr("profile_name_version"))
            return
        self.run_async(tr("profile_label"), lambda: self.engine.call(
            "--create-profile", name, version), lambda _r: self.refresh())

    def use_profile(self):
        name = self._selected_profile()
        if name:
            self.run_async(tr("profile_label"), lambda: self.engine.call(
                "--select-profile", name), lambda _r: self.refresh())

    def delete_profile(self):
        name = self._selected_profile()
        if not name:
            return
        apagar = messagebox.askyesnocancel(
            "C_A Launcher",
            tr("delete_profile_q", name=name))
        if apagar is None:
            return
        args = ["--delete-profile", name]
        if apagar:
            args.append("--apagar-ficheiros")
        self.run_async(tr("profile_label"), lambda: self.engine.call(*args),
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
            self.run_async(tr("modpack_label"), lambda: self.engine.call(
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
            tr("glass_opaque", n=int(self.glass_scale.get()))
            if self.glass_enabled else tr("glass_off")))

    def save_settings(self):
        patch = {"ramMb": int(self.ram.get()),
                 "optimizeByDefault": bool(self.optimize_var.get()),
                 "turboMode": bool(self.turbo_var.get()),
                 "fpsPreset": "turbo" if self.turbo_var.get() else (self.preset.get() or "fps-maximo"),
                 "autoUpdate": bool(self.auto_update_var.get()),
                 "lastTab": self.current_tab,
                 "glassEnabled": bool(self.glass_var.get()),
                 "glassOpacity": int(self.glass_scale.get()) / 100.0,
                 "language": self.language}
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
                tr("window_fail", log=log))
        except Exception:
            pass
        raise SystemExit(1)
