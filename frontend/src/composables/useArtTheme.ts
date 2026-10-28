import { computed, nextTick, onMounted, onUnmounted, ref, watchEffect } from "vue";
import { useArtPreferences } from "./useArtPreferences";

/** 将原版主题同步给现有语义令牌；系统主题监听只跟随媒体偏好，不修改操作系统设置。 */
export function useArtTheme() {
  const preferences=useArtPreferences(), media=window.matchMedia("(prefers-color-scheme: dark)"), systemDark=ref(media.matches);
  const resolvedTheme=computed(()=>preferences.value.theme==="system"?(systemDark.value?"dark":"light"):preferences.value.theme);
  const changed=(event:MediaQueryListEvent)=>{systemDark.value=event.matches;};
  onMounted(()=>media.addEventListener("change",changed));
  onUnmounted(()=>media.removeEventListener("change",changed));
  watchEffect(()=>{
    const root=document.documentElement,p=preferences.value;
    root.dataset.appearance="art";root.dataset.theme=resolvedTheme.value;root.classList.toggle("dark",resolvedTheme.value==="dark");
    root.dataset.box=p.boxStyle;root.dataset.colorWeak=String(p.colorWeak);root.dataset.motion=p.motion?"on":"off";
    root.style.setProperty("--art-primary-color",p.primaryColor);root.style.setProperty("--art-menu-width",p.menuWidth+"px");
    root.style.setProperty("--art-radius",p.radius+"px");root.style.setProperty("--art-content-width",p.contentWidth==="boxed"?"1200px":"100%");
    root.lang=p.locale==="zh"?"zh-CN":"en";
  });
  return {resolvedTheme};
}

/** 与上游相同的点击位置圆形主题切换；浏览器不支持或要求减少动态时立即切换。 */
export async function toggleArtTheme(event?:MouseEvent) {
  const preferences=useArtPreferences();
  const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
  const update=async()=>{preferences.value.theme=next;await nextTick();};
  if(!document.startViewTransition || !preferences.value.motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches){await update();return;}
  const x=event?.clientX ?? innerWidth/2,y=event?.clientY ?? 30;
  document.documentElement.style.setProperty("--art-theme-x",x+"px");document.documentElement.style.setProperty("--art-theme-y",y+"px");
  document.documentElement.style.setProperty("--art-theme-radius",Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))+"px");
  const transition=document.startViewTransition(update);
  try{await transition.finished;}catch{/* 快速重复切换由浏览器中止上一过渡，最终偏好仍有效。 */}
}
