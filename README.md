# C_A Launcher ⛏️

**O teu launcher de Minecraft — C_A Studios.**

**Aplicação nativa normal (3.1.2 em código; download público v3.1.0), sem HTML, Liquid Glass**: janela
própria de desktop com hero, cartão **“Pronto a jogar”** (conta, versão
e perfil) e botão **JOGAR** grande; barra lateral agrupada
(Jogar / Conteúdo / Sistema). Não abre browser, não serve páginas,
não tem servidor local. O motor (Mojang SHA1, Fabric, otimização, arranque
Java) continua no binário; a janela **não precisa de Python instalado**
(no Windows o Python+Tkinter vai embutido no .exe; no C_A OS já vem) e
Java certo por versão para correr o Minecraft (26.x = Java 25, 1.21 = Java 21, Alpha/Beta/1.16.5 = Java 8; se faltar, o Launcher descarrega o runtime oficial Mojang). Conta Microsoft só no launcher oficial.

## ⬇️ Descarregar

- **Windows (direto):** https://github.com/JeronymusAnonymus/C_A-Launcher/releases/download/v3.1.0/C_A-Launcher-windows-x64.exe
- **Linux:** https://github.com/JeronymusAnonymus/C_A-Launcher/releases/download/v3.1.0/C_A-Launcher-linux-x64
- **macOS (Apple Silicon):** https://github.com/JeronymusAnonymus/C_A-Launcher/releases/download/v3.1.0/C_A-Launcher-macos-arm64
- **macOS (Intel):** https://github.com/JeronymusAnonymus/C_A-Launcher/releases/download/v3.1.0/C_A-Launcher-macos-x64
- Todas as releases: https://github.com/JeronymusAnonymus/C_A-Launcher/releases

No Windows não é preciso instalar Python: o Python+Tkinter vai embutido dentro do .exe e é extraído só para a pasta do Launcher na primeira abertura (não instala nada no sistema, não descarrega nada). Binários sem assinatura: o SmartScreen pode
avisar — "Mais informações" → "Executar mesmo assim".

**3.1.0 — Redesenho de launcher a sério** 🎮: ecrã inicial com hero
(mundo pixel + Cao_Atrevido), cartão “Pronto a jogar” com conta/versão/
perfil e **JOGAR** grande, novidades e Hub C_A em cartões Liquid Glass,
barra lateral agrupada (Jogar / Conteúdo / Sistema), consola de dev
escondida por defeito (**Ctrl+7**), erros sempre visíveis e pasta
`.minecraft` escolhível em Definições. Notas completas:
[docs/release-3.1.0.md](docs/release-3.1.0.md). (A 3.1.1 prova
Windows/self-test e a 3.1.2 versões antigas até Alpha estão em código
e ainda sem Release publicada — [docs/release-3.1.1.md](docs/release-3.1.1.md),
[docs/release-3.1.2.md](docs/release-3.1.2.md). Os downloads acima são
da v3.1.0 até a Release nova sair pelo workflow.)

**3.1.2 — Versões antigas até Alpha** 🕰️: separador Versões com todas
as versões oficiais Mojang agrupadas (recentes, snapshots, antigas
1.0–1.13.1, **Beta 26**, **Alpha 35 até rd-132211**). Alpha/Beta/
antigas arrancam vanilla limpo com **Java 8 oficial Mojang**
(`jre-legacy`, descarregado sozinho, SHA1) — sem Fabric/Turbo/HUD/
datapacks, que não existem para essas versões. Assets antigos
(`resources/` pre-1.6, virtual 1.6) materializados; Java é sempre a
major exata da versão (Java moderno partia Alpha/1.16.5). Provado a
arrancar a1.2.6 e b1.7.3 até ao ecrã inicial em Xvfb. Sons antigos
podem faltar, skins/capas podem não aparecer, multiplayer só em
servidores da mesma versão.

**3.0.10 — Hub C_A + auto-resolver mods** ★🔧: no menu principal do
Minecraft, botão **Hub C_A** abre uma praça com portais para os servidores
guardados no Launcher (HUD 1.7.0). E se um mod rebentar o arranque
("Incompatible mods found"), o Launcher já não te mostra esse erro:
deteta, desativa sozinho o mod culpado (reversível em Mods, nunca apaga)
e relança o jogo. Só se não conseguir resolver é que o erro aparece.

