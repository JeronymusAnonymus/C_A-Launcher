# C_A Launcher 3.1.0 — notas de lançamento / release notes

## Português

Redesenho do Launcher (pedido do Miguel: *"sem ser só quadrados e
terminais e abas"* — e *"truly useful anyone, not toy"*: útil para
qualquer jogador de Minecraft, não um brinquedo). Continua uma
aplicação nativa normal (janela Tkinter), **sem HTML nem browser**.

- **Ecrã inicial de launcher a sério**: arte hero desenhada na janela
  (mundo pixel + Cao_Atrevido, conta atual, Turbo/HUD), cartão
  **"Pronto a jogar"** com conta, versão e perfil como seletores
  claros e um botão **JOGAR** grande.
- **Novidades, Hub C_A/servidores e atalhos rápidos** em cartões
  Liquid Glass de cantos redondos — Perfis, Mods, Datapacks, Pontos,
  Versões e Definições sem sobrecarga de abas.
- **Barra lateral agrupada** (Jogar / Conteúdo / Sistema) com ícones.
- **Consola de dev escondida por defeito**: já não abre ao carregar
  JOGAR nem aparece na barra lateral. Abre só com **Ctrl+7** (ou o
  interruptor dentro dela, nessa sessão). Atalhos Ctrl+1…9 iguais.
- **Erros sempre visíveis**: faixa vermelha no fundo da janela com a
  mensagem, além da caixa de diálogo — nunca falha em silêncio.
- **Pasta do Minecraft à tua escolha** (Definições → Pasta do
  Minecraft): usa a `.minecraft` que já tens, com os teus mundos,
  versões e mods. Guardar aplica a partir do próximo arranque.
- Tudo o resto continua: contas offline guardadas, versões oficiais
  Mojang + Fabric, Perfis/importar modpacks de outros launchers,
  Modrinth, servidores/Hub, Datapacks, Pontos C_A, Turbo FPS ligado
  por defeito, HUD C_A opcional, auto-update ao abrir, PT (defeito)
  e English. Login Microsoft só no launcher oficial — nunca pedimos
  a password.

Prova: screenshot real da janela em Xvfb (motor de teste), consola
escondida da barra e Ctrl+7 a abrir, faixa de erro visível.
Não provado nesta versão: arranque do jogo num PC real com esta
janela (a lógica de arranque não mudou).

## English

Launcher redesign: a real game-launcher home screen — hero artwork
(pixel world + Cao_Atrevido), a "Ready to play" card with clear
account/version/profile selectors and a big **PLAY** button, news,
C_A Hub/servers and quick shortcuts in rounded Liquid Glass cards,
and a grouped sidebar (Play / Content / System). Still a normal
native app, no HTML/browser. The dev console is now **hidden by
default** (Ctrl+7 only; Ctrl+1…9 unchanged). Errors are always
visible in a red banner — never silent. You can now choose your own
`.minecraft` folder in Settings. Everything else stays: offline
accounts, official Mojang versions + Fabric, profile/modpack import
from other launchers, Modrinth, servers/Hub, Datapacks, C_A Points,
Turbo FPS on by default, optional C_A HUD, auto-update on open,
Portuguese (default) and English. Microsoft login only in the
official launcher — we never ask for your password.
