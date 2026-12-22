const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage({viewport:{width:1280,height:900}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
   await page.addInitScript(()=>localStorage.setItem('motorlab_sessions',JSON.stringify([{id:'production-sentinel',name:'Production sentinel'}])));
   await page.goto('http://127.0.0.1:8765/');
   await page.waitForFunction(()=>window.catalogReady&&document.querySelector('#ludoAiView .studio-recent'),{},{timeout:60000});
   await page.locator('[data-view=home]').click();
   await page.locator('#homeGames').waitFor({state:'visible'});
   assert.ok(Number(await page.locator('#homeGames').textContent())>0);
   assert.equal(await page.locator('#homeSessions').textContent(),'0');
   // The library must not request full video files just to draw a thumbnail.
   assert.deepEqual(await page.evaluate(()=>{
     const host=document.createElement('div');
     const original=window.renderVideoFrame;
     let previewRequests=0;
     window.renderVideoFrame=()=>{previewRequests++};
     try{
       hydrateVideoThumbnail(host,'/media/videos/test.mp4');
       const withoutPoster=host.textContent.includes('Pulsa para reproducir');
       const img=document.createElement('img');
       Object.defineProperty(img,'complete',{value:false});
       host.replaceChildren(img);
       hydrateVideoThumbnail(host,'/media/videos/test.mp4');
       const posterPreserved=host.contains(img);
       img.dispatchEvent(new Event('error'));
       return {withoutPoster,posterPreserved,failedPoster:host.textContent.includes('Pulsa para reproducir'),previewRequests,videoCount:host.querySelectorAll('video').length};
     }finally{window.renderVideoFrame=original}
   }),{withoutPoster:true,posterPreserved:true,failedPoster:true,previewRequests:0,videoCount:0});

   // A visible video with no poster must fetch only a small authenticated image.
   // Serve a real local fixture instead of intercepting the request: WebKit
   // may bypass Playwright routing for requests from a service-worker client.
   const fs=require('node:fs'),path=require('node:path');
   const dir=path.resolve('motorlab'),fixture=path.join(dir,'thumbnail');
   const existed=fs.existsSync(dir);
   if(!existed)fs.mkdirSync(dir);
   let created=false;
   try{
    fs.writeFileSync(fixture,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAJCAIAAAC0SDtlAAAAF0lEQVR4nGMUqchjIAUwkaR6VAOtNAAAvaUBDMNoVeMAAAAASUVORK5CYII=','base64'),{flag:'wx'});
    created=true;
    let videoRequests=0;
    page.on('request',req=>{if(new URL(req.url()).pathname==='/media/videos/ludo-thumb-test.mp4')videoRequests++});
    await page.evaluate(()=>{
      const host=document.createElement('div');host.id='thumb-test';host.style.cssText='position:fixed;top:80px;left:8px;width:180px;height:110px;z-index:10000';document.body.append(host);
      hydrateVideoThumbnail(host,'/media/videos/ludo-thumb-test.mp4');
    });
    try{await page.waitForFunction(()=>document.querySelector('#thumb-test img')?.naturalWidth===16)}
    catch(err){console.log(engine.name(),'thumbnail diagnostics',await page.evaluate(()=>({html:document.querySelector('#thumb-test')?.outerHTML,queue:thumbnailQueue.length,busy:thumbnailBusy,endpoint:localThumbnail('/media/videos/ludo-thumb-test.mp4')})));throw err}
    assert.equal(videoRequests,0);
    assert.equal(await page.locator('#thumb-test video').count(),0);
    assert.match(await page.locator('#thumb-test img').getAttribute('src'),/\/motorlab\/thumbnail\?file=ludo-thumb-test\.mp4$/);
    await page.evaluate(()=>document.querySelector('#thumb-test').remove());
   }finally{if(created)fs.unlinkSync(fixture);if(!existed)fs.rmdirSync(dir)}
   // Older manual and imported cards must remain discoverable by origin.
   assert.deepEqual(await page.evaluate(()=>[
     {id:'manual-test',manual:true,source:'Creación propia'},
     {id:'legacy-test',source:'Creación original mediante IA',manual:true},
     {id:'legacy-video',videoSource:'https://www.facebook.com/reel/123'},
     {id:'video-test',source:'YouTube · LUDO Vídeo IA'},
     {id:'ordinary',source:'Manual de juegos'},
     {id:'bad-host',videoSource:'https://facebook.com.invalid/reel/123'}
   ].map(g=>[...gameCreationOrigins(g)].sort())),[['own'],['ai'],['facebook'],['video','youtube'],[],[]]);
   assert.equal(await page.locator('#filters [data-field=creation] option[value=own]').count(),1);
   assert.equal(await page.locator('#filters [data-field=creation] option[value=facebook]').count(),1);

   await page.locator('[data-home-view=ai]').click();
   await page.locator('#ludoAiView').waitFor({state:'visible'});
   const planner=page.locator('#ludoAiView .studio-recent').filter({has:page.locator('[name=grade]')});
   // Extended inventory, legacy aliases and explicit quantities in both browsers.
   assert.deepEqual(await page.evaluate(()=>{
     const game={material:"Cuerdas.",space:"Exterior",description:"Una comba por alumno"};
     const counts=(g,n,s)=>window.sessionEquipment(g,n,s,"Exterior");
     return [
       counts(game,24,{cuerdas:24}),
       counts(game,24,{cuerdas:23}),
       counts({material:"Balón / pelota",space:"Exterior"},24,{pelota:1}),
       counts({material:"dos conos y tres conos",space:"Exterior"},24,{cono:4})
     ];
   }),[{cuerda:24},null,{pelota:1},null]);
   const guided=page.locator('#ludoStructuredSession');
   assert.equal(await guided.locator('[name=avoidElimination]').isChecked(),true);
   await guided.locator('[name=effort]').selectOption('Media');
   await guided.locator('[name=grouping]').selectOption('Parejas');
   await guided.locator('[name=contents]').fill('Equilibrio');
   await guided.locator('[name=age]').fill('9');
   await guided.locator('summary').click();
   await guided.locator('[name=prompt]').fill('Saltos');
   await guided.locator('[name=required][value=cuerda]').check();
   await guided.locator('button[type=submit]').click();
   assert.match(await guided.locator('[role=status]').textContent(),/materiales obligatorios/);
   await guided.locator('[name=required][value=cuerda]').uncheck();
   await guided.locator('summary').click();
   await planner.locator('[name=grade]').selectOption('5');
   await planner.locator('[name=objectives]').fill('Coordinación, agilidad, saltos y cooperación');
   await planner.locator('[name=requireHoops]').check();
   await planner.locator('[name=requireBalls]').check();
   await planner.locator('form button[type=submit], form button.primary').click();
   const outcome=await planner.locator('[role=status]').textContent();
   console.log(engine.name()+' real catalog planner: '+outcome);
   if(await planner.locator('[data-review]').isVisible()){
    await planner.locator('[data-review]').click();
    const proposal=JSON.parse(await page.locator('#dataToolsJson').inputValue());
    assert.equal(proposal.sessions.length,1);
    const entries=proposal.sessions[0].games;
    assert.equal(entries.length,4);
    assert.equal(entries.reduce((sum,g)=>sum+Number(g.minutes),0),45);
    assert.equal(new Set(entries.map(g=>g.id)).size,4);
    assert.ok(await page.evaluate(ids=>ids.every(id=>games.some(g=>g.id===id)),entries.map(g=>g.id)));
    await page.locator('#closeDataTools').click();
   }else{assert.match(outcome,/No se encontró una combinación/)}
   await planner.locator('[name=planType]').selectOption('unit');
   await planner.locator('[name=unitName]').fill('Coordinación y cooperación');
   await planner.locator('[name=unitCount]').fill('12');
   await planner.locator('[name=unique]').check();
   await planner.locator('form button.primary').click();
   const unitOutcome=await planner.locator('[role=status]').textContent();
   console.log(engine.name()+' 12-session unit: '+unitOutcome);
   if(await planner.locator('[data-review]').isVisible()){
    await planner.locator('[data-review]').click();
    const p=JSON.parse(await page.locator('#dataToolsJson').inputValue());
    assert.equal(p.units.length,1);
    assert.equal(p.sessions.length,12);
    const ids=p.sessions.flatMap(s=>s.games.map(g=>g.id));
    assert.equal(ids.length,48);
    assert.equal(new Set(ids).size,48);
    assert.ok(p.sessions.every(s=>s.unitId===p.units[0].id&&s.games.length===4&&s.games.reduce((a,g)=>a+Number(g.minutes),0)===45));
    assert.ok(await page.evaluate(ids=>ids.every(id=>games.some(g=>g.id===id)),ids));
    await page.locator('#closeDataTools').click();
   }else{assert.match(unitOutcome,/No se encontró una combinación/);console.log('UNIT CAPACITY NOT MET: '+unitOutcome)}
   await planner.locator('[name=requireHoops]').uncheck();
   await planner.locator('[name=requireBalls]').uncheck();
   await planner.locator('[name=repeatCool]').check();
   await planner.locator('form button.primary').click();
   assert.ok(await planner.locator('[data-review]').isVisible(),await planner.locator('[role=status]').textContent());
   await planner.locator('[data-review]').click();
   const unit=JSON.parse(await page.locator('#dataToolsJson').inputValue());
   assert.equal(unit.sessions.length,12);
   const active=unit.sessions.flatMap(s=>s.games.slice(0,-1).map(g=>g.id));
   assert.equal(new Set(active).size,36);
   assert.ok(unit.sessions.every(s=>s.games.reduce((a,g)=>a+Number(g.minutes),0)===45));
   await page.locator('#closeDataTools').click();
   await page.locator('[data-view=studio]').click();
   await page.locator('#studioView').waitFor({state:'visible'});
   for(const kind of ['alumno','aro','balon','cono'])await page.locator('[data-add='+kind+']').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),4);
   // The default playback uses the bundled, same-origin Three.js module.
   const studio=page.locator('#studioView');
   assert.equal(await studio.locator('[data-render-mode]').inputValue(),'3d');
   const supportsWebGL=await page.evaluate(()=>{const canvas=document.createElement('canvas');const gl=canvas.getContext('webgl2')||canvas.getContext('webgl');if(!gl)return false;gl.getExtension('WEBGL_lose_context')?.loseContext();return true});
   await studio.locator('[data-add=chino]').click();
   await studio.locator('[data-object-picker]').selectOption({index:1});
   await studio.locator('[data-cue-action]').selectOption('jump');
   await studio.locator('[data-cue-from]').fill('10');
   await studio.locator('[data-cue-to]').fill('35');
   await studio.locator('[data-cue-add]').click();
   assert.match(await studio.locator('[data-cue-list]').textContent(),/Saltar · 10–35/);
   await studio.locator('[data-cue-action]').selectOption('throw');
   await studio.locator('[data-cue-from]').fill('30');
   await studio.locator('[data-cue-to]').fill('50');
   await studio.locator('[data-cue-add]').click();
   assert.match(await studio.locator('[data-cue-status]').textContent(),/incompatibles en un canal/);
   assert.equal(await studio.locator('[data-cue-remove]').count(),1);
   await studio.locator('[data-cue-from]').fill('35');
   await studio.locator('[data-cue-add]').click();
   assert.equal(await studio.locator('[data-cue-remove]').count(),2);
   await studio.locator('[data-cue-remove]').last().click();
   assert.equal(await studio.locator('[data-cue-remove]').count(),1);
   await studio.locator('[data-act=undo]').click();
   await studio.locator('[data-object-picker]').selectOption({index:1});
   assert.equal(await studio.locator('[data-cue-remove]').count(),2);
   await studio.locator('[data-waypoint-add]').click();
   const pupil=await studio.locator('[data-object-picker]').inputValue();
   const x=await studio.locator('[data-pos-x]').inputValue(),y=await studio.locator('[data-pos-y]').inputValue();
   await studio.locator('[data-object-picker]').selectOption({index:5});
   await studio.locator('[data-pos-x]').fill(x);
   await studio.locator('[data-pos-y]').fill(y);
   await studio.locator('[data-pos-apply]').click();
   await studio.locator('[data-carry-player]').selectOption(pupil);
   await studio.locator('[data-carry-from]').fill('0');
   await studio.locator('[data-carry-to]').fill('60');
   await studio.locator('[data-carry-add]').click();
   assert.match(await studio.locator('[data-carry-list]').textContent(),/0–60/);
   await studio.locator('[data-carry-from]').fill('50');
   await studio.locator('[data-carry-to]').fill('80');
   await studio.locator('[data-carry-add]').click();
   assert.match(await studio.locator('[data-carry-status]').textContent(),/solapado/);
   assert.equal(await studio.locator('[data-carry-remove]').count(),1);
   const carrier=studio.locator('[data-object="'+pupil+'"]'),carried=studio.locator('[aria-label^="chino "]');
   const translation=async locator=>(await locator.getAttribute('transform')).split(' rotate')[0];
   const scrub=async value=>studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},value);
   await scrub(300);
   assert.equal(await translation(carrier),await translation(carried));
   await scrub(600);
   const released=await translation(carried);
   await scrub(900);
   assert.equal(await translation(carried),released);
   assert.notEqual(await translation(carrier),released);
   await studio.locator('[data-reset]').click();
   await studio.locator('[data-play]').click();
   await page.waitForFunction(()=>Number(document.querySelector('#studioView [data-time]').value)>0,{},{timeout:10000});
   const canvas=studio.locator('.studio-3d-panel canvas');
   if(supportsWebGL){
     await canvas.waitFor({state:'visible',timeout:5000});
     assert.equal(await studio.locator('svg.studio-pitch').isVisible(),false);
     await studio.locator('[data-camera-3d]').selectOption('vertical');
     await studio.locator('[data-format-3d]').selectOption('portrait');
     const dimensions=await canvas.boundingBox();
     assert.ok(dimensions.height>dimensions.width);
     await studio.locator('[data-format-3d]').selectOption('wide');
     await studio.locator('[data-camera-3d]').selectOption('top');
     await studio.locator('[data-camera-3d]').selectOption('follow');
     await studio.locator('[data-follow-player]').selectOption(pupil);
     assert.equal(await studio.locator('[data-follow-player]').inputValue(),pupil);
     await studio.locator('[data-camera-3d]').selectOption('orbit');
     await studio.locator('[data-camera-3d]').selectOption('wide');
   }else{
     assert.equal(await studio.locator('svg.studio-pitch').isVisible(),true);
     assert.match(await studio.locator('.studio-status').textContent(),/3D no disponible/);
   }
   await studio.locator('[data-reset]').click();
   await studio.locator('svg.studio-pitch').waitFor({state:'visible'});
   await studio.locator('[data-render-mode]').selectOption('2d');
   await studio.locator('[data-object-picker]').selectOption({index:1});
   await studio.locator('[data-act=clearpath]').click();
   await studio.locator('[data-object-picker]').selectOption({index:5});
   await studio.locator('[data-object-delete]').click();
   assert.equal(await studio.locator('[data-object]').count(),4);
   await studio.locator('[data-object-picker]').selectOption({index:4});

   await page.locator('[data-act=duplicate]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),5);
   await page.locator('[data-act=delete]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),4);
   await page.locator('[data-act=undo]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),5);
   await page.locator('[data-add=pica]').click();
   await page.locator('[data-act=undo]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),5);
   await page.locator('[data-act=redo]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),6);
   await page.locator('#studioView [data-object-picker]').selectOption({index:1});
   await page.locator('#studioView [data-turn]').click();
   await page.locator('#studioView [data-grow]').click();
   await page.locator('#studioView [data-waypoint-add]').click();
   const animated=page.locator('#studioView [data-object][transform*="rotate(15)"]').first();
   const initial=await animated.getAttribute('transform');
   await page.locator('#studioView [data-play]').click();
   await page.waitForFunction(t=>document.querySelector('#studioView [data-object][transform*="rotate(15)"]')?.getAttribute('transform')!==t,initial,{timeout:4000});
   // Removing a wrong object must not destroy another object's animation or reset time.
   await page.locator('#studioView [data-reset]').click();
   await page.locator('[data-add=chino]').click();
   const marker=page.locator('#studioView [aria-label^="chino "]');
   const markerId=await marker.getAttribute('data-object');
   const beforePaths=await page.locator('#studioView .paths').innerHTML();
   await page.locator('#studioView [data-time]').evaluate(el=>{el.value='500';el.dispatchEvent(new Event('input',{bubbles:true}))});
   const mid=await animated.getAttribute('transform');
   assert.notEqual(mid,initial);
   await page.locator('#studioView [data-object-picker]').selectOption(markerId);
   await page.locator('#studioView [data-object-delete]').click();
   assert.equal(await marker.count(),0);
   assert.equal(await page.locator('#studioView [data-time]').inputValue(),'500');
   assert.equal(await animated.getAttribute('transform'),mid);
   assert.equal(await page.locator('#studioView .paths').innerHTML(),beforePaths);
   await page.locator('#studioView [data-act=undo]').click();
   assert.equal(await marker.count(),1);
   assert.equal(await page.locator('#studioView [data-time]').inputValue(),'500');
   await page.locator('#studioView [data-object-picker]').selectOption(markerId);
   await page.locator('#studioView svg').first().focus();
   await page.keyboard.press('Delete');
   assert.equal(await marker.count(),0);
   assert.equal(await page.locator('#studioView [data-time]').inputValue(),'500');
   await page.locator('#studioView [data-play]').click();
   await page.waitForFunction(()=>Number(document.querySelector('#studioView [data-time]').value)>500);
   await page.locator('#studioView [data-reset]').click();
   assert.equal(await animated.getAttribute('transform'),initial);
   await page.locator('#studioView [data-object-picker]').selectOption({index:1});
   await page.locator('#studioView [data-close]').click();
   const file=page.waitForEvent('download');
   await page.locator('#studioView [data-svg]').click();
   assert.equal((await file).suggestedFilename(),'ludomundo.svg');
   await page.locator('#studioView [data-game]').selectOption({index:1});
   await page.locator('#studioView [data-name]').fill('Smoke test');
   await page.locator('#studioView [data-save]').click();
   assert.match(await page.locator('#studioView [data-list]').textContent(),/Smoke test/);
   await page.reload();
   await page.waitForFunction(()=>window.catalogReady);
   await page.locator('[data-view=studio]').click();
   assert.match(await page.locator('#studioView [data-list]').textContent(),/Smoke test/);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('motorlab_sessions'))[0].id),'production-sentinel');
   // Generated choreography is reviewed, imported with fresh IDs, and saved.
   await page.evaluate(()=>window.reviewStudioDiagram({
    format:'ludomundo-diagram-v1',gameId:'120j-001',
    items:[{kind:'blue',x:100,y:100,path:[{x:200,y:100}]},{kind:'disc',x:100,y:100,path:[]}],
    actions:[{player:0,action:'pick',from:0,to:10},{player:0,action:'run',from:10,to:100}],
    transports:[{item:1,player:0,from:0,to:50}]
   }));
   await studio.locator('[data-ai-apply]').click();
   await studio.locator('[data-name]').fill('Coreografia 3D');
   await studio.locator('details:has([data-presentation-title]) summary').click();
   await studio.locator('[data-presentation-title]').fill('Relevo de prueba');
   await studio.locator('[data-presentation-text]').fill('Comienza el juego');
   await studio.locator('[data-presentation-blue]').fill('0');
   await studio.locator('[data-presentation-red]').fill('0');
   await studio.locator('[data-presentation-add]').click();
   await studio.locator('[data-presentation-at]').fill('50');
   await studio.locator('[data-presentation-text]').fill('Entrega del material');
   await studio.locator('[data-presentation-blue]').fill('1');
   await studio.locator('[data-presentation-add]').click();
   assert.equal(await studio.locator('[data-presentation-remove]').count(),2);
   const subtitleDownload=page.waitForEvent('download');
   await studio.locator('[data-subtitles-3d]').click();
   const subtitles=await subtitleDownload;
   assert.equal(subtitles.suggestedFilename(),'ludomundo-subtitulos.srt');
   const srt=require('node:fs').readFileSync(await subtitles.path(),'utf8');
   assert.match(srt,/00:00:00,000 --> 00:00:03,000/);
   assert.match(srt,/Comienza el juego/);
   assert.match(srt,/Entrega del material/);
   await studio.locator('[data-save]').click();
   const generatedScene=await page.evaluate(()=>window.studioSync.collect().find(r=>r.data?.name==='Coreografia 3D')?.data);
   assert.equal(generatedScene.objects.length,2);
   assert.deepEqual(generatedScene.presentation,{title:'Relevo de prueba',cues:[
    {at:0,text:'Comienza el juego',blue:0,red:0},
    {at:50,text:'Entrega del material',blue:1,red:0}
   ]});
   assert.deepEqual(generatedScene.objects[0].motionCues.map(c=>c.action),['pick','run']);
   assert.equal(generatedScene.objects[1].carryCues[0].player,generatedScene.objects[0].id);
   assert.notEqual(generatedScene.objects[0].id,0);
   await studio.locator('[data-object-picker]').selectOption(String(generatedScene.objects[1].id));
   assert.match(await studio.locator('[data-carry-list]').textContent(),/0–50/);
   // RC45 layout, material quantities, timed relay and undo.
   await page.evaluate(()=>{
    const original=window.confirm;window.confirm=()=>true;
    try{window.dispatchEvent(new CustomEvent('ludomundo:studio-layout',{detail:{
     gameId:'120j-001',students:6,grouping:'Parejas',materialPlan:{items:[{kind:'aro',n:3}],pending:false}
    }}))}finally{window.confirm=original}
   });
   assert.equal(await studio.locator('[data-presentation-title]').inputValue(),'');
   assert.equal(await studio.locator('[data-presentation-remove]').count(),0);
   assert.equal(await studio.locator('[data-object]').count(),9);
   assert.equal(await studio.locator('[data-ai-students]').inputValue(),'6');
   assert.match(await studio.locator('[data-ai-notes]').inputValue(),/Parejas/);
   assert.equal(await studio.locator('[data-quantity=hoop]').inputValue(),'3');
   assert.equal(await studio.locator('[data-quantity=ball]').inputValue(),'0');
   assert.match(await studio.locator('[data-feedback]').textContent(),/2 \+ 2 \+ 2/);
   await studio.locator('[data-multiple]').check();
   for(const i of [0,1])await studio.locator('[data-object]').nth(i).click();
   await studio.locator('[data-motion]').selectOption('relay');
   await studio.locator('[data-template]').click();
   assert.match(await studio.locator('[data-feedback]').textContent(),/editables · 2/);
   await studio.locator('[data-speed]').selectOption('0.5');
   await studio.locator('[data-loop]').check();
   await studio.locator('[data-name]').fill('RC45');
   await studio.locator('[data-save]').click();
   const saved=await page.evaluate(()=>window.studioSync.collect().find(r=>r.data?.name==='RC45')?.data);
   assert.deepEqual([saved.objects[0].end,saved.objects[1].start,saved.speed,saved.loop],[50,50,0.5,true]);
   const animationDownload=page.waitForEvent('download');
   await studio.locator('[data-animated-svg]').click();
   const exported=await animationDownload;
   assert.equal(exported.suggestedFilename(),'ludomundo-animacion.svg');
   const xml=require('node:fs').readFileSync(await exported.path(),'utf8');
   const motion=await page.evaluate(xml=>{
     const doc=new DOMParser().parseFromString(xml,'image/svg+xml');
     if(doc.querySelector('parsererror'))throw Error('SVG no válido');
     return [...doc.querySelectorAll('animateMotion')].map(n=>[
       n.getAttribute('keyTimes'),n.getAttribute('keyPoints'),n.getAttribute('dur'),
       n.getAttribute('repeatCount'),n.getAttribute('path')
     ]);
   },xml);
   assert.equal(motion.length,2);
   assert.deepEqual(motion.map(row=>row.slice(0,4)),[
     ['0;0.5;1','0;1;1','12s','indefinite'],
     ['0;0.5;1','0;0;1','12s','indefinite']
   ]);
   assert.ok(motion.every(row=>row[4].startsWith('M0 0 L')));
   assert.doesNotMatch(xml,/<script[ >]/i);
   await studio.locator('[data-act=undo]').click();
   assert.equal(await studio.locator('.paths polyline').count(),0);
   await studio.locator("[data-all-players]").click();
   await studio.locator("[data-angle-exact]").fill("-30");
   await studio.locator("[data-scale-exact]").fill("1.2");
   await studio.locator("[data-set-appearance]").click();
   assert.equal(await studio.locator('[data-object][transform*="rotate(330) scale(1.2)"]').count(),6);
   const checks=await page.evaluate(async()=>{
     const original=window.confirm;
     let prompts=0;
     window.confirm=()=>{prompts++;return true};
     try{
       const data={format:'ludomundo-chat-import-v1',sessions:[{id:'alpha-s',name:'Sesión',unitId:'alpha-u',games:[games[0].id]}],
         units:[{id:'alpha-u',name:'Unidad',sessionOrder:['alpha-s']}]};
       const run=async payload=>{
         document.querySelector('#dataToolsJson').value=JSON.stringify(payload);
         await importChatImportData();
         return document.querySelector('#dataToolsStatus').textContent;
       };
       const missing=await run({...data,units:[]});
       const broken=await run({...data,sessions:[]});
       await run(data);
       const state=()=>JSON.stringify([savedSessions,units,localStorage.getItem(KEYS.sessions),localStorage.getItem(KEYS.units)]);
       const before=state();
       await new Promise(resolve=>setTimeout(resolve,30));
       const repeated=await run(data);
       const conflict=await run({...data,sessions:[],units:[{id:'alpha-x',name:'Otra',sessionOrder:['alpha-s']}]});
       return [missing,broken,repeated,conflict,prompts,before===state(),savedSessions.find(s=>s.id==='alpha-s')?.unitId];
     }finally{window.confirm=original}
   });
   assert.match(checks[0],/Falta la unidad/);
   assert.match(checks[1],/Falta una sesión/);
   assert.match(checks[2],/Sin cambios/);
   assert.match(checks[3],/otra unidad/);
   assert.deepEqual(checks.slice(4),[1,true,'alpha-u']);
   // Opening a session must bring its editor into view, including on narrow screens.
   await page.setViewportSize({width:390,height:844});
   await page.locator('[data-view=home]').click();
   await page.locator('#homeRecent').getByRole('button',{name:'Sesión',exact:true}).click();
   assert.equal(await page.locator('#sessionName').inputValue(),'Sesión');
   await page.waitForFunction(()=>{
     const title=document.querySelector('#builderView .builder-title').getBoundingClientRect();
     const top=document.querySelector('.topbar').getBoundingClientRect().bottom;
     return title.top>=top-2&&title.top<top+80;
   });
   await page.locator('#savedList .saved-card').filter({hasText:'Sesión'}).getByRole('button',{name:'Abrir',exact:true}).click();
   await page.waitForFunction(()=>{
     const title=document.querySelector('#builderView .builder-title').getBoundingClientRect();
     const top=document.querySelector('.topbar').getBoundingClientRect().bottom;
     return title.top>=top-2&&title.top<top+80;
   });
   // Unit navigation must reveal the filtered list heading, and opening a
   // linked session must reveal its editor even when the list is above it.
   await page.locator('[data-view=units]').click();
   await page.locator('#unitsList [data-unit-id="alpha-u"] [data-a=open]').click();
   const unitHeading=page.locator('#savedList [data-unit-sessions] h3');
   assert.match(await unitHeading.textContent(),/Unidad · 1 sesiones/);
   await page.waitForFunction(()=>{
     const title=document.querySelector('#savedList [data-unit-sessions]').getBoundingClientRect();
     const top=document.querySelector('.topbar').getBoundingClientRect().bottom;
     return title.top>=top-2&&title.top<top+80;
   });
   await page.evaluate(()=>renderSaved());
   assert.equal(await page.locator('#savedList .saved-card').count(),1);
   await page.locator('#savedList [data-act=load]').click();
   assert.equal(await page.locator('#sessionName').inputValue(),'Sesión');
   await page.waitForFunction(()=>{
     const title=document.querySelector('#builderView .builder-title').getBoundingClientRect();
     const top=document.querySelector('.topbar').getBoundingClientRect().bottom;
     return title.top>=top-2&&title.top<top+80;
   });
   await page.locator('#savedList').getByRole('button',{name:'Ver todas las sesiones'}).click();
   assert.equal(await unitHeading.count(),0);
   for(const width of [390,820,1440]){
     await page.setViewportSize({width,height:900});
     for(const view of ['library','studio','ai','builder','units','video-ai','home']){
       await page.locator('[data-view='+view+']').click();
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'desbordamiento horizontal en '+view+' a '+width+' px');
     }
   }
   await page.setViewportSize({width:1280,height:900});
   assert.deepEqual(errors,[]);
   const review=await browser.newPage();
   await review.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8765/')?r.continue():r.abort());
   await review.goto('http://127.0.0.1:8765/');
   await review.waitForFunction(()=>window.catalogReady&&document.querySelector('#ludoAiInput'));
   await review.evaluate(()=>switchView('ai'));
   await require('./library-fields.cjs')(review);
   await require('./chatgpt-text.cjs')(review);
   await require('./ai-review.cjs')(review);
   console.log(engine.name()+': smoke checks passed');
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
