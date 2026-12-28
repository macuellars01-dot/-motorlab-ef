/* Fase 2 · Ida y vuelta del contrato de datos con escenas genéricas NUEVAS
 * (no programadas previamente como juegos): generar → validar con el
 * contrato común → aplicar → reproducir → guardar → sincronizar →
 * recuperar en un navegador nuevo → comparar propiedades (color, escala,
 * puntos temporizados «at», pases, acciones, transportes).
 * También verifica que una acción no soportada produce un informe de
 * capacidad faltante, no una representación inventada. */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
const toDiag=(x,y)=>({x:(x-20)*570/760+15,y:(y-20)*330/440+15});
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const page=await ctx.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&window.LudoEngine&&window.LudoEngine.contract&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 // Juegos del catálogo global (el select se rellena al enfocarlo).
 const gameId=await page.waitForFunction(()=>{
  try{
   const list=(typeof games!=="undefined"?games:[]).filter(g=>!["page-review","fragment-review"].includes(g.kind)&&!["review","reference"].includes(g.visibility));
   return list.length?String(list[0].id):"";
  }catch(e){return ""}
 },null,{timeout:30000});
 assert.ok(gameId,"Sin juegos en el catálogo");
 const run=(mod,method,args)=>page.evaluate(({mod,method,args})=>window.LudoEngine[mod][method](...(args||[])),{mod,method,args});

 /* Escena A (nueva): relevo en zigzag entre picas transportando un chino. */
 const zigzag=await page.evaluate(()=>{
  const E=window.LudoEngine;
  // Picas en dos columnas alternadas (zigzag) con la barrera alineada del planner.
  const left=E.planner.barrier({kind:"pica",cx:320,cy:240,count:4,pieceLength:6,gap:26});
  const right=E.planner.barrier({kind:"pica",cx:480,cy:240,count:4,pieceLength:6,gap:26});
  const runner=E.planner.timedPath([
   {x:100,y:240,at:0},{x:100,y:240,at:20},{x:400,y:150,at:45},
   {x:400,y:150,at:55},{x:560,y:330,at:75},{x:560,y:330,at:85},{x:100,y:240,at:100}]);
  return {left,right,runner};
 });
 const stickToItem=b=>({kind:"stick",...toDiag(b.x,b.y),path:[],angle:b.angle});
 const itemsA=[
  {kind:"blue",...toDiag(100,240),path:zigzag.runner.map(p=>({...toDiag(p.x,p.y),...(p.at!==undefined?{at:p.at}:{})})),start:0,end:100},
  ...zigzag.left.map(stickToItem),...zigzag.right.map(stickToItem),
  {kind:"disc",...toDiag(104,252),path:[],color:"#facc15"},
 ];
 const compA=await run("actions","composeGait",[[{action:"walk",from:20,to:100},{action:"pick",from:8,to:16}]]);
 const actionsA=compA.cues.map(c=>({player:0,action:c.action,from:c.from,to:c.to}));
 const transportsA=[{item:itemsA.length-1,player:0,from:14,to:96}];
 // Validación con el contrato común ANTES de aplicar (integración cliente).
 const vActs=await run("contract","validateActions",[actionsA,itemsA.length]);
 const vTrs=await run("contract","validateTransports",[transportsA,itemsA.length,1]);
 assert.ok(vActs.ok,"Contrato rechaza acciones A: "+vActs.error);
 assert.ok(vTrs.ok,"Contrato rechaza transportes A: "+vTrs.error);

 /* Escena B (nueva): círculo con pases de balón (formación del planner). */
 const circle=await run("planner","circle",[{count:6,cx:400,cy:240,radius:130}]);
 const itemsB=[
  ...circle.map(p=>({kind:"blue",...toDiag(p.x,p.y),path:[],angle:p.angle})),
  {kind:"ball",...toDiag(circle[0].x,circle[0].y),path:[],color:"#38bdf8",scale:1.2,
   passSequence:[{from:0,to:2,start:20,end:40},{from:2,to:4,start:50,end:70},{from:4,to:0,start:80,end:95}]},
 ];
 const vB=await run("contract","validateActions",[[],itemsB.length]);
 assert.ok(vB.ok,"Contrato rechaza B");

 /* Capacidad faltante: acción no soportada → informe, no invento. */
 {
  const gap=await run("contract","capabilityGap",[{actions:[{player:0,action:"voltereta",from:0,to:10}],transports:[]}]);
  assert.equal(gap.ok,false);
  assert.equal(gap.gaps[0].action,"voltereta");
  assert.match(gap.gaps[0].message,/capacidad universal/);
  const rejected=await page.evaluate(p=>{try{window.reviewStudioDiagram(p);return null}catch(e){return e.message}},
   {format:"ludomundo-diagram-v1",gameId,items:[{kind:"blue",...toDiag(300,240),path:[]}],
    actions:[{player:0,action:"voltereta",from:0,to:10}],transports:[]});
  assert.ok(rejected,"La acción no soportada debe rechazarse, no inventarse: "+rejected);
  console.log("capacidad faltante informada y propuesta rechazada — sin inventos");
 }

 /* Aplicar, reproducir, guardar y sincronizar cada escena. */
 const playAndSave=async(name,items,actions,transports)=>{
  const err=await page.evaluate(p=>{try{window.reviewStudioDiagram(p);return null}catch(e){return e.message}},
   {format:"ludomundo-diagram-v1",gameId,items,actions,transports});
  if(err)throw Error("propuesta rechazada: "+err);
  await page.locator("[data-view=studio]").click();
  const studio=page.locator("#studioView");
  await studio.waitFor({state:"visible"});
  await studio.locator("[data-ai-apply]").click();
  await studio.locator("[data-play]").click();
  const panel=studio.locator(".studio-3d-panel");
  await panel.locator("canvas").waitFor({state:"visible",timeout:60000});
  await panel.evaluate(p=>{p.dataset.inspectPositions="1"});
  // Avanzar a mitad de la reproducción para inspeccionar el estado en vuelo.
  await studio.locator("[data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},600);
  await page.waitForTimeout(400);
  await studio.locator("[data-duration]").fill("12");
  await studio.locator("[data-name]").fill(name);
  await studio.locator("[data-save]").click();
  await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
  const saved=await page.evaluate(()=>document.querySelector("[data-message]").textContent);
  assert.match(saved,/Guardada en este navegador/,"No se guardó "+name+": "+saved);
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000});
  const local=await page.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),name);
  assert.ok(local,"Registro local ausente: "+name);
  return {local,snapshot:await panel.evaluate(p=>JSON.parse(p.dataset.positions))};
 };
 const A=await playAndSave("Motor F2 · Zigzag picas",itemsA,actionsA,transportsA);
 const B=await playAndSave("Motor F2 · Círculo pases",itemsB,[],[]);
 // Reproducción real: el corredor del zigzag se desplaza y el chino viaja con él.
 {
  const runner=A.snapshot.filter(o=>o.kind==="alumno")[0];
  assert.ok(runner,"Sin alumnos en A");
  const disc=A.snapshot.find(o=>o.kind==="chino");
  assert.ok(disc,"Sin chino en A");
  assert.ok(Math.hypot(disc.position[0]-runner.position[0],disc.position[2]-runner.position[2])<1.2,
   "El chino no viaja con el corredor: "+JSON.stringify([disc.position,runner.position]));
  const ball=B.snapshot.find(o=>o.kind==="balon");
  assert.ok(ball,"Sin balón en B");
  assert.equal(B.snapshot.filter(o=>o.kind==="alumno").length,6,"B: 6 en círculo");
 }
 console.log("escenas nuevas reproducidas (zigzag con transporte y círculo con pases)");

 /* Recuperación en un navegador nuevo (ida y vuelta completa). */
 const ctx2=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const page2=await ctx2.newPage();
 page2.on("dialog",d=>d.accept());
 await page2.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page2.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
 await page2.goto(BASE+"/");
 await page2.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 const compare=async(label,local)=>{
  const recovered=await page2.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),label);
  assert.ok(recovered,"No recuperado: "+label);
  const strip=r=>JSON.parse(JSON.stringify(r,(k,v)=>k==="id"||k==="updated"||k==="id"?undefined:v));
  assert.deepEqual(strip(recovered),strip(local),label+": propiedades no conservadas");
  // Propiedades críticas del contrato presentes tras la recuperación.
  if(label.includes("Zigzag")){
   const runnerObj=recovered.objects.find(o=>o.kind==="alumno");
   assert.ok(runnerObj.path.some(p=>p.at!==undefined),"Zigzag: puntos temporizados «at» perdidos");
   assert.ok(recovered.objects.some(o=>o.kind==="pica"),"Zigzag: picas perdidas");
   assert.ok(recovered.objects.find(o=>o.kind==="chino")?.carryCues?.length,"Zigzag: transporte del chino perdido");
   assert.ok(runnerObj.motionCues?.some(c=>c.action==="pick"),"Zigzag: acción pick perdida");
  }else{
   const ball=recovered.objects.find(o=>o.kind==="balon");
   assert.equal(ball.passSequence?.length,3,"Círculo: secuencia de pases perdida");
   assert.equal(ball.scale,1.2,"Círculo: escala perdida");
   assert.equal(ball.color,"#38bdf8","Círculo: color perdido");
   assert.ok(recovered.objects.filter(o=>o.kind==="alumno").length===6,"Círculo: formación perdida");
  }
 };
 await compare("Motor F2 · Zigzag picas",A.local);
 await compare("Motor F2 · Círculo pases",B.local);
 console.log("ida y vuelta completa: local ≡ NAS ≡ navegador nuevo (at, escala, color, pases, acciones y transportes conservados)");
 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK fase 2: contrato común + ida y vuelta con escenas genéricas nuevas");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
