<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import { apiRequest } from "../../api/http";
import type { VenueDocument } from "../../venue/layout";

/** 渲染提交当前米制快照；浏览器只轮询持久化任务，FC地址、令牌和私有对象键均留在后端。 */
const props=defineProps<{document:VenueDocument;venueId:string|null;project:string;activity:string;editable:boolean;disabled:boolean}>();
interface Job {id:string;status:"QUEUED"|"RUNNING"|"SUCCEEDED"|"FAILED";message:string;createdAt:string;imageAvailable:boolean;metadata:Record<string,unknown>|null}
const available=ref(false),jobs=ref<Job[]>([]),error=ref(""),busy=ref(false),image=ref("");
const automatic=ref(true),x=ref(1),y=ref(1),targetX=ref(6),targetY=ref(8),eyeHeight=ref(1.6);
let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,version=0;
const statusNames={QUEUED:"等待渲染",RUNNING:"正在云端渲染",SUCCEEDED:"图片已保存",FAILED:"需核对云端记录"};
async function load() {
  clearTimeout(timer);const current=version;
  if(!props.venueId)return;
  try {
    available.value=await apiRequest<boolean>("/venue-render/available");
    const query=new URLSearchParams({venueId:props.venueId});if(props.project){query.set("project",props.project);query.set("activity",props.activity);}
    const result=await apiRequest<Job[]>(`/venue-render/jobs?${query}`);
    if(disposed || current!==version)return;
    jobs.value=result;
    if(result.some(job=>job.status==="QUEUED"||job.status==="RUNNING"))timer=setTimeout(load,3000);
  }catch{if(current===version)error.value="暂时无法读取渲染任务，请稍后刷新。";}
}
watch(()=>[props.venueId,props.project,props.activity],()=>{version++;image.value="";jobs.value=[];error.value="";void load();},{immediate:true});
onBeforeUnmount(()=>{disposed=true;version++;clearTimeout(timer);});
async function submit() {
  if(busy.value || !props.editable || props.disabled || !available.value)return;
  busy.value=true;error.value="";
  const current=version;
  try {
    const camera=automatic.value?null:{x:x.value,y:y.value,targetX:targetX.value,targetY:targetY.value,eyeHeight:eyeHeight.value};
    await apiRequest("/venue-render/jobs",{method:"POST",body:JSON.stringify({id:crypto.randomUUID(),venueId:props.venueId,project:props.project||null,activity:props.activity||null,document:props.document,camera})});
    if(current===version)await load();
  }catch(cause){if(current===version)error.value=cause instanceof Error?cause.message:"任务提交结果未确认，请先刷新任务列表，不要重复点击。";}
  finally{busy.value=false;}
}
async function show(job:Job) {
  const current=version;
  try{const url=await apiRequest<string>(`/venue-render/jobs/${job.id}/image`);if(current===version)image.value=url;}
  catch{if(current===version)error.value="图片读取失败，请刷新后重试。";}
}
</script>

<template>
  <section class="venue-render" :aria-label="$t('云端写实效果图')">
    <h3>{{ $t('云端写实效果图') }}</h3>
    <p>{{ $t('使用当前完整墙高和桌椅布置；桌布、饰面与照明为方案设定。效果图不使用剖切低墙。') }}</p>
    <p v-if="!available">{{ $t('云端渲染尚未配置。') }}</p>
    <template v-if="editable && available">
      <label class="editor-check"><input v-model="automatic" type="checkbox" />{{ $t('自动选择人眼机位（1.6米）') }}</label>
      <div v-if="!automatic" class="render-camera">
        <label>{{ $t('镜头X(m)') }}<input v-model.number="x" type="number" min="0" step=".1" /></label>
        <label>{{ $t('镜头Y(m)') }}<input v-model.number="y" type="number" min="0" step=".1" /></label>
        <label>{{ $t('目标X(m)') }}<input v-model.number="targetX" type="number" min="0" step=".1" /></label>
        <label>{{ $t('目标Y(m)') }}<input v-model.number="targetY" type="number" min="0" step=".1" /></label>
        <label>{{ $t('人眼高度(m)') }}<input v-model.number="eyeHeight" type="number" min="1.2" max="2" step=".1" /></label>
      </div>
      <button class="primary-action" type="button" :disabled="busy||disabled||document.room.estimated||!document.room.geometry||jobs.some(job=>job.status==='QUEUED'||job.status==='RUNNING')" @click="submit">{{ $t(busy?'正在提交…':'生成一张写实图') }}</button>
      <small>{{ $t(disabled?'请先应用图纸识别草稿。':document.room.estimated?'请先校准实际尺寸。':'首轮只提交一张，核对实际CU用量后再继续。') }}</small>
    </template>
    <button class="secondary-action" type="button" @click="load">{{ $t('刷新渲染任务') }}</button>
    <p v-if="error" class="editor-error" role="alert">{{ $t(error) }}</p>
    <ul><li v-for="job in jobs" :key="job.id">{{ $t(statusNames[job.status]) }} · {{ new Date(job.createdAt).toLocaleString() }} <span>{{ job.message }}</span><button v-if="job.imageAvailable" class="secondary-action" @click="show(job)">{{ $t('查看已保存图片') }}</button><small v-if="job.metadata?.['x-fc-request-id']">FC {{ job.metadata['x-fc-request-id'] }}</small></li></ul>
    <img v-if="image" :src="image" :alt="$t('当前方案的云端写实效果图')" referrerpolicy="no-referrer" />
  </section>
</template>

<style scoped>
/* 使用管理端现有样式变量，渲染区独立于实时三维视角，不影响编辑器拖动操作。 */
.venue-render{padding:16px;border-top:1px solid var(--rs-border);font-size:var(--rs-font-size-body)}
.venue-render h3{margin:0 0 8px}.venue-render p{margin:8px 0}.venue-render button{margin:4px 8px 4px 0}.venue-render small{display:block;color:var(--rs-text-secondary)}
.venue-render img{max-width:100%;height:auto}.venue-render ul{padding-left:20px}.render-camera{display:flex;flex-wrap:wrap;gap:8px}.render-camera input{display:block;width:110px}
</style>
