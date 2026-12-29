const CACHE='ludomundo-final-v38-pedagogia';
const shell=['./','./index.html','./styles.css','./studio-theme.css','./app.js','./studio-editor.js','./three-r160.module.js','./studio-realistic.js','./gltf-loader-r160.js','./gltf-buffer-utils-r160.js','./catalog-client.js','./studio-engine-adapter.js','./studio-engine/engine.js','./studio-engine/contract.js','./studio-engine/rules.js','./studio-engine/planner.js','./studio-engine/actions.js','./studio-engine/collective.js','./studio-engine/kinematics.js','./studio-engine/collision.js','./studio-engine/fidelity.js','./studio-engine/state.js','./studio-engine/navigation.js','./studio-engine/materials.js','./studio-engine/sequence.js','./realistic-engine-v08/assets/teen-rigged-lod.glb',
 './recovery.js','./participation.js','./studio-local-planner.js','./ludo-ai.js','./video-ai.js','./video-card.js','./video-poster.js','./manifest.webmanifest',
 './apple-touch-icon.png','./icon-192.png','./icon-512.png','./ludomundo-icon.jpg'];
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 const app=await fetch('./app.js',{cache:'reload'});
 if(!app.ok)throw Error('Aplicación no disponible');
 const files=new Set((await app.text()).match(/data\/[\w.-]+\.json/g)||[]);
 await cache.addAll(shell.concat([...files].map(f=>'./'+f)));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('ludomundo-final-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==location.origin||req.headers.has('X-MotorLab-Token')||
   !(/^\/data\/[\w.-]+\.json$/.test(u.pathname)||shell.includes('.'+u.pathname)))return;
 event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   try{
     const response=await fetch(req);
     if(response.ok)await cache.put(u.pathname,response.clone());
     return response;
   }catch{
     return await cache.match(u.pathname)||Response.error();
   }
 })());
});

