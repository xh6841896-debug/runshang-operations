import {enterSummit} from './summit.js'
import {prepareMedia} from './media-cache.js'

// 展示端仅接收同源父页面的授权快照，不读写 storage、不请求比赛接口，也不执行计分命令。
let pending=null,processing=false,renderer=null,summit=null,phase='',previous=null
const origin=location.origin
const source=document.querySelector('#panorama')
const backgroundViews=[...document.querySelectorAll('.wall>.side')].map((side,index)=>{
  side.dataset.screen=index?'right':'left'
  const layer=document.createElement('div');layer.className='race-screen-background'
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=1152
  const image=document.createElement('img');image.className='race-custom-visual';image.alt='';image.hidden=true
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
  const {state}=snapshot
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
    const scoreChanged=!previous||state.teams.some(t=>previous.teams.find(p=>p.no===t.no)?.round2Score!==t.round2Score||previous.teams.find(p=>p.no===t.no)?.name!==t.name)
    if(scoreChanged||phase!==state.phase)renderer.syncScores(state.teams,phase==='ROUND2'&&state.phase==='ROUND2')
    if(state.phase==='QUALIFIED'&&phase!=='QUALIFIED')renderer.showQualification(true)
  }else{
    await movies
    if(!summit){
      const handoff=phase==='QUALIFIED'
      if(!handoff){renderer.syncScores(state.teams,false);renderer.showQualification(false)}
      const teams=state.finalists.map(no=>state.teams.find(t=>t.no===no)).filter(Boolean).map(t=>({no:t.no,name:t.name}))
      summit=enterSummit(teams,false,()=>{},!handoff,true)
    }else if(previous?.phase==='AWARDS'&&state.phase==='ROUND3'){
      summit.dispose();summit=null
      const teams=state.finalists.map(no=>state.teams.find(t=>t.no===no)).map(t=>({no:t.no,name:t.name}))
      summit=enterSummit(teams,false,()=>{},true,true)
    }
    // 公网首次加载可能超过原版颁奖的 4.5 秒保护时间；先准备影片，再开始原版演出。
    if(state.phase==='AWARDS'&&phase!=='AWARDS')await summit.prepareAwards()
    await summit.syncSnapshot(state,phase==='ROUND3')
  }
  phase=state.phase;previous=structuredClone(state)
  document.documentElement.dataset.synced='true'
}
async function drain(){
  if(processing)return
  processing=true
  try{while(pending){const next=pending;pending=null;await render(next)}}
  catch(error){parent.postMessage({type:'race:engine-error',message:'原版动效加载失败，请刷新播放页。'},origin);console.error(error)}
  finally{processing=false}
}
window.addEventListener('message',event=>{
  if(event.origin!==origin||event.source!==parent||event.data?.type!=='race:snapshot')return
  const snapshot=event.data.snapshot
  if(!snapshot?.state?.teams?.length)return
  backgrounds(snapshot.backgrounds)
  pending=snapshot;void drain()
})
parent.postMessage({type:'race:engine-ready'},origin)
