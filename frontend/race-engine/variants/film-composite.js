import { FILM } from './motion-timing.js';

const W=1280,H=1152,clamp=x=>Math.max(0,Math.min(1,x)),mix=(a,b,p)=>a+(b-a)*p;

/** 曲线按镜头分别设计：拉开先快后缓，归位先蓄势再加速，避免所有图层共用匀速插值。 */
export function curve(x,x1,y1,x2,y2){
  x=clamp(x);let t=x;
  const sample=(p,a,b)=>3*(1-p)*(1-p)*p*a+3*(1-p)*p*p*b+p*p*p;
  for(let i=0;i<6;i++){const slope=3*(1-t)*(1-t)*x1+6*(1-t)*t*(x2-x1)+3*t*t*(1-x2);if(slope<.001)break;t=clamp(t-(sample(t,x1,x2)-x)/slope);}
  return sample(t,y1,y2);
}

/** 前景只画光尘；1、3号屏各自在画布下铺对应主视觉。 */
export class FilmField {
  render(c,t){
    c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<58;i++){const depth=.35+(i%7)/10,x=(i*197+37+t*(i%2?1:-1)*depth*5+W)%W,y=(i*317+81-t*depth*8+H)%H;
      c.globalAlpha=.08+depth*.08;c.fillStyle='#a0f0ff';c.beginPath();c.arc(x,y,i%9?.65:1.4,0,Math.PI*2);c.fill();}
    c.restore();
  }
  dispose(){}
}

