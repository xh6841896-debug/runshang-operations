import {drawPanorama} from './background.js'
import {enterSummit} from './summit.js'
import {installSoundControls,playSound,stopSounds} from './sound.js'
import {installQuestionControls,answerFeedback} from './questions.js'
const $=s=>document.querySelector(s),clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n)),ease=n=>{n=clamp(n);return n*n*(3-2*n)},out=n=>1-Math.pow(1-clamp(n),3)
// 初次打开直接使用授权父页面传入的队伍，避免显示原演示队名或旧成绩。
const base=window.raceInitialState.teams.map(t=>({no:t.no,name:t.name,score:t.round2Score}));
const customNames=new Map(),flowDuration=1.2,swapDuration=1.05
// 服务器成绩是唯一事实来源，不在显示页初始化清零。
let duration=60
const script=[{at:.8,no:5,delta:20},{at:10.8,no:6,delta:30},{at:20.8,no:1,delta:30},{at:30.8,no:5,delta:60},{at:40.8,no:3,delta:40},{at:50.8,no:1,delta:-20}]
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)'),wall=$('.wall'),dialog=$('#detail')
installSoundControls($('.view-controls'))
installQuestionControls()
let lastSoundEvent=null
let motionChoice=null
try{motionChoice=sessionStorage.getItem('race-motion')}catch{}
// 现场播放始终使用完整动效，不继承系统或历史演示页的静态偏好。
let reduced=false
let events=[],time=0,playing=false,last=0,clock=0,ambient=!reduced
let resultPhase='live',settleAt=0,revealTime=0
// 联机晋级名单锁定后，播放层只读后台给定队号；独立演示仍可用自己的排行。
let confirmedFinalists=null
const resultRevealDuration=1.2
document.documentElement.dataset.motion=reduced?'reduced':'full'
drawPanorama($('#panorama'));$('#detail-bg').getContext('2d').drawImage($('#panorama'),0,0,1280,1152,0,0,1280,1152)
let uploadedBackground=null,backgroundVersion=0
function paintBackground(){
  const canvas=$('#panorama'),ctx=canvas.getContext('2d')
  if(uploadedBackground){
    const s=Math.max(canvas.width/uploadedBackground.naturalWidth,canvas.height/uploadedBackground.naturalHeight),w=uploadedBackground.naturalWidth*s,h=uploadedBackground.naturalHeight*s
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#082447';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(uploadedBackground,(canvas.width-w)/2,(canvas.height-h)/2,w,h)
    ctx.fillStyle=`rgba(3,15,35,${Number($('#background-dim').value)/100})`;ctx.fillRect(0,0,canvas.width,canvas.height)
  }else drawPanorama(canvas)
  const detail=$('#detail-bg').getContext('2d');detail.clearRect(0,0,1280,1152);detail.drawImage(canvas,0,0,1280,1152,0,0,1280,1152)
}
$('#background-file').addEventListener('change',async event=>{
  const file=event.target.files[0];if(!file)return
  const version=++backgroundVersion
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024){$('#background-status').textContent='请选择 20 MB 以内的 JPG、PNG 或 WebP 图片，原背景未改变。';return}
  const url=URL.createObjectURL(file),picture=new Image()
  try{
    picture.src=url;await picture.decode();if(version!==backgroundVersion)return
    if(picture.naturalWidth*picture.naturalHeight>60000000)throw Error('oversize')
    uploadedBackground=picture;$('#background-dim').disabled=false;paintBackground();$('#background-status').textContent=`已应用：${file.name} · ${picture.naturalWidth} × ${picture.naturalHeight} · 仅本机使用，刷新需重新选择。`
  }catch{if(version===backgroundVersion)$('#background-status').textContent='图片无法读取或像素过大，请换一张图片，原背景未改变。'}finally{URL.revokeObjectURL(url)}
})
$('#background-dim').addEventListener('input',()=>{$('#background-dim-value').value=`${$('#background-dim').value}%`;paintBackground()})
$('#background-reset').addEventListener('click',()=>{backgroundVersion++;uploadedBackground=null;$('#background-file').value='';$('#background-dim').disabled=true;paintBackground();$('#background-status').textContent='已恢复默认蓝色城市背景。'})
const rowMarkup=team=>`<li class="runner" data-team="${team.no}"><span class="team-id" aria-hidden="true">${String(team.no).padStart(2,'0')}</span><div class="identity"><span class="team-name"></span></div><div class="rail" aria-hidden="true"><div class="trail"></div><div class="blade"></div><div class="blade-tip"></div><div class="sparks">${Array.from({length:8},(_,i)=>`<i style="--i:${i}"></i>`).join('')}</div></div><div class="wake" aria-hidden="true"></div><div class="score-head" aria-hidden="true"><div class="odometer"></div></div><span class="delta" aria-hidden="true"></span></li>`
for(const side of document.querySelectorAll('.side'))side.innerHTML=`<ol class="lanes">${base.map(rowMarkup).join('')}</ol>`
const panels=[...document.querySelectorAll('.side')].map(side=>({side,rows:base.map(team=>{const row=side.querySelector(`[data-team="${team.no}"]`);return {no:team.no,row,name:row.querySelector('.team-name'),digits:row.querySelector('.odometer'),delta:row.querySelector('.delta'),digitKey:''}})}))
for(const team of [...base].sort((a,b)=>a.no-b.no)){const option=document.createElement('option');option.value=team.no;option.textContent=`${String(team.no).padStart(2,'0')} · ${team.name}`;$('#team').append(option)}$('#team').value='5'
// 加赛同分顺序来自授权快照，原版追逐与晋级动画仍只展示服务端成绩。
function sort(teams){const order=window.raceDisplayOrder||[];return [...teams].sort((a,b)=>b.score-a.score||order.indexOf(a.no)-order.indexOf(b.no)||a.no-b.no)}
// Continuous position, velocity and acceleration; never quantize the bar to score digits.
function flow(p){p=clamp(p);return p*p*p*(p*(p*6-15)+10)}
let compiled=[]
function compile(){
  let teams=base.map(v=>({...v}));compiled=[]
  for(const event of events){
    const from=teams.map(v=>({...v})),before=sort(from)
    teams=teams.map(v=>v.no===event.no?{...v,score:Math.max(0,v.score+event.delta)}:v)
    const after=sort(teams),start=event.at+.08
    const swaps=before.map((team,index)=>({no:team.no,from:index,to:after.findIndex(v=>v.no===team.no),start,end:start+swapDuration})).filter(move=>move.from!==move.to)
    compiled.push({...event,delta:teams.find(v=>v.no===event.no).score-from.find(v=>v.no===event.no).score,from,teams:teams.map(v=>({...v})),before,after,swaps,end:event.at+flowDuration+.1})
  }
}
compile()
function sample(t){
  let event=null;for(const candidate of compiled){if(candidate.at>t)break;event=candidate}
  const teams=event?event.teams:base,active=event&&t<event.end?event:null,from=active?event.from:teams,before=sort(from),after=sort(teams)
  const progress=active?clamp((t-event.at)/flowDuration):1,positions=Object.fromEntries(before.map((v,i)=>[v.no,i]))
  let exchange=null,exchangeProgress=0
  if(active&&!reduced){
    for(const swap of active.swaps){
      const p=flow((t-swap.start)/swapDuration)
      positions[swap.no]=swap.from+(swap.to-swap.from)*p
      if(t>=swap.start&&t<swap.end){exchange=active.swaps;exchangeProgress=p}
    }
  }else for(const [i,v] of after.entries())positions[v.no]=i
  const scale=window.raceRound2Scale??220
  return {teams,from,active,progress,scale,before,after,positions,exchange,exchangeProgress}
}
function setDigits(item,oldValue,newValue,p){
  const key=`${oldValue}/${newValue}`
  if(item.digitKey!==key){
    const old=String(Math.abs(oldValue)),next=String(Math.abs(newValue)),width=Math.max(old.length,next.length),a=old.padStart(width,' '),b=next.padStart(width,' ')
    item.digits.replaceChildren()
    if(oldValue<0||newValue<0){const sign=document.createElement('span');sign.className='score-sign';sign.textContent=newValue<0?'−':'';item.digits.append(sign)}
    for(let i=0;i<width;i++){const digit=document.createElement('span');digit.className='digit';const strip=document.createElement('span');strip.className='digit-strip';strip.dataset.changed=String(a[i]!==b[i]);for(const char of a[i]===b[i]?[b[i]]:[a[i],b[i]]){const value=document.createElement('span');value.textContent=char;strip.append(value)}digit.append(strip);item.digits.append(digit)}
    item.digitKey=key
  }
  item.digits.querySelectorAll('.digit-strip').forEach(strip=>strip.style.setProperty('--digit-progress',strip.dataset.changed==='true'?p:0))
}
function render(t=time){
  const state=sample(t),{teams,from,active,progress,scale,after,positions,exchange,exchangeProgress}=state
  if(playing&&active&&active!==lastSoundEvent){lastSoundEvent=active;playSound(active.delta>0?'score':'deduct')}
  if(!active)lastSoundEvent=null
  const barP=reduced?1:flow(progress),moving=active!==null&&!reduced
  const liquidClock=ambient?clock:t

  for(const panel of panels){
    if(panel.side.closest('dialog')&&!dialog.open)continue

    panel.side.style.setProperty('--water-x',`${liquidClock*32}px`)
    for(const item of panel.rows){
      const team=teams.find(v=>v.no===item.no),old=from.find(v=>v.no===item.no),end=after.findIndex(v=>v.no===item.no)
      const swapping=exchange?.find(move=>move.no===item.no),up=swapping&&swapping.to<swapping.from
      const y=positions[item.no]*Math.min(94,940/base.length),changed=!!active&&active.no===item.no,score=old.score+(team.score-old.score)*barP
      const length=clamp(score/scale)*690,surge=changed&&moving?Math.sin(Math.PI*progress):0,pass=swapping?Math.sin(Math.PI*exchangeProgress):0
      const gold=ease((score-100)/80),heat=changed&&moving?Math.max(surge,pass):0
      const mix=(a,b)=>Math.round(a+(b-a)*gold),rgb=`${mix(40,255)} ${mix(163,193)} ${mix(255,69)}`
      item.row.style.setProperty('--energy',rgb);item.row.style.setProperty('--gold',gold);item.row.style.setProperty('--heat',heat)
      item.row.style.setProperty('--particle-time',changed?liquidClock:0);item.row.style.setProperty('--pass',pass)
      item.row.style.setProperty('--row-scale',1+(up?.06:-.06)*pass)
      item.row.style.setProperty('--row-y',`${y}px`);item.row.style.setProperty('--offset-x','0px')
      item.row.style.setProperty('--fill',length/690)
      item.row.style.setProperty('--bar',`${length}px`);item.row.style.setProperty('--surge',surge);item.row.style.setProperty('--shield',up?pass:0);item.row.style.setProperty('--fade',1)
      const elapsed=active?t-active.at:0,bounce=elapsed<1.65?Math.abs(Math.sin(elapsed*Math.PI*2.4))*Math.exp(-elapsed*1.25):0
      const sweep=clamp(elapsed/1.15),flash=changed&&moving&&elapsed<1.15&&(resultPhase==='live'||resultPhase==='settling')
      item.row.style.setProperty('--sweep',sweep)
      item.row.style.setProperty('--sweep-opacity',flash?Math.sin(Math.PI*sweep):0)
      const deltaVisible=changed&&active.delta!==0&&elapsed<flowDuration&&(resultPhase==='live'||resultPhase==='settling')
      item.delta.hidden=!deltaVisible
      item.row.style.setProperty('--delta-jump',`${reduced?0:(active?.delta<0?1:-1)*bounce*15}px`)
      item.row.style.setProperty('--delta-pop',reduced?1:1+bounce*.14)
      item.row.style.setProperty('--delta-opacity',deltaVisible?(reduced?1:ease(elapsed/.12)*(1-ease((elapsed-flowDuration+.45)/.45))):0)
      item.row.classList.toggle('moving-up',moving&&up);item.row.classList.toggle('leader',end===0);item.row.classList.toggle('negative',changed&&active.delta<0);item.row.classList.toggle('charging',changed&&moving)
      item.row.dataset.rank=String(end+1);item.row.dataset.score=String(team.score)
      const name=$('#names').checked?(customNames.get(team.no)||team.name):String(team.no).padStart(2,'0')
      if(item.name.textContent!==name)item.name.textContent=name
      item.name.classList.toggle('long',name.length>5);item.name.title=name
      item.row.setAttribute('aria-label',`${team.no}号队，${name}，${team.score}分，当前第${end+1}名`)
      const displayScore=changed?score:team.score,whole=Math.floor(displayScore)
      setDigits(item,whole,Math.ceil(displayScore),displayScore-whole)
      item.delta.textContent=deltaVisible?`${active.delta>0?'↑ +':'↓ −'}${Math.abs(active.delta)}`:''
    }
  }
  renderResult(state)
  $('#time').textContent=`${t.toFixed(1).padStart(4,'0')} / ${duration.toFixed(1)}`;$('#scrub').max=duration;$('#scrub').value=t
  return state
}
function status(message){$('#play-status').textContent=message}
function syncMotion(){
  document.documentElement.dataset.motion=reduced?'reduced':'full'
  document.querySelectorAll('.full-motion').forEach(button=>{button.textContent=`完整比赛动效：${reduced?'关':'开'}`;button.setAttribute('aria-pressed',String(!reduced))})
}
for(const container of [$('.playback'),$('.detail-controls')]){
  const button=document.createElement('button');button.type='button';button.className='full-motion'
  button.addEventListener('click',()=>{
    reduced=!reduced;motionChoice=reduced?'reduced':'full';ambient=!reduced;playing=false
    try{sessionStorage.setItem('race-motion',motionChoice)}catch{}
    syncMotion();render();syncButtons();status(reduced?'已减少动态效果 · 仅影响本页':'完整比赛动效已开启 · 点击“看反超”重播')
  });container.append(button)
}
motionPreference.addEventListener('change',event=>{if(window.raceInitialState || motionChoice)return;reduced=event.matches;ambient=!reduced;playing=false;syncMotion();render();syncButtons()})
syncMotion()
function syncButtons(){const label=playing?'暂停追逐示意':time>0&&time<duration?'继续追逐示意':'播放追逐示意';$('#play').textContent=label;$('#detail-play').textContent=label;$('#motion').textContent=ambient?'静止画面':'启用流光';$('#motion').setAttribute('aria-pressed',String(!ambient))}
function play(){if(time>=duration){time=0;events=script.map(e=>({...e}));compile()}playing=!playing;last=performance.now();syncButtons();status(playing?'得分推进 → 整行反超 → 蓝金升级':'已暂停 · 模拟数据')}
$('#play').addEventListener('click',play);$('#detail-play').addEventListener('click',play)
for(const [label,start] of [['看反超',.8],['看蓝金升级',30.8]]){
  const button=document.createElement('button');button.type='button';button.textContent=label
  button.addEventListener('click',()=>{events=label==='看反超'?[{at:.8,no:1,delta:20}]:script.map(e=>({...e}));compile();time=start;playing=false;play();if(!dialog.open)dialog.showModal();fitDetail();render();$('#close').focus()})
  $('.playback').append(button)
}
$('#detail-title').textContent='第二环节 · 蓝金竞速'
for(const panel of panels){
  const heading=document.createElement('header');heading.className='result-heading';heading.innerHTML='<span>第二环节 / 晋级名单</span><h2>恭喜晋级</h2><p>五强集结 · 按最终总分排序</p>';panel.side.append(heading)
  const burst=document.createElement('div');burst.className='qualification-burst';burst.setAttribute('aria-hidden','true');burst.innerHTML=Array.from({length:24},(_,i)=>`<i style="--dx:${Math.cos(i*2.4)*(320+i%5*80)}px;--dy:${Math.sin(i*2.4)*(260+i%7*95)}px;--angle:${i*137.5}deg"></i>`).join('');panel.side.append(burst)
  for(const item of panel.rows){const badge=document.createElement('span');badge.className='qualified-label';badge.textContent='晋级';item.row.append(badge);const unit=document.createElement('span');unit.className='final-score-label';unit.textContent='最终得分';item.row.append(unit);const sweep=document.createElement('span');sweep.className='qualification-sweep';sweep.setAttribute('aria-hidden','true');item.row.append(sweep)}
}
function resultControls(){
  const locked=resultPhase!=='live'
  document.querySelectorAll('.playback button:not(#reset):not(#motion),#detail-play,.full-motion,#scrub,.demo-settings button,.demo-settings input,.demo-settings select').forEach(e=>e.disabled=locked)
  $('#motion').disabled=reduced||resultPhase==='settling'||resultPhase==='review'||resultPhase==='reveal'
  $('#finish-round').hidden=locked;$('#confirm-result').hidden=resultPhase!=='review';$('#return-scores').hidden=resultPhase==='live'||resultPhase==='settling'
  $('#enter-summit').hidden=resultPhase!=='done'
  $('#replay-qualification').hidden=resultPhase!=='done'
  document.documentElement.dataset.result=resultPhase
  document.querySelectorAll('.question-controls button,.question-controls select').forEach(e=>e.disabled=locked)
}
function reviewResult(){
  resultPhase='review';playing=false;ambient=false
  const order=sort(sample(time).teams),tie=order[4].score===order[5].score
  $('#confirm-result').disabled=tie
  $('#result-status').textContent=tie?`第 5 名与第 6 名同为 ${order[4].score} 分，暂不能确认晋级。请按比赛规则完成同分处理，再返回调整成绩。`:`成绩已落定。请核对前五名：${order.slice(0,5).map(t=>`${String(t.no).padStart(2,'0')} · ${t.score}分`).join('、')}。`
  resultControls();syncButtons();render()
}
$('#finish-round').addEventListener('click',()=>{
  playing=false;events=events.filter(e=>e.at<=time||e.manual);compile();settleAt=Math.max(time,compiled.at(-1)?.end||0)
  resultPhase='settling';resultControls();$('#result-status').textContent='正在完成最后一笔计分与位置交换，请稍候…'
  if(reduced||settleAt===time){time=settleAt;reviewResult()}
})
$('#confirm-result').addEventListener('click',()=>{
  if(resultPhase!=='review'||$('#confirm-result').disabled)return
  playSound('qualify')
  resultPhase='reveal';revealTime=reduced?resultRevealDuration:0;ambient=!reduced;resultControls();syncButtons();$('#result-status').textContent='晋级名单已确认，正在展示…';render()
})
function clearResult(){resultPhase='live';revealTime=0;resultControls();$('#result-status').textContent='已返回成绩核对，可调整后再次确认。';render();syncButtons()}
$('#return-scores').addEventListener('click',clearResult)
const summitButton=document.createElement('button');summitButton.id='enter-summit';summitButton.type='button';summitButton.textContent='进入第三环节 · 巅峰问鼎';summitButton.hidden=true;$('.finish-controls').append(summitButton)
const replayQualification=document.createElement('button');replayQualification.type='button';replayQualification.id='replay-qualification';replayQualification.textContent='重播晋级演出';replayQualification.hidden=true;$('.finish-controls').append(replayQualification)
replayQualification.addEventListener('click',()=>{if(resultPhase!=='done')return;playSound('qualify');resultPhase='reveal';revealTime=reduced?resultRevealDuration:0;ambient=!reduced;resultControls();syncButtons();render()})
summitButton.addEventListener('click',()=>{
  if(resultPhase!=='done')return
  const resumeAmbient=ambient
  playing=false;ambient=false;if(dialog.open)dialog.close()
  playSound('transition')
  enterSummit(sort(sample(time).teams).slice(0,5).map(t=>({no:t.no,name:$('#names').checked?(customNames.get(t.no)||t.name):String(t.no).padStart(2,'0')})),reduced,()=>{ambient=resumeAmbient;render();syncButtons()})
})
$('#reset').addEventListener('click',clearResult)
function renderResult(state){
  const showing=resultPhase==='reveal'||resultPhase==='done',p=showing?(reduced?1:out((revealTime-.18)/.45)):0
  const finalists=confirmedFinalists??state.after.slice(0,5).map(team=>team.no)
  document.documentElement.style.setProperty('--result-p',p)
  for(const panel of panels){
    panel.side.classList.toggle('result-mode',showing)
    panel.side.querySelector('.lanes').removeAttribute('aria-hidden')
    panel.side.querySelector('.result-heading')?.setAttribute('aria-hidden',String(!showing))
    for(const item of panel.rows){
      const rank=finalists.indexOf(item.no),qualified=rank>=0,fade=showing&&!qualified?1-out(revealTime/.14):1
      item.row.classList.toggle('qualified',showing&&qualified)
      item.row.style.setProperty('--row-reveal',0)
      item.row.style.opacity=reduced&&showing&&!qualified?'0':String(fade)
      item.row.setAttribute('aria-hidden',String(showing&&!qualified&&fade===0))
      item.row.querySelector('.qualified-label')?.setAttribute('aria-hidden',String(!showing||!qualified))
      if(showing&&qualified){
        item.row.dataset.rank=String(rank+1)
        const score=state.teams.find(team=>team.no===item.no).score
        item.row.setAttribute('aria-label',`${item.no}号队，${item.name.textContent}，${score}分，晋级第${rank+1}名`)
        const rowP=reduced?1:out((revealTime-.2-rank*.055)/.48)
        item.row.style.setProperty('--entry-delay',`${.3+rank*.055}s`)
        item.row.style.setProperty('--row-reveal',1)
        item.row.style.setProperty('--row-y',`${170+rank*154+(1-rowP)*22}px`)
        item.row.style.setProperty('--offset-x',`${(1-rowP)*-45}px`)
        item.row.style.setProperty('--row-scale',1)
        item.row.style.setProperty('--energy','255 193 69')
        item.row.style.setProperty('--shield',0)
        item.row.style.setProperty('--score-shift','640px')
        item.row.style.opacity=String(rowP)
      }
    }
  }
}
$('#reset').addEventListener('click',()=>{stopSounds();playing=false;time=0;events=[];compile();render();syncButtons();entrance();status('全部队伍已清零 · 手动计分')})
$('#motion').addEventListener('click',()=>{ambient=!ambient;if(!ambient)playing=false;syncButtons();render();status(ambient?'流光已开启 · 模拟数据':'画面已静止')})
$('#scrub').addEventListener('input',event=>{playing=false;time=Number(event.target.value);render();syncButtons();status('手动查看 · 模拟数据')})
$('#names').addEventListener('change',()=>render())
function manual(delta){
  if(resultPhase!=='live'||playing)return
  const no=Number($('#team').value)
  const retained=events.filter(e=>e.at<=time||e.manual)
  events=retained;compile()
  const at=Math.max(time+.04,compiled.length?compiled.at(-1).end+.2:0)
  events.push({at,no,delta,manual:true});compile()
  duration=Math.max(duration,Math.ceil(compiled.at(-1).end+1))
  const applied=compiled.at(-1).delta
  time=at;playing=true;last=performance.now();syncButtons();answerFeedback(customNames.get(no)||base.find(t=>t.no===no).name,delta>0,applied);status(`${String(no).padStart(2,'0')} · ${applied>0?'+':''}${applied} 分`)
  if(reduced){time=compiled.at(-1).end;playing=false;playSound(delta>0?'score':'deduct');render();syncButtons()}
}
$('#add').addEventListener('click',()=>manual(Number($('#score-value').value)));$('#subtract').addEventListener('click',()=>manual(-Number($('#score-value').value)))
function editName(){const no=Number($('#team').value);$('#team-name').value=customNames.get(no)||base.find(t=>t.no===no).name}
$('#team').addEventListener('change',editName);editName()
$('#save-name').addEventListener('click',()=>{const name=$('#team-name').value.trim();if(!name){status('请先输入队伍名称。');$('#team-name').focus();return}customNames.set(Number($('#team').value),name);$('#names').checked=true;render();status('演示队名已更新 · 左右同步')})
$('#zoom').addEventListener('click',()=>{dialog.showModal();render();fitDetail();$('#close').focus()});$('#close').addEventListener('click',()=>dialog.close())
$('#fullscreen').addEventListener('click',()=>{const view=$('.viewport');if(view.requestFullscreen)view.requestFullscreen().catch(()=>status('浏览器未允许全屏，请使用“放大侧屏”。'))})
function fit(){const view=$('.viewport'),scale=Math.min(view.clientWidth/2560,view.clientHeight/1152);wall.style.transform=`scale(${scale})`;wall.style.setProperty('--fit',scale)}
function fitDetail(){$('.detail-native').style.transform=`scale(${$('.detail-stage').clientWidth/1280})`}
new ResizeObserver(fit).observe($('.viewport'));new ResizeObserver(fitDetail).observe($('.detail-stage'));document.addEventListener('fullscreenchange',fit)
function entrance(){if(reduced)return;for(const panel of panels){if(panel.side.closest('dialog')&&!dialog.open)continue;for(const item of panel.rows){const index=Number(item.row.dataset.rank)-1;item.row.animate([{opacity:0,translate:'-90px 0',filter:'blur(5px)'},{opacity:1,translate:'0 0',filter:'blur(0)'}],{duration:850,delay:index*90,easing:'cubic-bezier(.16,1,.3,1)',fill:'backwards'})}}}
function tick(now){const dt=Math.min(.08,(now-last)/1000||0);last=now;if(ambient&&!document.hidden)clock+=dt;const wasPlaying=playing;if(playing){const end=events.every(e=>e.manual)?(compiled.at(-1)?.end||0):duration;time=Math.min(end,time+dt);if(time>=end){playing=false;syncButtons();status('计分完成 · 可继续加减分')}}$('#add').disabled=playing||resultPhase!=='live';$('#subtract').disabled=playing||resultPhase!=='live';if(resultPhase==='settling'){time=Math.min(settleAt,time+dt);if(time>=settleAt)reviewResult();else render()}else if(resultPhase==='reveal'){revealTime+=dt;if(revealTime>=resultRevealDuration){resultPhase='done';resultControls();$('#result-status').textContent='晋级名单展示中 · 保持画面，等待主持人宣布。'}render()}else if(wasPlaying||ambient)render();requestAnimationFrame(tick)}
playing=false;render();syncButtons();status('全部队伍从 0 分开始 · 使用下方控制台加减分');fit();await document.fonts.ready;entrance();last=performance.now();document.documentElement.dataset.ready='true';requestAnimationFrame(tick)
window.refinedRace={setTime(t){playing=false;ambient=false;time=clamp(t,0,duration);render();syncButtons()},reset(){events=script.map(e=>({...e}));compile();time=0;playing=false;render();syncButtons()},state(){return {time,playing,ambient,teams:sample(time).teams,events,dimensions:[4608,1152],screens:[1280,2048,1280]}},sample,motionPlan(){return compiled.map(({at,no,delta,end,swaps})=>({at,no,delta,end,swaps}))}}

