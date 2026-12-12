const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='http://127.0.0.1:18765';
const token=process.env.MOTORLAB_TOKEN;
const id=crypto.randomUUID();
const stamp=new Date().toISOString();
const entry={type:'session',id,version:0,updatedAt:stamp,deleted:false,data:{id,name:'Prueba',games:[],updatedAt:stamp}};
async function send(items,secret=token){
 return fetch(url+'/api/sync',{method:'POST',headers:{'X-MotorLab-Token':secret,'Content-Type':'application/json'},body:JSON.stringify({items})});
}
(async()=>{
 assert.ok(token);
 assert.equal((await send([], 'wrong')).status,401);
 assert.equal((await fetch(url+'/.env')).status,404);
 assert.equal((await send([{...entry,id:'wrong'}])).status,400);
 for(let i=0;i<2;i++){
   const result=await send([entry]);
   assert.equal(result.status,200);
   assert.equal((await result.json()).items.find(r=>r.id===id).version,1);
 }
 const results=await Promise.all(['A','B'].map(name=>send([{...entry,version:1,data:{...entry.data,name}}])));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const other={...entry,id:id+'x',data:{...entry.data,id:id+'x'}};
 assert.equal((await send([other,entry])).status,409);
 assert.ok(!(await (await send([])).json()).items.some(r=>r.id===other.id));
 assert.equal((await send([{...entry,version:2,deleted:true,data:null}])).status,200);
 assert.equal((await send([{...entry,version:3}])).status,409);
 console.log('OK auth, validation, replay, concurrency, rollback, tombstone');
 const browser=await chromium.launch();
 try{
   const pages=[];
   const errors=[];
   for(const width of [390,820,1440]){
     const p=await browser.newPage({viewport:{width,height:900}});
     pages.push(p);
     p.on('pageerror',e=>errors.push(e.message));
     await p.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
     await p.goto(url);
     await p.waitForFunction(()=>window.studioSync&&window.catalogReady&&document.querySelector('.studio-recent'));
     await p.locator('[data-view=home]').click();
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'overflow '+width);
     const state=await p.evaluate(async t=>{
       sessionStorage.setItem(KEYS.settings,t);
       await syncNow();return document.querySelector('#syncStatus').textContent;
     },token);
     assert.match(state,/Confirmado/);
   }
   const key='manual-'+id;
   const save=(p,title)=>p.evaluate(async ({title,key})=>{
     const g={id:key,title,description:'Juego de prueba',manual:true,updatedAt:now()};
     games.push(g);persistGame(g);return syncNow();
   },{title,key});
   assert.ok(await save(pages[0],'Original'));
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   assert.equal(await pages[1].evaluate(k=>games.find(g=>g.id===k)?.title,key),'Original');
   assert.equal(await save(pages[2],'Conflicto'),false);
   assert.match(await pages[2].locator('#syncStatus').textContent(),/Conflicto/);
   const p=pages[0];
   await p.locator('[data-view=library]').click();
   await p.locator('.favorite').first().click();
   await p.locator('#favoritesOnly').check();
   assert.ok(await p.locator('.favorite[aria-pressed=true]').count());
   await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
   await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
   await p.context().setOffline(true);
   await p.reload();
   await p.waitForFunction(()=>window.catalogReady);
   assert.ok(await p.evaluate(()=>games.some(g=>g.favorite)));
   assert.equal(await p.evaluate(()=>syncNow()),false);
   console.log('OK offline catalog, favorite, offline sync denied');
   assert.deepEqual(errors,[]);
   console.log('OK 390/820/1440, shared game, stale client');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
