import { clamp,ease } from './board-art.js';
import { curve } from './film-composite.js';

/** 字标整组运镜：旧标题飞出，新标题与角色落位并行砸入，缩短空等；落位尺寸始终复用字标实际边界。 */
export function renderRoundTitles(c,t,oldTitle,newTitle,moving){
  if(!moving){newTitle.draw(c,newTitle.pose(12),1);return;}
  if(t<1.15){
    const base=oldTitle.pose(12),distance=base.y+base.w*oldTitle.ratio/2+80;
    for(let i=4;i>=0;i--){const p=curve((t-i*.008-.2)/.9,.32,0,.75,1);oldTitle.draw(c,{...base,y:base.y-distance*p},i?.12:1);}
  }
  if(t<4)return;
  const base=newTitle.pose(12),pose=time=>{const p=clamp((time-4)/.65),start=-base.w*newTitle.ratio/2-80,age=Math.max(0,time-4.65);return{...base,y:p<1?start+(base.y-start)*p**2.4:base.y+10*Math.sin(age*22)*Math.exp(-age*8)};};
  if(t<4.95){for(let i=4;i>=0;i--){const time=t-i*.0075;if(time>=4)newTitle.draw(c,pose(time),i?.12:1);}}else newTitle.draw(c,base,1);
  headerDust(c,t-4.65);
}

/** 冲击点的蓝灰尘雾与碎光只在标题落沿扩散，不覆盖名单区域，也不把场景切成黑色或黄褐色。 */
function headerDust(c,age){
  if(age<0||age>1.7)return;const fade=1-ease(age/1.7);c.save();
  for(let i=0;i<9;i++){const x=415+i*56+Math.sin(i*2)*age*27,y=204-age*(8+i%3*8),r=10+age*(30+i%4*8),g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,`rgba(198,217,230,${fade*.22})`);g.addColorStop(1,'rgba(176,211,235,0)');c.fillStyle=g;c.save();c.translate(x,y);c.scale(1,.44);c.translate(-x,-y);c.fillRect(x-r,y-r,r*2,r*2);c.restore();}
  c.globalCompositeOperation='screen';c.globalAlpha=fade*.7;c.fillStyle='#b7e8fb';
  for(let i=0;i<46;i++){const x=410+(i*71)%460+Math.sin(i*2.3)*age*40,y=202-(17+i%9*7)*age+age*age*43;c.beginPath();c.arc(x,y,i%5?1:1.8,0,Math.PI*2);c.fill();}
  c.globalAlpha=fade*.5;c.strokeStyle='#b9f7ff';c.lineWidth=1.3;c.shadowColor='#73dfff';c.shadowBlur=10;c.beginPath();c.ellipse(640,205,180+age*130,3+age*9,0,0,Math.PI*2);c.stroke();c.restore();
}
