/* Studio real: muestra continua del hueso de la mano a la malla del balón.
 * No acredita la recogida, suelta, dedos ni ausencia de penetración de la piel. */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const base=process.env.LUDO_BASE||"http://127.0.0.1:8765";
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 try{
  const page=await browser.newPage({viewport:{width:1200,height:900}}),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/");
  await page.waitForFunction(()=>typeof reviewStudioDiagram==="function"&&window.catalogReady,null,{timeout:30000});
  await page.evaluate(()=>reviewStudioDiagram({format:"ludomundo-diagram-v1",gameId:"120j-001",
   items:[{kind:"blue",x:200,y:170,path:[{x:250,y:170}],start:20,end:80},
          {kind:"ball",x:200,y:170,path:[]}],
   actions:[{player:0,action:"pick",from:0,to:20}],transports:[{item:1,player:0,from:20,to:80}]}));
  await page.locator("[data-ai-apply]").click();
  await page.evaluate(()=>{const a=studioEngineScene().objects;
   document.querySelector(".studio-3d-panel").dataset.contactProbe=JSON.stringify({actor:a[0].id,material:a[1].id,anchor:"rightHand"});});
  await page.locator("[data-play]").click();
  const panel=page.locator(".studio-3d-panel");
  await panel.locator("canvas").waitFor({state:"visible",timeout:30000});
  await page.waitForFunction(()=>{const s=JSON.parse(document.querySelector(".studio-3d-panel").dataset.contactSamples||"[]");return s.length&&s.at(-1).t>=.99},null,{timeout:30000});
  const result=await panel.evaluate(p=>({engine:p.dataset.realisticEngine,truncated:p.dataset.contactProbeTruncated,
   samples:JSON.parse(p.dataset.contactSamples||"[]")}));
  assert.equal(result.engine,"v08-rigged");assert.equal(result.truncated,"0");
  assert.ok(result.samples.every(x=>!x.error),JSON.stringify(result.samples.filter(x=>x.error)));
  assert.equal(new Set(result.samples.map(x=>x.rig)).size,1,"el rig no debe recrearse durante la reproducción");
  const held=result.samples.filter(x=>x.t>=.30&&x.t<=.70);
  assert.ok(held.length>=8&&held.at(-1).t-held[0].t>.35,"muestreo temporal insuficiente");
  assert.ok(Math.max(...held.map(x=>x.distance))<.025,"hueso separado de la superficie durante el transporte");
  assert.deepEqual(errors,[]);
  console.log(`Superficie 3D: ${held.length} muestras de transporte, máximo ${Math.max(...held.map(x=>x.distance)).toFixed(4)} m; recogida y suelta sin acreditar`);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
