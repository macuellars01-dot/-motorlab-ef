const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const url='http://127.0.0.1:18765';
const token=process.env.MOTORLAB_TOKEN;
const id=crypto.randomUUID();
const stamp=new Date().toISOString();
const entry={type:'session',id,version:0,updatedAt:stamp,deleted:false,data:{id,name:'Prueba',games:[],updatedAt:stamp}};
async function send(items,secret=token,known=[]){
 const response=await fetch(url+'/api/sync',{method:'POST',headers:{'X-MotorLab-Token':secret,'Content-Type':'application/json'},body:JSON.stringify({items,known})});
 const payload=await response.json();
 return {status:response.status,payload};
}
(async()=>{
 assert.ok(token);
 assert.equal((await send([], 'wrong')).status,401);
 assert.equal((await fetch(url+'/.env')).status,404);
 // A fabricated reference is rejected before any external provider is contacted.
 const fake=await fetch(url+'/api/ai/chat',{method:'POST',headers:{'X-MotorLab-Token':token,'Content-Type':'application/json'},
   body:JSON.stringify({prompt:'Prueba',catalog:[{id:'unknown-'+id,title:'Inventado'}]})});
 assert.equal(fake.status,409);
 assert.match((await fake.json()).error,/Sincroniza/);
 const invalidPlan=await fetch(url+'/api/ai/chat',{method:'POST',headers:{'X-MotorLab-Token':token,'Content-Type':'application/json'},
   body:JSON.stringify({operation:'generate_session',grade:0,students:24,catalog:[]})});
 assert.equal(invalidPlan.status,400);
 assert.equal((await invalidPlan.json()).error,'Configuración de sesión no válida.');
 assert.equal((await send([{...entry,id:'wrong'}])).status,400);
 assert.equal((await send([{...entry,type:'unit',data:{...entry.data,sessionOrder:['same','same']}}])).status,400);
 for(let i=0;i<2;i++){
   const result=await send([entry]);
   assert.equal(result.status,200);
   assert.equal(result.payload.items.find(r=>r.id===id).version,1);
 }
 const results=await Promise.all(['A','B'].map(name=>send([{...entry,version:1,data:{...entry.data,name}}])));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 const other={...entry,id:id+'x',data:{...entry.data,id:id+'x'}};
 assert.equal((await send([other,entry])).status,409);
 assert.ok(!(await send([])).payload.items.some(r=>r.id===other.id));
 assert.equal((await send([{...entry,version:2,deleted:true,data:null}])).status,200);
 assert.equal((await send([{...entry,version:3}])).status,409);
 for(const key of [id,id+'-absent']){
   assert.equal((await send([other],token,[['session',key,4]])).status,412);
   assert.ok(!(await send([])).payload.items.some(r=>r.id===other.id));
 }
 console.log('OK auth, validation, replay, concurrency, rollback, tombstone');
 await require('./recover-api.cjs')(send,url,token,id);
 const checkLegacy=await require('./legacy-sync.cjs')(send,id);
 const browser=await chromium.launch();
 try{
   await require("./sync-catalog.cjs")(browser,url);
   const pages=[];
   const errors=[];
   for(const width of [390,820,1440]){
     const p=await browser.newPage({viewport:{width,height:900}});
     pages.push(p);
     p.on('pageerror',e=>errors.push(e.message));
     await p.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
     await p.goto(url);
     await p.waitForFunction(()=>window.studioSync&&window.catalogReady&&document.querySelector('.studio-recent'));
     await p.waitForSelector('[data-view=video-ai]');
     for(const view of ['library','studio','ai','builder','units','video-ai','home']){
       await p.locator('[data-view='+view+']').click();
       assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), 'overflow '+view+' '+width);
     }
     if(width===390)await require("./catalog-roundtrip.cjs")(p);
     const state=await p.evaluate(async t=>{
       sessionStorage.setItem(KEYS.settings,t);
       await syncNow();return document.querySelector('#syncStatus').textContent;
     },token);
     assert.match(state,/Confirmado/);
   }
   await checkLegacy(pages);
   await require('./video-ai.cjs')(pages[0],pages[1],url,token);
   await require('./trash.cjs')(send,url,token,id,pages[0],pages[1]);
   await require('./catalog-roundtrip.cjs').transfer(pages[0],pages[1],id);
   await require('./sync-retry.cjs')(pages[0],pages[1],id);
   await require('./playback.cjs')(pages[0],pages[1],id);
   await require('./recovery.cjs')(pages[1],id,pages[2]);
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
   await pages[2].locator('#recordConflict [data-accept]').click({trial:true});
   pages[2].once('dialog',d=>d.accept());
   await pages[2].locator('#recordConflict [data-accept]').click();
   await pages[2].waitForFunction(()=>syncState==='idle');
   const p=pages[0];
   await p.locator('[data-view=library]').click();
   await p.locator('#newGameBtn').click();
   await p.locator('#gameForm [name=title]').fill('Fútbol con aros '+id);
   await p.locator('#gameForm [name=description]').fill('Actividad de coordinación');
   await p.locator('#gameForm [name=safety]').fill('Mantener distancia');
   await p.evaluate(()=>{
     const native=window.fetch;
     window.fetch=(url,options)=>String(url).endsWith('/api/videos/search')?
       Promise.resolve(Response.json({videos:[{
         title:'Prueba de vídeo',url:'https://upload.wikimedia.org/wikipedia/commons/fixture.webm',
         source:'https://commons.wikimedia.org/wiki/File:Fixture.webm'
       }]})):native(url,options);
   });
   await p.locator('#gameForm input[type=search]').fill('aros');
   await p.getByText('Buscar en Wikimedia Commons').click();
   await p.getByText('Asociar este vídeo').click();
   assert.match(await p.locator('#gameForm [name=videoUrl]').inputValue(),/fixture.webm$/);
   await p.getByRole('button',{name:'Guardar ficha'}).click();
   await p.locator('#gameDialog').waitFor({state:'visible'});
   await p.keyboard.press('Escape');
   await p.locator('#search').fill('futbol aros '+id);
   assert.equal(await p.locator('.favorite').count(),1);
   await p.locator('.favorite').first().click();
   await p.evaluate(async()=>{clearTimeout(syncTimer);while(syncState==='syncing')await new Promise(r=>setTimeout(r,50));if(!await syncNow())throw Error('sync game')});
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   assert.equal(await pages[1].evaluate(id=>games.find(g=>g.title==='Fútbol con aros '+id)?.safety,id),'Mantener distancia');
   assert.equal(await pages[1].evaluate(id=>games.find(g=>g.title==='Fútbol con aros '+id)?.videoSource,id),'https://commons.wikimedia.org/wiki/File:Fixture.webm');
   await p.locator('[data-view=studio]').click();
   await p.locator('[data-add=alumno]').click();
   await require('./relay.cjs')(p);
   await p.locator('#studioView [data-game]').selectOption({index:1});
   await p.locator('#studioView [data-name]').fill('Escena '+id);
   await p.locator('#studioView [data-save]').click();
   assert.ok(await p.evaluate(()=>syncNow()));
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   assert.ok(await pages[1].evaluate(id=>window.studioSync.collect().some(r=>r.data?.name==='Escena '+id),id));
   await require('./studio-trash.cjs')(p,pages[1],send,id);
   await pages[1].evaluate(id=>{
     const record=window.studioSync.collect().find(r=>r.data?.name==='Escena '+id);
     openGame(record.data.gameId);
   },id);
   pages[1].once('dialog',d=>d.accept());
   await pages[1].locator('#gameDialog').getByText('Escena '+id,{exact:false}).click();
   assert.equal(await pages[1].locator('#studioView [data-object]').count(),3);
   await require('./relay.cjs').verify(pages[1]);
   const scene=(await send([])).payload.items.find(r=>r.type==='studio-representation'&&r.data?.name==='Escena '+id);
   const pass=scene.data.objects.find(o=>o.kind==='balon');
   for(const to of [pass.id,pass.passLink.from,-1]){
     pass.passLink.to=to;
     assert.equal((await send([scene])).status,400);
   }
   await require('./relay.cjs').edit(pages[1]);
   console.log('OK synchronized relay and timed pass');
   await require('./diagram-limits.cjs')(p);
   await p.locator('[data-view=library]').click();
   await p.locator('[data-view=ai]').click();
   const planner=p.locator('#ludoAiView .studio-recent').filter({has:p.locator('[name=grade]')});
   await planner.locator('[name=grade]').selectOption('5');
   await planner.locator('[name=objectives]').fill('Coordinación y cooperación');
   await planner.locator('[name=planType]').selectOption('unit');
   await planner.locator('[name=unitCount]').fill('3');
   await planner.locator('[name=unitName]').fill('Unidad '+id);
   await planner.locator('[name=unique]').check();
   await planner.locator("[name=avoid]").uncheck();
   await planner.locator('[name=repeatCool]').check();
   await planner.locator('form button.primary').click();
   const block=planner.locator('[data-result] details').first();
   await block.locator('summary').click();
   const row=block.locator('fieldset').first();
   const title=await row.locator('legend').textContent();
   const fixedTitles=(await block.locator('legend').allTextContents()).slice(1);
   await row.getByText('Bloquear',{exact:true}).click();
   assert.ok(await row.getByText('Sustituir').isDisabled());
   await row.getByText('Desbloquear',{exact:true}).click();
   await row.getByText('Sustituir').click();
   assert.notEqual(await row.locator('legend').textContent(),title);
   assert.deepEqual((await block.locator('legend').allTextContents()).slice(1),fixedTitles);
   await row.getByText('Bloquear',{exact:true}).click();
   const secondBlock=planner.locator('[data-result] details').nth(1);
   await secondBlock.locator('summary').click();
   await secondBlock.getByText('Subir sesión',{exact:true}).click();
   await secondBlock.locator('summary').click();
   await secondBlock.getByText('Subir sesión',{exact:true}).click();
   await block.locator('summary').click();
   assert.ok(await row.getByText('Sustituir').isDisabled());
   await row.locator('[aria-label=Minutos]').fill('11');
   await planner.locator('[data-plan-save]').click();
   assert.match(await planner.locator('[role=status]').textContent(),/suma/);
   await row.locator('[aria-label=Minutos]').fill('10');
   p.once('dialog',d=>d.accept());
   await planner.locator('[data-plan-save]').click();
   await planner.getByText('Confirmado por el NAS',{exact:true}).waitFor({timeout:6000});
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   assert.equal(await pages[1].evaluate(id=>{
     const u=units.find(u=>u.name==='Unidad '+id);
     const rows=savedSessions.filter(s=>s.unitId===u.id);
     const locked=rows.find(s=>s.id===u.sessionOrder[0]);
     if(!locked.games[0].locked||!locked.stock||!u.repeatCool||u.allowRepeat!==false)
       throw Error('Se perdieron restricciones locales');
     for(const s of rows)checkSavedPlan(structuredClone(s));
     const other=rows.find(s=>s.id!==locked.id);
     const duplicate=structuredClone(locked);
     duplicate.games[0].id=other.games[0].id;
     let blocked=false;
     try{checkSavedPlan(duplicate)}catch(e){blocked=/repetido/.test(e.message)}
     if(!blocked)throw Error('Se aceptó repetir un calentamiento');
     return rows.length;
   },id),3);
   const firstOrder=await p.evaluate(id=>units.find(u=>u.name==='Unidad '+id).sessionOrder,id);
   assert.equal(new Set(firstOrder).size,3);
   for(const client of [p,pages[1]]){
     await client.locator('[data-view=units]').click();
     await client.locator('#unitsList .saved-card').filter({hasText:'Unidad '+id}).locator('[data-edit-plan]').click();
   }
   const editor=p.locator('.unit-plan');
   await editor.locator('li').nth(1).getByRole('button',{name:/Subir/}).click();
   await editor.locator('[name=contents]').fill('Equilibrio en parejas');
   await editor.getByRole('button',{name:'Guardar unidad'}).click();
   await p.waitForFunction(()=>syncState==='idle');
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   const stale=pages[1].locator('.unit-plan');
   await stale.getByRole('button',{name:'Guardar unidad'}).click();
   assert.match(await stale.locator('[role=status]').textContent(),/cambió/);
   await stale.getByText('Cancelar').click();
   const expected=[firstOrder[1],firstOrder[0],firstOrder[2]];
   assert.deepEqual(await pages[1].evaluate(id=>{
     const unit=units.find(u=>u.name==='Unidad '+id);
     return [unit.contents,orderedSessions(unit).map(s=>s.id)];
   },id),['Equilibrio en parejas',expected]);
   await pages[1].locator('#unitsList .saved-card').filter({hasText:'Unidad '+id}).locator('[data-a=open]').click();
   assert.equal(await pages[1].locator('#savedList .saved-card:visible').count(),3);
   await pages[1].getByText('Ver todas las sesiones',{exact:true}).click();
   await p.locator('[data-view=ai]').click();
   console.log('OK unit order, metadata, filter and concurrent edits');
   const sessionId=await pages[1].evaluate(id=>{
     const u=units.find(u=>u.name==='Unidad '+id);
     const i=savedSessions.findIndex(s=>s.unitId===u.id);
     loadSession(i);
     session[0].minutes='777';
     if(savedSessions[i].games[0].minutes==='777')throw Error('Mutación antes de guardar');
     return savedSessions[i].id;
   },id);
   assert.ok(await p.evaluate(sid=>{
     const s=savedSessions.find(x=>x.id===sid);
     s.name='Cambio remoto';s.updatedAt=now();write(KEYS.sessions,savedSessions);
     return syncNow();
   },sessionId));
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   let warned=false;
   pages[1].once('dialog',async d=>{warned=d.message().includes('sesión nueva');await d.dismiss()});
   await pages[1].evaluate(()=>saveCurrentSession());
   assert.ok(warned);
   assert.equal(await pages[1].evaluate(sid=>savedSessions.find(x=>x.id===sid).name,sessionId),'Cambio remoto');
   console.log('OK planner lock, replace, timing, unit sync, stale editor guard');
   await p.evaluate(id=>{
     const native=window.fetch;
     window.fetch=(url,options)=>{
       if(!String(url).endsWith('/api/ai/chat'))return native(url,options);
       const request=JSON.parse(options.body);
       window.lastAiRequest=request;
       if(request.operation==='generate_session'){
         const games=Object.entries(request.phases).map(([phase,minutes],i)=>({id:request.catalog[i].id,phase,minutes}));
         if(request.sessionCount===2)return Promise.resolve(Response.json({
           reply:'Unidad simulada',validation:{valid:true},proposal:{
             format:'ludomundo-chat-import-v1',units:[{id:'ref',name:'Unidad guiada '+id}],
             sessions:['Exploración','Aplicación'].map(name=>({name,unitId:'ref',games}))
           }
         }));
         return Promise.resolve(Response.json({reply:'Sesión simulada',providerUsed:'gpt',fallbackReason:'Gemini no respondió.',validation:{valid:true},proposal:{
           format:'ludomundo-chat-import-v1',units:[],sessions:[{name:'Plan IA '+id,games}]
         }}));
       }
       return Promise.resolve(Response.json({reply:'Simulación',proposal:{format:'ludomundo-games-import-v1',games:[{
          title:'Prueba IA '+id,description:'Ficha simulada',needsReview:true,source:'Creación original mediante IA'
       }]}}));
     };
   },id);
   const structured=p.locator('#ludoStructuredSession');
   await structured.locator('[name=prompt]').fill('Coordinación y saltos');
   await structured.locator('[name=students]').fill('23');
   await structured.locator('[name=balls]').fill('0');
   await structured.locator('button').click();
   assert.match(await structured.locator('[role=status]').textContent(),/existencias/);
   assert.equal(await p.evaluate(()=>window.lastAiRequest),undefined);
   await structured.locator('[name=materials][value=pelota]').uncheck();
   await structured.locator('[name=hoops]').fill('2');
   p.once('dialog',d=>d.accept());
   await structured.locator('button').click();
   const choices=await p.evaluate(()=>window.lastAiRequest.catalog);
   const pin=String(choices[0].id),omit=String(choices[1].id);
   await structured.locator('[name=include]').fill(pin);
   await structured.locator('[name=exclude]').fill(pin);
   await structured.locator('button').click();
   assert.match(await structured.locator('[role=status]').textContent(),/está excluido/);
   await structured.locator('[name=exclude]').fill(omit);
   p.once('dialog',d=>d.accept());
   await structured.locator('button').click();
   const request=await p.evaluate(()=>window.lastAiRequest);
   assert.deepEqual(request.requiredIds,[pin]);
   assert.ok(await p.getByText(/GPT tras cambio automático/).count()>0);
   assert.ok(request.catalog.some(g=>String(g.id)===pin));
   assert.ok(!request.catalog.some(g=>String(g.id)===omit));
   assert.equal(request.students,23);
   assert.deepEqual(request.stock,{aro:2,pelota:0});
   assert.ok(request.catalog.length>=3&&request.catalog.every(row=>!row.equipment.pelota&&(row.equipment.aro||0)<=2));
   await p.locator('#ludoAiImport').click();
   const plan=p.locator('dialog[open] .ai-plan-review');
   const minutes=plan.locator('[name=minutes]');
   const submitPlan=plan.getByText('Guardar planificación');
   await minutes.nth(0).fill('9');
   await minutes.nth(1).fill('31');
   await submitPlan.click();
   await plan.getByText('Calentamiento debe sumar 10 minutos.').waitFor({timeout:4000});
   await minutes.nth(0).fill('10');
   await minutes.nth(1).fill('30');
   // Hold a real background response while checking validation and duplicate saves.
   await p.evaluate(async()=>{
     if(activeSync)await activeSync;
     const original=window.fetch;
     const gate=new Promise(resolve=>{window.releaseSync=resolve});
     window.fetch=async(url,options)=>{
       if(!String(url).endsWith('/api/sync'))return original(url,options);
       window.fetch=original;
       const response=await original(url,options);
       await gate;
       return response;
     };
     window.pendingReviewSync=syncNow({silent:true});
   });
   const restoreMaterial=await p.evaluate(key=>{
     const g=games.find(g=>g.id===key);
     const original=g.material;
     g.material='50 pelotas';
     return original;
   },request.catalog[0].id);
   await submitPlan.click();
   await plan.getByText(/Revisa el material/).waitFor({timeout:4000});
   await p.evaluate(([key,original])=>{games.find(g=>g.id===key).material=original},[request.catalog[0].id,restoreMaterial]);
   await submitPlan.click();
   await plan.getByText(/Esperando la sincronización/).waitFor({timeout:4000});
   assert.ok(await submitPlan.isDisabled());
   assert.equal(await p.evaluate(id=>savedSessions.filter(s=>s.name==='Plan IA '+id).length,id),0);
   assert.ok(await p.evaluate(key=>{
     games.find(g=>g.id===key).material='50 pelotas';
     window.releaseSync();
     return window.pendingReviewSync;
   },request.catalog[0].id));
   await plan.getByText(/Revisa el material/).waitFor({timeout:4000});
   assert.equal(await p.evaluate(id=>savedSessions.filter(s=>s.name==='Plan IA '+id).length,id),0);
   await p.evaluate(([key,original])=>{games.find(g=>g.id===key).material=original},[request.catalog[0].id,restoreMaterial]);
   await submitPlan.click();
   await plan.getByText('Confirmado por el NAS').waitFor({timeout:8000});
   assert.equal(await p.evaluate(id=>savedSessions.filter(s=>s.name==='Plan IA '+id).length,id),1);
   await plan.getByText('Cerrar',{exact:true}).click();
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   assert.deepEqual(await pages[1].evaluate(id=>{
     const s=savedSessions.find(s=>s.name==='Plan IA '+id);
     return [s.students,s.stock,s.phaseMinutes,s.requiredGameIds];
   },id),[23,request.stock,request.phases,[pin]]);
   await structured.locator('[name=avoid]').check();
   await structured.locator('button').click();
   assert.match(await structured.locator('[role=status]').textContent(),/recientes/);
   console.log('OK session constraints after editing and catalog change');
   await structured.locator('[name=avoid]').uncheck();
   await structured.locator('[name=sessionCount]').fill('2');
   await structured.locator('[name=allowRepeat]').check();
   await structured.locator('[name=progression]').fill('De explorar a aplicar');
   p.once('dialog',d=>d.accept());
   await structured.locator('button').click();
   await p.locator('#ludoAiImport').click();
   assert.equal(await minutes.count(),6);
   const picks=plan.locator('[name=replacement]'),locks=plan.locator('[name=locked]');
   const selected=await picks.evaluateAll(nodes=>nodes.map(el=>el.value));
   const mandatory=selected.slice(0,3).indexOf(pin);
   assert.ok(mandatory>=0&&await locks.nth(mandatory).isDisabled()&&await picks.nth(mandatory).isDisabled());
   const pick=picks.nth(4),lock=locks.nth(4),note=plan.locator('[name=note]').nth(4);
   const choicesForSlot=await pick.evaluate(el=>[...el.options].map(o=>o.value));
   assert.ok(choicesForSlot.length>1&&![omit,selected[3],selected[5]].some(key=>choicesForSlot.includes(key)));
   await lock.check();
   assert.ok(await pick.isDisabled());
   await lock.uncheck();
   await note.fill('Adaptación inicial');
   const replacement=choicesForSlot[1];
   await pick.selectOption(replacement);
   assert.equal(await note.inputValue(),'');
   await note.fill('Por parejas');
   await pick.selectOption(selected[4]);
   assert.equal(await note.inputValue(),'Adaptación inicial');
   await pick.selectOption(replacement);
   assert.equal(await note.inputValue(),'Por parejas');
   await lock.check();
   assert.equal(await minutes.nth(4).inputValue(),'30');
   assert.ok(await plan.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await minutes.nth(3).fill('9');
   await minutes.nth(4).fill('31');
   await submitPlan.click();
   await plan.getByText('Calentamiento debe sumar 10 minutos.').waitFor({timeout:4000});
   await minutes.nth(3).fill('10');
   await minutes.nth(4).fill('30');
   await submitPlan.click();
   await plan.getByText('Confirmado por el NAS').waitFor({timeout:8000});
   await plan.getByText('Cerrar',{exact:true}).click();
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   assert.deepEqual(await pages[1].evaluate(id=>{
     const u=units.find(u=>u.name==='Unidad guiada '+id);
     return [u.allowRepeat,u.progression,u.sessionOrder.map(key=>{
       const s=savedSessions.find(s=>s.id===key&&s.unitId===u.id);
       return [s.name,s.duration,s.requiredGameIds];
     })];
   },id),[true,'De explorar a aplicar',[['Exploración',45,[pin]],['Aplicación',45,[]]]]);
   assert.deepEqual(await pages[1].evaluate(id=>{
     const unit=units.find(u=>u.name==='Unidad guiada '+id);
     const entry=savedSessions.find(s=>s.id===unit.sessionOrder[1]).games[1];
     return [entry.id,entry.note,entry.phase,Number(entry.minutes)];
   },id),[replacement,'Por parejas','Parte principal',30]);
   const peerBuilder=pages[1];
   const sessionKey=await peerBuilder.evaluate(id=>{
     const unit=units.find(u=>u.name==='Unidad guiada '+id);
     const key=unit.sessionOrder[1];
     loadSession(savedSessions.findIndex(s=>s.id===key));
     return key;
   },id);
   const item=peerBuilder.locator('#sessionList .session-item').nth(1);
   assert.ok(await item.locator('.remove').isDisabled());
   await item.locator('.session-lock').click();
   assert.ok(await item.locator('.remove').isEnabled());
   const validation=await peerBuilder.evaluate(([key,omit])=>{
     const draft=structuredClone(savedSessions.find(s=>s.id===key));
     checkSavedPlan(draft);
     const messages=[];
     function invalid(change){
       const copy=structuredClone(draft);
       change(copy);
       try{checkSavedPlan(copy)}catch(e){messages.push(e.message)}
     }
     invalid(s=>s.games[1].id=omit);
     invalid(s=>s.duration++);
     invalid(s=>s.students=0);
     return messages;
   },[sessionKey,omit]);
   assert.match(validation[0],/excluido/);
   assert.match(validation[1],/duración/);
   assert.match(validation[2],/participantes/);
   assert.ok(await peerBuilder.evaluate(async()=>{
     if(activeSync)await activeSync;
     saveCurrentSession();
     return await activeSync;
   }));
   assert.ok(await p.evaluate(()=>syncNow()));
   assert.equal(await p.evaluate(key=>savedSessions.find(s=>s.id===key).games[1].locked,sessionKey),false);
   console.log('OK structured unit, second session validation, repeated games, progression and peer');
   const usagePanel=p.locator('#ludoAiView fieldset').filter({has:p.locator('#aiProvider')});
   await usagePanel.getByText('Consultar consumo',{exact:true}).click();
   await usagePanel.getByText(/Proveedor de pago desactivado/).waitFor({timeout:5000});
   assert.match(await usagePanel.locator('[role=status]').textContent(),/coste estimado.*reservado.*saldo/);
   await p.locator('#aiProvider').selectOption('gemini');
   await p.locator('#ludoAiInput').fill('Crear un juego de orientación con aros');
   await p.locator('#ludoAiForm button').click();
   await p.locator('#ludoAiImport').click();
   const draft=p.locator('dialog[open]');
   await draft.locator('[name=safety]').fill('Revisado');
   p.once('dialog',d=>d.accept());
   await draft.getByText('Guardar fichas revisadas').click();
   await draft.getByText('Confirmado por el NAS').waitFor({timeout:6000});
   await require('./card-animation.cjs')(p,pages[1]);
   assert.ok(await p.evaluate(()=>lastAiRequest.provider==='gemini'&&lastAiRequest.catalog.length<=48));
   assert.ok(await pages[1].evaluate(()=>syncNow()));
   assert.equal(await pages[1].evaluate(id=>games.find(g=>g.title==='Prueba IA '+id)?.safety,id),'Revisado');
   console.log('OK mocked chat, bounded context, reviewed game persisted');
   await require('./ai-plan.cjs')(p,pages[1],id);
   await p.locator('[data-view=library]').click();
   await p.locator('#favoritesOnly').check();
   assert.ok(await p.locator('.favorite[aria-pressed=true]').count());
   await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
   await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
   await p.context().setOffline(true);
   await p.reload();
   await p.waitForFunction(()=>window.catalogReady);
   assert.ok(await p.evaluate(()=>games.some(g=>g.favorite)));
   assert.equal(await p.evaluate(()=>syncNow()),false);
   assert.deepEqual(await p.evaluate(async()=>{
     const manifest=await (await fetch(document.querySelector('link[rel=manifest]').href)).json();
     const icons=[...manifest.icons,{src:document.querySelector('link[rel=apple-touch-icon]').href,sizes:'180x180'}];
     return Promise.all(icons.map(async icon=>{
       const img=new Image();
       img.src=icon.src;
       await img.decode();
       return [icon.sizes,img.naturalWidth,img.naturalHeight];
     }));
   }),[['192x192',192,192],['512x512',512,512],['180x180',180,180]]);
   console.log('OK offline PWA icons');
   await require('./offline-reopen.cjs')(browser,p,pages[1],url,token,id);
   console.log('OK offline catalog, favorite, offline sync denied');
   assert.deepEqual(errors,[]);
   console.log('OK 390/820/1440, shared game, stale client');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
