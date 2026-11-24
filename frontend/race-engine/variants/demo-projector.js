import { CinematicOpening } from "./opening-v6.js";
import { FinaleSequence } from "./finale-sequence.js";

const load = path => new Promise((resolve,reject)=>{
  const image = new Image();
  image.onload = ()=>resolve(image);
  image.onerror = ()=>reject(new Error("彩排素材无法读取"));
  image.src = "./"+path;
});

/** 播放端只渲染已授权页面传来的示例快照。计分与转场决定来自控制台，两侧不各自推演。 */
export async function mountDemoProjector(variant,screen) {
  const root=document.getElementById("root");
  root.innerHTML='<main class="studio film-studio embedded"><div class="workspace"><section class="preview-area"><figure class="stage stage-left"><canvas width="1280" height="1152"></canvas></figure><figure class="stage stage-right"><canvas width="1280" height="1152"></canvas></figure></section></div></main>';
  const output=root.querySelector(".preview-area");
  output.dataset.screen=["left","right"].includes(screen)?screen:"both";
  const [canvas,mirror]=root.querySelectorAll("canvas");
  const ctx=mirror.getContext("2d");
  const present=()=>{
    if(screen==="left")return;
    ctx.clearRect(0,0,1280,1152);
    ctx.drawImage(canvas,0,0);
  };
  const files=["fuxiaochuang-actions-v9.png","title-v7.png","title-summit-v12.png","fuxiaochuang-flags-v12.png",
    "trophy-summit-v17.png","fuxiaochuang-expressions-v16.png","system-awards/finale-loop.png","fuxiaochuang.png"];
  const [host,title,summitTitle,flags,trophy,expressions,awardsPoster,originalHost]=await Promise.all(files.map(load));
  const opening=new CinematicOpening(canvas,{host,title,present},()=>{},()=>{});
  const assets={host,summitTitle,flags,trophy,expressions,awardsPoster,originalHost,demo:true};
  const reportScene=({mode})=>{output.dataset.scene=mode;};
  let finale=new FinaleSequence(opening,assets,reportScene);
  let mountainLoaded=false,last,pending,rendering=false;
  const report=(type,revision)=>parent.postMessage({type,revision},location.origin);
  const stages={ROUND2:"第二环节",QUALIFIED:"五强晋级",ROUND3:"第三环节",AWARDS:"颁奖"};

  async function mountainCeremony(){
    const module=new URL("../../assets/race-mountain-20261110/summit-awards-local.js",location.href);
    return (await import(/* @vite-ignore */ module.href)).SummitAwardStage;
  }
  async function loadMountain(){
    const path=new URL("../../"+__RACE_MOUNTAIN_PROJECTION__,location.href);
    const {MountainStage,loadTianduTerrain}=await import(/* @vite-ignore */ path.href);
    const [Ceremony,terrain]=await Promise.all([mountainCeremony(),loadTianduTerrain()]);
    assets.Ceremony=Ceremony;
    finale.dispose();
    finale=new FinaleSequence(opening,{...assets,MountainStage,terrain},reportScene);
    mountainLoaded=true;
  }

  function render(snapshot){
    const {demo,still,revision,resume}=snapshot;
    const {phase,teams,finalists,awards}=demo;
    const phaseChanged=last?.demo.phase!==phase;
    const animate=!still&&!!last&&last.resume===resume&&revision===last.revision+1;
    const finalTeams=finalists.map((no,index)=>{
      const team=teams.find(item=>item.no===no);
      return {id:no-1,index,name:team.name,score:team.round3Score,previous:team.round2Score};
    });
    if(phase==="ROUND2"){
      finale.stop();
      opening.syncDemoScores(teams,animate&&!phaseChanged);
      output.dataset.scene="round2";
    }else if(phase==="QUALIFIED"){
      opening.syncDemoScores(teams,false);
      finale.show("qualification",!animate);
    }else{
      if(phaseChanged){
        opening.syncDemoScores(teams,false);
        finale.show(phase==="ROUND3"&&animate?"transition":"round3",!animate);
      }
      finale.syncDemoProgress(finalTeams,animate&&!phaseChanged&&phase==="ROUND3");
      if(phase==="AWARDS"&&phaseChanged){
        const ordered=Object.fromEntries(Object.entries(awards).map(([kind,numbers])=>
          [kind,numbers.map(no=>teams.find(item=>item.no===no))]));
        finale.showDemoAwards(ordered,animate);
      }
    }
    const scores=phase==="ROUND3"||phase==="AWARDS"?finalTeams:
      opening.art.teams.filter(team=>phase!=="QUALIFIED"||finalists.includes(team.id+1));
    const description=[stages[phase],...scores.map(team=>`${team.name} · ${team.score} 分`)].join("，");
    [canvas,mirror].forEach(element=>element.setAttribute("aria-label",description));
  }

  async function drain(){
    if(rendering)return;
    rendering=true;
    try{
      while(pending){
        const snapshot=pending;pending=null;
        if(snapshot.revision<(last?.revision??-1))continue;
        if(variant==="tiandu"&&!mountainLoaded&&snapshot.demo.phase==="ROUND3"){
          await loadMountain();
          if(pending)continue;
        }else if(variant==="tiandu"&&!assets.Ceremony&&snapshot.demo.phase==="AWARDS"){
          // 直接切到颁奖也保留山体版的颁奖画面，只加载该部分。
          const Ceremony=await mountainCeremony();
          assets.Ceremony=Ceremony;
          finale.ceremony.dispose();
          finale.ceremony=new Ceremony(assets);
          if(pending)continue;
        }
        if(!last||JSON.stringify(last.demo)!==JSON.stringify(snapshot.demo))render(snapshot);
        last=snapshot;
        report("race:projection-applied",snapshot.revision);
      }
    }catch(cause){
      console.error(cause);
      report("race:projection-error");
    }finally{rendering=false;}
  }
  function receive(event){
    if(event.origin!==location.origin||event.source!==parent||event.data?.type!=="race:demo-snapshot")return;
    pending=event.data.snapshot;
    void drain();
  }
  window.addEventListener("message",receive);
  window.addEventListener("pagehide",()=>{
    window.removeEventListener("message",receive);
    finale.dispose();opening.dispose();
  },{once:true});
  report("race:projection-ready");
}
