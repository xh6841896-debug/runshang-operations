<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { raceApi, type RaceScreen, type RaceSession } from "../../api/races";

/** 本地选图先预览，明确应用后才上传到指定屏；临时对象地址在换图或关闭面板时释放。 */
const props=defineProps<{session:RaceSession;backgrounds:{left:string;right:string};disabled:boolean}>();
const emit=defineEmits<{saved:[session:RaceSession];busy:[value:boolean]}>();
const policy=ref<Awaited<ReturnType<typeof raceApi.policy>>>(), error=ref(""), uploading=ref(false);
const drafts=ref<Partial<Record<RaceScreen,{file:File;url:string}>>>({});
function select(screen:RaceScreen,event:Event) {
  const file=(event.target as HTMLInputElement).files?.[0]; if(!file) return; error.value="";
  if(!['image/png','image/jpeg'].includes(file.type) || file.size>(policy.value?.maxBytes || 0)) { error.value='请选择容量限制内的 PNG 或 JPG 图片。'; return; }
  if(drafts.value[screen]) URL.revokeObjectURL(drafts.value[screen]!.url);
  drafts.value[screen]={file,url:URL.createObjectURL(file)};
}
async function apply(screen:RaceScreen,clear=false) {
  if(uploading.value || props.disabled) return;
  const draft=drafts.value[screen]; if(!clear && !draft) return;
  uploading.value=true; emit('busy',true); error.value="";
  try {
    emit('saved',clear ? await raceApi.clearBackground(props.session.id,screen,props.session.revision) : await raceApi.upload(props.session.id,screen,props.session.revision,draft!.file));
    if(draft) URL.revokeObjectURL(draft.url); delete drafts.value[screen];
  } catch(cause) { error.value=cause instanceof Error ? cause.message : '背景应用失败，请重试。'; }
  finally { uploading.value=false; emit('busy',false); }
}
onMounted(async()=>{ try { policy.value=await raceApi.policy(); } catch { error.value='文件服务状态暂时无法读取。'; } });
onBeforeUnmount(()=>{ Object.values(drafts.value).forEach(draft=>URL.revokeObjectURL(draft.url)); });
</script>
<template><section class="race-background-panel"><div class="race-section-heading"><h2>{{ $t("两侧主视觉") }}</h2><span>{{ $t("分别设置背景，比赛内容同步") }}</span></div><p class="race-help">{{ $t("上传已裁剪好的图片，建议 1280 × 1152；图片按比例完整显示。更换背景保留成绩。") }}</p>
  <p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><p v-if="policy && !policy.available" role="status" class="race-help">{{ $t("私有文件服务尚未就绪，暂不可上传主视觉；默认背景仍可播放。") }}</p>
  <div class="race-background-grid"><article v-for="screen in (['left','right'] as const)" :key="screen"><h3>{{ screen==='left' ? $t("1 号屏 · 左侧背景") : $t("3 号屏 · 右侧背景") }}</h3><div class="race-background-preview"><img v-if="drafts[screen]?.url || backgrounds[screen]" :src="drafts[screen]?.url || backgrounds[screen]" :alt="(screen==='left'?'1':'3')+$t('号屏背景预览')" /><span v-else>{{ $t("默认蓝金背景") }}</span></div>
    <label class="race-background-file">{{ $t("选择") }}{{ screen==='left'?'1':'3' }}{{ $t("号屏图片") }}<input type="file" accept="image/png,image/jpeg" :disabled="disabled || uploading || !policy?.available" @change="select(screen,$event)" /></label><p class="race-help">{{ drafts[screen]?.file.name || $t("尚未选择新图片") }}</p>
    <div class="identity-actions"><button class="primary-action" :disabled="disabled || uploading || !drafts[screen]" @click="apply(screen)">{{ $t("应用到 ") }}{{ screen==='left'?'1':'3' }}{{ $t(" 号屏") }}</button><button class="secondary-action" :disabled="disabled || uploading || !(screen==='left'?session.state.leftBackground:session.state.rightBackground)" @click="apply(screen,true)">{{ $t("恢复默认") }}</button></div>
  </article></div><p v-if="policy?.available" class="race-help">{{ $t("单张不超过 ") }}{{ Math.floor(policy.maxBytes/1024/1024) }}{{ $t(" MB，像素不超过 ") }}{{ Math.floor(policy.maxImagePixels/10000) }}{{ $t(" 万。图片经扫描后进入私有存储。") }}</p>
</section></template>
