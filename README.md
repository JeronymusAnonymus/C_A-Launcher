# C_A Launcher ⛏️

**O teu launcher de Minecraft — C_A Studios.**

Um único binário nativo, **sem Python e sem dependências**: descarrega,
clica e joga. Interface **Liquid Glass** por defeito (barra lateral
Início / Versões / Servidores / Mods / Skins / Definições, skin grande na Home, botão
**JOGAR** gigante) e **Otimização FPS** como funcionalidade principal.


## 🚀 Falix (1.6.0) — Iniciar / Parar / Reiniciar / Consola no Launcher

A **Falix** tem **API pública oficial** (v2) e plano gratuito, por isso estes
botões funcionam mesmo dentro do C_A Launcher, sem automatizar o site de ninguém:

- **Tu crias** a conta/servidor grátis em https://falixnodes.net/free-minecraft-server-hosting
  e uma chave API em https://client.falixnodes.net/tools/api-keys
  (preset **Manage servers**: `servers:read`, `servers:power`, `servers:command`).
- Cola a chave em **Servidores → Falix**. Ela fica **só neste aparelho**
  (ficheiro local `falix-key.txt`, permissões 600), nunca no repositório,
  nunca na web app, nunca no `config.json`. Nunca a partilhes.
- Escolhe o servidor da tua conta e usa **▶ Iniciar / ■ Parar / ↻ Reiniciar**,
  estado ao vivo, consola (log) e envio de comandos (`list`, `say olá`, …).
  CLI: `--falix-status`, `--falix-power start|stop|restart`,
  `--falix-command "<comando>"`.
- Honesto: ao iniciar um servidor **gratuito**, a Falix pode responder
  `verification_required` e pedir uma verificação rápida no browser —
  o Launcher mostra o link oficial e depois carregas outra vez em ▶ Iniciar.
  Não contornamos essa verificação.
- **Deteção Aternos**: ao adicionar/detetar um servidor `*.aternos.me`, o
  Launcher pergunta *"Queres que eu o inicie?"* e explica que diretamente não
  pode (automatizar a Aternos viola os termos) — opções: **Dawn oficial** ou
  **migrar uma cópia do mundo para a Falix** (mantém a Aternos como backup).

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

**Java 21 é necessário para correr o Minecraft** (o jogo é um programa
Java) — o launcher deteta e diz-te se falta. O launcher em si não precisa
de nada instalado.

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
- A interface abre no browser (servidor local em `127.0.0.1`), porque é
  assim que o binário único mostra a UI sem dependências.
- Arranque real do jogo confirmado só onde foi testado — diz-nos se
  falhar no teu PC (o log fica em `game.log` na pasta de config).

## CLI

```
ca-launcher                 interface Liquid Glass no browser
ca-launcher --check         diagnóstico JSON
ca-launcher --list-versions versões oficiais Mojang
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

Código em `native/launcher.ts` (+ `native/ui.ts`).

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
