<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { useArtPreferences } from '../../composables/useArtPreferences';

/** 改编自 Art MIT 礼花：每次 200 个几何粒子，从底部发射、旋转、重力下落与淡出。
 * 只监听服务端确认结项后的瞬时事件，不从项目状态推导播放，刷新和重试读取不会重放。
 */
const p=useArtPreferences(), canvas=ref<HTMLCanvasElement>(), running=ref(false);
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
interface Particle {x:number;y:number;vx:number;vy:number;rotation:number;spin:number;opacity:number;scale:number;color:string;shape:number}
const colors=['#ff4444','#ff74bc','#4444ff','#5cca38','#ff44ff','#44ffff','#ff8844','#4488ff','#fac67a'];
let particles:Particle[]=[],frame=0,last=0,start=0,width=0,height=0,burstCount=0,generation=0;
function stop(){++generation;cancelAnimationFrame(frame);running.value=false;particles=[];}
function burst(){
 const x=Math.random()*width;
 for(let i=0;i<200;i++){
  const angle=Math.PI*i/100,speed=(12+Math.random()*6)*1.5,spread=Math.random()*Math.PI*2;
  particles.push({x,y:height,vx:Math.cos(angle)*Math.cos(spread)*speed*(Math.random()*.5+.5),vy:Math.sin(angle)*speed-15,rotation:Math.random()*360,spin:(Math.random()*3+2)*(Math.random()>.5?1:-1),opacity:1,scale:.8+Math.random()*.4,color:colors[Math.floor(Math.random()*colors.length)]!,shape:Math.floor(Math.random()*10)});
 }
}
function draw(time:number){
 const ctx=canvas.value?.getContext('2d');if(!ctx)return stop();
 const dt=Math.min(2,(time-last)/16.667);last=time;
 if(burstCount<3&&time-start>=burstCount*200){burst();burstCount++;}
 ctx.clearRect(0,0,width,height);
 for(const item of particles){
  item.x+=item.vx*dt;item.y+=item.vy*dt;item.vy+=.525*dt;item.rotation+=item.spin*dt;item.spin*=Math.pow(.98,dt);if(item.vy>10)item.opacity-=.02*dt;
  ctx.save();ctx.globalAlpha=Math.max(0,item.opacity);ctx.translate(item.x,item.y);ctx.rotate(item.rotation*Math.PI/180);ctx.scale(item.scale,item.scale);ctx.fillStyle=item.color;
  if(item.shape<7)ctx.fillRect(-12,-6,24,12);
  else{ctx.beginPath();if(item.shape===7)ctx.arc(0,0,6,0,Math.PI*2);else if(item.shape===8){ctx.moveTo(0,-10);ctx.lineTo(10,10);ctx.lineTo(-10,10);ctx.closePath();}else ctx.ellipse(0,0,12,6,0,0,Math.PI*2);ctx.fill();}ctx.restore();
 }
 particles=particles.filter(item=>item.opacity>0&&item.x>-100&&item.x<width+100&&item.y<height+100);
 if(time-start>5000||burstCount===3&&!particles.length)return stop();
 frame=requestAnimationFrame(draw);
}
function resize(){width=innerWidth;height=innerHeight;const element=canvas.value;if(!element)return;const ratio=Math.min(devicePixelRatio,2);element.width=width*ratio;element.height=height*ratio;element.getContext('2d')?.setTransform(ratio,0,0,ratio,0,0);}
async function play(){
 stop();if(!p.value.motion||reduced.matches)return;
 const current=generation;running.value=true;await nextTick();if(current!==generation)return;
 resize();burstCount=0;start=last=performance.now();frame=requestAnimationFrame(draw);
}
// 页面隐藏、偏好关闭或组件卸载时释放动画；装饰层不接收点击、焦点或阅读器内容。
function hidden(){if(document.hidden)stop();}
watch(()=>p.value.motion,value=>{if(!value)stop();});
onMounted(()=>{window.addEventListener('runshang:project-closed',play);window.addEventListener('resize',resize);document.addEventListener('visibilitychange',hidden);reduced.addEventListener('change',stop);});
onUnmounted(()=>{stop();window.removeEventListener('runshang:project-closed',play);window.removeEventListener('resize',resize);document.removeEventListener('visibilitychange',hidden);reduced.removeEventListener('change',stop);});
</script>
<template><Teleport to="body"><canvas v-if="running" ref="canvas" class="art-fireworks" aria-hidden="true" /></Teleport></template>
<style scoped>
/* 礼花覆盖可视区域但不阻挡任何业务交互，不锁滚动，也不播放声音。 */
.art-fireworks{position:fixed;inset:0;width:100%;height:100%;z-index:9999;pointer-events:none}
</style>
