# C_A Launcher 3.1.8

## Português
- **Parse do perfil Fabric corrigido**: `fabric-loader-0.20.1-1.16.5` é
  Minecraft 1.16.5 (0.20.1 é a versão do loader). Antes, botões como
  Instalar Fabric/Otimizar recusavam com «Fabric oficial nao existe
  para 0.20.1». Fabric aceite a partir da 1.14, como deve ser.
- **Mods reativados à mão ficam ativos**: registo de quarentena antiga
  já não volta a desativar mods em todos os lançamentos. Só um crash
  real dessa tentativa desativa (auto-resolver), com aviso visível do
  que foi desativado e porquê; reativar em Mods vence sempre.
- **Pasta única por versão do Minecraft**: vanilla e Fabric da mesma
  versão partilham mods/config (antes cada perfil tinha a sua pasta e
  os mods ativados na lista não eram os lidos no lançamento). Pastas
  antigas são migradas sem apagar nem sobrescrever nada.
- **Java mostrado é o exato da versão**: 1.16.5 mostra Java 8 oficial
  Mojang, não o Java mais novo do sistema.
- **Crash de GPU/Vulkan não é mods**: se a versão pede Vulkan/OpenGL
  mais novo do que a gráfica tem, nenhum mod é desativado e o erro
  sugere uma versão compatível (ex.: 1.16.5).
- **Multiplayer cinzento na 1.16.4/1.16.5 offline explicado** nos
  Servidores: é a verificação de privilégios da Mojang sem token
  Microsoft. Singleplayer, LAN e e4mc funcionam; servidores pedem
  launcher oficial com conta Microsoft ou versão fora da 1.16.4/1.16.5
  num servidor offline da mesma versão. Servidores online-mode exigem
  sempre conta Microsoft oficial — nunca fingimos autenticação.

## English
- **Fabric profile parsing fixed**: `fabric-loader-0.20.1-1.16.5` is
  Minecraft 1.16.5 (0.20.1 is the loader version). Install
  Fabric/Optimize no longer refuse with "no official Fabric for
  0.20.1". Fabric is accepted from 1.14 up, as it should be.
- **Manually re-enabled mods stay enabled**: old quarantine records no
  longer disable mods again on every launch. Only a real crash in
  that attempt disables mods (auto-resolver), with a visible warning
  saying what was disabled and why; re-enabling in Mods always wins.
- **One folder per Minecraft version**: vanilla and Fabric of the same
  version share mods/config (previously each profile had its own
  folder, so mods enabled in the list were not the ones read at
  launch). Old folders are migrated without deleting or overwriting.
- **Java shown is the exact one for the version**: 1.16.5 shows
  official Mojang Java 8, not the newest system Java.
- **GPU/Vulkan crashes are not mods**: if the version needs newer
  Vulkan/OpenGL than the graphics card has, no mod is disabled and
  the error suggests a compatible version (e.g. 1.16.5).
- **Greyed-out Multiplayer on offline 1.16.4/1.16.5 explained** in
  Servers: it is Mojang's privileges check without a Microsoft token.
  Singleplayer, LAN and e4mc work; servers need the official launcher
  with a Microsoft account, or a version other than 1.16.4/1.16.5 on an
  offline-mode server of the same version. Online-mode servers always
  require an official Microsoft account — we never fake authentication.
