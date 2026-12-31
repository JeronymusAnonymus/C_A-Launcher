# C_A Launcher 3.1.5

## Português
- **Sem janela de consola Java preta no Windows** (javaw + janela escondida).
- **Reparação automática** quando o jogo morre sem abrir/sem saída:
  verifica SHA1 e re-descarrega perfil, client, bibliotecas e natives
  da versão e do Fabric/Quilt; natives re-extraídos sempre. Não apaga
  mundos, mods nem definições.
- **Java oficial Mojang preferido** em versões até 1.16 (Java 8
  jre-legacy) em vez do Java de sistema.
- **Fallback vanilla honesto**: se o Fabric não arrancar mesmo após
  reparação e auto-resolver, abre vanilla da mesma versão e avisa.
- Consola de dev escondida por defeito (Ctrl+7).

## English
- **No black Java console window on Windows** (javaw + hidden window).
- **Automatic repair** when the game dies without opening/output:
  SHA1-verifies and re-downloads the version and Fabric/Quilt profile,
  client, libraries and natives; natives always re-extracted. Worlds,
  mods and settings are never deleted.
- **Official Mojang Java preferred** up to 1.16 (Java 8 jre-legacy)
  over system Java.
- **Honest vanilla fallback**: if Fabric still will not start after
  repair and auto-resolver, vanilla of the same version opens with a notice.
- Dev console hidden by default (Ctrl+7).
