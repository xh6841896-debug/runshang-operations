let context,master,enabled=false,volume=.25
const voices=new Set()
export function installSoundControls(host){
  const button=document.createElement('button');button.type='button';button.textContent='音效：关';button.setAttribute('aria-pressed','false');button.id='sound-toggle'
  const label=document.createElement('label');label.className='sound-volume';label.textContent='音量 '
  const slider=document.createElement('input');slider.type='range';slider.min=0;slider.max=100;slider.value=25;slider.setAttribute('aria-label','比赛音效音量');label.append(slider)
  button.addEventListener('click',async()=>{
    enabled=!enabled
    if(enabled){try{context??=new AudioContext();if(!master){master=context.createGain();master.connect(context.destination)}await context.resume();master.gain.value=volume}catch{enabled=false}}
    if(!enabled)stopSounds()
    button.textContent=enabled?'音效：开':'音效：关';button.setAttribute('aria-pressed',String(enabled))
    if(enabled)playSound('score')
  })
  slider.addEventListener('input',()=>{volume=Number(slider.value)/100;if(master)master.gain.setTargetAtTime(volume,context.currentTime,.03)})
  host.append(button,label)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSounds()})
}
export function stopSounds(){for(const v of voices){try{v.stop()}catch{}}voices.clear()}
export function playSound(kind){
  if(!enabled||!context||context.state!=='running'||document.hidden)return
  const now=context.currentTime
  function tone(hz,at,duration,level,type='sine',end=hz){
    const o=context.createOscillator(),gain=context.createGain();o.type=type;o.frequency.setValueAtTime(hz,now+at);o.frequency.exponentialRampToValueAtTime(Math.max(20,end),now+at+duration)
    gain.gain.setValueAtTime(0,now+at);gain.gain.linearRampToValueAtTime(level,now+at+.015);gain.gain.exponentialRampToValueAtTime(.0001,now+at+duration)
    o.connect(gain);gain.connect(master);voices.add(o);o.onended=()=>{voices.delete(o);o.disconnect();gain.disconnect()};o.start(now+at);o.stop(now+at+duration+.02)
  }
  if(kind==='score'){tone(660,0,.22,.23);tone(990,.07,.35,.15)}
  else if(kind==='deduct'){tone(290,0,.3,.2,'triangle',145)}
  else if(kind==='transition'){tone(90,0,.65,.3,'sine',230);tone(440,.3,.5,.1)}
  else{tone(65,0,1.3,.4,'sine',32);[392,494,587,784].forEach((hz,i)=>tone(hz,i*.16,1.8,.12,'triangle'));if(kind==='award')tone(1175,.7,2,.1)}
}
