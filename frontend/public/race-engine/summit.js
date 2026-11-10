// Local presentation demo; no question bank or buzzer connection.
import {captureFinalists,flyFinalists} from './summit-transitions.js'
import {mountCinematicAwards,prepareCinematic} from './cinematic-awards.js'
import {mountRenderedStage} from './rendered-stage.js'
import {playSound,stopSounds} from './sound.js'
import {nextQuestion,answerFeedback} from './questions.js'
export function enterSummit(teams,reduced,onReturn,skipHandoff=false,controlled=false,target=150){
  // 联机新赛制登顶线为 100，旧场次仍为 150；沿用原版柱体、影片和缓动时间轴。
  const root=document.documentElement,$=s=>document.querySelector(s)
  if(root.dataset.round==='3')return
  const wall=$('.wall'),sources=reduced||skipHandoff?[]:captureFinalists(wall)
  root.dataset.round='3'
  const curtains=[...wall.querySelectorAll(':scope>.side')].map(side=>{const curtain=document.createElement('div');curtain.className='finale-curtain';curtain.setAttribute('aria-hidden','true');side.append(curtain);return curtain})
  const question=$('.center>.question'),oldHidden=question.getAttribute('aria-hidden')
  question.removeAttribute('aria-hidden')
  nextQuestion(10)
  const state=teams.map(t=>({...t,score:0})),winners=[],views=[]
  // 联机奖项由后台裁定，旧快照的前三等奖组可从既有晋级队伍恢复。
  let confirmedAwards=null,thirdPrize=[]
  const renderedStages=[],preparedFilm=prepareCinematic()
  const particles=`<div class="summit-particles" aria-hidden="true">${Array.from({length:18},(_,i)=>`<i style="--particle:${i};--px:${(i*37+13)%100}%;--delay:${-(i%7)}s"></i>`).join('')}</div>`
  let finished=false,busy=false,disposed=false,moving=!reduced,demo=false,awardTimer=0,entering=sources.length>0,cancelEntry=()=>{},film=null
  const trophy='<img class="cup-sculpture" src="./trophy.svg" alt="" width="300" height="300"><span class="cup-glint glint-left" aria-hidden="true"></span><span class="cup-glint glint-right" aria-hidden="true"></span>'
  for(const side of document.querySelectorAll('.side')){
    const section=document.createElement('section');section.className='summit-board';section.setAttribute('aria-label','巅峰问鼎，五队横向竞逐')
    section.innerHTML=`<header><h2>巅峰问鼎</h2></header><div class="summit-trophy"><div class="cup-aura"></div>${trophy}</div><div class="summit-award first">团体一等奖</div><div class="summit-award second">团体二等奖</div><div class="summit-runners"></div>`
    state.forEach((team,index)=>{
      const row=document.createElement('div');row.className='summit-runner';row.dataset.team=team.no
      row.style.setProperty('--x',`${70+index*232}px`);row.style.setProperty('--y','840px')
      row.innerHTML=`<div class="summit-column" role="progressbar" aria-valuemin="0" aria-valuemax="${target}"><div class="summit-finish-zone" aria-hidden="true"></div><i aria-hidden="true"></i>${(target===100?[20,60,100]:[50,100,150]).map(value=>`<span class="summit-tick" data-value="${value===target?150:value}" style="--tick:${value/target}" aria-hidden="true"><b>${value===target?`${target} 分`:value}</b></span>`).join('')}<b class="summit-cap" aria-hidden="true"></b></div><span class="summit-number"></span><strong></strong><b class="summit-score">0</b><span class="summit-unit">分</span><span class="score-delta" aria-hidden="true"></span>`
      row.insertAdjacentHTML('beforeend',`<div class="score-sparks" aria-hidden="true">${Array.from({length:24},(_,i)=>`<i style="--dx:${Math.cos(i*2.4)*(65+i%5*12)}px;--dy:${-45-i%7*17}px;--spin:${i*47}deg"></i>`).join('')}</div>`)
      row.querySelector('.summit-number').textContent=String(team.no).padStart(2,'0');row.querySelector('strong').textContent=team.name
      row.querySelector('.summit-column').setAttribute('aria-label',`${team.name}得分进度`)
      progress(row,0)
      section.querySelector('.summit-runners').append(row)
    })
    section.insertAdjacentHTML('afterbegin',`<div class="summit-orbit" aria-hidden="true"></div>${particles}`)
    side.append(section);views.push(section)
    const trophyHost=section.querySelector('.summit-trophy');trophyHost.replaceChildren();renderedStages.push(mountRenderedStage(trophyHost,'race',true))
  }
  const note=document.createElement('section');note.className='summit-console'
  note.innerHTML='<strong>本地演示</strong><p class="summit-status" role="status">准备就绪</p><div class="summit-actions"><label>队伍 <select id="summit-team"></select></label><label>题目分值 <select id="summit-value"><option value="10">单选 · 10 分</option><option value="30">多选 · 30 分</option></select></label><button id="summit-correct" type="button">演示答对加分</button><button id="summit-wrong" type="button">演示答错扣分</button><button id="summit-demo" type="button">演示完整终赛</button><button id="summit-reset" type="button">重播本轮</button><button id="summit-motion" type="button"></button><button id="summit-return" type="button">返回第二环节晋级画面</button></div><p class="summit-limit">本地演示 · 未接入题库、抢答器或加时计分。</p>'
  $('.finish-controls').after(note)
  const confirmAwards=document.createElement('button');confirmAwards.type='button';confirmAwards.id='summit-awards';confirmAwards.textContent='名次已确认 · 进入颁奖';confirmAwards.hidden=true
  $('.summit-actions').append(confirmAwards)
  confirmAwards.addEventListener('click',beginAwards)
  state.forEach(t=>{const option=document.createElement('option');option.value=t.no;option.textContent=`${String(t.no).padStart(2,'0')} · ${t.name}`;$('#summit-team').append(option)})
  const status=text=>$('.summit-status').textContent=text
  function progress(row,value){
    const points=Math.round(value),p=Math.max(0,Math.min(1,value/target)),column=row.querySelector('.summit-column'),locked=row.classList.contains('summit-qualified'),closing=!locked&&points>=target*.8&&points<target
    row.style.setProperty('--progress',p)
    column.querySelector('i').style.transform=`scaleY(${p})`
    column.setAttribute('aria-valuenow',Math.max(0,Math.min(target,points)))
    column.setAttribute('aria-valuetext',`${points} 分`)
    row.classList.toggle('is-closing',closing)
  }
  function standings(){
    const best=Math.max(0,...state.filter(t=>!winners.includes(t.no)).map(t=>t.score))
    views.forEach(v=>state.forEach(team=>{
      const row=v.querySelector(`[data-team="${team.no}"]`),leading=!winners.includes(team.no)&&team.score>0&&team.score===best
      row.classList.toggle('is-leading',leading);progress(row,Number(row.querySelector('.summit-score').textContent))
    }))
  }
  function controls(){
    const locked=entering||finished||winners.includes(Number($('#summit-team').value))
    $('#summit-correct').disabled=busy||demo||locked;$('#summit-wrong').disabled=busy||demo||locked
    $('#summit-demo').disabled=entering||busy||demo||finished||state.some(t=>t.score!==0)
    $('#summit-reset').disabled=entering||busy||demo
    $('#summit-motion').textContent=moving?'减少动态效果':'开启完整动效'
    $('#summit-motion').setAttribute('aria-pressed',String(moving))
    views.forEach(v=>v.classList.toggle('still',!moving))
    curtains.forEach(curtain=>curtain.classList.toggle('still',!moving))
    renderedStages.forEach(stage=>stage.setPlaying(moving&&!finished))
    document.querySelectorAll('.question-controls button,.question-controls select').forEach(e=>e.disabled=entering||finished||busy||demo)
  }
  async function score(no,delta){
    if(entering||busy||finished||disposed||(!controlled&&winners.includes(no)))return
    busy=true;controls()
    const team=state.find(t=>t.no===no),from=team.score
    team.score=Math.max(0,from+delta)
    standings()
    playSound(delta>0?'score':'deduct');answerFeedback(team.name,delta>0,team.score-from)
    views.forEach(v=>{const row=v.querySelector(`[data-team="${no}"]`);row.classList.toggle('is-scoring',moving&&team.score!==from);row.classList.toggle('is-deducting',delta<0);row.querySelector('.score-delta').textContent=team.score===from?'':`${team.score>from?'+':''}${team.score-from}`})
    const start=performance.now(),duration=moving?(delta>0?550:500):0
    await new Promise(resolve=>{
      function frame(now){
        if(disposed){resolve();return}
        const p=duration?Math.min(1,(now-start)/duration):1,e=p*p*p*(p*(p*6-15)+10),value=from+(team.score-from)*e
        views.forEach(v=>{const row=v.querySelector(`[data-team="${no}"]`);row.querySelector('.summit-score').textContent=Math.round(value);progress(row,value)})
        if(p<1)requestAnimationFrame(frame);else resolve()
      }requestAnimationFrame(frame)
    })
    if(disposed)return
    views.forEach(v=>v.querySelector(`[data-team="${no}"]`).classList.remove('is-scoring','is-deducting'))
    if(team.score>=target){if(!winners.includes(no))winners.push(no);views.forEach(v=>v.querySelector(`[data-team="${no}"]`).classList.add('summit-qualified'))}
    standings()
    const remaining=state.filter(t=>!winners.includes(t.no)),distinct=new Set(remaining.map(t=>t.score)).size===remaining.length
    // 联机展示由服务端决定终赛；原计分缓动、粒子和收光演出保留。
    if(!controlled&&(winners.length>=2||(winners.length===1&&team.score>=target&&distinct)))finish()
    else status(!controlled&&winners.length?'首队已达线，其余队伍有同分，继续答题；第二队达线即结束。':`${team.name}：${team.score} 分`)
    busy=false;controls()
  }
  function finish(){
    finished=true
    root.dataset.summitPhase='holding'
    beginAwards()
  }
  function beginAwards(){
    if(disposed||!finished||['dimming','awards'].includes(root.dataset.summitPhase))return
    clearTimeout(awardTimer);confirmAwards.hidden=true;root.dataset.summitPhase='dimming'
    status('比赛结束 · 1、3 号屏收光，准备颁奖')
    playSound('transition')
    if(moving)awardTimer=setTimeout(showAwards,800);else showAwards()
  }
  function showAwards(){
    if(disposed||!finished||root.dataset.summitPhase==='awards')return
    clearTimeout(awardTimer);confirmAwards.hidden=true;root.dataset.summitPhase='awards'
    const remaining=state.filter(t=>!winners.includes(t.no)).sort((a,b)=>b.score-a.score||(b.tiebreakScore||0)-(a.tiebreakScore||0)||a.no-b.no)
    const awardTeams=confirmedAwards??[...winners.map(no=>state.find(t=>t.no===no)),...remaining]
    film=mountCinematicAwards(wall,awardTeams,moving,preparedFilm,thirdPrize)
    playSound('award')
    views.forEach(v=>{
      v.classList.add('summit-finished');v.querySelector('h2').textContent='最终成绩'
      awardTeams.map(team=>team.no).forEach((no,index)=>{
        const row=v.querySelector(`[data-team="${no}"]`),first=index<2
        row.style.setProperty('--x',`${first?335+index*350:185+(index-2)*320}px`);row.style.setProperty('--y',first?'330px':'785px')
        row.classList.toggle('summit-winner',first);row.dataset.award=first?'gold':'silver'
      })
    })
    status(thirdPrize.length?'比赛结束，团体一、二、三等奖已确认。':'比赛结束：两队荣获团体一等奖，其余三队荣获团体二等奖。')
  }
  $('#summit-team').addEventListener('change',controls)
  $('#summit-value').addEventListener('change',()=>{nextQuestion(Number($('#summit-value').value));$('#question-value').value=$('#summit-value').value})
  $('#summit-correct').addEventListener('click',()=>score(Number($('#summit-team').value),Number($('#summit-value').value)))
  $('#summit-wrong').addEventListener('click',()=>score(Number($('#summit-team').value),-Number($('#summit-value').value)))
  $('#summit-demo').addEventListener('click',async()=>{
    demo=true;controls()
    for(let round=0;round<5;round++)for(let index=0;index<5;index++){
      if(disposed)return
      if(round<5-index||index<2)await score(state[index].no,30)
    }
    demo=false;controls()
  })
  $('#summit-motion').addEventListener('click',()=>{moving=!moving;if(!moving){film?.still();if(entering){cancelEntry();entering=false}}else film?.resume();controls()})
  function cleanup(){disposed=true;clearTimeout(awardTimer);stopSounds();cancelEntry();film?.dispose();preparedFilm.pause();preparedFilm.removeAttribute('src');preparedFilm.load();renderedStages.forEach(stage=>stage.dispose());curtains.forEach(curtain=>curtain.remove());views.forEach(v=>v.remove());note.remove();delete root.dataset.round;delete root.dataset.summitPhase;if(oldHidden===null)question.removeAttribute('aria-hidden');else question.setAttribute('aria-hidden',oldHidden)}
  $('#summit-reset').addEventListener('click',()=>{cleanup();enterSummit(teams,!moving,onReturn,true)})
  $('#summit-return').addEventListener('click',()=>{cleanup();onReturn();$('#enter-summit').focus()})
  standings();controls()
  if(entering){status('晋级阵容入场 · 本轮积分归零');cancelEntry=flyFinalists(wall,sources,()=>{if(disposed)return;entering=false;controls();status('准备就绪')})}
  else for(const view of views)if(moving)for(const child of view.querySelectorAll(':scope>header,:scope>.summit-trophy,:scope>.summit-particles,:scope>.summit-runners'))child.animate([{opacity:0,transform:'translateY(35px)'},{opacity:1,transform:'translateY(0)'}],{duration:1100,easing:'cubic-bezier(.22,1,.36,1)'})
  if(!controlled)$('#summit-team').focus()
  // 快照按序进入原 score 动画；等待晋级飞入完成，防止快速操作丢掉服务器已确认的分数。
  return {dispose:cleanup,async prepareAwards(){
    // 不修改原颁奖时间轴；影片达到可播放状态后再挂载，避免慢网触发原版静态回退。
    if(preparedFilm.readyState>=3)return
    await new Promise((resolve,reject)=>{
      const finish=error=>{clearTimeout(timer);preparedFilm.removeEventListener('canplay',ready);preparedFilm.removeEventListener('error',failed);error?reject(error):resolve()}
      const ready=()=>finish(),failed=()=>finish(new Error('颁奖影片加载失败'))
      const timer=setTimeout(()=>finish(new Error('颁奖影片加载超时，请检查网络后刷新')),45000)
      preparedFilm.addEventListener('canplay',ready,{once:true});preparedFilm.addEventListener('error',failed,{once:true})
    })
  },async syncSnapshot(snapshot,animate=true){
    while(entering&&!disposed)await new Promise(resolve=>setTimeout(resolve,30));
    if(disposed)return;
    if(snapshot.phase==='AWARDS' && (snapshot.awards || snapshot.rulesVersion===2)){
      const awards=snapshot.awards;
      const teamByNo=no=>snapshot.teams.find(team=>team.no===no);
      confirmedAwards=awards?[...awards.firstPrize,...awards.secondPrize].map(teamByNo):null;
      thirdPrize=awards?awards.thirdPrize.map(teamByNo):snapshot.teams.filter(team=>!snapshot.finalists.includes(team.no))
        .sort((a,b)=>b.round2Score-a.round2Score||a.no-b.no);
      thirdPrize.forEach(team=>wall.querySelectorAll(`.film-third-list [data-team="${team.no}"]`).forEach(name=>name.textContent=team.name));
    }
    for(const team of state){
      const next=snapshot.teams.find(t=>t.no===team.no);if(!next)continue;
      team.name=next.name;
      // 加赛只裁定同分名次，不混入常规积分，也不改变原版颁奖演出。
      team.tiebreakScore=snapshot.tiebreakScores?.[team.no]||0;
      views.forEach(v=>v.querySelector(`[data-team="${team.no}"] strong`).textContent=next.name);
      wall.querySelectorAll(`.film-team[data-team="${team.no}"] strong`).forEach(name=>name.textContent=next.name);
      if(animate&&team.score!==next.round3Score)await score(team.no,next.round3Score-team.score);
      else{team.score=next.round3Score;views.forEach(v=>{const row=v.querySelector(`[data-team="${team.no}"]`);row.querySelector('.summit-score').textContent=team.score;progress(row,team.score)})}
      if(disposed)return;
    }
    winners.splice(0,winners.length,...snapshot.finishers);
    views.forEach(v=>state.forEach(t=>v.querySelector(`[data-team="${t.no}"]`).classList.toggle('summit-qualified',winners.includes(t.no))));
    standings();if(snapshot.phase==='AWARDS'&&!finished)finish();controls();
  }}
}
