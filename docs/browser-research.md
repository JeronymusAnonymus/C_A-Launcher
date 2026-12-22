# Pesquisa — Minecraft no browser (22 dez 2026)

## Eaglercraft — NÃO usar
Port não oficial que redistribui código/assets do Minecraft compilados para
JS/Wasm. Mojang/Microsoft enviaram DMCA repetidos desde fev 2023 (ex.: rede de
92 repos a 12 abr 2023; mais em 2024–2026). Regra oficial: não redistribuir o
jogo nem alterações. Conclusão: não bundlar, não alojar, não linkar cópias.
Fontes: https://folly.io/articles/eaglercraft-explained ·
https://portedgames.com/minecraft-browser/

## CheerpJ — viável, com montagem completa
- JVM/OpenJDK em WebAssembly; Java 8/11/17/21/25; loader CDN
  `https://cjrtnc.leaningtech.com/5.1/loader.js`; `cheerpjInit({version,wasmGC})`,
  `cheerpjCreateDisplay`, `cheerpjRunJar/cheerpjRunMain`; ficheiros do utilizador
  via `cheerpOSAddStringFile('/str/...', Uint8Array)` após o init.
- **5.1 (21 dez 2026): afirma correr Minecraft 26.2 + RuneLite** de JARs não
  modificados, com natives Wasm novas (LWJGL 3, GLFW, OpenAL, FreeType) no repo
  público `cheerpj-wasm-libs`; OpenGL 3.x → GLES3/WebGL2 via `libgl3.so`
  (parcial); OpenGL 1/2 via `libgl4es.so`. WasmGC em preview (estável só na 6.0/2027).
- Browsercraft (demo deles): 1.2.5, limite 3 min, `client.jar` descarregado dos
  servidores da Mojang no browser do utilizador, sem redistribuição — modelo legal.
- Licença Community grátis: pessoal/educativo/hobby, avaliação técnica,
  indivíduos/empresas de 1 pessoa e OSS não comercial, **com atribuição
  “Built with CheerpJ”**, servido do CDN (self-hosting é pago/enterprise).
  Nota: na tabela Desktop, Community aparece só com Java 8; na tabela
  Application (o nosso caso: publicar software próprio), Community inclui
  Java 8–25. Confirmar antes de uso comercial.
- Limite prático: client.jar sozinho ≠ jogo. Faltam bibliotecas, assets,
  natives Wasm ligadas, args e auth oficial. Performance/memória muito piores
  que nativo; mobile improvável para moderno.
Fontes: https://cheerpj.com/cheerpj-5-1-released/ · https://cheerpj.com/licensing/
· https://cheerpj.com/docs/overview · https://cheerpj.com/docs/guides/filesystem
· https://labs.leaningtech.com/blog/cheerpj-4.0 · https://github.com/leaningtech/browsercraft

## Oficial
Minecraft Classic grátis no browser (classic.minecraft.net, 2009, 32 blocos,
teclado+WebGL); trial Java/Bedrock ~100 min via launcher oficial + conta
Microsoft. Não há Minecraft moderno oficial no browser.
Fonte: https://folly.io/articles/how-to-play-minecraft-for-free

## Alternativas voxel WebGL
Existem clones/sandboxes open-source (ex. MIT) e motores (three.js/noa), mas
copiar um clone “Minecraft-like” arrisca assets/nomes derivados; mais seguro:
demo original mínima própria (feita em `site/assets/voxel.js`, WebGL puro,
offline, sem dependências).

## Implementado (staging, NÃO publicado)
Ver `site/`: index PWA Liquid Glass (conta offline local + skin preview),
`demo.html` voxel original, `browser.html` experiência CheerpJ com JAR do
utilizador + diagnóstico ZIP, manifest + service worker (offline só dos
nossos ficheiros; nunca cacheia JARs/CDN).
Próximo passo real para “Minecraft moderno no browser”: montar classpath
completo a partir do version.json oficial descarregado no browser do
utilizador + natives de `cheerpj-wasm-libs` (verificar licença desse repo
antes de bundlar binários) + assets oficiais — trabalho grande, testar em
desktop Chrome primeiro.
