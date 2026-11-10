// 只移动原版 DOM 元素，不替换背景、造型或演出；坐标只来自已授权场次的布局快照。
export function applyCalibration(snapshot){
  const final=['ROUND3','ROUND3_TIEBREAK','FINAL_REVIEW','AWARDS'].includes(snapshot.state.phase)
  for(const side of document.querySelectorAll('.wall>.side')){
    const screen=side.dataset.screen,layout=snapshot.state[screen==='left'?'leftLayout':'rightLayout']||{},elements={}
    // translate 与原版 transform 动画分别负责校准和演出；先去掉上次位移再测量，避免累计漂移。
    side.querySelectorAll('[data-calibrated]').forEach(node=>{node.style.removeProperty('translate');node.removeAttribute('data-calibrated')})
    const pairs=final?[...side.querySelectorAll('.summit-runner')].flatMap((row,i)=>[
      {id:`final-name-${i+1}`,node:row},
      {id:`final-progress-${i+1}`,node:row.querySelector('.summit-column'),parent:`final-name-${i+1}`},
    ]):[...side.querySelectorAll('.runner')].map(row=>({id:`round2-row-${row.dataset.rank}`,node:row}))
    const title=side.querySelector(final?'.summit-board>header':'.result-heading')
    if(title && (final||snapshot.state.phase==='QUALIFIED'))pairs.push({id:'stage-title',node:title})
    const rect=side.getBoundingClientRect(),scale=rect.width/1280
    if(!scale)return
    for(const item of pairs){
      const b=item.node.getBoundingClientRect()
      elements[item.id]={x:(b.left-rect.left)/scale/1280*100,y:(b.top-rect.top)/scale/1152*100,width:b.width/scale/1280*100,height:b.height/scale/1152*100}
    }
    const delta={}
    for(const item of pairs){
      const base=elements[item.id],position=layout.elements?.[item.id]
      delta[item.id]=position?{x:position.x-base.x,y:position.y-base.y}:{x:0,y:0}
      const parentDelta=delta[item.parent]||{x:0,y:0},move=delta[item.id]
      // 进度条嵌在队名卡内，抵消父卡位移后才有真正独立的两组位置。
      if(position || parentDelta.x || parentDelta.y){item.node.style.translate=`${(move.x-parentDelta.x)*12.8}px ${(move.y-parentDelta.y)*11.52}px`;item.node.dataset.calibrated='true'}
    }
    // 只在明确编辑模式返回几何数据；父页仍按同源和 iframe 身份过滤消息。
    if(snapshot.editing)parent.postMessage({type:'race:element-bounds',screen,elements},location.origin)
    let status=side.querySelector('.race-round-status')
    const tie=snapshot.state.phase.endsWith('_TIEBREAK'),review=snapshot.state.phase==='FINAL_REVIEW'
    if(tie||review){
      if(!status){status=document.createElement('p');status.className='race-round-status';side.append(status)}
      const participants=(snapshot.state.tiebreakTeams||[]).map(no=>({name:snapshot.state.teams.find(t=>t.no===no)?.name||no,score:snapshot.state.tiebreakScores?.[no]||0}))
      // 复核只展示等待状态；未开赛时不把待加时队伍显示成已开始计分。
      status.textContent=review
        ? (participants.length?`等待开始决赛加时 · ${participants.map(team=>team.name).join(' / ')}`:'比赛成绩已锁定 · 等待最终结果确认')
        : `同分加赛 · ${participants.map(team=>`${team.name} ${team.score}分`).join(' / ')}`
    }else status?.remove()
  }
}
