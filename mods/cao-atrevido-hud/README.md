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

## /cao items (desde HUD 1.8.0, todas as versoes da matriz)

Bau de itens dentro do proprio mod HUD (sem datapack): `/cao items` abre
GUI 9x6 com paginas; OP clica = recebe copia, clique direito = remove da
lista do servidor; jogador normal levanta os seus depositos pessoais.
`/cao items add main-hand-held-item` adiciona o item da mao (OP -> lista
do servidor; jogador -> deposito pessoal, consome da mao, sem duplicar).
`/cao items list`, `/cao items remove <n>`, `/cao help`. Lista inicial
com 12 itens OP, incluindo o C_A Totem (efeitos ao segurar e ao salvar).

Persistente no mundo/servidor: `<mundo>/cao-items.json` (lista do
servidor + depositos por UUID), guardado a cada alteracao e ao parar o
servidor, carregado ao arrancar — sobrevive a reinicios.

Codigo server-side: em singleplayer/LAN funciona com o mod no cliente;
num servidor dedicado o jar HUD tem de estar tambem no servidor (com
Fabric API) para o comando existir. Fontes por era: `src/` (1.20.6-1.21.11
Yarn), `src1201/` (1.20.1, NBT classico), `src26/` + `src26_3/` (26.4/26.3
nomes Mojang).

### Variante 1.16.5 (Java 8, publicada 2 jan 2027)

Fonte em `src1165/` (items + `fabric.mod.json` proprio: minecraft
~1.16.5, java >=8, fabricloader >=0.11.3, Fabric API 0.42.0+1.16),
teste em `test1165/`, build manual em `scripts1165/build-1165.sh`,
guia completo em `GUIA-1.16.5.txt`. Mesmo comportamento /cao items
(bau OP, depositos pessoais, persistente, C_A Totem, sem datapack),
provado: compilacao JDK 8, testes 34/34 e servidor Fabric 1.16.5
real a carregar o mod e a criar o cao-items.json. Limite honesto:
esta variante NAO tem o HUD visual cliente (a fonte local do HUD
1.8.0 so traz os items); GUI/cliques com jogador real no T420 por
testar. O jar binario nao entra neste push de texto - compila-se
com o script ou entra numa Release.
