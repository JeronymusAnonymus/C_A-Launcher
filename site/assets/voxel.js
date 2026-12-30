'use strict';
/* Demo voxel ORIGINAL C_A — código, cores e nomes próprios. Sem assets Mojang. */
const W=28,H=14,D=28;
const TYPES=[null,
 {nome:'Relva',key:'blk_grass',top:[.35,.75,.30],side:[.45,.32,.18]},
 {nome:'Terra',key:'blk_dirt',top:[.55,.38,.22],side:[.50,.34,.20]},
 {nome:'Pedra',key:'blk_stone',top:[.55,.57,.60],side:[.45,.47,.50]},
 {nome:'Areia',key:'blk_sand',top:[.90,.82,.55],side:[.84,.75,.48]},
 {nome:'Madeira',key:'blk_wood',top:[.62,.45,.25],side:[.48,.34,.18]},
 {nome:'Folhas',key:'blk_leaves',top:[.20,.55,.22],side:[.16,.46,.18]},
 {nome:'Vidro C_A',key:'blk_glass',top:[.65,.90,1],side:[.55,.82,.95]}];
function heightAt(x,z){return Math.max(2,Math.min(7,3+Math.round(1.6*Math.sin(x*.35)+1.4*Math.cos(z*.3)+((x*7+z*13)%3===0?1:0))));}
function makeWorld(){const w=new Uint8Array(W*H*D);const idx=(x,y,z)=>x+W*(z+D*y);
 for(let x=0;x<W;x++)for(let z=0;z<D;z++){const h=heightAt(x,z);
  for(let y=0;y<=h;y++)w[idx(x,y,z)]=y===h?(h<=3?4:1):(y>h-2?2:3);}
 // árvores genéricas
 [[5,6],[20,8],[12,21],[23,22]].forEach(([x,z])=>{const h=heightAt(x,z);
  for(let y=h+1;y<=h+3&&y<H;y++)w[idx(x,y,z)]=5;
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(let dy=3;dy<=4;dy++){
   const X=x+dx,Y=h+dy,Z=z+dz;if(X>=0&&X<W&&Z>=0&&Z<D&&Y<H&&!(dx===0&&dz===0&&dy===3))w[idx(X,Y,Z)]=6;}});
 return w;}
const world=makeWorld();
const idx=(x,y,z)=>x+W*(z+D*y);
const inside=(x,y,z)=>x>=0&&x<W&&y>=0&&y<H&&z>=0&&z<D;
const get=(x,y,z)=>inside(x,y,z)?world[idx(x,y,z)]:0;
/* Raycast DDA voxel — devolve {x,y,z,nx,ny,nz} ou null */
function raycast(o,d,max=7){let x=Math.floor(o[0]),y=Math.floor(o[1]),z=Math.floor(o[2]);
 const sx=d[0]>0?1:-1,sy=d[1]>0?1:-1,sz=d[2]>0?1:-1;
 const td=[Math.abs(1/(d[0]||1e-9)),Math.abs(1/(d[1]||1e-9)),Math.abs(1/(d[2]||1e-9))];
 let tm=[((d[0]>0?x+1-o[0]:o[0]-x))*td[0],((d[1]>0?y+1-o[1]:o[1]-y))*td[1],((d[2]>0?z+1-o[2]:o[2]-z))*td[2]];
 let n=[0,0,0],t=0;
 for(let i=0;i<128;i++){if(get(x,y,z))return{x,y,z,nx:n[0],ny:n[1],nz:n[2]};
  if(tm[0]<tm[1]&&tm[0]<tm[2]){x+=sx;t=tm[0];tm[0]+=td[0];n=[-sx,0,0];}
  else if(tm[1]<tm[2]){y+=sy;t=tm[1];tm[1]+=td[1];n=[0,-sy,0];}
  else{z+=sz;t=tm[2];tm[2]+=td[2];n=[0,0,-sz];}
  if(t>max)return null;}
 return null;}
if(typeof module!=='undefined'&&module.exports){module.exports={W,H,D,TYPES,heightAt,makeWorld,get,raycast};}

