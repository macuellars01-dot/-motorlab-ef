const assert=require('node:assert/strict');
const fs=require('node:fs/promises');

module.exports=async page=>{
  const download=page.waitForEvent('download');
  await page.evaluate(()=>exportGamesJson());
  const file=await download;
  const payload=JSON.parse(await fs.readFile(await file.path(),'utf8'));
  await file.delete();
  assert.ok(payload.games.length>=2724);
  const replay=await page.evaluate(payload=>{
    const checked=validateGamesImport(payload);
    return [checked.skipped,checked.games.length,games.length];
  },payload);
  assert.deepEqual(replay,[payload.games.length,0,payload.games.length]);
  const result=await page.evaluate(()=>{
    const validate=games=>validateGamesImport({format:'ludomundo-games-import-v1',games});
    const a={id:'roundtrip-a',title:'Ensayo único de ida y vuelta',description:'Relevo de prueba',
      favorite:true,video:'https://example.org/a.mp4',videoSource:'https://example.org/source',
      nombreVideo:'relevo.mp4',imagenes:['https://example.org/image%201.jpg'],course:'4.º'};
    const b={...a,id:'roundtrip-b'};
    const checked=validate([a,b,a,b]);
    const changes=[{favorite:false},{videoSource:'https://example.org/other'},
      {nombreVideo:'nuevo.mp4'},{imagenes:[]},{course:'6.º'},{intensidad:'Alta'}];
    const conflicts=changes.map(change=>{
      try{validate([a,{...a,...change}]);return false}
      catch(e){return e.message.includes('conflicto')}
    });
    return {skipped:checked.skipped,ids:checked.games.map(g=>g.id),conflicts,
      media:checked.games.map(g=>[g.videoUrl,g.videoFilename,g.videoSource,g.imageUrls,g.favorite])};
  });
  assert.equal(result.skipped,2);
  assert.deepEqual(result.ids,['roundtrip-a','roundtrip-b']);
  assert.ok(result.conflicts.every(Boolean));
  for(const media of result.media)assert.deepEqual(media,['https://example.org/a.mp4',
    'relevo.mp4','https://example.org/source',['https://example.org/image%201.jpg'],true]);
  console.log('OK export and revalidation of '+payload.games.length+' games, media, duplicates and variants');
};

module.exports.transfer=async(writer,reader,id)=>{
  const item={id:'manual-copy-'+id,title:'Ficha de traspaso '+id,description:'Circuito',
    video_url:'https://example.org/a.mp4',videoSource:'https://example.org/source',
    nombreVideo:'a.mp4',imagenes:['https://example.org/a.jpg','https://example.org/b.jpg'],
    favorite:true,curso:'4.º',intensidad:'Media'};
  writer.once('dialog',d=>d.accept());
  assert.ok(await writer.evaluate(async item=>{
    if(!importGamesPayload({format:'ludomundo-games-import-v1',games:[item]}))return false;
    clearTimeout(syncTimer);
    return syncNow();
  },item));
  assert.ok(await reader.evaluate(()=>syncNow()));
  const saved=await reader.evaluate(id=>games.find(g=>g.id===id),item.id);
  assert.deepEqual([saved.id,saved.videoUrl,saved.videoSource,saved.videoFilename,saved.imageUrls,
    saved.favorite,saved.age,saved.course,saved.intensity],[item.id,item.video_url,item.videoSource,
    item.nombreVideo,item.imagenes,true,item.curso,item.curso,item.intensidad]);
  assert.equal(await reader.evaluate(item=>validateGamesImport({
    format:'ludomundo-games-import-v1',games:[item]}).skipped,item),1);
  console.log('OK imported multimedia record persisted and replayed from second client');
};