**3.0.9 — English / Português (PT/EN)** 🌐: a janela fala **português
por defeito** e tem **inglês completo** — seletor **Idioma / Language**
na barra lateral (e nas Definições), troca ao momento sem fechar e fica
guardado no `config.json` (`language: "pt" | "en"`), mesmo sem o motor
responder. Todas as abas, botões e mensagens da janela traduzidos
(Home/Profiles/Versions/Servers/Mods/Settings/Dev console/Datapacks/
C_A Points, botão **PLAY**).

**3.0.8 — HUD 1.6.0 com /stopandexit** 🛑: dentro do jogo, o comando
`/stopandexit` do mod Cao_Atrevido **desliga o servidor e fecha o
Minecraft** — em multiplayer envia `/stop` (só desliga mesmo se tiveres
OP; sem OP o servidor recusa e o jogo fecha na mesma), em singleplayer
guarda o mundo, desliga o servidor integrado e fecha. Jars 26.3/26.4
embutidos atualizados (com os advancements C_A); outras versões pela
Release `hud-v1.6.0` com fallback `hud-v1.4.0`. Instala/atualiza o HUD
em **Mods** para receberes o comando.

**3.0.7 — Pontos C_A** 🏆: advancements dão pontos (Minecraft 10, desafio 50, HUD 15, datapack 20), desbloqueios cosméticos, aba Pontos (Ctrl+9); botão Mods exclusivos removido e descarregar datapack sem rótulo de servidor. **3.0.6 — Zona Datapacks C_A** 🗿: novo separador **Datapacks**
(Ctrl+8) para descarregar/instalar os datapacks do Cao_Atrevido sem
sair do Launcher. Primeiro: **C_A Totem** (Minecraft 26.3–26.4.1,
verificado em servidor vanilla real) — **Instalar no mundo
selecionado** copia o zip para `saves/<mundo>/datapacks/` do perfil
ativo (depois `/reload`), **Só descarregar** guarda o zip em Downloads
para um servidor, e dá para abrir a pasta/remover. O zip vai
embutido no Launcher (sem rede); o catálogo extensível vive em
`datapacks/catalog.json` — os próximos datapacks entram aqui. CLI:
`--list-datapacks`, `--install-datapack ca-totem [--world <nome>]`,
`--download-datapack ca-totem`, `--remove-datapack ca-totem`.

**3.0.5 — HUD 1.5.0 com cenas novas** 🔥: o mod Cao_Atrevido ganhou
**F8** modo do HUD (Completo/Compacto/Só FPS), **F9** copiar coordenadas,
**bússola** no topo, **velocidade** m/s, **relógio do jogo + dimensão**,
**tempo de sessão**, vida/armadura, **aviso de durabilidade baixa**, CPS
esquerdo/direito, keystrokes com moldura (LMB/RMB largos + **ESPAÇO**),
FPS com cores e moldura vermelha com vida baixa — nas três eras
(1.20/1.21, 26.3, 26.4/26.4.1). Os jars 26.3/26.4 vão **embutidos** no
Launcher e instalar o HUD em Mods **atualiza** o jar (antes ficava o
velho para sempre); as outras versões descarregam da Release
`hud-v1.5.0`, com fallback para `hud-v1.4.0` enquanto o workflow novo
não for colado. Teclas: **F6** HUD, **F7** ecrã C_A, **F8** modo,
**F9** copiar XYZ, **C** zoom, **V** sprint, `/stopandexit` desliga o servidor e fecha o jogo.

**3.0.4 — Conta/versão guardam mesmo sem motor** 🔧: os seletores
nascem preenchidos do config local ao abrir a janela e adicionar
conta/escolher versão grava diretamente no `config.json` — já não
depende do motor responder (era por isso que no Windows do amigo
continuava vazio e nada guardava).

