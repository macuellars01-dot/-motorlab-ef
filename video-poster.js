// Keep library cards light: request JPEGs, never MP4s, for missing posters.
const thumbnailQueue=[],thumbnailCache=new Map();
let thumbnailBusy=false;
function localThumbnail(value){
  try{
    const u=new URL(displayMedia(value),location.href);
    const match=u.pathname.match(/^\/(?:motorlab\/)?media\/videos\/([^/]+)$/);
    if(u.origin!==location.origin||!match||u.search)return '';
    const name=decodeURIComponent(match[1]);
    if(!name||name.startsWith('.')||/[\\/]/.test(name)||!/\.(mp4|mov|m4v|avi|mkv|webm)$/i.test(name))return '';
    return '/motorlab/thumbnail?file='+encodeURIComponent(name);
  }catch{return ''}
}
function showVideoPlaceholder(container){
  container.replaceChildren();
  const label=document.createElement('div');label.className='video-thumb-loading';
  label.textContent='Pulsa para reproducir el vídeo';
  label.style.cssText='font-size:13px;text-align:center;padding:12px';
  const play=document.createElement('span');play.className='video-play';play.textContent='▶';
  container.append(label,play);
}
function showThumbnail(container,src){
  if(container.dataset.playing==='1'||!container.isConnected)return;
  const image=document.createElement('img');image.alt='Miniatura del vídeo';
  image.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
  image.decoding='async';image.src=src;
  const play=document.createElement('span');play.className='video-play';play.textContent='▶';
  container.replaceChildren(image,play);
}
async function drainThumbnails(){
  if(thumbnailBusy)return;
  thumbnailBusy=true;
  try{
    while(thumbnailQueue.length){
      const {container,url}=thumbnailQueue.shift();
      if(!container.isConnected||container.dataset.playing==='1')continue;
      try{
        let cached=thumbnailCache.get(url);
        if(!cached){
          let response;
          for(let attempt=0;attempt<3;attempt++){
            response=await fetch(url,{credentials:'same-origin',signal:AbortSignal.timeout(18000)});
            if(response.status!==503)break;
            if(attempt<2)await new Promise(r=>setTimeout(r,500*(attempt+1)));
          }
          if(!response.ok||!response.headers.get('content-type')?.startsWith('image/'))continue;
          const blob=await response.blob();
          if(!blob.size||blob.size>2*1024*1024)continue;
          cached=URL.createObjectURL(blob);
          thumbnailCache.set(url,cached);
          if(thumbnailCache.size>100){
            const [key,old]=thumbnailCache.entries().next().value;
            thumbnailCache.delete(key);URL.revokeObjectURL(old);
          }
        }
        showThumbnail(container,cached);
      }catch{/* Leave the playable card intact; no full-video preloading. */}
    }
  }finally{thumbnailBusy=false}
}
const thumbnailObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
    thumbnailObserver.unobserve(entry.target);
    thumbnailQueue.push({container:entry.target,url:entry.target.dataset.frameUrl});
  }
  drainThumbnails();
},{rootMargin:'100px'}):null;
function hydrateVideoThumbnail(container,value){
  if(!container||!displayMedia(value))return;
  const fallback=()=>{
    if(container.dataset.playing==='1')return;
    showVideoPlaceholder(container);
    const url=localThumbnail(value);
    if(!url)return;
    container.dataset.frameUrl=url;
    if(thumbnailObserver)thumbnailObserver.observe(container);
    else{thumbnailQueue.push({container,url});drainThumbnails()}
  };
  const poster=container.querySelector('img');
  if(!poster)return fallback();
  if(poster.complete){if(!poster.naturalWidth)fallback()}
  else poster.addEventListener('error',fallback,{once:true});
}
