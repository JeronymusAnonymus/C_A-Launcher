# C_A Launcher 3.1.4

## Português
- **Sem janela de consola Java preta no Windows**: o Minecraft arranca
  com `javaw.exe` (quando existe ao lado do `java.exe`, sistema ou
  runtime Mojang) e janela escondida — só aparece a janela do jogo,
  também nos relançamentos do auto-resolver.
- O registo continua a ir para `game.log`/consola dev (Ctrl+7);
  deteção de janela, crash e auto-resolver funcionam igual.
- Sem `javaw.exe`, usa `java.exe` com janela escondida.
- Consola de dev continua escondida por defeito (só Ctrl+7); config
  antiga «abrir consola ao jogar» não a abre sozinha.
- Linux/macOS sem alterações.

## English
- **No black Java console window on Windows**: Minecraft starts via
  `javaw.exe` (when present next to `java.exe`, system or Mojang
  runtime) with the window hidden — only the game window appears,
  including auto-resolver relaunches.
- Logging still goes to `game.log`/dev console (Ctrl+7); window
  detection, crash handling and the auto-resolver work the same.
- Without `javaw.exe`, falls back to `java.exe` with a hidden window.
- Dev console stays hidden by default (Ctrl+7 only); an old saved
  "open console when playing" setting does not open it by itself.
- Linux/macOS unchanged.
