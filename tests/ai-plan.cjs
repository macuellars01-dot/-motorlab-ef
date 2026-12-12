const assert=require('node:assert/strict');

module.exports=async function reviewPlan(page,other,id){
  const before=await page.evaluate(()=>[units.length,savedSessions.length]);
  await page.evaluate(id=>{
    const original=window.fetch;
    window.fetch=(url,options)=>{
      if(!String(url).endsWith('/api/ai/chat'))return original(url,options);
      const catalog=JSON.parse(options.body).catalog;
      const games=['Calentamiento','Parte principal','Vuelta a la calma'].map((phase,i)=>({
        id:catalog[i].id,minutes:[10,30,5][i],phase,grouping:'Parejas',note:'Adaptación de prueba'
      }));
      return Promise.resolve(Response.json({reply:'Unidad de prueba',proposal:{
        format:'ludomundo-chat-import-v1',units:[{id:'ref',name:'Unidad IA '+id}],
        sessions:[1,2].map(n=>({id:'s'+n,name:'Sesión '+n,unitId:'ref',duration:45,games}))
      }}));
    };
  },id);
  await page.locator('#ludoAiInput').fill('Crear una unidad de dos sesiones de coordinación');
  await page.locator('#ludoAiForm button').click();
  await page.locator('#ludoAiImport').click();
  const dialog=page.locator('dialog[open]');
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  const save=dialog.getByText('Guardar planificación',{exact:true});
  await dialog.locator('[name=minutes]').first().fill('9');
  await save.click();
  await dialog.getByText(/Los minutos no suman/).waitFor({timeout:3000});
  assert.deepEqual(await page.evaluate(()=>[units.length,savedSessions.length]),before);
  await dialog.locator('[name=minutes]').first().fill('10');
  await dialog.locator('[name=note]').first().fill('Revisión docente');
  await save.click();
  await dialog.getByText('Confirmado por el NAS').waitFor({timeout:8000});
  assert.ok(await save.isDisabled());
  await dialog.getByText('Cerrar',{exact:true}).click();
  assert.ok(await other.evaluate(()=>syncNow()));
  const result=await other.evaluate(id=>{
    const u=units.find(x=>x.name==='Unidad IA '+id);
    const list=u.sessionOrder.map(k=>savedSessions.find(s=>s.id===k));
    return [u.id!=='ref',list.every(s=>s.unitId===u.id&&!['s1','s2'].includes(s.id)),
      list.map(s=>s.name),list[0].games[0].note];
  },id);
  assert.deepEqual(result,[true,true,['Sesión 1','Sesión 2'],'Revisión docente']);
  console.log('OK simulated AI unit review, duration, remapped IDs, order, second client');
};
