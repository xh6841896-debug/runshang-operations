<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import AppIcon from "../AppIcon.vue";

/** 辅助天气只发送所选城市坐标，不读取定位、账号或业务数据；失败不影响工作台。API: https://open-meteo.com/en/docs */
const cities=[{name:"厦门",latitude:24.48,longitude:118.08},{name:"福州",latitude:26.08,longitude:119.30},{name:"泉州",latitude:24.87,longitude:118.68},{name:"北京",latitude:39.90,longitude:116.40},{name:"上海",latitude:31.23,longitude:121.47},{name:"广州",latitude:23.13,longitude:113.26},{name:"深圳",latitude:22.54,longitude:114.06}];
const city = ref("厦门"), temperature = ref<number>(), code = ref<number>(), busy=ref(false), failed=ref(false);
let controller: AbortController | undefined;
const label=computed(()=>{const c=code.value;if(c===undefined)return "";if(c===0)return "晴";if(c<=3)return "多云";if(c<=48)return "有雾";if(c<=67)return "有雨";if(c<=77)return "有雪";if(c<=82)return "阵雨";if(c<=86)return "阵雪";return "雷雨";});
async function load(){
  controller?.abort();const active=new AbortController();controller=active;
  busy.value=true;failed.value=false;temperature.value=undefined;code.value=undefined;
  const selected=cities.find(item=>item.name===city.value)!;
  const timer=window.setTimeout(()=>active.abort(),7000);
  try{
    const url="https://api.open-meteo.com/v1/forecast?"+new URLSearchParams({latitude:String(selected.latitude),longitude:String(selected.longitude),current:"temperature_2m,weather_code",timezone:"Asia/Shanghai",forecast_days:"1"});
    const response=await fetch(url,{signal:active.signal,credentials:"omit",referrerPolicy:"no-referrer"});
    if(!response.ok)throw new Error("weather");
    const data=await response.json();
    if(controller===active && Number.isFinite(data.current?.temperature_2m)){temperature.value=Math.round(data.current.temperature_2m);code.value=data.current.weather_code;}else if(controller===active){failed.value=true;}
  }catch{if(controller===active)failed.value=true;}
  finally{window.clearTimeout(timer);if(controller===active)busy.value=false;}
}
watch(city,load);onMounted(load);onUnmounted(()=>controller?.abort());
</script>
<template>
  <div class="weather-widget"><AppIcon name="sun" class="weather-sun" :size="22" /><div><div class="weather-value" aria-live="polite"><strong v-if="temperature !== undefined">{{ temperature }}°</strong><span>{{ busy ? '读取天气…' : failed ? '天气暂不可用' : label }}</span><button v-if="failed" class="identity-link" aria-label="重试天气" @click="load"><AppIcon name="refresh" :size="13" /></button></div><div class="weather-city"><select v-model="city" aria-label="天气城市"><option v-for="item in cities" :key="item.name">{{ item.name }}</option></select><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></div></div></div>
</template>
<style scoped>
/* 小体量天气作为页头点缀，服务异常显示真实状态，不使用虚构温度回填。 */
.weather-widget{display:flex;align-items:center;gap:10px}.weather-sun{color:var(--rs-warning)}.weather-value{display:flex;align-items:center;gap:5px;font-size:12px;min-height:22px}.weather-value strong{font-size:17px;font-weight:500}.weather-city{display:flex;gap:5px;align-items:center}.weather-city select{max-width:74px;padding:0;border:0;background:transparent;font-size:10px;color:var(--rs-text-secondary)}.weather-city a{color:var(--rs-text-secondary);font-size:9px;text-decoration:none}.weather-value button{padding:2px;min-height:24px}
</style>
