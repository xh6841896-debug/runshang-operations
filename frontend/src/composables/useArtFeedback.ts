import { onMounted, onUnmounted } from 'vue';
import { useArtPreferences } from './useArtPreferences';

/** 复用上游水波纹时长和曲线；事件委托覆盖按需挂载的正式按钮，卸载时清理动画与定时器。 */
export function useArtFeedback(){
 const preferences=useArtPreferences(),pending=new Map<HTMLElement,ReturnType<typeof setTimeout>>();
 function pointer(event:PointerEvent){
  if(event.button!==0||!preferences.value.motion||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const button=(event.target as Element).closest<HTMLElement>('.primary-action,.secondary-action,.business-submit,.el-button');
  if(!button||!button.closest('.art-workspace,.el-dialog,.el-message-box,.business-login')||button.matches(':disabled,[aria-disabled="true"]'))return;
  const rect=button.getBoundingClientRect(),diameter=Math.max(rect.width,rect.height),duration=600+diameter*.5;
  const ripple=document.createElement('span');ripple.className='art-click-ripple';ripple.setAttribute('aria-hidden','true');
  ripple.style.cssText=`width:${diameter}px;height:${diameter}px;left:${event.clientX-rect.left-diameter/2}px;top:${event.clientY-rect.top-diameter/2}px;--art-ripple-duration:${duration}ms`;
  button.append(ripple);pending.set(ripple,setTimeout(()=>{ripple.remove();pending.delete(ripple);},duration+500));
 }
 onMounted(()=>document.addEventListener('pointerdown',pointer,{passive:true}));
 onUnmounted(()=>{document.removeEventListener('pointerdown',pointer);for(const [ripple,timer]of pending){clearTimeout(timer);ripple.remove();}pending.clear();});
}
