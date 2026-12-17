const assert=require('node:assert/strict');

module.exports=async function seed(send,suffix){
  const updatedAt='2020-03-01T10:00:00.000Z';
  const game='legacy-game-'+suffix;
  const historical='historical-game-'+suffix;
  const session='legacy-session-'+suffix;
  const rows=[
    ['game',{id:game,title:'Archivo antiguo',manual:true,description:'Ficha original'}],
    ['game',{id:historical,title:'Ficha histórica',manual:false,description:'Ficha de catálogo'}],
    ['session',{id:session,name:'Clase antigua',games:[{id:game,minutes:12}]}],
    ['unit',{id:'legacy-unit-'+suffix,name:'Unidad antigua',sessionOrder:[session]}]
  ].map(([type,data])=>({type,id:data.id,data,version:0,updatedAt,deleted:false}));
  const inconsistent={...rows[0],data:{...rows[0].data,updatedAt:'2021-01-01T00:00:00.000Z'}};
  assert.equal((await send([inconsistent])).status,400);
  assert.equal((await send(rows)).status,200);
  const retry=rows.filter(r=>r.type==='game').map(r=>({...r,data:{...r.data,updatedAt}}));
  const result=await send(retry);
  assert.equal(result.status,200);
  for(const row of rows.filter(r=>r.type==='game'))
    assert.deepEqual(result.payload.items.find(x=>x.id===row.id),{...row,version:1});
  assert.equal((await send([{...retry[0],data:{...retry[0].data,title:'Conflicto real'}}])).status,409);

  return async pages=>{
    for(const page of pages){
      const local=await page.evaluate(async rows=>{
        const collections={game:games,session:savedSessions,unit:units};
        if(!await syncNow())return null;
        return rows.map(({type,id})=>collections[type].find(x=>x.id===id));
      },rows);
      assert.deepEqual(local,rows.map(row=>({...row.data,updatedAt})));
    }
    const {payload}=await send([]);
    for(const row of rows){
      assert.deepEqual(payload.items.find(x=>x.id===row.id),{...row,version:1});
    }
    console.log('OK legacy dates across three clients, original payloads and revisions unchanged');
  };
};
