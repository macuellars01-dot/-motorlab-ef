const assert=require('node:assert/strict');

module.exports=async function cardAnimation(page,peer){
  const button=page.locator('dialog[open] [data-create-animation]');
  const id=await button.getAttribute('data-create-animation');
  assert.match(id,/^manual-/);
  const title=await page.evaluate(id=>games.find(g=>g.id===id).title,id);
  await page.evaluate(()=>{
    const native=window.fetch;
    let attempts=0;
    window.fetch=(url,options)=>{
      if(!String(url).endsWith('/api/ai/chat'))return native(url,options);
      const request=JSON.parse(options.body);
      if(request.operation!=='generate_diagram')return native(url,options);
      window.animationRequest=request;
      const items=[{kind:'blue',x:45,y:45},{kind:'red',x:300,y:150}];
      if(++attempts>1)items[0].path=[{x:100,y:140},{x:225,y:45}];
      return Promise.resolve(new Response(JSON.stringify({reply:'Simulación gráfica',
        proposal:{format:'ludomundo-diagram-v1',gameId:request.catalog[0].id,items,...(request.choreography?{actions:[],transports:[]}:{})}})));
    };
  });
  const accept=d=>d.accept();
  page.on('dialog',accept);
  try{
    await button.click();
    const studio=page.locator('#studioView');
    assert.equal(await studio.locator('[data-game]').inputValue(),id);
    assert.ok(await studio.locator('[data-animated]').isChecked());
    if(title==='Meteoritos blancos'){
      assert.equal(await studio.locator('[data-ai-students]').inputValue(),'24');
      assert.equal(await studio.locator('[data-quantity=ball]').inputValue(),'6');
      assert.equal(await studio.locator('[data-quantity=hoop]').inputValue(),'12');
      assert.equal(await studio.locator('[data-quantity=blue]').inputValue(),'');
      await studio.locator('[data-quantity=ball]').fill('');
      await studio.locator('[data-quantity=hoop]').fill('');
    }
    await studio.locator('[data-ai-students]').fill('2');
    const generate=studio.locator('[data-ai-generate]'),apply=studio.locator('[data-ai-apply]');
    await generate.click();
    await studio.locator('[data-ai-status]').getByText(/estática/).waitFor({timeout:5000});
    assert.ok(await apply.isDisabled());
    await generate.click();
    await studio.locator('[data-ai-status]').getByText(/Propuesta abierta/).waitFor();
    assert.ok(await apply.isDisabled());
    assert.equal(await studio.locator('[data-object]').count(),2);
    assert.ok(await studio.locator('[data-update]').isDisabled());
    const sent=await page.evaluate(()=>window.animationRequest);
    assert.equal(sent.animated,true);
    assert.deepEqual(sent.catalog.map(g=>g.id),[id]);
    assert.equal(sent.catalog[0].title,title);
    await studio.locator('[data-object-picker]').selectOption({index:1});
    await studio.locator('[data-waypoint-add]').click();
    await studio.locator('[data-save]').click();
    const record=await page.evaluate(id=>studioSync.collect().find(r=>r.data?.gameId===id).data,id);
    assert.equal(record.objects[0].path.length,3);
    if(peer){
      assert.ok(await page.evaluate(()=>syncNow()));
      assert.ok(await peer.evaluate(()=>syncNow()));
      const copy=await peer.evaluate(id=>studioSync.collect().find(r=>r.data?.id===id).data,record.id);
      assert.equal(copy.gameId,id);
      assert.deepEqual(copy.objects,record.objects);
      await peer.evaluate(id=>openGame(id),id);
      peer.once('dialog',accept);
      await peer.locator('#gameDialog').getByText(record.name+' · Animación',{exact:true}).click();
    }
    const view=(peer||page).locator('#studioView');
    const obj=view.locator('[data-object]').first(),start=await obj.getAttribute('transform');
    await view.locator('[data-play]').click();
    await (peer||page).waitForFunction(()=>Number(document.querySelector('#studioView [data-time]').value)>30);
    await view.locator('[data-play]').click();
    assert.notEqual(await obj.getAttribute('transform'),start);
    await view.locator('[data-reset]').click();
    assert.equal(await obj.getAttribute('transform'),start);
    console.log('OK editable animated game, static response rejected, playback'+(peer?' on second client':''));
  }finally{page.off('dialog',accept)}
  await page.locator('[data-view=ai]').click();
};
