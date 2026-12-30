'use strict';
/* Offline só para os NOSSOS ficheiros. Nunca cacheia JARs do utilizador nem o CDN CheerpJ. */
const CACHE='ca-launcher-web-v2-i18n';
const FILES=['./','index.html','demo.html','browser.html','manifest.webmanifest',
 'assets/style.css','assets/voxel.js','assets/cheerpj-exp.js','assets/icon.svg',
 'assets/i18n.js','assets/festas.js'];
self.addEventListener('install',e=>e.waitUntil(
 caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(
 caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
 .then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin)return; /* externo: rede direta */
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});
