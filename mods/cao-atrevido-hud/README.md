# ★ Cao_Atrevido Ecrã Inicial + HUD — mod in-game (Fabric 1.21.4)

Mod cliente exclusivo **Cao_Atrevido / C_A Studios**, instalado pelo C_A Launcher
(botão nos Mods exclusivos) ou manualmente na pasta `mods/` com Fabric Loader + Fabric API.

## Funcionalidades
- **Ecrã inicial C_A** (original C_A Studios): vidro escuro + dourado, logótipo C_A,
  perfil/skin da conta, novidades, neve em dezembro; botões normais do jogo
  (um jogador, multijogador, Realms, opções, sair)
- **F7**: alterna ecrã C_A / clássico (botão nos dois ecrãs)
- **HUD Liquid Glass**: FPS, coordenadas XYZ, direção, bioma, CPS e marca Cao_Atrevido
- **Keystrokes**: W A S D + botões do rato acendem ao premir
- **Zoom**: manter **C** (suave)
- **Toggle Sprint**: **V** liga/desliga correr sempre em frente
- **Mostrar/esconder HUD**: **F6**
- Config guardada em `config/cao-atrevido-hud.json`

## Compilar
Requer JDK 21 + Gradle 8.10+:
```
gradle build
```
Jar em `build/libs/cao-atrevido-hud-1.1.0.jar`. O C_A Launcher também
consegue gerar o jar a partir do código incluído? Não: instala o jar
pré-compilado incluído no launcher (base64) — este código é a fonte dele.
