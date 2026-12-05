<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { ApiError, apiRequest } from "../../api/http";
import type { VenueDocument } from "../../venue/layout";
import VenueProgressBar from './VenueProgressBar.vue';
import VenueCameraPicker from "./VenueCameraPicker.vue";
import { cameraIssue, initialCamera, type VenueCamera } from "../../venue/camera";
import { copyDocument, newId } from "../../venue/layout";

/** 渲染提交当前米制快照；浏览器只轮询持久化任务，FC地址、令牌和私有对象键均留在后端。 */
const props=withDefaults(defineProps<{document:VenueDocument;venueId:string|null;project:string;activity:string;editable:boolean;disabled:boolean;active?:boolean}>(),{active:true});
const emit=defineEmits<{model:[];camera:[value:VenueCamera|null];change:[document:VenueDocument]}>();
interface Job {id:string;status:"QUEUED"|"RUNNING"|"SUCCEEDED"|"FAILED";message:string;createdAt:string;imageAvailable:boolean;canResume?:boolean;metadata:Record<string,unknown>|null}
interface Availability {available:boolean;message:string;maxObjects?:number}
const availability=ref<Availability>({available:false,message:"正在检查云端渲染状态…"}),jobs=ref<Job[]>([]),error=ref(""),busy=ref(false),image=ref("");
const pendingSubmission=shallowRef<{id:string;body:string}>();
const submissionScope=computed(()=>JSON.stringify([props.venueId,props.project,props.activity]));
watch(submissionScope,()=>{pendingSubmission.value=undefined;});
const downloading=ref(""),imageJob=ref("");
const resultPane=ref<HTMLElement>();
const storage=ref<{assets:number;assetBytes:number;images:number;imageBytes:number;unknownImages:number}>(),storageError=ref('');
/** 空间信息按需读取，保持场地/活动授权范围；统计失败不阻断已有图片的查看与下载。 */
async function loadStorage(){
  if(!props.venueId)return;const current=version;storageError.value='';
  const query=new URLSearchParams({venueId:props.venueId,...(props.project?{project:props.project,activity:props.activity}:{})});
  try{const result=await apiRequest<NonNullable<typeof storage.value>>(`/venue-render/storage?${query}`);if(current===version)storage.value=result;}
  catch{if(current===version)storageError.value='空间统计暂不可用，请重新展开重试。';}
}
const automatic=ref(false),camera=ref(initialCamera(props.document));
const cameraName=ref('机位 1'),chosenCamera=ref('');
function rememberCamera(){
  if(cameraError.value||!cameraName.value.trim()||!props.editable||props.disabled)return;
  const doc=copyDocument(props.document),views=doc.cameras??[];
  if(views.length>=20&&!views.some(v=>v.id===chosenCamera.value)){error.value='最多保存20个机位';return;}
  const value={id:chosenCamera.value||newId(),name:cameraName.value.trim().slice(0,60),camera:copyDocument(camera.value)},index=views.findIndex(v=>v.id===value.id);
  if(index>=0)views[index]=value;else views.push(value);doc.cameras=views;chosenCamera.value=value.id;emit('change',doc);
}
function useCamera(){const view=props.document.cameras?.find(v=>v.id===chosenCamera.value);if(view){camera.value=copyDocument(view.camera);cameraName.value=view.name;automatic.value=false;}}
function removeCamera(){const doc=copyDocument(props.document);doc.cameras=doc.cameras?.filter(v=>v.id!==chosenCamera.value);chosenCamera.value='';emit('change',doc);}
function setAppearance(value:Partial<NonNullable<VenueDocument["room"]["appearance"]>>){const doc=copyDocument(props.document);doc.room.appearance={floor:"#b6a999",wall:"#e6dfd2",light:"warm",exterior:"neutral",...doc.room.appearance,...value};emit("change",doc);}
const cameraError=computed(()=>automatic.value?"":cameraIssue(camera.value,props.document));
watch(()=>props.venueId,()=>{camera.value=initialCamera(props.document);});
watch([camera,automatic,cameraError,()=>props.active],()=>emit("camera",props.active!==false&&!automatic.value&&!cameraError.value?camera.value:null),{deep:true,immediate:true});
// 离开渲染页停止浏览器轮询；重新进入时读取最新状态，服务端任务独立继续。
const localRuntime=["localhost","127.0.0.1","[::1]"].includes(window.location.hostname);
let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,version=0;
// 阶段只来自服务端持久化事实；GPU等待期间不以计时器推算完成比例。
const renderSteps=['排队','云端渲染','扫描图片','保存图片','完成'];
function renderPhase(job:Job){
  if(job.status==='SUCCEEDED')return 4;if(job.status==='QUEUED')return 0;
  const phase=job.metadata?.phase;
  return phase==='SCAN'?2:phase==='STORE'||phase==='SAVE'?3:phase==='CACHE'?2:1;
}
function renderProgress(job:Job){return job.status==='SUCCEEDED'?5:job.status==='FAILED'?renderPhase(job):undefined;}
const statusNames={QUEUED:"等待渲染",RUNNING:"正在云端渲染",SUCCEEDED:"图片已保存",FAILED:"需核对云端记录"};
// 入口保持可见，用具体条件解释不可提交的原因；服务端仍独立校验权限、比例和计费额度。
const modelIncomplete=computed(()=>props.disabled||props.document.room.estimated||!props.document.room.geometry);
// 使用后端公布的场景上限，兼容还未返回该字段的 300 件版本；桌签不进入实际渲染快照。
const maxObjects=computed(()=>availability.value.maxObjects??300);
const renderObjects=computed(()=>props.document.objects.filter(item=>item.type!=='NAMEPLATE').length);
const limitReason=computed(()=>renderObjects.value>maxObjects.value
  ? '当前有 '+renderObjects.value+' 件可渲染物品，云端上限为 '+maxObjects.value+' 件。请减少 '+(renderObjects.value-maxObjects.value)+' 件后再提交。'
  : '');
