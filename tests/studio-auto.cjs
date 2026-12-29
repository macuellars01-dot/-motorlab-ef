const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  await page.goto('http://127.0.0.1:8765/');
  await page.waitForFunction(()=>window.catalogReady&&window.studioAutoGenerate);
  await page.evaluate(()=>{
   games.push({id:'manual-test-auto',title:'Ensayo automático',description:'Dos alumnos avanzan con un chino.',organization:'2 alumnos',material:'1 chino',needsReview:false,updatedAt:'2026-12-16T00:00:00Z'});
   games.push({id:'manual-test-pending',title:'Pendiente',description:'Sin revisar',needsReview:true});
   localStorage.setItem('ludomundo_studio_auto_3d_v1',JSON.stringify({enabled:true,students:25}));
   sessionStorage.setItem(KEYS.settings,'synthetic');
   window.syncNow=async()=>true;
   const native=window.fetch;window.autoCalls=0;
   window.fetch=(url,options)=>{
    if(!String(url).endsWith('/api/ai/chat'))return native(url,options);
    const req=JSON.parse(options.body);window.autoCalls++;window.autoRequest=req;
    return Promise.resolve(new Response(JSON.stringify({reply:'Propuesta',proposal:{
     format:'ludomundo-diagram-v1',gameId:req.catalog[0].id,
     items:[{kind:'blue',x:100,y:100,path:[{x:200,y:100}],start:20,end:90},{kind:'red',x:160,y:170,path:[],start:0,end:100,angle:90},{kind:'disc',x:100,y:100,path:[],start:0,end:100}],
     actions:[{player:0,action:'walk',from:20,to:90}],transports:[{item:2,player:0,from:0,to:100}],presentation:{duration:30,captions:[{at:0,text:'Recoge el chino'},{at:50,text:'Avanza con el material'}]}
    }}),{status:200,headers:{'Content-Type':'application/json'}}));
   };
  });
  const result=await page.evaluate(async()=>{
   const before=document.querySelector('#studioView [data-object-picker]').innerHTML;
   const output=document.createElement('p');
   await window.studioAutoAfterSave([games.find(g=>g.id==='manual-test-auto')],output);
   const record=studioSync.collect().find(r=>r.data?.gameId==='manual-test-auto')?.data;
   const second=await window.studioAutoGenerate('manual-test-auto');
   let rejected=false;try{await window.studioAutoGenerate('manual-test-pending')}catch(e){rejected=/Revisa/.test(e.message)}
   return {record,second:second.record.id,calls:window.autoCalls,request:window.autoRequest,unchanged:before===document.querySelector('#studioView [data-object-picker]').innerHTML,status:output.textContent,rejected};
  });
  assert.equal(result.calls,1);
  assert.equal(result.request.students,2);assert.equal(result.request.counts.disc,1);
  assert.equal(result.request.provider,'simulated');assert.equal(result.request.choreography,true);assert.equal(result.request.presentation,true);
  assert.equal(result.record.duration,30);assert.equal(result.record.presentation.cues[1].text,'Avanza con el material');assert.equal(result.record.presentation.cues[0].blue,null);
  assert.equal(result.record.id,result.second);
  assert.equal(result.record.objects[0].start,20);assert.equal(result.record.objects[0].end,90);assert.equal(result.record.objects[1].angle,90);
  assert.equal(result.record.objects[2].carryCues[0].player,result.record.objects[0].id);
  assert.ok(result.unchanged);assert.ok(result.rejected);assert.match(result.status,/guardada en el NAS/);
  await page.locator('[data-view=studio]').click();
  const studio=page.locator('#studioView');
  await studio.locator('[data-studio-simple]').click();
  assert.ok(await studio.locator('.studio-creation').isHidden());
  assert.ok(await studio.locator('[data-play]').isVisible());
  await studio.locator('[data-studio-simple]').click();
  assert.ok(await studio.locator('.studio-creation').isVisible());
  const video=await page.evaluate(async()=>{
   const g={id:'video-test-auto',title:'Salto en el sitio',description:'Dos alumnos saltan.',organization:'2 alumnos',material:'Sin material',needsReview:true,updatedAt:'2026-12-16T00:00:00Z'};
   games.push(g);
   const native=window.fetch;
   window.fetch=(url,options)=>{
    if(!String(url).endsWith('/api/ai/chat'))return native(url,options);
    const req=JSON.parse(options.body);
    return Promise.resolve(new Response(JSON.stringify({reply:'Propuesta',proposal:{
     format:'ludomundo-diagram-v1',gameId:req.catalog[0].id,items:[{kind:'blue',x:100,y:100,path:[],start:0,end:100},{kind:'red',x:180,y:170,path:[],start:0,end:100}],
     actions:[{player:0,action:'jump',from:10,to:30}],transports:[],presentation:{duration:20,captions:[{at:0,text:'Salta en tu sitio'}]}
    }}),{status:200,headers:{'Content-Type':'application/json'}}));
   };
   const output=document.createElement('p');
   await window.studioAutoAfterSave([g],output,{students:2,counts:{},reviewedVideo:true});
   const record=studioSync.collect().find(r=>r.data?.gameId===g.id)?.data;
   return {record,pending:g.needsReview,status:output.textContent};
  });
  assert.equal(video.pending,true);
  assert.equal(video.record.objects[0].motionCues[0].action,'jump');
  assert.match(video.status,/guardada en el NAS/);
  assert.ok(video.record.motorStamp);
  const local=await page.evaluate(async motorStamp=>{
   const id='video-test-template',stamp='2026-12-17T00:00:00Z';
   games.push({id,title:'Circuito de prueba',description:'Conducción',needsReview:true,updatedAt:stamp});
   const record={id:id+'-studio',gameId:id,title:'Circuito de prueba',name:'Representación ilustrativa',duration:24,speed:1,loop:false,updated:stamp,gameStamp:stamp,motorStamp,
    objects:[{id:1,kind:'alumno',color:'#38bdf8',x:100,y:100,path:[{x:200,y:100}],start:15,end:85,motionCues:[{action:'dribble',from:15,to:85}]},
             {id:2,kind:'balon',color:'#ffffff',x:100,y:100,path:[],carryCues:[{player:1,from:15,to:85}]}],
    presentation:{title:'Circuito de prueba',cues:[{at:0,text:'Organización del circuito',blue:null,red:null}]}};
   studioSync.apply([{type:'studio-representation',id:'studio:'+record.id,data:record,updatedAt:stamp,deleted:false}]);
   let calls=0;
   const native=window.fetch;
   window.fetch=(url,options)=>{if(String(url).endsWith('/api/ai/chat')){calls++;throw Error('No debe consultar Gemini')};return native(url,options)};
   const result=await window.studioAutoGenerate(id);
   const host=document.createElement('div');window.studioForGame(id,host);
   return {id:result.record.id,calls,label:host.querySelector('[data-auto3d-game]').textContent};
  },video.record.motorStamp);
  assert.equal(local.id,'video-test-template-studio');assert.equal(local.calls,0);assert.equal(local.label,'Ver 3D automático');
  assert.deepEqual(errors,[]);
  console.log('Automatic 3D draft, explicit quantities, editor isolation, deduplication and review guard verified with simulated provider/sync.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
