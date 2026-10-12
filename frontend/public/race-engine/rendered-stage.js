export function mountRenderedStage(host,name,loop=false){
  const image=document.createElement('img');image.src=`./assets/cinematic/${name}.png`;image.alt='';host.append(image)
  const video=document.createElement('video');video.src=`./assets/cinematic/${name}.mp4`;video.poster=image.src;video.muted=true;video.playsInline=true;video.loop=loop;video.preload='auto';video.setAttribute('aria-hidden','true');video.hidden=true;host.append(video)
  let active=false,disposed=false,failed=false
  video.addEventListener('error',()=>{failed=true;video.hidden=true})
  function setPlaying(value){
    if(host.closest('dialog')&&!host.closest('dialog').open)value=false
    if(disposed||active===value)return;active=value
    if(value&&!failed&&!document.hidden){video.hidden=false;video.play().catch(()=>{video.hidden=true})}
    else{video.pause();video.hidden=true}
  }
  function visibility(){if(document.hidden)video.pause();else if(active&&!failed)video.play().catch(()=>{})}
  document.addEventListener('visibilitychange',visibility)
  return {setPlaying,restart(){video.currentTime=0},dispose(){disposed=true;video.pause();video.removeAttribute('src');video.load();video.remove();image.remove();document.removeEventListener('visibilitychange',visibility)}}
}
