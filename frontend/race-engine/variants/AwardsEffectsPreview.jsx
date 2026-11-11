import React, { useEffect, useRef, useState } from 'react';
import { AwardsEffects, awardSegments, loadImage } from './awards-effects.js';
import { MascotHost } from './mascot-host.js';
import { resolveSummitAwards } from './summit-rules.js';
import './awards-effects.css';

const screens = [['both', '双屏'], ['left', '1 号屏'], ['right', '3 号屏']];
const backgrounds = ['screen-1.png', 'screen-3.png'].map(
  (file) => import.meta.env.BASE_URL + 'race-engine/visuals/' + file,
);
const example = [
  { name: '海峡先锋代表队', score: 100 },
  { name: '闽江智慧通关代表队', score: 100 },
  { name: '凌云申报代表队', score: 70 },
  { name: '丝路国际贸易服务代表队', score: 60 },
  { name: '榕城协同服务代表队', score: 40 },
];
const awards = resolveSummitAwards(example, [0, 1]);

/** 预演只读内存里的演示名单。自动串场与导播点播共用时间轴，切换显示屏只改变布局。 */
export function AwardsEffectsPreview() {
  const left = useRef(null), right = useRef(null), wall = useRef(null), player = useRef(null), raf = useRef(0);
  const [playback, setPlayback] = useState(null);
  const [screen, setScreen] = useState('both');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const mascotUrl = new URL('./fuxiaochuang-actions-v9.png', location.href).href;
    Promise.all([loadImage(mascotUrl), ...backgrounds.map(loadImage), document.fonts.ready]).then(([mascot]) => {
      if (!active) return;
      player.current = new AwardsEffects(awards, new MascotHost(mascot), left.current, right.current);
      play(0, true);
    }).catch(() => {
      if (active) setError('颁奖素材加载失败，请重新加载。');
    });
    return () => {
      active = false;
      cancelAnimationFrame(raf.current);
    };
  }, []);

  /** 素材解码后开始计时。停留期间不重绘大画布，导播切段会取消旧的回调。 */
  function play(step, automatic = false, hold = false) {
    cancelAnimationFrame(raf.current);
    const { duration, dwell } = awardSegments[step];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animate = !reduced && !hold;
    const motion = animate ? duration : 0;
    const advance = automatic && step < awardSegments.length - 1;
    const started = performance.now();
    player.current.draw(step, animate ? 0 : duration);
    setPlayback({ step, automatic: advance, revealing: animate });
    let revealing = animate;
    if (animate || advance) raf.current = requestAnimationFrame(function frame(now) {
      const elapsed = (now - started) / 1000;
      if (revealing) {
        player.current.draw(step, Math.min(motion, elapsed));
        if (elapsed >= motion) {
          revealing = false;
          setPlayback({ step, automatic: advance, revealing: false });
        }
      }
      if (advance && elapsed >= motion + dwell) play(step + 1, true);
      else if (revealing || advance) raf.current = requestAnimationFrame(frame);
    });
  }

  const { step, automatic, revealing } = playback ?? {};
  const revealed = playback && !revealing && step > 0;
  const status = playback
    ? revealing ? '正在播放' : automatic ? '当前画面停留 · 即将自动续播' : '当前画面已停留'
    : error ? '素材异常' : '准备素材';
  return <main className="studio film-studio embedded awards-effects">
    <div className="workspace">
      <section ref={wall} className="preview-area" data-screen={screen} aria-label="颁奖大屏">
        <figure className="stage stage-left" style={{backgroundImage: `url("${backgrounds[0]}")`}} aria-label="1 号屏"><canvas width="1280" height="1152" ref={left} aria-hidden="true" /></figure>
        <figure className="stage stage-right" style={{backgroundImage: `url("${backgrounds[1]}")`}} aria-label="3 号屏"><canvas width="1280" height="1152" ref={right} aria-hidden="true" /></figure>
      </section>
      <aside className="controls" aria-label="颁奖导播">
        <div className="panel-heading">
          <span className="eyebrow">颁奖导播</span>
          <span className="status-dot">{playback ? automatic ? '自动串场' : '已就绪' : '素材准备'}</span>
        </div>
        <h1>颁奖典礼预演</h1>
        <nav className="preview-screens" aria-label="预览屏幕">
          {screens.map(([id, label]) => <button key={id} aria-pressed={screen === id} onClick={() => setScreen(id)}>{label}</button>)}
        </nav>
        <ol className="award-cues" aria-label="颁奖流程">
          {awardSegments.map(({title}, index) => <li key={title} aria-current={step === index ? 'step' : undefined}>
            <button disabled={!playback} onClick={() => play(index)}><span>{String(index + 1).padStart(2, '0')}</span>{title}</button>
          </li>)}
        </ol>
        <button className="primary" disabled={!playback} onClick={() => play(0, true)}>顺播整场</button>
        <p className="award-preview-status" role="status">{status}</p>
        {error && <p role="alert">{error}{!playback && <button onClick={() => location.reload()}>重新加载</button>}</p>}
        <div className="action-grid">
          <button disabled={!playback} onClick={() => play(step, false, true)}>停留本段</button>
          <button disabled={!playback} onClick={() => play(step)}>重播本段</button>
          <button className="wide" onClick={() => wall.current.requestFullscreen().catch(() => setError('浏览器暂未允许全屏。'))}>全屏</button>
        </div>
        {revealed && <ul className="award-demo-names" aria-label="当前画面的演示获奖队伍">
          {(step >= 2 ? awards.firstPrize : []).map((team) => <li key={team.index}><span>一等奖</span>{team.name}</li>)}
          {(step === 1 || step === 3 ? awards.secondPrize : []).map((team) => <li key={team.index}><span>二等奖</span>{team.name}</li>)}
        </ul>}
      </aside>
    </div>
  </main>;
}
