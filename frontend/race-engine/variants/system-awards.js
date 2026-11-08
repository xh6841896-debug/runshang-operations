import { ease,clamp } from './board-art.js';

/** 复用奖杯影片及金银卡片。去掉全幅影片背景，两侧仍能看见各自的主视觉。 */
export class SystemAwards {
  constructor({awardsPoster,originalHost}){
    this.poster=awardsPoster;this.host=originalHost;this.moving=false;this.posterOnly=false;
    const video=document.createElement('video');video.src='./system-awards/finale-loop.mp4';video.muted=true;video.playsInline=true;video.loop=true;video.preload='none';
    this.videos=[video];
    this.cup=Object.assign(document.createElement('canvas'),{width:600,height:480});
  }
  /** 时间轴拖动时同步影片帧；暂停及离开颁奖均暂停媒体，静态偏好直接显示系统原版海报。 */
  sync(t,moving){
    this.videos.forEach(video=>{if(!Number.isFinite(video.duration))return;const duration=video.duration,target=t>=duration&&duration>2?2+(t-2)%(duration-2):t%duration;if(!video.seeking&&Math.abs(video.currentTime-target)>.2)video.currentTime=target;});
    if(moving===this.moving)return;this.moving=moving;if(moving){this.posterOnly=false;Promise.all(this.videos.map(video=>video.play())).catch(()=>{this.posterOnly=true;this.videos.forEach(video=>video.pause());});}else this.videos.forEach(video=>video.pause());
  }
  render(c,t,awards,playing,reduced){
    this.sync(t,playing&&!reduced);const media=(index,poster)=>!reduced&&!this.posterOnly&&this.videos[index].readyState>=2&&!this.videos[index].seeking?this.videos[index]:poster;
    c.save();c.globalAlpha=ease(t/.8);
    // 奖杯影片本身不含队伍信息，和系统一样通过柔边、滤黑叠到背景上。
    const m=this.cup.getContext('2d');m.clearRect(0,0,600,480);m.drawImage(media(0,this.poster),0,0,600,480);m.globalCompositeOperation='destination-in';const mask=m.createRadialGradient(300,230,130,300,230,330);mask.addColorStop(0,'#fff');mask.addColorStop(1,'#fff0');m.fillStyle=mask;m.fillRect(0,0,600,480);m.globalCompositeOperation='source-over';c.save();c.globalCompositeOperation='screen';c.drawImage(this.cup,340,145);c.restore();
    c.save();c.globalAlpha*=ease(t/.8);c.textAlign='center';c.font='700 76px "Microsoft YaHei",sans-serif';c.fillStyle='#fff0cc';c.shadowColor='#efc77088';c.shadowBlur=35;c.fillText('荣 耀 时 刻',640,130);c.restore();
    const greeting=clamp((t-1.4)/4.7),hostAlpha=ease(greeting/.18)*(1-ease((greeting-.8)/.2));if(hostAlpha>0){c.save();c.globalAlpha*=hostAlpha;c.translate(1075,610);c.rotate(Math.sin(greeting*Math.PI*4)*.035);const width=200*this.host.width/this.host.height;c.drawImage(this.host,-width/2,-200,width,200);c.restore();}
    this.burst(c,t-2,541,32,'#ffda8e');this.burst(c,t-3.3,622,24,'#c2dfff');
    awards.firstPrize.forEach((team,i)=>this.card(c,team,64+i*588,689,564,205,ease((t-2-i*.25)/.65),true));
    awards.secondPrize.forEach((team,i)=>this.card(c,team,64+i*(1112/3+20),928,1112/3,160,ease((t-3.3-i*.22)/.65),false));c.restore();
  }
  /** 上排双一等奖、下排三二等奖，沿用系统金银卡片的材质、揭晓节奏与字号层级。 */
  card(c,team,x,y,w,h,p,gold){
    if(p<=0)return;const impact=Math.sin(p*Math.PI),color=gold?'#ffd277':'#bcd9f7';c.save();c.globalAlpha*=p;c.translate(x+w/2,y+h/2+45*(1-p));c.scale(.94+.06*p,.94+.06*p);c.filter=`blur(${(1-p)*7}px)`;c.shadowColor=color;c.shadowBlur=impact*35;
    const bg=c.createLinearGradient(-w/2,-h/2,w/2,h/2);bg.addColorStop(0,gold?'#594326c9':'#668ab480');bg.addColorStop(1,'#112b49ed');c.fillStyle=bg;c.strokeStyle=gold?'#e8ca7c99':'#8daccc80';c.lineWidth=1;c.beginPath();c.roundRect(-w/2,-h/2,w,h,14);c.fill();c.stroke();c.shadowBlur=0;c.filter='none';c.fillStyle=gold?'#ecd092':'#bfd7ee';c.font=`${gold?25:21}px "Microsoft YaHei",sans-serif`;c.textAlign='center';c.fillText(gold?'团体一等奖':'团体二等奖',0,-h/2+(gold?50:40));
    const font=gold?54:34,max=Math.floor((w-30)/font),lines=Array.from({length:Math.ceil(team.name.length/max)},(_,i)=>team.name.slice(i*max,(i+1)*max));c.font=`700 ${font}px "Microsoft YaHei",sans-serif`;c.fillStyle=gold?'#fff0cc':'#e3ebf6';lines.forEach((line,i)=>c.fillText(line,0,(gold?30:25)+(i-(lines.length-1)/2)*font*1.15));
    const shine=c.createLinearGradient(-w*.34,0,w*.34,0);shine.addColorStop(0,'#fff0');shine.addColorStop(.5,color);shine.addColorStop(1,'#fff0');c.fillStyle=shine;c.fillRect(-w*.34,h/2-2,w*.68,3);c.restore();
  }
  burst(c,age,y,count,color){if(age<0||age>.95)return;const p=age/.95;c.save();c.globalAlpha=Math.sin(p*Math.PI)*.65;c.fillStyle=color;c.shadowColor=color;c.shadowBlur=9;for(let i=0;i<count;i++){const angle=i*2.4,dx=Math.cos(angle)*(150+i%5*52)*ease(p),dy=-(40+i*53%350)*ease(p);c.beginPath();c.arc(640+dx,y+dy,1+i%3,0,Math.PI*2);c.fill();}c.restore();}
  stop(){this.moving=false;this.videos.forEach(video=>video.pause());}
  dispose(){this.stop();this.videos.forEach(video=>{video.removeAttribute('src');video.load();});}
}
