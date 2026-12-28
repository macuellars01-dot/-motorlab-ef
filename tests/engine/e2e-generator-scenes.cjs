/* Fase 3 · Flujo real de extremo a extremo con el proveedor simulado:
 * descripción del juego → LUDO IA (motor local) → propuesta → revisión →
 * pizarra 3D → reproducción → guardado → sincronización → recuperación en
 * un navegador nuevo. Las escenas NO se construyen a mano: las compone el
 * generador local del motor con las primitivas universales.
 * Además: una dinámica no soportada (aro vertical) informa de la capacidad
 * faltante y NO genera representación. Sin Gemini. */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const page=await ctx.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}
  const native=window.fetch;window.__providerCalls=[];
  window.fetch=(url,options)=>{if(String(url).endsWith("/ai/chat")){try{window.__providerCalls.push(JSON.parse(options?.body||"{}").provider||"auto")}catch(e){}}return native(url,options)};
 },TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 // Candidatos NUEVOS del catálogo (no usados en pruebas anteriores) por
 // descripción: círculo con pases, relevos por filas, aro vertical.
 const candidates=await page.evaluate(()=>{
  const list=(typeof games!=="undefined"?games:[]).filter(g=>!["page-review","fragment-review"].includes(g.kind)&&!["review","reference"].includes(g.visibility));
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const text=g=>norm([g.description,g.material,g.organization,g.development].join(" "));
  const used=new Set(["manual-1795643793063-ehf87d","manual-1795643793063-uvedap","video-fd8ea5113b5f080a4d237d59b814d27dac8936db125b5a3f79ff9efca47b71e5"]);
  const pick=re=>list.find(g=>!used.has(String(g.id))&&re.test(text(g)));
  const first=(...res)=>list.find(g=>!used.has(String(g.id))&&res.every(re=>re.test(text(g))));
  return {
   circle:first(/circulo/,/balon|pelota|pase/),
   relay:first(/relevo/),
   // Dinámica no soportada: aro vertical (hoop_cave) o bote (bounce).
   hoop:first(/(aro.{0,80}(atraves|agach|sostien|cueva))|((atraves|agach|sostien|cueva).{0,80}aro)/)||first(/\bbota\w*\b/),
  };
 });
 assert.ok(candidates.circle,"No hay juego de círculo con pases sin usar en el catálogo");
 assert.ok(candidates.hoop,"No hay juego de aro vertical sin usar en el catálogo");
 console.log("juegos nuevos elegidos: círculo="+candidates.circle.id+" aro="+(candidates.hoop&&candidates.hoop.id)+(candidates.relay?" relevo="+candidates.relay.id:""));

 const generate=async(game,students,name)=>{
  await page.locator("[data-view=studio]").click();
  const studio=page.locator("#studioView");
  await studio.waitFor({state:"visible"});
  await page.locator("[data-game]").focus();
  await page.selectOption("[data-game]",String(game.id));
  await page.evaluate(()=>{document.querySelector("#aiProvider").value="simulated";
   // Cantidades automáticas vacías: las fija el generador del motor.
   for(const input of document.querySelectorAll("#quantities input, [data-quantities] input"))input.value="";});
  await studio.locator("[data-ai-students]").fill(String(students));
  await studio.locator("[data-ai-generate]").click();
  const status=await page.waitForFunction(()=>{
   const t=document.querySelector("[data-ai-status]")?.textContent||"";
   return t&&!/^Generando/.test(t)?t:"";
  },null,{timeout:60000});
  return String(status);
 };
 const applyPlaySave=async(game,name)=>{
  const studio=page.locator("#studioView");
  // La aplicación automática puede haber aplicado ya la propuesta.
  if(await studio.locator("[data-ai-apply]").isEnabled())
   await studio.locator("[data-ai-apply]").click();
  await studio.locator("[data-play]").click();
  const panel=studio.locator(".studio-3d-panel");
  await panel.locator("canvas").waitFor({state:"visible",timeout:60000});
  await panel.evaluate(p=>{p.dataset.inspectPositions="1";p.dataset.inspectCarry="1"});
  await studio.locator("[data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},500);
  await page.waitForTimeout(400);
  const snap=await panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||"[]")}));
  await studio.locator("[data-duration]").fill("12");
  await studio.locator("[data-name]").fill(name);
  await studio.locator("[data-save]").click();
  await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
  const saved=await page.evaluate(()=>document.querySelector("[data-message]").textContent);
  assert.match(saved,/Guardada en este navegador/,"No se guardó "+name+": "+saved);
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000});
  const local=await page.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),name);
  assert.ok(local,"Registro local ausente: "+name);
  return {local,snap};
 };

 /* 1 · Círculo con pases: generación completa y guardado. */
 const nameA="Motor F3 · Círculo IA local";
 const statusA=await generate(candidates.circle,8,nameA);
 assert.match(statusA,/Propuesta determinista|Motor local|simulado/i,"Estado inesperado: "+statusA);
 assert.doesNotMatch(statusA,/Capacidades del motor no soportadas/,"No debería haber huecos: "+statusA);
 const A=await applyPlaySave(candidates.circle,nameA);
 assert.equal(A.snap.pos.filter(o=>o.kind==="alumno").length,8,"Círculo: 8 alumnos");
 assert.ok(A.snap.pos.some(o=>o.kind==="balon"),"Círculo: balón presente");
 assert.ok(A.local.objects.some(o=>o.passSequence?.length),"Círculo: secuencia de pases guardada");
 assert.ok(A.local.objects.some(o=>o.motionCues?.length),"Círculo: acciones guardadas");
 console.log("círculo: generado por el motor local, reproducido y guardado (pases y acciones en el registro)");

 /* 2 · Relevos por filas (si hay candidato): trayectoria temporizada. */
 if(candidates.relay){
  const nameR="Motor F3 · Relevos IA local";
  const statusR=await generate(candidates.relay,12,nameR);
  if(!/Capacidades del motor no soportadas/.test(statusR)){
   const R=await applyPlaySave(candidates.relay,nameR);
   assert.equal(R.snap.pos.filter(o=>o.kind==="alumno").length,12,"Relevos: 12 alumnos");
   const runner=R.local.objects.find(o=>(o.path||[]).some(p=>p.at!==undefined));
   assert.ok(runner,"Relevos: trayectoria temporizada en el registro");
   console.log("relevos: generado, reproducido y guardado con trayectoria temporizada");
  }else console.log("relevos: dinámica no soportada, informada correctamente");
 }

 /* 3 · Aro vertical (hoop_cave): capacidad RECUPERADA de las plantillas de
  * vídeo, reutilizada sin duplicar y pasada por el contrato. */
 const nameH="Motor F4 · Aros IA local";
 const statusH=await generate(candidates.hoop,8,nameH);
 assert.doesNotMatch(statusH,/Capacidades del motor no soportadas/,"No debería haber huecos: "+statusH);
 const H=await applyPlaySave(candidates.hoop,nameH);
 const hoopActions=[...new Set(H.local.objects.flatMap(o=>(o.motionCues||[]).map(c=>c.action)))];
 assert.ok(hoopActions.includes("hold_hoop_vertical"),"Sin sostenedor de aro: "+hoopActions.join(","));
 assert.ok(hoopActions.includes("pass_through_hoop"),"Sin atravesar el aro: "+hoopActions.join(","));
 assert.ok(H.local.objects.some(o=>o.kind==="aro"&&(o.carryCues||[]).length),"Aros sin transporte (sostenedor)");
 console.log("aro vertical: recuperado de las plantillas, generado, reproducido y guardado ("+hoopActions.join(",")+")");

 /* 4 · Proveedor: solo llamadas simuladas (cero Gemini). */
 const calls=await page.evaluate(()=>window.__providerCalls);
 assert.ok(calls.length>=2,"Llamadas al chat: "+calls.length);
 assert.ok(calls.every(c=>c==="simulated"),"Llamadas no simuladas: "+JSON.stringify(calls));
 console.log("proveedor: "+calls.length+" llamadas, todas al motor local (simulado)");

 /* 5 · Recuperación en navegador nuevo. */
 const ctx2=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const page2=await ctx2.newPage();
 page2.on("dialog",d=>d.accept());
 await page2.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page2.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
 await page2.goto(BASE+"/");
 await page2.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 const recovered=await page2.evaluate(n=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.name===n),nameA);
 assert.ok(recovered,"No recuperado: "+nameA);
 const strip=r=>JSON.parse(JSON.stringify(r,(k,v)=>k==="id"||k==="updated"?undefined:v));
 assert.deepEqual(strip(recovered),strip(A.local),"Círculo: propiedades no conservadas tras recuperación");
 assert.ok(recovered.objects.some(o=>o.passSequence?.length),"Círculo: pases tras recuperación");
 console.log("recuperación en navegador nuevo: registro idéntico (pases, acciones y trayectorias conservados)");

 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK fase 3: descripción → representación 3D → guardado → sincronización → recuperación con el motor local");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
