const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fixtures=JSON.parse(execFileSync('python3',['-c',
 'import sys,json; sys.path.insert(0,"tests"); from test_studio_channels import fixtures; from ludo_ai import normalize_choreography; rows=fixtures(); [normalize_choreography(p) for p in rows]; print(json.dumps(rows))'],{encoding:'utf8'}));
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(()=>window.catalogReady&&window.reviewStudioDiagram);
  const studio=page.locator('#studioView'),panel=studio.locator('.studio-3d-panel');
  for(const p of fixtures){
   await page.evaluate(p=>window.reviewStudioDiagram(p),p);
   await studio.locator('[data-ai-apply]').click();
   assert.equal(await studio.locator('[data-game]').inputValue(),p.gameId);
   await studio.locator('[data-save]').click();
   const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('ludomundo_final_studio_v1')));
   assert.equal(records.at(-1).gameId,p.gameId);
   await studio.locator('[data-play]').click();
   await panel.locator('canvas').waitFor({state:'visible',timeout:30000});
   await panel.evaluate(p=>{p.dataset.inspectMotion='1';p.dataset.inspectPositions='1'});
   async function seek(t){
    await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
    return panel.evaluate(p=>({pose:JSON.parse(p.dataset.motionPose),positions:JSON.parse(p.dataset.positions)}));
   }
   const a=await seek(200),b=await seek(700);
   assert.equal(a.pose.length,p.items.filter(o=>['blue','red'].includes(o.kind)).length);
   if(p.gameId==='120j-028'){
    assert.notDeepEqual(a.positions[0].position,b.positions[0].position);
    assert.notDeepEqual(a.positions[1].position,b.positions[1].position);
    assert.ok(b.positions.at(-1).position[1]>.2,'scarf must be held above ground');
    assert.ok(Math.max(...b.pose[0].legs.flat().map(Math.abs))>.1,'runner must articulate legs');
    assert.ok(a.pose[1].arms[0][0]<-1,'arms must coexist with running');
   }
   console.log(p.gameId,'local save and 3D seek verified');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
