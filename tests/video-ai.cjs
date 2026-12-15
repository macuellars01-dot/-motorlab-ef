const assert=require('node:assert/strict');
const crypto=require('node:crypto');
module.exports=async function(p,peer,url,token){
 const key=crypto.randomBytes(6).toString('hex').slice(0,11);
 const title='Vídeo IA prueba '+key;
 const source={kind:'youtube',url:'https://www.youtube.com/watch?v='+key,start:0,end:60};
 const raw=Buffer.from(JSON.stringify({source,students:24,issued:Math.floor(Date.now()/1000)}));
 const ticket=raw.toString('base64').replace(/\+/g,'-').replace(/\//g,'_')+'.'+crypto.createHmac('sha256',token).update(raw).digest('hex');
 const fields=['title','description','age','material','space','intensity','objectives','groupings','course','type','organization','development','rules','variants','adaptations','safety'];
 const game=Object.fromEntries(fields.map(k=>[k,'Texto observado o propuesto']));
 Object.assign(game,{title,age:'10-11 años',material:'6 pelotas y 12 aros',objectives:'Coordinación; Cooperación',groupings:'Parejas',intensity:'Media'});
 const plan={layout:'pairs',movement:'short',materials:{ball:6,hoop:12}};
 const res=await fetch(url+'/api/video-ai/preview',{method:'POST',headers:{'X-MotorLab-Token':token,'Content-Type':'application/json'},body:JSON.stringify({ticket,plan})});
 assert.equal(res.status,200);
 const objects=(await res.json()).objects;
 assert.equal(objects.length,42);
 const unauth=await fetch(url+'/api/video-ai/preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ticket,plan})});
 assert.equal(unauth.status,401);
 const circuitPlan={layout:'rows',movement:'slalom',lanes:2,materials:{cone:4,disc:6,ball:2,stick:2,goal:2}};
 const circuitResponse=await fetch(url+'/api/video-ai/circuit',{method:'POST',headers:{'X-MotorLab-Token':token,'Content-Type':'application/json'},body:JSON.stringify({plan:circuitPlan,students:24})});
 assert.equal(circuitResponse.status,200);
 const circuit=await circuitResponse.json();
 assert.equal(circuit.objects.length,40);
 assert.equal(circuit.objects.filter(o=>o.kind==='chino').length,6);
 assert.equal(circuit.objects.filter(o=>o.kind==='cono').length,4);
 assert.equal(circuit.objects.filter(o=>o.kind==='alumno'&&o.path.length).length,2);
 const circuitUnauth=await fetch(url+'/api/video-ai/circuit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan:circuitPlan,students:24})});
 assert.equal(circuitUnauth.status,401);
 let called=0;
 const pattern='**/api/video-ai/analyze';
 const metadataPattern='**/api/video-ai/metadata';
 await p.route(metadataPattern,async route=>route.fulfill({json:{platform:'YouTube',author:'Canal de prueba',license:'',note:''}}));
 await p.route(pattern,async route=>{
   called++;
   const req=route.request().postDataJSON();
   assert.equal(req.kind,'youtube');assert.equal(req.students,24);assert.equal(req.consent,true);
   await route.fulfill({json:{ticket,game,plan,objects,students:24,reply:'Propuesta de prueba',warning:'',source,providerUsed:'gemini'}});
 });
 try{
   await p.locator('[data-view=video-ai]').click();
   const form=p.locator('#videoAiForm');
   for(const link of ['https://www.facebook.com/share/r/1dVigQa3VJ/','https://www.instagram.com/reel/Abc123/','https://vm.tiktok.com/Zxyz/']){
     await form.locator('[name=url]').fill(link);
     assert.equal(await form.locator('[name=kind]').inputValue(),'social');
     assert.ok(await form.locator('[name=file]').isVisible());
     assert.ok(await form.locator('[name=authorized]').isVisible());
   }
   await form.locator('[name=url]').fill('https://youtu.be/'+key);
   assert.equal(await form.locator('[name=kind]').inputValue(),'youtube');
   assert.equal(await form.locator('[name=file]').isVisible(),false);
   await form.locator('[data-metadata]').filter({hasText:'Canal de prueba'}).waitFor();
   assert.match(await form.locator('[name=attribution]').inputValue(),/Canal de prueba/);
   await form.locator('[name=consent]').check();
   await form.getByRole('button',{name:'Analizar vídeo y crear juego'}).click();
   const dialog=p.locator('dialog.video-ai-review');
   await dialog.waitFor();
   await dialog.getByText('Guardar juego, vídeo y representación',{exact:true}).click();
   await dialog.getByText('Revisa la ficha y la vista previa antes de guardar.').waitFor();
   await dialog.locator('input[type=checkbox]').check();
   await dialog.getByText('Guardar juego, vídeo y representación',{exact:true}).click();
   await p.locator('#gameDialog').waitFor({state:'visible',timeout:15000});
   assert.ok((await p.locator('#gameDialog').textContent()).includes(title));
   assert.ok((await p.locator('#gameDialog').textContent()).includes('LUDO Studio · 1 representaciones'));
   await p.locator('#gameDialog').getByRole('button',{name:'Crear circuito sin IA'}).click();
   const circuitDialog=p.locator('dialog.video-ai-review').filter({hasText:'Circuito editable sin IA'});
   await circuitDialog.waitFor();
   assert.equal(await circuitDialog.locator('[name=students]').inputValue(),'24');
   assert.equal(await circuitDialog.locator('[name=ball]').inputValue(),'6');
   assert.equal(await circuitDialog.locator('[name=disc]').inputValue(),'0');
   await circuitDialog.getByRole('button',{name:'Cancelar',exact:true}).click();
   await circuitDialog.waitFor({state:'detached'});
   await p.evaluate(()=>gameDialog.close());
   assert.equal(called,1);
   assert.ok(await peer.evaluate(()=>syncNow()));
   const saved=await peer.evaluate(id=>({game:games.find(g=>g.id===id),scene:window.studioSync.collect().find(r=>r.data?.gameId===id)}),'video-'+key);
   assert.equal(saved.game.videoUrl,source.url);assert.equal(saved.game.needsReview,true);
   assert.deepEqual(saved.game.groupings,['Parejas']);
   assert.equal(saved.scene.data.objects.length,42);
   // A newly saved video is discoverable by its platform without restarting.
   await p.locator('[data-view=library]').click();
   await p.evaluate(({title})=>{clearAllFilters();document.querySelector('#sourceFilters input[value="YouTube"]').checked=true;document.querySelector('#search').value=title;renderGames()},{title});
   assert.equal(await p.locator('#gameGrid .game-card').count(),1);
   assert.equal(await p.locator('#gameGrid .game-card').getAttribute('data-id'),'video-'+key);
   const classification=await p.evaluate(()=>{
     const fixture={id:'video-fixture',source:'Facebook · Vídeo autorizado · Cuenta publicada: Danillo Mariano',videoSource:'https://www.facebook.com/share/r/abc'};
     return {label:sourceLabel(fixture),options:sourceOptions(),book:sourceLabel({id:'book',source:'Manual de juegos',videoUrl:'https://youtu.be/AbCdEf12345'})}
   });
   assert.equal(classification.label,'Facebook');
   assert.equal(classification.book,'Manual de juegos');
   for(const name of ['Facebook','Instagram','TikTok','YouTube'])assert.ok(classification.options.includes(name));
   const buckets=await p.evaluate(()=>{
     const g={id:'video-classify',age:'8 a 10 años',course:'3.º a 5.º de Primaria',material:'2 pelotas, 10 conos y 2 picas',space:'gimnasio o patio',groupings:['Filas por equipos'],objectives:['Coordinación óculo-manual y conducción de balón']};
     return {materials:materialTags(g.material),ages:ageBuckets(g),space:spaceBuckets(g),groups:groupingValues(g),objectives:objectiveValues(g)};
   });
   assert.deepEqual(buckets.materials,['Balones/pelotas','Conos','Picas']);
   assert.deepEqual(await p.evaluate(()=>materialTags('10 conos chinos, 4 conos, 2 pelotas')),['Balones/pelotas','Conos','Chinos']);
   assert.deepEqual(await p.evaluate(()=>materialTags('10 conos bajos')),['Chinos']);
   assert.equal(await p.locator('[data-add=chino]').count(),1);
   assert.deepEqual(buckets.ages,['3.º-4.º Primaria','5.º-6.º Primaria']);
   assert.deepEqual(buckets.space,['Interior','Exterior']);
   assert.deepEqual(buckets.groups,['Pequeños grupos']);
   assert.deepEqual(buckets.objectives,['Coordinación','Conducción y manejo']);
   await p.evaluate(()=>clearAllFilters());
   console.log('OK video AI simulated analysis, review, real atomic commit, peer sync and source filters');
 }finally{await p.unroute(pattern);await p.unroute(metadataPattern)}
};
