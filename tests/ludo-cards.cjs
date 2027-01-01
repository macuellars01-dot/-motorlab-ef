const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage();
  const src=fs.readFileSync('ludo-ai.js','utf8');
  await page.addScriptTag({content:'const log=document.body;function similarGames(){return [{game:{title:"Otra ficha"},score:.3}]} function reviewGames(p){window.chosen=p.games.map(g=>g.title)};'+src.slice(src.indexOf('function showGameCards'),src.indexOf('function similarGames'))});
  await page.evaluate(()=>showGameCards({games:['A','B','C'].map(title=>({title,description:'Prueba',rules:'<b>Texto</b>'}))},{}));
  assert.equal(await page.locator('article').count(),3);
  assert.equal(await page.locator('details[open]').count(),0);
  await page.locator('summary').first().click();
  assert.equal(await page.getByText('<b>Texto</b>').first().isVisible(),true);
  await page.locator('input').nth(1).uncheck();
  await page.locator('button').click();
  assert.deepEqual(await page.evaluate(()=>window.chosen),['A','C']);
  console.log('OK · fichas, reglas, coincidencias y selección individual');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
