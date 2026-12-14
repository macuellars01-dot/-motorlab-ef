const assert=require('node:assert/strict');

module.exports=async page=>{
  await page.setViewportSize({width:390,height:844});
  const box=page.locator('#chatgptText');
  const field=k=>box.locator('[data-'+k+']');
  const draft=page.locator('dialog[open]');
  const result=field('result');
  const review=field('review');
  const calls=[];
  page.on('request',req=>{if(req.url().includes('/api/ai/chat'))calls.push(req.url())});
  await box.locator('summary').click();
  await field('request').fill('Juegos de cooperación');
  await field('prepare').click();
  assert.match(await field('prompt').inputValue(),/Seguridad:/);
  await result.fill('Nombre: Ejemplo\nDescripción: Ejemplo\nid: intruso');
  await review.click();
  await box.getByText(/Revisa la línea/).waitFor();
  await result.fill('**Nombre:** Islas de papel\nDescripción: Cooperar por parejas\nReglas: Compartir espacio\nSeguridad: Sin empujar');
  await review.click();
  await draft.locator('[data-approve]').check();
  await draft.getByText('Guardar fichas revisadas').click();
  await draft.getByText(/Completa edad, material, espacio, intensidad/).waitFor();
  for(const [key,value] of Object.entries({age:'Primaria',material:'Papel',space:'Interior',intensity:'Baja'}))
    await draft.locator('[name='+key+']').fill(value);
  assert.equal(await draft.locator('[data-approve]').isChecked(),false);
  await draft.locator('[data-approve]').check();
  page.once('dialog',d=>d.accept());
  await draft.getByText('Guardar fichas revisadas').click();
  await draft.getByText(/Pendiente del NAS/).waitFor();
  const game=await page.evaluate(()=>games.find(g=>g.title==='Islas de papel'));
  assert.ok(game.id.startsWith('manual-'));
  assert.equal(game.needsReview,false);
  assert.equal(await draft.locator('[data-create-animation]').getAttribute('data-create-animation'),game.id);
  await draft.getByText('Cerrar',{exact:true}).click();
  await page.evaluate(()=>{
    for(const n of [1,2,3])games.push({id:'local-only-'+n,title:'Circuito Zafiro '+n,
      material:'Material de prueba',description:'Extracto reservado'});
  });
  await field('type').selectOption('unit');
  await field('search').fill('Zafiro');
  for(const n of [1,2,3])await box.getByLabel('Circuito Zafiro '+n).check();
  await field('prepare').click();
  const prompt=await field('prompt').inputValue();
  assert.doesNotMatch(prompt,/local-only|Extracto reservado|Material de prueba/);
  const codes=Array.from(prompt.matchAll(/^([A-Z0-9]+-\d+) · Circuito/gm),m=>m[1]);
  assert.equal(codes.length,3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const activities=['Calentamiento','Parte principal','Vuelta a la calma']
    .map((phase,i)=>[codes[i],phase,[10,30,5][i],'Parejas','Turnos breves'].join(' | ')).join('\n');
  const response='Unidad: Coordinación\nSesión: Exploración | 45\n'+activities+'\nSesión: Aplicación | 45\n'+activities;
  await result.fill(response.replace(codes[0],'inventado'));
  await review.click();
  await box.getByText(/Código desconocido/).waitFor();
  await result.fill(response);
  await review.click();
  await draft.getByText('Guardar planificación').click();
  await draft.getByText(/Pendiente del NAS/).waitFor();
  const sessions=await page.evaluate(()=>savedSessions.filter(s=>s.unitId===units.at(-1).id));
  assert.deepEqual(sessions.map(s=>s.name),['Exploración','Aplicación']);
  assert.deepEqual(sessions[0].games.map(g=>g.id),['local-only-1','local-only-2','local-only-3']);
  await draft.getByText('Cerrar',{exact:true}).click();
  await field('clear').click();
  assert.equal(await result.inputValue(),'');
  assert.deepEqual(calls,[]);
  console.log('OK offline ChatGPT text, scoped selection, units and cards');
};
