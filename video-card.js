/* MotorLab v16.4-v94.7 · reproducción directa desde miniaturas */
(function(){
  function startCardVideo(thumb){
    if(!thumb || thumb.dataset.playing==='1') return;
    const url=thumb.dataset.videoUrl;
    if(!url) return;

    thumb.dataset.playing='1';
    thumb.classList.add('is-playing');
    thumb.innerHTML='';

    const yt=youtubeVideoId(url);
    if(yt){
      const frame=document.createElement('iframe');
      frame.src='https://www.youtube.com/embed/'+encodeURIComponent(yt)+'?autoplay=1&rel=0';
      frame.title='Vídeo del juego';
      frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.allow='autoplay; encrypted-media; picture-in-picture';
      frame.allowFullscreen=true;
      frame.style.width='100%';
      frame.style.height='100%';
      frame.style.minHeight='180px';
      frame.style.border='0';
      frame.style.display='block';
      thumb.appendChild(frame);
      return;
    }

    const video=document.createElement('video');
    video.src=url;
    video.controls=true;
    video.autoplay=true;
    video.playsInline=true;
    video.setAttribute('playsinline','');
    video.setAttribute('webkit-playsinline','');
    video.preload='auto';
    video.load();
    video.style.width='100%';
    video.style.height='100%';
    video.style.minHeight='180px';
    video.style.display='block';
    video.style.objectFit='cover';
    thumb.appendChild(video);

    video.addEventListener('error',function(){
      if(video.dataset.h264FallbackTried==='1')return;
      const fallback=nasH264FallbackUrl(url);
      if(!fallback)return;
      video.dataset.h264FallbackTried='1';
      video.src=fallback;
      thumb.dataset.videoUrl=fallback;
      video.load();
    });
    const playAttempt=video.play();
    if(playAttempt&&typeof playAttempt.catch==='function') playAttempt.catch(()=>{});
  }

  document.addEventListener('click',function(e){
    const thumb=e.target.closest?.('.video-thumb');
    if(!thumb) return;

    /*
      Capture phase: evita que el click llegue a card.onclick y abra
      "Ver ficha". Si ya estamos reproduciendo, dejamos funcionar
      normalmente los controles nativos del vídeo.
    */
    e.stopPropagation();
    if(thumb.dataset.playing==='1') return;

    startCardVideo(thumb);
  },true);
})();