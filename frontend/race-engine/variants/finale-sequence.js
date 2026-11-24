import { W,H,TOP,ROW,ease,clamp } from './board-art.js';
import { FilmTitle,curve } from './film-composite.js';
import { SummitStage,pedestalX,PEDESTAL_SHIFT_Y } from './summit-stage.js';
import { boundedScore,summitLevel,resolveSummitAwards } from './summit-rules.js';
import { SystemAwards } from './system-awards.js';
import { renderRoundTitles } from './transition-effects.js';

const mix=(a,b,p)=>a+(b-a)*p;
const DURATION={qualification:4.8,transition:6.6,round3:0,award:9.2};

/** 晋级揭晓停留待导播切换；进入第三关时只携带队伍身份，本轮成绩独立清零，不改第二关数据。 */
export class FinaleSequence {
  constructor(opening,assets,notify){
    // 台阶沿用原舞台，只有天都峰版本建立 WebGL 上下文；两版沿用同一晋级、计分和颁奖流程。
    const Stage=assets.MountainStage||SummitStage;
    this.opening=opening;this.c=opening.c;this.notify=notify;this.title=new FilmTitle(assets.summitTitle);this.stage=new Stage(assets.flags,assets.trophy);this.mode='round2';this.teams=[];this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.stage.setExpressions(assets.expressions,assets.terrain,assets.host);this.ceremony=new (assets.Ceremony||SystemAwards)(assets);
    this.demo=assets.demo===true;
    this.qualificationPlate=Object.assign(document.createElement('canvas'),{width:W,height:H});

    this.awardPlate=Object.assign(document.createElement('canvas'),{width:W,height:H});this.finishers=[];this.awards=null;this.awardAt=0;this.firstSummitAt=0;
  }
  prepare(){
    this.teams=[...this.opening.art.teams].sort((a,b)=>a.to-b.to).slice(0,5).map((team,index)=>({id:team.id,name:team.name,previous:team.score,score:0,index}));

  }
  show(mode,settled=false){
    this.opening.seek(12);this.stop();
    this.finishers=[];this.awards=null;this.awardAt=0;this.firstSummitAt=0;
    if(mode==='qualification'||!this.teams.length)this.prepare();
    if(mode!=='qualification')this.teams.forEach(team=>team.score=0);
    this.stage.reset?.();
    if(mode==='transition'){const c=this.qualificationPlate.getContext('2d');c.clearRect(0,0,W,H);this.qualification(c,DURATION.qualification,false);}
    // 导播主动切换或打开转场直达页时按指令播放。直接打开第三关则停在可计分的舞台。
    this.mode=mode;this.event=null;this.playing=!settled&&mode!=='round3';this.time=this.playing?0:DURATION[mode];this.started=performance.now()-this.time*1000;this.lastReport=0;this.tick();
  }
  stop(){cancelAnimationFrame(this.raf);this.raf=null;this.ceremony.stop();this.playing=false;this.event=null;}
  report(){
    this.notify({mode:this.mode,time:this.time,duration:DURATION[this.mode]||0,playing:this.playing,busy:!!this.event||(this.mode==='transition'||this.mode==='award')&&this.playing,finishers:[...this.finishers],awaitingSecond:this.finishers.length===1&&!this.awards,awards:this.awards,teams:this.teams.map(team=>({name:team.name,score:team.score,level:summitLevel(team.score)}))});
  }
  seek(time){this.playing=false;this.time=clamp(time/DURATION[this.mode])*DURATION[this.mode];this.render();this.report();}
  toggle(){this.playing=!this.playing;if(this.playing){if(this.time>=DURATION[this.mode])this.time=0;this.started=performance.now()-this.time*1000;}this.report();}
  tick=()=>{
    const now=performance.now();
    if(this.playing){this.time=Math.min(DURATION[this.mode],(now-this.started)/1000);if(this.time>=DURATION[this.mode]){this.playing=false;if(this.mode==='transition'){this.mode='round3';this.time=0;}}}
    if(this.event&&(now-this.event.at)/1000>=this.event.duration)this.event=null;
    if(this.mode==='round3'&&this.awards&&!this.event&&now>=this.awardAt)this.beginAward(now);
    // 静止彩排画面无需持续读回 WebGL；加减分和转场时重新驱动对应帧。
    const active=!this.demo||this.playing||this.event||this.stage.isSummitBusy?.(now);
    this.render();
    if(!active||now-this.lastReport>100){this.report();this.lastReport=now;}
    this.raf=active?requestAnimationFrame(this.tick):null;
  };
  setScore(index,value){
    if(this.mode!=='round3'||this.event||this.awards||this.finishers.includes(index)||!Number.isFinite(value))return;
    const team=this.teams[index],next=boundedScore(value);if(next===team.score)return;
    // 操作者点击计分时总分、路线和角色使用同一段短动画，避免现场操作需要等长镜头。
    this.animateScore(index,team.score,next);
    const {at:now,duration}=this.event;
    team.score=next;
    // 已登顶队伍保持百分，其他队伍可继续计分；首次同分分支一旦进入，就必须等第二队登顶。
    if(next===100){
      const first=this.finishers.length===0;
      if(first)this.firstSummitAt=now+(duration-.1)*1000;
      this.finishers.push(index);this.awards=resolveSummitAwards(this.teams,this.finishers);
      if(this.awards)this.awardAt=now+duration*1000+(first?1100:260);
    }
    this.report();
  }
  animateScore(index,old,next){
    const fromLevel=summitLevel(old),toLevel=summitLevel(next);
    const duration=this.stage.world?1.02+Math.min(.85,Math.abs(next-old)*.012):1.6+Math.abs(toLevel-fromLevel)*.28;
    this.event={index,old,new:next,fromLevel,toLevel,at:performance.now(),duration};
  }
  /** 彩排比分已由控制台计算，渲染器只播放和重现它，满分也不自行跳转颁奖。 */
  syncDemoProgress(teams,animate){
    const old=new Map(this.teams.map(team=>[team.id,team.score]));
    this.teams=teams;
    const changed=teams.filter(team=>old.get(team.id)!==team.score);
    if(animate&&this.mode==='round3'&&changed.length===1&&old.has(changed[0].id)){
      const team=changed[0];
      this.animateScore(team.index,old.get(team.id),team.score);
      if(team.score===100)this.stage.queueSummit?.(team.index,this.event.at+this.event.duration*1000,this.reduced);
    }else if(changed.length){
      this.event=null;
    }
    if(teams.some(team=>team.score===100))this.firstSummitAt||=performance.now()-800;
    else this.firstSummitAt=0;
    this.render();
    this.report();
    if(this.event&&!this.raf)this.raf=requestAnimationFrame(this.tick);
  }
  showDemoAwards(awards,animate){
    this.awards=awards;
    this.beginAward(performance.now());
    if(!animate){this.playing=false;this.time=DURATION.award;this.render();this.report();}
    else if(!this.raf)this.raf=requestAnimationFrame(this.tick);
  }
  reset(){if(this.event)return;this.finishers=[];this.awards=null;this.awardAt=0;this.firstSummitAt=0;this.stage.reset?.();this.teams.forEach(team=>team.score=0);this.report();}
  /** 演示预设仅用于评审五路进度，不产生100分登顶事件，也不改第二关成绩。 */
  mountainDemo(){if(this.event)return;this.reset();this.teams.forEach((team,index)=>team.score=[20,40,60,80,90][index]);this.stage.world.focus(2,.6);this.report();}
  beginAward(now){
    this.render();const c=this.awardPlate.getContext('2d');c.clearRect(0,0,W,H);c.drawImage(this.opening.canvas,0,0);
    this.mode='award';this.time=this.reduced?DURATION.award:0;this.started=now;this.playing=!this.reduced;this.report();
  }
  replayAward(){this.time=this.reduced?DURATION.award:0;this.started=performance.now();this.playing=!this.reduced;this.report();}
  render(){
    const c=this.c,t=this.time,ambient=this.reduced?0:performance.now()/1000;c.clearRect(0,0,W,H);
    this.opening.field.render(c,ambient);if(this.mode==='qualification')this.opening.art.header(c,16);
    if(this.mode==='award'){
      const p=ease((t-.35)/1.15);if(p<1){c.save();c.globalAlpha=1-p;c.drawImage(this.awardPlate,0,0);c.restore();}
      this.ceremony.render(c,t,this.awards,this.playing,this.reduced);
    }
    else if(this.mode==='qualification')this.qualification(c,t);
    else{
      const moving=this.mode==='transition',p=moving?curve((t-.5)/4.4,.45,0,.2,1):1;
      if(moving){c.save();c.globalAlpha=1-ease((t-.35)/1.4);c.drawImage(this.qualificationPlate,0,0);c.restore();}
      // 峰顶平时只留标记，第一队真正到达后才亮奖杯，然后沿用原颁奖规则。
      const trophyReveal=this.stage.world?(this.firstSummitAt?clamp((performance.now()-this.firstSummitAt)/800):0):(moving?clamp((t-5.15)/1.1):1);
      this.stage.render(c,ambient,this.teams,this.event,{reveal:moving?clamp((t-1.2)/3):1,arrival:moving?clamp((t-1)/2.8):1,beamTime:moving?t-3.35:-1,textAlpha:moving?ease((t-4.6)/.65):1,peopleAlpha:moving?ease((t-4)/.95):1,trophyReveal});
      if(moving)this.movingNames(c,p,ease((t-.35)/.5)*(1-ease((t-4.7)/.65)));
      renderRoundTitles(c,t,this.opening.title,this.title,moving);
    }
    this.opening.present();
  }
  /** 锁榜停顿、后五退场、前五整体舒展、逐队扫光四拍衔接；复用榜框与标题栏，避免画面跳切。 */
  qualification(c,t,showTitle=true){
    const spread=curve((t-1.2)/1.65,.22,.7,.3,1),oldOut=ease((t-.5)/.5),newHeading=ease((t-1)/.65),art=this.opening.art;
    art.panel(c,16,false);
    if(showTitle)this.opening.title.draw(c,this.opening.title.pose(12),1);
    c.save();c.globalAlpha=1-oldOut;c.translate(640,267-oldOut*18);c.transform(1,0,-.12,1,0,0);c.textAlign='center';c.textBaseline='middle';c.filter=`blur(${oldOut*3}px)`;c.font='900 43px "Microsoft YaHei",sans-serif';c.fillStyle='#e5faff';c.fillText('实时排名',0,0);c.restore();
    c.save();c.globalAlpha=newHeading;c.translate(640,267+(1-newHeading)*18);c.transform(1,0,-.12,1,0,0);c.textAlign='center';c.textBaseline='middle';c.fillStyle=art.gradient(c,0,-25,0,25,[[0,'#fffef1'],[1,'#ffdf9d']]);c.shadowColor='#ffc85d';c.shadowBlur=10*newHeading;c.filter=`blur(${(1-newHeading)*3}px)`;c.font='900 52px "Microsoft YaHei",sans-serif';c.fillText('五强晋级',0,0);c.restore();
    c.save();c.beginPath();c.rect(85,306,1110,779);c.clip();
    const ordered=[...art.teams].sort((a,b)=>a.to-b.to);
    ordered.forEach((team,index)=>{
      if(index>=5){const fade=1-ease((t-.42-(index-5)*.045)/.6);if(fade>0){c.save();c.filter=`blur(${(1-fade)*4}px)`;art.lane(c,team,TOP+index*ROW+(1-fade)*20,{alpha:fade});c.restore();}return;}
      art.lane(c,team,mix(TOP+index*ROW,370+index*138,spread),{qualified:spread,reveal:clamp((t-2.45-index*.14)/.65)});
    });c.restore();
    // 一道沿原标题栏接缝展开的柔光连接揭晓节奏，保留蓝场，不以全屏闪白遮挡名单。
    const pulse=Math.sin(Math.PI*clamp((t-1)/1.6)),reach=510*ease((t-1)/.75);c.save();c.globalAlpha=pulse*.7;c.strokeStyle=art.gradient(c,130,0,1150,0,[[0,'#ffdf9d00'],[.2,'#ffe5ad'],[.5,'#edfcff'],[.8,'#ffe5ad'],[1,'#ffdf9d00']]);c.lineWidth=2;c.shadowColor='#ffcf70';c.shadowBlur=12;c.beginPath();c.moveTo(640-reach,305);c.lineTo(640+reach,305);c.stroke();c.restore();
    this.opening.host.drawPose(c,2,1100,205,136,Math.sin(t*2)*.015,1);
  }  /** 队名是两关之间的视觉锚点：横条沿弧线落到底座，成绩提前淡出，新场景统一点亮零分。 */
  movingNames(c,p,alpha){
    this.teams.forEach((team,index)=>{
      const q=clamp((p-index*.025)/(1-index*.025)),compact=ease(q/.3),horizontal=curve((q-.18)/.5,.4,0,.2,1),vertical=curve((q-.35)/.65,.5,0,.2,1),x=mix(640,pedestalX(index),horizontal),textX=x-(408-Math.min(640,team.name.length*38)/2)*(1-compact),y=mix(405+index*138,1012+PEDESTAL_SHIFT_Y,vertical)-Math.sin(vertical*Math.PI)*85,w=mix(1044,208,compact),h=mix(88,36,compact);
      c.save();c.globalAlpha=alpha;c.save();c.globalAlpha*=1-compact;c.fillStyle=this.opening.art.gradient(c,x-w/2,y,x+w/2,y,[[0,'#183755f5'],[1,'#0c2748ed']]);c.strokeStyle='#dcbf7970';c.lineWidth=1;c.beginPath();c.roundRect(x-w/2,y-h/2,w,h,8);c.fill();c.stroke();c.restore();
      c.save();c.globalAlpha*=compact;this.stage.nameLine(c,index,x,y-6);c.restore();
      c.textAlign='center';c.fillStyle='#f0faff';c.font=`700 ${mix(38,25,compact)}px "Microsoft YaHei",sans-serif`;c.fillText(team.name,textX,y+mix(11,6,compact),mix(640,208,compact));c.restore();
    });
  }
  dispose(){this.stop();this.stage.dispose?.();this.ceremony.dispose();}
}
