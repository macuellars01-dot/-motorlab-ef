const assert=require('node:assert/strict');

module.exports=async function retry(writer,reader,id){
  const legacy='manual-undated-'+id;
  assert.ok(await writer.evaluate(async key=>{
    const game={id:key,title:'Favorito antiguo',description:'Original',favorite:true,manual:true};
    write(KEYS.overrides,{...read(KEYS.overrides,{}),[key]:game});
    games.push(game);
    const before=JSON.stringify(buildLocalRecords());
    await new Promise(resolve=>setTimeout(resolve,35));
    if(before!==JSON.stringify(buildLocalRecords()))return false;
    return await syncNow() && await syncNow();
  },legacy));
  assert.ok(await reader.evaluate(()=>syncNow()));
  for(const page of [writer,reader]){
    assert.deepEqual(await page.evaluate(key=>{
      const g=games.find(game=>game.id===key);
      return [g.favorite,g.updatedAt,baseline[recordKey({type:'game',id:key})].version];
    },legacy),[true,'1970-01-01T00:00:00.000Z',1]);
  }
  const key='manual-retry-'+id;
  // Lose the response after the real server commits.
  await writer.route('**/api/sync',async route=>{
    const response=await route.fetch();
    assert.equal(response.status(),200);
    await route.abort();
  },{times:1});
  assert.equal(await writer.evaluate(key=>{
    const g={id:key,title:'Prueba de reconexión',description:'Original',manual:true,updatedAt:now()};
    games.push(g);
    persistGame(g);
    clearTimeout(syncTimer);
    return syncNow();
  },key),false);
  assert.equal(await writer.evaluate(()=>syncState),'error');
  assert.ok(await reader.evaluate(()=>syncNow()));
  assert.ok(await writer.evaluate(()=>syncNow()));
  for(const page of [reader,writer]){
    assert.equal(await page.evaluate(id=>baseline[recordKey({type:'game',id})].version,key),1);
  }
  for(const mode of ['missing','duplicate','changed']){
    await reader.route('**/api/sync',async route=>{
      const response=await route.fetch();
      const json=await response.json();
      const row=json.items.find(r=>r.id===key);
      if(mode==='missing')json.items=json.items.filter(r=>r.id!==key);
      if(mode==='duplicate')json.items.push(row);
      if(mode==='changed')row.data.description='Otra base';
      // The altered body is already decoded. Do not copy gzip headers.
      await route.fulfill({status:200,json});
    },{times:1});
    assert.equal(await reader.evaluate(()=>syncNow()),false);
    assert.equal(await reader.evaluate(id=>games.find(g=>g.id===id).description,key),'Original');
  }
  assert.ok(await reader.evaluate(()=>syncNow()));
  console.log('OK lost acknowledgement, idempotent retry, incomplete and inconsistent snapshots');
};
