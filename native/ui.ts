// Embedded Liquid Glass UI for C_A Launcher (original C_A Studios design).
export const UI_HTML = `<!doctype html>
<html lang="pt"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>C_A Launcher</title>
<style>
*{box-sizing:border-box;margin:0;font-family:-apple-system,"Segoe UI",Inter,Roboto,sans-serif}
body{min-height:100vh;color:#f5f7ff;background:
 radial-gradient(900px 600px at 15% -10%,#3b5bdb88,transparent),
 radial-gradient(800px 600px at 110% 10%,#0ca67866,transparent),
 radial-gradient(700px 700px at 50% 120%,#7048e866,transparent),#0b1020}
.glass{background:linear-gradient(160deg,rgba(255,255,255,.16),rgba(255,255,255,.05));
 border:1px solid rgba(255,255,255,.28);border-radius:22px;
 box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.45);
 backdrop-filter:blur(22px) saturate(160%)}
#app{display:flex;gap:16px;padding:16px;max-width:1240px;margin:auto;min-height:100vh}
nav{width:92px;padding:18px 10px;display:flex;flex-direction:column;gap:8px;align-items:stretch}
nav .logo{font-weight:900;font-size:22px;text-align:center;padding:6px 0 14px}
nav button{background:none;border:0;color:#cfd8ff;padding:12px 4px;border-radius:16px;cursor:pointer;font-size:12px}
nav button svg{display:block;margin:0 auto 5px}
nav button.on{background:linear-gradient(160deg,rgba(255,255,255,.28),rgba(255,255,255,.10));color:#fff;
 box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}
main{flex:1;display:flex;flex-direction:column;gap:16px;min-width:0}
header{display:flex;align-items:center;gap:14px;padding:12px 18px}
header img{width:44px;height:44px;border-radius:12px;image-rendering:pixelated;background:#222a}
header .sp{flex:1}
select,input[type=text],input[type=number],input[type=password]{background:rgba(10,14,30,.55);color:#fff;
 border:1px solid rgba(255,255,255,.3);border-radius:12px;padding:9px 12px}
.btn{background:linear-gradient(160deg,rgba(255,255,255,.25),rgba(255,255,255,.08));color:#fff;
 border:1px solid rgba(255,255,255,.35);border-radius:14px;padding:10px 16px;cursor:pointer;font-weight:600}
.btn:hover{filter:brightness(1.15)} .btn:active{transform:scale(.98)}
.hero{display:flex;gap:26px;padding:28px;align-items:center;flex-wrap:wrap}
.hero canvas.skin{height:230px;width:115px;image-rendering:pixelated;filter:drop-shadow(0 18px 24px rgba(0,0,0,.5))}
.hero h1{font-size:40px;letter-spacing:-.5px}
.hero p{opacity:.85;margin:8px 0 16px;max-width:520px;line-height:1.45}
#play{font-size:24px;font-weight:900;letter-spacing:2px;padding:18px 64px;border-radius:20px;color:#06281c;
 background:linear-gradient(160deg,#8ce99a,#2fbf71);border:1px solid #d3f9d8;
 box-shadow:0 14px 34px rgba(47,191,113,.45),inset 0 1px 0 #fff}
#play:active{transform:scale(.97)}
.row{display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
.card{padding:18px}.card h3{margin-bottom:6px}.card p{opacity:.82;font-size:14px;line-height:1.4}
section.page{display:none;flex-direction:column;gap:16px}section.page.on{display:flex}
h2{font-size:24px}.muted{opacity:.75;font-size:14px;line-height:1.5}
.switch{position:relative;width:52px;height:30px;flex:none}
.switch input{opacity:0;width:100%;height:100%;position:absolute;cursor:pointer;z-index:2}
.switch i{position:absolute;inset:0;border-radius:99px;background:#ffffff2b;border:1px solid #ffffff55;transition:.2s}
.switch i:after{content:"";position:absolute;width:24px;height:24px;border-radius:50%;background:#fff;top:2px;left:2px;transition:.2s}
.switch input:checked+i{background:#2fbf71}.switch input:checked+i:after{left:24px}
label.f{display:flex;flex-direction:column;gap:6px;font-size:14px}
input[type=range]{width:280px;accent-color:#2fbf71}
#progress{display:none;padding:14px 18px}
.bar{height:12px;border-radius:99px;background:#ffffff22;overflow:hidden;margin-top:8px}
.bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#4dabf7,#2fbf71);transition:width .3s}
.pill{display:inline-block;padding:3px 10px;border-radius:99px;background:#ffffff22;font-size:12px}
.preset{padding:14px 18px;cursor:pointer;text-align:left;color:#fff}
.preset.on{outline:2px solid #2fbf71;background:linear-gradient(160deg,rgba(47,191,113,.35),rgba(255,255,255,.08))}
@media(max-width:720px){#app{flex-direction:column}nav{width:auto;flex-direction:row;overflow-x:auto}
 nav .logo{display:none}.hero canvas.skin{height:160px;width:80px}}}
</style></head><body>
<div id="app">
<nav class="glass">
 <div class="logo">C_A</div>
 <button data-page="home" class="on"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z"/></svg>Início</button>
 <button data-page="versions"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>Versões</button>
 <button data-page="servers"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><circle cx="7" cy="7.5" r="1" fill="currentColor"/><circle cx="7" cy="16.5" r="1" fill="currentColor"/></svg>Servidores</button>
 <button data-page="mods"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/></svg>Mods</button>
 <button data-page="create"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>Criar</button>
 <button data-page="skins"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>Skins</button>
 <button data-page="settings"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M19.1 4.9l-2.2 2.2M7.1 16.9l-2.2 2.2"/></svg>Definições</button>
</nav>
<main>
<header class="glass">
 <img id="head" alt="">
 <div><b id="accName">—</b><div class="muted" id="accSub">conta offline</div></div>
 <div class="sp"></div>
 <span class="pill" id="javaPill">Java: …</span>
 <button class="btn" onclick="msLogin()">Entrar com Microsoft (oficial)</button>
</header>
<div id="progress" class="glass"><b id="progLabel"></b><div class="bar"><i id="progBar"></i></div>
 <div class="muted" id="progText"></div></div>

<section class="page on" id="page-home">
 <div class="hero glass">
  <canvas class="skin" id="skin" width="160" height="320" data-skin="Cao_Atrevido" aria-label="skin com layers"></canvas>
  <div style="flex:1;min-width:260px">
   <h1>C_A Launcher</h1>
   <p>O teu Minecraft, rápido e bonito — com <b>Otimização FPS</b> num clique:
   Fabric + Sodium, Lithium e mais mods de performance, flags JVM otimizadas
   e definições gráficas afinadas.</p>
   <div class="row" style="margin-bottom:14px">
    <label class="f">Versão<select id="versionSel"></select></label>
    <label class="f">Perfil FPS<select id="presetSel">
     <option value="qualidade">Qualidade</option>
     <option value="equilibrado">Equilibrado</option>
     <option value="fps-maximo">FPS Máximo</option></select></label>
   </div>
   <div class="row">
    <button id="play" onclick="play()">▶ JOGAR</button>
    <button class="btn" onclick="fpsBoost()">⚡ Otimização / FPS Boost</button>
   </div>
   <p class="muted" style="margin-top:12px">Sem promessas de FPS: o ganho depende do teu PC.
   Mods de performance são open-source de terceiros (Modrinth), créditos nos Mods.</p>
  </div>
 </div>
 <h2>Instâncias</h2>
 <div class="grid" id="instances"></div>
 <div class="glass card row">
  <input type="text" id="instName" placeholder="Nome da instância (ex.: FPS 1.21)">
  <button class="btn" onclick="addInstance()">Criar instância</button>
  <span class="muted">Cada instância tem os seus mods e definições.</span>
 </div>
</section>

<section class="page" id="page-versions">
 <h2>Versões</h2>
 <div class="glass card">
  <div class="row">
   <label class="f">Versão oficial Mojang<select id="manifestSel"></select></label>
   <button class="btn" onclick="install(false)">Instalar</button>
   <button class="btn" onclick="install(true)">Instalar + Fabric</button>
   <button class="btn" onclick="fpsBoost()">⚡ Instalar otimizado (FPS Boost)</button>
  </div>
  <p class="muted" style="margin-top:10px">Download direto dos servidores oficiais Mojang
  (piston-meta), com verificação SHA1 de cada ficheiro.</p>
 </div>
 <h2>Instaladas</h2><div class="grid" id="installed"></div>
</section>


<section class="page" id="page-servers">
 <h2>Servidores</h2>
 <div class="grid" id="serverList"></div>
 <div class="glass card">
  <h3>Adicionar servidor</h3>
  <div class="row" style="margin-top:10px">
   <input type="text" id="srvName" placeholder="Nome (ex.: O nosso server)">
   <input type="text" id="srvAddr" placeholder="endereço (ex.: o-meu.aternos.me)" style="flex:1;min-width:220px">
   <button class="btn" onclick="addServer()">Adicionar</button>
  </div>
 </div>
 <div class="glass card" id="aternosPrompt" style="display:none;border-color:#ffd43b"></div>
 <div class="glass card">
  <h3>🌅 Iniciar o servidor da Aternos automaticamente — Dawn oficial</h3>
  <p>Quem inicia o servidor da Aternos sem abrir o painel é o <b>Dawn Launcher</b>,
  o launcher oficial da Aternos. O C_A Launcher <b>não</b> faz login nem clica no painel
  da Aternos (isso viola os termos deles e pode banir a conta/mundo).</p>
  <p style="margin-top:8px"><b>Como ativar (dono do servidor, uma vez):</b></p>
  <p>1. Instala o Dawn oficial e entra com a tua conta Aternos.<br>
  2. Nas opções do servidor no Dawn/Aternos, ativa <b>iniciar automaticamente ao entrar</b>
  e escolhe quem pode fazê-lo (ex.: só whitelist/OPs).<br>
  3. Depois, entrar no servidor pelo Dawn inicia-o sozinho, sem painel.</p>
  <p style="margin-top:8px"><b>No C_A Launcher:</b> “Entrar direto” abre o Minecraft já a ligar
  a esse servidor — mas só entra se ele já estiver online (iniciado pelo Dawn ou pelo painel).
  Conta offline só entra se o servidor aceitar contas offline; servidores premium pedem
  a conta Microsoft no launcher oficial.</p>
  <div class="row" style="margin-top:12px">
   <a class="btn" href="https://dawn.gg/aternos" target="_blank" rel="noopener">🌅 Abrir Dawn oficial ↗</a>
   <a class="btn" href="https://support.aternos.org/en/1053-start-your-server-automatically-with-dawn-launcher" target="_blank" rel="noopener">Guia oficial Dawn ↗</a>
   <a class="btn" href="https://aternos.org/server/" target="_blank" rel="noopener">🌐 Abrir painel oficial da Aternos ↗</a>
  </div>
  <p class="muted" style="margin-top:10px">Estado mostrado pelo protocolo público do Minecraft
  (cache de ~5 min): pode demorar a refletir um arranque/paragem.</p>
 </div>
</section>

<section class="page" id="page-mods">
 <div class="glass card row"><input type="search" id="modSearch" placeholder="🔎 Procurar mods (ex.: hud, sodium, cao)" oninput="filterMods()" style="flex:1"></div>
 <div class="glass card"><h3>★ Cao_Atrevido Ecrã Inicial + HUD — teclas in-game</h3>
 <p>O jogo abre no <b>ecrã inicial C_A</b> (vidro + dourado, perfil/skin, botões normais do jogo). <b>F7</b> = ecrã clássico/C_A · <b>C</b> manter = zoom · <b>V</b> = toggle sprint · <b>F6</b> = mostrar/esconder HUD · HUD mostra FPS, XYZ, direção, bioma, CPS e keystrokes WASD+rato.</p></div>
 <h2>🌍 Alojar mundo singleplayer para todos</h2>
 <div class="glass card"><h3>e4mc oficial — o teu mundo aberto a todos</h3>
 <p>Instala Fabric + <b>e4mc</b> (mod oficial de vgskye, MIT, via Modrinth). Depois: <b>JOGAR → abre o teu mundo → Esc → Abrir para LAN → Iniciar mundo LAN</b> e copia o <b>domínio público</b> que aparece no chat. Amigos entram em <b>Multijogador → Ligação direta</b>, sem mods e sem port-forward.</p>
 <p class="muted">Só funciona enquanto estiveres no mundo. Quem tiver o domínio pode tentar entrar — partilha só com quem queres. Se o mundo tiver outros mods, os amigos precisam dos mesmos.</p>
 <div class="row"><label class="f">Versão Minecraft<select id="hostSel"></select></label>
 <button class="btn" onclick="installHost()">🌍 Instalar alojamento (e4mc)</button></div></div>
 <h2>Mods de performance</h2>
 <div class="grid" id="perfMods"></div>
 <h2>★ Mods exclusivos C_A</h2>
 <div class="grid" id="caMods"></div>
 <div class="glass card row">
  <label class="f">Mundo (para datapacks)<select id="worldSel"></select></label>
 </div>
 <h2>Mods da instância</h2>
 <div class="glass card" id="modList"></div>
</section>


<section class="page" id="page-create">
 <h2>🎨 Criar — capas, packs e tweaks</h2>

 <div class="glass card">
  <h3>🧣 Personalizador de capas (in-game)</h3>
  <p>Desenha a capa (10×16, frente e verso iguais) ou escolhe um preset.
  Ao guardar, instala o mod Cao_Atrevido e a capa aparece <b>no teu jogador
  dentro do jogo</b> (F7/HUD continuam). Outros jogadores só a veem se tiverem
  o mesmo mod e textura — não é uma capa oficial Mojang.</p>
  <div class="row" style="align-items:flex-start;margin-top:12px">
   <canvas id="capeCanvas" width="100" height="160" style="image-rendering:pixelated;border-radius:10px;border:1px solid #ffffff55;cursor:crosshair;background:#222"></canvas>
   <div style="flex:1;min-width:240px">
    <div class="row">
     <label class="f">Cor<input type="color" id="capeColor" value="#2fbf71"></label>
     <button class="btn" onclick="capeFill()">Preencher</button>
     <button class="btn" onclick="capePreset('ouro')">Preset Ouro ★</button>
     <button class="btn" onclick="capePreset('galaxia')">Preset Galáxia</button>
     <button class="btn" onclick="capePreset('fogo')">Preset Fogo</button>
     <button class="btn" onclick="capePreset('cao')">Preset Cao_Atrevido</button>
    </div>
    <p class="muted" style="margin:10px 0" id="capeState">Capa: a verificar…</p>
    <div class="row">
     <button class="btn" onclick="saveCape()">💾 Guardar capa no jogo</button>
     <button class="btn" onclick="removeCape()">Remover capa</button>
    </div>
   </div>
  </div>
 </div>

 <div class="glass card">
  <h3>📦 Criador interativo de Resource Packs e Data Packs</h3>
  <div class="row" style="margin-top:10px">
   <label class="f">Tipo<select id="packKind"><option value="resourcepack">Resource Pack</option>
   <option value="datapack">Data Pack</option></select></label>
   <label class="f">Nome<input type="text" id="packName" placeholder="O Meu Pack"></label>
   <label class="f">Versão MC<select id="packVersion"></select></label>
   <label class="f">Cor do ícone<input type="color" id="packColor" value="#2fbf71"></label>
   <label class="f">Mundo (datapack)<select id="packWorld"></select></label>
  </div>
  <div id="rpFields">
   <div class="row" style="margin-top:10px">
    <label class="f">Botão Jogar<input type="text" id="menuSingle" placeholder="Jogar (C_A)"></label>
    <label class="f">Botão Multijogador<input type="text" id="menuMulti" placeholder="Multijogador"></label>
    <label class="f">Splashes (um por linha)<input type="text" id="packSplash" placeholder="Feito no C_A Launcher!"></label>
   </div>
  </div>
  <div id="dpFields" style="display:none">
   <div class="row" style="margin-top:10px">
    <label class="f">Mensagem de boas-vindas<input type="text" id="packWelcome" placeholder="Bem-vindo!"></label>
    <label class="f">Kit inicial (itens separados por vírgula)<input type="text" id="packKit" placeholder="diamond_sword, bread, torch"></label>
   </div>
   <div class="row" style="margin-top:10px">
    <label class="f">Receita: ingredientes<input type="text" id="recipeIn" placeholder="dirt, stick"></label>
    <label class="f">Receita: resultado<input type="text" id="recipeOut" placeholder="diamond"></label>
    <label class="f">Comandos extra (um por linha, função extra)<input type="text" id="packCmds" placeholder="time set day"></label>
   </div>
   <p class="muted">Funções incluídas: boas-vindas, <code>/function &lt;nome&gt;:coords</code>,
   <code>:kit</code> e <code>:extra</code>. Depois de criar: entra no mundo e faz <code>/reload</code>.</p>
  </div>
  <div class="row" style="margin-top:12px">
   <button class="btn" onclick="createPack()">✨ Criar e instalar pack</button>
   <span class="muted">Resource pack fica ativado automaticamente.</span>
  </div>
 </div>

 <div class="glass card">
  <h3>🍦 Vanilla Tweaks — escolher e fica automático</h3>
  <p>Escolhe os tweaks oficiais do <b>vanillatweaks.net</b> e o Launcher descarrega
  e instala sozinho: resource packs ativados, datapacks no mundo escolhido.</p>
  <div class="row" style="margin-top:10px">
   <label class="f">Tipo<select id="vtType"><option value="datapacks">Data Packs</option>
   <option value="resourcepacks">Resource Packs</option>
   <option value="craftingtweaks">Crafting Tweaks</option></select></label>
   <label class="f">Versão MC<select id="vtVersion"></select></label>
   <label class="f">Mundo<select id="vtWorld"></select></label>
   <button class="btn" onclick="loadVt()">Carregar lista</button>
   <input type="search" id="vtSearch" placeholder="🔎 filtrar tweaks" oninput="filterVt()" style="flex:1">
  </div>
  <div id="vtList" style="max-height:340px;overflow:auto;margin-top:12px"></div>
  <div class="row" style="margin-top:12px">
   <button class="btn" onclick="installVt()">⬇ Instalar tweaks escolhidos</button>
   <span class="muted" id="vtCount"></span>
  </div>
 </div>

 <div class="glass card">
  <h3>🔎 Pesquisar mods — Modrinth e CurseForge</h3>
  <div class="row" style="margin-top:10px">
   <input type="search" id="searchQ" placeholder="ex.: sodium, shaders, minimap" style="flex:1;min-width:200px">
   <label class="f">Fonte<select id="searchSource"><option value="modrinth">Modrinth</option>
   <option value="curseforge">CurseForge</option></select></label>
   <label class="f">Tipo<select id="searchType"><option value="mod">Mods</option>
   <option value="resourcepack">Resource Packs</option><option value="datapack">Data Packs</option>
   <option value="shader">Shaders</option></select></label>
   <label class="f">Versão MC<select id="searchVersion"></select></label>
   <label class="f">Mundo (datapack)<select id="searchWorld"></select></label>
   <button class="btn" onclick="searchMods()">Pesquisar</button>
  </div>
  <p class="muted" style="margin-top:8px" id="cfNote"></p>
  <div class="row" style="margin-top:8px">
   <input type="password" id="cfKey" placeholder="Chave CurseForge (só tua, fica neste aparelho)" style="flex:1;min-width:240px">
   <button class="btn" onclick="saveCfKey()">Guardar chave</button>
   <a class="btn" href="https://console.curseforge.com/" target="_blank" rel="noopener">Obter chave grátis ↗</a>
  </div>
  <div class="grid" id="searchResults" style="margin-top:12px"></div>
 </div>
</section>

<section class="page" id="page-skins">
 <h2>Contas offline &amp; skins</h2>
 <div class="glass card row">
  <input type="text" id="newAcc" maxlength="16" placeholder="Nome offline (ex.: Cao_Atrevido)">
  <button class="btn" onclick="addAccount()">Adicionar conta</button>
 </div>
 <div class="glass card row"><b>Layers da skin (outer layer):</b><label class="row" style="gap:6px"><input type="checkbox" data-layer="hat" onchange="setSkinLayer('hat',this.checked)"> Chapéu</label><label class="row" style="gap:6px"><input type="checkbox" data-layer="jacket" onchange="setSkinLayer('jacket',this.checked)"> Casaco</label><label class="row" style="gap:6px"><input type="checkbox" data-layer="sleeves" onchange="setSkinLayer('sleeves',this.checked)"> Mangas</label><label class="row" style="gap:6px"><input type="checkbox" data-layer="pants" onchange="setSkinLayer('pants',this.checked)"> Calças</label></div>
 <div class="grid" id="accounts"></div>
 <p class="muted">A skin mostrada é a skin pública desse nome (serviço Minotar).
 Contas offline servem para singleplayer, LAN e servidores offline.
 Servidores premium exigem a tua conta Microsoft no launcher oficial.</p>
</section>

<section class="page" id="page-settings">
 <h2>Definições</h2>
 <div class="glass card" style="display:flex;flex-direction:column;gap:16px">
  <label class="row"><b>⚡ Otimização por defeito em todos os perfis</b>
   <label class="switch"><input type="checkbox" id="optimizeDefault" onchange="setOptimize(this.checked)"><i></i></label></label>
  <p class="muted">Ao jogar, instala Fabric + mods de performance (Sodium, Lithium, FerriteCore,
  EntityCulling, ImmediatelyFast, ModernFix, Krypton, Noisium, Dynamic FPS, MoreCulling,
  BadOptimizations, FastQuit — autores nos Mods/README, via Modrinth) e options otimizadas.
  Objetivo: diferença de FPS enorme face ao vanilla. <b>Sem garantia de FPS</b> — depende do PC.
  Desliga aqui se preferires vanilla puro.</p>
  <div><b>Perfil FPS</b><div class="row" id="presets" style="margin-top:10px"></div>
   <p class="muted" style="margin-top:8px">Aplicado antes de jogar (options.txt com backup automático).
   <button class="btn" onclick="restoreOptions()">Restaurar options.txt original</button></p></div>
  <label class="f">RAM: <span id="ramLabel"></span>
   <input type="range" id="ram" min="1024" max="16384" step="512">
   <span class="muted" id="ramHint"></span></label>
  <div class="row">
   <label class="f">Largura<input type="number" id="width"></label>
   <label class="f">Altura<input type="number" id="height"></label>
   <label class="f">Preset JVM<select id="jvmPreset">
    <option value="off">Desligado</option><option value="balanced">Equilibrado</option>
    <option value="performance">Performance (G1GC afinado)</option></select></label>
  </div>
  <div class="glass card row"><b>Efeitos de festividades:</b> <span id="festa-badge"></span>
 <select id="festas-select"><option value="auto">Automático (pela data)</option><option value="off">Desligado</option>
 <option value="natal">Natal ❄</option><option value="anonovo">Ano Novo 🎆</option><option value="namorados">Namorados ♥</option>
 <option value="pascoa">Páscoa 🥚</option><option value="saojoao">Santos Populares 🎈</option><option value="verao">Verão ☀</option>
 <option value="outono">Outono 🍂</option><option value="halloween">Halloween 🎃</option><option value="carnaval">Carnaval 🎉</option>
 <option value="primavera">Primavera 🌸</option></select></div>
  <label class="f">Caminho do Java (vazio = automático)<input type="text" id="javaPath" placeholder="C:\\Program Files\\Java\\jdk-21\\bin\\java.exe"></label>
  <label class="f">Pasta do jogo<input type="text" id="gameDir"></label>
  <label class="f">Argumentos JVM extra<input type="text" id="jvmArgs" placeholder="-XX:+UseG1GC …"></label>
  <div class="row"><button class="btn" onclick="saveSettings()">Guardar definições</button>
  <span class="muted" id="javaInfo"></span></div>
 </div>
</section>
<p class="muted" style="text-align:center">C_A Launcher · C_A Studios · Não afiliado à Mojang/Microsoft.
 Minecraft é marca da Mojang AB. Java é necessário para correr o jogo.</p>
</main></div>
<script>
let S=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,body){const r=await fetch(path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});const j=await r.json();if(!r.ok){const e=new Error(j.error||r.status);e.code=j.code;e.actionUrl=j.actionUrl;throw e}return j}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
 document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));
 document.querySelectorAll('section.page').forEach(p=>p.classList.toggle('on',p.id==='page-'+b.dataset.page))});

// ---- Skin layers (outer layer / overlay) ----
// Renders the front of a 64x64 (or legacy 64x32) Minecraft skin on a
// canvas: base layer + outer layer (hat, jacket, sleeves, pants),
// each toggleable. Texture from Minotar /skin/<name> (CORS *).
const SKIN_PARTS=[
 // [sx,sy,w,h,dx,dy,layer]
 [8,8,8,8,4,0,'base'],[20,20,8,12,4,8,'base'],[44,20,4,12,0,8,'base'],
 [36,52,4,12,12,8,'base'],[4,20,4,12,4,20,'base'],[20,52,4,12,8,20,'base'],
 [40,8,8,8,4,0,'hat'],[20,36,8,12,4,8,'jacket'],[44,36,4,12,0,8,'sleeves'],
 [52,52,4,12,12,8,'sleeves'],[4,36,4,12,4,20,'pants'],[4,52,4,12,8,20,'pants']];
function skinLayers(){try{return Object.assign({hat:true,jacket:true,sleeves:true,pants:true},
 JSON.parse(localStorage.getItem('cao-skin-layers')||'{}'))}catch(e){return{hat:true,jacket:true,sleeves:true,pants:true}}}
function setSkinLayer(k,v){const l=skinLayers();l[k]=!!v;
 try{localStorage.setItem('cao-skin-layers',JSON.stringify(l))}catch(e){}
 document.querySelectorAll('canvas[data-skin]').forEach(c=>drawSkin(c,c.dataset.skin))}
function drawSkin(canvas,name){
 const scale=canvas.width/16,ctx=canvas.getContext('2d');
 ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,canvas.width,canvas.height);
 const img=new Image();img.crossOrigin='anonymous';
 img.onload=()=>{const legacy=img.height<=32,layers=skinLayers();
  for(const[sx,sy,w,h,dx,dy,layer]of SKIN_PARTS){
   if(layer!=='base'&&!layers[layer])continue;
   if(legacy&&sy>=32)continue;
   const grow=layer==='base'?0:scale*0.28; // outer layer sits proud
   ctx.drawImage(img,sx,sy,w,h,dx*scale-grow,dy*scale-grow,w*scale+2*grow,h*scale+2*grow);}
  if(legacy){ // mirror right limbs to the left
   ctx.save();ctx.translate(canvas.width,0);ctx.scale(-1,1);
   ctx.drawImage(img,44,20,4,12,0,8*scale,4*scale,12*scale);
   ctx.drawImage(img,4,20,4,12,4*scale,20*scale,4*scale,12*scale);ctx.restore();}
 };
 img.src='https://minotar.net/skin/'+encodeURIComponent(name||'MHF_Steve');}

function skinUrls(name){return{head:'https://minotar.net/helm/'+encodeURIComponent(name)+'/64.png',
 body:'https://minotar.net/armor/body/'+encodeURIComponent(name)+'/100.png'}}
async function load(){
 S=await api('/api/state');const c=S.config;
 $('accName').textContent=c.activeAccount;
 $('head').src=skinUrls(c.activeAccount).head;$('skin').dataset.skin=c.activeAccount;drawSkin($('skin'),c.activeAccount);document.querySelectorAll('[data-layer]').forEach(t=>t.checked=skinLayers()[t.dataset.layer]);
 $('javaPill').textContent=S.java?('Java '+S.java.version):'Java não encontrado ⚠';
 $('javaInfo').textContent=S.java?('Java '+S.java.version+' · '+S.java.path):'Instala Java 21 (Temurin) para jogar.';
 const vs=S.profiles.map(p=>p.id);
 $('versionSel').innerHTML=vs.map(v=>'<option '+(v===c.selectedVersion?'selected':'')+'>'+esc(v)+'</option>').join('')
   ||'<option value="">— instala uma versão —</option>';
 $('presetSel').value=c.fpsPreset;
 $('installed').innerHTML=S.profiles.map(p=>'<div class="glass card"><h3>'+esc(p.id)+'</h3><p>'+
   esc(p.type)+(p.inheritsFrom?' · baseado em '+esc(p.inheritsFrom):'')+'</p>'+
   '<button class="btn" onclick="pick(\\''+esc(p.id)+'\\')">Usar esta</button></div>').join('')
   ||'<p class="muted">Nenhuma versão instalada ainda.</p>';
 $('instances').innerHTML=S.instances.map(i=>'<div class="glass card"><h3>'+esc(i.name)+'</h3><p>'+esc(i.version||'sem versão')+'</p>'+
   '<button class="btn" onclick="pickInstance(\\''+esc(i.name)+'\\')">'+(c.activeInstance===i.name?'Ativa ✓':'Ativar')+'</button></div>').join('')
   ||'<p class="muted">Sem instâncias — usas a pasta principal do jogo.</p>';
 $('perfMods').innerHTML=S.perfMods.map(m=>'<div class="glass card"><h3>'+esc(m.name)+'</h3><p>'+esc(m.what)+
   '</p><p class="muted">por '+esc(m.author)+' · via Modrinth</p></div>').join('');
 $('caMods').innerHTML=S.caMods.map(m=>'<div class="glass card"><h3>'+esc(m.name)+'</h3><p>'+esc(m.description)+
   '</p><button class="btn" onclick="installCa(\\''+m.id+'\\')">Instalar</button></div>').join('');
 $('worldSel').innerHTML=S.worlds.map(w=>'<option>'+esc(w)+'</option>').join('')||'<option value="">(sem mundos)</option>';
 $('modList').innerHTML=S.mods.length?S.mods.map(m=>'<div class="row" style="justify-content:space-between;padding:8px 0">'+
   '<span>'+esc(m.name)+'</span><label class="switch"><input type="checkbox" '+(m.enabled?'checked':'')+
   ' onchange="toggleMod(\\''+esc(m.file)+'\\')"><i></i></label></div>').join('')
   :'<p class="muted">Sem mods nesta instância. Usa ⚡ FPS Boost para instalar os de performance.</p>';
 $('accounts').innerHTML=c.accounts.map(a=>'<div class="glass card" style="text-align:center">'+
   '<canvas width="80" height="160" data-skin="'+esc(a.name)+'" style="height:150px;image-rendering:pixelated"></canvas><h3>'+esc(a.name)+'</h3>'+
   '<button class="btn" onclick="pickAccount(\\''+esc(a.name)+'\\')">'+(a.name===c.activeAccount?'Ativa ✓':'Usar')+'</button></div>').join('');
 $('serverList').innerHTML=(c.servers||[]).map((sv,i)=>'<div class="glass card"><h3>'+esc(sv.name)+'</h3>'+
   '<p class="muted">'+esc(sv.address)+'</p><p id="srvStatus'+i+'" style="margin:8px 0">A verificar estado…</p>'+
   '<div class="row"><button class="btn" onclick="joinServer(\''+esc(sv.address)+'\')">▶ Entrar direto</button>'+
   '<button class="btn" onclick="refreshServer('+i+',\''+esc(sv.address)+'\')">↻ Estado</button>'+
   '<button class="btn" onclick="copyAddr(\''+esc(sv.address)+'\')">Copiar endereço</button></div>'+
   (sv.address.endsWith('.aternos.me')?'<p style="margin-top:10px">❓ <b>Posso iniciar?</b> Diretamente não — automatizar a Aternos viola os termos. '+
    '<button class="btn" onclick="showAternosPrompt(\''+esc(sv.address)+'\')">Ver opções (Dawn / painel oficial)</button></p>':'')+
   '</div>').join('')
   ||'<p class="muted">Sem servidores guardados.</p>';
 (c.servers||[]).forEach((sv,i)=>refreshServer(i,sv.address));
 $('presets').innerHTML=Object.entries(S.presets).map(([k,p])=>'<button class="glass preset '+(c.fpsPreset===k?'on':'')+
   '" onclick="setPreset(\\''+k+'\\')"><b>'+esc(p.label)+'</b><br><span class="muted">render '+
   p.options.renderDistance+' · '+(p.options.enableVsync?'vsync on':'vsync off')+'</span></button>').join('');
 $('optimizeDefault').checked=c.optimizeByDefault!==false;
 $('capeState').textContent='Capa: '+(S.cape&&S.cape.enabled?'ativa in-game ✓':'nenhuma guardada')+' · '+(S.cape?S.cape.note:'');
 $('cfNote').textContent=S.curseForge?(S.curseForge.hasKey?'CurseForge: chave guardada neste aparelho ✓':S.curseForge.note):'';
 ['packWorld','vtWorld','searchWorld'].forEach(id=>{$(id).innerHTML=S.worlds.map(w=>'<option>'+esc(w)+'</option>').join('')||'<option value="">(sem mundos)</option>'});
 $('ram').value=c.ramMb;$('ramLabel').textContent=(c.ramMb/1024)+' GB';
 $('ramHint').textContent='Sugerido para este PC: '+(S.suggestedRamMb/1024)+' GB';
 $('width').value=c.width;$('height').value=c.height;$('jvmPreset').value=c.performance;
 $('javaPath').value=c.javaPath;$('gameDir').value=c.gameDir;$('jvmArgs').value=c.jvmArgs;
 document.querySelectorAll('#accounts canvas[data-skin]').forEach(c=>drawSkin(c,c.dataset.skin));
 pollJob();
}
async function loadManifest(){try{const m=await api('/api/versions');
 ['packVersion','vtVersion','searchVersion'].forEach(id=>{$(id).innerHTML=m.versions.filter(v=>v.type==='release').slice(0,60).map(v=>'<option>'+esc(v.id)+'</option>').join('')});
 $('hostSel').innerHTML=m.versions.filter(v=>v.type==='release').slice(0,60).map(v=>'<option>'+esc(v.id)+'</option>').join('');
  $('manifestSel').innerHTML=m.versions.filter(v=>v.type==='release').slice(0,60)
  .map(v=>'<option>'+esc(v.id)+'</option>').join('')}catch(e){}}
function pollJob(){const j=S&&S.job;if(!j)return;
 const show=j.running||j.error;$('progress').style.display=show?'block':'none';
 $('progLabel').textContent=j.error?('Erro: '+j.error):j.label;
 $('progBar').style.width=(j.total?Math.round(100*j.done/j.total):0)+'%';
 $('progText').textContent=j.total?(j.done+' / '+j.total+' ficheiros'):'';
 if(j.running)setTimeout(async()=>{S=await api('/api/state');pollJob();if(!S.job.running)load()},700)}
async function act(fn){try{await fn();await load()}catch(e){alert(e.message);await load()}}
function pick(v){act(async()=>{await api('/api/config',{selectedVersion:v})})}
function pickInstance(n){act(async()=>{await api('/api/config',{activeInstance:S.config.activeInstance===n?'':n})})}
function pickAccount(n){act(async()=>{await api('/api/config',{activeAccount:n})})}
function setPreset(p){act(async()=>{await api('/api/config',{fpsPreset:p})})}
function addAccount(){const n=$('newAcc').value.trim();if(!n)return;
 act(async()=>{await api('/api/accounts',{name:n})})}
function addInstance(){const n=$('instName').value.trim();if(!n)return;
 act(async()=>{await api('/api/instances',{name:n,version:$('versionSel').value})})}
function install(fabric){const v=$('manifestSel').value;if(!v)return;
 act(async()=>{await api(fabric?'/api/install-fabric':'/api/install',{version:v})})}
function fpsBoost(){const v=($('manifestSel').value)||'';
 act(async()=>{const r=await api('/api/fps-boost',{version:v,preset:$('presetSel').value});
  alert('Otimização pronta: '+r.results.filter(x=>x.ok).length+'/'+r.results.length+' mods instalados.')})}
function play(){const v=$('versionSel').value;if(!v){alert('Instala primeiro uma versão (separador Versões).');return}
 act(async()=>{await api('/api/config',{selectedVersion:v,fpsPreset:$('presetSel').value});
  await api('/api/launch',{version:v});alert('A arrancar o Minecraft… 🎮')})}
function installHost(){const v=($('hostSel').value)||'';
 act(async()=>{const r=await api('/api/host-mod',{version:v});
  alert('Alojamento pronto ('+r.file+').\n'+r.steps.join('\n'))})}
function filterMods(){const q=($('modSearch').value||'').toLowerCase();
 document.querySelectorAll('#perfMods .card,#caMods .card,#modList .row').forEach(el=>{
  el.style.display=el.textContent.toLowerCase().includes(q)?'':'none'})}
function toggleMod(f){act(async()=>{await api('/api/mods/toggle',{file:f})})}
function installCa(id){act(async()=>{const r=await api('/api/ca-mods/install',{id,world:$('worldSel').value});
 alert('Instalado em '+r.path)})}
function restoreOptions(){act(async()=>{const r=await api('/api/options/restore',{});
 alert(r.restored?'options.txt original restaurado.':'Sem backup para restaurar.')})}
async function refreshServer(i,addr){const el=$('srvStatus'+i);if(!el)return;
 try{const st=await api('/api/server-status?address='+encodeURIComponent(addr));
  el.innerHTML=st.online?('🟢 <b>Online</b>'+(st.playersOnline!=null?(' · '+st.playersOnline+'/'+st.playersMax+' jogadores'):'')+
   (st.version?(' · '+esc(st.version)):'')+(st.motd?('<br><span class="muted">'+esc(st.motd)+'</span>'):'')+
   (st.playerNames&&st.playerNames.length?('<br><span class="muted">👥 '+esc(st.playerNames.join(', '))+'</span>'):''))
   :('🔴 <b>Offline / a arrancar</b><br><span class="muted">'+esc(st.note)+'</span>');
 }catch(e){el.textContent='⚠ Estado indisponível: '+e.message}}
function addServer(){const a=$('srvAddr').value.trim();if(!a)return;
 act(async()=>{const r=await api('/api/servers',{name:$('srvName').value.trim(),address:a});
  if(r.aternosPrompt)showAternosPrompt(r.aternosPrompt.address,r.aternosPrompt)})}
function showAternosPrompt(addr,prompt){
 const p=prompt||(S.aternosPrompts||[]).find(x=>x.address===addr);
 const el=$('aternosPrompt');if(!p||!el)return;
 el.style.display='block';
 el.innerHTML='<h3>❓ '+esc(p.question)+'</h3><p style="margin:8px 0">'+esc(p.explanation)+'</p>'+
  '<div class="row">'+p.options.map(o=>(o.id==='dawn'||o.id==='aternos')
   ?'<a class="btn" href="'+esc(o.url)+'" target="_blank" rel="noopener">'+esc(o.label)+' ↗</a>'
   :'<button class="btn" onclick="document.getElementById(\'aternosPrompt\').style.display=\'none\'">'+esc(o.label)+'</button>').join('')+'</div>';
 el.scrollIntoView({behavior:'smooth'});}
function copyAddr(a){if(navigator.clipboard)navigator.clipboard.writeText(a);alert('Endereço copiado: '+a)}
function joinServer(addr){const v=$('versionSel').value;
 if(!v){alert('Instala primeiro uma versão (separador Versões).');return}
 act(async()=>{await api('/api/config',{selectedVersion:v,fpsPreset:$('presetSel').value});
  await api('/api/launch',{version:v,server:addr});
  alert('A arrancar o Minecraft e a entrar em '+addr+' 🎮\nSe o servidor estiver offline, inicia-o primeiro no Dawn oficial.')})}
function msLogin(){window.open('https://www.minecraft.net/pt-pt/login','_blank');
 alert('O login Microsoft faz-se apenas no launcher oficial. Este launcher nunca pede a tua password.')}
function saveSettings(){act(async()=>{await api('/api/config',{ramMb:+$('ram').value,
 width:+$('width').value,height:+$('height').value,performance:$('jvmPreset').value,
 javaPath:$('javaPath').value,gameDir:$('gameDir').value,jvmArgs:$('jvmArgs').value})})}
$('ram').oninput=e=>$('ramLabel').textContent=(e.target.value/1024)+' GB';

// ---- Criar: capas / packs / Vanilla Tweaks / pesquisa ----
function setOptimize(v){act(async()=>{await api('/api/config',{optimizeByDefault:!!v})})}
const capePx=Array.from({length:16},()=>Array(10).fill('#2fbf71'));
function drawCape(){const c=$('capeCanvas'),x=c.getContext('2d');
 for(let j=0;j<16;j++)for(let i=0;i<10;i++){x.fillStyle=capePx[j][i];x.fillRect(i*10,j*10,10,10)}
 x.strokeStyle='rgba(255,255,255,.25)';for(let i=0;i<=10;i++){x.beginPath();x.moveTo(i*10,0);x.lineTo(i*10,160);x.stroke()}
 for(let j=0;j<=16;j++){x.beginPath();x.moveTo(0,j*10);x.lineTo(100,j*10);x.stroke()}}
function capeFill(){const col=$('capeColor').value;
 for(let j=0;j<16;j++)for(let i=0;i<10;i++)capePx[j][i]=col;drawCape()}
function capePreset(name){
 const P={ouro:['#b8860b','#ffd166'],galaxia:['#1b1035','#7b2ff7'],fogo:['#7f1d1d','#ff7847'],cao:['#14532d','#ffd166']}[name];
 for(let j=0;j<16;j++)for(let i=0;i<10;i++){
  capePx[j][i]=(Math.abs(i-4.5)+Math.abs(j-7)<3.2||j===0||j===15)?P[1]:P[0];}
 drawCape()}
document.addEventListener('DOMContentLoaded',()=>{const c=$('capeCanvas');if(!c)return;capePreset('cao');
 let down=false;const paint=e=>{const r=c.getBoundingClientRect();
  const i=Math.floor((e.clientX-r.left)/r.width*10),j=Math.floor((e.clientY-r.top)/r.height*16);
  if(i>=0&&i<10&&j>=0&&j<16){capePx[j][i]=$('capeColor').value;drawCape()}};
 c.onpointerdown=e=>{down=true;paint(e)};c.onpointermove=e=>{if(down)paint(e)};
 addEventListener('pointerup',()=>down=false);
 $('packKind').onchange=()=>{const dp=$('packKind').value==='datapack';
  $('dpFields').style.display=dp?'block':'none';$('rpFields').style.display=dp?'none':'block'};});
function capePngBase64(){const c=document.createElement('canvas');c.width=64;c.height=32;
 const x=c.getContext('2d');x.fillStyle='#00000000';
 // layout capa 64x32: frente (1,1,10x16), verso (11,1), lados/topos sólidos
 const solid=capePx[0][0];x.fillStyle=solid;x.fillRect(0,0,22,17);
 for(let j=0;j<16;j++)for(let i=0;i<10;i++){x.fillStyle=capePx[j][i];
  x.fillRect(1+i,1+j,1,1);x.fillRect(11+i,1+j,1,1);}
 return c.toDataURL('image/png')}
function saveCape(){act(async()=>{const r=await api('/api/cape/save',{png:capePngBase64()});
 alert('Capa guardada! 🧣\n'+r.path+'\nJoga com Fabric (otimização instala) e vê a capa no teu jogador.')})}
function removeCape(){act(async()=>{await api('/api/cape/remove',{});alert('Capa removida.')})}
function createPack(){const kind=$('packKind').value;
 act(async()=>{const r=await api('/api/packs/create',{kind,name:$('packName').value,
  mcVersion:$('packVersion').value,color:$('packColor').value,world:$('packWorld').value,
  menu:{singleplayer:$('menuSingle').value,multiplayer:$('menuMulti').value},
  splashes:$('packSplash').value.split('\n'),welcome:$('packWelcome').value,
  kit:$('packKit').value.split(',').map(x=>x.trim()).filter(Boolean),
  recipe:$('recipeOut').value?{ingredients:$('recipeIn').value.split(',').map(x=>x.trim()).filter(Boolean),
   result:$('recipeOut').value.trim()}:undefined,
  commands:$('packCmds').value.split('\n')});
  alert('Pack criado e instalado ✨\n'+r.path+'\n'+r.enabled)})}
let VT=null;
async function loadVt(){try{VT=await api('/api/vt/categories?type='+$('vtType').value+
 '&version='+encodeURIComponent($('vtVersion').value||'1.21.4'));
 $('vtList').innerHTML=VT.categories.map(cat=>'<h4 style="margin:12px 0 6px">'+esc(cat.category)+'</h4>'+
  cat.packs.map(p=>'<label class="row vt-item" style="gap:8px;padding:4px 0;align-items:flex-start">'+
   '<input type="checkbox" class="vt-check" data-cat="'+esc(p.category)+'" data-name="'+esc(p.name)+'" onchange="vtCount()">'+
   '<span><b>'+esc(p.display)+'</b> <span class="muted">'+esc(p.description)+'</span></span></label>').join('')).join('');
 vtCount();}catch(e){alert(e.message)}}
function vtCount(){const n=document.querySelectorAll('.vt-check:checked').length;
 $('vtCount').textContent=n?n+' tweak(s) escolhidos':''}
function filterVt(){const q=($('vtSearch').value||'').toLowerCase();
 document.querySelectorAll('.vt-item').forEach(el=>el.style.display=el.textContent.toLowerCase().includes(q)?'':'none')}
function installVt(){const packs={};document.querySelectorAll('.vt-check:checked').forEach(c=>{
  (packs[c.dataset.cat]=packs[c.dataset.cat]||[]).push(c.dataset.name)});
 act(async()=>{const r=await api('/api/vt/install',{type:$('vtType').value,
  version:$('vtVersion').value,packs,world:$('vtWorld').value});
  alert('Vanilla Tweaks instalado 🍦 '+r.count+' tweak(s), '+r.files.length+' ficheiro(s).\n'+r.note)})}
async function searchMods(){const src=$('searchSource').value,q=$('searchQ').value;
 try{const r=src==='modrinth'
  ?await api('/api/modrinth/search?q='+encodeURIComponent(q)+'&type='+$('searchType').value+
    '&version='+encodeURIComponent($('searchVersion').value||''))
  :await api('/api/curseforge/search?q='+encodeURIComponent(q)+
    '&version='+encodeURIComponent($('searchVersion').value||''));
  if(r.needsKey){$('searchResults').innerHTML='<div class="glass card"><h3>CurseForge precisa da tua chave</h3><p>'+
   esc(r.note)+'</p><div class="row"><a class="btn" href="'+esc(r.consoleUrl)+'" target="_blank" rel="noopener">Obter chave grátis ↗</a>'+
   '<a class="btn" href="'+esc(r.websiteSearch)+'" target="_blank" rel="noopener">Pesquisar no site oficial ↗</a></div></div>';return}
  $('searchResults').innerHTML=r.hits.map(h=>'<div class="glass card">'+
   (h.icon?'<img src="'+esc(h.icon)+'" style="width:48px;height:48px;border-radius:10px">':'')+
   '<h3>'+esc(h.title)+'</h3><p>'+esc(h.description)+'</p><p class="muted">⬇ '+
   Number(h.downloads).toLocaleString('pt-PT')+' downloads</p><div class="row">'+
   '<button class="btn" onclick="installSearch(\''+src+'\',\''+esc(h.slug)+'\','+(h.id||0)+')">⬇ Instalar</button>'+
   '<a class="btn" href="'+esc(h.url)+'" target="_blank" rel="noopener">Página ↗</a></div></div>').join('')
   ||'<p class="muted">Sem resultados.</p>';
 }catch(e){alert(e.message)}}
function installSearch(src,slug,id){act(async()=>{
 const r=src==='modrinth'
  ?await api('/api/modrinth/install',{slug,type:$('searchType').value,
    version:$('searchVersion').value,world:$('searchWorld').value})
  :await api('/api/curseforge/install',{id,version:$('searchVersion').value});
 alert('Instalado ⬇ '+r.file+'\n'+r.path)})}
function saveCfKey(){const k=$('cfKey').value.trim();if(!k)return;
 act(async()=>{await api('/api/curseforge/key',{key:k});$('cfKey').value='';
  alert('Chave guardada só neste aparelho 🔐')})}

load().then(loadManifest);
</script><script>
// Efeitos de festividades do C_A Launcher — canvas, sem dependências.
// Automático pela data; desligável ou forçável em Definições/página.
// localStorage 'ca-festas': 'auto' (predefinição) | 'off' | nome do tema.
(function(){
"use strict";
function easter(y){var a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,
 f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,
 i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),
 mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;return new Date(y,mo-1,da);}
function themeFor(d){var m=d.getMonth()+1,day=d.getDate(),md=m*100+day;
 if(md>=1231||md<=101)return'anonovo';
 if(md>=1220||md<=106)return'natal';
 if(m===12)return'natal';
 if(md>=210&&md<=216)return'namorados';
 var e=easter(d.getFullYear()),diff=(d-e)/864e5;
 if(diff>=-7&&diff<=1)return'pascoa';
 if(md>=610&&md<=630)return'saojoao';
 if(m>=6&&m<=8)return'verao';
 if(md>=1024&&md<=1102)return'halloween';
 if(m>=9&&m<=11)return'outono';
 if(m===2||m===3)return'carnaval';
 if(m===4||m===5)return'primavera';
 return'verao';}
var GLYPH={natal:['❄','❅','✦'],anonovo:['✦','🎆'],namorados:['♥','💗'],
 pascoa:['🥚','🌸'],saojoao:['🎈','🔥'],verao:['☀','🫧'],halloween:['🎃','🦇'],
 outono:['🍂','🍁'],carnaval:['🎉','✦'],primavera:['🌸','🌷']};
var LABEL={natal:'Natal 🎄 neve a cair',anonovo:'Ano Novo 🎆 fogo de artifício',
 namorados:'Dia dos Namorados 💗 corações',pascoa:'Páscoa 🥚 ovos e flores',
 saojoao:'Santos Populares 🎈 balões',verao:'Verão ☀ sol e bolhas',
 halloween:'Halloween 🎃 abóboras',outono:'Outono 🍂 folhas',
 carnaval:'Carnaval 🎉 confetes',primavera:'Primavera 🌸 flores'};
var cv,ctx,parts=[],raf=null,cur=null;
function pref(){try{return localStorage.getItem('ca-festas')||'auto'}catch(e){return'auto'}}
function active(){var p=pref();if(p==='off')return null;
 return GLYPH[p]?p:themeFor(new Date());}
function spawn(){var t=cur;if(!t)return;
 if(t==='anonovo'){var x=Math.random()*cv.width,y=cv.height*(.15+Math.random()*.35),
  hue=Math.random()*360;for(var i=0;i<36;i++){var a=Math.random()*6.283,s=1+Math.random()*3.2;
  parts.push({x:x,y:y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,g:.03,life:70,c:'hsl('+hue+',95%,65%)',r:2.2});}return;}
 var up=(t==='namorados'||t==='saojoao'||t==='verao');
 parts.push({x:Math.random()*cv.width,y:up?cv.height+30:-30,
  vx:(Math.random()-.5)*.7,vy:(up?-1:1)*(.5+Math.random()*1.1),
  g:0,life:1e9,glyph:GLYPH[t][Math.floor(Math.random()*GLYPH[t].length)],
  s:14+Math.random()*20,ph:Math.random()*6.28});}
function tick(){ctx.clearRect(0,0,cv.width,cv.height);
 if(cur==='anonovo'&&Math.random()<.05)spawn();
 else if(cur&&parts.length<90&&Math.random()<.35)spawn();
 parts=parts.filter(function(p){p.x+=p.vx+(p.glyph?Math.sin(p.ph+=.02)*.6:0);
  p.y+=p.vy;p.vy+=p.g;p.life--;
  if(p.glyph){ctx.font=p.s+'px serif';ctx.globalAlpha=.9;ctx.fillText(p.glyph,p.x,p.y);}
  else{ctx.globalAlpha=Math.max(p.life/70,0);ctx.fillStyle=p.c;
   ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,6.283);ctx.fill();}
  return p.life>0&&p.y>-60&&p.y<cv.height+60;});
 ctx.globalAlpha=1;raf=requestAnimationFrame(tick);}
function start(){cur=active();parts=[];
 var badge=document.getElementById('festa-badge');
 if(badge)badge.textContent=cur?LABEL[cur]:'Efeitos desligados';
 if(raf)cancelAnimationFrame(raf);raf=null;
 if(!cur){if(ctx)ctx.clearRect(0,0,cv.width,cv.height);return;}
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 tick();}
function init(){cv=document.createElement('canvas');cv.id='festas-canvas';
 cv.setAttribute('aria-hidden','true');
 cv.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
 document.body.appendChild(cv);ctx=cv.getContext('2d');
 function rs(){cv.width=innerWidth;cv.height=innerHeight;}rs();
 addEventListener('resize',rs);
 var sel=document.getElementById('festas-select');
 if(sel){sel.value=pref();sel.onchange=function(){
  try{localStorage.setItem('ca-festas',sel.value)}catch(e){}start();};}
 start();}
window.CAFestas={themeFor:themeFor,easter:easter,start:start,LABEL:LABEL};
if(document.readyState==='loading')addEventListener('DOMContentLoaded',init);else init();
})();
</script></body></html>`;