/** 独立美术字素材按 AE 的图层合成方式处理：时间采样、柔光、亮部扫光与光学光斑，不改变原字标。 */
export class FilmTitle {
  constructor(image){
    this.image=image;this.ratio=image.height/image.width;
    this.highlight=Object.assign(document.createElement('canvas'),{width:image.width,height:image.height});
    const c=this.highlight.getContext('2d',{willReadFrequently:true});c.drawImage(image,0,0);
    const pixels=c.getImageData(0,0,image.width,image.height),d=pixels.data,alpha=new Uint8Array(image.width*image.height);
    for(let i=0;i<alpha.length;i++)alpha[i]=d[i*4+3];
    let left=image.width,right=0,bottom=0;
    for(let i=0;i<d.length;i+=4){
      if(d[i+3]>=128){const x=(i/4)%image.width,y=Math.floor(i/4/image.width);left=Math.min(left,x);right=Math.max(right,x);bottom=Math.max(bottom,y);}
      const brightness=(d[i]*.21+d[i+1]*.72+d[i+2]*.07)/255;d[i+3]*=clamp((brightness-.57)/.43);d[i]=180;d[i+1]=242;d[i+2]=255;
    }
    // 按实际字标边界对齐榜头，透明留白不参与居中；归位可见宽 470，下沿落在榜头底线内侧。
    const scale=470/(right-left+1);this.rest={w:image.width*scale,x:640-((left+right)/2-image.width/2)*scale,y:199-(bottom-image.height/2)*scale};
    c.putImageData(pixels,0,0);this.shine=Object.assign(document.createElement('canvas'),{width:image.width,height:image.height});
    this.motion=Object.assign(document.createElement('canvas'),{width:W,height:H});
    this.face=Object.assign(document.createElement('canvas'),{width:image.width,height:image.height});
    this.edge=Object.assign(document.createElement('canvas'),{width:image.width,height:image.height});
    const ec=this.edge.getContext('2d'),edge=ec.createImageData(image.width,image.height),ed=edge.data;
    // 以真实透明轮廓生成勾边层，字腔与外轮廓同时显现，字标始终是完整一层。
    for(let y=2;y<image.height-2;y++)for(let x=2;x<image.width-2;x++){
      const i=y*image.width+x,v=alpha[i],k=i*4,border=Math.max(Math.abs(v-alpha[i-2]),Math.abs(v-alpha[i+2]),Math.abs(v-alpha[i-image.width*2]),Math.abs(v-alpha[i+image.width*2]));
      ed[k]=100;ed[k+1]=235;ed[k+2]=255;ed[k+3]=Math.min(255,border*1.6);
    }
    ec.putImageData(edge,0,0);
  }
  pose(t){
    const hold=curve(t/1.6,.22,0,.25,1),land=curve((t-FILM.land)/(FILM.landEnd-FILM.land),.68,0,.18,1);
    return{x:mix(640,this.rest.x,land),y:mix(mix(538,532,hold),this.rest.y,land),w:mix(mix(1020,980,hold),this.rest.w,land),r:0,alpha:curve((t-.12)/.35,.12,0,.24,1),land};
  }
  draw(c,pose,alpha,blur=0,source=this.image){
    c.save();c.translate(pose.x,pose.y);c.rotate(pose.r);c.globalAlpha=alpha*pose.alpha;c.filter=blur?`blur(${blur}px)`:'none';c.drawImage(source,-pose.w/2,-pose.w*this.ratio/2,pose.w,pose.w*this.ratio);c.restore();
  }
  render(c,t){
    const pose=this.pose(t),settled=t>=FILM.landEnd;
    if(t<1.7){
      const glow=Math.sin(clamp((t-.12)/1.58)*Math.PI);c.save();c.globalCompositeOperation='screen';this.draw(c,pose,glow*.7,9,this.edge);this.draw(c,pose,glow*.8,0,this.edge);c.restore();
    }
    if(t<1.5){
      // 斜向羽化的亮度遮罩逐渐擦出金属字面，取代“大字缩小”的单一出场。
      const f=this.face.getContext('2d'),w=this.face.width,h=this.face.height,p=curve((t-.4)/1.05,.3,0,.22,1),x=mix(-450,w+450,p);
      f.clearRect(0,0,w,h);f.drawImage(this.image,0,0);f.globalCompositeOperation='destination-in';
      const matte=f.createLinearGradient(x-150,0,x+150,h*.23);matte.addColorStop(0,'#fff');matte.addColorStop(.35,'#fff');matte.addColorStop(1,'#fff0');f.fillStyle=matte;f.fillRect(0,0,w,h);f.globalCompositeOperation='source-over';
      this.draw(c,pose,1,0,this.face);
    }else{
      c.save();c.globalCompositeOperation='screen';this.draw(c,pose,.12*(1-pose.land),12);c.restore();
    // 约 180 度快门的时间采样只在移动镜头中启用，定场保持字标锐利，不把字面整体糊掉。
      if(!settled){const m=this.motion.getContext('2d');m.clearRect(0,0,W,H);m.globalCompositeOperation='lighter';for(let i=4;i>=0;i--)this.draw(m,this.pose(Math.max(0,t-i*.006)),.2);m.globalCompositeOperation='source-over';c.drawImage(this.motion,0,0);}
      else this.draw(c,pose,1);
    }
    if(t>.5&&t<1.8)this.sweep(c,t,pose);
    const flare=Math.sin(clamp((t-.95)/.8)*Math.PI)**3*.65;
    if(flare>.001)this.flare(c,pose.x+pose.w*.34,pose.y-pose.w*this.ratio*.25,flare);
  }
  /** 两侧弧形光流汇聚到字标下沿，随后扩散为短促柔光环；避免硬框、机械柱体与黑场。 */
  energy(c,t){
    if(t>2.05)return;c.save();c.globalCompositeOperation='screen';
    for(let i=0;i<6;i++){
      const age=(t-.04-i*.055)/.86;if(age<=0||age>=1.34)continue;
      const right=i%2,shift=Math.floor(i/2)*55,start=right?[1480,260+shift]:[-200,790-shift],a=right?[1100,160+shift]:[120,910-shift],b=right?[1050,620]:[390,480],end=[640,640];
      const point=p=>{const q=1-p;return{x:q*q*q*start[0]+3*q*q*p*a[0]+3*q*p*p*b[0]+p*p*p*end[0],y:q*q*q*start[1]+3*q*q*p*a[1]+3*q*p*p*b[1]+p*p*p*end[1]};};
      const from=Math.max(0,age-.34),to=Math.min(1,age),head=point(to),tail=point(Math.min(1,from));if(from>=1)continue;
      const gradient=c.createLinearGradient(tail.x,tail.y,head.x+.01,head.y+.01);gradient.addColorStop(0,'#17bcff00');gradient.addColorStop(.7,'#3ce6ff88');gradient.addColorStop(1,'#d3ffff');
      c.beginPath();for(let j=0;j<=32;j++){const p=point(mix(from,to,j/32));j?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);}
      c.strokeStyle=gradient;c.lineWidth=13;c.globalAlpha=.12;c.shadowColor='#20bfff';c.shadowBlur=22;c.stroke();c.lineWidth=i<2?2.2:1.2;c.globalAlpha=.8;c.shadowBlur=10;c.stroke();
    }
    const p=clamp((t-1.0)/.85);if(p>0&&p<1){c.globalAlpha=Math.sin(p*Math.PI)*.24;c.strokeStyle='#8cffff';c.shadowColor='#00bfff';c.shadowBlur=16;c.lineWidth=1.4;c.beginPath();c.ellipse(640,640,150+p*480,35+p*110,0,0,Math.PI*2);c.stroke();}
    c.restore();const impact=Math.sin(clamp((t-1.03)/.65)*Math.PI)**3;
    if(impact>.001){c.save();c.translate(640,640);c.scale(1.7,1);this.flare(c,0,0,impact*.8);c.restore();}
  }
  sweep(c,t,pose){
    const sc=this.shine.getContext('2d'),w=this.shine.width,h=this.shine.height,p=clamp((t-.5)/1.15),x=mix(-300,w+300,p);
    sc.clearRect(0,0,w,h);sc.drawImage(this.highlight,0,0);sc.globalCompositeOperation='destination-in';
    const band=sc.createLinearGradient(x-180,0,x+180,h*.28);band.addColorStop(0,'#fff0');band.addColorStop(.45,'#fff2');band.addColorStop(.5,'#fff');band.addColorStop(.55,'#fff2');band.addColorStop(1,'#fff0');sc.fillStyle=band;sc.fillRect(0,0,w,h);sc.globalCompositeOperation='source-over';
    c.save();c.translate(pose.x,pose.y);c.rotate(pose.r);c.globalCompositeOperation='screen';c.globalAlpha=.2;c.shadowColor='#6be7ff';c.shadowBlur=7;c.drawImage(this.shine,-pose.w/2,-pose.w*this.ratio/2,pose.w,pose.w*this.ratio);c.restore();
  }
  flare(c,x,y,alpha){
    c.save();c.translate(x,y);c.globalCompositeOperation='screen';c.globalAlpha=alpha;
    c.save();c.scale(1,.055);const streak=c.createRadialGradient(0,0,0,0,0,235);streak.addColorStop(0,'#e9ffff');streak.addColorStop(.025,'#a7faff');streak.addColorStop(.2,'#22c9ff60');streak.addColorStop(1,'#008cff00');c.fillStyle=streak;c.fillRect(-235,-235,470,470);c.restore();
    const bloom=c.createRadialGradient(0,0,0,0,0,35);bloom.addColorStop(0,'#edffff');bloom.addColorStop(.08,'#b1faff');bloom.addColorStop(.3,'#1dcfff60');bloom.addColorStop(1,'#008cff00');c.fillStyle=bloom;c.fillRect(-35,-35,70,70);c.restore();
  }
}
