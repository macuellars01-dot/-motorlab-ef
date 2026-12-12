// A supplied poster takes priority. Decode a silent preview only near the viewport.
function hydrateVideoThumbnail(container, value){
  const url=normalizeNasMediaUrl(value);
  if(!container || !url || youtubeVideoId(url))return;
  const preview=()=>{
    if(container.dataset.playing==='1')return;
    if(!('IntersectionObserver' in window)){
      renderVideoFrame(container,url);
      return;
    }
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      observer.disconnect();
      if(container.isConnected && container.dataset.playing!=='1'){
        renderVideoFrame(container,url);
      }
    },{rootMargin:'120px'});
    observer.observe(container);
  };
  const poster=container.querySelector('img');
  if(!poster)return preview();
  if(poster.complete){
    if(!poster.naturalWidth)preview();
  }else{
    poster.addEventListener('error',preview,{once:true});
  }
}