// 仅消费服务端快照：新分数送入原 compile/render 动画管线，不产生本地比赛指令。
window.refinedRace.syncScores=function(teams,animate=true,still=false){
  const current=new Map(sample(time).teams.map(t=>[t.no,t.score]));
  confirmedFinalists=null;
  playing=false;resultPhase='live';revealTime=0;events=[];time=0;reduced=!!still;ambient=!still;
  base.splice(0,base.length,...teams.map(t=>({no:t.no,name:t.name,score:animate?(current.get(t.no)??t.round2Score):t.round2Score})));
  customNames.clear();
  teams.forEach(t=>{customNames.set(t.no,t.name);const delta=t.round2Score-base.find(b=>b.no===t.no).score;if(delta)events.push({at:.04+events.length*flowDuration,no:t.no,delta,manual:true})});
  compile();duration=Math.max(60,compiled.at(-1)?.end||0);playing=events.length>0;last=performance.now();
  resultControls();syncMotion();syncButtons();render();
};
window.refinedRace.showQualification=function(animate=true,still=false,finalists=null){
  confirmedFinalists=finalists;
  playing=false;reduced=!!still;ambient=!still;resultPhase=animate?'reveal':'done';revealTime=animate?0:resultRevealDuration;
  resultControls();syncMotion();syncButtons();render();
};
