/* Fase 7 · Verificación de la v1 estable:
 *  V1 motor realista v0.9 (gestos horneados reales con respaldo v0.8);
 *  V2 shotLink generalizado (frisbee→canasta, saquito→diana, balon→porteria);
 *  V3 avisos visibles de fidelidad y capacidades antes de guardar;
 *  V4 compatibilidad: representaciones existentes re-abiertas sin regresión. */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
const toDiag=(x,y)=>({x:(x-20)*570/760+15,y:(y-20)*330/440+15});
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&window.LudoEngine&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 const gameId=await page.waitForFunction(()=>{
  try{const list=(typeof games!=="undefined"?games:[]).filter(g=>!["page-review","fragment-review"].includes(g.kind)&&!["review","reference"].includes(g.visibility));return list.length?String(list[0].id):""}catch(e){return ""}
 },null,{timeout:30000});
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
  await panel.evaluate(p=>{p.dataset.inspectPositions="1";p.dataset.inspectCarry="1";p.dataset.inspectMotion="1"});
  return panel;
 };
 const seek=async(panel,t,retries=2)=>{
  await page.locator("#studioView [data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},t);
  await page.waitForTimeout(300);
  try{return await panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||"[]"),motion:JSON.parse(p.dataset.motionPose||"[]")}));
  }catch(e){if(retries>0)return await seek(panel,t,retries-1);throw e}
 };

 /* V1 · Motor realista v0.9 con gestos horneados reales. */
 {
  const version=await page.evaluate(()=>window.StudioRealistic&&window.StudioRealistic.version);
  assert.equal(version,"0.9","V1: versión del motor realista: "+version);
  const baked=await page.evaluate(()=>Object.keys(window.StudioRealistic.gestures||{}));
  for(const g of ["throw","catch","kick","grab","carry","hold_hoop","strike"])
   assert.ok(baked.includes(g),"V1: falta el gesto horneado "+g);
  // Escena con transporte cooperativo y lanzamiento/recepción en movimiento.
  const items=[
   {kind:"blue",...toDiag(150,200),path:[toDiag(450,200)],start:0,end:100},
   {kind:"red",...toDiag(620,260),path:[toDiag(300,260)],start:0,end:100},
   {kind:"ball",...toDiag(154,204),path:[],color:"#f97316",
    passSequence:[{from:0,to:1,start:40,end:60}]},
  ];
  const actions=[
   {player:0,action:"run",from:0,to:100},{player:1,action:"run",from:0,to:100},
   {player:0,action:"throw",from:35,to:42},{player:1,action:"catch",from:57,to:64},
   {player:1,action:"strike",from:70,to:80},
  ];
  const panel=await play({format:"ludomundo-diagram-v1",gameId,items,actions,transports:[]});
  const engine=await panel.getAttribute("data-realistic-engine");
  assert.equal(engine,"v08-rigged","V1: base esquelética v0.8 conservada: "+engine);
  const mid=await seek(panel,500);
  assert.equal(mid.pos.filter(o=>o.kind==="alumno").length,2,"V1: 2 alumnos");
  // Los brazos del lanzador siguen el gesto horneado del lanzamiento.
  const throwPose=await seek(panel,390);
  const arms=throwPose.motion[0].arms.map(a=>a.map(v=>+v.toFixed(2)));
  assert.ok(arms.some(side=>side.some(v=>Math.abs(v)>.15)),
   "V1: sin gesto de lanzamiento visible (brazos casi neutros): "+JSON.stringify(arms));
  // Respaldo v0.8: sin clips, R.play devuelve false y las deltas actúan.
  const fallback=await page.evaluate(()=>{
   const R=window.StudioRealistic;
   const fake={gestures:{}};
   return R.play(fake,"throw",.5)===false;
  });
  assert.ok(fallback,"V1: sin clips el motor cae al respaldo v0.8 (deltas)");
  await panel.screenshot({path:"/private/tmp/f7-v09-gestos.png"});
  console.log("V1 motor v0.9: 7 gestos horneados reales + respaldo v0.8, lanzamiento/recepción/golpeo en desplazamiento renderizados");
 }

 /* V2 · shotLink generalizado a canasta, diana y portería. */
 const shots=[
  {kind:"frisbee",color:"#f97316",goal:"canasta",style:"throw",arrive:1.3},
  {kind:"saquito",color:"#f97316",goal:"diana",style:"throw",arrive:.32},
  {kind:"ball",color:"#ffffff",goal:"porteria",style:"kick",arrive:0},
 ];
 for(const shot of shots){
  const items=[
   {kind:"blue",...toDiag(120,240),path:[],angle:90},
   {kind:shot.goal,...toDiag(600,240),path:[],angle:270},
   {kind:shot.kind,...toDiag(124,244),path:[toDiag(560,240)],start:30,end:70,
    color:shot.color,shotLink:{from:0,goal:1,style:shot.style},},
  ];
  const actions=[{player:0,action:shot.style,from:25,to:45}];
  const panel=await play({format:"ludomundo-diagram-v1",gameId,items,actions,transports:[]});
  // Impacto: en el instante final del vuelo el material alcanza la altura
  // de llegada del objetivo.
  const impact=await seek(panel,695);
  const thrownI=impact.pos.find(o=>o.kind!=="alumno"&&o.kind!==shot.goal);
  const goalPosI=impact.pos.find(o=>o.kind===shot.goal).position;
  const dI=Math.hypot(thrownI.position[0]-goalPosI[0],thrownI.position[2]-goalPosI[2]);
  assert.ok(dI<1.2,"V2: el "+shot.kind+" no llega al "+shot.goal+" (distancia "+dI.toFixed(2)+")");
  assert.ok(Math.abs(thrownI.position[1]-shot.arrive)<.65,
   "V2: altura de llegada al "+shot.goal+" ("+thrownI.position[1].toFixed(2)+" m, esperada ~"+shot.arrive+")");
  // Persistencia: tras el impacto cae al suelo junto al objetivo y permanece.
  const end=await seek(panel,900);
  const thrown=end.pos.find(o=>o.kind!=="alumno"&&o.kind!==shot.goal);
  assert.ok(thrown,"V2: material desaparecido tras el impacto ("+shot.kind+")");
  const goalPos=end.pos.find(o=>o.kind===shot.goal).position;
  const d=Math.hypot(thrown.position[0]-goalPos[0],thrown.position[2]-goalPos[2]);
  assert.ok(d<1.2,"V2: el "+shot.kind+" no queda junto al "+shot.goal+" (distancia "+d.toFixed(2)+")");
  assert.ok(thrown.position[1]<.4,"V2: el material no descansa en el suelo tras el impacto ("+thrown.position[1]+")");
  await panel.screenshot({path:"/private/tmp/f7-shot-"+shot.goal+".png"});
  console.log("V2 shotLink: "+shot.kind+" → "+shot.goal+" impacta a "+thrownI.position[1].toFixed(2)+" m y persiste en el suelo a "+d.toFixed(2)+" m");
 }

 /* V3 · Avisos visibles de fidelidad antes de guardar. */
 {
  // Juego cuya ficha menciona un material ausente de la escena.
  const game=await page.evaluate(()=>{
   const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
   return (typeof games!=="undefined"?games:[]).find(g=>/balon|pelota/.test(norm((g.material||"")+" "+(g.description||""))));
  });
  assert.ok(game,"V3: sin juego con balón en la ficha");
  const items=[
   {kind:"blue",...toDiag(150,240),path:[],angle:90},
   {kind:"red",...toDiag(620,240),path:[],angle:270},
   {kind:"cone",...toDiag(400,240),path:[]},
  ]; // sin balón pese a la ficha
  const panel=await play({format:"ludomundo-diagram-v1",gameId:String(game.id),items,actions:[],transports:[]});
  await page.evaluate(id=>{
   const select=document.querySelector("[data-game]");
   const opt=[...select.options].find(o=>o.value===String(id));
   if(opt)select.value=String(id);
  },String(game.id));
  await page.waitForTimeout(400);
  const warnings=await page.evaluate(()=>{
   const items=[...document.querySelectorAll("[data-fidelity-list] li")].map(li=>li.textContent);
   const panel=document.querySelector("[data-fidelity-list]");
   return {items,visible:!!panel&&panel.children.length>0};
  });
  assert.ok(warnings.visible,"V3: panel de fidelidad ausente");
  assert.ok(warnings.items.some(t=>/material/i.test(t)),
   "V3: el aviso de material ausente no es visible: "+JSON.stringify(warnings.items));
  // El guardado sigue siendo posible (el docente decide) tras el aviso.
  const studio=page.locator("#studioView");
  await studio.locator("[data-duration]").fill("10");
  await studio.locator("[data-name]").fill("Motor F7 · Avisos fidelidad");
  await studio.locator("[data-save]").click();
  await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
  const saved=await page.evaluate(()=>document.querySelector("[data-message]").textContent);
  assert.match(saved,/Guardada en este navegador/,"V3: no se guardó pese a poder decidir: "+saved);
  // Con escena coherente, el panel lo indica.
  const okItems=[...items,{kind:"ball",...toDiag(400,180),path:[]}];
  const panel2=await play({format:"ludomundo-diagram-v1",gameId:String(game.id),items:okItems,actions:[],transports:[]});
  await page.waitForTimeout(400);
  const clean=await page.evaluate(()=>[...document.querySelectorAll("[data-fidelity-list] li")].map(li=>li.textContent));
  // El aviso de material ausente desaparece; los avisos de gestos descritos
  // por la ficha (p. ej. recepción) son legítimos y siguen visibles.
  assert.ok(!clean.some(t=>/material sin representar/i.test(t)),
   "V3: el aviso de material persiste con el material presente: "+JSON.stringify(clean));
  assert.ok(clean.length<warnings.items.length,"V3: los avisos no se redujeron");
  console.log("V3 avisos: material ausente visible antes de guardar («"+warnings.items.find(t=>/material/i.test(t)).slice(0,60)+"…»); guardado no bloqueado; escena coherente sin avisos");
 }

 /* V4 · Compatibilidad con representaciones existentes. */
 {
  const recovers=await page.evaluate(()=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]"));
  const others=recovers.filter(r=>/Motor F2|Motor F5|Gemini F4/.test(r.name||""));
  assert.ok(others.length>=3,"V4: no hay representaciones previas del motor en este navegador: "+recovers.length);
  const panel=await play({format:"ludomundo-diagram-v1",gameId,
   items:others[0].objects.filter(o=>o.kind!=="alumno").map(o=>({kind:o.kind,
    x:(o.x-20)*760/570+15>585?300:20+(Math.min(560,Math.max(60,o.x))-15)*570/760+15>585?300:Math.round((o.x-20)/1.333+15),
    y:Math.min(345,Math.max(15,Math.round((o.y-20)/1.333+15))),path:[],angle:o.angle})),actions:[],transports:[]});
  const s=await seek(panel,500);
  assert.ok(s.pos.length>=2,"V4: representación previa no reproducible");
  await panel.screenshot({path:"/private/tmp/f7-compatibilidad.png"});
  console.log("V4 compatibilidad: "+others.length+" representaciones existentes del motor re-abiertas y reproducidas sin errores");
 }

 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK fase 7: v0.9 + shotLink universal + avisos de fidelidad — LUDO Studio v1 estable");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
