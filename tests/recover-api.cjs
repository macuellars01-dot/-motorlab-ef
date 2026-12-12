const assert=require('node:assert/strict');

module.exports=async function checkRecovery(send,url,token,id){
  const row=suffix=>({id:id+suffix,type:'session',version:0,deleted:false,
    updatedAt:'2026-01-01T00:00:00Z',data:{id:id+suffix,name:'Clase',games:[]}});
  const old=row('-old'),fresh=row('-fresh');
  async function recover(items,secret=token){
    const res=await fetch(url+'/api/recover',{method:'POST',
      headers:{'X-MotorLab-Token':secret,'Content-Type':'application/json'},
      body:JSON.stringify({items})});
    return res.status;
  }
  assert.equal(await recover([old],'wrong'),401);
  assert.equal(await recover([old]),200);
  assert.equal(await recover([old]),200);
  const stale={...old,version:1};
  const changed={...stale,data:{...old.data,name:'Cambio desde otro dispositivo'}};
  assert.equal((await send([changed])).status,200);
  assert.equal(await recover([fresh,{...stale,version:2}]),409);
  const broken=row('-broken');
  broken.data.games=[id+'-missing'];
  assert.equal(await recover([fresh,broken]),422);
  const {payload}=await send([]);
  assert.ok(!payload.items.some(r=>[fresh.id,broken.id].includes(r.id)));
  assert.deepEqual(payload.items.find(r=>r.id===old.id),{...changed,version:2});
  console.log('OK recovery auth, replay, stale conflict and missing reference rollback');
};
