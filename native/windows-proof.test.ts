// 3.1.1 — prova Windows: --self-test + relatorio, persistencia
// conta/versao/pasta entre processos (config em pasta isolada),
// auto-update mock sem rede, botao na janela. O smoke real em
// windows-latest vive em tools/windows-smoke.ps1 (workflow
// windows-proof). CI Windows nao e o PC real do amigo.
import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  VERSION, runSelfTest, selectVersion, setGameDir, setLanguage,
  loadConfig, addAccount, configDir,
} from "./launcher.ts";

const gui = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "gui.py"), "utf8");
const launcherSrc = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "launcher.ts"), "utf8");

function isolatedConfigDir(): string {
  const base = mkdtempSync(join(tmpdir(), "ca-proof-"));
  if (process.platform === "win32") process.env.APPDATA = base;
  else process.env.XDG_CONFIG_HOME = base;
  return base;
}

test("3.1.1 self-test: relatorio gravado, conta/versao/pasta persistem", async () => {
  isolatedConfigDir();
  addAccount("TesteWin");
  selectVersion("1.21.4");
  const gameDir = join(configDir(), "minha-minecraft");
  setGameDir(gameDir);
  setLanguage("en");
  // "Reiniciar": reler do disco como um processo novo.
  const reread = loadConfig();
  expect(reread.activeAccount).toBe("TesteWin");
  expect(reread.selectedVersion).toBe("1.21.4");
  expect(reread.gameDir).toBe(gameDir);
  expect(reread.language).toBe("en");

  const out = join(configDir(), "relatorio-teste.txt");
  const report = await runSelfTest({ out });
  expect(report.version).toBe(VERSION);
  expect(report.account).toBe("TesteWin");
  expect(report.selectedVersion).toBe("1.21.4");
  expect(report.gameDir).toBe(gameDir);
  expect(report.reportPath).toBe(out);
  expect(existsSync(out)).toBe(true);
  const text = readFileSync(out, "utf8");
  expect(text).toContain("TesteWin");
  expect(text).toContain("1.21.4");
  expect(text.toLowerCase()).not.toContain("password:");
  // Verificacoes criticas que nao dependem de Windows/rede passam.
  for (const name of ["versao", "pasta-de-dados-gravavel",
      "conta-guardada", "pasta-minecraft",
      "persistencia-conta-versao-pasta", "janela-nativa-embutida",
      "auto-update-mock-sem-rede"]) {
    const check = report.checks.find((c) => c.name === name);
    expect(check?.ok).toBe(true);
  }
  // No Windows o Python embutido e critico: build sem ele falha aqui.
  const py = report.checks.find(
    (c) => c.name.startsWith("python-embutido"));
  expect(py).toBeDefined();
  if (process.platform === "win32") {
    expect(py!.critical).toBe(true);
    expect(py!.ok).toBe(true);
  }
  // O self-test nao mexe na config real.
  expect(loadConfig().activeAccount).toBe("TesteWin");
});

test("3.1.1 selectores validam entradas", () => {
  isolatedConfigDir();
  expect(() => selectVersion("")).toThrow();
  expect(() => selectVersion("../../etc")).toThrow();
  expect(() => setGameDir("   ")).toThrow();
  expect(() => setLanguage("fr")).toThrow();
  expect(selectVersion("fabric-loader-0.16.9-1.21.4").selectedVersion)
    .toBe("fabric-loader-0.16.9-1.21.4");
});

test("3.1.1 CLI + janela: --self-test e botao nas Definicoes PT/EN", () => {
  expect(launcherSrc).toContain('"--self-test"');
  expect(launcherSrc).toContain('"--select-version"');
  expect(launcherSrc).toContain('"--set-game-dir"');
  expect(gui).toContain("def run_self_test");
  expect(gui).toContain('"--self-test"');
  // Strings PT e EN (2 ocorrencias cada chave).
  for (const key of ["self_test", "self_test_note", "self_test_done"]) {
    expect(gui.split(`"${key}"`).length - 1).toBeGreaterThanOrEqual(2);
  }
  expect(gui).not.toContain("<html");
});
