// Keep library cards light: request JPEGs, never MP4s, for missing posters.
const thumbnailQueue=[],thumbnailCache=new Map();
let thumbnailBusy=false;
// The NAS only grants its media cookie on an authenticated sync response.
// A library card can render before that response arrives, so retry its poster
// once authentication is available instead of leaving it stuck on a placeholder.
const posterRetries=new WeakMap();
const POSTER_RETRY_DELAYS=[800,2000,4000];
function privatePosterUrl(value){
  try{
    const u=new URL(value,location.href);
    return u.origin===location.origin&&/^\/(?:motorlab\/)?media\/images\/[^/?#].+/.test(u.pathname);
  }catch{return false}
}
function retryPoster(container,url,immediate){
  const state=posterRetries.get(container);
  if(!state||state.done||container.dataset.playing==='1')return;
  if(!container.isConnected){
    clearTimeout(state.timer);
    state.timer=setTimeout(()=>retryPoster(container,url,immediate),120);
    return;
  }
  if(state.attempt>=POSTER_RETRY_DELAYS.length){posterRetries.delete(container);return}
  const attempt=state.attempt++;
  clearTimeout(state.timer);
  const wait=immediate?0:POSTER_RETRY_DELAYS[attempt];
  state.timer=setTimeout(()=>{
    if(state.done||!container.isConnected||container.dataset.playing==='1')return;
    const probe=new Image();
    probe.decoding='async';
    const finish=ok=>{
      if(state.done||!container.isConnected||container.dataset.playing==='1')return;
      if(!ok){retryPoster(container,url,false);return}
      state.done=true;posterRetries.delete(container);
      showThumbnail(container,probe);
    };
    probe.onload=()=>finish(probe.naturalWidth>0);
    probe.onerror=()=>finish(false);
    probe.src=url+(url.includes('?')?'&':'?')+'poster-retry='+attempt+'-'+Date.now();
  },wait);
}
if(typeof window!=='undefined')window.addEventListener('ludomundo:media-ready',()=>{
  if(typeof document==='undefined')return;
  for(const container of document.querySelectorAll('.video-thumb')){
    const state=posterRetries.get(container);
    if(!state||state.done)continue;
    const url=container.dataset.posterUrl;
    if(!url||!privatePosterUrl(url))continue;
    state.attempt=0;
    retryPoster(container,url,true);
  }
});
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
function showThumbnail(container,image){
  if(container.dataset.playing==='1'||!container.isConnected)return;
  image.alt='Miniatura del vídeo';
  image.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
  image.decoding='async';
  const play=document.createElement('span');play.className='video-play';play.textContent='▶';
  container.replaceChildren(image,play);
}
function loadThumbnail(url){
  // Native image loading works on Safari/WebKit as well as Chromium.
  // Never require fetch, AbortSignal.timeout or blob URL support.
  return new Promise((resolve,reject)=>{
    const image=new Image();
    const timer=setTimeout(()=>{image.onload=image.onerror=null;image.removeAttribute('src');reject(Error('timeout'))},18000);
    image.onload=()=>{clearTimeout(timer);image.onload=image.onerror=null;resolve(image)};
    image.onerror=()=>{clearTimeout(timer);image.onload=image.onerror=null;reject(Error('image'))};
    image.src=url;
  });
}
function rememberThumbnail(url,image){
  try{
    if(!image.naturalWidth||!image.naturalHeight)return;
    const canvas=document.createElement('canvas'),s=Math.min(1,640/image.naturalWidth,360/image.naturalHeight);
    canvas.width=Math.max(1,Math.round(image.naturalWidth*s));canvas.height=Math.max(1,Math.round(image.naturalHeight*s));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const data=canvas.toDataURL('image/jpeg',.78);
    if(data.length>200000)return;
    thumbnailCache.set(url,data);
    if(thumbnailCache.size>100)thumbnailCache.delete(thumbnailCache.keys().next().value);
  }catch{/* Still use the loaded image if canvas caching is unavailable. */}
}
async function drainThumbnails(){
  if(thumbnailBusy)return;
  thumbnailBusy=true;
  try{
    while(thumbnailQueue.length){
      const {container,url}=thumbnailQueue.shift();
      if(!container.isConnected||container.dataset.playing==='1')continue;
      try{
        const cached=thumbnailCache.get(url);
        let image;
        if(cached){image=new Image();image.src=cached}
        else{
          for(let attempt=0;attempt<2;attempt++){
            try{image=await loadThumbnail(url);break}
            catch(err){if(attempt)throw err;await new Promise(r=>setTimeout(r,700))}
          }
          rememberThumbnail(url,image);
        }
        showThumbnail(container,image);
      }catch{/* Keep the playable placeholder if the NAS cannot render a frame. */}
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
    const posterUrl=container.dataset.posterUrl||container.querySelector('img')?.getAttribute('src')||'';
    showVideoPlaceholder(container);
    if(privatePosterUrl(posterUrl)&&!posterRetries.has(container)){
      posterRetries.set(container,{attempt:0,timer:null,done:false});
      retryPoster(container,posterUrl,false);
    }
    const url=localThumbnail(value);
    if(!url)return;
    container.dataset.frameUrl=url;
    if(thumbnailObserver)thumbnailObserver.observe(container);
    else{thumbnailQueue.push({container,url});drainThumbnails()}
  };
  const poster=container.querySelector('img');
  if(!poster)return fallback();
  if(poster.complete){
    if(poster.naturalWidth>0)return;
    // While a card is still a detached fragment the lazy image has not
    // started loading yet (complete is true with naturalWidth 0). Only treat
    // that as a failure once the card is in the document.
    if(container.isConnected){fallback();return}
  }
  poster.addEventListener('error',fallback,{once:true});
}
