import { SummitStage,pedestalX,PEDESTAL_SHIFT_Y,TEAM_COLORS } from './summit-stage.js';
import { MountainWorld, loadTianduTerrain } from './mountain-world.js';
import { clamp,ease } from './board-art.js';
import { MOUNTAIN_AVATAR_HEIGHT } from './mountain-avatar.js';

// 由天都峰预览按需载入模型，避免台阶动画一同下载三维渲染器。
export { loadTianduTerrain };

/** 天都峰舞台复用原福小窗、底座和出场光束，计分牌独立固定在画面底部。 */
export class MountainStage extends SummitStage {
  setExpressions(image,terrain){super.setExpressions(image);this.world=new MountainWorld(this,terrain);}
  reset(){this.world.reset();}
  render(c,t,teams,event,options={}){
    const {arrival=1,textAlpha=1,peopleAlpha=1,beamTime=-1}=options,avatarStates=this.world.render(c,t,teams,event,options);
    c.save();
    c.globalAlpha=ease((arrival-.44)/.56);
    c.fillStyle=this.gradient(c,0,932,0,1152,[[0,'#051a3800'],[.45,'#071d4290'],[1,'#031632d9']]);
    c.fillRect(32,932,1216,220);
    c.restore();
    for(let i=0;i<5;i++){
      this.pedestal(c,i,t,ease(arrival/.15),clamp((arrival-i*.045)/(1-i*.045)));this.tractorBeam(c,i,beamTime);
      const avatar=avatarStates[i],p=avatar.handoff;
      this.teamLabel(c,i,teams[i],avatar.progress,textAlpha);
      // 底座只保留队伍信息，出发后不留分身；交接段用原IP沿弧线接到真实山路投影位置。
      const x=pedestalX(i)+(avatar.x+avatar.shift-pedestalX(i))*p;
      const y=(948+PEDESTAL_SHIFT_Y)*(1-p)+avatar.y*p-Math.sin(p*Math.PI)*18;
      if(p<1)this.mascot(c,i,{x,y,height:MOUNTAIN_AVATAR_HEIGHT},t,peopleAlpha,0,event?.index===i?(event.new>event.old?'cheer':'encourage'):'idle');
      if(avatar.shift&&event?.index===i){
        // 标记错开后用短引线连回真实落脚点。
        c.save();c.globalAlpha=peopleAlpha*.55;c.lineWidth=1.4;c.strokeStyle=TEAM_COLORS[i];
        c.beginPath();c.moveTo(avatar.x,avatar.y);c.lineTo(x,avatar.y);c.stroke();c.restore();
      }
      if(event?.index===i)this.scoreDelta(c,event,avatar.age,x,y);
    }
  }
  scoreDelta(c,event,age,x,y){
    const alpha=ease(age/.12)*(1-ease((age-.49)/.37));
    if(alpha<=0)return;
    const positive=event.new>event.old;
    const label=(positive?'+':'−')+Math.abs(event.new-event.old);
    const top=y-MOUNTAIN_AVATAR_HEIGHT-45-age*20;
    c.save();c.globalAlpha=alpha;c.fillStyle='#081d3b';c.strokeStyle=positive?'#92efcf':'#ffc0d6';c.lineWidth=1.4;
    c.beginPath();c.roundRect(x-33,top,66,32,10);c.fill();c.stroke();
    c.fillStyle=c.strokeStyle;c.textAlign='center';c.font='700 22px Arial';c.fillText(label,x,top+23);c.restore();
  }
  dispose(){this.world.dispose();}
}
