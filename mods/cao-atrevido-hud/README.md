# ★ Cao_Atrevido Ecrã Inicial + HUD 1.6.0 — mod in-game (Fabric, todas as versões)

Mod cliente exclusivo **Cao_Atrevido / C_A Studios**, instalado pelo C_A Launcher
(botão nos Mods exclusivos) ou manualmente na pasta `mods/` com Fabric Loader + Fabric API.

## Funcionalidades
- **Ecrã inicial C_A** (original C_A Studios): vidro escuro + dourado, logótipo C_A,
  perfil/skin da conta, novidades, neve em dezembro; botões normais do jogo
  (um jogador, multijogador, Realms, opções, sair)
- **F7**: alterna ecrã C_A / clássico (botão nos dois ecrãs)
- **HUD Liquid Glass 1.5**: FPS com cores, CPS esquerdo/direito, coordenadas
  XYZ, direção, bioma, velocidade m/s, relógio do jogo + dimensão, tempo
  de sessão, vida/armadura e aviso de durabilidade baixa
- **Bússola** no topo ao centro (N NE E SE S SW W NW)
- **Keystrokes**: W A S D + LMB/RMB + ESPAÇO com moldura, acendem ao premir
- **Zoom**: manter **C** (suave)
- **Toggle Sprint**: **V** liga/desliga correr sempre em frente
- **Mostrar/esconder HUD**: **F6**
- **Modo do HUD**: **F8** (Completo → Compacto → Só FPS)
- **Copiar coordenadas**: **F9**
- **Vida baixa**: moldura vermelha a pulsar
- **/stopandexit**: desliga o servidor e fecha o Minecraft (multiplayer
  envia `/stop` — só desliga se tiveres OP; singleplayer guarda o mundo
  e desliga o servidor integrado)
- Config guardada em `config/cao-atrevido-hud.json`

## Compilar
Requer JDK 21 + Gradle 8.10+:
```
gradle build
```
Jar em `build/libs/cao-atrevido-hud-1.1.0.jar`. O C_A Launcher também
consegue gerar o jar a partir do código incluído? Não: instala o jar
pré-compilado incluído no launcher (base64) — este código é a fonte dele.
