const assert=require('node:assert/strict');

module.exports=async function testTrash(send,url,token,id,page,peer){
  const headers={'X-MotorLab-Token':token,'Content-Type':'application/json'};
  const api=async payload=>fetch(url+'/api/undelete',{method:'POST',headers,body:JSON.stringify(payload)});
  const stamp=new Date().toISOString();
  const original=['session','unit'].map(type=>{
    const key='trash-'+type+'-'+id;
    const data={id:key,name:key,updatedAt:stamp};
    if(type==='session')Object.assign(data,{games:['120j-001'],unitId:'trash-unit-'+id});
    else data.sessionOrder=['trash-session-'+id];
    return {type,id:key,updatedAt:stamp,version:0,deleted:false,data};
  });
  assert.equal((await fetch(url+'/api/trash')).status,401);
  assert.equal((await send(original)).status,200);
  const tombs=original.map(r=>({...r,deleted:true,data:null,version:1}));
  assert.equal((await send(tombs)).status,200);
  const [session,unit]=tombs.map(r=>({type:r.type,id:r.id,version:2}));
  assert.equal((await api({...session,version:4})).status,409);
  assert.equal((await api({...unit,type:'game'})).status,400);
  if(page){
    assert.ok(await page.evaluate(()=>syncNow()));
    await page.locator('#syncSettingsBtn').click();
    const box=page.locator('.nas-trash');
    await box.getByText('Consultar papelera').click();
    const button=box.locator('p').filter({hasText:session.id}).locator('button');
    page.once('dialog',d=>d.dismiss());
    await button.click();
    page.once('dialog',d=>d.accept());
    await button.click();
    await box.getByText('Recuperación confirmada por el NAS.').waitFor({timeout:8000});
    await page.keyboard.press('Escape');
  }else assert.equal((await api(session)).status,200);
  assert.equal((await api(session)).status,200);
  assert.equal((await api(unit)).status,200);
  const rows=(await send([])).payload.items;
  for(const item of [unit,session]){
    const row=rows.find(r=>r.id===item.id);
    assert.equal(row.version,3);
    assert.equal(row.deleted,false);
    if(item===unit)assert.deepEqual(row.data.sessionOrder,[]);
    else assert.equal(row.data.unitId,'');
  }
  const restored=rows.find(r=>r.id===session.id);
  const updated={...restored,data:{...restored.data,name:'Actualizada'}};
  assert.equal((await send([updated])).status,200);
  assert.equal((await api(session)).status,409);
  assert.equal((await send([])).payload.items.find(r=>r.id===session.id).data.name,'Actualizada');
  if(peer)assert.ok(await peer.evaluate(async key=>await syncNow()&&savedSessions.some(s=>s.id===key),session.id));
  console.log('OK trash, original IDs, stale refusal, detached unit and idempotent retry');
};
