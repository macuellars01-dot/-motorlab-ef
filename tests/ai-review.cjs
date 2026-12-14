const assert=require('node:assert/strict');
module.exports=async page=>{
  await page.evaluate(()=>{
    games.push({id:'synthetic-review',title:'Órbitas violetas',description:'Transportar cometas lilas'});
    sessionStorage.setItem(KEYS.settings,'synthetic');
    const native=window.fetch;
    window.fetch=(url,options)=>{
      if(!String(url).endsWith('/api/ai/chat'))return native(url,options);
      const proposal={format:'ludomundo-games-import-v1',games:[{title:'Meteoritos blancos',description:'Saltar charcos',source:'Creación original'}]};
      return Promise.resolve(new Response(JSON.stringify({reply:'Ficha',proposal})));
    };
  });
  await page.locator('#ludoAiInput').fill('Crear ficha');
  await page.locator('#ludoAiForm button').click();
  await page.locator('#ludoAiImport').click();
  const draft=page.locator('dialog[open]');
  await draft.locator('[data-approve]').check();
  await draft.locator('[name=title]').fill('Orbitas violetas');
  assert.equal(await draft.locator('[data-approve]').isChecked(),false);
  await draft.getByText('Órbitas violetas',{exact:true}).click();
  await draft.getByText('Transportar cometas lilas',{exact:true}).waitFor();
  await draft.locator('[name=title]').fill('Meteoritos blancos');
  await draft.getByText('Órbitas violetas',{exact:true}).waitFor({state:'detached'});
  await page.evaluate(()=>sessionStorage.removeItem(KEYS.settings));
  page.once('dialog',d=>d.accept());
  await draft.getByText('Guardar fichas revisadas').click();
  await draft.getByText(/Pendiente del NAS/).waitFor();
  assert.ok(await draft.locator('[name=title]').evaluate(t=>t.readOnly));
  assert.ok(await page.locator('#ludoAiImport').isHidden());
  await page.evaluate(()=>sessionStorage.setItem(KEYS.settings,'synthetic'));
  await require('./card-animation.cjs')(page);
  await page.close();
};
