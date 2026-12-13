const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');

(async()=>{
 const folder=process.argv[2];
 const browser=await chromium.launch();
 try{
   const page=await browser.newPage({viewport:{width:375,height:720},offline:true});
   const requests=[];
   page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())});
   await page.goto(pathToFileURL(path.resolve(folder,'Comparar-RC45.html')).href);
   const json=async name=>JSON.parse(await fs.readFile(path.join(folder,'data',name),'utf8'));
   const index=new Map((await json('games.json')).map(g=>[g.id,g]));
   for(const file of await json('catalog-read-order.json')){
     for(const patch of await json(file)){
       if(patch.op==='add')index.set(patch.id,patch.data);
       if(patch.op==='update'&&index.has(patch.id))Object.assign(index.get(patch.id),patch.data);
     }
   }
   const rows=[...index.values()];
   const set=(name,body)=>page.locator('#'+name).setInputFiles({
     name:'personal-test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(body))
   });
   const fake={id:'private-test',title:'Private Title',videoUrl:'https://example.invalid'};
   await set('games',rows);
   await set('alpha',{games:[rows[0],{...rows[1],favorite:'different'},fake]});
   await page.locator('#compare').click();
   await page.locator('#output').waitFor({timeout:30000});
   assert.equal(await page.locator('table').count(),3);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const download=page.waitForEvent('download');
   await page.locator('#download').click();
   const text=await fs.readFile(await (await download).path(),'utf8');
   assert.doesNotMatch(text,/private|personal|example|https|different/i);
   const [base,a,b]=JSON.parse(text);
   assert.equal(base.iguales,2724);
   for(const result of [a,b])assert.deepEqual([result.iguales,result.variantes,result.soloOrigen,result.soloReferencia],[1,1,1,2722]);
   const ref=rows.find(r=>r.source&&r.page);
   await set('games',[{...ref,id:fake.id,needsReview:true,page:String(ref.page)}]);
   await page.locator('#compare').click();
   await page.locator('#output').waitFor();
   const hints=await page.locator('details').first().textContent();
   for(const label of ['Misma fuente y página','Título idéntico','Marcadas para revisión'])assert.ok(hints.includes(label+' · 1'));
   await set('games',[fake,fake]);
   await page.locator('#compare').click();
   await page.getByText(/identificadores duplicados/).waitFor();
   assert.ok(await page.locator('#output').isHidden());
   assert.deepEqual(requests,[]);
   console.log('OK offline catalog 2724, variants, duplicates, redacted download, no HTTP requests');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
