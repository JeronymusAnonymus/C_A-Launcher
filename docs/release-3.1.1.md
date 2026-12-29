# C_A Launcher 3.1.1 — prova Windows / Windows proof

## Português

Tudo da 3.1.0 (redesenho hero/JOGAR grande/Liquid Glass, consola dev
escondida Ctrl+7, pasta `.minecraft` escolhível, PT/EN) mais a prova
no Windows que faltava:

- **Testar neste PC (relatório)** em Definições (ou `--self-test`):
  verifica instalação no PC, Python+Tkinter embutido a arrancar,
  conta/versão/pasta `.minecraft` guardadas e a lógica de auto-update
  (sem rede), e escreve `relatorio-self-test.txt` nos dados do
  Launcher para enviares se algo falhar. Sem passwords nem segredos.
- **Smoke test automático em Windows real** (`tools/windows-smoke.ps1`
  + workflow `windows-proof` em `windows-latest`): compila o `.exe`,
  instala em silêncio num perfil isolado, guarda conta/versão/pasta,
  reinicia, corre o self-test, desinstala e confirma que os dados
  ficam. A Release só publica depois desta prova verde, e o `.exe`
  publicado é exatamente o que foi provado.
- `.exe` Windows com metadados (nome/editor/versão) e SHA-256 em
  `SHA256SUMS.txt`, verificado antes de publicar.
- Continua **sem ser preciso instalar Python** (vai embutido), sem
  HTML, Turbo FPS por defeito, HUD C_A opcional (nunca obrigatório),
  auto-update ao abrir. Login Microsoft só no launcher oficial.

Honesto: a prova em CI Windows (`windows-latest`) não é o PC real de
cada amigo — SmartScreen interativo, antivírus e OneDrive variam.
Binários ainda sem assinatura (SignPath pendente): o SmartScreen pode
avisar — "Mais informações" → "Executar mesmo assim". Só descarrega
da Release oficial.

## English

Everything from 3.1.0 plus Windows proof: **Test on this PC
(report)** in Settings (or `--self-test`) checks the install,
embedded Python+Tkinter, saved account/version/`.minecraft` folder
and auto-update logic (offline mock), writing a `.txt` report to
send if something fails. An automated smoke test on a real Windows
runner (`windows-latest`) installs silently in an isolated profile,
persists account/version/folder across restarts, runs the self-test,
uninstalls and confirms data stays; releases only publish after
that proof passes, shipping the exact proven `.exe`. No Python
install needed (embedded), no HTML, Turbo FPS on by default,
optional C_A HUD, PT default + English. Still unsigned (SignPath
pending), so SmartScreen may warn — "More info" → "Run anyway".
