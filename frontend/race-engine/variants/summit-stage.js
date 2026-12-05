import { ease,clamp } from './board-art.js';
import { curve } from './film-composite.js';
import { boundedScore,summitLevel } from './summit-rules.js';
import { placeElement } from './element-layout.js';

export const TEAM_COLORS=['#39d9ff','#ffbe70','#c2a4ff','#64eac4','#ff9cbd'];
// 每队保留自身色相，渐变只改变明暗和饱和度，不再共用同一条彩虹色。
const TEAM_GRADIENTS=[['#167bd2','#39d9ff','#a5f5ff'],['#bf701f','#ffbe70','#ffe5b9'],['#6949b6','#c2a4ff','#eee0ff'],['#198d78','#64eac4','#c6ffed'],['#b94e83','#ff9cbd','#ffe0ed']];
// 底座、光束、角色与飞入队名共用原图的五列中心，避免转场收尾发生横向跳位。
export const pedestalX=index=>176+index*232;
// 起点底座及其附属信息统一下移24px；登阶后的角色继续沿原台阶走，峰顶和奖杯保持原位。
export const PEDESTAL_SHIFT_Y=24;
const mix=(a,b,p)=>a+(b-a)*p;

/** 按透明边界读取动作格，统一脚底和角色高度，切换表情不受图集留白影响。 */
export function poseFrames(atlas,columns,rows){
  const frames=Array.from({length:columns*rows},()=>({left:atlas.width,right:0,top:atlas.height,bottom:0}));
  const sample=Object.assign(document.createElement('canvas'),{width:atlas.width,height:atlas.height}),c=sample.getContext('2d',{willReadFrequently:true});c.drawImage(atlas,0,0);const pixels=c.getImageData(0,0,atlas.width,atlas.height).data;
  for(let y=0;y<atlas.height;y++)for(let x=0;x<atlas.width;x++)if(pixels[(y*atlas.width+x)*4+3]>96){const column=Math.min(columns-1,Math.floor(x/atlas.width*columns)),row=Math.min(rows-1,Math.floor(y/atlas.height*rows)),f=frames[row*columns+column];f.left=Math.min(f.left,x);f.right=Math.max(f.right,x);f.top=Math.min(f.top,y);f.bottom=Math.max(f.bottom,y);}
  return frames;
}