**3.0.3 — Seletor conta/versão nunca vazio** 🔧: num PC novo o seletor
de versão já traz versões para escolher (antes só mostrava instaladas,
por isso estava vazio), adicionar conta fica logo selecionada no
seletor, um refresh lento já não apaga conta/versão acabadas de
guardar, gravações de config concorrentes têm lock entre processos e
instalar uma versão/Fabric deixa-a selecionada e guardada.

**3.0.2 — Windows: conta/versão guardadas + instalação verificada** 🔧:
selecionar conta ou versão guarda logo (Enter no nome também adiciona),
JOGAR grava antes de arrancar, `config.json` atómico sem sobrescritas,
atalho no Ambiente de Trabalho real (OneDrive incluído) e a cópia
instalada só relança depois de verificada (hash + `--version`); se
falhar, abre portátil e diz o erro. Definições mostram onde ficou
instalado e onde estão os dados.

**3.0.1 — Crash `class_2561` + mods duplicados** 🔧: mods da era
Yarn/intermediary (ex.: placeholder-api 1.21.3, que chama
`net/minecraft/class_2561`) já não entram no Minecraft 26.x, e o mesmo
mod ativo duas vezes (cloth-config/dynamic-fps/krypton/moreculling de
duas versões) é deduplicado antes de jogar — fica o jar da série certa,
os outros vão para `.disabled` (reversível).

**3.0.0 — Consola de dev ao vivo** 🖥: novo separador **Consola dev**
(Ctrl+7) para ver o que está a acontecer quando o Minecraft não abre:
registo do Launcher (`dev.log`: versão, Java, loader, mods em
quarentena/dependências, cada tentativa, pid, janela vista?, retry sem
Turbo, erro final) + registo do Minecraft (`game.log`) + estado do
processo (a correr? janela vista? há quanto tempo?) + mods ativos/
desligados, atualizado a cada segundo. **JOGAR abre a consola por
defeito** (desligável na própria consola), dá para **copiar o registo**
para mandar foto/texto e **parar um Minecraft pendurado** invisível.
CLI: `--dev-console` (JSON) e `--kill-game`.

**2.2.12 — Minecraft pendurado sem janela**: sem `AlwaysPreTouch` no Turbo, desligar o Turbo desliga mesmo as flags, jogo vivo sem janela tem retry sem Turbo e erro visível com o registo em vez de "nada".

