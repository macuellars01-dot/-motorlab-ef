const assert=require('node:assert/strict');
module.exports=async page=>{
  await page.evaluate(()=>{
    games.push({id:'synthetic-review',title:'Órbitas violetas',description:'Transportar cometas lilas'});
    sessionStorage.setItem(KEYS.settings,'synthetic');
  });
  const mock=route=>route.fulfill({json:{reply:'Ficha',proposal:{format:'ludomundo-games-import-v1',games:[{title:'Meteoritos blancos',description:'Saltar charcos',source:'Creación original'}]}}});
  await page.route('**/ai/chat',mock);
  await page.locator('#ludoAiInput').fill('Crear ficha');
  await page.locator('#ludoAiForm button').click();
  await page.locator('#ludoAiImport').click();
  const draft=page.locator('dialog[open]');
  await draft.locator('[name=title]').fill('Orbitas violetas');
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
  await page.unroute('**/ai/chat',mock);
};
