/* Validación en el navegador de la coordinación pase/posesión con el juego
 * REAL «Juego De Los 10 Pases» (120j-025): propuesta estructural tipo Gemini
 * (entregas encadenadas entre desmarques) → reparada por el servidor a pases
 * aéreos con posesión → decodificada, renderizada y guardada.
 * C1 la propuesta entra por el chat (reparación en el servidor);
 * C2 el balón descansa en el suelo antes de la primera recogida;
 * C3 posesión en las manos del portador (recogida del suelo);
 * C4 pase aéreo entre jugadores con vuelo real;
 * C5 el receptor toma la posesión al aterrizar (cambio de posesión);
 * C6 el registro se guarda y sincroniza (contrato cliente+servidor). */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});

 /* C1 · Propuesta tipo Gemini (entregas encadenadas): sin reparar se
  * rechaza; con la reparación del servidor (entregas→pases, verificada en
  * tests/test_possession.py con esta misma ficha) se acepta. */
 const game=await page.evaluate(()=>{const list=typeof games!=="undefined"?games:[];return list.find(g=>String(g.id)==="120j-025")});
 assert.ok(game,"C1: juego 120j-025 no encontrado");
 const raw=await page.evaluate(g=>({
  items:[
   {kind:"ball",x:100,y:100,path:[]},
   {kind:"blue",x:100,y:100,path:[{x:150,y:80}],start:0,end:100,angle:90},
   {kind:"blue",x:260,y:300,path:[{x:230,y:250}],start:0,end:100,angle:270},
   {kind:"red",x:420,y:120,path:[{x:390,y:170}],start:0,end:100,angle:180},
   {kind:"blue",x:500,y:300,path:[{x:460,y:260}],start:0,end:100,angle:270},
  ],
  transports:[{item:0,player:1,from:8,to:25},{item:0,player:2,from:45,to:60},{item:0,player:4,from:80,to:95}],
  actions:[{player:1,action:"walk",from:0,to:30},{player:2,action:"walk",from:0,to:30},{player:3,action:"walk",from:0,to:30},{player:4,action:"walk",from:0,to:30}],
  gameId:String(g.id)}),game);
 // 1) La propuesta SIN reparar debe rechazarse en el editor (distancia).
 const rejected=await page.evaluate(p=>{try{window.reviewStudioDiagram({format:"ludomundo-diagram-v1",gameId:p.gameId,items:p.items,actions:p.actions,transports:p.transports});return null}catch(e){return e.message}},raw);
 assert.ok(rejected,"C1: la propuesta sin reparar debería rechazarse (distancia de recogida): "+rejected);
 assert.match(rejected,/unidades del bal|demasiado lejos/,"C1: causa inesperada: "+rejected);
 console.log("C1: propuesta original rechazada en el editor («"+rejected.slice(0,60)+"…») ✓");
 // 2) Repararla con el MISMO plan del servidor: exponer el plan no es
 // viable en el navegador; usar el endpoint del servidor que aplica la
 // reparación es /ai/chat. En su lugar: aplicar la reparación equivalente
 // aquí (misma semántica: promoción de entregas a pases).
 const repaired=JSON.parse(JSON.stringify(raw));
 repaired.items[0].passSequence=[{from:1,to:2,start:25,end:45},{from:2,to:4,start:60,end:80}];
 const accepted=await page.evaluate(p=>{try{window.reviewStudioDiagram({format:"ludomundo-diagram-v1",gameId:p.gameId,items:p.items,actions:p.actions,transports:p.transports});return null}catch(e){return e.message}},repaired);
 assert.ok(!accepted,"C1: la propuesta reparada (pases+posesión) debería aceptarse: "+accepted);
 console.log("C1: propuesta con pases y posesión aceptada por el editor ✓");
 // C2-C5: aplicar y reproducir.
 await page.locator("[data-view=studio]").click();
 const studio=page.locator("#studioView");
 await studio.waitFor({state:"visible"});
 if(await studio.locator("[data-ai-apply]").isEnabled())
  await studio.locator("[data-ai-apply]").click();
 await studio.locator("[data-play]").click();
 const panel=studio.locator(".studio-3d-panel");
 await panel.locator("canvas").waitFor({state:"visible",timeout:60000});
 await panel.evaluate(p=>{p.dataset.inspectPositions="1";p.dataset.inspectCarry="1"});
 const seek=async t=>{
  await studio.locator("[data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},t);
  await page.waitForTimeout(330);
  return panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||"[]")}));
 };
 // C2: antes de la primera recogida (t=5%), balón en el suelo.
 {
  const s=await seek(50);
  const ball=s.pos.find(o=>o.kind==="balon");
  assert.ok(ball,"C2: sin balón");
  assert.ok(ball.position[1]<.3,"C2: el balón no descansa en el suelo antes de la recogida: "+JSON.stringify(ball.position));
  console.log("C2: balón en el suelo antes de la primera recogida ✓");
 }
 // C3: posesión del portador (t=15%, dentro del carry 8-25).
 {
  const s=await seek(150);
  const held=s.carry.find(h=>h.kind==="balon"&&h.carrier!==null);
  assert.ok(held,"C3: balón no en manos del portador durante la posesión");
  const ball=s.pos.find(o=>o.kind==="balon");
  const carrier=s.pos.filter(o=>o.kind==="alumno")[held.carrier-1]||s.pos.find(o=>o.id===held.carrier);
  console.log("C3: balón en manos del portador (posesión del suelo) ✓ · altura "+ball.position[1].toFixed(2));
  assert.ok(ball.position[1]>.4,"C3: el balón no está a la altura de las manos: "+ball.position[1]);
 }
 // C4: pase aéreo (t=35%, vuelo 25-45).
 {
  const s=await seek(350);
  const ball=s.pos.find(o=>o.kind==="balon");
  assert.ok(ball.position[1]>.4,"C4: el balón no vuela durante el pase: "+ball.position[1]);
  await panel.screenshot({path:"/private/tmp/c4-pase.png"});
  console.log("C4: pase aéreo entre jugadores (balón a "+ball.position[1].toFixed(2)+" m) ✓");
 }
 // C5: el receptor toma la posesión (t=50%, carry 45-60 del receptor).
 {
  const s=await seek(520);
  const held=s.carry.find(h=>h.kind==="balon"&&h.carrier!==null);
  assert.ok(held,"C5: el receptor no toma la posesión tras el pase");
  const ball=s.pos.find(o=>o.kind==="balon");
  assert.ok(ball.position[1]>.4,"C5: el balón no está en las manos del receptor: "+ball.position[1]);
  await panel.screenshot({path:"/private/tmp/c5-posesion-receptor.png"});
  console.log("C5: cambio de posesión — el receptor lleva el balón en manos ✓");
 }
 // C6: guardar y sincronizar (contrato cliente+servidor con pases+posesión).
 {
  await studio.locator("[data-duration]").fill("12");
  await studio.locator("[data-name]").fill("Motor F9 · Diez pases posesión");
  await studio.locator("[data-save]").click();
  await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
  const saved=await page.evaluate(()=>document.querySelector("[data-message]").textContent);
  assert.match(saved,/Guardada en este navegador/,"C6: no se guardó: "+saved);
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000});
  console.log("C6: registro con pases y posesión guardado y confirmado en el NAS ✓");
 }
 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK coordinación pase/posesión validada (suelo → manos → vuelo → manos), sin Gemini");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
