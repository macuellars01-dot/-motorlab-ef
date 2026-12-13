const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch();
 const temp=await fs.mkdtemp(path.join(require('node:os').tmpdir(),'media-test-'));
 try{
   const page=await browser.newPage({offline:true,viewport:{width:375,height:720}});
   const requests=[];
   page.on('request',req=>{if(/^https?:/.test(req.url()))requests.push(req.url())});
   await page.goto(pathToFileURL(path.resolve(process.argv[2],'Revisar-medios.html')).href);
   await fs.writeFile(path.join(temp,'vídeo privado.mp4'),'abc');
   await fs.writeFile(path.join(temp,'empty.mp4'),'');
   const url='https://example.invalid/motorlab/media/videos/v%C3%ADdeo%20privado.mp4';
   const games=[{id:'one',videoUrl:url,videoFilename:'old.mp4',imageUrls:['/images/foto.jpg']},
     {id:'two',videoUrl:url},{id:'three',videoUrl:'/videos/empty.mp4'},
     {id:'four',videoUrl:'/videos/missing.mp4'},{id:'five',videoUrl:'https://example.invalid/watch'}];
   await page.locator('#catalog').setInputFiles({name:'games.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(games))});
   await page.locator('#videos').setInputFiles(temp);
   await page.locator('#check').click();
   await page.locator('#output').waitFor();
   const download=page.waitForEvent('download');
   await page.locator('#save').click();
   const text=await fs.readFile(await (await download).path(),'utf8');
   assert.doesNotMatch(text,/privado|example|https|mp4|foto|missing|old|three/);
   const report=JSON.parse(text);
   assert.deepEqual(report.videos,{carpetaSeleccionada:true,archivos:2,enlaces:5,rutas:3,coinciden:1,ausentes:1,vacios:1,sinClasificar:1,nombreDistinto:1});
   assert.equal(report.imagenes.carpetaSeleccionada,false);
   assert.equal(report.imagenes.rutas,1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.deepEqual(requests,[]);
   console.log('OK offline media folder, missing, empty, redacted counts, no HTTP');
 }finally{await browser.close();await fs.rm(temp,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1});
