# C_A Launcher 3.1.3 — crash sem janela resolve-se sozinho / no-window crashes fix themselves

## PT

- **Auto-resolver de crash nativo**: se o Minecraft Fabric/Quilt morrer
  sem janela (ex.: código 255 na 1.16.5 Turbo num PC com gráfica antiga
  tipo Intel HD Graphics 3000), o Launcher já não mostra logo o erro.
  Desativa automaticamente (reversível, registado) primeiro o culpado
  nomeado no log/crash-report, depois os mods gráficos de risco
  (Sodium, ModernFix, EntityCulling, Dynamic FPS, ImmediatelyFast,
  MoreCulling, BadOptimizations, Iris), depois bisseção — e relança
  sem flags Turbo. Erro só depois de esgotar as tentativas (máx. 6).
  Mods leves (Lithium, FerriteCore, Krypton, Fabric API…) ficam.
- **Log honesto**: o «ERRO final» e a consola de dev mostram só a
  tentativa atual, nunca um crash antigo do `game.log` acumulado.
- Build Windows passa a **baseline (sem AVX2)** no `package.json`,
  para PCs antigos tipo Sandy Bridge; o workflow de Release atual
  ainda compila AVX2 até ser substituído pelo `.txt` novo.

Sem promessa de FPS: em gráfica antiga o objetivo é abrir e jogar;
gráficos Rápido + render distance 6–8 ajudam.

## EN

- **Native-crash auto-resolver**: if Fabric/Quilt Minecraft dies with
  no window (e.g. exit code 255 on 1.16.5 Turbo on old graphics such
  as Intel HD Graphics 3000), the Launcher no longer errors out at
  once. It reversibly disables the culprit named in the log/crash
  report, then risky graphics mods (Sodium, ModernFix, EntityCulling,
  Dynamic FPS, ImmediatelyFast, MoreCulling, BadOptimizations, Iris),
  then bisects — relaunching without Turbo flags. Error only after
  exhausting attempts (max 6). Light mods stay enabled.
- **Honest log**: final errors and the dev console show only the
  current attempt, never an old crash from the accumulated `game.log`.
- Windows build is now **baseline (no AVX2)** in `package.json` for
  old PCs; the current Release workflow still builds AVX2 until
  replaced with the new `.txt`.

No FPS promise: on old graphics the goal is launching and playing.
