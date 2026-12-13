const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');

module.exports = async function playback(writer, reader, id) {
  // Generate a decodable, silent video without external downloads or codecs.
  const webm = Buffer.from(await writer.evaluate(async () => {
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
  const mp4 = require('node:child_process').execFileSync('ffmpeg',[
    '-loglevel','error','-f','lavfi','-i','testsrc2=size=96x64:rate=15',
    '-t','2','-c:v','libx264','-profile:v','baseline','-pix_fmt','yuv420p',
    '-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1'
  ]);
  const photo = fs.readFileSync('ludomundo-icon.jpg');
  if(process.env.LUDO_TEST_MEDIA==='1'){
    const path='/motorlab/media/videos/prueba.webm';
    const target=new URL(path,reader.url());
    assert.equal((await fetch(target)).status,401);
    fs.writeFileSync(process.env.LUDO_MEDIA_DIR+'/videos/prueba.webm',webm,{flag:'wx',mode:0o644});
    fs.writeFileSync(process.env.LUDO_MEDIA_DIR+'/videos/accio\u0301n.webm',webm,{flag:'wx',mode:0o644});
    const unicodeUrl='/motorlab/media/videos/acci%C3%B3n.webm';
    assert.equal((await fetch(new URL(unicodeUrl,reader.url()))).status,401);
    const decoded=await reader.evaluate(async src=>{
      const response=await fetch(src,{headers:{Range:'bytes=0-9'}});
      const video=document.createElement('video');
      await new Promise((resolve,reject)=>{
        video.onloadedmetadata=resolve;
        video.onerror=()=>reject(Error('No se pudo leer el vídeo Unicode'));
        video.src=src;
      });
      return [response.status,(await response.arrayBuffer()).byteLength,video.videoWidth>0];
    },unicodeUrl);
    assert.deepEqual(decoded,[206,10,true]);
    console.log('OK Unicode media, authenticated range and metadata');
    const aliases=await reader.evaluate(()=>{
      const videoUrl='https://alpha.invalid:8443/club/videos/prueba.webm?private=1';
      const imageUrls=['https://beta.invalid/media/images/pista%20azul.jpg?private=2'];
      const box=document.createElement('div');
      box.innerHTML=videoThumbMarkup(videoUrl)+imageThumbMarkup(imageUrls);
      const exported=exportGameRecord({videoUrl,imageUrls});
      const controls=['https://alpha.invalid/club/videos/a.mp4',
        'https://beta.invalid/media2/images/a.jpg','https://beta.invalid/media/docs/a.jpg'];
      return [box.querySelector('.video-thumb').dataset.videoUrl,box.querySelector('img').src,
        exported.videoUrl===videoUrl,exported.imageUrls[0]===imageUrls[0],
        controls.every(url=>url===displayMedia(url))];
    });
    assert.deepEqual(aliases,[target.href,target.origin+'/motorlab/media/images/pista%20azul.jpg',true,true,true]);
    const result=await reader.evaluate(async ([videoSrc,imageSrc])=>{
      const response=await fetch(videoSrc,{headers:{Range:'bytes=0-1'}});
      const invalid=await fetch(videoSrc,{headers:{Range:'bytes=99999999-'}});
      const photo=new Image();
      photo.src=imageSrc;
      await photo.decode();
      const video=document.createElement('video');
      await new Promise((resolve,reject)=>{
        video.onloadedmetadata=resolve;
        video.onerror=()=>reject(Error('No se pudo leer el vídeo privado'));
        video.src=videoSrc;
      });
      return [response.status,response.headers.get('Content-Range'),invalid.status,
        photo.naturalWidth>0,video.videoWidth,document.cookie.includes('LudoMedia')];
    },aliases);
    assert.deepEqual(result,[206,'bytes 0-1/'+webm.length,416,true,96,false]);
    console.log('OK authenticated private image and WebM, range and unauthenticated denial');
    // Use a seekable MP4 with a real index and multiple keyframes.
    const filename=process.env.LUDO_MEDIA_DIR+'/videos/avance.mp4';
    require('node:child_process').execFileSync('ffmpeg',[
      '-n','-loglevel','error','-f','lavfi','-i','testsrc2=size=96x64:rate=15',
      '-t','5','-c:v','libx264','-g','15','-profile:v','baseline','-pix_fmt','yuv420p',
      '-movflags','+faststart',filename
    ]);
    fs.chmodSync(filename,0o644);
    assert.equal((await fetch(target.origin+'/health')).status,200);
    assert.equal((await fetch(target.origin+'/sync')).status,401);
    assert.equal((await fetch(target.origin+'/thumbnail?file=avance.mp4')).status,401);
    const legacy=await reader.evaluate(async()=>{
      const checks=[];
      for(const path of ['/media/videos/avance.mp4','/media/images/pista%20azul.jpg']){
        const response=await fetch(path,{headers:{Range:'bytes=-5'}});
        checks.push(response.status,(await response.arrayBuffer()).byteLength);
      }
      for(const param of ['file','filename']){
        const poster=await fetch('/thumbnail?'+param+'=avance.mp4');
        const bitmap=await createImageBitmap(await poster.blob());
        checks.push(poster.status,poster.headers.get('Content-Type'),bitmap.width>0);
        bitmap.close();
      }
      checks.push((await fetch('/thumbnail?file=..%2Favance.mp4')).status);
      return checks;
    });
    assert.deepEqual(legacy,[206,5,206,5,200,'image/jpeg',true,200,'image/jpeg',true,400]);
    const original='https://alpha.invalid:8443/club/videos/avance.mp4';
    const expected=target.origin+'/motorlab/media/videos/avance.mp4';
    const key='manual-seek-'+id;
    assert.equal((await fetch(expected,{headers:{Range:'bytes=-32'}})).status,401);
    assert.ok(await writer.evaluate(({key,original})=>{
      const g={id:key,title:'Prueba de avance',description:'Pista',manual:true,
        updatedAt:now(),videoUrl:original,imageUrls:[]};
      games.push(g);
      persistGame(g);
      return syncNow();
    },{key,original}));
    assert.ok(await reader.evaluate(()=>syncNow()));
    const player=reader.locator('#dialogContent .detail-video-player');
    await reader.evaluate(key=>openGame(key),key);
    assert.equal(await player.evaluate(v=>v.src),expected);
    await player.evaluate(v=>{v.muted=true;return v.play()});
    const waitFrame=async time=>reader.waitForFunction(time=>{
      const video=document.querySelector('#dialogContent .detail-video-player');
      return video.videoWidth===96 && !video.seeking && video.readyState>=2 &&
        video.currentTime>=time && (!video.paused || video.currentTime<time+0.15);
    },time,{timeout:10000});
    await waitFrame(0.1);
    await player.evaluate(v=>{v.pause();v.currentTime=3});
    await waitFrame(3);
    await player.evaluate(v=>{v.currentTime=1});
    await waitFrame(1);
    await player.evaluate(v=>v.play());
    await waitFrame(1.2);
    assert.equal(await reader.evaluate(key=>games.find(g=>g.id===key).videoUrl,key),original);
    await reader.evaluate(()=>gameDialog.close());
    console.log('OK synchronized private H264, seek forward/back, resume and preserved original URL');
  }
  const files = new Map([
    ['/club/images/pista%20azul.jpg?v=2', ['image/jpeg',photo]],
    ['/club/videos/sesi%C3%B3n.webm?v=3', ['video/webm',webm]],
    ['/club/videos/clip.mp4?v=3',['video/mp4',mp4]],
    ['/club/videos/clip.mp4',['video/mp4',mp4]]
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
  const [image,webmUrl,mp4Url] = [...files.keys()].map(path=>origin+path);
  try {
    await reader.route(route,r=>r.continue());
    for(const video of [webmUrl,mp4Url]){
      const key='manual-media-'+id+(video===mp4Url?'-mp4':'-webm');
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
    }
    await reader.evaluate(origin=>{
      const saved=NAS_BASE_URL;
      NAS_BASE_URL=origin+'/club';
      const url=NAS_BASE_URL+'/videos/clip.mp4';
      const box=document.createElement('div');
      box.id='preview-test';
      box.style='position:fixed;top:0;left:0;width:180px;height:120px';
      box.innerHTML=videoThumbMarkup(url);
      document.body.appendChild(box);
      hydrateVideoThumbnail(box.firstElementChild,url);
      NAS_BASE_URL=saved;
    },origin);
    await reader.waitForFunction(()=>document.querySelector('#preview-test video')?.videoWidth===96,null,{timeout:10000});
    await reader.evaluate(()=>document.querySelector('#preview-test').remove());
    assert.equal(leaked,false);
    console.log('OK JPEG, WebM, MP4 H264, missing poster fallback, preserved port and query, no API token');
  } finally {
    await reader.unroute(route);
    server.close();
    server.closeAllConnections();
  }
};
