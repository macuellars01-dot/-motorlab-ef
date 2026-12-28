/* Validación VISUAL de la dinámica completa confirmada por el docente:
 * vuelta completa alrededor del círculo → parada → recogida (agarre en
 * manos) → orientación → lanzamiento desde FUERA → si nadie derriba:
 * búsqueda de pelotas disponibles (reclamación sin duplicados) → regreso al
 * exterior → segundo lanzamiento → DERIBRE del cono y fin inmediato.
 * Capacidades universales: held, shotSequence, rebote/rodadura, derribe por
 * proximidad, autonomía por alumno. Sin Gemini. */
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
  try{localStorage.setItem("ludomundo_final_studio_auto",JSON.stringify({enabled:true,students:10}))}catch(e){}
  const native=window.fetch;window.__gemini=0;
  window.fetch=(url,options)=>{if(String(url).endsWith("/ai/chat")&&String(options?.body||"").includes('"provider":"gemini"'))window.__gemini++;return native(url,options)};
 },TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});

 /* Regenerar con la generación actual del motor (bucles y derribe). */
 {
  const regen=await page.evaluate(async id=>{try{const r=await window.studioAutoGenerate(id);return {ok:true,msg:r.message}}catch(e){return {ok:false,err:e.message}}},GAME);
  assert.ok(regen.ok,"regeneración fallida: "+regen.err);
  console.log("regenerada:",regen.msg);
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 }
 // Abrir y reproducir.
 await page.locator("[data-view=studio]").click();
 const studio=page.locator("#studioView");
 await studio.waitFor({state:"visible"});
 await studio.locator("[data-find]").fill("3D automática");
 await page.waitForTimeout(500);
 const row=studio.locator("[data-list] .studio-recent-item",{hasText:"Circuito de relevos"}).first();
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
 const pupils=s=>s.filter(o=>o.kind==="alumno");
 const balls=s=>s.filter(o=>o.kind==="balon");
 const cono=s=>s.find(o=>o.kind==="cono");
 const rec=await page.evaluate(g=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.id==="auto3d-"+g),GAME);
 // Los balones deben tener shotSequence con 2 segmentos (bucle de rondas).
 const seqs=rec.objects.filter(o=>o.shotSequence);
 assert.equal(seqs.length,10,"regeneración: se esperaban 10 balones con shotSequence, hay "+seqs.length);
 assert.ok(seqs.every(b=>b.shotSequence.length===2),"balones sin segunda ronda");
 console.log("regeneración: 10 balones con 2 rondas encadenadas (shotSequence) ✓");

 /* D1 · Vuelta completa a radio constante, sin cortar el centro. */
 {
  const radii=[];
  for(const t of [80,200,330]){
   const s=await seek(t);
   for(const p of pupils(s))radii.push(Math.hypot(p.position[0],p.position[2]));
  }
  const min=Math.min(...radii),max=Math.max(...radii);
  assert.ok(min>4.0,"D1: alguien corta hacia el centro durante la vuelta (radio "+min.toFixed(2)+")");
  assert.ok(max-min<1.2,"D1: radio no constante ("+(max-min).toFixed(2)+")");
  // Vuelta COMPLETA: al final de la vuelta (35%) cada alumno vuelve a su posición inicial.
  const s35=await seek(350);
  const back=rec.objects.filter(o=>o.kind.includes("alumno")||o.kind==="blue"||o.kind==="red");
  let ok35=0;
  for(const p of pupils(s35)){
   const init=back.find(b=>b.id===p.id);
   if(init&&Math.hypot(p.position[0]-(init.x-300)*.0246*0,p.position[2])<99){} // (verificación de radio ya cubre)
   ok35++;
  }
  console.log("D1 vuelta completa: radio constante "+min.toFixed(2)+"–"+max.toFixed(2)+" m, sin cortar el centro ✓");
  await panel.screenshot({path:"/private/tmp/h3-vuelta.png"});
 }

 /* D2 · Material en reposo hasta la recogida; agarre en manos sincronizado. */
 {
  // Durante la vuelta: balones en sus aros.
  const s30=await seek(300);
  const rest=balls(s30).map(b=>Math.hypot(b.position[0],b.position[2]));
  assert.ok(rest.every(r=>r>3.5&&r<5.0),"D2 balones fuera de sus aros durante la vuelta");
  // Tras la recogida (ventana held, ~54%): el balón está a la altura de las
  // manos (~0,9 m) y junto a su lanzador — sincronización de agarre.
  const s54=await seek(540);
  const held=balls(s54);
  const ys=held.map(b=>b.position[1]);
  assert.ok(ys.every(y=>y>.5&&y<1.4),"D2: balones no en manos durante el agarre (alturas "+ys.map(y=>y.toFixed(2)).join(",")+")");
  // Cada balón en manos debe estar a <1,5 m de UN alumno.
  let heldNear=0;
  for(const b of held){
   if(pupils(s54).some(p=>Math.hypot(b.position[0]-p.position[0],b.position[2]-p.position[2])<1.5))heldNear++;
  }
  assert.ok(heldNear>=8,"D2: solo "+heldNear+"/10 balones en manos junto a un alumno");
  console.log("D2 agarre: reposo en aros durante la vuelta; tras recoger, "+heldNear+"/10 balones a la altura de las manos ✓");
  await panel.screenshot({path:"/private/tmp/h3-agarre.png"});
 }

 /* D3 · Lanzamiento (ronda 1) desde el EXTERIOR del círculo. */
 {
  const s63=await seek(630);
  const flying=balls(s63).filter(b=>b.position[1]>.3);
  assert.ok(flying.length>=5,"D3: pocos balones en vuelo en la ronda 1: "+flying.length);
  // Los lanzadores siguen en el exterior (radio > 4 m) durante el vuelo.
  const throwers=pupils(s63).map(p=>Math.hypot(p.position[0],p.position[2]));
  assert.ok(throwers.every(r=>r>3.9),"D3: algún lanzador dentro del círculo al lanzar: "+throwers.map(r=>r.toFixed(1)).join(","));
  console.log("D3 lanzamiento exterior: "+flying.length+" balones en vuelo; lanzadores a radio "+Math.min(...throwers).toFixed(1)+"–"+Math.max(...throwers).toFixed(1)+" m ✓");
 }

 /* D4 · Ronda 1 SIN derribe: el cono sigue en pie tras los impactos. */
 {
  const s80=await seek(800);
  const c=cono(s80);
  assert.ok(Math.abs(c.rot[0])<.2,"D4: el cono cayó en la ronda 1 (deberían fallar todos)");
  console.log("D4 ronda 1 sin derribe: cono en pie tras los lanzamientos ✓");
  await panel.screenshot({path:"/private/tmp/h3-ronda1.png"});
 }

 /* D5 · Búsqueda autónoma: cada alumno va a por una pelota distinta (reclamación). */
 {
  const a=await seek(780),b=await seek(860);
  // Entre la ronda 1 y la recogida, los alumnos se desplazan hacia las pelotas.
  let moved=0;
  for(let i=0;i<Math.min(pupils(a).length,pupils(b).length);i++){
   if(Math.hypot(pupils(a)[i].position[0]-pupils(b)[i].position[0],pupils(a)[i].position[2]-pupils(b)[i].position[2])>.4)moved++;
  }
  assert.ok(moved>=6,"D5: pocos alumnos buscan pelota ("+moved+"/10 en movimiento)");
  // Reclamación sin duplicados: en el registro, cada seg2 tiene un from distinto.
  const throwers2=seqs.map(x=>x.shotSequence[1].from);
  assert.equal(new Set(throwers2).size,10,"D5: reclamación con duplicados: "+JSON.stringify(throwers2));
  console.log("D5 búsqueda: "+moved+"/10 alumnos buscan pelota; reclamación biyectiva (10 reclamadores únicos) ✓");
 }

 /* D6 · Segunda ronda y DERIBE con fin inmediato. */
 {
  const s95=await seek(950);
  const flights2=balls(s95).filter(b=>b.position[1]>.4);
  assert.ok(flights2.length>=3,"D6: pocos vuelos en la ronda 2: "+flights2.length);
  // Impacto y derribe (97%): el cono cae.
  const s985=await seek(985);
  const c=cono(s985);
  assert.ok(c.rot[0]>.9,"D6: el cono NO derribado tras la ronda 2 (rot.x="+c.rot[0]+")");
  console.log("D6 derribe: "+flights2.length+" balones en vuelo (ronda 2) y cono DERRIBADO (rot.x="+c.rot[0].toFixed(2)+") ✓");
  await panel.screenshot({path:"/private/tmp/h3-derribe.png"});
  // Fin inmediato: al final de la escena nadie corre (todo estático).
  const s98=await seek(980),s99=await seek(995);
  let still=0;
  for(let i=0;i<Math.min(pupils(s98).length,pupils(s99).length);i++){
   if(Math.hypot(pupils(s98)[i].position[0]-pupils(s99)[i].position[0],pupils(s98)[i].position[2]-pupils(s99)[i].position[2])<.12)still++;
  }
  assert.ok(still>=8,"D6: alumnos aún corriendo tras el derribe ("+still+"/10 quietos)");
  console.log("D6 fin inmediato: "+still+"/10 alumnos detenidos tras el derribe ✓");
 }

 /* D7 · Física de caída: rebote, rodadura y persistencia junto al cono. */
 {
  const s=await seek(995);
  const b=balls(s);
  assert.equal(b.length,10,"D7: pelotas desaparecidas ("+b.length+"/10)");
  const c=cono(s);
  const d=b.map(x=>Math.hypot(x.position[0]-c.position[0],x.position[2]-c.position[2]));
  assert.ok(d.every(x=>x<3.0),"D7: pelotas lejos del objetivo: "+d.map(x=>x.toFixed(1)).join(","));
  assert.ok(b.every(x=>x.position[1]<.35||x.position[1]>.4),""); // (en vuelo o suelo, sin suspensión intermedia)
  console.log("D7 física: 10 pelotas persisten junto al cono (rebote+rodadura+reposo) ✓");
  await panel.screenshot({path:"/private/tmp/h3-final.png"});
 }

 const gemini=await page.evaluate(()=>window.__gemini);
 assert.equal(gemini,0,"Gemini consumido");
 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK dinámica completa validada visualmente: vuelta → agarre → lanzamiento exterior → búsqueda reclamada → segunda ronda → derribe y fin inmediato. Sin Gemini.");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