if(typeof document!=='undefined'){
const cv=document.getElementById('gl'),gl=cv.getContext('webgl');
const status=document.getElementById('status');
if(!gl){status.textContent=window.CA_LT?CA_LT('vox_nogl'):'WebGL is not available in this browser.';}
else{
const vs=`attribute vec3 p;attribute vec3 c;varying vec3 v;uniform mat4 m;
void main(){v=c;gl_Position=m*vec4(p,1.);}`;
const fs=`precision mediump float;varying vec3 v;void main(){gl_FragColor=vec4(v,1.);}`;
function sh(t,s){const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);return o;}
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,vs));
gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,fs));gl.linkProgram(pr);gl.useProgram(pr);
const buf=gl.createBuffer();let count=0;
const FACES=[[[0,1,0],[0,1,1],[1,1,1],[1,1,0],0,1,0,'top',1],
 [[0,0,1],[0,0,0],[1,0,0],[1,0,1],0,-1,0,'side',.55],
 [[1,0,1],[1,0,0],[1,1,0],[1,1,1],1,0,0,'side',.8],
 [[0,0,0],[0,0,1],[0,1,1],[0,1,0],-1,0,0,'side',.7],
 [[0,0,1],[1,0,1],[1,1,1],[0,1,1],0,0,1,'side',.9],
 [[1,0,0],[0,0,0],[0,1,0],[1,1,0],0,0,-1,'side',.62]];
function rebuild(){const a=[];
 for(let y=0;y<H;y++)for(let z=0;z<D;z++)for(let x=0;x<W;x++){const t=get(x,y,z);if(!t)continue;
  for(const f of FACES){if(get(x+f[4],y+f[5],z+f[6]))continue;
   const col=TYPES[t][f[7]],s=f[8],[A,B,C,Dd]=f;
   for(const v of[A,B,C,A,C,Dd])a.push(x+v[0],y+v[1],z+v[2],col[0]*s,col[1]*s,col[2]*s);}}
 gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);
 count=a.length/6;
 const pl=gl.getAttribLocation(pr,'p'),cl=gl.getAttribLocation(pr,'c');
 gl.enableVertexAttribArray(pl);gl.vertexAttribPointer(pl,3,gl.FLOAT,false,24,0);
 gl.enableVertexAttribArray(cl);gl.vertexAttribPointer(cl,3,gl.FLOAT,false,24,12);}
rebuild();
let pos=[W/2,heightAt(W/2,D/2)+2.7,D/2],yaw=0,pitch=-.25,sel=1,fly=false,vy=0;
const keys={};addEventListener('keydown',e=>{keys[e.code]=true;
 if(e.code.startsWith('Digit'))select(+e.code.slice(5));
 if(e.code==='KeyF'){fly=!fly;status.textContent=fly?(window.CA_LT?CA_LT('vox_fly_on'):'Fly mode ON'):(window.CA_LT?CA_LT('vox_fly_off'):'Fly mode OFF');}});
addEventListener('keyup',e=>keys[e.code]=false);
const hot=document.getElementById('hotbar');
function select(n){if(n>=1&&n<TYPES.length){sel=n;
 [...hot.children].forEach((b,i)=>b.classList.toggle('sel',i===n-1));}}
TYPES.slice(1).forEach((t,i)=>{const b=document.createElement('button');
 b.textContent=(i+1)+' '+(window.CA_LT&&t.key?CA_LT(t.key):t.nome);b.onclick=()=>select(i+1);hot.appendChild(b);});select(1);
cv.addEventListener('click',()=>{if(document.pointerLockElement!==cv&&matchMedia('(pointer:fine)').matches)cv.requestPointerLock();});
addEventListener('mousemove',e=>{if(document.pointerLockElement===cv){
 yaw-=e.movementX*.0025;pitch=Math.max(-1.45,Math.min(1.45,pitch-e.movementY*.0025));}});
function dir(){return[-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];}
function act(place){const hit=raycast(pos,dir());if(!hit)return;
 if(place){const x=hit.x+hit.nx,y=hit.y+hit.ny,z=hit.z+hit.nz;
  if(inside(x,y,z)&&!get(x,y,z))world[idx(x,y,z)]=sel;}
 else if(hit.y>0)world[idx(hit.x,hit.y,hit.z)]=0;rebuild();}
cv.addEventListener('mousedown',e=>{if(document.pointerLockElement===cv)act(e.button===2);});
cv.addEventListener('contextmenu',e=>e.preventDefault());
/* toque: arrastar olha, botões mexem/partem/colocam */
let last=null;cv.addEventListener('touchmove',e=>{const t=e.touches[0];
 if(last){yaw-=(t.clientX-last[0])*.006;pitch=Math.max(-1.45,Math.min(1.45,pitch-(t.clientY-last[1])*.006));}
 last=[t.clientX,t.clientY];e.preventDefault();},{passive:false});
