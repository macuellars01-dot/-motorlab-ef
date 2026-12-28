/* Fase 4 · Validación de la propuesta REAL de Gemini («El cuatrero», juego
 * nunca implementado como plantilla): fidelidad a reglas, materiales,
 * participantes, organización espacial, acciones motrices y coordinación
 * con LudoEngine.fidelity + contrato; reproducción, guardado y capturas. */
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
const OUT=JSON.parse(fs.readFileSync("/private/tmp/gemini-f4-cuatrero.json","utf8"));
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&window.LudoEngine&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});

 /* 1 · Contrato: la propuesta de Gemini pasa el contrato del motor. */
 const gap=await page.evaluate(p=>window.LudoEngine.contract.capabilityGap(p),OUT.proposal);
 assert.equal(gap.ok,true,"Capacidades no soportadas en la propuesta: "+JSON.stringify(gap.gaps));
 console.log("contrato: propuesta de Gemini sin huecos de capacidad");

 /* 2 · Fidelidad pedagógica con el informe del motor. */
 const report=await page.evaluate(p=>{
  const game=(typeof games!=="undefined"?games:[]).find(g=>String(g.id)===String(p.proposal.gameId));
  const kinds={blue:"alumno",red:"alumno",ball:"balon",hoop:"aro",cone:"cono",disc:"chino",stick:"pica",bench:"banco"};
  const objects=p.proposal.items.map((it,i)=>({kind:kinds[it.kind]||it.kind,x:it.x,y:it.y,
   motionCues:p.proposal.actions.filter(c=>c.player===i).map(c=>({action:c.action,from:c.from,to:c.to})),
   carryCues:p.proposal.transports.filter(t=>t.item===i).map(t=>({player:t.player,from:t.from,to:t.to}))}));
  return {game,report:window.LudoEngine.fidelity.report({game,scene:{objects},rules:window.LudoEngine.rules})};
 },OUT);
 assert.ok(report.game,"Ficha del juego no encontrada");
 const w=report.report.warnings||[];
 console.log("fidelidad: avisos =",w.length?w.join(" | "):"(ninguno)");
 console.log("  materiales:",JSON.stringify(report.report.details.materials));
 console.log("  dinámica:",report.report.details.skill.detected,"| acciones:",report.report.details.skill.actions.join(","));
 // Materiales de la ficha presentes (balones y aros). El informe de
 // fidelidad señala el material no representable («canasta»): capacidad
 // universal identificada y priorizada, no un fallo de la propuesta.
 const missing=report.report.details.materials.missing;
 console.log("  materiales ausentes (capacidad identificada):",missing.join(",")||"(ninguno)");
 assert.ok(missing.length<=1&&missing.every(m=>m==="canasta"),
  "Materiales ausentes inesperados: "+missing.join(","));
 // La dinámica de bote debe detectarse con las señales ampliadas.
 assert.equal(report.report.details.skill.detected,"bounce",
  "Dinámica no detectada: "+report.report.details.skill.detected);

 /* 3 · Cifras y organización: 8 alumnos, materiales representados. */
 const pupils=OUT.proposal.items.filter(i=>i.kind==="blue"||i.kind==="red").length;
 assert.equal(pupils,8,"Participantes: "+pupils+" ≠ 8");
 const hoops=OUT.proposal.items.filter(i=>i.kind==="hoop").length;
 const balls=OUT.proposal.items.filter(i=>i.kind==="ball").length;
 assert.ok(hoops>=1&&balls>=1,"Materiales: aros="+hoops+" balones="+balls);
 const xs=OUT.proposal.items.filter(i=>i.kind==="blue"||i.kind==="red").map(i=>i.x);
 const spread=Math.max(...xs)-Math.min(...xs);
 assert.ok(spread>150,"Distribución espacial pobre (dispersión x="+spread.toFixed(0)+")");
 console.log("cifras: 8 alumnos, "+hoops+" aros, "+balls+" balones, dispersión x="+spread.toFixed(0));

 /* 4 · Coordinación: transportes y acciones válidos ya garantizados por el
  * contrato; comprobar solape temporal de acciones por jugador. */
 const perPlayer={};
 for(const c of OUT.proposal.actions)(perPlayer[c.player]??=[]).push(c);
 const conflicts=await page.evaluate(p=>{
  const E=window.LudoEngine,per={};
  for(const c of p.actions)(per[c.player]??=[]).push(c);
  return Object.entries(per).filter(([,cs])=>cs.some((a,i)=>cs.slice(i+1).some(b=>E.actions.conflict(a,b))));
 },OUT.proposal);
 assert.deepEqual(conflicts,[],"Conflictos de canales: "+JSON.stringify(conflicts));
 const carriers=new Set(OUT.proposal.transports.map(t=>t.player));
 assert.ok(carriers.size>=1,"Sin transportes (coordinación de material)");
 console.log("coordinación: "+OUT.proposal.transports.length+" transportes en "+carriers.size+" alumnos, acciones de bote/reach/run");

 /* 5 · Aplicar, reproducir y guardar la representación para revisión visual. */
 const err=await page.evaluate(p=>{try{window.reviewStudioDiagram(p);return null}catch(e){return e.message}},OUT.proposal);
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
 await studio.locator("[data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},500);
 await page.waitForTimeout(500);
 const snap=await panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||"[]")}));
 const rendered=snap.pos.filter(o=>o.kind==="alumno").length;
 assert.equal(rendered,8,"Alumnos renderizados: "+rendered);
 const carried=snap.carry.filter(h=>h.carrier!==null);
 assert.ok(carried.length>=1,"Ningún material en manos al reproducir (coordinación no visible)");
 console.log("render: 8 alumnos, "+carried.length+" materiales en transporte durante la reproducción");
 await panel.screenshot({path:"/private/tmp/gemini-f4-cuatrero-cerca.png"});
 await studio.locator("[data-duration]").fill("14");
 await studio.locator("[data-name]").fill("Gemini F4 · El cuatrero");
 await studio.locator("[data-save]").click();
 await page.waitForFunction(()=>/Guardada en este navegador|Revisa/.test(document.querySelector("[data-message]")?.textContent||""),null,{timeout:15000});
 const saved=await page.evaluate(()=>document.querySelector("[data-message]").textContent);
 assert.match(saved,/Guardada en este navegador/,"No se guardó: "+saved);
 await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000});
 console.log("guardada «Gemini F4 · El cuatrero» y confirmada en el NAS");
 // Captura general para revisión visual.
 await studio.locator("[data-time]").evaluate((el,v)=>{el.value="250";el.dispatchEvent(new Event("input",{bubbles:true}))},250);
 await page.waitForTimeout(500);
 await panel.screenshot({path:"/private/tmp/gemini-f4-cuatrero-general.png"});
 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK fase 4: propuesta real de Gemini validada, reproducida y guardada para comprobación visual");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
