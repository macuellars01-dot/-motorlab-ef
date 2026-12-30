/* Verificación de la generación de representaciones desde la interfaz real:
 * el backend auténtico (ludo_ai.chat con proveedor simulado) repara la
 * incoherencia espacial de recogidas y la UI aplica y reproduce la propuesta.
 * Cubre «Conejos en la Cueva» (aros verticales lejos de sus portadores),
 * «El pañuelo» (pañuelo lejos del recorrido) y «El espejo» (sin transportes). */
const assert=require('node:assert/strict');
const os=require('node:os');
const nodePath=require('node:path');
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
     description:'EDITADA-NAS: dos equipos en fila; el primero sale corriendo a coger un aro que está en el otro extremo del gimnasio, lo sostienen verticalmente apoyado en el suelo y el segundo pasa por dentro del aro antes de tomar el relevo.',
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
  for(const m of holdersArms)assert.ok(Math.max(m.arms[0][0],m.arms[1][0])<-.4,'Portador sin brazos elevados: '+JSON.stringify(m.arms));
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
  // 4) Circuito local sin IA: la dinámica de la ficha v4 (buscar el aro al
  //    otro extremo, sostenerlo y atravesarlo) se detecta y genera sin Gemini.
  await page.locator('[data-view=library]').click();
  await page.fill('#search','Conejos en la Cueva');
  await page.waitForFunction(()=>[...document.querySelectorAll('#gameGrid .game-card h3')].some(h=>/Conejos en la Cueva/.test(h.textContent)),null,{timeout:30000});
  await page.locator('#gameGrid .game-card',{hasText:'Conejos en la Cueva'}).first().click();
  const circuitButton=page.locator('#dialogContent button',{hasText:'Crear circuito sin IA'});
  await circuitButton.click();
  const circuit=page.locator('dialog.video-ai-review');
  await circuit.waitFor({state:'visible',timeout:10000});
  assert.equal(await circuit.locator('[name=skill]').inputValue(),'hoop_cave_relay','La dinámica de relevo no se detectó en la ficha');
  await circuit.locator('[name=students]').fill('24');
  await circuit.locator('[name=lanes]').fill('2');
  assert.ok(Number(await circuit.locator('[name=hoop]').inputValue())>=2,'Los aros no se ajustaron a la dinámica');
  await circuit.locator('button',{hasText:'Abrir circuito en LUDO Studio'}).click();
  await page.waitForFunction(()=>!/Circuito no disponible|Revisa/.test(document.querySelector('#studioView [data-message]')?.textContent||'')&&document.querySelector('#studioView [data-play]'),null,{timeout:20000});
  await studio.locator('[data-play]').click();
  await panel.locator('canvas').waitFor({state:'visible',timeout:60000});
  assert.equal(await panel.getAttribute('data-realistic-engine'),'v08-rigged');
  await panel.evaluate(p=>{p.dataset.inspectPositions='1';p.dataset.inspectCarry='1';p.dataset.inspectMotion='1'});
  await page.waitForFunction(()=>{
    try{const c=JSON.parse(document.querySelector('.studio-3d-panel').dataset.positions||'[]');
      return c.filter(o=>o.kind==='alumno').length===24}catch(e){return false}
  },null,{timeout:60000});
  const relayShot=async t=>{
   await panel.evaluate(p=>{p.dataset.hoopContact='[]'});
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
   await page.waitForTimeout(260);
   return await panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose),motion:JSON.parse(p.dataset.motionPose),contact:JSON.parse(p.dataset.hoopContact||'[]')}));
  };
  // Fila individual: al inicio, cada calle espera en línea, uno tras otro.
  const start0=await relayShot(0);
  const hoops0=start0.pos.filter(o=>o.kind==='aro');
  for(const hoop of hoops0){
    const fila=start0.pos.filter(o=>o.kind==='alumno'&&Math.abs(o.position[2]-hoop.position[2])<.12);
    assert.equal(fila.length,12,'La fila no tiene 12 alumnos: '+fila.length);
    const xs=fila.map(o=>o.position[0]).sort((a,b)=>a-b);
    assert.ok(xs.every((x,i)=>i===0||x-xs[i-1]>.14),'La fila individual se solapa: '+xs.map(x=>x.toFixed(2)).join(','));
  }
  // Sin colisiones ni ocupación simultánea en toda la secuencia.
  for(let t=0;t<=1000;t+=40){
   const snap=await relayShot(t);
   const ps=snap.pos.filter(o=>o.kind==='alumno').map(o=>o.position);
   for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){
     const d=Math.hypot(ps[i][0]-ps[j][0],ps[i][1]-ps[j][1],ps[i][2]-ps[j][2]);
     assert.ok(d>=.24,'Colisión en t='+t+': '+d.toFixed(3));
   }
  }
  // Al 46 % el primero sostiene su aro vertical, apoyado, con manos en el aro.
  const before=await relayShot(460);
  assert.equal(before.pos.filter(o=>o.kind==='alumno').length,24);
  assert.equal(before.carry.length,2);
  for(const h of before.carry){
   assert.ok(h.carrier,'Aro sin portador tras la recogida en el extremo');
   assert.ok(Math.abs(h.ring[0])<.05,'Aro no vertical: '+JSON.stringify(h.ring));
  }
  const holding=before.motion.filter(m=>Math.max(m.arms[0][0],m.arms[1][0])<-.4);
  assert.ok(holding.length>=2,'Los primeros no sostienen el aro con brazos en alto');
  // El aro no se mueve de la calle ni desaparece entre entregas.
  const spot=hoops0.map(h=>h.position.map(v=>+v.toFixed(2)));
  for(const t of [460,750,800,980]){
   const snap=await relayShot(t);
   const aros=snap.pos.filter(o=>o.kind==='aro');
   assert.equal(aros.length,2,'El aro desapareció en t='+t);
   for(const [i,a] of aros.entries()){
    assert.ok(Math.abs(a.position[1]-spot[i][1])<.03,'El aro cambió de altura en t='+t);
    assert.ok(Math.hypot(a.position[0]-spot[i][0],a.position[2]-spot[i][2])<.05,'El aro cambió de sitio en t='+t);
   }
  }
  // Contacto real: las manos del portador tocan el aro.
  const contactSnap=await relayShot(500);
  assert.ok(contactSnap.contact.some(c=>c.contact<.12),'Sin contacto mano-aro: '+JSON.stringify(contactSnap.contact));
  // Al 61 % el segundo cruza la abertura: agachado y por el plano del aro.
  const crossing=await relayShot(610);
  const bentCrossing=crossing.motion.filter(m=>Math.min(m.legs[0][0],m.legs[1][0])<-.8);
  assert.ok(bentCrossing.length>=2,'Los corredores no se agachan al atravesar: '+JSON.stringify(crossing.motion.map(m=>m.legs)));
  for(const hoop of hoops0){
    const runners=crossing.pos.filter(o=>o.kind==='alumno'&&Math.abs(o.position[0]-hoop.position[0])<.14&&Math.abs(o.position[2]-hoop.position[2])<.14);
    assert.equal(runners.length,1,'Nadie cruza el plano del aro en su calle');
  }
  // El portador queda al lado del recorrido, no en el plano del corredor.
  const carriersBefore=before.carry.map(h=>h.carrier);
  for(const cid of carriersBefore){
   const c=before.pos.find(o=>o.id===cid);
   assert.ok(c,'Portador '+cid+' sin posición; ids en escena: '+JSON.stringify(before.pos.map(o=>o.id)));
   const hoop=hoops0.find(h=>Math.abs(h.position[2]-c.position[2])<1.3);
   assert.ok(hoop,'Portador '+cid+' sin aro en su calle');
   assert.ok(Math.hypot(c.position[0]-hoop.position[0],c.position[2]-hoop.position[2])>.3,'El portador está sobre el recorrido');
  }
  // Al 89 % el tercero repite el relevo completo.
  const second=await relayShot(890);
  assert.ok(second.motion.filter(m=>Math.min(m.legs[0][0],m.legs[1][0])<-.8).length>=2,'El tercer corredor no se agacha');
  // Al 80 % y al final: los relevos se han tomado (portadores distintos).
  const after=await relayShot(800);
  const end=await relayShot(980);
  const carriersAfter=after.carry.map(h=>h.carrier).sort();
  assert.notDeepEqual(carriersAfter,carriersBefore.slice().sort(),'El relevo del aro no se produjo');
  for(const h of end.carry)assert.ok(h.carrier,'Aro sin portador al final');
  const armsEnd=end.motion.filter(m=>Math.max(m.arms[0][0],m.arms[1][0])<-.4);
  assert.ok(armsEnd.length>=2,'Nadie sostiene el aro al final');
  await panel.screenshot({path:nodePath.join(os.tmpdir(),'v8448-ia-circuito.png')});
  await studio.locator('[data-camera-3d]').selectOption('close');
  await page.waitForTimeout(400);
  await panel.screenshot({path:nodePath.join(os.tmpdir(),'v8448-ia-circuito-cerca.png')});
  await studio.locator('[data-camera-3d]').selectOption('wide');
  assert.deepEqual(errors,[]);
  console.log('OK generación real de representaciones: planificación espacial repara recogidas lejanas (cueva 24 alumnos y 2 aros, pañuelo, espejo) con motor v08-rigged');
 }finally{
  await browser.close().catch(()=>{});
  server.kill('SIGTERM');
 }
})().catch(e=>{console.error(e);process.exit(1)});
