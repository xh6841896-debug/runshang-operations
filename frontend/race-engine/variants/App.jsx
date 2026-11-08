import React,{ useEffect,useRef,useState } from 'react';
import { CinematicOpening,OPENING_LENGTH } from './opening-v6.js';
import { FinaleSequence } from './finale-sequence.js';
import './prototype.css';
import './opening.css';

const query=new URLSearchParams(location.search),mountain=query.get('variant')==='tiandu';
const screens=[['both','双屏'],['left','1 号屏'],['right','3 号屏']];
const scenes=[['round2','第二关榜单'],['qualification','五强晋级'],['transition','晋级转场'],['round3','第三关舞台']];
const load=file=>new Promise((resolve,reject)=>{
  const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('素材加载失败：'+file));image.src='./'+file;
});

/** 演示成绩留在当前页面；前景只绘一次，两块画布共用同一帧，下方分别铺 1、3 号屏主视觉。 */
export function App(){
  const canvas=useRef(null),mirror=useRef(null),output=useRef(null),movie=useRef(null),finale=useRef(null);
  const [ready,setReady]=useState(false),[error,setError]=useState(''),[sound,setSound]=useState(false);
  const [screen,setScreen]=useState(screens.some(([id])=>id===query.get('screen'))?query.get('screen'):'both');
  const [view,setView]=useState({time:0,playing:false,paused:false,scoreBusy:false,message:''});
  const [scene,setScene]=useState({mode:'round2',time:0,duration:0,busy:false,teams:[],finishers:[],awards:null});
  const [notice,setNotice]=useState('');

  useEffect(()=>{
    let disposed=false;
    const images=['fuxiaochuang-actions-v9.png','title-v7.png','title-summit-v12.png','fuxiaochuang-flags-v12.png','trophy-summit-v17.png','fuxiaochuang-expressions-v16.png','system-awards/finale-loop.png','fuxiaochuang.png'];
    const stage=mountain?import('./mountain-stage.js').then(async ({MountainStage,loadTianduTerrain})=>({MountainStage,terrain:await loadTianduTerrain()})):null;
    Promise.all([...images.map(load),stage]).then(([host,title,summitTitle,flags,trophy,expressions,awardsPoster,originalHost,model])=>{
      if(disposed)return;
      const copy=mirror.current.getContext('2d');
      const present=()=>{copy.clearRect(0,0,1280,1152);copy.drawImage(canvas.current,0,0);};
      movie.current=new CinematicOpening(canvas.current,{host,title,present},setView,()=>{});
      finale.current=new FinaleSequence(movie.current,{summitTitle,flags,trophy,expressions,awardsPoster,originalHost,...model},setScene);
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      movie.current.loop=false;setReady(true);
      const start=query.get('scene');
      if(start==='round3'||start==='qualification')finale.current.show(start,true);
      else if(start==='transition')finale.current.show(start);
      else if(reduced)movie.current.board();
      else void movie.current.play(true);
    }).catch(cause=>{if(!disposed)setError(cause.message);});
    return ()=>{disposed=true;finale.current?.dispose();movie.current?.dispose();};
  },[]);

  function select(mode){
    setNotice('');
    if(mode==='round2'){finale.current.stop();setScene(s=>({...s,mode}));movie.current.board();}
    else finale.current.show(mode);
  }
  function opening(){
    select('round2');void movie.current.play(true);
  }
  function scoring(kind){
    setNotice(movie.current.change(kind)||'');
  }
  function change(index,delta){
    finale.current.setScore(index,scene.teams[index].score+delta);
  }
  const disabled=!ready||scene.busy||view.scoreBusy;
  const round2=scene.mode==='round2',round3=scene.mode==='round3';
  return <main className="studio film-studio embedded">
    <div className="workspace">
      <section className="preview-area" ref={output} data-screen={screen} aria-label="两侧屏幕预览">
        <figure className="stage stage-left" aria-label="1 号屏"><canvas ref={canvas} width="1280" height="1152" /></figure>
        <figure className="stage stage-right" aria-label="3 号屏"><canvas ref={mirror} width="1280" height="1152" /></figure>
      </section>
      <aside className="controls" aria-label="演示控制">
        <div className="panel-heading"><span className="eyebrow">{mountain?'天都峰 3D 版':'台阶动画版'}</span><span className="status-dot">{ready?'已就绪':'准备素材'}</span></div>
        <nav className="preview-screens" aria-label="预览屏幕">{screens.map(([id,label])=><button key={id} aria-pressed={id===screen} onClick={()=>setScreen(id)}>{label}</button>)}</nav>
        <nav className="scene-nav" aria-label="赛事场景">{scenes.map(([id,label])=><button key={id} aria-pressed={scene.mode===id} disabled={disabled} onClick={()=>select(id)}>{label}</button>)}</nav>
        {error&&<p role="alert">{error}</p>}
        {round2&&<>
          <div className="action-grid"><button disabled={disabled} onClick={opening}>播放开场</button><button disabled={disabled} onClick={()=>{setSound(!sound);movie.current.sound.setEnabled(!sound);}} aria-pressed={sound}>{sound?'关闭声音':'开启声音'}</button></div>
          <input className="film-timeline" type="range" aria-label="片头播放位置" min="0" max={OPENING_LENGTH} step=".01" value={view.time} disabled={disabled} onChange={event=>movie.current.seek(Number(event.target.value))}/>
          <div className="action-grid"><button disabled={disabled} onClick={()=>scoring('gain')}>加分 +30</button><button disabled={disabled} onClick={()=>scoring('loss')}>扣分 −80</button><button className="wide" disabled={disabled} onClick={()=>scoring('overtake')}>反超换位</button></div>
          {notice&&<p className="event-message" role="status">{notice}</p>}
        </>}
        {round3&&<>
          {mountain&&<div className="action-grid"><button disabled={disabled} onClick={()=>finale.current.stage.world.rotate(-1)}>向左旋转</button><button disabled={disabled} onClick={()=>finale.current.stage.world.rotate(1)}>向右旋转</button><button className="wide" disabled={disabled} onClick={()=>finale.current.mountainDemo()}>查看五队进度示例</button></div>}
          <ol className="demo-scores" aria-label="五队演示计分">
            {scene.teams.map((team,index)=><li key={team.name}><div><b>{String(index+1).padStart(2,'0')} · {team.name}</b><span>{team.score} 分</span></div><div className="action-grid">{[10,30,-10].map(delta=><button key={delta} disabled={disabled||scene.finishers.includes(index)} onClick={()=>change(index,delta)}>{delta>0?'+':''}{delta}</button>)}</div></li>)}
          </ol>
          <button className="secondary" disabled={disabled} onClick={()=>select('round3')}>第三关清零</button>
        </>}
        {scene.mode==='award'&&<button className="secondary" disabled={disabled} onClick={()=>finale.current.replayAward()}>重播颁奖</button>}
        <button className="secondary" onClick={()=>output.current.requestFullscreen().catch(()=>setNotice('浏览器暂未允许全屏。'))}>全屏预览</button>
      </aside>
    </div>
  </main>;
}
