const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(()=>window.catalogReady&&window.reviewStudioDiagram);
  await page.evaluate(()=>{
   const items=[],actions=[];
   for(let i=0;i<25;i++){
    const x=75+(i%5)*110,y=48+Math.floor(i/5)*64;
    items.push({kind:i%2?'blue':'red',x,y,path:[{x:x+35,y},{x,y}]});
    actions.push({player:i,action:'walk',from:0,to:100});
   }
   for(let i=0;i<5;i++)items.push({kind:'disc',x:110+i*110,y:333,path:[]});
   window.reviewStudioDiagram({format:'ludomundo-diagram-v1',gameId:'120j-001',items,actions,transports:[]});
  });
  const studio=page.locator('#studioView');
  await studio.locator('[data-ai-apply]').click();
  assert.equal(await studio.locator('[data-object]').count(),30);
  await studio.locator('[data-duration]').fill('20');
  await studio.locator('[data-play]').click();
  const canvas=studio.locator('.studio-3d-panel canvas');
  await canvas.waitFor({state:'visible',timeout:20000});
  const measure=async quality=>{
   await studio.locator('[data-quality-3d]').selectOption(quality);
   const report=await page.evaluate(()=>new Promise(resolve=>{
    const slider=document.querySelector('#studioView [data-time]');
    const start=performance.now(),initial=Number(slider.value),frames=[];
    let last=start;
    function frame(now){frames.push(now-last);last=now;
     if(now-start>=1500){resolve({frames:frames.length,elapsed:now-start,progress:Math.abs(Number(slider.value)-initial),maxFrameMs:Math.round(Math.max(...frames))});return}
     requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
   }));
   assert.ok(report.frames>1,'No animation frames');
   assert.ok(report.progress>0,'Timeline did not advance');
   return report;
  };
  await studio.locator('[data-camera-3d]').selectOption('auto');
  const automatic=await measure('auto');
  assert.equal(await studio.locator('.studio-3d-panel').getAttribute('data-director-shot'),'wide');
  const metrics=await studio.locator('.studio-3d-panel').evaluate(p=>({drawCalls:Number(p.dataset.drawCalls),batchedParts:Number(p.dataset.batchedParts),contactShadows:Number(p.dataset.contactShadows)}));
  // Los alumnos usan ahora el GLB realista v0.8 (mallas con esqueleto, no fusionables); el resto de materiales rígidos conserva el loteo.
  assert.ok(metrics.batchedParts>=5,'Rigid materials did not batch alongside rigged pupils');
  assert.ok(metrics.drawCalls<900,'Unexpected draw call count');
  assert.equal(metrics.contactShadows,25,'Every pupil has a single instanced contact shadow');
  const fluid=await measure('smooth');
  fs.mkdirSync('studio-preview',{recursive:true});
  // Freeze only after both live measurements. Software WebGL may block
  // Playwright's stability check while the class keeps rendering.
  await studio.locator('[data-play]').evaluate(button=>{
   if(button.textContent.includes('Pausar'))button.click();
  });
  await canvas.screenshot({path:'studio-preview/04-clase-25.png',timeout:20000});
  fs.writeFileSync('studio-preview/class-performance.json',JSON.stringify({environment:'Chromium headless software WebGL (not iPad)',students:25,objects:30,automatic,fluid,metrics},null,2));
  assert.deepEqual(errors,[]);
  console.log('Verified 25-pupil WebGL scene and quality controls.',JSON.stringify({automatic,fluid,metrics}));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
