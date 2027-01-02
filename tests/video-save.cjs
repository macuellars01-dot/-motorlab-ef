const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('video-ai.js','utf8');
const handler=src.slice(src.indexOf('save.onclick=async'),src.indexOf("dialog.addEventListener('cancel'"));
async function test(mode){
 let writes=0,opened=0,closed=0,syncs=0,retry;
 const ctx={approval:{checked:true},previewFresh:true,save:{},preview:{},cancel:{},status:{},
  updatePlan(){},result:{ticket:'test'},req:{},game:{},plan:{},activeSync:null,
  api:async op=>{assert.equal(op,'commit');writes++;if(mode==='rejected')throw Error('Revisa la ficha');if(mode==='existing')return {existing:{id:'video-test',title:'Juego'}};return {saved:true,id:'video-test',title:'Juego',objects:29,narratedTemplate:true}},
  games:[],syncNow:async()=>{
   syncs++;
   if(syncs===1){
    if(mode==='throw')throw Error('sin conexión');
    if(mode==='offline'||mode==='existing')return false;
    if(mode==='missing')return true;
   }
   ctx.games.push({id:'video-test'});return true;
  },
  document:{createElement:()=>({})},dialog:{close(){closed++}},
  out:{textContent:'',append(...parts){retry=parts.find(p=>p?.onclick)}},
  window:{},openGame(){opened++}};
 vm.runInNewContext(handler,ctx);
 await Promise.all([ctx.save.onclick(),ctx.save.onclick()]);
 assert.equal(writes,1);
 if(mode==='rejected'){assert.equal(closed,0);assert.equal(syncs,0);assert.equal(ctx.save.disabled,false);return}
 assert.equal(closed,1);
 assert.match(ctx.out.textContent,/confirmado|existente/i);
 if(mode!=='online'){
  assert.equal(opened,0);assert(retry);
  await retry.onclick();
  assert.equal(writes,1);assert.equal(syncs,2);
 }
 assert.equal(opened,1);
}
(async()=>{for(const mode of ['online','offline','throw','missing','existing','rejected'])await test(mode);
 console.log('Vídeo · guardado único y recuperación local OK')})().catch(e=>{console.error(e);process.exitCode=1});

async function verifyPreview(mode){
 const input={value:'1',checkValidity:()=>true};
 let writes=0,draws=0;
 const ctx={result:{objects:[{}],incomplete:mode==='incomplete'},plan:{movement:'retrieve',materials:{}},
  settings:{querySelector:()=>input,querySelectorAll:()=>[]},status:{},preview:{},approval:{checked:true},save:{},cancel:{},
  draw(){draws++},api:async op=>{
   if(op==='commit'){writes++;throw Error('test')}
   if(mode==='error')throw Error('503');
   if(mode==='changed')input.value='2';
   return {objects:mode==='empty'?[]:[{}]};
  },game:{},req:{}};
 vm.runInNewContext(src.slice(src.indexOf('let previewFresh='),src.indexOf("dialog.addEventListener('cancel'")),ctx);
 if(mode!=='incomplete'){
  const pending=ctx.preview.onclick();
  ctx.approval.checked=true;
  await pending;
  assert.equal(ctx.approval.checked,false);
  ctx.approval.checked=true;
 }
 await ctx.save.onclick();
 assert.equal(writes,0);
 assert.equal(draws,0);
 mode='retry';
 await ctx.preview.onclick();
 assert.equal(draws,1);
 ctx.approval.checked=true;
 await ctx.save.onclick();
 assert.equal(writes,1);
}
Promise.all(['error','empty','changed','incomplete'].map(verifyPreview)).then(()=>console.log('Vista previa · 4 bloqueos y recuperación OK')).catch(e=>{console.error(e);process.exitCode=1});
