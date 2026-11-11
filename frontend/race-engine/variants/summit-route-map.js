import { clamp } from './board-art.js';
import { TEAM_COLORS } from './summit-stage.js';

const samples=new WeakMap(),N=32;
const point=(p,summit)=>[126+(p.x-summit.x)*8.2,146-(p.z-summit.z)*8.2];

/** 固定方位的俯视图直接读取山面路线；视向随镜头移动，后坡的队伍也保留在图上。 */
export function drawSummitRouteMap(c,paths,summit,progress,active,alpha,yaw) {
  if(alpha<=0)return;
  c.save();c.translate(25,205);c.globalAlpha=alpha;
  c.fillStyle='#061c42df';c.strokeStyle='#8dc8eb75';c.lineWidth=1.4;
  c.beginPath();c.roundRect(0,0,252,247,15);c.fill();c.stroke();
  c.fillStyle='#edf8ff';c.font='700 20px "Microsoft YaHei",sans-serif';c.fillText('五路登峰 · 俯视',15,28);
  for(const radius of [25,52,84]){
    c.strokeStyle='#90c6f22b';c.beginPath();c.arc(126,146,radius,0,Math.PI*2);c.stroke();
  }
  const direction=Math.atan2(-27,-22)-yaw-Math.PI/2;
  c.fillStyle='#76cffc23';c.beginPath();c.moveTo(126,146);c.arc(126,146,83,direction-.41,direction+.41);c.closePath();c.fill();
  c.lineCap='round';
  paths.forEach((path,index)=>{
    if(!samples.has(path))samples.set(path,Array.from({length:N+1},(_,i)=>point(path.getPointAt(i/N),summit)));
    const series=samples.get(path),color=TEAM_COLORS[index],p=clamp(progress[index]/100);
    const stroke=(limit,end)=>{
      c.beginPath();c.moveTo(...series[0]);
      for(let i=1;i<=limit;i++)c.lineTo(...series[i]);
      if(end)c.lineTo(...end);
      c.stroke();
    };
    c.strokeStyle=color+'78';c.lineWidth=2.6;stroke(N);
    if(p>0){c.strokeStyle=color;c.lineWidth=index===active?5:3.5;stroke(Math.floor(N*p),point(path.getPointAt(p),summit));}
    const [x,y]=series[0];c.fillStyle=color;c.font='700 17px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText(String(index+1).padStart(2,'0'),126+(x-126)*1.14,146+(y-146)*1.14);
  });
  c.fillStyle='#ffe3a0';c.beginPath();c.moveTo(126,139);c.lineTo(133,146);c.lineTo(126,153);c.lineTo(119,146);c.closePath();c.fill();
  for(const index of [0,1,2,3,4].sort((a,b)=>Number(a===active)-Number(b===active))){
    const [x,y]=point(paths[index].getPointAt(clamp(progress[index]/100)),summit);
    c.fillStyle=TEAM_COLORS[index];c.strokeStyle='#071a37';c.lineWidth=2;
    c.beginPath();c.arc(x,y,index===active?7:5,0,Math.PI*2);c.fill();c.stroke();
  }
  c.restore();
}
