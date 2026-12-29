/* Regresión local: referencias de shotSequence al aplicar y guardar un borrador.
 * Requiere servidor estático exclusivo en 127.0.0.1:8791 y Playwright. */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
(async()=>{
 const browser=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
 try{
  const page=await browser.newPage();
  await page.route("**/*",route=>new URL(route.request().url()).origin==="http://127.0.0.1:8791"?route.continue():route.abort());
  page.on("dialog",dialog=>dialog.accept());
  await page.goto("http://127.0.0.1:8791/");
  await page.waitForFunction(()=>window.catalogReady&&window.reviewStudioDiagram);
  await page.evaluate(()=>window.reviewStudioDiagram({format:"ludomundo-diagram-v1",gameId:"120j-001",items:[
   {kind:"blue",x:120,y:140,path:[]},
   {kind:"goal",x:500,y:140,path:[]},
   {kind:"ball",x:120,y:140,path:[],shotSequence:[{from:0,goal:1,style:"kick",heldFrom:10,heldTo:25,start:30,end:50,landing:[0,0]}]}
  ],actions:[{player:0,action:"kick",from:20,to:40}],transports:[]}));
  const studio=page.locator("#studioView");
  await studio.locator("[data-ai-apply]").click();
  const objects=await page.evaluate(()=>window.studioEngineScene().objects);
  const player=objects.find(o=>o.kind==="alumno"),goal=objects.find(o=>o.kind==="porteria"),ball=objects.find(o=>o.kind==="balon");
  assert.equal(ball.shotSequence[0].from,player.id);
  assert.equal(ball.shotSequence[0].goal,goal.id);
  await studio.locator("[data-play]").click();
  const panel=studio.locator(".studio-3d-panel");
  await panel.locator("canvas").waitFor({state:"visible",timeout:30000});
  await panel.evaluate(p=>p.dataset.inspectPositions="1");
  const position=async t=>{
   await studio.locator("[data-time]").evaluate((el,n)=>{el.value=String(n);el.dispatchEvent(new Event("input",{bubbles:true}));},t);
   return panel.evaluate(p=>JSON.parse(p.dataset.positions).find(o=>o.kind==="balon").position);
  };
  const held=await position(200),flight=await position(350),landed=await position(550);
  assert.ok(held[0]<flight[0]&&flight[0]<landed[0],JSON.stringify({held,flight,landed}));
  await studio.locator("[data-save]").click();
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").at(-1));
  assert.equal(saved.objects.find(o=>o.kind==="balon").shotSequence[0].goal,goal.id);
  await page.reload();
  await page.waitForFunction(()=>window.studioSync);
  assert.ok(await page.evaluate(id=>studioSync.collect().some(r=>r.data?.id===id&&r.data.objects.some(o=>o.shotSequence?.length)),saved.id));
  console.log("OK secuencia de tiro: remapeo, vuelo 3D y persistencia local");
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
