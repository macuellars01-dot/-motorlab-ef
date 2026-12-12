const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch({headless:true});
  try{
   const page=await browser.newPage({viewport:{width:1280,height:900}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
   await page.addInitScript(()=>localStorage.setItem('motorlab_sessions',JSON.stringify([{id:'production-sentinel',name:'Production sentinel'}])));
   await page.goto('http://127.0.0.1:8765/');
   await page.waitForFunction(()=>window.catalogReady&&document.querySelector('#ludoAiView .studio-recent'),{},{timeout:60000});
   await page.locator('[data-view=home]').click();
   await page.locator('#homeGames').waitFor({state:'visible'});
   assert.ok(Number(await page.locator('#homeGames').textContent())>0);
   assert.equal(await page.locator('#homeSessions').textContent(),'0');
   await page.locator('[data-home-view=ai]').click();
   await page.locator('#ludoAiView').waitFor({state:'visible'});
   const planner=page.locator('#ludoAiView .studio-recent').filter({has:page.locator('[name=grade]')});
   await planner.locator('[name=grade]').selectOption('5');
   await planner.locator('[name=objectives]').fill('Coordinación, agilidad, saltos y cooperación');
   await planner.locator('[name=requireHoops]').check();
   await planner.locator('[name=requireBalls]').check();
   await planner.locator('form button[type=submit], form button.primary').click();
   const outcome=await planner.locator('[role=status]').textContent();
   console.log(engine.name()+' real catalog planner: '+outcome);
   if(await planner.locator('[data-review]').isVisible()){
    await planner.locator('[data-review]').click();
    const proposal=JSON.parse(await page.locator('#dataToolsJson').inputValue());
    assert.equal(proposal.sessions.length,1);
    const entries=proposal.sessions[0].games;
    assert.equal(entries.length,4);
    assert.equal(entries.reduce((sum,g)=>sum+Number(g.minutes),0),45);
    assert.equal(new Set(entries.map(g=>g.id)).size,4);
    assert.ok(await page.evaluate(ids=>ids.every(id=>games.some(g=>g.id===id)),entries.map(g=>g.id)));
    await page.locator('#closeDataTools').click();
   }else{assert.match(outcome,/No se encontró una combinación/)}
   await planner.locator('[name=planType]').selectOption('unit');
   await planner.locator('[name=unitName]').fill('Coordinación y cooperación');
   await planner.locator('[name=unitCount]').fill('12');
   await planner.locator('[name=unique]').check();
   await planner.locator('form button.primary').click();
   const unitOutcome=await planner.locator('[role=status]').textContent();
   console.log(engine.name()+' 12-session unit: '+unitOutcome);
   if(await planner.locator('[data-review]').isVisible()){
    await planner.locator('[data-review]').click();
    const p=JSON.parse(await page.locator('#dataToolsJson').inputValue());
    assert.equal(p.units.length,1);
    assert.equal(p.sessions.length,12);
    const ids=p.sessions.flatMap(s=>s.games.map(g=>g.id));
    assert.equal(ids.length,48);
    assert.equal(new Set(ids).size,48);
    assert.ok(p.sessions.every(s=>s.unitId===p.units[0].id&&s.games.length===4&&s.games.reduce((a,g)=>a+Number(g.minutes),0)===45));
    assert.ok(await page.evaluate(ids=>ids.every(id=>games.some(g=>g.id===id)),ids));
    await page.locator('#closeDataTools').click();
   }else{assert.match(unitOutcome,/No se encontró una combinación/);console.log('UNIT CAPACITY NOT MET: '+unitOutcome)}
   await planner.locator('[name=requireHoops]').uncheck();
   await planner.locator('[name=requireBalls]').uncheck();
   await planner.locator('[name=repeatCool]').check();
   await planner.locator('form button.primary').click();
   assert.ok(await planner.locator('[data-review]').isVisible(),await planner.locator('[role=status]').textContent());
   await planner.locator('[data-review]').click();
   const unit=JSON.parse(await page.locator('#dataToolsJson').inputValue());
   assert.equal(unit.sessions.length,12);
   const active=unit.sessions.flatMap(s=>s.games.slice(0,-1).map(g=>g.id));
   assert.equal(new Set(active).size,36);
   assert.ok(unit.sessions.every(s=>s.games.reduce((a,g)=>a+Number(g.minutes),0)===45));
   await page.locator('#closeDataTools').click();
   await page.locator('[data-view=studio]').click();
   await page.locator('#studioView').waitFor({state:'visible'});
   for(const kind of ['alumno','aro','balon','cono'])await page.locator('[data-add='+kind+']').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),4);
   await page.locator('[data-act=duplicate]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),5);
   await page.locator('[data-act=delete]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),4);
   await page.locator('[data-act=undo]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),5);
   await page.locator('[data-add=pica]').click();
   await page.locator('[data-act=undo]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),5);
   await page.locator('[data-act=redo]').click();
   assert.equal(await page.locator('#studioView [data-object]').count(),6);
   await page.locator('#studioView [data-game]').selectOption({index:1});
   await page.locator('#studioView [data-name]').fill('Smoke test');
   await page.locator('#studioView [data-save]').click();
   assert.match(await page.locator('#studioView [data-list]').textContent(),/Smoke test/);
   await page.reload();
   await page.waitForFunction(()=>window.catalogReady);
   await page.locator('[data-view=studio]').click();
   assert.match(await page.locator('#studioView [data-list]').textContent(),/Smoke test/);
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('motorlab_sessions'))[0].id),'production-sentinel');
   assert.deepEqual(errors,[]);
   console.log(engine.name()+': smoke checks passed');
  }finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
