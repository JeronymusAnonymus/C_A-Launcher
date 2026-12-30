# C_A Launcher 3.1.2 — versões antigas até Alpha / old versions down to Alpha

## Português

- **Separador Versões completo**: todas as versões oficiais Mojang
  agrupadas — recentes, snapshots, antigas (1.0–1.13.1), **Beta (26)**
  e **Alpha (35, até rd-132211)**. Só fontes oficiais Mojang
  (piston-meta/piston-data) com verificação SHA1.
- **Alpha/Beta/antigas = vanilla limpo**: sem Fabric, Turbo, HUD,
  datapacks nem auto-resolver de mods (não existem para essas
  versões) e a interface diz isso. Entrada direta em servidor também
  não existe nessas versões — usa Multijogador dentro do jogo.
- **Java 8 automático**: Alpha/Beta/1.16.5 usam o runtime oficial
  Mojang `jre-legacy` (Java 8), descarregado sozinho com SHA1 se
  faltar. O Java passou a ser sempre a major exata da versão — antes
  um Java moderno do sistema era aceite e partia versões antigas.
  Perfis antigos sem `javaVersion` (ex.: 1.6.4) inferem Java 8.
- **Assets antigos a sério**: pre-1.6 materializa `resources/`
  (map_to_resources), 1.6 materializa `assets/virtual/legacy/`, e o
  argumento `${game_assets}` deixou de ir vazio.
- Provado a arrancar **a1.2.6** e **b1.7.3** até ao ecrã inicial
  (Xvfb, Java 1.8.0_202 Mojang). Limites honestos: sons antigos podem
  faltar (servidores da época mortos; na VM de prova ficou em modo
  silencioso), skins/capas podem não aparecer, multiplayer só em
  servidores da mesma versão, conta offline como no resto do Launcher.
- Continua: app nativa sem HTML, PT por defeito + inglês, Turbo FPS
  por defeito nas versões recentes, HUD opcional, login Microsoft só
  no launcher oficial. Binários sem assinatura (SignPath pendente).

Estado: código 3.1.2 publicado; a Release com binários depende do
workflow de release (prova Windows primeiro). Até lá, o download
público continua a ser a v3.1.0.

## English

- **Complete Versions tab**: every official Mojang version grouped —
  recent, snapshots, old releases (1.0–1.13.1), **Beta (26)** and
  **Alpha (35, down to rd-132211)**. Official Mojang sources only
  (piston-meta/piston-data), SHA1-verified.
- **Alpha/Beta/old = clean vanilla**: no Fabric, Turbo, HUD,
  datapacks or mod auto-resolver (they do not exist for those
  versions), and the UI says so. Direct server join does not exist
  there either — use Multiplayer inside the game.
- **Automatic Java 8**: Alpha/Beta/1.16.5 use Mojang's official
  `jre-legacy` runtime (Java 8), downloaded automatically with SHA1
  when missing. Java is now always the exact major for the version —
  a modern system Java used to be accepted and broke old versions.
  Old profiles without `javaVersion` (e.g. 1.6.4) infer Java 8.
- **Real legacy assets**: pre-1.6 materializes `resources/`
  (map_to_resources), 1.6 materializes `assets/virtual/legacy/`, and
  `${game_assets}` is no longer passed empty.
- Proven launching **a1.2.6** and **b1.7.3** to the title screen
  (Xvfb, Mojang Java 1.8.0_202). Honest limits: old sounds may be
  missing (era servers are dead; silent mode in the proof VM),
  skins/capes may not show, multiplayer only on same-version
  servers, offline account as everywhere in the Launcher.
- Still: native app, no HTML, Portuguese by default + English, Turbo
  FPS by default on recent versions, optional HUD, Microsoft sign-in
  only in the official launcher. Unsigned binaries (SignPath pending).

Status: 3.1.2 code published; the binary Release depends on the
release workflow (Windows proof first). Until then the public
download remains v3.1.0.
