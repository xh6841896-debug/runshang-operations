<script setup lang="ts">
import { computed, watch } from 'vue';
import { useRaceOutputProbe } from '../../composables/useRaceOutputProbe';
import type { RaceOutputMetrics } from '../../composables/useRaceOutputProbe';

/** 播放电脑自行检测，人工选择是否用于校准草稿；热插拔或缩放变化不自动覆盖已保存的两屏配置。 */
defineProps<{canAdapt:boolean}>();
const emit=defineEmits<{adapt:[width:number,height:number];metrics:[value:RaceOutputMetrics]}>();
const {metrics,screens,message,busy,detect,detectScreens}=useRaceOutputProbe();
watch(metrics,value=>{if(value)emit('metrics',value);});
const estimate=computed(()=>metrics.value?{width:Math.round(metrics.value.viewportWidth*metrics.value.pixelRatio),height:Math.round(metrics.value.viewportHeight*metrics.value.pixelRatio)}:undefined);
function measure(){detect();}
function adapt(){if(estimate.value)emit('adapt',Math.max(320,Math.min(16384,estimate.value.width)),Math.max(240,Math.min(16384,estimate.value.height)));}
</script>
<template><details class="race-output-diagnostics"><summary>{{ $t('播放电脑输出检测') }}</summary><p>{{ $t('请在连接 HDMI 的播放电脑上操作。以下为浏览器检测值，不能代替 LED 处理器映射和实屏确认。') }}</p><div class="diagnostic-actions"><button type="button" class="secondary-action" @click="measure">{{ $t('检测当前输出') }}</button><button type="button" class="secondary-action" :disabled="busy" @click="detectScreens">{{ $t('检测多显示器') }}</button><button v-if="canAdapt && estimate" type="button" class="secondary-action" @click="adapt">{{ $t('将视口尺寸用于校准草稿') }}</button></div><dl v-if="metrics"><div><dt>{{ $t('页面视口') }}</dt><dd>{{ metrics.viewportWidth }} × {{ metrics.viewportHeight }} CSS px</dd></div><div><dt>{{ $t('浏览器感知屏幕') }}</dt><dd>{{ metrics.screenWidth }} × {{ metrics.screenHeight }} CSS px</dd></div><div><dt>{{ $t('设备像素比') }}</dt><dd>{{ metrics.pixelRatio }}</dd></div><div><dt>{{ $t('视口像素估算') }}</dt><dd>{{ estimate?.width }} × {{ estimate?.height }}</dd></div></dl><ul v-if="screens.length"><li v-for="(screen,index) in screens" :key="index">{{ screen.label }} · {{ screen.width }} × {{ screen.height }} CSS px · {{ screen.left }}, {{ screen.top }}</li></ul><p v-if="message" role="status">{{ $t(message) }}</p><p class="race-help">{{ $t('如果处理器把三块 LED 合并成一个 HDMI 输入，这里可能只列出一个显示设备。保存的画布和元素位置不会随检测自动改变。') }}</p></details></template>
<style scoped>
/* 检测集中在播放检查区，折叠后不干扰正式播放；设备名称只在本机显示，不上传显示器标识。 */
.race-output-diagnostics{margin-top:14px;border:1px solid var(--rs-border);border-radius:9px;padding:12px;background:var(--rs-surface);color:var(--rs-text)}summary{cursor:pointer;font-weight:600}.diagnostic-actions{display:flex;flex-wrap:wrap;gap:10px}dl{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}dl>div{padding:10px;background:var(--rs-bg);border-radius:7px}dt{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}dd{margin:6px 0 0;font-variant-numeric:tabular-nums}p,li{font-size:var(--rs-font-size-body);line-height:1.8}@media(max-width:700px){dl{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
