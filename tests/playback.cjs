const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');

module.exports = async function playback(writer, reader, id) {
  // Generate a decodable, silent video without external downloads or codecs.
  const movie = Buffer.from(await writer.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(12);
    const rec = new MediaRecorder(stream, {mimeType:'video/webm;codecs=vp8'});
    const chunks = [];
    rec.ondataavailable = event => chunks.push(event.data);
    const done = new Promise(resolve => rec.onstop = resolve);
    rec.start();
    for(let i=0;i<12;i++){
      ctx.fillStyle = i%2 ? 'blue' : 'green';
      ctx.fillRect(0,0,96,64);
      await new Promise(resolve => setTimeout(resolve,100));
    }
    rec.stop();
    await done;
    stream.getTracks().forEach(track => track.stop());
    return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
  }));
  const photo = fs.readFileSync('ludomundo-icon.jpg');
  const files = new Map([
    ['/club/images/pista%20azul.jpg?v=2', ['image/jpeg',photo]],
    ['/club/videos/sesi%C3%B3n.webm?v=3', ['video/webm',movie]]
  ]);
  let leaked = false;
  const server = http.createServer((req,res)=>{
    if(req.headers['x-motorlab-token']) leaked = true;
    const file = files.get(req.url);
    if(!file) return res.writeHead(404).end();
    const [mime,bytes] = file;
    res.writeHead(200,{'Content-Type':mime,'Content-Length':bytes.length}).end(bytes);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:'+server.address().port;
  const route = origin+'/**';
  const [image,video] = [...files.keys()].map(path=>origin+path);
  try {
    await reader.route(route,r=>r.continue());
    const key='manual-media-'+id;
    assert.ok(await writer.evaluate(({key,image,video})=>{
      const g={id:key,title:'Prueba audiovisual',description:'Pista',manual:true,
        updatedAt:now(),videoUrl:video,imageUrls:[image]};
      games.push(g);
      persistGame(g);
      return syncNow();
    },{key,image,video}));
    assert.ok(await reader.evaluate(()=>syncNow()));
    const result = await reader.evaluate(key=>{
      openGame(key);
      const player=document.querySelector('#dialogContent .detail-video-player');
      const img=document.querySelector('#dialogContent .detail-images img');
      img.loading='eager';
      player.muted=true;
      player.play().catch(()=>{});
      return [img.src,player.src,nasH264FallbackUrl(player.src.replace('.webm?v=3','.mp4')),
        normalizeImageUrls(['javascript:void(0)']).length];
    },key);
    assert.deepEqual(result,[image,video,'',0]);
    await reader.waitForFunction(()=>{
      const v=document.querySelector('#dialogContent .detail-video-player');
      return v.videoWidth===96 && v.currentTime>0.15 &&
        document.querySelector('#dialogContent .detail-images img').naturalWidth===96;
    },null,{timeout:10000});
    assert.equal(leaked,false);
    await reader.evaluate(()=>gameDialog.close());
    console.log('OK synchronized image, WebM playback, preserved port and query, no API token');
  } finally {
    await reader.unroute(route);
    server.close();
    server.closeAllConnections();
  }
};