**2.2.11 — HUD já não é obrigatório**: a pedido do Miguel ("Tira o
obrigatório"), o HUD Cao_Atrevido deixou de entrar sozinho em todos os
perfis ao jogar e já se pode desligar em **Mods** como qualquer mod.
Quem o quiser continua a instalá-lo em Mods (jar certo por versão,
26.3 embutido); quem já o tem e suspeita que ele impede o jogo de
abrir, desliga-o em Mods e carrega JOGAR.

**2.2.10 — Minecraft sem janela nem erro, corrigido a sério**: a
vigilância do arranque já não é só 6 segundos (num PC lento o Fabric
demora mais a carregar mods e podia morrer depois, em silêncio). Agora
o Launcher espera até a janela do jogo existir no registo (até 120s),
se o jogo morrer antes da janela tenta sem flags Turbo e mostra o erro
com o fim do `game.log`, não empilha cópias invisíveis ao clicar JOGAR
outra vez e recupera o `DISPLAY` no Linux/C_A OS se ele se perder.

**2.2.9 — a janela mostra a versão verdadeira**: a versão nas
Definições estava fixa no código da janela (2.2.6) e não acompanhava
as atualizações — o Launcher atualizava mas dizia 2.2.6. Agora a
janela lê a versão do motor ao abrir, e um teste garante que janela,
motor e package.json nunca mais divergem.

**2.2.8 — Minecraft não inicia sem erro: corrigido**: o Launcher
lançava o Java e dizia "ok" logo, mesmo se o jogo fechasse no segundo
seguinte sem janela nem erro. Agora o registo vai direto para
`game.log`, o arranque é vigiado uns segundos, se morrer logo tenta
outra vez sem flags Turbo e, se morrer outra vez, mostra o erro com o
fim do registo. Downloads de rede têm timeout para nunca ficar
pendurado em silêncio antes de jogar.

**2.2.7 — Sodium em falta corrigido (26.4.1)**: o Sodium declara
`minecraft: 26.4.x` e o Launcher desativava-o em 26.4.1, deixando Iris,
Sodium Extra e afins a rebentar com "sodium is missing / Incompatible
mods found". Intervalos wildcard (`26.4.x`, `1.21.x`) agora são lidos
bem (o Sodium desativado reativa sozinho ao jogar) e, antes de jogar,
dependências em falta de mods ativos são reativadas/descarregadas do
Modrinth; se não der (sem rede), os dependentes desativam em vez de o
jogo ficar pendurado no ecrã de erro.

**2.2.6 — 🚀 Modo Turbo FPS máximo por defeito**: ativado sozinho
(incluindo configs antigas), preset **Turbo** (render distance 6, simulação
5, gráficos rápidos, partículas mínimas, sem vsync/nuvens/sombras/AO,
`maxFps` ilimitado) + JVM Turbo (G1GC Aikar + AlwaysPreTouch) + Fabric e
mods de performance já existentes. Objetivo do Miguel: **1000 FPS** — sem
garantia, depende do PC/mundo/servidor. Desligável em Definições →
**Modo Turbo** (aí volta ao preset escolhido).

**2.2.5 — HUD 26.3 + HUD obrigatório por defeito**: jar HUD próprio para
**Minecraft 26.3** (fonte `mods/cao-atrevido-hud/src26_3/`, API diferente da
26.4; vai embutido no Launcher) e o HUD Cao_Atrevido **entra sozinho em
todos os perfis Fabric/Quilt ao jogar** (criados, importados ou modpacks):
jar certo da versão sempre ativo, reativa se estiver desativado, remove
jars de outras versões, garante a Fabric API e **não dá para desligar**
(botão de desativar recusa). Vanilla/Forge/NeoForge não carregam mods
Fabric, por isso aí não entra. Falha de rede não bloqueia o arranque.

**2.2.4 — Abas + HUD corrigido + auto-update ao abrir**: navegação lateral com ícones, aba ativa visível, Ctrl+1…6 e última aba guardada; HUD corrigido para 1.20.1, 1.21.8, 1.21.10 e 1.21.11 (matrix republica os jars); ao abrir (fechar e abrir chega) o Launcher procura versão nova no GitHub, descarrega, verifica SHA-256, instala por cima sem apagar contas/perfis e relança atualizado — sem rede abre na mesma; desligável em Definições.

**2.2.3 — Instalado no PC a sério + Perfis (importar de outros launchers)**:
abrir o Launcher descarregado **instala-o mesmo dentro do PC**, sem admin —
Windows: `%LOCALAPPDATA%\Programs\C_A-Launcher` + atalhos no Ambiente de
Trabalho e Menu Iniciar + entrada em Definições → Aplicações (desinstalar);
Linux: `~/.local/share/ca-launcher` + entrada nas aplicações; macOS:
`~/Applications/C_A Launcher.app`. Depois abre da cópia instalada e o
ficheiro dos Downloads pode ser apagado. Abrir uma versão nova atualiza a
cópia instalada no sítio. Contas, servidores, definições e perfis vivem na
pasta de dados do Launcher e **nunca são apagados** ao atualizar/desinstalar
(só com `--uninstall-app --apagar-dados`). `--portable` não instala.
Novo separador **Perfis**: cada perfil/modpack tem mods, config e mundos
próprios, guardados no PC. **Importar modpack (ficheiro)** aceita modpacks
descarregados de outros launchers — Modrinth `.mrpack`, CurseForge `.zip`
(manifest + overrides; os mods descarregam pela API oficial com a tua chave
gratuita, sem chave diz quantos faltam), Prism/MultiMC `.zip` — e
**Importar pasta** aceita pastas de instância Prism/MultiMC/CurseForge ou
`.minecraft`. Também dá para criar/usar/apagar perfis. CLI:
`--import-modpack <ficheiro> [--mc <v>]`, `--import-profile <pasta>`,
`--list-profiles`, `--create-profile <nome> <versao>`,
`--select-profile <nome>`, `--install-app`, `--uninstall-app`.

**2.2.2 — Sem Python instalado (Windows)**: o Python 3.13 + Tkinter vai
**embutido dentro do .exe** — descarrega, abre, e a janela aparece sem
instalar Python nem descarregar nada. Na primeira abertura extrai-se só
para a pasta do Launcher (`%APPDATA%\C_A-Launcher\python-embedded`).

**2.2.0 — HUD 26.4.1 + wallpaper rotativo**: o HUD Cao_Atrevido 1.4.0 tem
jar para **Minecraft 26.4/26.4.1** (nomes Mojang, Java 25, fonte `src26/`),
além dos 1.20.1–1.21.11, e o ecrã inicial C_A dentro do jogo tem
**wallpaper rotativo** — 5 temas originais (Noite Voxel, Pôr do Sol,
Oceano, Floresta, Dourado C_A) a trocar a cada 8 segundos com fade.

**2.1.0 — Modpacks Modrinth + HUD todas as versões**: em Mods, escolhe
**Modpacks**, pesquisa no Modrinth e instala — o `.mrpack` oficial é
descarregado com SHA1, os ficheiros do pack verificados um a um, overrides
aplicados e tudo fica numa **instância própria** (seletor de instância no
Início), com o loader certo do pack (Fabric/Quilt/Forge/NeoForge, versão
exata) e sem a otimização automática mexer nos mods do pack. CLI:
`--install-modpack <slug> [--mc <v>]` ou `--install-modpack-file x.mrpack`.
O **HUD Cao_Atrevido** passa a ter jar por versão (1.20.1, 1.20.6, 1.21.1,
1.21.4 embutido, 1.21.8, 1.21.10, 1.21.11, 26.4; os outros descarregam da Release
`hud-v1.4.0`, compilados pela matrix em
`mods/cao-atrevido-hud/hud-matrix-workflow.txt`); sem jar para a versão
(ex.: 26.3), o datapack HUD funciona em qualquer versão.

**2.0.2 — Liquid Glass transparente**: a janela nativa é vidro translúcido (90% opaco por defeito, vê-se o desktop através dela), com interruptor e controlo de transparência (70–100%) em Definições; sem compositor, cai para opaco sem crashar.

**2.0.1 — mods incompatíveis corrigidos**: dependências Modrinth obrigatórias (cloth-config do MoreCulling/FastQuit) instaladas automaticamente, jars de outra versão (ex.: HUD 1.21 em Minecraft 26.3) desativados antes de jogar em vez de rebentar com «Incompatible mods found», e Java escolhido pela versão do jogo.


## 🎨 Criar: capas, packs, Vanilla Tweaks, Modrinth/CurseForge (1.8.0)

Novo separador **Criar** no Launcher nativo:

- **🧣 Personalizador de capas in-game**: desenha a capa pixel a pixel
  (10×16) ou usa presets (Ouro, Galáxia, Fogo, Cao_Atrevido). Guardar
  instala o mod **Cao_Atrevido 1.2.0** e grava a textura 64×32 em
  `config/cao-cape.png`; o mod renderiza-a **no teu jogador dentro do
  jogo**. Honesto: não é uma capa oficial Mojang — outros jogadores só a
  veem se tiverem o mesmo mod e a mesma textura.
- **📦 Criador interativo de packs**: Resource Pack (textos dos botões do
  menu, splashes, ícone gerado, **ativado automaticamente**) e Data Pack
  (boas-vindas, kit inicial, receita sem forma, comandos extra, funções
  `coords`/`kit`/`extra`) com `pack_format` certo para a versão — criado
  e instalado num clique, sem abrir zips à mão.
- **🍦 Vanilla Tweaks automático**: lista oficial de Data Packs, Resource
  Packs e Crafting Tweaks do vanillatweaks.net dentro do Launcher —
  escolhes os tweaks e ele descarrega do site oficial e instala sozinho
  (resource packs ativados; datapacks no mundo escolhido, depois
  `/reload`). Crédito: Vanilla Tweaks.
- **🔎 Pesquisar mods**: **Modrinth** (API pública, sem chave) pesquisa e
  instala mods/resource packs/datapacks/shaders com SHA1. **CurseForge**:
  a API oficial **exige uma chave própria gratuita**
  (console.curseforge.com) — colas a tua no Launcher e ela fica **só
  neste aparelho** (nunca no GitHub nem partilhada); sem chave, o Launcher
  abre a pesquisa no site oficial. Alguns autores desligam downloads por
  API no CurseForge; nesse caso o Launcher diz-te para descarregar no
  site oficial.

## ⚡ Otimização por defeito em todos os perfis (1.8.0)

Ao jogar, o Launcher instala automaticamente **Fabric + 13 mods de
performance** e options otimizadas, em qualquer perfil — objetivo:
**diferença de FPS enorme** face ao vanilla. Não é segredo: a lista e os
autores estão na interface (Mods/Definições) e aqui — Fabric API
(FabricMC), Sodium e Lithium (CaffeineMC), FerriteCore (malte0811),
EntityCulling (tr7zw), ImmediatelyFast (RaphiMC), ModernFix (embeddedt),
Krypton (astei), Noisium (Steveplays), Dynamic FPS (juliand665/LostLuma),
MoreCulling (FX/1Foxy2), BadOptimizations (thosea), FastQuit (contaria) —
todos open-source de terceiros, descarregados da API oficial do Modrinth
com SHA1. **Sem garantia de números de FPS**: o ganho depende do PC.
Desligável em Definições → “Otimização por defeito”.

## 🌍 Alojar mundo singleplayer para todos (1.7.0)

Mods → **🌍 Instalar alojamento (e4mc)**: instala Fabric + o mod oficial
**e4mc** (por vgskye, MIT — https://modrinth.com/mod/e4mc), descarregado da
API oficial do Modrinth com verificação SHA1; não é redistribuído pelo C_A.
Depois: **JOGAR → abre o teu mundo singleplayer → Esc → Abrir para LAN →
Iniciar mundo LAN** e copia o **domínio público** que aparece no chat.
Amigos entram em **Multijogador → Ligação direta** com esse domínio, sem
mods e sem abrir portas no router. Só o anfitrião instala o e4mc.
CLI: `ca-launcher --host 1.21.4`.

Honesto: o domínio só funciona enquanto estiveres no mundo com LAN aberta;
quem tiver o domínio pode tentar entrar (sem whitelist/senha do e4mc),
por isso partilha só com quem queres. Se o mundo tiver outros mods, os
amigos precisam dos mesmos mods. Conta offline só entra se o mundo/servidor
aceitar offline.

## 🌐 Aternos sem Falix (1.6.1)

A integração Falix foi **removida**. Para o servidor da Aternos, o Launcher
mantém a deteção `*.aternos.me`, pergunta antes de fazer qualquer coisa e
oferece apenas vias oficiais: **Dawn oficial** (inicia ao entrar) ou o
**painel oficial da Aternos aberto no navegador externo**, claramente
identificado e sem alterações. O site da Aternos **não** é embutido em
iframe nem disfarçado de Launcher.

## 🖥️ Servidores (1.5.0) — estado, entrada direta e Dawn oficial

- Separador **Servidores**: servidores guardados (vem já
  `Umasimplescasa4ever.aternos.me`), estado real (online/offline, jogadores,
  versão, MOTD) lido pelo **protocolo público** do Minecraft via
  api.mcsrvstat.us (cache de ~5 min), copiar endereço e adicionar servidores.
- **▶ Entrar direto**: abre o Minecraft já a ligar a esse servidor
  (`--quickPlayMultiplayer` no 1.20+, `--server/--port` nas versões antigas;
  CLI: `--launch <v> --join <endereço>`, `--server-status [endereço]`).
  Só entra se o servidor já estiver online.
- **Iniciar automaticamente (Aternos)**: quem faz isso é o **Dawn Launcher**,
  o launcher oficial da Aternos — entrar no servidor pelo Dawn inicia-o
  (dono ativa a opção e escolhe quem pode, ex.: whitelist/OP). O separador
  Servidores e a web app têm os links oficiais:
  https://dawn.gg/aternos ·
  https://support.aternos.org/en/1053-start-your-server-automatically-with-dawn-launcher
- Honesto: o C_A Launcher **não** faz login nem automatiza o painel da
  Aternos (viola os termos deles e arrisca banir a conta/mundo), e nenhum
  código do Dawn foi copiado — a integração é só links oficiais + estado
  público + entrada direta no jogo.

## ⚡ Otimização / FPS Boost

Um clique instala tudo o que torna o jogo mais leve:

- **Fabric** (meta.fabricmc.net) + **mods de performance** descarregados da
  API oficial do **Modrinth**, com verificação SHA1, para a pasta `mods`
  da instância — cada um pode ser ligado/desligado nos Mods:
  - **Sodium** (CaffeineMC) — renderização muito mais rápida
  - **Lithium** (CaffeineMC) — lógica do jogo otimizada
  - **FerriteCore** (malte0811) — menos RAM
  - **EntityCulling** (tr7zw) — não desenha entidades escondidas
  - **ImmediatelyFast** (RaphiMC) — texto/UI mais rápido
  - **ModernFix** (embeddedt) — arranque mais rápido, menos memória
- **Flags JVM otimizadas** (G1GC afinado) + **RAM sugerida** pela memória do PC.
- **options.txt otimizado** por preset, com backup automático do teu
  (`options.txt.ca-backup`, restaurável nas Definições).
- **Presets FPS**: **Qualidade / Equilibrado / FPS Máximo**, na Home e nas
  Definições, aplicados antes de jogar.

Honesto: **não há números de FPS garantidos** — o ganho depende do PC.
Os mods de performance são projetos open-source de terceiros; os créditos
estão acima e na interface.

## Descarregar (binários)

Na página de **Releases** deste repositório:

| Sistema | Ficheiro |
|---|---|
| Windows x64 | `C_A-Launcher-windows-x64.exe` |
| Linux x64 | `C_A-Launcher-linux-x64` |
| macOS Apple Silicon | `C_A-Launcher-macos-arm64` |
| macOS Intel | `C_A-Launcher-macos-x64` |

Os binários **não são assinados**: o Windows SmartScreen pode avisar
("Mais informações → Executar mesmo assim") e o macOS Gatekeeper pode
pedir clique-direito → Abrir. Verifica o `SHA256SUMS.txt` da Release.

**Não precisas de instalar Python nem Java à mão**: no Windows o
Python+Tkinter vai embutido no `.exe`; para o Minecraft, o Launcher usa
o Java certo por versão (26.x = Java 25, 1.21 = Java 21, Alpha/Beta/1.16.5 = Java 8) e, se faltar,
descarrega o runtime oficial da Mojang.

## O que faz

- **JOGAR descarrega e arranca de verdade**: manifesto oficial Mojang
  (piston-meta), versão + client.jar + bibliotecas + natives + assets,
  tudo com verificação **SHA1**, e arranque Java direto com conta offline
  (UUID offline determinístico; singleplayer/LAN/servidores offline).
- **Perfis Fabric/Forge/NeoForge** já instalados são detetados
  (`inheritsFrom` fundido); Fabric instala-se aqui.
- **Instâncias**: cada uma com os seus mods e definições.
- **Contas offline múltiplas** com skin na Home (skin pública do nome,
  via Minotar).
- **★ Mods exclusivos C_A**: C_A Starter Pack (datapack) e C_A Liquid
  Glass (resourcepack), embutidos no binário.
- **Definições**: RAM (slider + sugestão), caminho do Java, resolução,
  argumentos JVM, preset de performance.
- **Login Microsoft sempre oficial**: o botão abre a página oficial;
  este programa **nunca pede nem guarda a tua password**.

## O que NÃO faz (honesto)

- **Não contorna login nem propriedade do jogo.** Precisas de possuir
  Minecraft: Java Edition. Servidores premium exigem a conta Microsoft
  no launcher oficial — o perfil offline não entra neles.
- A janela do PC é nativa (sem HTML/browser); a versão web/PWA da pasta
  `site/` é só uma companheira para telemóvel/tablet e não arranca o jogo.
- Arranque real do jogo confirmado só onde foi testado — diz-nos se
  falhar no teu PC (o log fica em `game.log` na pasta de config).

## CLI

```
ca-launcher                 janela nativa Liquid Glass
ca-launcher --check         diagnóstico JSON
ca-launcher --list-versions versões oficiais Mojang agrupadas (recentes/snapshots/antigas/Beta/Alpha)
ca-launcher --install <v> | --install-fabric <v>
ca-launcher --fps-boost <v> [--preset qualidade|equilibrado|fps-maximo]
ca-launcher --launch <v> [--offline <nome>] [--dry-run]
ca-launcher --profiles | --ca-mods | --help
```

## Web / PWA (telemóvel e tablet) 📱

A pasta `site/` é a versão web responsiva (instala como app). Honesto:
o browser não abre programas, por isso o JOGAR web guarda as escolhas e
guia-te; no PC, o binário abre o jogo por ti.

## Compilar do código-fonte

Requer [Bun](https://bun.sh) (só para compilar; quem usa o binário não
precisa de nada):

```bash
bun test native/     # testes da lógica pura
./build.sh           # Windows + Linux + macOS arm64/x64 -> dist/
# ou no Windows: .\build.ps1
```

Código do motor em `native/launcher.ts`; janela nativa em `native/gui.py`.

Definições guardadas em:

- Linux: `~/.config/ca-launcher/config.json`
- Windows: `%APPDATA%\C_A-Launcher\config.json`
- macOS: `~/Library/Application Support/C_A-Launcher/config.json`

---

Feito por **Cao_Atrevido / C_A Studios**. Não afiliado à Mojang/Microsoft.
Minecraft é marca da Mojang AB.

## Efeitos de festividades (1.3.0)

Neve no Natal, fogo de artifício no Ano Novo, corações nos Namorados, ovos na Páscoa, balões nos Santos Populares, sol no verão, folhas no outono, abóboras no Halloween, confetes no Carnaval e flores na primavera — automático pela data, desligável ou forçável em Definições (web e app nativa). Respeita `prefers-reduced-motion`.

## Ecrã inicial C_A dentro do jogo (1.4.0)

O mod Cao_Atrevido (Fabric 1.21.4, v1.1.0) troca o ecrã inicial clássico por um
ecrã original C_A Studios: vidro escuro + dourado, logótipo C_A, cartão de
perfil com a skin da conta, cartão de novidades e neve em dezembro. Os botões
são os normais do jogo — um jogador, multijogador, Realms, opções e sair — e
**F7** alterna entre o ecrã C_A e o clássico (também há botão nos dois ecrãs).
Instala em Mods → ★ Cao_Atrevido Ecrã Inicial + HUD (requer Fabric + Fabric API;
o FPS Boost instala). Arte e código originais C_A Studios.

## English summary

**C_A Launcher** is a free, open-source (MIT) native desktop launcher
for Minecraft Java Edition, made by C_A Studios. The interface is in
**Portuguese by default with full English support** — switch any time
with the **Idioma / Language** selector in the sidebar (or Settings);
the choice is saved and applies immediately. It downloads official
Mojang versions (SHA1-verified) — including old versions down to
Alpha/Beta as clean vanilla with automatic Mojang Java 8 — installs Fabric, keeps per-profile
folders, imports modpacks from Modrinth, CurseForge, Prism Launcher,
MultiMC or a generic zip, and has a maximum-FPS **Turbo Mode** on by
default (no FPS guarantee — it depends on your PC). The optional C_A
HUD mod adds FPS, coordinates, compass and CPS in game and can be
disabled at any time. There is also a datapacks tab, C_A Points earned
from advancements, and a built-in dev console with live game logs.
Accounts are offline local profiles; Microsoft sign-in stays in the
official Mojang/Microsoft launcher and this launcher never asks for
your Microsoft password. The Windows build needs no separate Python
installation — download `C_A-Launcher-windows-x64.exe` from the
v3.1.0 Release and open it. A Minecraft licence is still required.

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 C_A Studios.

## Code signing policy

Free code signing provided by SignPath.io, certificate by SignPath
Foundation. Only release builds produced by this project's GitHub Actions
workflows from this repository are signed, and every signed release is
manually approved by the maintainer before publication.
