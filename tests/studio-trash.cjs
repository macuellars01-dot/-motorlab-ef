const assert=require('node:assert/strict');

module.exports=async function restoreAnimation(writer,reader,send,id){
  const name='Escena '+id;
  const before=(await send([])).payload.items.find(r=>r.type==='studio-representation'&&r.data?.name===name);
  const item=writer.locator('#studioView [data-list] .studio-recent-item').filter({hasText:name});
  writer.once('dialog',d=>d.accept());
  await item.getByText('Eliminar',{exact:true}).click();
  assert.ok(await writer.evaluate(async()=>{clearTimeout(syncTimer);if(activeSync)await activeSync;return syncNow()}));
  assert.ok(await reader.evaluate(()=>syncNow()));
  assert.ok(await reader.evaluate(key=>studioSync.collect().some(r=>r.id===key&&r.deleted),before.id));
  await reader.locator('#syncSettingsBtn').click();
  const panel=reader.locator('.nas-trash');
  await panel.getByText('Consultar papelera').click();
  const line=panel.locator('p').filter({hasText:name});
  assert.match(await line.textContent(),/LUDO Studio/);
  reader.once('dialog',d=>d.accept());
  await line.getByText('Recuperar').click();
  await panel.getByText('Recuperación confirmada por el NAS.').waitFor({timeout:8000});
  await reader.keyboard.press('Escape');
  assert.ok(await writer.evaluate(()=>syncNow()));
  const after=(await send([])).payload.items.find(r=>r.id===before.id);
  assert.equal(after.version,before.version+2);
  assert.deepEqual(after.data,{...before.data,updated:after.updatedAt});
  for(const client of [writer,reader]){
    const record=await client.evaluate(key=>studioSync.collect().find(r=>r.id===key),before.id);
    assert.deepEqual(record.data,after.data);
  }
  console.log('OK restored Studio animation, original objects, paths, timing and game link on both clients');
};