const submissionReason=computed(()=>!props.editable?"当前方案只读，不能提交渲染。":jobs.value.some(job=>job.canResume)?"有图片等待扫描保存，请先处理该任务，无需再次渲染。":!availability.value.available?availability.value.message:
  props.disabled?"请先应用或取消建模草稿，再提交渲染。":props.document.room.estimated?"请先在建模阶段校准实际尺寸。":
  !props.document.room.geometry?"请先在建模阶段完成场地轮廓。":limitReason.value||cameraError.value|| (jobs.value.some(job=>job.status==='QUEUED'||job.status==='RUNNING')?"已有任务处理中，完成后可查看结果。":""));
async function load() {
  clearTimeout(timer);const current=version;
  if(!props.venueId || props.active===false)return;
  try {
    const query=new URLSearchParams({venueId:props.venueId});if(props.project){query.set("project",props.project);query.set("activity",props.activity);}
    const [status,result]=await Promise.all([apiRequest<Availability>("/venue-render/status"),apiRequest<Job[]>(`/venue-render/jobs?${query}`)]);
    if(disposed || current!==version)return;
    availability.value=status;jobs.value=result;error.value="";
    if(result.some(job=>job.id===pendingSubmission.value?.id))pendingSubmission.value=undefined;
    if(result.some(job=>job.status==="QUEUED"||job.status==="RUNNING"))timer=setTimeout(load,3000);
  }catch{if(current===version){availability.value={available:false,message:"暂时无法确认渲染状态，请刷新后再提交。"};error.value="暂时无法读取渲染任务，请稍后刷新。";}}
}
watch(()=>[props.venueId,props.project,props.activity,props.active!==false],()=>{version++;image.value="";jobs.value=[];error.value="";availability.value={available:false,message:"正在检查云端渲染状态…"};void load();},{immediate:true});
onBeforeUnmount(()=>{disposed=true;version++;clearTimeout(timer);});
async function submit() {
  const retry=pendingSubmission.value;
  if(busy.value || !props.venueId || !props.editable || (!retry && submissionReason.value))return;
  busy.value=true;error.value="";
  const current=version;
  // 网络断开可能发生在计费任务已经入队之后。同一场地重试原编号和原快照，即使用户改过机位。
  const id=retry?.id??crypto.randomUUID();
  const submission=retry??{id,body:JSON.stringify({id,venueId:props.venueId,project:props.project||null,activity:props.activity||null,document:props.document,camera:automatic.value?null:camera.value,cameraName:automatic.value?'自动机位':cameraName.value})};
  pendingSubmission.value=submission;
  try {
    await apiRequest("/venue-render/jobs",{method:"POST",body:submission.body});
    if(pendingSubmission.value===submission)pendingSubmission.value=undefined;
    if(current===version)await load();
  }catch(cause){
    const rejected=!retry && cause instanceof ApiError && cause.status>=400 && cause.status<500 && cause.status!==408;
    if(rejected && pendingSubmission.value===submission)pendingSubmission.value=undefined;
    if(current===version)error.value=cause instanceof Error?cause.message:"任务提交结果未确认，请刷新渲染任务或重试上一张。";
  }
  finally{busy.value=false;}
}
/** 只重排原任务的本机处理，不发送方案或创建新的云端渲染。 */
async function resume(job:Job) {
  if(busy.value || !props.editable)return;
  busy.value=true;error.value="";const current=version;
  try{await apiRequest(`/venue-render/jobs/${job.id}/resume`,{method:"POST"});if(current===version)await load();}
  catch(cause){if(current===version)error.value=cause instanceof Error?cause.message:"本机处理未提交，请刷新任务状态。";}
  finally{busy.value=false;}
}
async function show(job:Job) {
  const current=version;
  // 从较早的记录打开图片后回到预览位置，避免图片已载入却仍停留在列表底部。
  try{const url=await apiRequest<string>(`/venue-render/jobs/${job.id}/image`);if(current===version){image.value=url;imageJob.value=job.id;await nextTick();resultPane.value?.scrollTo({top:0});}}
  catch{if(current===version)error.value="图片读取失败，请刷新后重试。";}
}
/** 服务端附件响应让浏览器保存原始PNG，无需跨域读取图片或重新渲染。 */
async function saveImage(id:string) {
  if(downloading.value)return;downloading.value=id;error.value="";const current=version;
  try {
    const url=await apiRequest<string>(`/venue-render/jobs/${id}/download`);if(disposed||current!==version)return;
    const anchor=document.createElement('a');anchor.href=url;anchor.download=`场地效果图-${id}.png`;anchor.referrerPolicy='no-referrer';document.body.append(anchor);anchor.click();anchor.remove();
  }catch(cause){if(current===version)error.value=cause instanceof Error?cause.message:"图片下载未完成，请重试。";}
  finally{downloading.value="";}
}
</script>