cv.addEventListener('touchend',()=>last=null);
document.querySelectorAll('[data-k]').forEach(b=>{
 const k=b.dataset.k;
 b.addEventListener('touchstart',e=>{e.preventDefault();
  if(k==='break')act(false);else if(k==='place')act(true);else keys[k]=true;},{passive:false});
 b.addEventListener('touchend',()=>keys[k]=false);});
function solidAt(p){return get(Math.floor(p[0]),Math.floor(p[1]-1.6),Math.floor(p[2]))||get(Math.floor(p[0]),Math.floor(p[1]-.4),Math.floor(p[2]));}
let prev=performance.now();
function frame(now){const dt=Math.min(.05,(now-prev)/1000);prev=now;
 const sp=(keys.ShiftLeft?11:6)*dt,f=[-Math.sin(yaw),0,-Math.cos(yaw)],r=[Math.cos(yaw),0,-Math.sin(yaw)];
 const mv=[0,0,0];
 if(keys.KeyW||keys.ArrowUp){mv[0]+=f[0];mv[2]+=f[2];} if(keys.KeyS){mv[0]-=f[0];mv[2]-=f[2];}
 if(keys.KeyD){mv[0]+=r[0];mv[2]+=r[2];} if(keys.KeyA){mv[0]-=r[0];mv[2]-=r[2];}
 const np=[pos[0]+mv[0]*sp,pos[1],pos[2]+mv[2]*sp];
 if(!solidAt(np))pos[0]=np[0],pos[2]=np[2];
 if(fly){if(keys.Space)pos[1]+=sp;if(keys.KeyC)pos[1]-=sp;}
 else{vy-=22*dt;pos[1]+=vy*dt;const gy=Math.floor(pos[1]-1.62);
  if(get(Math.floor(pos[0]),gy,Math.floor(pos[2]))&&vy<=0){pos[1]=gy+1+1.62;vy=0;}
  if(keys.Space&&vy===0)vy=8;}
 pos[0]=Math.max(.4,Math.min(W-.4,pos[0]));pos[2]=Math.max(.4,Math.min(D-.4,pos[2]));
 pos[1]=Math.max(2,Math.min(H+6,pos[1]));
 const dpr=Math.min(2,devicePixelRatio||1);
 if(cv.width!==cv.clientWidth*dpr){cv.width=cv.clientWidth*dpr;cv.height=cv.clientHeight*dpr;}
 gl.viewport(0,0,cv.width,cv.height);gl.enable(gl.DEPTH_TEST);
 gl.clearColor(.53,.75,.91,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 const asp=cv.width/cv.height,fov=1.25,n=.1,fa=120,tan=1/Math.tan(fov/2);
 const P=[tan/asp,0,0,0, 0,tan,0,0, 0,0,(fa+n)/(n-fa),-1, 0,0,2*fa*n/(n-fa),0];
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp2=Math.sin(pitch);
 /* vista = Rx(pitch)*Ry(yaw)*translação(-pos), column-major */
 const V=[cy,sp2*sy,-cp*sy,0, 0,cp,sp2,0, sy,-sp2*cy,cp*cy,0, 0,0,0,1];
 V[12]=-(V[0]*pos[0]+V[4]*pos[1]+V[8]*pos[2]);
 V[13]=-(V[1]*pos[0]+V[5]*pos[1]+V[9]*pos[2]);
 V[14]=-(V[2]*pos[0]+V[6]*pos[1]+V[10]*pos[2]);
 const M=new Float32Array(16);
 for(let c=0;c<4;c++)for(let r2=0;r2<4;r2++){let s=0;for(let k=0;k<4;k++)s+=P[k*4+r2]*V[c*4+k];M[c*4+r2]=s;}
 gl.uniformMatrix4fv(gl.getUniformLocation(pr,'m'),false,M);
 gl.drawArrays(gl.TRIANGLES,0,count);
 requestAnimationFrame(frame);}
requestAnimationFrame(frame);
status.textContent=window.CA_LT?CA_LT('vox_status'):'Click the demo to capture the mouse. WASD move · Space jump · F fly · click break · right-click place · 1–7 block.';
}}
