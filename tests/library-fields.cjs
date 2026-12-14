const assert=require('node:assert/strict');

module.exports=async page=>{
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{
    for(const [i,course] of ['2.º a 4.º','Tercero','5.º',''].entries()){
      games.push({id:'local-grade-'+i,title:'Circuito Boreal',course,age:'6-8 años',
        description:i===1?'Desplazamiento':'Coordinación entre AROS',type:'Cooperación',manual:true});
    }
    switchView('library');renderGames();
  });
  const dialog=page.locator('#filterDialog'),toggle=page.locator('#filterToggle');
  await toggle.click();
  await dialog.locator('[data-field=course]').selectOption('3');
  await dialog.locator('[data-field=type]').fill('cooperacion');
  await dialog.locator('[data-field=description]').fill('aros coordinacion');
  await page.locator('#applyFiltersDialog').click();
  const ids=()=>page.locator('#gameGrid .game-card').evaluateAll(cards=>cards.map(c=>c.dataset.id));
  assert.deepEqual(await ids(),['local-grade-0']);
  assert.equal(await page.locator('#activeFilterCount').textContent(),'3 filtros activos');
  await toggle.click();
  await dialog.locator('[data-field=course]').selectOption('5');
  await page.locator('#closeFilterDialog').click();
  await toggle.click();
  assert.equal(await dialog.locator('[data-field=course]').inputValue(),'3');
  await dialog.locator('[data-field=course]').selectOption('6');
  await page.locator('#applyFiltersDialog').click();
  assert.deepEqual(await ids(),[]);
  await page.setViewportSize({width:1440,height:960});
  await page.locator('#filters [data-field=course]').selectOption('3');
  await page.locator('#filters [data-field=description]').fill('');
  assert.deepEqual((await ids()).sort(),['local-grade-0','local-grade-1']);
  await page.locator('#clearFilters').click();
  assert.equal(await page.locator('#activeFilterCount').textContent(),'Sin filtros');
  await page.evaluate(()=>{games=games.filter(g=>!String(g.id).startsWith('local-grade-'));switchView('ai');renderGames()});
  console.log('OK library filters, mobile cancel, accents and grade ranges');
};
