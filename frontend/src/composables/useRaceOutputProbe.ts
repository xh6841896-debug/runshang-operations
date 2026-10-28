import { onBeforeUnmount, onMounted, ref } from 'vue';
import type { RaceOutputMetrics } from '../api/races';
export type { RaceOutputMetrics } from '../api/races';

/** 仅检测浏览器可见的输出信息；不把 CSS/设备像素估算宣称为 LED 灯珠尺寸或 HDMI 链路状态。 */
interface DetailedScreen extends Screen {label?:string;left:number;top:number;isPrimary:boolean}
interface ScreenDetails extends EventTarget {screens:DetailedScreen[];currentScreen:DetailedScreen}
interface DetectedScreen {label:string;width:number;height:number;left:number;top:number;primary:boolean}
const bounded=(value:number)=>Math.max(1,Math.min(32768,Math.round(value)));
export function useRaceOutputProbe(){
  const metrics=ref<RaceOutputMetrics>(),screens=ref<DetectedScreen[]>([]),message=ref(''),busy=ref(false);
  let details:ScreenDetails|undefined,disposed=false;
  function detect(){
    metrics.value={viewportWidth:bounded(window.innerWidth),viewportHeight:bounded(window.innerHeight),screenWidth:bounded(window.screen.width),screenHeight:bounded(window.screen.height),pixelRatio:Math.max(.1,Math.min(16,window.devicePixelRatio || 1))};
    if(details)screens.value=details.screens.map((screen,index)=>({label:screen.label || `显示器 ${index+1}`,width:screen.width,height:screen.height,left:screen.left,top:screen.top,primary:screen.isPrimary}));
  }
  async function detectScreens(){
    const api=window as Window & {getScreenDetails?:()=>Promise<ScreenDetails>};
    if(!window.isSecureContext || !api.getScreenDetails){message.value='当前环境不支持多屏授权检测，仍可使用当前屏幕检测和人工校准。';detect();return;}
    if(busy.value)return;busy.value=true;message.value='';
    try{
      // 仅由用户点击请求浏览器窗口管理权限；拒绝后不循环弹授权，也不影响播放与普通检测。
      const next=await api.getScreenDetails();if(disposed)return;
      details?.removeEventListener('screenschange',detect);details?.removeEventListener('currentscreenchange',detect);
      details=next;details.addEventListener('screenschange',detect);details.addEventListener('currentscreenchange',detect);detect();
    }catch{if(!disposed)message.value='未取得多屏权限，请使用当前屏幕检测或手工设置，正式播放不受影响。';}
    finally{if(!disposed)busy.value=false;}
  }
  onMounted(()=>{detect();window.addEventListener('resize',detect);document.addEventListener('fullscreenchange',detect);});
  onBeforeUnmount(()=>{disposed=true;window.removeEventListener('resize',detect);document.removeEventListener('fullscreenchange',detect);details?.removeEventListener('screenschange',detect);details?.removeEventListener('currentscreenchange',detect);});
  return {metrics,screens,message,busy,detect,detectScreens};
}
