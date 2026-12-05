import { placeElement } from './element-layout.js';

export const W=1280,H=1152,TOP=330,ROW=74,X=84,PW=1112,PY=209,PH=877,CY=PY+PH/2;
export const clamp=x=>Math.max(0,Math.min(1,x));
export const ease=x=>{const p=clamp(x);return p*p*p*(p*(p*6-15)+10);};
const out=x=>1-(1-clamp(x))**4;
// 先显示本次变动，再滚动总分，最后换位；固定字号在整个过程中保持一致。
export const SCORE_TIMING={countStart:160,countDuration:700,moveStart:860,moveDuration:740,total:2400};

/** 榜框与计分以矢量绘制；福小窗由独立主持层负责，队伍行保持纯文字和分数。 */
export class BoardArt {
  constructor(){
    // 使用系统演示队名并加入一个八字边界示例；第二关满分240，名称列始终按八字宽度留位。
    const names=['海峡数字贸易先锋','闽江竞锋','凌云报关','丝路领航','逐浪精英','远航通关','榕城奋进','同心致远','蓝海破浪','卓越同行'];
    this.teams=[200,180,170,160,150,140,130,120,110,100].map((score,id)=>({id,name:names[id],score,old:score,from:id,to:id}));
  }
  polygon(c,points,fill,stroke){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}}
  gradient(c,x,y,x2,y2,stops){const g=c.createLinearGradient(x,y,x2,y2);stops.forEach(([p,color])=>g.addColorStop(p,color));return g;}
  background(c,t){
    c.fillStyle=this.gradient(c,0,0,1280,1152,[[0,'#1125af'],[.48,'#1031be'],[1,'#0755cb']]);c.fillRect(0,0,W,H);
    const glow=c.createRadialGradient(950,1060,10,950,1060,850);glow.addColorStop(0,'#079eff80');glow.addColorStop(1,'#0878ff00');c.fillStyle=glow;c.fillRect(0,200,W,H-200);
    // 底部抽象光流只呼应参考图的蓝色横向动势，不绑定日后需要替换的港口背景。
    c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<11;i++){
      c.beginPath();c.moveTo(-50,1004+i*12);c.bezierCurveTo(340,1060+i*8,780,990+i*13,1330,1014+i*13);
      c.strokeStyle=i%3?'#159aff18':'#32caff38';c.lineWidth=i%3?1:3;c.stroke();
    }
    for(let i=0;i<40;i++){const x=(i*197+73)%1280,y=((i*331+91)-t*7)%1152;c.fillStyle=`rgba(103,221,255,${.08+(i%3)*.025})`;c.fillRect(x,y<0?y+H:y,i%4?1:2,1);}
    c.restore();
  }
  header(c,t){
    c.save();c.globalAlpha=ease((t-4.45)/1.3);
    const wing=this.gradient(c,0,120,0,220,[[0,'#1683dc'],[.27,'#0d57c5'],[1,'#1442ad']]);
    this.polygon(c,[[84,147],[106,122],[1174,122],[1196,147],[1196,210],[84,210]],wing,'#19bcf0');
    this.polygon(c,[[106,124],[365,124],[391,151],[86,151]],'#2b8be449');
    this.polygon(c,[[1174,124],[915,124],[889,151],[1194,151]],'#2b8be449');
    c.lineWidth=4;c.strokeStyle='#2be2ff';c.beginPath();c.moveTo(188,151);c.lineTo(274,151);c.moveTo(1006,151);c.lineTo(1092,151);c.stroke();
    for(let side=0;side<2;side++){
      c.save();if(side){c.translate(W,0);c.scale(-1,1);}
      for(let i=0;i<4;i++)this.polygon(c,[[339+i*14,181],[347+i*14,181],[365+i*14,202],[357+i*14,202]],i===3?'#3bf1ff':'#06acf1');
      c.strokeStyle='#27b6f3';c.lineWidth=1;c.beginPath();c.moveTo(290,171);c.lineTo(331,171);c.lineTo(339,164);c.stroke();c.restore();
    }
    c.restore();
  }
  panel(c,t,showSubtitle=true){
    const open=ease((t-6.3)/2.5),line=PW*ease((t-5.2)/.85),alpha=ease((t-5.15)/.4);
    if(open>0){
      c.save();c.beginPath();c.rect(X-3,CY-PH*open/2-3,PW+6,PH*open+6);c.clip();
      const plate=this.gradient(c,0,PY,0,PY+PH,[[0,'#104eb4'],[.15,'#103c97'],[1,'#0b337e']]);
      this.polygon(c,[[X,PY],[X+PW,PY],[X+PW,PY+PH],[X,PY+PH]],plate,'#139fe8');
      c.fillStyle=this.gradient(c,0,210,0,306,[[0,'#096dbb'],[1,'#1044a5']]);c.fillRect(85,210,1110,95);
      c.strokeStyle='#29c9ef';c.lineWidth=1.5;c.strokeRect(84,209,1112,96);
      // 晋级沿用同一张榜框，仅由晋级时间轴接管标题，避免切换时底色与文字位置跳变。
      if(showSubtitle){c.save();placeElement(c,'stage-subtitle',460,244,360,48);c.translate(640,267);c.transform(1,0,-.12,1,0,0);c.font='900 43px "Microsoft YaHei",sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.shadowColor='#003b8e';c.shadowBlur=0;c.shadowOffsetY=4;c.fillStyle='#e5faff';c.fillText('实时排名',0,0);c.restore();}
      this.subtitleLines(c);
      // 外框沿用原设计，内容区切换为会展系统的深蓝光带赛道，去掉三列表头和隔行底色。
      c.fillStyle=this.gradient(c,0,306,0,1086,[[0,'#1254ad'],[.5,'#12499e'],[1,'#104293']]);c.fillRect(85,306,1110,779);
      // 保留一条蓝色外框，取消深色内描边和底角斜线，避免两侧黑边与残留三角。
      c.strokeStyle='#21b8ef';c.lineWidth=1.5;c.beginPath();c.moveTo(84,306);c.lineTo(84,1086);c.lineTo(1196,1086);c.lineTo(1196,306);c.stroke();c.restore();
    }
    c.save();c.globalAlpha=alpha*(1-open*.7);c.shadowColor='#00d9ff';c.shadowBlur=12;c.strokeStyle='#baf7ff';c.lineWidth=1.8;
    for(const y of [CY-PH*open/2,CY+PH*open/2]){c.beginPath();c.moveTo(640-line/2,y);c.lineTo(640+line/2,y);c.stroke();}c.restore();
  }
  subtitleLines(c){
    for(let side=0;side<2;side++){
      c.save();if(side){c.translate(W,0);c.scale(-1,1);}c.strokeStyle='#29dcf0';c.lineWidth=1;c.beginPath();c.moveTo(208,265);c.lineTo(308,265);c.lineTo(315,259);c.lineTo(337,259);c.stroke();
      for(let i=0;i<6;i++)this.polygon(c,[[336+i*13,257],[345+i*13,257],[357+i*13,269],[348+i*13,269]],'#28e4ef');
      c.fillStyle='#27d7ef';c.beginPath();c.arc(208,265,2.4,0,Math.PI*2);c.fill();c.restore();
    }
  }
  /** 蓝色光带、条端分数及队号一起换位，复用会展系统第二环节的追逐式信息顺序。 */
  rows(c,t,event){
    const complete=t>=12,elapsed=event?performance.now()-event.at:Infinity,motion=event?ease((elapsed-SCORE_TIMING.moveStart)/SCORE_TIMING.moveDuration):1;
    const ordered=event?[...this.teams].sort((a,b)=>(a.id===event.id)-(b.id===event.id)):this.teams;
    for(const team of ordered){
      const slot=team.from+(team.to-team.from)*motion,age=t-(9+team.to*.16);if(age<0&&!complete)continue;
      c.save();placeElement(c,`round2-row-${team.to+1}`,116,TOP+team.to*ROW,1044,68);
      this.lane(c,team,TOP+slot*ROW,{alpha:complete?1:ease(age/.3),entrance:complete?1:out(age/.6),event:event?.id===team.id?event:null,elapsed});
      c.restore();
    }
  }
  /** 晋级时同一行收拢为系统式荣誉卡：进度条退场，队号与队名保留，成绩停靠右侧。 */
  lane(c,team,y,{alpha=1,entrance=1,event=null,elapsed=Infinity,qualified=0,reveal=0}={}){
    const q=qualified,p=event?ease((elapsed-SCORE_TIMING.countStart)/SCORE_TIMING.countDuration):1,value=event?team.old+(team.score-team.old)*p:team.score,railX=560,railWidth=475,length=railWidth*clamp(value/240)*entrance,gold=ease((value-100)/80),mixColor=(a,b)=>Math.round(a+(b-a)*gold),energy=`rgb(${mixColor(40,255)},${mixColor(163,193)},${mixColor(255,69)})`;
    c.save();c.globalAlpha=alpha;c.translate(-25*(1-entrance),0);
    if(q>0){c.save();c.globalAlpha*=q;c.fillStyle=this.gradient(c,116,y,1160,y,[[0,'#164779f0'],[1,'#103967e8']]);c.strokeStyle='#dcbf7970';c.lineWidth=1;c.beginPath();c.roundRect(116,y-10,1044,88,14);c.fill();c.stroke();c.fillStyle='#edcc85';c.fillRect(117,y+3,3,58);c.restore();}
    if(event){const pulse=ease(elapsed/150)*(1-ease((elapsed-1450)/950));c.save();c.globalAlpha*=pulse;c.fillStyle=this.gradient(c,120,y,1160,y,[[0,'#28a3ff25'],[1,'#28a3ff00']]);c.fillRect(120,y-2,1040,70);c.restore();}
    const bx=132,by=y+7;c.fillStyle=this.gradient(c,bx,by,bx+53,by+53,q?[[0,'#7b663b'],[1,'#26354a']]:[[0,'#1a5280'],[1,'#0b284a']]);c.strokeStyle=q?'#e8c67b':'#a8dafa80';c.lineWidth=1;c.beginPath();c.roundRect(bx,by,53,53,[8,8,14,8]);c.fill();c.stroke();c.strokeStyle=q?'#ffe6a650':'#a7dfff50';c.beginPath();c.moveTo(bx+8,by+2);c.lineTo(bx+45,by+2);c.stroke();c.fillStyle=q?'#fff0c7':'#e3f5ff';c.font='700 27px Arial,sans-serif';c.textAlign='center';c.fillText(String(team.id+1).padStart(2,'0'),bx+26.5,by+36);
    // 名称列给八个35px汉字预留完整宽度；更长名称仍完整显示，通过maxWidth缩放，不截断信息。
    const nameX=220+q*12,name=team.name,font=35+q*3;c.font=`600 ${font}px "Microsoft YaHei",sans-serif`;c.textAlign='left';c.fillStyle=q?'#fff2d5':'#e6f5ff';c.fillText(name,nameX,y+46,280+q*360);
    // 光带先退尽，晋级标记随后亮起，避免两者在名单变形中叠压。
    c.save();c.globalAlpha*=1-ease(q/.55);c.fillStyle=this.gradient(c,railX,y,railX+railWidth,y,[[0,'#3b8bbb19'],[1,'#6faadb12']]);c.fillRect(railX,y+29,railWidth,20);c.fillStyle=this.gradient(c,railX,y,railX+railWidth,y,[[0,'#73c2e636'],[1,'#73c2e600']]);c.fillRect(railX,y+58,railWidth,1);
    // 沿用会展系统100分后逐渐转金、180分完成转金的色阶，高分条仍保留蓝色起点。
    if(length>0){
      const heat=event?Math.sin(Math.PI*clamp(elapsed/SCORE_TIMING.total)):0,rgba=a=>`rgba(${mixColor(40,255)},${mixColor(163,193)},${mixColor(255,69)},${a})`;
      // 按系统原样分开绘制尾迹、玻璃光带、斜向扫光与八颗回流粒子；不添加系统已取消的独立亮头。
      c.save();c.globalAlpha*=.15+heat*.85;c.filter='blur(6px)';c.fillStyle=this.gradient(c,railX,y,railX+length,y,[[0,rgba(0)],[.4,rgba(0)],[1,rgba(.45)]]);c.fillRect(railX,y+21,length,35);c.restore();
      c.shadowColor=rgba(.34);c.shadowBlur=15;c.fillStyle=this.gradient(c,railX,y,railX+length,y,[[0,'#1258a2'],[.65,rgba(.78)],[1,energy]]);c.beginPath();c.roundRect(railX,y+29,length,20,3);c.fill();c.shadowBlur=0;
      c.fillStyle=this.gradient(c,0,y+29,0,y+49,[[0,'#ffffff80'],[.25,'#ffffff00'],[.48,'#ffffff30'],[.6,'#ffffff00'],[1,'#05234440']]);c.fillRect(railX+1,y+29,Math.max(0,length-2),20);c.fillStyle=rgba(.65);c.fillRect(railX+1,y+29,Math.max(0,length-2),1);
      if(event){
        const sweep=clamp(elapsed/1150),x=railX-165+sweep*(length+330);c.save();c.beginPath();c.roundRect(railX,y+29,length,20,3);c.clip();c.globalAlpha*=Math.sin(Math.PI*sweep);c.filter='blur(1.4px)';c.fillStyle=this.gradient(c,x,y+20,x+159,y+60,[[0,'#fff9d800'],[.28,'#fff9d83b'],[.49,'#ffffffed'],[.6,'#fff5bc99'],[1,'#fff5bc00']]);c.fillRect(x,y+25,159,28);c.restore();
        c.save();c.globalAlpha*=heat;c.fillStyle=this.gradient(c,railX,y,railX+length,y,[[0,rgba(0)],[1,rgba(.65)]]);c.fillRect(railX,y+60,length,1.4);c.fillStyle='#fff9d3';c.shadowColor=energy;c.shadowBlur=4;
        for(let i=0;i<8;i++){const phase=(elapsed*.09+i*19)%120,px=railX+length-(12+phase)*.69,py=y+39+(i-3.5)*4.8;c.globalAlpha=alpha*(1-ease(q/.55))*heat*(.25+gold*.75);c.fillRect(px,py,(3+gold*3)*.69,1.4);}c.restore();
      }
    }
    c.restore();
    const headX=(railX+length+18)*(1-q)+1040*q;this.score(c,team,y,event,elapsed,headX,q);
    if(q>.55){c.save();c.globalAlpha*=ease((q-.55)/.45);c.strokeStyle='#dab87688';c.fillStyle='#aa874516';c.beginPath();c.roundRect(903,y+21,91,31,15);c.fill();c.stroke();c.fillStyle='#ffdfa0';c.font='20px "Microsoft YaHei",sans-serif';c.textAlign='center';c.fillText('晋级',948,y+44);c.restore();}
    // 名单落位后按顺序掠过一次柔光，扫描结束即收住，不持续扫过队名和分数。
    if(reveal>0&&reveal<1){const x=-125+reveal*1500;c.save();c.beginPath();c.roundRect(116,y-10,1044,88,14);c.clip();c.globalCompositeOperation='screen';c.globalAlpha*=Math.sin(reveal*Math.PI)*.65;c.fillStyle=this.gradient(c,x,y,x+230,y+88,[[0,'#ffeab500'],[.45,'#ffedb530'],[.55,'#fff9de99'],[1,'#ffeab500']]);c.fillRect(x,y-10,230,88);c.restore();}
    c.restore();
  }
  /** 分数与光带共用连续计分进度，字号固定；数字始终停在条端，不再使用独立表格分数格。 */
  score(c,team,y,event,elapsed,headX,qualified=0){
    const p=event?ease((elapsed-SCORE_TIMING.countStart)/SCORE_TIMING.countDuration):1,value=event?team.old+(team.score-team.old)*p:team.score,direction=event&&event.delta<0?-1:1,rolling=event&&p>0&&p<1,base=rolling?(direction>0?Math.floor(value):Math.ceil(value)):team.score,fraction=rolling?Math.abs(value-base):0,width=Math.max(String(team.old).length,String(team.score).length),current=String(base).padStart(width,' '),next=String(base+direction).padStart(width,' ');
    c.save();c.beginPath();c.rect(headX-2,y+8,150,55);c.clip();c.font='700 40px Arial,sans-serif';c.textAlign='center';c.textBaseline='alphabetic';c.fillStyle=qualified?'#ffe3a3':'#f3faff';
    for(let i=0;i<current.length;i++){const x=headX+(i+.5)*24,a=current[i],b=next[i];if(rolling&&a!==b){c.fillText(a,x,y+49-direction*fraction*44);c.fillText(b,x,y+49+direction*(1-fraction)*44);}else c.fillText(a,x,y+49);}c.restore();
    if(event){const a=ease(elapsed/150)*(1-ease((elapsed-1450)/950));c.save();c.globalAlpha*=a;c.font='700 23px Arial,sans-serif';c.fillStyle=event.delta>0?'#b7f9ed':'#ffd1c8';c.textAlign='left';c.fillText((event.delta>0?'+':'−')+Math.abs(event.delta),headX,y+6);c.restore();}
  }
}
