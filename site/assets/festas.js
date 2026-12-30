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
 if(badge)badge.textContent=window.CA_LT?CA_LT(cur?'fest_lbl_'+cur:'fest_lbl_off'):(cur?LABEL[cur]:'Efeitos desligados');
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
