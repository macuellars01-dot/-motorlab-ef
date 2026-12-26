/* Verificación de la generación de representaciones desde la interfaz real:
 * el backend auténtico (ludo_ai.chat con proveedor simulado) repara la
 * incoherencia espacial de recogidas y la UI aplica y reproduce la propuesta.
 * Cubre «Conejos en la Cueva» (aros verticales lejos de sus portadores),
 * «El pañuelo» (pañuelo lejos del recorrido) y «El espejo» (sin transportes). */
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const PORT=8799;
const waitReady=(server)=>new Promise((resolve,reject)=>{
 let out='';
 server.stdout.on('data',d=>{out+=d;if(out.includes('READY'))resolve()});
 server.stderr.on('data',d=>{out+=d});
 server.on('exit',()=>reject(Error('Servidor de pruebas no arrancó: '+out.slice(0,400))));
 setTimeout(()=>reject(Error('Tiempo de espera del servidor: '+out.slice(0,400))),20000);
});
(async()=>{
 const server=spawn('python3',[__dirname+'/studio_ai_transport_server.py',String(PORT)],{stdio:['ignore','pipe','pipe']});
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  await waitReady(server);
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  await page.addInitScript(()=>sessionStorage.setItem('ludomundo_final_sync_settings','local-studio-transport-token'));
  await page.goto('http://127.0.0.1:'+PORT+'/');
  await page.waitForFunction(()=>window.catalogReady&&window.reviewStudioDiagram);
  // Fichas actualizadas (como las guardadas en el NAS tras la edición docente).
  await page.evaluate(()=>{
   games.push(
    {id:'video-cave-test',title:'Conejos en la Cueva',needsReview:false,updatedAt:'2026-12-27T00:00:00Z',
     description:'EDITADA-NAS: dos filas; compañeros sostienen aros de pie y en vertical y el corredor se agacha para atravesarlos.',
     rules:'El corredor se agacha y atraviesa el aro vertical sostenido por su compañero.',organization:'Dos filas paralelas',material:'2 aros'},
    {id:'panuelo-test',title:'El pañuelo',needsReview:false,updatedAt:'2026-12-27T00:00:00Z',
     description:'Un alumno corre a recoger el pañuelo y regresa con él.',organization:'Parejas',material:'1 pañuelo'},
    {id:'espejo-test',title:'El espejo',needsReview:false,updatedAt:'2026-12-27T00:00:00Z',
     description:'Por parejas enfrentadas, uno realiza gestos y el compañero los imita.',organization:'Parejas enfrentadas',material:'Sin material'});
  });
  await page.locator('[data-view=studio]').click();
  const studio=page.locator('#studioView');
  await studio.waitFor({state:'visible'});
  const generate=async(id,students,notes)=>{
   await studio.locator('[data-game]').click();
   await studio.locator('[data-game]').selectOption(id);
   await studio.locator('[data-ai-students]').fill(String(students));
   await studio.locator('[data-ai-notes]').fill(notes);
   await studio.locator('[data-animated]').check();
   await studio.locator('[data-choreography]').check();
   await studio.locator('[data-ai-generate]').click();
   await page.waitForFunction(()=>/Propuesta abierta|No se ha creado una propuesta nueva|Revisa/.test(document.querySelector('[data-ai-status]').textContent),null,{timeout:30000});
   return await studio.locator('[data-ai-status]').textContent();
  };
  // 1) Conejos en la Cueva: los aros llegan lejos de sus portadores y el
  //    planificador los coloca junto a ellos antes de validar.
  let status=await generate('video-cave-test',24,'2 filas de alumnos de 12 alumnos cada fila, 2 aros');
  assert.match(status,/Propuesta abierta/,'La propuesta de la cueva no se abrió: '+status);
  assert.match(status,/Ajustes automáticos/,'No se informaron reparaciones: '+status);
  assert.doesNotMatch(status,/No se ha creado una propuesta nueva/);
  // La ficha enviada al proveedor es la versión actualizada, no una anterior.
  const sent=await page.evaluate(()=>fetch('/api/status').then(r=>r.json()));
  assert.match(sent.received.catalog[0].description,/EDITADA-NAS/,'La IA no recibió la descripción actualizada');
  assert.equal(sent.received.catalog[0].id,'video-cave-test');
  // Reproducción 3D real con los personajes v0.8: los corredores cogen los
  // aros en el otro extremo, los sostienen verticales y el siguiente los cruza.
  await studio.locator('[data-play]').click();
  const panel=studio.locator('.studio-3d-panel');
  await panel.locator('canvas').waitFor({state:'visible',timeout:60000});
  assert.equal(await panel.getAttribute('data-realistic-engine'),'v08-rigged');
  await panel.evaluate(p=>{p.dataset.inspectPositions='1';p.dataset.inspectCarry='1';p.dataset.inspectMotion='1'});
  await page.waitForFunction(()=>{
    try{const c=JSON.parse(document.querySelector('.studio-3d-panel').dataset.positions||'[]');
      return c.filter(o=>o.kind==='alumno').length===24}catch(e){return false}
  },null,{timeout:60000});
  const seek=async t=>{
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
   await page.waitForTimeout(250);
  };
  // Al 55 % el primer corredor llega al extremo y recoge su aro.
  await seek(560);
  const pickup=await panel.evaluate(p=>JSON.parse(p.dataset.carryPose));
  assert.equal(pickup.length,2);
  for(const h of pickup)assert.ok(h.carrier!==null,'Aro sin portador al recogerlo en el extremo');
  // Al 70 % el segundo corredor cruza el aro sostenido: vertical, cuclillas y brazos.
  await seek(700);
  const cave=await panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose),motion:JSON.parse(p.dataset.motionPose)}));
  assert.equal(cave.pos.filter(o=>o.kind==='alumno').length,24,'No hay 24 alumnos');
  for(const h of cave.carry){
   assert.ok(h.carrier,'Aro sin portador durante el paso');
   assert.ok(Math.abs(h.ring[0])<.05,'Aro no vertical: '+JSON.stringify(h.ring));
  }
  const bent=cave.motion.filter(m=>Math.min(m.legs[0][0],m.legs[1][0])<-.8);
  assert.ok(bent.length>=2,'Los corredores no flexionan las piernas al atravesar: '+JSON.stringify(cave.motion.map(m=>m.legs)));
  const holdersArms=cave.motion.filter((m,i)=>cave.carry.some(h=>h.carrier===cave.pos[i].id));
  assert.equal(holdersArms.length,2,'No se encontraron los dos portadores');
  for(const m of holdersArms)assert.ok(Math.max(m.arms[0][0],m.arms[1][0])<-.9,'Portador sin brazos elevados: '+JSON.stringify(m.arms));
  // 2) El pañuelo: el pañuelo se recoge en el punto del recorrido.
  status=await generate('panuelo-test',2,'1 pañuelo en el suelo, un alumno lo recoge al pasar');
  assert.match(status,/Propuesta abierta/,'La propuesta del pañuelo no se abrió: '+status);
  await studio.locator('[data-reset]').click();
  await studio.locator('[data-play]').click();
  await panel.locator('canvas').waitFor({state:'visible',timeout:60000});
  await panel.evaluate(p=>{p.dataset.inspectCarry='1'});
  await page.waitForFunction(()=>{
    try{const c=JSON.parse(document.querySelector('.studio-3d-panel').dataset.carryPose||'[]');
      return c.length===1&&c[0].kind==='panuelo'&&c[0].carrier!==null}catch(e){return false}
  },null,{timeout:30000});
  await seek(420);
  const scarf=await panel.evaluate(p=>JSON.parse(p.dataset.carryPose));
  assert.equal(scarf.length,1);
  assert.equal(scarf[0].kind,'panuelo');
  assert.ok(scarf[0].carrier,'Pañuelo sin portador tras la recogida');
  // 3) El espejo: gestos espejados sin transportes ni reparaciones espaciales.
  status=await generate('espejo-test',2,'parejas enfrentadas imitando gestos');
  assert.match(status,/Propuesta abierta/,'La propuesta del espejo no se abrió: '+status);
  assert.doesNotMatch(status,/No se ha creado una propuesta nueva/);
  await studio.locator('[data-reset]').click();
  await studio.locator('[data-play]').click();
  await panel.locator('canvas').waitFor({state:'visible',timeout:60000});
  assert.equal(await panel.getAttribute('data-realistic-engine'),'v08-rigged');
  await panel.evaluate(p=>{p.dataset.inspectPositions='1'});
  await page.waitForFunction(()=>{
    try{const c=JSON.parse(document.querySelector('.studio-3d-panel').dataset.positions||'[]');
      return c.length===2&&c.every(o=>o.kind==='alumno')}catch(e){return false}
  },null,{timeout:30000});
  assert.deepEqual(errors,[]);
  console.log('OK generación real de representaciones: planificación espacial repara recogidas lejanas (cueva 24 alumnos y 2 aros, pañuelo, espejo) con motor v08-rigged');
 }finally{
  await browser.close().catch(()=>{});
  server.kill('SIGTERM');
 }
})().catch(e=>{console.error(e);process.exit(1)});
