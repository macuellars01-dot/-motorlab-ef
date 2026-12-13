const assert=require('node:assert/strict');

module.exports=async function catalog(browser,url){
  const page=await browser.newPage({serviceWorkers:'block'});
  const updatedAt='2026-01-01T00:00:00.000Z';
  const items=Array.from({length:2876},(_,i)=>{
    const id='manual-load-'+i;
    return {type:'game',id,version:1,updatedAt,deleted:false,
      data:{id,title:'Prueba '+i,description:'a'.repeat(1000),manual:true,updatedAt}};
  });
  const sent=[];
  await page.route('**/api/sync',route=>{
    const changes=route.request().postDataJSON().items;
    sent.push(changes.map(r=>[r.id,r.version]));
    if(changes.length===1)items[0]={...changes[0],version:2};
    return route.fulfill({json:{protocol:2,items}});
  });
  try{
    async function open(){
      await page.goto(url);
      await page.waitForFunction(()=>window.catalogReady&&window.studioSync);
    }
    const sync=()=>page.evaluate(async()=>{
      sessionStorage.setItem(KEYS.settings,'synthetic');
      try{return await syncNow()}finally{sessionStorage.removeItem(KEYS.settings)}
    });
    await open();
    assert.ok(await sync());
    assert.ok(await page.evaluate(()=>localStorage.getItem(KEYS.sync+'.versions').length<500000));
    await open();
    assert.ok(await sync());
    await page.evaluate(id=>{
      const all=read(KEYS.overrides,{});
      all[id].title='Cambio local';
      write(KEYS.overrides,all);
    },items[0].id);
    await open();
    assert.ok(await sync());
    assert.deepEqual(sent,[[],[],[[items[0].id,1]]]);
    await open();
    items[1].data.title='Cambio sin revisión';
    assert.equal(await sync(),false);
    assert.equal(await page.evaluate(id=>read(KEYS.overrides,{})[id].title,items[1].id),'Prueba 1');
    console.log('OK 2876 synthetic games, compact revisions, offline edit, invalid revision blocked');
  }finally{await page.close()}
};
