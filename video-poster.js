// Keep library thumbnails lightweight: never open a video merely to paint a card.
// Existing posters remain visible; a missing poster offers click-to-play.
function hydrateVideoThumbnail(container, value){
  const url=displayMedia(value);
  if(!container || !url)return;
  const placeholder=()=>{
    if(container.dataset.playing==='1')return;
    container.replaceChildren();
    const label=document.createElement('div');
    label.className='video-thumb-loading';
    label.textContent='Pulsa para reproducir el vídeo';
    const play=document.createElement('span');
    play.className='video-play';play.textContent='▶';
    container.append(label,play);
  };
  const poster=container.querySelector('img');
  if(!poster)return placeholder();
  if(poster.complete){
    if(!poster.naturalWidth)placeholder();
  }else{
    poster.addEventListener('error',placeholder,{once:true});
  }
}
