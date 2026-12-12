const assert=require('node:assert/strict');

module.exports=async page=>{
  const studio=page.locator('#studioView');
  const status=studio.locator('[data-ai-status]');
  const generate=studio.locator('[data-ai-generate]');
  const apply=studio.locator('[data-ai-apply]');
  const fill=(k,n)=>studio.locator('[data-quantity='+k+']').fill(String(n));
  let calls=0;
  const route='**/api/ai/chat';
  await page.route(route,async request=>{
    const data=request.request().postDataJSON();
    assert.equal(data.operation,'generate_diagram');
    assert.deepEqual(data.counts,{blue:1,red:1,moving:1,ball:0,goal:1});
    const items=[{kind:'blue',x:40,y:40,tx:120,ty:40},{kind:'red',x:160,y:40}];
    if(++calls===2)items.push({kind:'goal',x:250,y:40});
    await request.fulfill({json:{reply:'Simulación',proposal:{format:'ludomundo-diagram-v1',gameId:data.catalog[0].id,items}}});
  });
  await studio.locator('[data-ai-students]').fill('2');
  await studio.locator('details:has([data-quantity]) summary').click();
  for(const [k,n] of Object.entries({blue:2,red:1,moving:1,ball:0,goal:1}))await fill(k,n);
  await generate.click();
  assert.match(await status.textContent(),/Revisa los equipos/);
  assert.equal(calls,0);
  await fill('blue',1);
  for(const attempt of [1,2]){
    page.once('dialog',d=>d.accept());
    await generate.click();
    await page.waitForFunction(()=>!document.querySelector('[data-ai-generate]').disabled);
    assert.equal(calls,attempt);
    assert.equal(await apply.isDisabled(),attempt===1);
    if(attempt===1)assert.match(await status.textContent(),/Porterías/);
  }
  page.once('dialog',d=>d.accept());
  await apply.click();
  assert.equal(await studio.locator('[aria-label^="porteria "]').count(),1);
  assert.equal(await studio.locator('[data-object]').count(),3);
  await page.unroute(route);
  console.log('OK diagram team, movement and equipment constraints with simulated AI');
};
