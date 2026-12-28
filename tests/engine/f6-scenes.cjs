/* Fase 6 · Verificación de las capacidades universales en el navegador:
 *  F1 passSequence generalizado (frisbee e indiaca vuelan);
 *  F2 una escena por familia (motor local vía API, sin Gemini): revisión,
 *     reproducción, guardado, sincronización y recuperación;
 *  F3 los 52 materiales y las 44 acciones disponibles desde Studio;
 *  F4 LUDO Vídeo IA: circuitos de todas las dinámicas. */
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
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&window.LudoEngine&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 const gameId=await page.waitForFunction(()=>{
  try{const list=(typeof games!=="undefined"?games:[]).filter(g=>!["page-review","fragment-review"].includes(g.kind)&&!["review","reference"].includes(g.visibility));return list.length?String(list[0].id):""}catch(e){return ""}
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
  await page.waitForTimeout(320);
  return panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||"[]")}));
 };
 const save=async name=>{
  const studio=page.locator("#studioView");
  await studio.locator("[data-duration]").fill("12");
  await studio.locator("[data-name]").fill(name);
  await studio.locator("[data-save]").click();
  await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
  const msg=await page.evaluate(()=>document.querySelector("[data-message]").textContent);
  assert.match(msg,/Guardada en este navegador/,"No se guardó "+name+": "+msg);
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000});
  return page.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),name);
 };

 /* F1 · passSequence generalizado: frisbee e indiaca vuelan. */
 for(const [kind,color] of [["frisbee","#f97316"],["indiaca","#fbbf24"]]){
  const items=[
   {kind:"blue",...toDiag(150,240),path:[],angle:90},
   {kind:"red",...toDiag(620,240),path:[],angle:270},
   {kind,...toDiag(154,244),path:[],color},
  ];
  const proposal={format:"ludomundo-diagram-v1",gameId,items,actions:[
   {player:0,action:"throw",from:20,to:28},{player:1,action:"catch",from:31,to:36}],
   transports:[]};
  // Sin transports: el vuelo lo gobierna passSequence (generalizado).
  proposal.items[2].passSequence=[{from:0,to:1,start:22,end:34}];
  const panel=await play(proposal);
  const s=await seek(panel,280);
  const flying=s.pos.find(o=>o.kind===kind);
  assert.ok(flying,"F1: "+kind+" sin render");
  assert.ok(flying.position[1]>.25,"F1: "+kind+" no vuela: "+JSON.stringify(flying.position));
  await panel.screenshot({path:"/private/tmp/f6-pase-"+kind+".png"});
  console.log("F1 passSequence generalizado: "+kind+" en vuelo a "+flying.position[1].toFixed(2)+" m");
 }

 /* F2 · Una escena por familia con el motor local (sin Gemini). */
 const families=[
  ["persecución","120j-013"],["relevos","120j-053"],["cooperación","120j-024"],
  ["oposición","120j-025"],["precisión","120j-081"],["deportes","120j-076"],
  ["circuitos","120j-086"],["expresión","120j-052"]];
 const generated=await page.evaluate(async({families,gameId})=>{
  const out=[];
  for(const [family,gid] of families){
   const game=(typeof games!=="undefined"?games:[]).find(g=>String(g.id)===gid);
   if(!game){out.push([family,null,"juego no encontrado"]);continue}
   const r=await fetch("/api/ai/chat",{method:"POST",
    headers:{"X-MotorLab-Token":sessionStorage.getItem("ludomundo_final_sync_settings"),"Content-Type":"application/json"},
    body:JSON.stringify({operation:"generate_diagram",provider:"simulated",students:10,counts:{},
     animated:true,choreography:true,catalog:[game]})});
   const d=await r.json();
   out.push([family,d.proposal||null,d.capabilityGaps?d.capabilityGaps.map(g=>g.message).join(" "):null]);
  }
  return out;
 },{families,gameId});
 for(const [family,proposal,gaps] of generated){
  assert.ok(proposal,"F2 "+family+": sin propuesta ("+(gaps||"")+")");
  const name="Motor F6 · "+family;
  const panel=await play(proposal);
  const s=await seek(panel,500);
  const pupils=s.pos.filter(o=>o.kind==="alumno").length;
  assert.ok(pupils>=2,"F2 "+family+": sin alumnos");
  const rec=await save(name);
  assert.ok(rec.objects.length>=2,"F2 "+family+": registro vacío");
  console.log("F2 "+family+": "+pupils+" alumnos, "+rec.objects.length+" objetos, guardada y sincronizada");
 }
 // Recuperación completa de una de ellas en navegador nuevo.
 {
  const ctx2=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
  const page2=await ctx2.newPage();
  page2.on("dialog",d=>d.accept());
  await page2.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
  await page2.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
  await page2.goto(BASE+"/");
  await page2.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
  const recovered=await page2.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),"Motor F6 · persecución");
  assert.ok(recovered&&recovered.objects.length>=2,"F2: persecución no recuperada");
  await ctx2.close();
  console.log("F2 recuperación en navegador nuevo OK");
 }

 /* F3 · Los 52 materiales y las 44 acciones disponibles en Studio. */
 {
  const materials=await page.evaluate(()=>[...document.querySelectorAll("[data-add-catalog] option")].map(o=>o.value));
  const actions=await page.evaluate(()=>[...document.querySelectorAll("[data-cue-action] option")].map(o=>o.value));
  assert.equal(materials.length,52,"F3: materiales en la paleta: "+materials.length);
  assert.equal(actions.length,44,"F3: acciones en el editor: "+actions.length);
  // Cada acción pasa el contrato en aislamiento y es reconocida por el motor.
  const invalid=await page.evaluate(actions=>{
   const bad=[];
   for(const action of actions){
    const r=window.LudoEngine.contract.validateActions([{player:0,action,from:10,to:30}],2);
    if(!r.ok)bad.push(action+": "+r.error);
   }
   return bad;
  },actions);
  assert.deepEqual(invalid,[],"F3: acciones rechazadas por el contrato: "+invalid.join(" | "));
  // Todos los materiales tienen definición completa en el catálogo.
  const missing=await page.evaluate(materials=>{
   const bad=[];
   for(const kind of materials){
    const m=window.LudoCatalog.material(kind);
    if(!m||!m.dimensions||!m.physics||!m.grips||!m.compatibleActions)bad.push(kind);
   }
   return bad;
  },materials);
  assert.deepEqual(missing,[],"F3: materiales sin definición: "+missing.join(","));
  console.log("F3 Studio: 52 materiales y 44 acciones disponibles y coherentes con el contrato");
 }

 /* F4 · LUDO Vídeo IA: circuitos de todas las dinámicas. */
 {
  const skills=[["none",{cone:6}],["bounce",{ball:2}],["dribble",{ball:2}],["air_pass",{ball:1}],
   ["hoop_cave",{hoop:4}],["hoop_cave_relay",{hoop:2}],["hoop_spin",{hoop:2}],["giant_ball_net",{ball:1,bench:3}]];
  const results=await page.evaluate(async skills=>{
   const out=[];
   for(const [skill,materials] of skills){
    const movement=skill==="air_pass"?"pass":(skill==="none"?"slalom":"relay");
    const r=await fetch("/api/video-ai/circuit",{method:"POST",
     headers:{"X-MotorLab-Token":sessionStorage.getItem("ludomundo_final_sync_settings"),"Content-Type":"application/json"},
     body:JSON.stringify({plan:{layout:"rows",movement,lanes:2,skill,materials},students:8})});
    const d=await r.json();
    out.push([skill,r.ok,d.objects?d.objects.length:0,d.error||null]);
   }
   return out;
  },skills);
  for(const [skill,ok,count,error] of results){
   assert.ok(ok&&count>0,"F4 "+skill+": "+error);
   console.log("F4 Vídeo IA "+skill+": "+count+" objetos");
 }
 }

 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK fase 6: passSequence universal, 8 familias, 52 materiales, 44 acciones y 8 dinámicas de vídeo");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
