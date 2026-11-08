import { curve } from './film-composite.js';
import { ease,clamp } from './board-art.js';
import { FILM } from './motion-timing.js';

/** 原福小窗的四姿态动作图：揭幕结束停在标题右侧，计分事件与主分数共用时间，避免遮挡榜单。 */
export class MascotHost {
  constructor(atlas){
    this.atlas=atlas;const canvas=Object.assign(document.createElement('canvas'),{width:atlas.width,height:atlas.height}),c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(atlas,0,0);
    const data=c.getImageData(0,0,atlas.width,atlas.height).data;
    // 每格按非透明角色边界归一化脚底与高度，动作切换不受各格透明留白影响。
    this.frames=Array.from({length:4},(_,i)=>({left:atlas.width,right:0,top:atlas.height,bottom:0}));
    for(let y=0;y<atlas.height;y++)for(let x=0;x<atlas.width;x++)if(data[(y*atlas.width+x)*4+3]>96){const frame=this.frames[Math.min(3,Math.floor(x/atlas.width*4))];frame.left=Math.min(frame.left,x);frame.right=Math.max(frame.right,x);frame.top=Math.min(frame.top,y);frame.bottom=Math.max(frame.bottom,y);}
  }
  drawPose(c,index,x,foot,height,rotation,alpha){
    if(alpha<=0)return;const f=this.frames[index],sw=f.right-f.left+1,sh=f.bottom-f.top+1,width=height*sw/sh;
    c.save();c.translate(x,foot);c.rotate(rotation);c.globalAlpha*=alpha;c.drawImage(this.atlas,f.left,f.top,sw,sh,-width/2,-height,width,height);c.restore();
  }
  render(c,t,event){
    if(t<FILM.host)return;
    const arrival=curve((t-FILM.host)/.6,.22,0,.18,1),open=curve((t-FILM.open)/(FILM.openEnd-FILM.open),.55,.02,.19,1),rest=ease((t-FILM.openEnd+.2)/.25);
    let x=1120-20*open+(1-arrival)*190,foot=790-585*open,height=206-70*open,rotation=0;
    if(open>=.995){x=1100;foot=205+Math.sin(t*1.7)*.9;height=136;rotation=Math.sin(t*1.3)*.006;}
    let reaction=0,pose=0;
    if(event){
      const age=performance.now()-event.at;reaction=ease(age/140)*(1-ease((age-1850)/400));
      if(event.delta>0){pose=2;foot-=Math.sin(clamp((age-180)/800)*Math.PI)*19+Math.sin(clamp((age-1080)/600)*Math.PI)*7;rotation+=Math.sin(age/180)*.025*reaction;}
      else{pose=3;rotation+=Math.sin(clamp((age-200)/1250)*Math.PI*2)*.035*reaction;foot+=Math.sin(clamp((age-200)/1250)*Math.PI)*2;}
      if(age<1300&&event.delta>0)this.sparkles(c,x,foot-height*.75,age,reaction);
    }
    this.drawPose(c,1,x,foot,height,rotation,arrival*(1-rest));
    this.drawPose(c,0,x,foot,height,rotation,arrival*rest*(1-reaction));
    this.drawPose(c,pose,x,foot,height,rotation,arrival*rest*reaction);
  }
  /** 欢呼光点限制在角色周围，避免对表格和总分造成全屏闪烁干扰。 */
  sparkles(c,x,y,age,alpha){
    const p=clamp((age-100)/900);c.save();c.globalAlpha=alpha*Math.sin(p*Math.PI)*.6;c.strokeStyle='#9bffe9';c.lineWidth=1.5;
    for(let i=0;i<5;i++){const angle=i*1.45-2.9,r=18+p*48,px=x+Math.cos(angle)*r,py=y+Math.sin(angle)*r;c.beginPath();c.moveTo(px-3,py);c.lineTo(px+3,py);c.moveTo(px,py-3);c.lineTo(px,py+3);c.stroke();}c.restore();
  }
}
