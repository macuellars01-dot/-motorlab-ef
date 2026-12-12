const assert=require('node:assert/strict');

async function positions(page,t){
  return page.locator('#studioView [data-time]').evaluate((slider,t)=>{
    slider.value=String(t);
    slider.dispatchEvent(new Event('input'));
    return [...document.querySelectorAll('#studioView [data-object]')].map(node=>
      node.transform.baseVal.getItem(0).matrix.e);
  },t);
}

async function verify(page){
  assert.deepEqual(await positions(page,0),[100,175,125]);
  assert.deepEqual(await positions(page,250),[125,175,125]);
  assert.deepEqual(await positions(page,500),[150,175,162.5]);
  assert.deepEqual(await positions(page,750),[150,200,200]);
  assert.deepEqual(await positions(page,1000),[150,225,200]);
  await page.locator('#studioView [data-reset]').click();
}

module.exports=async page=>{
  const root=page.locator('#studioView');
  const click=name=>root.locator('[data-'+name+']').click();
  await click('pass');
  assert.match(await root.locator('.studio-status').textContent(),/Selecciona primero/);
  await click('waypoint-add');
  await click('add=alumno');
  await click('team');
  await click('relay');
  assert.match(await root.locator('.studio-status').textContent(),/Dibuja un recorrido/);
  await click('waypoint-add');
  await click('relay');
  assert.deepEqual(await positions(page,500),[150,175]);
  await root.locator('[data-start]').fill('25');
  await root.locator('[data-end]').fill('75');
  await click('pass');
  await verify(page);
  await click('act=undo');
  assert.equal(await root.locator('[data-object]').count(),2);
  await click('act=redo');
  await verify(page);
};
module.exports.verify=verify;
