<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { apiRequest } from "../../api/http";
import type { VenueDocument } from "../../venue/layout";

/** 渲染提交当前米制快照；浏览器只轮询持久化任务，FC地址、令牌和私有对象键均留在后端。 */
const props=defineProps<{document:VenueDocument;venueId:string|null;project:string;activity:string;editable:boolean;disabled:boolean}>();
const emit=defineEmits<{model:[]}>();
interface Job {id:string;status:"QUEUED"|"RUNNING"|"SUCCEEDED"|"FAILED";message:string;createdAt:string;imageAvailable:boolean;metadata:Record<string,unknown>|null}
interface Availability {available:boolean;message:string}
const availability=ref<Availability>({available:false,message:"正在检查云端渲染状态…"}),jobs=ref<Job[]>([]),error=ref(""),busy=ref(false),image=ref("");
const automatic=ref(true),x=ref(1),y=ref(1),targetX=ref(6),targetY=ref(8),eyeHeight=ref(1.6);
let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,version=0;
const statusNames={QUEUED:"等待渲染",RUNNING:"正在云端渲染",SUCCEEDED:"图片已保存",FAILED:"需核对云端记录"};
// 入口保持可见，用具体条件解释不可提交的原因；服务端仍独立校验权限、比例和计费额度。
const modelIncomplete=computed(()=>props.disabled||props.document.room.estimated||!props.document.room.geometry);
const submissionReason=computed(()=>!props.editable?"当前方案只读，不能提交渲染。":!availability.value.available?availability.value.message:
  props.disabled?"请先应用或取消建模草稿，再提交渲染。":props.document.room.estimated?"请先在建模阶段校准实际尺寸。":
  !props.document.room.geometry?"请先在建模阶段完成场地轮廓。":jobs.value.some(job=>job.status==='QUEUED'||job.status==='RUNNING')?"已有任务处理中，完成后可查看结果。":"");
async function load() {
  clearTimeout(timer);const current=version;
  if(!props.venueId)return;
  try {
    const query=new URLSearchParams({venueId:props.venueId});if(props.project){query.set("project",props.project);query.set("activity",props.activity);}
    const [status,result]=await Promise.all([apiRequest<Availability>("/venue-render/status"),apiRequest<Job[]>(`/venue-render/jobs?${query}`)]);
    if(disposed || current!==version)return;
    availability.value=status;jobs.value=result;error.value="";
    if(result.some(job=>job.status==="QUEUED"||job.status==="RUNNING"))timer=setTimeout(load,3000);
  }catch{if(current===version){availability.value={available:false,message:"暂时无法确认渲染状态，请刷新后再提交。"};error.value="暂时无法读取渲染任务，请稍后刷新。";}}
}
watch(()=>[props.venueId,props.project,props.activity],()=>{version++;image.value="";jobs.value=[];error.value="";availability.value={available:false,message:"正在检查云端渲染状态…"};void load();},{immediate:true});
onBeforeUnmount(()=>{disposed=true;version++;clearTimeout(timer);});
async function submit() {
  if(busy.value || submissionReason.value)return;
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
    <h2>{{ $t('云端写实效果图') }}</h2>
    <p class="editor-hint">{{ $t('确认尺寸与摆放后，提交当前方案生成一张效果图。渲染在后台继续，可稍后返回查看。') }}</p>
    <p class="render-availability" role="status">{{ $t(availability.message) }}</p>
    <template v-if="editable">
      <label class="editor-check"><input v-model="automatic" type="checkbox" />{{ $t('自动选择人眼机位（1.6米）') }}</label>
      <details v-if="!automatic"><summary>{{ $t('手动设置机位') }}</summary><div class="render-camera">
        <label>{{ $t('镜头X(m)') }}<input v-model.number="x" type="number" min="0" step=".1" /></label>
        <label>{{ $t('镜头Y(m)') }}<input v-model.number="y" type="number" min="0" step=".1" /></label>
        <label>{{ $t('目标X(m)') }}<input v-model.number="targetX" type="number" min="0" step=".1" /></label>
        <label>{{ $t('目标Y(m)') }}<input v-model.number="targetY" type="number" min="0" step=".1" /></label>
        <label>{{ $t('人眼高度(m)') }}<input v-model.number="eyeHeight" type="number" min="1.2" max="2" step=".1" /></label>
      </div></details>
    </template>
    <button class="primary-action" type="button" :disabled="busy||!!submissionReason" @click="submit">{{ $t(busy?'正在提交…':'提交云端渲染') }}</button>
    <small v-if="submissionReason">{{ $t(submissionReason) }}</small>
    <small v-else>{{ $t('本次提交一张效果图，使用当前完整墙高、家具和桌布；实际云端用量以服务账单为准。') }}</small>
    <button v-if="editable && modelIncomplete" class="secondary-action" type="button" @click="emit('model')">{{ $t('返回建模完善场地') }}</button>
    <button class="secondary-action" type="button" @click="load">{{ $t('刷新渲染任务') }}</button>
    <p v-if="error" class="editor-error" role="alert">{{ $t(error) }}</p>
    <h3>{{ $t('渲染记录') }}</h3><p v-if="!jobs.length" class="editor-hint">{{ $t('暂无渲染记录。提交后会在这里显示进度和结果。') }}</p>
    <ul><li v-for="job in jobs" :key="job.id">{{ $t(statusNames[job.status]) }} · {{ new Date(job.createdAt).toLocaleString() }} <span>{{ job.message }}</span><button v-if="job.imageAvailable" class="secondary-action" @click="show(job)">{{ $t('查看已保存图片') }}</button><details v-if="job.metadata?.['x-fc-request-id']"><summary>{{ $t('任务排查信息') }}</summary><small>FC {{ job.metadata['x-fc-request-id'] }}</small></details></li></ul>
    <img v-if="image" :src="image" :alt="$t('当前方案的云端写实效果图')" referrerpolicy="no-referrer" />
  </section>
</template>

<style scoped>
/* 使用管理端现有样式变量，渲染区独立于实时三维视角，不影响编辑器拖动操作。 */
.venue-render{font-size:var(--rs-font-size-body)}
.venue-render h2{margin:0 0 8px;font-size:16px}.venue-render h3{margin:20px 0 8px}.venue-render p{margin:8px 0}.venue-render button{margin:4px 8px 4px 0}.venue-render small{display:block;color:var(--rs-text-secondary);line-height:1.8}
.render-availability{padding:10px;background:var(--rs-surface-soft);border:1px solid var(--rs-border);border-radius:6px}
.venue-render img{max-width:100%;height:auto}.venue-render ul{padding-left:20px}.render-camera{display:flex;flex-wrap:wrap;gap:8px}.render-camera input{display:block;width:110px}
</style>
