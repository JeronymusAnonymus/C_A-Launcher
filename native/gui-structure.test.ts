// 3.1.0 — estrutura da janela nativa (gui.py): redesenho útil para
// qualquer jogador, sem HTML. Testes de texto: a janela Tk em si é
// provada com screenshot Xvfb (ver docs/release-3.1.0.md).
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { VERSION, defaultConfig, mergeConfig } from "./launcher.ts";

const gui = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "gui.py"), "utf8");

test("3.1.0 versao em todo o lado", () => {
  expect(VERSION).toBe("3.1.4");
  expect(gui).toContain('or "3.1.4"');
});

test("3.1.0 hero + JOGAR grande + cartoes de vidro redondos", () => {
  expect(gui).toContain("def _draw_hero");
  expect(gui).toContain("def _glass_card");
  expect(gui).toContain("_rounded");
  expect(gui).toContain('style="Play.TButton"');
  expect(gui).toContain('"ready_title"');
  expect(gui).toContain('"news_title"');
  expect(gui).toContain('"hub_title"');
  expect(gui).toContain('"quick_title"');
});

test("3.1.0 barra lateral agrupada, consola fora da barra", () => {
  expect(gui).toContain('"nav_play"');
  expect(gui).toContain('"nav_content"');
  expect(gui).toContain('"nav_system"');
  // grupos nao incluem consola
  const groups = gui.slice(gui.indexOf("groups = ("), gui.indexOf("for group_key"));
  expect(groups).not.toContain("consola");
  // atalhos Ctrl+1..9 na ordem antiga (consola = Ctrl+7)
  expect(gui).toContain('order = ("inicio", "perfis", "versoes", "servidores", "mods",');
  expect(gui).toContain('"definicoes", "consola", "datapacks", "pontos")');
});

test("3.1.0 consola de dev escondida por defeito", () => {
  expect(defaultConfig().devConsoleOnPlay).toBe(false);
  expect(mergeConfig({}).devConsoleOnPlay).toBe(false);
  expect(mergeConfig({ devConsoleOnPlay: true }).devConsoleOnPlay).toBe(true);
  expect(gui).toContain("dev_on_play_var = tk.BooleanVar(value=False)");
  expect(gui).toContain('_last == "consola"');
});

test("3.1.0 erros sempre visiveis (faixa), nunca silenciosos", () => {
  expect(gui).toContain("def show_error");
  expect(gui).toContain("error_banner");
  expect(gui).toContain("self.show_error(str(e))");
});

test("3.1.0 pasta .minecraft escolhivel e validada", () => {
  expect(gui).toContain("game_dir_var");
  expect(gui).toContain("_browse_game_dir");
  expect(gui).toContain('patch["gameDir"]');
  expect(mergeConfig({ gameDir: "  /tmp/minha/.minecraft  " }).gameDir)
    .toBe("/tmp/minha/.minecraft");
  expect(mergeConfig({ gameDir: "" }).gameDir).toContain(".minecraft");
  expect(mergeConfig({ gameDir: 42 as any }).gameDir).toContain(".minecraft");
});

test("3.1.0 PT e EN completos nas strings novas", () => {
  for (const key of ["ready_title", "news_body", "hub_body",
                     "game_dir_note", "nav_play", "hero_sub"]) {
    expect(gui.split(`"${key}"`).length - 1).toBeGreaterThanOrEqual(2);
  }
  expect(gui).toContain('"play": "▶  JOGAR"');
  expect(gui).toContain('"play": "▶  PLAY"');
});

test("3.1.0 funcionalidades preservadas", () => {
  for (const fn of ["def add_account", "def install", "def optimize",
                    "def play", "def import_modpack_file",
                    "def import_profile_folder", "def create_profile",
                    "def search_mods", "def install_datapack",
                    "def refresh_points", "def save_settings",
                    "def _language_changed", "def join_server"]) {
    expect(gui).toContain(fn);
  }
  expect(gui).not.toContain("<html");
});
