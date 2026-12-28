/* Validación integral del flujo corregido con el juego REAL del docente
 * («Circuito de relevos con lanzamiento de precisión», vídeo de Facebook):
 *  X1 el 3D automático se regenera con las últimas reglas corregidas;
 *  X2 la representación contiene: círculo de aros con balones, cono central,
 *     carrera alrededor, recogida del balón más cercano y lanzamiento al cono;
 *  X3 la secuencia completa se anima y renderiza (10 lanzamientos al cono);
 *  X4 la fidelidad pedagógica compara ficha corregida y animación;
 *  X5 sin Gemini (motor local). */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
const GAME="video-1cf33ee9ab8010704d1715325d0ebfbaea735173594e20cfd1276b2a1e421d86";
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}
  const native=window.fetch;window.__gemini=0;window.__simulated=0;
  window.fetch=(url,options)=>{const b=String(options?.body||"");
   if(String(url).endsWith("/ai/chat")){if(b.includes('"provider":"gemini"'))window.__gemini++;if(b.includes('"provider":"simulated"'))window.__simulated++;}
   return native(url,options)};
 },TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 await page.evaluate(()=>{try{localStorage.setItem("ludomundo_final_studio_auto",JSON.stringify({enabled:true,students:10}))}catch(e){}});

 /* X1 · El 3D automático se regenera con las reglas corregidas. */
 const before=await page.evaluate(id=>window.studioAutoNeedsUpdate?.(id),GAME);
 console.log("X1 necesita regeneración (ficha corregida después):",before);
 const result=await page.evaluate(async id=>{try{const r=await window.studioAutoGenerate(id);return {ok:true,message:r.message,record:{updated:r.record.updated,name:r.record.name,objects:r.record.objects.length}}}catch(e){return {ok:false,error:e.message}}},GAME);
 assert.ok(result.ok,"X1: la regeneración falló: "+(result.error||""));
 console.log("X1 resultado:",result.message,"·",result.record.objects,"objetos ·",result.record.name);
 const steady=/se conserva sin modificar/i.test(result.message);
 if(!steady){
  // Debe haber usado el motor local (sin Gemini).
  const gemini=await page.evaluate(()=>window.__gemini);
  const simulated=await page.evaluate(()=>window.__simulated);
  assert.ok(gemini===0&&simulated>=1,"X1: proveedor inesperado (gemini="+gemini+", simulated="+simulated+")");
  console.log("X1 proveedor: motor local ("+simulated+" llamadas, 0 Gemini)");
 }else{
  // Estado estable: ya regenerada y sellada en una ejecución anterior
  // (idempotente: no se regenera de nuevo con la ficha sin cambios).
  const gemini=await page.evaluate(()=>window.__gemini);
  assert.equal(gemini,0,"X1: Gemini consumido en estado estable");
  console.log("X1 idempotente: ya regenerada y sellada (gameStamp actual), 0 Gemini");
 }

 /* X2 · Contenido de la representación corregida. */
 const rec=await page.evaluate(g=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.id==="auto3d-"+g)||null,GAME);
 assert.ok(rec,"X2: registro automático ausente");
 const kinds=rec.objects.reduce((m,o)=>(m[o.kind]=(m[o.kind]||0)+1,m),{});
 console.log("X2 materiales:",JSON.stringify(kinds));
 assert.equal(kinds.cono,1,"X2: falta el cono central");
 assert.ok((kinds.aro||0)>=6,"X2: faltan los aros del círculo");
 assert.ok((kinds.balon||0)>=6,"X2: faltan los balones");
 assert.equal((kinds.alumno||0),10,"X2: se esperaban 10 alumnos");
 // El cono está en el centro del círculo de aros.
 const cono=rec.objects.find(o=>o.kind==="cono");
 const aros=rec.objects.filter(o=>o.kind==="aro");
 const cx=aros.reduce((s,a)=>s+a.x,0)/aros.length, cy=aros.reduce((s,a)=>s+a.y,0)/aros.length;
 assert.ok(Math.hypot(cono.x-cx,cono.y-cy)<40,"X2: el cono no está en el centro (dist "+Math.hypot(cono.x-cx,cono.y-cy).toFixed(0)+")");
 console.log("X2 cono en el centro del círculo de "+aros.length+" aros ✓");

 /* X3 · Secuencia completa: correr → recoger → lanzar al cono. */
 const actions=rec.objects.flatMap(o=>(o.motionCues||[]).map(c=>c.action));
 const uniq=[...new Set(actions)];
 console.log("X3 acciones:",uniq.join(","));
 for(const a of ["run","pick","throw"])assert.ok(uniq.includes(a),"X3: falta la acción "+a);
 // Lanzamientos encadenados (2 rondas): el mismo balón vuela dos veces.
 const seqs=rec.objects.filter(o=>o.shotSequence);
 assert.equal(seqs.length,10,"X3: se esperaban 10 balones con lanzamientos, hay "+seqs.length);
 assert.ok(seqs.every(b=>b.shotSequence.length===2),"X3: balones sin segunda ronda");
 assert.ok(seqs.every(b=>b.shotSequence.every(s=>s.goal===rec.objects.findIndex(o=>o.kind==="cono"))),"X3: algún lanzamiento no va al cono");
 const runners=rec.objects.filter(o=>(o.path||[]).some(p=>p.at!==undefined));
 assert.ok(runners.length>=8,"X3: faltan trayectorias temporizadas (carrera alrededor)");
 console.log("X3 secuencia: "+runners.length+" carreras temporizadas, 10 balones con 2 rondas de lanzamiento al cono");
 // Reproducción real: balones volando hacia el cono a mitad del lanzamiento.
 await page.locator("[data-view=studio]").click();
 const studio=page.locator("#studioView");
 await studio.waitFor({state:"visible"});
 // Abrir la representación regenerada.
 // Abrir la representación regenerada desde la biblioteca del editor.
 await page.locator('[data-view=studio]').click();
 const studio0=page.locator("#studioView");
 await studio0.waitFor({state:"visible"});
 await studio0.locator("[data-find]").fill("3D automática");
 await page.waitForTimeout(500);
 const row=studio0.locator("[data-list] .studio-recent-item",{hasText:"Circuito de relevos"}).first();
 await row.locator("button",{hasText:"Abrir"}).click();
 await page.waitForTimeout(800);
 await studio.locator("[data-play]").click();
 const panel=studio.locator(".studio-3d-panel");
 await panel.locator("canvas").waitFor({state:"visible",timeout:60000});
 await panel.evaluate(p=>{p.dataset.inspectPositions="1"});
 const seek=async t=>{
  await studio.locator("[data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},t);
  await page.waitForTimeout(350);
  return panel.evaluate(p=>JSON.parse(p.dataset.positions));
 };
 const midRun=await seek(250);
 assert.ok(midRun.filter(o=>o.kind==="alumno").length===10,"X3 render: 10 alumnos");
 const midFlight=await seek(750);
 const flying=midFlight.filter(o=>o.kind==="balon").map(o=>o.position);
 assert.ok(flying.length>0,"X3 render: sin balones durante los lanzamientos");
 // Los balones en vuelo se acercan al cono (posición del cono).
 const conoPos=midFlight.find(o=>o.kind==="cono").position;
 const close=flying.filter(b=>Math.hypot(b[0]-conoPos[0],b[2]-conoPos[2])<6).length;
 console.log("X3 render: "+flying.length+" balones en vuelo, "+close+" cerca del cono");
 assert.ok(close>=1,"X3: ningún balón se acerca al cono durante el vuelo");
 await panel.screenshot({path:"/private/tmp/h1-lanzamiento-cono.png"});
 await seek(300);
 await panel.screenshot({path:"/private/tmp/h1-carrera-circulo.png"});

 /* X4 · Fidelidad pedagógica: ficha corregida vs animación. */
 const report=await page.evaluate(({gameId,objects})=>{
  const game=(typeof games!=="undefined"?games:[]).find(g=>String(g.id)===gameId);
  const sceneObjects=objects.map(o=>({kind:o.kind,x:o.x,y:o.y,
   motionCues:o.motionCues||[],carryCues:o.carryCues||[]}));
  return window.LudoEngine.fidelity.report({game,scene:{objects:sceneObjects},rules:window.LudoEngine.rules});
 },{gameId:GAME,objects:rec.objects});
 console.log("X4 fidelidad:",report.details.materials.missing.length===0?"sin materiales ausentes":"faltan: "+report.details.materials.missing.join(","),
  "· avisos:",report.warnings.length?report.warnings.slice(0,2).join(" | "):"(ninguno)");
 assert.equal(report.details.materials.missing.length,0,"X4: materiales de la ficha ausentes");
 assert.ok(report.details.skill.detected==="ring_target","X4: dinámica no detectada: "+report.details.skill.detected);

 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK flujo corregido: reglas corregidas → representación con secuencia completa y lanzamientos al cono, sin Gemini");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
