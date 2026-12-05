import { CinematicOpening } from "./opening-v6.js";
import { FinaleSequence } from "./finale-sequence.js";
import { resolveSummitAwards } from "./summit-rules.js";

const load = path => new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(new Error("台阶舞台素材无法读取"));
  image.src="./"+path;
});

const stages={
  ROUND2:"第二环节",ROUND2_TIEBREAK:"晋级加赛",QUALIFIED:"五强晋级",ROUND3:"第三环节",
  ROUND3_TIEBREAK:"决赛加赛",FINAL_REVIEW:"结果复核",AWARDS:"颁奖",
};
const scene=phase=>phase==="ROUND2_TIEBREAK"?"ROUND2":
  ["ROUND3_TIEBREAK","FINAL_REVIEW"].includes(phase)?"ROUND3":phase;

/** 按控制台快照驱动台阶正式播放与彩排。双屏各用自己的背景和坐标，共享队伍、成绩与阶段。 */
export async function mountDemoProjector(screen) {
  const root=document.getElementById("root");
  root.innerHTML='<main class="studio film-studio embedded"><div class="workspace"><section class="preview-area"><figure class="stage stage-left"><canvas width="1280" height="1152"></canvas></figure><figure class="stage stage-right"><canvas width="1280" height="1152"></canvas></figure></section></div></main>';
  const output=root.querySelector(".preview-area");
  output.dataset.screen=["left","right"].includes(screen)?screen:"both";
  const files=["fuxiaochuang-actions-v9.png","title-v7.png","title-summit-v12.png","fuxiaochuang-flags-v12.png",
    "trophy-summit-v17.png","fuxiaochuang-expressions-v16.png","system-awards/finale-loop.png","fuxiaochuang.png"];
  const [host,title,summitTitle,flags,trophy,expressions,awardsPoster,originalHost]=await Promise.all(files.map(load));
  const assets={host,summitTitle,flags,trophy,expressions,awardsPoster,originalHost,demo:true};
  const sides=output.dataset.screen==="both"?["left","right"]:[output.dataset.screen];
  const players=sides.map(side=>{
    const canvas=output.querySelector(`.stage-${side} canvas`);
    const note=document.createElement("div");
    note.className="race-phase-note";
    note.hidden=true;
    canvas.parentElement.append(note);
    const opening=new CinematicOpening(canvas,{host,title,present:()=>{}},()=>{},()=>{});
    const finale=new FinaleSequence(opening,assets,({mode})=>{output.dataset.scene=mode;});
    return {side,canvas,note,opening,finale};
  });
  let last;
  const report=(type,data={})=>parent.postMessage({type,...data},location.origin);

  function render(player,snapshot){
    const {side,canvas,note,opening,finale}=player;
    const state=snapshot.demo, phase=scene(state.phase), previous=last?.demo;
    const phaseChanged=scene(previous?.phase)!==phase;
    const restart=last?.resume!==snapshot.resume;
    const reduce=state.reducedMotion||matchMedia("(prefers-reduced-motion: reduce)").matches;
    const animate=!snapshot.still&&!reduce&&!!last&&!restart&&snapshot.revision===last.revision+1;
    finale.reduced=reduce;
    const background=snapshot.backgrounds?.[side];
    // URL 来自受信父页的已授权背景。仅按 URL 数据写入样式，避免把字符串解释为标记。
    canvas.parentElement.style.backgroundImage=background?`url(${JSON.stringify(new URL(background,location.href).href)})`:"";
    canvas.raceBounds={};
    opening.setLayout(snapshot.layouts?.[side]||{});
    const teams=state.teams.map(team=>({...team,tiebreak:state.tiebreakScores?.[team.no]??0}));
    const finalTeams=state.finalists.flatMap((no,index)=>{
      const team=teams.find(item=>item.no===no);
      return team?[{id:no-1,index,name:team.name,score:team.round3Score,previous:team.round2Score}]:[];
    });

    let awards;
    if(phase==="ROUND2"){
      finale.stop();
      opening.syncDemoScores(teams,animate&&!phaseChanged);
      output.dataset.scene="round2";
    }else if(phase==="QUALIFIED"){
      opening.syncDemoScores(teams,false,state.finalists);
      finale.show("qualification",!animate);
    }else{
      if(phaseChanged||restart||finale.mode==="qualification"){
        opening.syncDemoScores(teams,false,state.finalists);
        finale.show(phase==="ROUND3"&&animate?"transition":"round3",!animate);
      }
      finale.syncDemoProgress(finalTeams,animate&&!phaseChanged&&phase==="ROUND3");
      if(phase==="AWARDS"){
        awards=state.awards?Object.fromEntries(Object.entries(state.awards).map(([kind,numbers])=>
          [kind,numbers.flatMap(no=>teams.find(item=>item.no===no)??[])])):
          resolveSummitAwards(finalTeams,(state.finishers||[]).map(no=>finalTeams.findIndex(team=>team.id===no-1)).filter(index=>index>=0));
        if(phaseChanged||restart) finale.showDemoAwards(awards,!snapshot.still&&!reduce);
        else {finale.awards=awards;finale.render();}
      }
    }
    const scores=phase==="ROUND3"||phase==="AWARDS"?finalTeams:
      opening.art.teams.filter(team=>phase!=="QUALIFIED"||state.finalists.includes(team.id+1));
    const prizes=[["firstPrize","团体一等奖"],["secondPrize","团体二等奖"],["thirdPrize","团体三等奖"]];
    const awardsLabels=prizes.flatMap(([key,label])=>awards?.[key]?.length?[`${label}：${awards[key].map(team=>team.name).join("、")}`]:[]);
    canvas.setAttribute("aria-label",[stages[state.phase],...scores.map(team=>`${team.name} · ${team.score} 分`),...awardsLabels].join("，"));
    // 加赛和复核仍显示裁判推进状态，台阶及常规成绩保持原位。
    const tiebreak=[ "ROUND2_TIEBREAK","ROUND3_TIEBREAK" ].includes(state.phase);
    const tiebreakScores=teams.filter(team=>state.tiebreakTeams?.includes(team.no)).map(team=>`${team.name} ${team.tiebreak} 分`);
    note.textContent=tiebreak?[stages[state.phase],...tiebreakScores].join(" · "):state.phase==="FINAL_REVIEW"?
      (state.tiebreakTeams?.length?"等待开始决赛加时":"等待最终结果确认"):"";
    note.hidden=!note.textContent;
    if(snapshot.editing) report("race:element-bounds",{screen:side,elements:canvas.raceBounds});
  }

  function receive(event){
    if(event.origin!==location.origin||event.source!==parent||event.data?.type!=="race:demo-snapshot")return;
    const snapshot=event.data.snapshot;
    if(snapshot.revision<(last?.revision??-1))return;
    try{
      // 续放、校准和背景变更都能重绘；相同快照只回执版本号，不打断正在播放的动画。
      const content=JSON.stringify([snapshot.demo,snapshot.layouts,snapshot.backgrounds,snapshot.resume,snapshot.still,snapshot.editing]);
      if(content!==last?.content) players.forEach(player=>render(player,snapshot));
      last={...snapshot,content};
      report("race:projection-applied",{revision:snapshot.revision});
    }catch(cause){
      console.error(cause);
      report("race:projection-error");
    }
  }
  window.addEventListener("message",receive);
  window.addEventListener("pagehide",()=>{
    window.removeEventListener("message",receive);
    players.forEach(({finale,opening})=>{finale.dispose();opening.dispose();});
  },{once:true});
  report("race:projection-ready");
}
