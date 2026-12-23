const C='nyangki-4f5e30f1',F=['./', 'manifest.webmanifest', 'ai.js', 'app.js', 'cat.webp', 'cloud.js', 'cmaps.js', 'config.js', 'extract.js', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask.png', 'jua.woff2', 'pdf.min.js', 'pdf.worker.min.js', 'style.css'];
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('nyangki-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
