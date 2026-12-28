/* Fase 5 · Escenas de referencia con el catálogo ampliado:
 *  P1 paleta del editor con los materiales nuevos;
 *  P2 escena de frisbee (lanzamiento/recepción/manipulación);
 *  P3 escena de persecución y evasión (acciones universales nuevas);
 *  P4 materiales nuevos renderizados con dimensiones diferenciadas;
 *  P5 ida y vuelta (guardar, sincronizar, recuperar en navegador nuevo);
 *  P6 reutilización de la respuesta REAL de Gemini ya almacenada
 *     (sin nuevas solicitudes), ampliada con canasta para cerrar el hueco
 *     de fidelidad de la fase 4. */
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
const GEMINI=JSON.parse(fs.readFileSync("/private/tmp/gemini-f4-cuatrero.json","utf8"));
const toDiag=(x,y)=>({x:(x-20)*570/760+15,y:(y-20)*330/440+15});
const NEW_KINDS=["frisbee","pelota_gigante","balon_baloncesto","balon_futbol","balon_voleibol",
 "balon_balonmano","pelota_foam","pelota_tenis","colchoneta_grande","colchoneta_pequena",
 "cuerda_grande","cuerda_pequena","raqueta_tenis","raqueta_badminton","pala","aro_grande",
 "aro_pequeno","indiaca","zueco"];
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const page=await ctx.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}
  const native=window.fetch;window.__aiCalls=0;
  window.fetch=(url,options)=>{if(String(url).endsWith("/ai/chat"))window.__aiCalls++;return native(url,options)};
 },TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&window.LudoEngine&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 const gameId=await page.waitForFunction(()=>{
  try{
   const list=(typeof games!=="undefined"?games:[]).filter(g=>!["page-review","fragment-review"].includes(g.kind)&&!["review","reference"].includes(g.visibility));
   return list.length?String(list[0].id):"";
  }catch(e){return ""}
 },null,{timeout:30000});
 const run=(mod,method,args)=>page.evaluate(({mod,method,args})=>window.LudoEngine[mod][method](...(args||[])),{mod,method,args});
 const play=async proposal=>{
  const err=await page.evaluate(p=>{try{window.reviewStudioDiagram(p);return null}catch(e){return e.message}},proposal);
  if(err)throw Error("propuesta rechazada: "+err);
  await page.locator("[data-view=studio]").click();
  const studio=page.locator("#studioView");
  await studio.waitFor({state:"visible"});
  if(await studio.locator("[data-ai-apply]").isEnabled())
   await studio.locator("[data-ai-apply]").click();
  await studio.locator("[data-play]").click();
  const panel=studio.locator(".studio-3d-panel");
  await panel.locator("canvas").waitFor({state:"visible",timeout:60000});
  await panel.evaluate(p=>{p.dataset.inspectPositions="1";p.dataset.inspectCarry="1"});
  return panel;
 };
 const seek=async(panel,t)=>{
  await page.locator("#studioView [data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},t);
  await page.waitForTimeout(350);
  return panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||"[]")}));
 };

 /* P1 · Paleta del editor: materiales nuevos disponibles. */
 {
  const options=await page.evaluate(()=>[...document.querySelectorAll("[data-add-catalog] option")].map(o=>o.value));
  for(const kind of NEW_KINDS)
   assert.ok(options.includes(kind),"El editor no ofrece "+kind);
  assert.equal(await page.evaluate(k=>window.LudoCatalog.material(k)!==null,"canasta"),true);
  console.log("P1 paleta del editor: los 19 materiales nuevos y canasta disponibles");
 }

 /* P2 · Frisbee: lanzamiento, recepción y manipulación individual. */
 {
  const items=[
   {kind:"blue",...toDiag(150,200),path:[],angle:90},
   {kind:"red",...toDiag(620,280),path:[toDiag(170,215)],start:0,end:31,angle:270},
   {kind:"frisbee",...toDiag(154,204),path:[],color:"#f97316"},
  ];
  const actions=[{player:0,action:"throw",from:20,to:28},
   {player:1,action:"run",from:0,to:31},{player:1,action:"catch",from:31,to:35}];
  const transports=[{item:2,player:0,from:5,to:22},{item:2,player:1,from:31,to:60}];
  const vA=await run("contract","validateActions",[actions,3]);
  const vT=await run("contract","validateTransports",[transports,3,2]);
  assert.ok(vA.ok&&vT.ok,"Contrato: "+vA.error+" "+vT.error);
  const panel=await play({format:"ludomundo-diagram-v1",gameId,items,actions,transports});
  const s=await seek(panel,400);
  const frisbee=s.pos.find(o=>o.kind==="frisbee");
  assert.ok(frisbee,"P2: frisbee presente en el render");
  // Durante el transporte (31–60) va en la mano del receptor; después
  // descansa en el suelo a su altura real (disco plano de 3 cm).
  assert.ok(frisbee.position[1]>.4&&frisbee.position[1]<1.2,"P2: frisbee en la mano: "+JSON.stringify(frisbee.position));
  const s2=await seek(panel,800);
  const rest=s2.pos.find(o=>o.kind==="frisbee");
  assert.ok(rest.position[1]<.1,"P2: el frisbee descansa plano en el suelo: "+JSON.stringify(rest.position));
  await panel.screenshot({path:"/private/tmp/f5-frisbee.png"});
  console.log("P2 frisbee: lanzamiento, recepción y manipulación con contrato OK");
 }

 /* P3 · Persecución y evasión (acciones universales nuevas). */
 {
  const items=[
   {kind:"blue",...toDiag(120,240),path:[toDiag(660,240)],start:0,end:100},
   {kind:"red",...toDiag(160,200),path:[toDiag(700,200)],start:0,end:100},
   {kind:"red",...toDiag(160,300),path:[toDiag(700,300)],start:0,end:100},
  ];
  const actions=[
   {player:0,action:"run",from:0,to:100},
   {player:1,action:"chase",from:0,to:100},
   {player:2,action:"evade",from:10,to:60},
  ];
  const v=await run("contract","validateActions",[actions,3]);
  assert.ok(v.ok,"P3 contrato: "+v.error);
  const panel=await play({format:"ludomundo-diagram-v1",gameId,items,actions,transports:[]});
  const s=await seek(panel,500);
  assert.equal(s.pos.filter(o=>o.kind==="alumno").length,3,"P3: 3 alumnos");
  await panel.screenshot({path:"/private/tmp/f5-persecucion.png"});
  console.log("P3 persecución y evasión: acciones universales nuevas aplicadas y renderizadas");
 }

 /* P4 · Materiales nuevos con dimensiones diferenciadas. */
 {
  const items=NEW_KINDS.map((kind,i)=>({kind,...toDiag(60+(i%7)*105,90+Math.floor(i/7)*110),path:[]}));
  const panel=await play({format:"ludomundo-diagram-v1",gameId,items,actions:[],transports:[]});
  const s=await seek(panel,500);
  const byKind={};for(const o of s.pos)if(o.kind!=="alumno")byKind[o.kind]=o;
  for(const kind of NEW_KINDS)assert.ok(byKind[kind],"P4: sin render de "+kind);
  // Dimensiones renderizadas (bbox real) frente a las del catálogo.
  const dims=(k,i)=>byKind[k].size?byKind[k].size[i]:null;
  assert.ok(dims("pelota_gigante",1)>.6,"P4: pelota gigante pequeña: "+JSON.stringify(byKind.pelota_gigante.size));
  assert.ok(dims("pelota_tenis",1)<.15,"P4: pelota de tenis grande: "+JSON.stringify(byKind.pelota_tenis.size));
  assert.ok(dims("balon_baloncesto",1)>dims("balon_balonmano",1),
   "P4: baloncesto debe ser mayor que balonmano: "+JSON.stringify([byKind.balon_baloncesto.size,byKind.balon_balonmano.size]));
  assert.ok(dims("colchoneta_grande",0)>1.6&&dims("colchoneta_pequena",0)<1.1,
   "P4: colchonetas sin diferenciar: "+JSON.stringify([byKind.colchoneta_grande.size,byKind.colchoneta_pequena.size]));
  assert.ok(dims("cuerda_grande",0)>3.5&&dims("cuerda_pequena",0)<1.6,
   "P4: cuerdas sin diferenciar: "+JSON.stringify([byKind.cuerda_grande.size,byKind.cuerda_pequena.size]));
  assert.ok(dims("aro_grande",0)>.85&&dims("aro_pequeno",0)<.6,
   "P4: aros sin diferenciar: "+JSON.stringify([byKind.aro_grande.size,byKind.aro_pequeno.size]));
  assert.ok(dims("frisbee",1)<.06&&dims("frisbee",0)>.24,"P4: frisbee debe ser un disco plano: "+JSON.stringify(byKind.frisbee.size));
  assert.ok(dims("indiaca",1)>.25,"P4: indiaca con plumas (altura): "+JSON.stringify(byKind.indiaca.size));
  assert.ok(dims("zueco",0)>.3,"P4: zueco alargado: "+JSON.stringify(byKind.zueco.size));
  await panel.screenshot({path:"/private/tmp/f5-materiales.png"});
  console.log("P4 materiales: 19 nuevos renderizados con dimensiones diferenciadas (gigante vs tenis, baloncesto vs balonmano)");
 }

 /* P5 · Ida y vuelta: guardar, sincronizar y recuperar los materiales nuevos. */
 const nameF5="Motor F5 · Materiales completos";
 {
  const items=[
   {kind:"blue",...toDiag(150,240),path:[]},
   {kind:"frisbee",...toDiag(154,244),path:[],color:"#38bdf8"},
   {kind:"pelota_gigante",...toDiag(400,240),path:[],color:"#e11d48",scale:1.2},
   {kind:"indiaca",...toDiag(560,240),path:[]},
   {kind:"aro_grande",...toDiag(300,120),path:[]},
   {kind:"raqueta_badminton",...toDiag(300,360),path:[]},
  ];
  const actions=[{player:0,action:"throw",from:20,to:30}];
  const transports=[{item:1,player:0,from:5,to:18}];
  const panel=await play({format:"ludomundo-diagram-v1",gameId,items,actions,transports});
  await seek(panel,500);
  const studio=page.locator("#studioView");
  await studio.locator("[data-duration]").fill("12");
  await studio.locator("[data-name]").fill(nameF5);
  await studio.locator("[data-save]").click();
  await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
  const saved=await page.evaluate(()=>document.querySelector("[data-message]").textContent);
  assert.match(saved,/Guardada en este navegador/,"P5: no se guardó: "+saved);
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000});
  const local=await page.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),nameF5);
  assert.ok(local,"P5: registro local ausente");
  assert.ok(local.objects.some(o=>o.kind==="pelota_gigante"&&o.scale===1.2),"P5: escala de la pelota gigante perdida");
  assert.ok(local.objects.some(o=>o.kind==="frisbee"&&o.color==="#38bdf8"),"P5: color del frisbee perdido");
  // Recuperación en navegador nuevo.
  const ctx2=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
  const page2=await ctx2.newPage();
  page2.on("dialog",d=>d.accept());
  await page2.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
  await page2.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
  await page2.goto(BASE+"/");
  await page2.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
  const recovered=await page2.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),nameF5);
  assert.ok(recovered,"P5: no recuperado");
  const strip=r=>JSON.parse(JSON.stringify(r,(k,v)=>k==="id"||k==="updated"?undefined:v));
  assert.deepEqual(strip(recovered),strip(local),"P5: propiedades no conservadas tras la recuperación");
  const kinds=new Set(recovered.objects.map(o=>o.kind));
  for(const k of ("frisbee,pelota_gigante,indiaca,aro_grande,raqueta_badminton").split(","))
   assert.ok(kinds.has(k),"P5: material "+k+" perdido tras sincronizar");
  await ctx2.close();
  console.log("P5 ida y vuelta: materiales nuevos guardados, sincronizados y recuperados con escala y color intactos");
 }

 /* P6 · Reutilizar la respuesta REAL de Gemini (sin nuevas solicitudes),
  * cerrando el hueco de «canasta» detectado en la fase 4. */
 {
  const proposal=JSON.parse(JSON.stringify(GEMINI.proposal));
  // Cerrar los huecos de fidelidad: añadir la canasta y concretar los
  // balones de la ficha (los jugadores ya tienen acciones 0-100; no se
  // inventan gestos).
  proposal.items.push({kind:"canasta",...toDiag(560,120),path:[],angle:270});
  const genericBall=proposal.items.findIndex(i=>i.kind==="ball");
  if(genericBall>=0)proposal.items[genericBall].kind="balon_baloncesto";
  const gap=await page.evaluate(p=>window.LudoEngine.contract.capabilityGap(p),proposal);
  assert.equal(gap.ok,true,"P6: huecos inesperados: "+JSON.stringify(gap.gaps));
  const err=await page.evaluate(p=>{try{window.reviewStudioDiagram(p);return null}catch(e){return e.message}},proposal);
  if(err)throw Error("P6: propuesta ampliada rechazada: "+err);
  const panel=await play({...proposal,format:"ludomundo-diagram-v1",gameId:proposal.gameId});
  const s=await seek(panel,750);
  assert.ok(s.pos.some(o=>o.kind==="canasta"),"P6: canasta renderizada");
  assert.ok(s.pos.some(o=>o.kind==="balon_baloncesto"),"P6: balón de baloncesto renderizado");
  const report=await page.evaluate(p=>{
   const kinds={blue:"alumno",red:"alumno",ball:"balon",hoop:"aro",canasta:"canasta"};
   const objects=p.items.map((it,i)=>({kind:kinds[it.kind]||it.kind,x:it.x,y:it.y,
    motionCues:p.actions.filter(c=>c.player===i).map(c=>({action:c.action,from:c.from,to:c.to}))}));
   const game=(typeof games!=="undefined"?games:[]).find(g=>String(g.id)===String(p.gameId));
   return window.LudoEngine.fidelity.report({game,scene:{objects},rules:window.LudoEngine.rules});
  },proposal);
  console.log("P6 materiales:",JSON.stringify(report.details.materials));
  assert.equal(report.details.materials.missing.length,0,
   "P6: sigue faltando material: "+report.details.materials.missing.join(","));
  const studio=page.locator("#studioView");
  await studio.locator("[data-duration]").fill("14");
  await studio.locator("[data-name]").fill("Gemini F4 · El cuatrero v2 (canasta)");
  await studio.locator("[data-save]").click();
  await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000});
  await panel.screenshot({path:"/private/tmp/f5-gemini-canasta.png"});
  const aiCalls=await page.evaluate(()=>window.__aiCalls);
  assert.equal(aiCalls,0,"P6: no debe haber llamadas de IA (se reutiliza la respuesta almacenada)");
  console.log("P6 Gemini reutilizada: canasta añadida, fidelidad sin materiales ausentes, guardada sin nuevas solicitudes");
 }

 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK fase 5: catálogo completo verificado en editor, motor, ida y vuelta y reutilización de Gemini");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