/** 十级连续阶台与五个六棱柱计分底座分层绘制，角色位置独立于底座，保留完整队名和固定数字基线。 */
export class SummitStage {
  constructor(flags,trophy){
    this.flags=flags;this.frames=poseFrames(flags,5,1);this.expressions=null;
    // 以杯底真实透明边界对齐第十阶台面，图片留白不能成为悬浮间隙。
    const f=poseFrames(trophy,1,1)[0];this.trophy=Object.assign(document.createElement('canvas'),{width:224,height:280});this.trophy.getContext('2d').drawImage(trophy,f.left,f.top,f.right-f.left+1,f.bottom-f.top+1,0,0,224,280);
    this.revealLayers=Array.from({length:5},()=>Object.assign(document.createElement('canvas'),{width:200,height:200}));
    this.cupReveal=Object.assign(document.createElement('canvas'),{width:224,height:280});this.cupShine=Object.assign(document.createElement('canvas'),{width:224,height:280});
  }
  setExpressions(image){this.expressions=image;this.expressionFrames=poseFrames(image,5,3);}
  gradient(c,x,y,x2,y2,stops){const g=c.createLinearGradient(x,y,x2,y2);stops.forEach(([at,color])=>g.addColorStop(at,color));return g;}
  ellipse(c,x,y,rx,ry,fill,stroke){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}}
  /** 同一透视几何驱动台面、角色脚底和最高阶奖杯，越远越窄，保持十分一阶的业务档位。 */
  step(level){const width=1112-(level-1)*512/9;return{left:640-width/2,right:640+width/2,width,y:890-(level-1)*52,depth:26,rise:26};}
  position(index,level){
    if(level===0)return{x:pedestalX(index),y:948+PEDESTAL_SHIFT_Y,height:116};const step=this.step(level),p=ease(level/10),finishX=640+[-190,-110,110,190,270][index];
    // 上升时逐渐收向峰顶两侧；中路也落在奖杯右边，最高阶始终预留中央奖杯区。
    return{x:mix(pedestalX(index),finishX,p),y:step.y-8,height:100-level*2.5};
  }
  /** 踏面后撤与级高同为26，形成约45度的阶梯剖面；边缘透视也采用等距后撤，高光区分踏面与踢面。 */
  steps(c,t,reveal){
    for(let level=1;level<=10;level++){
      const a=ease((reveal-(level-1)*.045)/.55);if(a<=0)continue;const step=this.step(level),l=step.left,r=step.right,y=step.y+(1-a)*26,back=y-step.depth,inset=step.depth,rise=step.rise;
      c.save();c.globalAlpha=a;
      c.fillStyle=this.gradient(c,l,y,l+22,back,[[0,'#041d4f'],[1,'#0b3d86']]);c.beginPath();c.moveTo(l-10,y+rise);c.lineTo(l,y);c.lineTo(l+inset,back);c.lineTo(l+inset-8,back+rise);c.closePath();c.fill();
      c.fillStyle=this.gradient(c,r,y,r-22,back,[[0,'#06265e'],[1,'#124a95']]);c.beginPath();c.moveTo(r+10,y+rise);c.lineTo(r,y);c.lineTo(r-inset,back);c.lineTo(r-inset+8,back+rise);c.closePath();c.fill();
      c.fillStyle=this.gradient(c,0,y,0,y+rise,[[0,'#1456a1'],[.15,'#0b397c'],[1,'#061f53']]);c.fillRect(l,y,r-l,rise);
      c.fillStyle=this.gradient(c,0,back,0,y,[[0,'#317bcb'],[.28,'#246cb7'],[.82,'#104a98'],[1,'#1768af']]);c.beginPath();c.moveTo(l,y);c.lineTo(l+inset,back);c.lineTo(r-inset,back);c.lineTo(r,y);c.closePath();c.fill();
      const shine=this.gradient(c,l,y,r,y,[[0,'#77dfff20'],[.45,'#bceeff65'],[.7,'#81dbff30'],[1,'#77dfff10']]);c.strokeStyle=shine;c.lineWidth=2;c.beginPath();c.moveTo(l+1,y);c.lineTo(r-1,y);c.stroke();c.strokeStyle='#5cb7e840';c.lineWidth=1;c.beginPath();c.moveTo(l+inset+1,back+1);c.lineTo(r-inset-1,back+1);c.stroke();
      c.strokeStyle='#001743a6';c.beginPath();c.moveTo(l,y+rise);c.lineTo(r,y+rise);c.stroke();c.strokeStyle='#75d5ff55';c.beginPath();c.moveTo(l,y-1);c.lineTo(l+inset,back);c.moveTo(r,y-1);c.lineTo(r-inset,back);c.stroke();
      c.font='600 14px Arial,sans-serif';c.textAlign='left';c.fillStyle=level===10?'#ffe3a1':'#a5c9e9';c.fillText(String(level*10),l+16,y+18);c.textAlign='right';c.fillStyle='#6f99c3';c.fillText(String(level).padStart(2,'0'),r-16,y+18);
      const p=(t*.075+level*.11)%1,x=mix(l+35,r-35,p);c.globalAlpha*=.42;c.strokeStyle='#a4eaff';c.shadowColor='#00cfff';c.shadowBlur=6;c.beginPath();c.moveTo(x-14,y);c.lineTo(x+14,y);c.stroke();c.restore();
    }
  }  /** 顶盘与整个立面均为六边形，三个可见平面和竖棱贯穿到画面下沿，不再出现圆柱或椭圆底边。 */
  pedestal(c,index,t,alpha,arrival=1){
    const p=curve(arrival,.7,0,.16,1),x=pedestalX(index),y=961+PEDESTAL_SHIFT_Y+260*(1-p),color=TEAM_COLORS[index],yaw=(1-p)*Math.PI*2.4;
    c.save();c.globalAlpha=alpha;c.translate(x,y);c.scale(.9+.1*p,.9+.1*p);
    // 六棱柱侧面和顶盘使用同一三维转角投影；曲线减速真实作用于角速度与升起距离。
    const point=(radius,angle,height=0)=>[Math.cos(angle+yaw)*radius,Math.sin(angle+yaw)*radius*.3+height];
    const polygon=(points,fill,stroke)=>{c.beginPath();points.forEach(([px,py],i)=>i?c.lineTo(px,py):c.moveTo(px,py));c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}};
    const hex=(radius,height=0)=>Array.from({length:6},(_,i)=>point(radius,i*Math.PI/3,height));
    const sides=Array.from({length:6},(_,i)=>{const a=i*Math.PI/3,b=(i+1)*Math.PI/3;return{a,b,z:Math.sin((a+b)/2+yaw)};}).filter(face=>face.z>0).sort((a,b)=>a.z-b.z);
    c.lineWidth=1;
    for(const face of sides){const light=.3+.55*face.z,r=Math.round(5+light*11),g=Math.round(30+light*48),b=Math.round(87+light*83);polygon([point(91,face.a,7),point(91,face.b,7),point(91,face.b,220),point(91,face.a,220)],this.gradient(c,0,0,0,220,[[0,`rgb(${r},${g},${b})`],[.6,`rgb(${r},${g+5},${b+15})`],[1,'#082b6d']]),'#299ce760');}
    for(let i=0;i<6;i++){const a=i*Math.PI/3,b=(i+1)*Math.PI/3;if(Math.sin((a+b)/2+yaw)>0)polygon([point(112,a),point(112,b),point(112,b,11),point(112,a,11)],'#0a488f','#56d9ff70');}
    c.lineWidth=3;polygon(hex(112),this.gradient(c,0,-33,0,33,[[0,'#1767bc'],[.45,'#07306f'],[1,'#1c83c4']]),'#dbfbff');
    c.lineWidth=2;polygon(hex(99,-5),'#0c4f95','#31d9ff');polygon(hex(87,-11),'#07265c','#0b83bf');polygon(hex(74,-17),'#0c376f','#59cfff8c');
    c.shadowColor=color;c.shadowBlur=14;c.strokeStyle=color;c.lineWidth=2;polygon(hex(103,-5),null,color);c.shadowBlur=0;
    c.globalAlpha=alpha*(.48+.15*Math.sin(t*1.4+index));c.lineWidth=1.8;c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=12;
    const orbit=t*.65+index*.9;c.beginPath();c.ellipse(0,-2,119,36,0,orbit,orbit+Math.PI*.72);c.stroke();c.beginPath();c.ellipse(0,-2,119,36,0,orbit+Math.PI,orbit+Math.PI*1.4);c.stroke();
    for(let i=0;i<3;i++){const a=orbit+i*2.1;c.fillStyle=color;c.beginPath();c.arc(Math.cos(a)*120,Math.sin(a)*36-2,1.6,0,Math.PI*2);c.fill();}c.restore();
  }
  /** 队色渐变从名字下半部延伸到底部，先画底衬再画文字，保持白色笔画完整清楚。 */
  nameLine(c,index,x,y){const colors=TEAM_GRADIENTS[index];c.fillStyle=this.gradient(c,x-104,0,x+104,0,[[0,colors[0]+'00'],[.08,colors[0]+'bb'],[.55,colors[1]+'dd'],[.92,colors[2]+'cc'],[1,colors[2]+'00']]);c.beginPath();c.roundRect(x-104,y,208,24,2);c.fill();}
  teamLabel(c,index,team,value,alpha=1){
    const x=pedestalX(index);c.save();placeElement(c,`final-name-${index+1}`,x-104,970+PEDESTAL_SHIFT_Y,208,131);
    c.translate(0,PEDESTAL_SHIFT_Y);c.globalAlpha=alpha;c.textAlign='center';c.textBaseline='alphabetic';
    // 编号独占名字上方的位置，放大为26px，并加蓝银底牌，八字名称仍使用完整208px宽度。
    c.fillStyle='#104996c0';c.strokeStyle='#9fd6ff60';c.lineWidth=1;c.beginPath();c.roundRect(x-101,970,38,29,4);c.fill();c.stroke();c.fillStyle='#e5f7ff';c.font='700 26px Arial,sans-serif';c.fillText('0'+(index+1),x-82,993);
    this.nameLine(c,index,x,1006);
    c.fillStyle='#fff';c.shadowColor='#073475';c.shadowBlur=2;c.shadowOffsetY=1;c.font='700 25px "Microsoft YaHei",sans-serif';c.fillText(team.name,x,1018,208);c.shadowBlur=0;c.shadowOffsetY=0;
    c.font='700 64px Arial,sans-serif';c.fillStyle='#f1fbff';c.fillText(String(Math.round(value)),x,1100);c.font='18px "Microsoft YaHei",sans-serif';c.fillStyle='#e4f4ff';c.fillText('分',x+63,1099);c.restore();
  }
  /** 吸引光束先在顶盘建立，再显现队伍；羽化锥体、上行光尘与底部椭圆统一使用队色。 */
  tractorBeam(c,index,age){
    const a=age-index*.08,alpha=ease(a/.5)*(1-ease((a-1.15)/.9));if(alpha<=0)return;
    const x=pedestalX(index),foot=947,top=746,color=TEAM_COLORS[index];c.save();c.translate(0,PEDESTAL_SHIFT_Y);c.globalCompositeOperation='screen';c.globalAlpha=alpha;
    const glow=this.gradient(c,0,top,0,foot,[[0,color+'00'],[.2,color+'20'],[.7,color+'40'],[1,color+'85']]);c.fillStyle=glow;c.filter='blur(8px)';c.beginPath();c.moveTo(x-17,top);c.bezierCurveTo(x-22,820,x-57,901,x-82,foot);c.quadraticCurveTo(x,foot+22,x+82,foot);c.bezierCurveTo(x+57,901,x+22,820,x+17,top);c.closePath();c.fill();c.filter='none';
    c.globalAlpha=alpha*.6;this.ellipse(c,x,foot,82,22,color+'30',color);c.lineWidth=1;
    for(let i=0;i<17;i++){const q=(a*.58+i*.061)%1,y=foot-q*195,width=82*(1-q)+16,px=x+Math.sin(i*2.4)*width*.75;c.globalAlpha=alpha*Math.sin(q*Math.PI)*.65;c.fillStyle=color;c.beginPath();c.ellipse(px,y,1,2.8,0,0,Math.PI*2);c.fill();}
    c.restore();
  }
  mascot(c,index,point,t,alpha=1,rotation=0,mood='idle'){
    // 答题待机保持表情稳定，不做循环眨眼；只有加减分与颁奖才切换情绪姿态。
    const row=mood==='cheer'?0:mood==='encourage'?2:-1,expressive=!!this.expressions&&row>=0,source=expressive?this.expressions:this.flags,f=expressive?this.expressionFrames[row*5+index]:this.frames[index],height=point.height,width=height*(f.right-f.left+1)/(f.bottom-f.top+1);
    c.save();c.globalAlpha=alpha;this.ellipse(c,point.x,point.y+1,height*.25,height*.055,'#002b6780');c.translate(point.x,point.y);c.rotate(rotation);c.translate(0,Math.sin(t*1.6+index)*.65);
    if(alpha<1){
      // 从脚底向上羽化显现，角色要等光束建立后出现，避免直接跳出或只做整体透明度切换。
      const layer=this.revealLayers[index],m=layer.getContext('2d'),cut=(1-alpha)*200;m.clearRect(0,0,200,200);m.drawImage(source,f.left,f.top,f.right-f.left+1,f.bottom-f.top+1,0,0,200,200);m.globalCompositeOperation='destination-in';
      const mask=m.createLinearGradient(0,cut-22,0,cut+22);mask.addColorStop(0,'#fff0');mask.addColorStop(1,'#fff');m.fillStyle=mask;m.fillRect(0,0,200,200);m.globalCompositeOperation='source-over';
      c.shadowColor=TEAM_COLORS[index];c.shadowBlur=14*(1-alpha);c.filter=`blur(${3*(1-alpha)}px)`;c.drawImage(layer,-width/2,-height,width,height);c.filter='none';c.shadowBlur=0;
    }else c.drawImage(source,f.left,f.top,f.right-f.left+1,f.bottom-f.top+1,-width/2,-height,width,height);
    c.restore();
  }
  /** 分数滚动结束后才逐阶移动，大幅加减分经过中间档位，落地时只反馈本队。 */
  teamState(index,team,event,now){
    if(!event||event.index!==index)return{point:this.position(index,summitLevel(boundedScore(team.score))),value:team.score,rotation:0};
    const age=(now-event.at)/1000,count=ease((age-.12)/.65),steps=Math.abs(event.toLevel-event.fromLevel),direction=Math.sign(event.toLevel-event.fromLevel),travel=clamp((age-.8)/Math.max(.32,steps*.28));
    let point=this.position(index,event.toLevel),rotation=0;
    if(steps&&travel<1){const distance=travel*steps,passed=Math.floor(distance),q=distance-passed,a=this.position(index,event.fromLevel+passed*direction),b=this.position(index,event.fromLevel+(passed+1)*direction),p=ease(q);point={x:mix(a.x,b.x,p),y:mix(a.y,b.y,p)-Math.sin(q*Math.PI)*25,height:mix(a.height,b.height,p)};rotation=Math.sin(q*Math.PI*2)*.035;}
    else if(!steps){const p=clamp((age-.7)/.7);point={...point,y:point.y-Math.sin(p*Math.PI)*(event.new>event.old?10:0)};rotation=Math.sin(p*Math.PI*2)*(event.new>event.old?.025:.045);}
    return{point,value:mix(event.old,event.new,count),rotation};
  }
  /** 奖杯由底部光粒凝聚、微旋转升起；扫光受杯身透明轮廓约束，常驻小闪光不遮挡台阶。 */
  drawTrophy(c,t,reveal){
    const p=curve(reveal,.18,0,.24,1);if(p<=0)return;
    const y=this.step(10).y-16-125+28*(1-p);c.save();c.globalAlpha=ease(reveal/.2);
    const halo=c.createRadialGradient(640,326,8,640,326,101);halo.addColorStop(0,'#ffe3a02c');halo.addColorStop(.6,'#52dfff0c');halo.addColorStop(1,'#6adfff00');c.fillStyle=halo;c.fillRect(530,225,220,202);
    this.ellipse(c,640,this.step(10).y-15,25,3.2,'#00285b75');
    c.translate(640,y+125);c.rotate((1-p)*-.1);c.translate(-640,-y-125);
    if(p<1){const m=this.cupReveal.getContext('2d'),cut=280*(1-p);m.clearRect(0,0,224,280);m.drawImage(this.trophy,0,0,224,280);m.globalCompositeOperation='destination-in';const mask=m.createLinearGradient(0,cut-20,0,cut+20);mask.addColorStop(0,'#fff0');mask.addColorStop(1,'#fff');m.fillStyle=mask;m.fillRect(0,0,224,280);m.globalCompositeOperation='source-over';c.shadowColor='#ffd879';c.shadowBlur=12*(1-p);c.drawImage(this.cupReveal,590,y,100,125);c.shadowBlur=0;}
    else c.drawImage(this.trophy,590,y,100,125);
    const phase=(t%5.6)/5.6;
    if(p>.98&&phase<.46){const s=this.cupShine.getContext('2d'),x=-70+phase/.46*370;s.clearRect(0,0,224,280);const band=s.createLinearGradient(x-35,0,x+35,30);band.addColorStop(0,'#fff0');band.addColorStop(.5,'#fff');band.addColorStop(1,'#fff0');s.fillStyle=band;s.fillRect(0,0,224,280);s.globalCompositeOperation='destination-in';s.drawImage(this.trophy,0,0,224,280);s.globalCompositeOperation='source-over';c.save();c.globalAlpha*=.3;c.globalCompositeOperation='screen';c.drawImage(this.cupShine,590,y,100,125);c.restore();}
    if(p>.98)for(let i=0;i<2;i++){const q=((t+i*2.4)%4.8)/.7,a=Math.sin(clamp(q)*Math.PI)**4;if(a<=0)continue;const x=606+i*66,py=y+29+i*42;c.save();c.globalCompositeOperation='screen';c.globalAlpha*=a*.85;c.strokeStyle='#fff3c8';c.lineWidth=1;c.shadowColor='#ffdc8d';c.shadowBlur=7;c.beginPath();c.moveTo(x-7,py);c.lineTo(x+7,py);c.moveTo(x,py-7);c.lineTo(x,py+7);c.stroke();c.restore();}
    c.restore();
    if(p<1){c.save();c.globalAlpha=Math.sin(p*Math.PI)*.7;c.lineWidth=1.4;c.shadowColor='#ffdc82';c.shadowBlur=12;this.ellipse(c,640,this.step(10).y-16,18+p*66,5+p*11,null,'#ffe7a3');for(let i=0;i<16;i++){const a=i*2.4,py=this.step(10).y-18-p*(25+i%7*14);c.fillStyle=i%2?'#b7f5ff':'#ffe1a0';c.beginPath();c.arc(640+Math.sin(a)*(18+p*32),py,1.2,0,Math.PI*2);c.fill();}c.restore();}
  }
  render(c,t,teams,event,{reveal=1,textAlpha=1,peopleAlpha=1,arrival=1,beamTime=-1,trophyReveal=1}={}){
    this.steps(c,t,reveal);this.drawTrophy(c,t,trophyReveal);
    const position=(index)=>placeElement(c,`final-progress-${index+1}`,pedestalX(index)-85,798+PEDESTAL_SHIFT_Y,170,170);
    for(let i=0;i<teams.length;i++){
      c.save();position(i);
      this.pedestal(c,i,t,ease(arrival/.15),clamp((arrival-i*.045)/(1-i*.045)));
      this.tractorBeam(c,i,beamTime);c.restore();
    }
    const now=performance.now(),states=teams.map((team,index)=>this.teamState(index,team,event,now));
    for(let i=0;i<teams.length;i++){this.teamLabel(c,i,teams[i],states[i].value,textAlpha);}
    // 先画高处角色，再画低处角色，五条轨迹横向分开，不因同阶而相互覆盖。
    states.map((state,index)=>({...state,index})).sort((a,b)=>a.point.y-b.point.y).forEach(state=>{
      const mood=event?.index===state.index?(event.new>event.old?'cheer':'encourage'):'idle';
      c.save();position(state.index);this.mascot(c,state.index,state.point,t,peopleAlpha,state.rotation,mood);c.restore();
    });
    if(event){
      const age=(now-event.at)/1000,a=ease(age/.15)*(1-ease((age-event.duration+.5)/.5)),positive=event.new>event.old,x=pedestalX(event.index);
      c.save();c.translate(0,PEDESTAL_SHIFT_Y);c.globalAlpha=a;c.fillStyle=positive?'#075b62':'#643a5c';c.strokeStyle=positive?'#63f2da':'#ffa7b7';c.lineWidth=1;c.beginPath();c.roundRect(x-41,918,82,31,8);c.fill();c.stroke();c.fillStyle=positive?'#a2ffec':'#ffd1da';c.font='700 21px Arial,sans-serif';c.textAlign='center';c.fillText((positive?'+':'−')+Math.abs(event.new-event.old),x,941);c.restore();
      const land=clamp((age-.8-Math.abs(event.toLevel-event.fromLevel)*.28)/.65),point=states[event.index].point;
      if(land>0&&land<1){c.save();c.globalAlpha=Math.sin(land*Math.PI)*.65;c.lineWidth=1.5;c.shadowColor=TEAM_COLORS[event.index];c.shadowBlur=10;this.ellipse(c,point.x,point.y+1,20+land*45,4+land*7,null,TEAM_COLORS[event.index]);c.restore();}
    }
  }
}
