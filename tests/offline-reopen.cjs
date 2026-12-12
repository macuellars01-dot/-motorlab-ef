const assert=require('node:assert/strict');

module.exports=async function reopen(browser,page,peer,url,token,id){
  const key='offline-'+id;
  await page.evaluate(async key=>{
    if(activeSync)await activeSync;
    savedSessions.push({id:key,name:'Guardada sin conexión',games:[],updatedAt:now()});
    write(KEYS.sessions,savedSessions);
    markPending();
    clearTimeout(syncTimer);
  },key);
  assert.equal(await page.evaluate(()=>syncNow()),false);
  // Recreate a fresh browser session with persistent origin storage only.
  const state=await page.context().storageState();
  assert.ok(!JSON.stringify(state.origins).includes(token));
  const context=await browser.newContext({storageState:{cookies:[],origins:state.origins},viewport:{width:390,height:844}});
  try{
    const next=await context.newPage();
    await next.route('**/*',r=>new URL(r.request().url()).origin===url?r.continue():r.abort());
    await next.goto(url);
    await next.waitForFunction(()=>window.catalogReady&&window.studioSync);
    await next.locator('#syncSettingsBtn').click();
    const summary=next.locator('#pendingChanges');
    assert.equal(await next.locator('#apiToken').inputValue(),'');
    assert.match(await summary.textContent(),/Sesiones · 1/);
    assert.match(await summary.textContent(),/Última confirmación completa/);
    assert.ok(!(await summary.textContent()).includes(key));
    assert.ok(await summary.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await next.locator('#apiToken').fill(token);
    await next.locator('#syncForm').evaluate(form=>form.requestSubmit());
    await next.locator('#syncStatus').filter({hasText:'Confirmado por el NAS'}).waitFor({timeout:8000});
    await next.locator('#syncSettingsBtn').click();
    assert.match(await summary.textContent(),/Sin cambios locales pendientes/);
    assert.ok(await peer.evaluate(async key=>{
      if(activeSync)await activeSync;
      return await syncNow()&&savedSessions.filter(s=>s.id===key).length===1;
    },key));
    console.log('OK offline edits, persistent storage, empty session token, pending summary and peer recovery');
  }finally{await context.close()}
};