<template>
  <section class="venue-render" :aria-label="$t('云端写实效果图')">
    <div ref="resultPane" class="render-result" tabindex="0" aria-label="效果图与渲染记录">
      <div v-show="!image" class="render-live-preview"><slot name="preview" /></div>
      <section v-if="image" class="render-saved-image"><header><h2>{{ $t('云端效果图') }}</h2><button class="secondary-action" type="button" :disabled="!!downloading" @click="saveImage(imageJob)">{{ $t(downloading?'正在准备下载…':'保存图片（PNG）') }}</button><button class="secondary-action" type="button" @click="image=''">{{ $t('返回三维预览') }}</button></header><img :src="image" :alt="$t('当前方案的云端写实效果图')" referrerpolicy="no-referrer" /></section>
      <section class="render-history" :aria-label="$t('渲染记录')"><header><h2>{{ $t('渲染记录') }} <small>{{ jobs.length }} 条</small></h2><button class="secondary-action" type="button" @click="load">{{ $t('刷新渲染任务') }}</button></header>
        <p v-if="!jobs.length" class="render-empty">{{ $t('暂无渲染记录，提交后在这里查看进度与结果。') }}</p>
        <!-- 成功图片只展示结果和下载；处理中与失败任务才展开阶段，避免历史记录被重复进度挤满。 -->
        <ul v-else class="render-job-list"><li v-for="job in jobs" :key="job.id" class="render-job-card" :data-status="job.status">
          <div class="render-job-main"><strong :data-status="job.status">{{ $t(statusNames[job.status]) }}</strong><time>{{ new Date(job.createdAt).toLocaleString() }}</time></div>
          <h3>{{ job.metadata?.cameraName || '自动机位' }}</h3>
          <div class="render-job-actions"><button v-if="job.imageAvailable" class="secondary-action" type="button" @click="show(job)">{{ $t('查看已保存图片') }}</button><button v-if="job.imageAvailable" class="secondary-action" type="button" :disabled="!!downloading" @click="saveImage(job.id)">{{ $t(downloading===job.id?'正在准备下载…':'保存图片（PNG）') }}</button></div>
          <div v-if="job.status!=='SUCCEEDED'" class="render-job-stages" :aria-label="'渲染任务阶段：'+renderSteps[renderPhase(job)]"><ol><li v-for="(step,index) in renderSteps" :key="step" :class="{complete:index<renderPhase(job),active:index===renderPhase(job)}">{{ step }}</li></ol><VenueProgressBar :label="job.status==='QUEUED'?'云端排队中':job.status==='RUNNING'?'正在'+renderSteps[renderPhase(job)]+'，完成比例未知':'渲染处理结果'" :value="renderProgress(job)" :max="5" :failed="job.status==='FAILED'" /><small v-if="job.status==='QUEUED'||job.status==='RUNNING'">{{ job.status==='QUEUED'?'任务已提交，等待处理':renderPhase(job)===1?'云端正在生成图片，完成比例暂不可用':'云端图片已返回，正在'+renderSteps[renderPhase(job)] }}</small></div>
          <p v-if="job.message&&job.status!=='SUCCEEDED'" class="render-job-message">{{ job.message }}</p>
          <button v-if="job.canResume&&editable" class="secondary-action" type="button" :disabled="busy" @click="resume(job)">{{ $t('重新扫描并保存') }}</button><small v-if="job.canResume">{{ $t('使用已返回图片，不会再次调用云端渲染。') }}</small>
          <details v-if="job.metadata?.sceneHash||job.metadata?.['x-fc-request-id']" class="render-job-details"><summary>{{ $t('任务详情') }}</summary><small v-if="job.metadata?.sceneHash">场景版本 {{ String(job.metadata.sceneHash).slice(0,8) }}</small><small v-if="job.metadata?.['x-fc-request-id']">FC {{ job.metadata['x-fc-request-id'] }}</small></details>
        </li></ul>
        <details @toggle="($event.target as HTMLDetailsElement).open&&loadStorage()"><summary>图片空间与保留规则</summary><p v-if="storage">素材 {{ storage.assets }} 张 · {{ (storage.assetBytes/1048576).toFixed(2) }} MB；效果图 {{ storage.images }} 张 · 已知大小 {{ (storage.imageBytes/1048576).toFixed(2) }} MB<span v-if="storage.unknownImages">（{{ storage.unknownImages }} 张历史图大小尚未计入）</span></p><p>成功图片保留；失败暂存保留30天，未引用素材保留7天。正式方案、模板及个人草稿引用的素材不会自动删除。</p><p v-if="storageError" role="status">{{ storageError }}</p></details>

      </section>
    </div>
    <aside class="render-settings" :aria-label="$t('渲染设置')">
      <!-- 参数独立滚动，提交与异常反馈固定在栏底，任何窗口高度都能找到入口。 -->
      <div class="render-settings-scroll">
      <h2>{{ $t('渲染设置') }}</h2><p class="render-scene-summary">{{ document.name }} · {{ document.room.height }} m · {{ $t('{0} / {1} 件可渲染物品',[renderObjects,maxObjects]) }}</p>
      <fieldset v-if="editable" :disabled="busy"><legend>{{ $t('拍摄机位') }}</legend><label class="editor-check"><input v-model="automatic" type="checkbox" />{{ $t('自动选择机位') }}</label>
        <template v-if="!automatic"><label class="camera-height">{{ $t('已保存机位') }}<select v-model="chosenCamera" @change="useCamera"><option value="">新机位</option><option v-for="view in document.cameras??[]" :key="view.id" :value="view.id">{{ view.name }}</option></select></label><label class="camera-height">{{ $t('机位名称') }}<input v-model="cameraName" maxlength="60" /></label><div class="render-camera-actions"><button class="secondary-action" type="button" :disabled="!!cameraError||!cameraName.trim()||disabled" @click="rememberCamera">{{ chosenCamera?$t('更新机位'):$t('保存机位到方案') }}</button><button v-if="chosenCamera" class="secondary-action" type="button" :disabled="disabled" @click="removeCamera">删除机位</button></div><VenueCameraPicker v-model="camera" :document="document" :disabled="busy" /><label class="camera-height">{{ $t('人眼高度(m)') }}<input v-model.number="camera.eyeHeight" type="number" min="1.2" :max="Math.min(2,document.room.height-.1)" step=".1" /></label><details><summary>{{ $t('精确坐标') }}</summary><div class="render-camera"><label v-for="(title,key) in {x:'镜头X(m)',y:'镜头Y(m)',targetX:'目标X(m)',targetY:'目标Y(m)'}" :key="key">{{ $t(title) }}<input v-model.number="camera[key]" type="number" min="0" step=".1" /></label></div></details><p v-if="cameraError" class="editor-error" role="alert">{{ $t(cameraError) }}</p></template>
      </fieldset>
      <fieldset v-if="editable" :disabled="busy||disabled" class="render-appearance"><legend>{{ $t('材质与环境') }}</legend><label class="camera-height">{{ $t('地面颜色') }}<input type="color" :value="document.room.appearance?.floor||'#b6a999'" @change="setAppearance({floor:($event.target as HTMLInputElement).value})" /></label><label class="camera-height">{{ $t('墙面颜色') }}<input type="color" :value="document.room.appearance?.wall||'#e6dfd2'" @change="setAppearance({wall:($event.target as HTMLInputElement).value})" /></label><label class="camera-height">{{ $t('室内光照') }}<select :value="document.room.appearance?.light||'warm'" @change="setAppearance({light:($event.target as HTMLSelectElement).value as 'warm'|'neutral'|'daylight'})"><option value="warm">暖光宴会厅</option><option value="neutral">中性会议厅</option><option value="daylight">日光展厅</option></select></label><label class="camera-height">{{ $t('门窗外环境') }}<select :value="document.room.appearance?.exterior||'neutral'" @change="setAppearance({exterior:($event.target as HTMLSelectElement).value as 'neutral'|'daylight'})"><option value="neutral">中性示意环境</option><option value="daylight">日光天空</option></select></label></fieldset>
      <small v-if="localRuntime">{{ $t('本机提交的渲染记录与图片保存在本机系统。') }}</small>
      <small>{{ $t('每次生成一张。换一个位置或朝向，可拍摄场景的其他区域；每次提交分别计费。') }}</small><small>{{ $t('当前为结构与布置效果。墙面、地面和灯光使用通用材质，真实装修需补充现场照片与材质。') }}</small>
      </div>
      <div class="render-submit"><button class="primary-action" type="button" :disabled="busy||!editable||(!pendingSubmission&&!!submissionReason)" @click="submit">{{ $t(busy?'正在提交…':pendingSubmission?'重试提交上一张':'提交云端渲染') }}</button>
        <p v-if="pendingSubmission&&!busy" role="status">{{ $t('上一张的提交结果待确认。可刷新任务列表，或按原方案和机位重试。') }}</p>
        <p v-else-if="submissionReason && submissionReason!==cameraError" role="status">{{ $t(submissionReason) }}</p><p v-else-if="!submissionReason">{{ $t('渲染在后台继续，可稍后返回查看。') }}</p>
        <button v-if="editable && modelIncomplete" class="secondary-action" type="button" @click="emit('model')">{{ $t('返回建模完善场地') }}</button>
      <p v-if="error" class="editor-error" role="alert">{{ $t(error) }}</p></div>
    </aside>
  </section>
