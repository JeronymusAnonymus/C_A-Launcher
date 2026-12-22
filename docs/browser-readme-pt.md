<!-- Colar no README do C_A-Launcher (secção nova). Não publicar sem o Miguel dizer. -->

## Jogar no browser — o que dá e o que não dá

A web app (`site/`) tem uma secção **Jogar no browser** com três caminhos:

1. **Demo voxel C_A** (`site/demo.html`) — mini sandbox original nosso, em WebGL,
   com código/cores/nomes próprios. Funciona já, offline, em PC/tablet/telemóvel.
   **Não é Minecraft** e não usa código, texturas, sons nem nomes de blocos da Mojang.
2. **O teu .jar no browser** (`site/browser.html`) — experiência com
   [CheerpJ](https://cheerpj.com/licensing/) (licença Community: uso
   pessoal/educativo/hobby e open-source não comercial, com atribuição
   “Built with CheerpJ”, servido do CDN deles). Escolhes JARs obtidos
   legalmente por ti, do teu disco; ficam no teu browser, nunca são enviados
   nem alojados por nós.
3. **Oficial** — botões para minecraft.net, para o Minecraft Classic gratuito
   no browser (classic.minecraft.net, versão de 2009) e para descarregar o
   C_A Launcher nativo.

### Limites honestos

- **Direitos de autor:** não podemos alojar nem redistribuir o cliente, as
  texturas ou os sons do Minecraft — as regras da Mojang dizem para não
  redistribuir o jogo nem alterações dele, e cópias tipo Eaglercraft têm sido
  removidas por DMCA repetidamente desde 2023. Por isso aqui **não há**
  nenhum cliente “pronto a jogar” nosso, nem links para cópias piratas.
- **Um `client.jar` sozinho não chega:** o Minecraft moderno precisa também
  das bibliotecas do `version.json`, dos assets, de argumentos de arranque e
  das bibliotecas nativas (LWJGL/GLFW/OpenAL) em versão WebAssembly. A
  CheerpJ 5.1 (21 dez 2026) demonstrou Minecraft 26.2 no browser com essas
  natives Wasm (`cheerpj-wasm-libs`), mas essa montagem completa **ainda não
  está ligada** na nossa página: o resultado provável hoje é erro de
  classe/nativa em falta (`NoClassDefFoundError`/`UnsatisfiedLinkError`).
  Está rotulado como experimental de propósito.
- **Autenticação:** servidores premium exigem login oficial Microsoft/Mojang.
  A conta offline da web app é só um nome guardado no aparelho. **Nunca**
  metas a tua password Microsoft nesta página.
- **Desempenho:** Java via WebAssembly é mais lento e gasta mais
  memória/bateria do que o jogo nativo; em telemóveis/tablets pode nem
  arrancar. Para jogar a sério, usa o launcher oficial ou o C_A Launcher
  nativo.

Projeto de fã, sem afiliação com a Mojang ou a Microsoft.
