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
