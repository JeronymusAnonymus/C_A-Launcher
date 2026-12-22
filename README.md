# C_A Launcher ⛏️

**O teu launcher de Minecraft — C_A Studios.**

Um companheiro de lançamento simples, rápido e honesto, em Python/Tkinter
(sem dependências), para Windows, macOS e Linux.

## Launcher real (0.3.0)

**JOGAR descarrega e arranca de verdade**: manifesto oficial Mojang
(piston-meta), versão + client.jar + bibliotecas + natives + assets com
verificação SHA1, e arranque Java direto com conta offline (UUID offline
determinístico; singleplayer/LAN/servidores offline). Perfis
Fabric/Forge/NeoForge já instalados são detetados (`inheritsFrom` fundido);
Fabric instala-se aqui via meta.fabricmc.net. CLI:
`--list-versions`, `--install <v>`, `--install-fabric <v>`,
`--launch <v> --offline <nome> [--dry-run]`, `--profiles`, `--ca-mods`,
`--install-ca-mod <id> [--world <mundo>]`.
Conta Microsoft/online: login no launcher oficial (nunca pedimos password,
sem client-id Azure embutido); servidores premium exigem conta que possui o jogo.

**Skin na Home** (preview grande da conta ativa) e **★ Mods exclusivos C_A**:
Cao Atrevido — World Expansion (datapack do Miguel, do GitHub),
C_A Starter Pack e C_A Liquid Glass Resourcepack (incluídos em `ca_mods/`).
Datapack instala em `saves/<mundo>/datapacks`, resourcepack em `resourcepacks/`.

## O que faz

Tema **Liquid Glass por defeito** (desktop e PWA: vidro, aro especular, pilulas; na web blur real, no Tkinter vidro simulado). Interface com barra lateral original C_A Studios: **Início, Versões, Mods,
Definições**, perfil com skin, contas offline múltiplas e botão **JOGAR** sempre visível.

- **Deteta os launchers que já tens instalados** — Minecraft (oficial),
  Lunar Client, Prism Launcher e TLauncher (se existir) — e abre o que
  escolheres com um clique em **JOGAR**.
- **Login Microsoft sempre oficial**: o botão de login abre a página oficial
  do Minecraft; a autenticação acontece dentro do launcher oficial.
  Este programa **nunca pede nem guarda a tua password**.
- **Perfil offline local**: um nome local (predefinição: `Cao_Atrevido`) com
  pré-visualização da skin. Serve para launchers/servidores em modo offline.
- **Versões**: lista as versões instaladas em `.minecraft/versions`
  (com lista conhecida de reserva).
- **RAM**: slider de memória com os argumentos Java gerados (`-Xms/-Xmx`),
  guardados nas definições.
- **Mods**: mostra quantos `.jar` tens e abre a pasta `mods`.
- **Java**: verifica se há Java no PATH e qual a versão.

## O que NÃO faz (honesto)

- **Não contorna login nem propriedade do jogo.** Precisas de possuir
  **Minecraft: Java Edition** na tua conta Microsoft. Servidores online
  (premium) exigem o login oficial — o perfil offline não entra neles.
- Não descarrega o jogo nem versões por ti: usa o launcher oficial/Lunar
  que já tens, que tratam disso legitimamente.

## Web / PWA (telemóvel e tablet) 📱

A pasta `site/` é a versão web responsiva: barra lateral no tablet/PC,
barra de separadores em baixo no telemóvel. Instala como app
(Adicionar ao ecrã principal) e funciona offline depois da primeira
abertura. **Contas offline múltiplas** (nome + skin) guardadas só no
dispositivo. Honesto: o browser não abre programas, por isso o JOGAR web
guarda as escolhas e guia-te para o Minecraft/Lunar que já tens; no PC,
a app desktop abre o launcher por ti.

Para servir localmente: `python3 -m http.server -d site 8000`

## Como correr

Requer Python 3.10+ (Tkinter incluído na maioria das instalações).

```bash
python3 launcher.py          # janela do launcher
python3 launcher.py --check  # diagnóstico JSON (launchers, Java, mods, config)
```

Definições guardadas em:

- Linux: `~/.config/ca-launcher/config.json`
- Windows: `%APPDATA%\C_A-Launcher\config.json`
- macOS: `~/Library/Application Support/C_A-Launcher/config.json`

## Testes

```bash
python3 -m unittest discover -s tests -v
```

## Roadmap

- Perfis múltiplos e instâncias separadas por versão/mods
- Importar definições do launcher oficial
- Ícone e instaladores Windows/macOS/Linux
- Integração com o C_A OS

---

Feito por **Cao_Atrevido / C_A Studios**. Não afiliado à Mojang/Microsoft.
Minecraft é marca da Mojang AB.