</template>

<style scoped>
/* 两栏各自滚动，提交区留在设置栏底部；历史使用紧凑结果卡片，不重复成功任务的过程。 */
.venue-render{display:grid;grid-template-columns:minmax(0,1fr) 320px;grid-template-rows:minmax(0,1fr);gap:24px;font-size:var(--rs-font-size-body);align-items:stretch}
.render-result,.render-settings{min-width:0;min-height:0}.render-result{overflow:auto;overscroll-behavior:contain}
.render-settings{display:flex;flex-direction:column;padding:0;border:1px solid var(--rs-border);border-radius:8px;background:var(--rs-surface,#fff);overflow:hidden}
.render-settings-scroll{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;padding:20px}
.venue-render h2{margin:0;font-size:16px}.render-scene-summary{color:var(--rs-text-secondary);line-height:1.8;margin:10px 0 20px;font-size:12px;overflow-wrap:anywhere}
.render-settings fieldset{border:0;border-top:1px solid var(--rs-border);margin:0;padding:18px 0}.render-settings legend{padding:0 8px 0 0;font-weight:600}.render-settings .editor-check{margin:0;line-height:1.8}
.render-camera{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}.render-camera label{min-width:0;color:var(--rs-text-secondary)}.render-camera input{box-sizing:border-box;width:100%;display:block;margin-top:6px;padding:8px;border:1px solid var(--rs-border);border-radius:5px;font:inherit;color:var(--rs-text);background:var(--rs-surface,#fff)}
.render-submit{flex:none;padding:16px 20px;border-top:1px solid var(--rs-border);background:#fff;box-shadow:0 -4px 14px #00000005}.render-submit>.primary-action{width:100%;padding:12px}.render-submit p{font-size:12px;line-height:1.6;margin:8px 0 0;color:var(--rs-text-secondary)}.render-submit p.editor-error{color:var(--rs-danger)}
.render-settings-scroll>small{display:block;font-size:11px;color:var(--rs-text-secondary);line-height:1.7;margin-top:8px}
.camera-height{display:flex;justify-content:space-between;align-items:center;font-size:13px;margin:16px 0}.camera-height input{width:70px;padding:7px;border:1px solid var(--rs-border);border-radius:5px;font:inherit}.render-settings details{font-size:13px}.render-settings summary{cursor:pointer}
.render-live-preview,.render-saved-image{border:1px solid var(--rs-border);border-radius:8px;overflow:hidden;background:var(--rs-surface,#fff)}
.render-saved-image header,.render-history>header{display:flex;align-items:center;flex-wrap:wrap;justify-content:space-between;gap:10px;padding:16px 20px}.render-saved-image img{display:block;width:100%;max-height:52vh;object-fit:contain;background:#edf0f2}
.render-history{padding-bottom:20px}.render-history h2 small{margin-left:8px;font-size:11px;font-weight:400;color:var(--rs-text-secondary)}
.render-empty{padding:12px 20px 28px;color:var(--rs-text-secondary);margin:0;line-height:1.8}.render-history .render-job-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));list-style:none;padding:0 20px;margin:0;gap:12px}
.render-job-card{min-width:0;padding:16px;border:1px solid var(--rs-border);border-radius:8px;background:#fff}.render-job-main{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}.render-job-main strong{font-size:11px;color:#667660}.render-job-main strong::before{content:'';display:inline-block;width:6px;height:6px;margin-right:6px;border-radius:50%;background:currentColor}.render-job-main [data-status=FAILED]{color:var(--rs-danger)}.render-job-main [data-status=RUNNING],.render-job-main [data-status=QUEUED]{color:#8c7044}.render-job-main time{color:var(--rs-text-secondary);font-size:11px}
.render-job-card h3{margin:14px 0 10px;font-size:14px;font-weight:600}.render-job-actions{display:flex;gap:8px;flex-wrap:wrap}.render-job-actions:empty{display:none}.render-job-message,.render-history details{font-size:12px;line-height:1.7;color:var(--rs-text-secondary)}.render-history>details{padding:0 20px;margin:18px 0 0}.render-job-details{margin-top:12px}.render-job-details small{display:block;overflow-wrap:anywhere}
.render-job-stages{margin-top:14px}.render-job-stages ol{display:flex;justify-content:space-between;list-style:none;margin:0 0 9px;padding:0;color:#999;font-size:10px}.render-job-stages .complete{color:#69775c}.render-job-stages .active{color:#6d5a3c;font-weight:600}.render-job-stages>small,.render-job-card>small{display:block;color:#888;font-size:11px;margin-top:7px}
@media(max-width:1000px){.venue-render{grid-template-columns:minmax(0,1fr) 280px;gap:16px}}
@media(max-width:700px){.venue-render{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto}.render-settings{order:-1}.render-camera{grid-template-columns:1fr 1fr}.render-settings-scroll{max-height:45dvh}.render-submit{position:sticky;bottom:0;z-index:1}}
</style>
