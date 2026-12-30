const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(()=>window.catalogReady&&window.reviewStudioDiagram);
  await page.evaluate(()=>window.reviewStudioDiagram({
   format:'ludomundo-diagram-v1',gameId:'120j-001',
   items:[
    {kind:'blue',x:120,y:140,path:[{x:210,y:140},{x:350,y:180}]},
    {kind:'red',x:380,y:140,path:[{x:300,y:140}]},
    {kind:'blue',x:200,y:200,path:[]},{kind:'red',x:390,y:200,path:[]},
    {kind:'disc',x:120,y:140,path:[]},{kind:'cone',x:350,y:180,path:[]},
    {kind:'hoop',x:250,y:160,path:[]},{kind:'ball',x:200,y:200,path:[{x:390,y:200}],start:25,end:75,passLink:{from:2,to:3}},
    {kind:'blue',x:120,y:280,path:[]},{kind:'ball',x:120,y:280,path:[]},
    {kind:'red',x:250,y:300,path:[{x:450,y:300}]},{kind:'ball',x:250,y:300,path:[]},
    {kind:'blue',x:400,y:60,path:[]},{kind:'goal',x:550,y:60,angle:90,path:[]},
    {kind:'ball',x:400,y:60,path:[{x:550,y:60}],start:25,end:65,shotLink:{from:12,goal:13,style:'kick'}},
    {kind:'red',x:50,y:330,path:[{x:140,y:330}]},{kind:'cone',x:95,y:330,path:[]}
   ],
   actions:[{player:0,action:'pick',from:0,to:10},{player:0,action:'run',from:10,to:100},
            {player:1,action:'jump',from:30,to:55},{player:8,action:'bounce',from:0,to:100},{player:10,action:'dribble',from:0,to:100},{player:12,action:'kick',from:10,to:40},{player:15,action:'hurdle',from:30,to:70}],
   transports:[{item:4,player:0,from:0,to:75},{item:9,player:8,from:0,to:100},{item:11,player:10,from:0,to:100}]
  }));
  const studio=page.locator('#studioView');
  await studio.locator('[data-ai-apply]').click();
  await studio.locator('details:has([data-presentation-title]) summary').click();
  await studio.locator('[data-presentation-title]').fill('LUDO Studio · demostración técnica');
  await studio.locator('[data-presentation-text]').fill('Recogida y desplazamiento');
  await studio.locator('[data-presentation-blue]').fill('0');
  await studio.locator('[data-presentation-red]').fill('0');
  await studio.locator('[data-presentation-add]').click();
  await studio.locator('[data-presentation-at]').fill('75');
  await studio.locator('[data-presentation-text]').fill('Entrega del material');
  await studio.locator('[data-presentation-blue]').fill('1');
  await studio.locator('[data-presentation-add]').click();
  await studio.locator('[data-play]').click();
  const panel=studio.locator('.studio-3d-panel');
  const canvas=panel.locator('canvas');
  await canvas.waitFor({state:'visible',timeout:15000});
  assert.equal(await studio.locator('svg.studio-pitch').isVisible(),false);
  fs.mkdirSync('studio-preview',{recursive:true});
  async function snapshot(time,file,camera,format){
   await studio.locator('[data-camera-3d]').selectOption(camera);
   if(format)await studio.locator('[data-format-3d]').selectOption(format);
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},time);
   await page.waitForFunction(()=>{const p=document.querySelector('.studio-3d-panel'),c=p.querySelector('canvas');return Math.abs(c.width/c.height-p.clientWidth/p.clientHeight)<.02});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   await canvas.screenshot({path:'studio-preview/'+file+'.png'});
  }
  await panel.evaluate(p=>{p.dataset.inspectFeet="1";p.dataset.inspectFaces="1"});
  await snapshot(50,'01-recogida','wide','wide');
  const grounded=await panel.evaluate(p=>({min:Number(p.dataset.actualFootMin),max:Number(p.dataset.actualFootMax)}));
  const pickingFace=await panel.evaluate(p=>JSON.parse(p.dataset.faces)[0]);
  assert.ok(pickingFace.smile<.8&&pickingFace.gaze.every(y=>y<0),"Pickup expression did not focus");
  assert.equal(pickingFace.mouthOpen,false);
  // El GLB realista v0.8 tiene articulación de tobillo: la planta puede rozar el plano unos centímetros.
  assert.ok(grounded.min>=-.05&&grounded.max<=.07,JSON.stringify(grounded));
  await snapshot(425,'05-salto','follow','wide');
  const airborne=await panel.evaluate(p=>({min:Number(p.dataset.actualFootMin),max:Number(p.dataset.actualFootMax)}));
  assert.ok(airborne.min>=-.015&&airborne.max>.32,JSON.stringify(airborne));
  await panel.evaluate(p=>{delete p.dataset.inspectFeet;p.dataset.inspectPass="1"});
  const passAt=async t=>{
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
   return await panel.evaluate(p=>JSON.parse(p.dataset.passPositions)[0]);
  };
  const ready=await passAt(200),flight=await passAt(500),received=await passAt(800);
  assert.ok(ready&&flight&&received,"Pass references lost during draft ID remap");
  assert.ok(ready.x<flight.x&&flight.x<received.x,JSON.stringify({ready,flight,received}));
  assert.ok(ready.y>.5&&received.y>.5&&flight.y>ready.y+.2,JSON.stringify({ready,flight,received}));
  await panel.evaluate(p=>{delete p.dataset.inspectPass;p.dataset.inspectBallSkill="1"});
  const skillAt=async t=>{
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
   return await panel.evaluate(p=>JSON.parse(p.dataset.ballSkillPositions));
  };
  const top=await skillAt(286),ground=await skillAt(333),later=await skillAt(700);
  assert.equal(top.length,2);
  assert.ok(top[0].y>.30&&ground[0].y<.03,JSON.stringify({top,ground}));
  assert.ok(Math.abs(top[1].y)<.001&&Math.abs(later[1].y)<.001&&later[1].x>top[1].x+1,JSON.stringify({top,later}));
  await panel.evaluate(p=>{delete p.dataset.inspectBallSkill;p.dataset.inspectShot="1";p.dataset.inspectFeet="1"});
  const shotAt=async t=>{
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
   return await panel.evaluate(p=>({ball:JSON.parse(p.dataset.shotPositions)[0],max:Number(p.dataset.actualFootMax)}));
  };
  const set=await shotAt(200),shot=await shotAt(500),goal=await shotAt(800);
  assert.ok(set.ball.x<shot.ball.x&&shot.ball.x<goal.ball.x,JSON.stringify({set,shot,goal}));
  assert.ok(set.ball.y<.001&&shot.ball.y<.09&&goal.ball.y<.001,JSON.stringify({set,shot,goal}));
  assert.ok(shot.max>.6,JSON.stringify(shot));
  await panel.evaluate(p=>{delete p.dataset.inspectShot;delete p.dataset.inspectFeet});
  console.log("Verified low obstacle clearance and linked foot shot",JSON.stringify({set,shot,goal}));
  console.log("Verified hand bounce and ground-level foot dribble",JSON.stringify({top,ground,later}));
  console.log("Verified linked ball travels from sender to receiver at chest height",JSON.stringify({ready,flight,received}));
  console.log('Verified actual articulated shoe vertices: grounded and airborne',JSON.stringify({grounded,airborne}));
  assert.equal(await panel.getAttribute('data-venue'),'gym');
  assert.equal(await panel.getAttribute('data-contact-shadows'),'8');
  await snapshot(450,'06-pabellon-primer-plano','close','wide');
  const runningFace=await panel.evaluate(p=>JSON.parse(p.dataset.faces)[0]);
  assert.equal(runningFace.mouthOpen,true);
  await snapshot(50,'08-recogida-primer-plano','close','wide');
  assert.deepEqual(await panel.evaluate(p=>JSON.parse(p.dataset.faces)[0]),pickingFace);
  await panel.evaluate(p=>delete p.dataset.inspectFaces);
  assert.ok(await studio.locator('[data-follow-player]').isVisible());
  await studio.locator('[data-venue-3d]').selectOption('outdoor');
  assert.equal(await panel.getAttribute('data-venue'),'outdoor');
  await snapshot(450,'07-pista-exterior','wide','wide');
  await studio.locator('[data-venue-3d]').selectOption('simple');
  assert.equal(await panel.getAttribute('data-venue'),'simple');
  await studio.locator('[data-venue-3d]').selectOption('gym');
  await snapshot(450,'02-transporte','follow','wide');
  await snapshot(800,'03-entrega','group','portrait');
  await page.evaluate(()=>sessionStorage.setItem(KEYS.settings,'synthetic'));
  await page.route('**/api/studio/narration',route=>route.fulfill({status:200,contentType:'audio/wav',body:fs.readFileSync('studio-voice-test.wav')}));
  await studio.locator('[data-duration]').fill('6');
  await studio.locator('[data-export-voice]').check();
  const download=page.waitForEvent('download',{timeout:30000});
  await studio.locator('[data-record-3d]').click();
  const file=await download;
  const exported='studio-preview/'+file.suggestedFilename();
  await file.saveAs(exported);
  const probe=JSON.parse(require('node:child_process').execFileSync('ffprobe',['-v','error','-show_streams','-of','json',exported],{encoding:'utf8'}));
  assert.ok(probe.streams.some(s=>s.codec_type==='video'));
  assert.ok(probe.streams.some(s=>s.codec_type==='audio'));
  console.log('Verified video export contains both video and audio tracks.');
  // A small synthetic sequence exercises shot selection without changing the catalog.
  await page.evaluate(()=>window.reviewStudioDiagram({
    format:'ludomundo-diagram-v1',gameId:'120j-001',
    items:[
      {kind:'blue',x:90,y:100,path:[{x:190,y:100}],start:10,end:22},
      {kind:'red',x:245,y:170,path:[]},
      {kind:'blue',x:400,y:170,path:[]},
      {kind:'ball',x:245,y:170,path:[{x:400,y:170}],start:52,end:62,passLink:{from:1,to:2}}
    ],
    actions:[{player:0,action:'walk',from:10,to:22},{player:1,action:'jump',from:25,to:35}],
    transports:[]
  }));
  page.once('dialog',d=>d.accept());
  await studio.locator('[data-ai-apply]').click();
  await studio.locator('[data-duration]').fill('30');
  await studio.locator('[data-render-mode]').selectOption('3d');
  if(!await canvas.isVisible())await studio.locator('[data-play]').click();
  await canvas.waitFor({state:'visible',timeout:15000});
  await panel.evaluate(p=>p.dataset.inspectDirector='1');
  async function directorAt(t,file,format='wide'){
   await snapshot(t,file,'auto',format);
   return await panel.evaluate(p=>({mode:p.dataset.directorShot,ids:JSON.parse(p.dataset.directorIds),extent:Number(p.dataset.directorFrameExtent)}));
  }
  assert.equal((await directorAt(20,'09-auto-organizacion')).mode,'wide');
  const follow=await directorAt(150,'10-auto-seguimiento');
  assert.equal(follow.mode,'follow');assert.equal(follow.ids.length,1);assert.ok(follow.extent<1);
  const close=await directorAt(300,'11-auto-habilidad');
  assert.equal(close.mode,'close');assert.equal(close.ids.length,1);assert.ok(close.extent<1);
  const group=await directorAt(570,'12-auto-pase','portrait');
  assert.equal(group.mode,'group');assert.equal(group.ids.length,3);assert.ok(group.extent<1);
  assert.equal((await directorAt(950,'13-auto-final')).mode,'wide');
  assert.deepEqual(await directorAt(570,'14-auto-pase-repetido','portrait'),group);
  await panel.evaluate(p=>delete p.dataset.inspectDirector);
  console.log('Verified deterministic automatic director, group pass framing and portrait composition.',JSON.stringify({follow,close,group}));
  // A real catalogue entry, not a generated test game. Local demonstration
  // must be clearly attributed, keep both partners in frame and remain editable.
  page.once('dialog',d=>d.accept());
  await studio.getByRole('button',{name:'Demostración local de El espejo · sin IA'}).click();
  await canvas.waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(()=>document.querySelector('[data-play]').textContent.includes('Pausar'));
  assert.equal(await studio.locator('[data-camera-3d]').inputValue(),'auto');
  assert.match(await studio.locator('.studio-generation-status').innerText(),/8 alumnos, 4 parejas, 48 acciones coordinadas.*Sin Gemini/);
  assert.equal(await studio.locator('svg .objects [data-object]').count(),8);
  await panel.evaluate(p=>p.dataset.inspectDirector='1');
  await snapshot(260,'15-espejo-brazos','auto','wide');
  assert.equal(await panel.getAttribute('data-director-shot'),'close');
  assert.equal(JSON.parse(await panel.getAttribute('data-director-ids')).length,2);
  assert.ok(Number(await panel.getAttribute('data-director-frame-extent'))<1);
  await snapshot(580,'16-espejo-equilibrio','pair','wide');
  assert.ok(Number(await panel.getAttribute('data-director-frame-extent'))<1);
  // Timeline-derived poses and camera transitions must be deterministic.
  // Check both sides of the first automatic camera boundary (3/16).
  await panel.evaluate(p=>p.dataset.inspectMotion='1');
  async function seek(t){
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
   return await panel.evaluate(p=>({camera:JSON.parse(p.dataset.cameraPose),blend:Number(p.dataset.cameraBlend),motion:JSON.parse(p.dataset.motionPose)}));
  }
  await studio.locator('[data-camera-3d]').selectOption('auto');
  const before=await seek(187),after=await seek(188);
  assert.ok(Math.hypot(...before.camera.position.map((v,i)=>v-after.camera.position[i]))<.1,'Camera jumped at shot boundary');
  assert.ok(Math.abs(before.camera.span-after.camera.span)<.1,'Camera zoom jumped at shot boundary');
  const zoom=await seek(260);
  assert.ok(zoom.blend>.9&&zoom.camera.span<before.camera.span*.8,'Close view should progressively zoom into pair');
  const repeated=await seek(260);
  // Only head rotation shows floating-point noise on repeated seeks.
  assert.equal(repeated.motion.length,zoom.motion.length);
  const motion=repeated.motion.map((pose,i)=>{
   const expected=zoom.motion[i].head;
   assert.ok(Number.isFinite(pose.head)&&Number.isFinite(expected)&&
    Math.abs(pose.head-expected)<=1e-12,
    `Head rotation changed at frame 260 for actor ${i}: ${expected} -> ${pose.head}`);
   return {...pose,head:expected};
  });
  assert.deepEqual({...repeated,motion},zoom,'Camera and gesture must be timeline deterministic');
  // Arm movement uses physical time and holds, rather than a very slow
  // sinusoid across the entire cue. Check symmetric one-arm poses.
  const up=await seek(65),held=await seek(95),reach=await seek(240),balance=await seek(580);
  assert.ok(up.motion[0].arms.every(a=>a[0]<-2.4));
  assert.deepEqual(up.motion[0].arms,held.motion[0].arms);
  assert.ok(reach.motion[0].arms[0][0]<-1.6&&reach.motion[1].arms[1][0]<-1.6);
  assert.ok(balance.motion[0].legs[1][0]<-1&&balance.motion[1].legs[0][0]<-1);
  console.log('Verified physical-time arm holds, mirrored limbs, deterministic camera blends and progressive zoom.');
  await studio.getByRole('button',{name:'Ir a generación con IA'}).click();
  assert.ok(await studio.locator('[data-ai-generate]').isVisible());
  await studio.locator('[data-save]').click();
  const mirror=await page.evaluate(()=>JSON.parse(localStorage.getItem('ludomundo_final_studio_v1')).find(r=>r.name==='El espejo · demostración local (sin IA)'));
  assert.equal(mirror.gameId,'120j-007');
  assert.equal(mirror.objects.length,8);
  for(let i=0;i<8;i+=2){
    const [a,b]=mirror.objects.slice(i,i+2);
    assert.deepEqual([a.angle,b.angle],[270,90]);
    assert.deepEqual(a.motionCues.map(c=>c.action),['arms','reach_left','crouch','balance_right','reach_right','jump']);
    assert.deepEqual(b.motionCues.map(c=>c.action),['arms','reach_right','crouch','balance_left','reach_left','jump']);
    assert.deepEqual(a.motionCues.map(c=>[c.from,c.to]),b.motionCues.map(c=>[c.from,c.to]));
  }
  console.log('Verified local mirror scene, both partners framed, coordinated gestures and advanced controls accessible.');
  assert.deepEqual(errors,[]);
  console.log('Verified WebGL canvas and captured three preview frames.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
