import { OpeningSound } from './opening-sound.js';
import { FilmField,FilmTitle,curve } from './film-composite.js';
import { MascotHost } from './mascot-host.js';
import { BoardArt,W,H,X,PY,PW,PH,CY,ease,clamp,SCORE_TIMING } from './board-art.js';
import { FILM } from './motion-timing.js';
import { placeElement } from './element-layout.js';

export const OPENING_LENGTH=FILM.length;
export const CHAPTERS=[
  {time:1.65,title:'光流显字 · 金属定场',range:'00—03'},
  {time:3.8,title:'标题归位 · 福小窗登场',range:'03—04'},
  {time:4.9,title:'福小窗揭幕 · 空榜展开',range:'04—06'},
  {time:7.1,title:'队伍与分数入场',range:'06—09'},
  {time:11.5,title:'完整榜单',range:'09—12'},
];
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});

/** 合成式片头预览：独立字标素材、环境柔光和榜框遮罩共用时间轴，不把预览冒充 AE 渲染。 */
export class CinematicOpening {
  constructor(element,assets,notify,onRecording){
    this.canvas=element;this.c=element.getContext('2d');this.notify=notify;this.onRecording=onRecording;
    this.art=new BoardArt();this.title=new FilmTitle(assets.title);this.host=new MascotHost(assets.host);this.field=new FilmField();this.present=assets.present;this.sound=new OpeningSound();this.sound.setEnabled(false);
    this.plate=canvas(W,H);this.art.panel(this.plate.getContext('2d'),16);this.wings=canvas(W,H);this.art.header(this.wings.getContext('2d'),16);this.reveal=canvas(W,H);this.matte=canvas(W,H);
    this.time=0;this.playing=false;this.recording=false;this.loop=true;this.render();this.report();
  }
  chapter(){return this.time<FILM.land?0:this.time<FILM.open?1:this.time<FILM.teams?2:this.time<FILM.full?3:4;}
  report(){this.notify({time:this.time,playing:this.playing,paused:!this.playing&&this.time>0&&this.time<OPENING_LENGTH,recording:this.recording,scoreBusy:!!this.scoreBusy,chapter:this.chapter(),message:this.time>=OPENING_LENGTH?'完整榜单 · 可体验计分变化':CHAPTERS[this.chapter()].title});}
  async play(restart=false){
    if(this.playing){if(!restart)return;this.pause();}
    cancelAnimationFrame(this.feedback);this.event=null;this.scoreBusy=false;
    clearTimeout(this.loopTimer);if(restart||this.time>=OPENING_LENGTH)this.time=0;
    if(this.sound.enabled)await this.sound.start(this.time).catch(()=>this.sound.setEnabled(false));
    if(this.disposed)return;this.playing=true;this.started=performance.now()-this.time*1000;this.tick();
  }
  pause(){if(this.recording)return;clearTimeout(this.loopTimer);cancelAnimationFrame(this.raf);this.playing=false;this.sound.stop();this.report();}
  seek(t){if(this.recording)return;this.pause();cancelAnimationFrame(this.feedback);this.event=null;this.scoreBusy=false;this.time=clamp(t/OPENING_LENGTH)*OPENING_LENGTH;this.render();this.report();}
  board(){this.seek(OPENING_LENGTH);}
  /** 榜框是缓存层，校准副标题时同步重绘缓存以保持与手柄对齐。 */
  setLayout(elements){
    this.canvas.raceElements=elements;
    this.plate.raceElements=elements;
    this.plate.raceBounds=this.canvas.raceBounds;
    const context=this.plate.getContext('2d');context.clearRect(0,0,W,H);this.art.panel(context,16);
  }
  tick=()=>{
    this.time=Math.min(OPENING_LENGTH,(performance.now()-this.started)/1000);this.render();
    if(performance.now()-(this.reported||0)>100){this.reported=performance.now();this.report();}
    if(this.time<OPENING_LENGTH&&this.playing)this.raf=requestAnimationFrame(this.tick);
    else{this.playing=false;const recording=this.recorder?.state==='recording';if(recording)this.recorder.stop();this.report();if(this.loop&&!recording&&!this.disposed)this.loopTimer=setTimeout(()=>void this.play(true),2000);}
  };
  render(){
    const c=this.c,t=this.time;c.clearRect(0,0,W,H);this.field.render(c,t);this.title.energy(c,t);
    if(t>3){c.save();c.globalAlpha=curve((t-3)/.7,.3,0,.2,1);c.drawImage(this.wings,0,0);c.restore();}
    if(t>=FILM.close)this.openBoard(t);
    if(t>=FILM.teams)this.art.rows(c,t+9-FILM.teams,this.event);
    c.save();placeElement(c,'stage-title',400,137,480,64);this.title.render(c,t);c.restore();
    this.host.render(c,t,this.event);
    this.present();
    // 完整榜单仅保留边缘小幅光流，观看数字时避免持续大面积扫光。
    if(t>=FILM.full){const p=((t-FILM.full)/3.5)%1;c.save();c.strokeStyle='#3ee5ff';c.lineWidth=2;c.shadowColor='#00d9ff';c.shadowBlur=7;c.globalAlpha=Math.sin(p*Math.PI)*.55;c.beginPath();c.moveTo(X,PY+PH*p);c.lineTo(X,PY+Math.min(1,p+.08)*PH);c.stroke();c.restore();}
  }
  /** 同一条全宽光幕先闭合、再上下分离；光带与羽化遮罩共用曲线，末段淡入榜框。 */
  openBoard(t){
    const c=this.c,p=curve((t-FILM.open)/(FILM.openEnd-FILM.open),.55,.02,.19,1),half=PH*p/2,bend=14*(1-p)*ease(p/.1);
    if(p>.995)c.drawImage(this.plate,0,0);
    else if(p>0){
      const m=this.matte.getContext('2d'),r=this.reveal.getContext('2d'),h=Math.max(2,half);m.clearRect(0,0,W,H);m.filter=`blur(${12*(1-p)}px)`;m.fillStyle='#fff';m.beginPath();m.moveTo(X-5,CY-h);m.bezierCurveTo(430,CY-h-bend,850,CY-h+bend,X+PW+5,CY-h);m.lineTo(X+PW+5,CY+h);m.bezierCurveTo(850,CY+h+bend,430,CY+h-bend,X-5,CY+h);m.closePath();m.fill();m.filter='none';
      r.clearRect(0,0,W,H);r.drawImage(this.plate,0,0);r.globalCompositeOperation='destination-in';r.drawImage(this.matte,0,0);r.globalCompositeOperation='source-over';c.drawImage(this.reveal,0,0);
    }
    const alpha=ease((t-FILM.close)/.28)*(1-ease((p-.82)/.18));
    if(alpha>0){
      if(p===0)this.curtainLight(CY,0,alpha);
      else for(const y of [CY-half,CY+half])this.curtainLight(y,bend,alpha*(.5+.5*ease(p/.04)));
    }
  }
  /** 宽柔光与细亮芯叠合成连续光带，不再绘制脱离光幕的短拖尾或独立亮斑。 */
  curtainLight(y,bend,alpha){
    const c=this.c,light=c.createLinearGradient(X,0,X+PW,0);
    light.addColorStop(0,'rgba(67,201,255,.3)');light.addColorStop(.08,'rgba(105,229,255,.85)');light.addColorStop(.5,'#e2fdff');light.addColorStop(.92,'rgba(105,229,255,.85)');light.addColorStop(1,'rgba(67,201,255,.3)');
    c.save();c.strokeStyle=light;c.lineCap='round';c.shadowColor='#00cfff';
    c.beginPath();c.moveTo(X,y);c.bezierCurveTo(430,y-bend,850,y+bend,X+PW,y);
    c.globalAlpha=alpha*.18;c.shadowBlur=24;c.lineWidth=14;c.stroke();
    c.globalAlpha=alpha*.28;c.shadowBlur=12;c.lineWidth=5;c.stroke();
    c.globalAlpha=alpha;c.shadowBlur=5;c.lineWidth=1.8;c.stroke();c.restore();
  }
  /** 计分只改变演示数据。一次反馈完成后再受理下一次，避免连续点击打断滚动与换位。 */
  change(kind){
    if(this.scoreBusy)return;
    this.board();const teams=this.art.teams,sorted=[...teams].sort((a,b)=>a.to-b.to);
    for(const team of teams){team.old=team.score;team.from=team.to;}
    const target=kind==='gain'?sorted[3]:kind==='loss'?sorted[1]:sorted[4];
    const delta=kind==='gain'?30:kind==='loss'?-80:sorted[0].score-target.score+12,next=Math.min(240,Math.max(0,target.score+delta));
    // 第二关全对也最多240分；达到上下限时只提示，不播放一次零变动的加减分反馈。
    if(next===target.score)return next===240?'该队已达到第二环节240分上限。':'该队当前已经是0分。';target.score=next;
    [...teams].sort((a,b)=>b.score-a.score||a.from-b.from).forEach((team,slot)=>team.to=slot);
    this.animateScore(target);
    const sign=this.event.delta<0?'−':'+';
    return `第 ${target.from+1} 名队伍 ${sign}${Math.abs(this.event.delta)}：${target.old} → ${target.score} · ${target.from===target.to?'名次保持':`第 ${target.from+1} 名 → 第 ${target.to+1} 名`}`;
  }
  /** 套用统一的彩排榜单。连续单队变化沿用滚分和换位动画，初次打开或补同步直接显示当前成绩。 */
  syncDemoScores(teams,animate,finalists=[]){
    const old=new Map(this.art.teams.map(team=>[team.id,team]));
    this.board();
    const finalistOrder=no=>finalists.includes(no)?finalists.indexOf(no):Infinity;
    this.art.teams=[...teams].sort((a,b)=>finalistOrder(a.no)-finalistOrder(b.no)||b.round2Score-a.round2Score||(b.tiebreak??0)-(a.tiebreak??0)||a.no-b.no).map((team,to)=>{
      const previous=old.get(team.no-1);
      return {id:team.no-1,name:team.name,score:team.round2Score,old:previous?.score??team.round2Score,from:previous?.to??to,to};
    });
    const changed=this.art.teams.filter(team=>team.old!==team.score);
    if(animate&&changed.length===1)this.animateScore(changed[0]);
    else this.render();
  }
  animateScore(target){
    this.event={id:target.id,delta:target.score-target.old,at:performance.now()};this.scoreBusy=true;this.report();
    const step=()=>{if(this.disposed||this.playing||!this.event)return;this.render();if(performance.now()-this.event.at<SCORE_TIMING.total)this.feedback=requestAnimationFrame(step);else{this.scoreBusy=false;this.report();}};step();
  }
  async storyboard(){
    if(this.recording)return;this.pause();const previous=this.time,sheet=canvas(1320,912),c=sheet.getContext('2d');c.fillStyle='#0c1c49';c.fillRect(0,0,sheet.width,sheet.height);
    const shots=[{t:.55,label:'01 光流汇聚 · 轮廓显字'},{t:1.65,label:'02 金属擦亮 · 光影定场'},{t:3.8,label:'03 标题归位 · 福小窗登场'},{t:4.9,label:'04 福小窗拉幕 · 空榜展开'},{t:7.1,label:'05 主持归位 · 队伍入场'},{t:11.5,label:'06 完整排行榜'}];
    for(let i=0;i<shots.length;i++){this.time=shots[i].t;this.render();const x=12+(i%3)*440,y=12+Math.floor(i/3)*456;c.drawImage(this.canvas,x,y,416,374.4);c.font='17px "Microsoft YaHei",sans-serif';c.fillStyle='#e7f5ff';c.fillText(shots[i].label,x+6,y+406);c.font='12px Arial';c.fillStyle='#a6cbe7';c.fillText(shots[i].t.toFixed(2)+' s',x+6,y+428);}
    this.time=previous;this.render();this.report();return new Promise(resolve=>sheet.toBlob(resolve,'image/png'));
  }
  /** 当前画面直接导出，保留正在展示的加减分提示，便于评审具体动效状态。 */
  async poster(){return new Promise(resolve=>this.canvas.toBlob(resolve,'image/png'));}
  /** 录制实际舞台画布，片头长度复用共享时钟；控制面板不进入视频。 */
  async record(kind='opening'){
    if(this.recording)return;this.pause();this.event=null;this.recording=true;
    await this.sound.start(0).catch(()=>this.sound.setEnabled(false));
    const video=this.canvas.captureStream(30),stream=new MediaStream([...video.getVideoTracks(),...(this.sound.recording?.stream.getAudioTracks()||[])]);
    const mimeType=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));const chunks=[];
    this.recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:9000000});this.recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    this.recorder.onstop=()=>{video.getVideoTracks().forEach(track=>track.stop());this.demoTimers?.forEach(clearTimeout);this.recording=false;if(!this.disposed){this.onRecording(new Blob(chunks,{type:mimeType}),kind);this.report();}};
    if(kind==='score'){
      // 同一实际画布连续录下加分与减分，便于直接评审数字滚动、换位和福小窗反应。
      this.time=OPENING_LENGTH;this.render();this.recorder.start();this.report();
      this.demoTimers=[setTimeout(()=>this.change('gain'),600),setTimeout(()=>this.change('loss'),3600),setTimeout(()=>this.recorder.stop(),6900)];
    }else{this.time=0;this.recorder.start();this.playing=true;this.started=performance.now();this.tick();}
  }
  dispose(){this.disposed=true;clearTimeout(this.loopTimer);this.demoTimers?.forEach(clearTimeout);cancelAnimationFrame(this.raf);cancelAnimationFrame(this.feedback);if(this.recorder?.state==='recording')this.recorder.stop();this.sound.dispose();this.field.dispose();}
}
