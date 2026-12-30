// Ejecutar con node tests/studio-sync-dates.cjs
const assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync('app.js','utf8');
const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
async function check(mode){
 const date='2026-12-30T20:00:00Z', later='2026-12-30T21:00:00Z';
 const local={type:'studio-representation',id:'studio:a',deleted:false,updatedAt:later,data:{id:'a',updated:later,objects:[{x:10}]}};
 const remote={...local,version:2,updatedAt:date,data:{...local.data,updated:date}};
 if(mode==='geometry')remote.data.objects=[{x:11}];
 if(mode==='field')remote.data.updatedAt=date;
 if(mode==='deleted')Object.assign(remote,{deleted:true,data:null});
 let state=local,applied=0,status;
 const ctx={AbortSignal,URL,getSettings:()=>({token:'test',url:'/api'}),unreadable:new Set(),baseline:{},
 buildLocalRecords:()=>[state],hydrateVersions:async()=>{},rawOf:()=>null,adoptRemoteDate:()=>{},
 setSyncState:(s,m)=>status=m,fetch:async()=>{
 if(mode==='race')state={...local,data:{...local.data,name:'edit'}};
 return {ok:true,status:200,json:async()=>({protocol:2,items:mode==='missing'?[]:[remote]})}},
 window:{dispatchEvent(){},studioSync:{apply(rows){for(const {version,...r} of rows){state=r;applied++}}}},
 Event,mergeRemote(){},persistVersions(){},rememberRaw(){},$:()=>null,legacyMedia:[],
 renderGames(){},renderSaved(){},renderUnits(){},renderHome(){},scheduleSync(){}};
 vm.runInNewContext(src.match(/const recordKey=.*?;/)[0]+part('function stable(value)','let baseline=')+part('async function performSync','function buildLocalRecords')+
 'if(modeForTest())baseline[recordKey(remote)]={version:2,body:fingerprint(remote)};',Object.assign(ctx,{remote,modeForTest:()=>mode==='baseline'}));
 const ok=await ctx.performSync({});
 const good=['date','baseline'].includes(mode);
 assert.equal(ok,good,mode+' '+status);
 assert.equal(applied,good?1:0);
 assert.equal(state.updatedAt,good?date:later);
 if(mode==='race')assert.equal(state.data.name,'edit');
 if(!good&&mode!=='race')assert.match(status,/Studio/);
}
(async()=>{for(const m of ['date','baseline','geometry','field','deleted','missing','race'])await check(m);console.log('7/7 OK')})();
