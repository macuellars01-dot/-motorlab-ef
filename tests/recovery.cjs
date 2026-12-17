const assert=require('node:assert/strict');
const fs=require('node:fs/promises');

module.exports=async function recovery(p,id,peer){
 const recordId='legacy-'+id;
 const password=crypto.randomUUID();
 const data=await p.evaluate(recordId=>{
   const data={id:recordId,name:'Unidad recuperada '+recordId,updatedAt:new Date().toISOString()};
   const g={id:'old-'+recordId,title:'Favorito sin fecha',manual:true,favorite:true};
   localStorage.setItem('ludomundo_alpha_game_overrides',JSON.stringify({[g.id]:g}));
   localStorage.setItem('ludomundo_alpha_units',JSON.stringify([data]));
   localStorage.setItem('ludomundo_alpha_sync_settings','{"token":"never-include-settings"}');
   return data;
 },recordId);
 await p.locator('#syncSettingsBtn').click();
 const panel=p.locator('#syncDialog .recovery');
 await panel.locator('summary').click();
 await panel.locator('[data-profile]').selectOption('alpha');
 const save=async()=>{
   await panel.locator('[data-pass]').fill(password);
   const waiting=p.waitForEvent('download');
   await panel.locator('[data-backup]').click();
   const download=await waiting;
   return fs.readFile(await download.path());
 };
 const file=await save();
 const rc45={id:'rc45-'+id,gameId:'120j-001',title:'La Ducha',name:'Escena RC45',
   updated:new Date().toISOString(),animation:{duration:12000,speed:0.5,loop:true},
   objects:[{id:1,kind:'alumno',color:'#336699',x:200,y:120,rotation:-45,scale:1.5,
     timing:{start:0.25,end:0.75},path:[{x:350,y:180}]}]};
 await p.evaluate(scene=>localStorage.setItem('ludomundo_studio_library_v1',JSON.stringify([scene])),rc45);
 const withScene=await save();
 await p.evaluate(()=>localStorage.removeItem('ludomundo_studio_library_v1'));
 assert.equal(file.includes(Buffer.from(recordId)),false);
 const salt=file.subarray(8,24);
 const base=await crypto.subtle.importKey('raw',Buffer.from(password),'PBKDF2',false,['deriveKey']);
 const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt},base,
  {name:'AES-GCM',length:256},false,['decrypt']);
 const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:file.subarray(24,36),additionalData:file.subarray(0,8)},key,file.subarray(36));
 const decoded=JSON.parse(Buffer.from(clear).toString());
 const oldId='old-'+recordId;
 const old={id:oldId,title:'Favorito sin fecha',manual:true,favorite:true};
 assert.deepEqual(decoded.items,[{id:oldId,type:'game',data:old,updatedAt:'1970-01-01T00:00:00.000Z',deleted:false},{id:recordId,type:'unit',data,updatedAt:data.updatedAt,deleted:false}]);
 const restore=async(buffer,phrase,expected)=>{
   await panel.locator('[data-file]').setInputFiles({name:'backup.ludo',mimeType:'application/octet-stream',buffer});
   await panel.locator('[data-pass]').fill(phrase);
   await panel.locator('[data-restore]').click();
   await panel.locator('[role=status]').filter({hasText:expected}).waitFor({timeout:8000});
 };
 const damaged=Buffer.from(file);
 damaged[damaged.length-1]^=1;
 await restore(damaged,password,/archivo dañado/);
 await restore(file,'Wrong passphrase',/incorrecta/);
 p.once('dialog',d=>d.dismiss());
 await restore(file,password,/cancelada/);
 await p.evaluate(id=>localStorage.setItem('ludomundo_alpha_sessions',JSON.stringify([
   {id:id+'-incomplete',name:'Sesión incompleta',games:[id+'-missing'],updatedAt:now()}
 ])),recordId);
 const incomplete=await save();
 p.once('dialog',d=>d.accept());
 await restore(incomplete,password,/Faltan registros vinculados/);
 assert.equal(await peer.evaluate(async id=>{
   const {url,token}=getSettings();
   const res=await fetch(url+'/sync',{headers:{'X-MotorLab-Token':token}});
   return (await res.json()).items.some(row=>row.id===id||row.id==='old-'+id||row.id===id+'-incomplete');
 },recordId),false);
 await p.evaluate(()=>localStorage.removeItem('ludomundo_alpha_sessions'));
 p.once('dialog',d=>d.accept());
 await restore(file,password,/NAS confirmado/);
 await restore(file,password,/idénticos/);
 p.once('dialog',d=>d.accept());
 await restore(withScene,password,/NAS confirmado/);
 await restore(withScene,password,/idénticos/);
 assert.ok(await peer.evaluate(()=>syncNow()));
 const scene=await peer.evaluate(id=>window.studioSync.collect().find(r=>r.id==='studio:'+id)?.data,rc45.id);
 assert.deepEqual([scene.duration,scene.speed,scene.loop,scene.objects[0].angle,scene.objects[0].start,scene.objects[0].end],[12,0.5,true,315,25,75]);
 const other={...rc45,id:'json-'+id}, deleted={...rc45,id:'deleted-'+id};
 const raw={format:'ludomundo-studio-backup-v1',libraryRaw:JSON.stringify([other,deleted]),deletedRaw:JSON.stringify({[deleted.id]:rc45.updated})};
 await panel.locator('[data-studio-file]').setInputFiles({name:'studio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(raw))});
 p.once('dialog',d=>d.accept());
 await panel.locator('[data-studio-restore]').click();
 await panel.locator('[role=status]').filter({hasText:/NAS confirmado/}).waitFor({timeout:8000});
 assert.ok(await peer.evaluate(()=>syncNow()));
 assert.deepEqual(await peer.evaluate(ids=>ids.map(id=>window.studioSync.collect().some(r=>r.id==='studio:'+id)),[other.id,deleted.id]),[true,false]);
 await p.evaluate(data=>localStorage.setItem('ludomundo_alpha_units',JSON.stringify([{...data,name:'Otra versión'}])),data);
 await restore(await save(),password,/versiones distintas/);
 await p.keyboard.press('Escape');
 assert.ok(await p.evaluate(()=>syncNow()));
 assert.equal(await p.evaluate(id=>units.find(u=>u.id===id)?.name,recordId),data.name);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('ludomundo_alpha_units'))[0].name),'Otra versión');
 assert.deepEqual(await p.evaluate(id=>JSON.parse(localStorage.getItem('ludomundo_alpha_game_overrides'))[id],oldId),old);
 assert.ok(await peer.evaluate(()=>syncNow()));
 assert.deepEqual(await peer.evaluate(id=>{
   const g=games.find(game=>game.id===id);
   return [g.favorite,g.updatedAt,baseline[recordKey({id,type:'game'})].version];
 },oldId),[true,'1970-01-01T00:00:00.000Z',1]);
 const gameId=await p.evaluate(()=>{
   const gameId=games.find(g=>!g.manual&&!['page-review','fragment-review'].includes(g.kind)&&!['review','reference'].includes(g.visibility)&&!read('ludomundo_final_diagrams',{})[g.id]).id;
   const items=[{kind:'ball',x:200,y:120,path:[{x:300,y:120},{x:350,y:180}]}];
   localStorage.setItem('ludo_diagrams_v1',JSON.stringify({[gameId]:{gameId,items,updatedAt:now()}}));
   return gameId;
 });
 await p.locator('#syncSettingsBtn').click();
 await panel.locator('summary').click();
 await panel.locator('[data-profile]').selectOption('original');
 const media={id:'old-media-'+id,title:'Ficha multimedia antigua',manual:true,
   imageUrls:['/images/foto%201.jpg','/images/segunda.png'],
   videoUrl:'/videos/juego.mp4?v=3',updatedAt:'2021-08-03T08:03:00.000Z'};
 await p.evaluate(row=>localStorage.setItem('motorlab_game_overrides',JSON.stringify({incorrecta:row})),media);
 await panel.locator('[data-pass]').fill(password);
 await panel.locator('[data-backup]').click();
 await panel.locator('[role=status]').filter({hasText:/no coinciden/}).waitFor({timeout:5000});
 assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('motorlab_game_overrides'))),{incorrecta:media});
 await p.evaluate(row=>localStorage.setItem('motorlab_game_overrides',JSON.stringify({[row.id]:row})),media);
 const original=await save();
 p.once('dialog',d=>d.accept());
 await restore(original,password,/NAS confirmado/);
 await p.keyboard.press('Escape');
 assert.ok(await p.evaluate(()=>syncNow()));
 assert.ok(await peer.evaluate(()=>syncNow()));
 assert.deepEqual(await peer.evaluate(id=>games.find(g=>g.id===id),media.id),media);
 console.log('OK MotorLab key mismatch blocked, encrypted media references and timestamp recovered on peer');
 await p.evaluate(id=>openGame(id),gameId);
 await p.getByText('Abrir esquema anterior',{exact:true}).click();
 assert.equal(await p.locator('#studioView [data-object]').count(),1);
 assert.equal(await p.locator('#studioView .paths polyline').count(),1);
 assert.equal(await p.locator('#studioView [data-name]').inputValue(),'Esquema recuperado');
 await p.locator('#studioView [data-object-picker]').selectOption({index:1});
 const points=p.locator('#studioView [data-waypoints] .studio-recent-item');
 assert.equal(await points.count(),2);
 await p.locator('#studioView [data-waypoint-add]').click();
 assert.equal(await points.count(),3);
 assert.equal(await p.evaluate(id=>JSON.parse(localStorage.getItem('ludo_diagrams_v1'))[id].items[0].path.length,gameId),2);
 console.log('OK encrypted backup, credential exclusion, wrong passphrase, tamper, cancel, replay and conflict');
};
