import {applyCalibration} from './calibration.js'
import {enterSummit} from './summit.js'
import {prepareMedia,mediaUrl} from './media-cache.js'

// 展示端仅接收同源父页面的授权快照，不读写 storage、不请求比赛接口，也不执行计分命令。
let pending=null,processing=false,renderer=null,summit=null,phase='',previous=null,lastRevision=-1,lastResume=0,preparing=null
const origin=location.origin
const source=document.querySelector('#panorama')
const backgroundViews=[...document.querySelectorAll('.wall>.side')].map((side,index)=>{
  side.dataset.screen=index?'right':'left'
  const layer=document.createElement('div');layer.className='race-screen-background'
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=1152
  const image=document.createElement('img');image.className='race-custom-visual';image.alt='';image.hidden=true
  image.addEventListener('error',()=>parent.postMessage({type:'race:media-error'},origin))
  layer.append(canvas,image)
  return {side,layer,canvas,image,url:''}
})
function backgrounds(value){
  backgroundViews.forEach(view=>{
    const next=value[view.side.dataset.screen]||''
    if(next===view.url)return
    view.url=next;view.image.hidden=!next
    if(next)view.image.src=next;else view.image.removeAttribute('src')
  })
}
async function render(snapshot){
  const original=snapshot.state
  // 赛制版本只改变分数刻度和阶段解释，不能切换用户已经确认的画面设计。
  const finalPhases=['ROUND3','ROUND3_TIEBREAK','FINAL_REVIEW','AWARDS']
  const state={...original,phase:original.phase==='ROUND2_TIEBREAK'?'ROUND2':finalPhases.includes(original.phase)&&original.phase!=='AWARDS'?'ROUND3':original.phase}
  window.raceDisplayOrder=[...state.teams].sort((a,b)=>b.round2Score-a.round2Score||(original.tiebreakScores?.[b.no]||0)-(original.tiebreakScores?.[a.no]||0)||a.no-b.no).map(t=>t.no)
  // 题单和公布的晋级队伍来自服务端快照，刷新后不重新裁定。
  window.raceRound2Scale=original.scenarioQuestionTypes?(20+original.scenarioQuestionTypes.length)*10:220
  // 断线跨过多个版本或明确恢复时直接应用当前成绩，不排队补演旧计分；正常逐次计分保留原动效。
  const catchUp=lastRevision>=0 && (snapshot.revision>lastRevision+1 || snapshot.resume!==lastResume)
  // 与字体初始化并行准备原影片；转场开始前完整下载一次，所有原版播放器共享同一内存地址。
  const movies=state.phase==='ROUND3'||state.phase==='AWARDS'?prepareMedia():null
  if(state.phase==='QUALIFIED')void prepareMedia().catch(()=>{})
  if(!renderer){
    window.raceInitialState=state
    await import('./refined.js')
    renderer=window.refinedRace
    // 原脚本初始化时重建侧屏 DOM，背景必须在初始化完成后挂载，避免被原 innerHTML 清掉。
    backgroundViews.forEach((view,index)=>{
      view.side.prepend(view.layer)
      view.canvas.getContext('2d').drawImage(source,index?3328:0,0,1280,1152,0,0,1280,1152)
    })
  }
  document.documentElement.style.setProperty('--lane-density',Math.min(1,10/state.teams.length))
  if(state.phase==='ROUND2'||state.phase==='QUALIFIED'){
    if(summit){summit.dispose();summit=null}
    // 背景续签和场次改名不重播成绩；真正计分继续走原仓库的数字、光条及反超动画。
    const scoreChanged=!previous||previous.scenarioQuestionTypes?.length!==state.scenarioQuestionTypes?.length||JSON.stringify(previous.tiebreakScores)!==JSON.stringify(state.tiebreakScores)||state.teams.some(t=>previous.teams.find(p=>p.no===t.no)?.round2Score!==t.round2Score||previous.teams.find(p=>p.no===t.no)?.name!==t.name)
    if(scoreChanged||phase!==state.phase||catchUp)renderer.syncScores(state.teams,!snapshot.still&&!catchUp&&phase==='ROUND2'&&state.phase==='ROUND2',snapshot.still)
    if(state.phase==='QUALIFIED'&&(phase!=='QUALIFIED'||scoreChanged||catchUp))
      renderer.showQualification(phase!=='QUALIFIED'&&!snapshot.still&&!catchUp,snapshot.still,state.finalists)
  }else{
    await movies
    if(!summit){
      const handoff=phase==='QUALIFIED'
      if(!handoff){renderer.syncScores(state.teams,false,snapshot.still);renderer.showQualification(false,snapshot.still,state.finalists)}
      // 彩排可快速选择下一段。先落定五强卡片，再取飞入起点，避免晋级动画未结束时直接跳到决赛。
      else if(snapshot.rehearsal&&document.documentElement.dataset.result!=='done')renderer.showQualification(false,snapshot.still,state.finalists)
      const teams=state.finalists.map(no=>state.teams.find(t=>t.no===no)).filter(Boolean).map(t=>({no:t.no,name:t.name}))
      summit=enterSummit(teams,!!snapshot.still,()=>{},!handoff,true,original.rulesVersion===2?100:150)
    }else if(previous?.phase==='AWARDS'&&state.phase==='ROUND3'){
      summit.dispose();summit=null
      const teams=state.finalists.map(no=>state.teams.find(t=>t.no===no)).map(t=>({no:t.no,name:t.name}))
      summit=enterSummit(teams,!!snapshot.still,()=>{},true,true,original.rulesVersion===2?100:150)
    }
    // 公网首次加载可能超过原版颁奖的 4.5 秒保护时间；先准备影片，再开始原版演出。
    if(state.phase==='AWARDS'&&phase!=='AWARDS')await summit.prepareAwards()
    await summit.syncSnapshot(state,!snapshot.still&&!catchUp&&phase==='ROUND3')
  }
  applyCalibration(snapshot)
  phase=state.phase;previous=structuredClone(state)
  lastRevision=snapshot.revision;lastResume=snapshot.resume
  document.documentElement.dataset.synced='true'
  // 已应用表示渲染器接受了该快照，不声称动画结束或视频处理器、实体 LED 已确认显示。
  parent.postMessage({type:'race:engine-applied',revision:snapshot.revision},origin)
}
function preflight(){
  if(preparing)return
  // 只在独立播放端检查固定原素材；检查加载与解码，不改变静音、影片时间轴或计分数据。
  let deadline
  const check=(async()=>{
    await document.fonts.ready;await prepareMedia()
    await Promise.all(['race','finale-loop','awards-backdrop'].map(name=>new Promise((resolve,reject)=>{
      const video=document.createElement('video');video.muted=true;video.preload='auto'
      let settled=false
      const ready=()=>done(),failed=()=>done(new Error('影片解码失败'))
      const done=error=>{if(settled)return;settled=true;clearTimeout(timer);video.removeEventListener('canplay',ready);video.removeEventListener('error',failed);video.removeAttribute('src');video.load();error?reject(error):resolve()}
      const timer=setTimeout(()=>done(new Error('影片检查超时')),45000)
      video.addEventListener('canplay',ready,{once:true});video.addEventListener('error',failed,{once:true});video.src=mediaUrl(name);video.load()
    })))
    await Promise.all(backgroundViews.filter(view=>view.url).map(view=>new Promise((resolve,reject)=>{
      const image=new Image(),timer=setTimeout(()=>reject(new Error('背景检查超时')),45000)
      image.onload=()=>{clearTimeout(timer);resolve()};image.onerror=()=>{clearTimeout(timer);reject(new Error('背景加载失败'))};image.src=view.url
    })))
  })()
  // 下载本身也计入总时限，避免网络一直挂起时永远显示准备中；超时后可切换静态备用。
  preparing=Promise.race([check,new Promise((resolve,reject)=>{deadline=setTimeout(()=>reject(new Error('素材检查超时')),45000)})])
    .then(()=>parent.postMessage({type:'race:media-ready'},origin))
    .catch(()=>parent.postMessage({type:'race:media-error'},origin)).finally(()=>{clearTimeout(deadline);preparing=null})
}
async function drain(){
  if(processing)return
  processing=true
  try{while(pending){const next=pending;pending=null;await render(next)}}
  catch(error){parent.postMessage({type:'race:engine-error',message:'原版动效加载失败，请刷新播放页。'},origin);console.error(error)}
  finally{processing=false}
}
window.addEventListener('message',event=>{
  if(event.origin!==origin||event.source!==parent)return
  if(event.data?.type==='race:preflight'){preflight();return}
  if(event.data?.type!=='race:snapshot')return
  const snapshot=event.data.snapshot
  if(!snapshot?.state?.teams?.length)return
  backgrounds(snapshot.backgrounds)
  pending=snapshot;void drain()
})
parent.postMessage({type:'race:engine-ready'},origin)
