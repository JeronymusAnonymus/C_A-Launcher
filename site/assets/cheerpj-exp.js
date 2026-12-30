'use strict';
/* Experiência CheerpJ: os .jar vêm do disco do utilizador e ficam no browser.
   Não alojamos, não enviamos e não redistribuímos nenhum cliente. */
/* Lê nomes de entradas de um ZIP/JAR (central directory). Sem descompactar. */
function zipNames(buf){const b=new Uint8Array(buf);const dv=new DataView(buf);
 if(b.length<22||b[0]!==0x50||b[1]!==0x4b)return null;
 let eocd=-1;for(let i=b.length-22;i>=Math.max(0,b.length-66000);i--){
  if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}}
 if(eocd<0)return null;
 const n=dv.getUint16(eocd+10,true);let off=dv.getUint32(eocd+16,true);const names=[];
 for(let i=0;i<n&&off+46<=b.length;i++){
  if(dv.getUint32(off,true)!==0x02014b50)break;
  const nl=dv.getUint16(off+28,true),el=dv.getUint16(off+30,true),cl=dv.getUint16(off+32,true);
  names.push(new TextDecoder().decode(b.slice(off+46,off+46+nl)));
  off+=46+nl+el+cl;}
 return names;}
function classify(names){if(!names)return window.CA_LT?CA_LT('cj_invalid'):'invalid (does not look like ZIP/JAR)';
 if(names.some(x=>x.startsWith('net/minecraft/')))return window.CA_LT?CA_LT('cj_client'):'contains net/minecraft classes — likely client.jar';
 if(names.some(x=>x.startsWith('org/lwjgl/')))return window.CA_LT?CA_LT('cj_lwjgl'):'LWJGL library (Java) — Wasm natives still missing';
 if(names.includes('META-INF/MANIFEST.MF'))return window.CA_LT?CA_LT('cj_generic'):'generic Java JAR';
 return window.CA_LT?CA_LT('cj_nozip'):'ZIP with no visible MANIFEST.MF';}
if(typeof module!=='undefined'&&module.exports)module.exports={zipNames,classify};

if(typeof document!=='undefined'){
const $=id=>document.getElementById(id),logEl=$('log');
const log=m=>{logEl.textContent+=m+'\n';logEl.scrollTop=1e9;};
let files=[];
$('jars').addEventListener('change',async e=>{files=[...e.target.files];
 $('list').innerHTML='';logEl.textContent='';
 for(const f of files){const buf=await f.arrayBuffer();const names=zipNames(buf);
  const li=document.createElement('li');
  li.textContent=`${f.name} — ${(f.size/1048576).toFixed(1)} MB — ${classify(names)}`+
   (names?` (${names.length}${window.CA_LT?CA_LT('cj_entries'):' entries'})`:'');
  $('list').appendChild(li);}
 if(files.length===1)log(window.CA_LT?CA_LT('cj_one'):'⚠ Only 1 JAR: for modern Minecraft this almost certainly is NOT enough.');
 $('run').disabled=!files.length;});

$('run').addEventListener('click',async()=>{ $('run').disabled=true;
 try{
  log(window.CA_LT?CA_LT('cj_1'):'1/4 Loading CheerpJ 5.1 from the official CDN (needs internet)…');
  await new Promise((res,rej)=>{const s=document.createElement('script');
   s.src='https://cjrtnc.leaningtech.com/5.1/loader.js';s.onload=res;
   s.onerror=()=>rej(new Error(window.CA_LT?CA_LT('cj_cdn'):'CheerpJ CDN unreachable'));document.head.appendChild(s);});
  const version=+$('java').value,wasmGC=$('wasmgc').checked;
  log(`2/4 cheerpjInit({version:${version}, wasmGC:${wasmGC}})…`);
  await cheerpjInit({version,wasmGC});
  cheerpjCreateDisplay(-1,-1,$('display'));
  log(window.CA_LT?CA_LT('cj_3'):'3/4 Copying your JARs to the virtual file system (/str/) — only in this browser…');
  const cp=[];
  for(const f of files){const safe=f.name.replace(/[^A-Za-z0-9._-]/g,'_');
   cheerpOSAddStringFile('/str/'+safe,new Uint8Array(await f.arrayBuffer()));
   cp.push('/str/'+safe);}
  const main=$('main').value.trim()||'net.minecraft.client.main.Main';
  const args=$('args').value.trim()?$('args').value.trim().split(/\s+/):[];
  log('4/4 cheerpjRunMain('+main+', "'+cp.join(':')+'"'+(args.length?', '+args.join(' '):'')+')');
  log(window.CA_LT?CA_LT('cj_black'):'If you get a black screen / LWJGL/OpenGL error: the Wasm natives are missing.');
  const rc=await cheerpjRunMain(main,cp.join(':'),...args);
  log('Terminou com código '+rc+'.');
 }catch(err){log('✖ Erro: '+(err&&err.message||err));
  log('Isto é esperado sem o conjunto completo (bibliotecas+assets+natives Wasm+args de arranque). '+
      'Para jogar a sério usa o launcher oficial/nativo.');}
 $('run').disabled=false;});
}
