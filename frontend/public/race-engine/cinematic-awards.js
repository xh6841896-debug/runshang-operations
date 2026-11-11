// The movie contains no team data. Names and scores remain live, accessible DOM.
import {mediaUrl} from './media-cache.js'
// 原版颁奖影片与时间轴保持原样；左右屏复用一次下载的内存地址，避免冷启动触发静态保护。
export function prepareCinematic(){
  const video=document.createElement('video');video.src=mediaUrl('finale-loop');video.muted=true;video.playsInline=true;video.preload='auto';video.setAttribute('aria-hidden','true');video.load();return video
}
export function mountCinematicAwards(wall,teams,moving,prepared,thirdPrize=[]){
  const screens=[...wall.querySelectorAll(':scope>.side')].map((side,screenIndex)=>{
    const layer=document.createElement('section');layer.className='film-awards';layer.setAttribute('aria-label',`${screenIndex===0?'一':'三'}号屏，完整颁奖结果`)
    const backdrop=document.createElement('div');backdrop.className='film-backdrop';backdrop.setAttribute('aria-hidden','true')
    const backdropPoster=document.createElement('img');backdropPoster.src='./assets/cinematic/awards-backdrop.png';backdropPoster.alt=''
    const backdropVideo=document.createElement('video');backdropVideo.src=mediaUrl('awards-backdrop');backdropVideo.muted=true;backdropVideo.playsInline=true;backdropVideo.loop=true;backdropVideo.preload='auto';backdropVideo.hidden=true;backdrop.append(backdropPoster,backdropVideo)
    const atmosphere=document.createElement('div');atmosphere.className='film-atmosphere';atmosphere.setAttribute('aria-hidden','true')
    atmosphere.innerHTML=['gold','silver'].map((prize,index)=>`<div class="film-burst ${prize}">${Array.from({length:index?24:32},(_,i)=>`<i style="--dx:${(i%2?1:-1)*(150+(i*37)%420)}px;--dy:${-40-(i*53)%350}px;--size:${3+i%4}px"></i>`).join('')}</div>`).join('')
    const bursts=[...atmosphere.querySelectorAll('.film-burst')]
    const stage=document.createElement('div');stage.className='film-stage'
    const poster=document.createElement('img');poster.src='./assets/cinematic/finale-loop.png';poster.alt='';poster.className='film-poster'
    const video=screenIndex===0&&prepared?prepared:prepareCinematic();stage.append(poster,video)
    const mascot=document.createElement('img');mascot.className='film-mascot';mascot.src='./assets/fuxiaochuang/mascot-hd.png';mascot.alt='福小窗';mascot.addEventListener('error',()=>mascot.hidden=true)
    const title=document.createElement('h2');title.className='film-title';title.textContent='荣耀时刻'
    const results=document.createElement('div');results.className='film-results'
    const gold=document.createElement('div');gold.className='film-prize-group gold';const silver=document.createElement('div');silver.className='film-prize-group silver';results.append(gold,silver)
    const cards=teams.map((team,index)=>{
      const card=document.createElement('article');card.className=`film-team ${index<2?'gold':'silver'}`;card.dataset.team=team.no
      const name=document.createElement('strong');name.textContent=team.name
      const prize=document.createElement('span');prize.textContent=index<2?'团体一等奖':'团体二等奖'
      const sparks=document.createElement('div');sparks.className='film-card-sparks';sparks.setAttribute('aria-hidden','true')
      sparks.innerHTML=Array.from({length:16},(_,i)=>`<i style="--dx:${Math.cos(i*2.4)*(170+i%4*24)}px;--dy:${Math.sin(i*2.4)*(75+i%3*22)}px;--spin:${i*43}deg"></i>`).join('')
      card.append(prize,name,sparks);(index<2?gold:silver).append(card);return card
    })
    // 三等奖单列展示后台确认的队伍，队名按纯文本写入两侧屏。
    let bronze=null
    if(thirdPrize.length){
      layer.classList.add('has-third-prize')
      bronze=document.createElement('section');bronze.className='film-third-list'
      const heading=document.createElement('h3');heading.textContent='团体三等奖'
      const names=document.createElement('ul')
      thirdPrize.forEach(team=>{
        const name=document.createElement('li');name.dataset.team=team.no;name.textContent=team.name;names.append(name)
      })
      bronze.append(heading,names);results.append(bronze)
    }
    layer.append(backdrop,atmosphere,stage,mascot,title,results);side.append(layer)
    poster.addEventListener('error',()=>layer.classList.add('media-missing'))
    backdropPoster.addEventListener('error',()=>backdropPoster.hidden=true)
    return {layer,poster,video,cards,title,bursts,mascot,backdropPoster,backdropVideo,backdropFailed:false,bronze}
  })
  const video=screens[0].video
  document.documentElement.dataset.cinematic='true'
  let disposed=false,raf=0,staticMode=!moving,loadTimer=0,revealed=false
  screens.forEach(screen=>screen.poster.hidden=moving)
  function sync(){
    if(disposed)return
    const t=staticMode||revealed?10:video.currentTime
    if(t>=4.6)revealed=true
    screens.forEach(screen=>{
      if(!staticMode&&!revealed)screen.bursts.forEach((burst,i)=>{if(t>=(i?3.3:2))burst.classList.add('is-revealing')})
      if(!staticMode&&!revealed&&t>=1.4)screen.mascot.classList.add('is-greeting')
      screen.cards.forEach((card,i)=>{const p=Math.max(0,Math.min(1,(t-(i<2?2+i*.25:3.3+(i-2)*.22))/.65));card.style.setProperty('--award-reveal',p*p*(3-2*p));card.style.setProperty('--award-impact',Math.sin(p*Math.PI))})
      screen.title.style.opacity=String(Math.min(1,t/.8))
      if(screen.bronze){
        const p=Math.max(0,Math.min(1,(t-4.05)/.55));
        screen.bronze.style.opacity=String(p)
        screen.bronze.setAttribute('aria-hidden',String(p===0))
      }
    })
    if(!staticMode&&!video.ended)raf=requestAnimationFrame(sync)
  }
  function still(){staticMode=true;clearTimeout(loadTimer);screens.forEach(screen=>{screen.layer.classList.add('still');screen.bursts.forEach(burst=>burst.classList.remove('is-revealing'));screen.mascot.classList.remove('is-greeting');screen.poster.hidden=false;screen.video.pause();screen.video.hidden=true;screen.backdropVideo.pause();screen.backdropVideo.hidden=true;screen.backdropPoster.hidden=screen.backdropPoster.complete&&!screen.backdropPoster.naturalWidth});cancelAnimationFrame(raf);sync()}
  function backdropFallback(event){const screen=screens.find(screen=>screen.backdropVideo===event?.target);if(!screen||disposed)return;screen.backdropFailed=true;screen.backdropVideo.pause();screen.backdropVideo.hidden=true;screen.backdropPoster.hidden=screen.backdropPoster.complete&&!screen.backdropPoster.naturalWidth}
  function playVideos(){
    Promise.all(screens.map(screen=>screen.video.play())).then(()=>clearTimeout(loadTimer)).catch(still)
    screens.forEach(screen=>{if(screen.backdropFailed)return;screen.backdropVideo.play().then(()=>{if(disposed||staticMode||document.hidden){screen.backdropVideo.pause();return}screen.backdropVideo.hidden=false;screen.backdropPoster.hidden=true}).catch(()=>{if(!disposed&&!staticMode&&!document.hidden)backdropFallback({target:screen.backdropVideo})})})
  }
  function loop(){if(disposed||staticMode)return;revealed=true;screens.forEach(screen=>screen.video.currentTime=2);playVideos();cancelAnimationFrame(raf);sync()}
  function visibility(){if(document.hidden)screens.forEach(screen=>{screen.video.pause();screen.backdropVideo.pause()});else if(!disposed&&!staticMode&&!video.ended)playVideos()}
  screens.forEach(screen=>{screen.video.addEventListener('error',still);screen.backdropVideo.addEventListener('error',backdropFallback)});video.addEventListener('ended',loop)
  document.addEventListener('visibilitychange',visibility)
  if(moving){loadTimer=setTimeout(still,4500);sync();playVideos()}else still()
  return {
    still,
    resume(){if(disposed)return;staticMode=false;screens.forEach(screen=>{screen.layer.classList.remove('still');screen.poster.hidden=true;screen.video.hidden=false;if(screen.video.ended)screen.video.currentTime=2});loadTimer=setTimeout(still,4500);cancelAnimationFrame(raf);sync();playVideos()},
    dispose(){disposed=true;clearTimeout(loadTimer);cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',visibility);video.removeEventListener('ended',loop);screens.forEach(screen=>{screen.video.removeEventListener('error',still);screen.backdropVideo.removeEventListener('error',backdropFallback);[screen.video,screen.backdropVideo].forEach(movie=>{movie.pause();movie.removeAttribute('src');movie.load()});screen.layer.remove()});delete document.documentElement.dataset.cinematic}
  }
}
