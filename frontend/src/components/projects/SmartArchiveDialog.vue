<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { apiRequest, uploadFile } from '../../api/http';
import { projectApi, type Project, type ProjectCatalog } from '../../api/projects';
import { activityApi, type Activity } from '../../api/activities';
import { materialApi, type MaterialCategory } from '../../api/materials';
import { useAuthStore } from '../../stores/auth';
import type { FilePolicy } from '../../files/upload';
import { analyzeSmartArchive, archiveImportId, archiveRoleNames, loadArchiveUpload, prepareArchivePhotos, recommendArchivePhotos, type SmartArchiveEntry, type SmartArchivePlan } from '../../files/smart-archive';
import { safeRelativePath, uploadLimit } from '../../files/upload';
import AppIcon from '../AppIcon.vue';
import PaginationControl from '../PaginationControl.vue';

/** 选整目录后自动整理，用户只确认整批摘要；每项继续使用历史归档的鉴权、幂等与定稿接口。 */
const props=defineProps<{projectId?:string;activityId?:string}>(),emit=defineEmits<{close:[];saved:[]}>();
const auth=useAuthStore(),policy=ref<FilePolicy>(),categories=ref<MaterialCategory[]>([]),projects=ref<Project[]>([]),activities=ref<Record<string,Activity[]>>({});
const plan=ref<SmartArchivePlan>(),projectId=ref(props.projectId || ''),activityId=ref(props.activityId || ''),date=ref(''),query=ref(''),photoCount=ref(0),publish=ref(auth.can('resource:manage')&&auth.can('resource:read'));
// 目标在点归档时才落库；同页补建，避免用户离开弹窗重新立项、创建活动。
const newProject=ref(false),newActivity=ref(false),projectName=ref(''),activityName=ref(''),typeId=ref(''),catalog=ref<ProjectCatalog>();
const filesInput=ref<HTMLInputElement>(),folderInput=ref<HTMLInputElement>(),restoreInput=ref<HTMLInputElement>();
const analyzing=ref(false),working=ref(false),stage=ref(''),current=ref(0),total=ref(0),error=ref(''),notice=ref(''),details=ref(false),filter=ref('keep'),page=ref(0),pageSize=ref(25);
const restoring=ref<RestoreRow[]>([]),resourceIds=ref<Record<string,string>>({}),manageable=ref<Record<string,boolean>>({});
let generation=0,disposed=false,controller:AbortController|undefined;
const busy=computed(()=>analyzing.value || working.value);
const all=computed(()=>plan.value?.entries || []),kept=computed(()=>all.value.filter(row=>row.decision==='keep'));
const counts=computed(()=>({keep:kept.value.length,skip:all.value.filter(row=>row.decision==='skip').length,duplicate:all.value.filter(row=>row.decision==='duplicate').length,review:all.value.filter(row=>row.decision==='review' || row.role==='COURSEWARE' && !row.speakerKey && row.decision==='keep').length}));
const filtered=computed(()=>all.value.filter(row=>filter.value==='review'?row.decision==='review'||row.role==='COURSEWARE'&&!row.speakerKey&&row.decision==='keep':row.decision===filter.value));
const visible=computed(()=>filtered.value.slice(page.value*pageSize.value,(page.value+1)*pageSize.value));
const sourceBytes=computed(()=>all.value.reduce((sum,row)=>sum+row.source.size,0)),uploadBytes=computed(()=>kept.value.reduce((sum,row)=>sum+(row.preparedSize ?? row.source.size),0));
const speakers=computed(()=>plan.value?.candidates.filter(item=>item.kind==='LECTURER') || []);
const pendingSpeakers=computed(()=>kept.value.filter(row=>row.role==='COURSEWARE' && !row.speakerKey).length);
const usedCandidates=computed(()=>plan.value?.candidates.filter(item=>item.kind==='VENUE' || kept.value.some(row=>row.role==='COURSEWARE' && row.speakerKey===item.key)) || []);
const readyToSave=computed(()=>!!policy.value?.available && !busy.value && kept.value.some(row=>row.status!=='saved') && (newProject.value?!!projectName.value.trim()&&!!typeId.value:kept.value.every(row=>!!(row.projectId||projectId.value)&&manageable.value[row.projectId||projectId.value]!==false)) && (!newActivity.value||!!activityName.value.trim()&&!!date.value) && kept.value.every(row=>row.categoryId&&(row.date || date.value)));
const sizes=(bytes:number)=>bytes>=1024**3?`${(bytes/1024**3).toFixed(2)} GiB`:`${(bytes/1024**2).toFixed(2)} MiB`;
const summaryKinds=['keep','skip','duplicate','review'] as const;
const resourceWarning=ref('');
const labels:Record<string,string>={keep:'自动保留',skip:'自动排除',duplicate:'合并重复',review:'待处理'};
const statuses:Record<SmartArchiveEntry['status'],string>={ready:'待归档',uploading:'正在上传',saved:'已归档',failed:'失败，可重试',cancelled:'已取消，请核对结果'};
const targetSummary=computed(()=>!newProject.value&&new Set(kept.value.map(row=>row.projectId).filter(Boolean)).size>1?'恢复清单中的多个项目（保留原归属）':`${newProject.value?projectName.value:projects.value.find(p=>p.id===projectId.value)?.name||'请选择项目'} / ${newActivity.value?activityName.value:(activities.value[projectId.value]||[]).find(a=>a.id===activityId.value)?.name||'项目级材料（不关联具体活动）'}`);
function uploadStatus(row:SmartArchiveEntry){return row.status==='uploading'?(row.progress>=100?'文件已发送，正在校验和保存':`正在上传 ${row.progress}%${row.bytesPerSecond?` · ${(row.bytesPerSecond/1024).toFixed(0)} KB/s`:''}`):statuses[row.status];}
function chooseFilter(value:string){filter.value=value;page.value=0;details.value=true;}
async function loadProjects(){error.value='';try{projects.value=(await projectApi.list(query.value,'',0,50)).items;if(projectId.value&&!projects.value.some(item=>item.id===projectId.value))projects.value.unshift(await projectApi.detail(projectId.value));}catch(cause){error.value=cause instanceof Error?cause.message:'项目目录读取失败。';}}
async function showProjects(){query.value='';await loadProjects();}
// 活动入口也可由名单、签到等模块启用，与项目详情保持一致，不漏掉旧项目的场次。
async function loadActivities(id:string){if(!id || activities.value[id])return;const project=await projectApi.detail(id);manageable.value[id]=project.canManage;activities.value[id]=project.enabledModules.some(module=>['activities','lecturers','roster','attendance','evaluation'].includes(module))?await activityApi.list(id):[];}
function categoryFor(row:SmartArchiveEntry){
  const names=row.role==='PHOTO'?['现场照片']:row.role==='PLAN'?['项目方案']:row.role==='PUBLICITY'?['成果文件','现场物料图片']:row.role==='COURSEWARE'?['讲师课件','课件','成果文件']:row.role==='RECORD'&&/签到/.test(row.source.path)?['签到表','过程记录']:['过程记录','成果文件'];
  return names.map(name=>categories.value.find(item=>item.status==='ACTIVE'&&item.name===name)?.id).find(Boolean)||categories.value.find(item=>item.status==='ACTIVE')?.id || '';
}
function assignTargets(){
  for(const row of all.value){
    if(row.materialId || row.status==='saved')continue;
    if(projectId.value){row.projectId=projectId.value;row.activityId=activityId.value;}
    row.categoryId ||= categoryFor(row);
    // 活动只以用户看到的整批选择为准，不能在后台偷偷给单个文件选择另一场。
  }
}
async function projectChanged(){activityId.value='';try{await loadActivities(projectId.value);matchActivity();assignTargets();}catch(cause){error.value=cause instanceof Error?cause.message:'活动目录读取失败。';}}
function matchActivity(){
  if(activityId.value||newActivity.value)return;const matches=(activities.value[projectId.value]||[]).filter(item=>all.value.length&&all.value.every(row=>row.source.path.includes(item.name)));
  if(matches.length===1)activityId.value=matches[0]!.id;
}
async function chooseNewProject(){
  try{newProject.value=!newProject.value;if(newProject.value){catalog.value ||= await projectApi.catalog();if(catalog.value.types.length===1)typeId.value=catalog.value.types[0]!.id;newActivity.value=true;}}
  catch(cause){newProject.value=false;error.value=cause instanceof Error?cause.message:'项目类型读取失败，请重试。';}
}
function applyRestore(){
  for(const row of all.value){const saved=restoring.value.find(item=>item.path===row.source.path&&item.sourceHash===row.sourceHash);if(!saved)continue;row.projectId=saved.projectId;row.activityId=saved.activityId;row.categoryId=saved.categoryId || row.categoryId;row.date=saved.date || row.date;row.materialId=undefined;row.sharedId=undefined;row.status='ready';}
    // 恢复后的单一归属同步到可见选择器，避免清单已有目标却被空选择框阻止继续。
    const projects=new Set(kept.value.map(row=>row.projectId).filter(Boolean));
    if(projects.size===1){projectId.value=[...projects][0]!;const activities=new Set(kept.value.map(row=>row.activityId));if(activities.size===1)activityId.value=[...activities][0]!;}
}
async function choose(files:File[]){
  if(working.value || !files.length)return;
  const version=++generation;controller?.abort();controller=new AbortController();const signal=controller.signal;
  analyzing.value=true;error.value='';notice.value='';resourceWarning.value='';resourceIds.value={};date.value='';page.value=0;
  const previous=plan.value;plan.value=undefined;await previous?.dispose();
  try{
    const next=await analyzeSmartArchive(files,{signal,photoCount:photoCount.value,progress:(name,index,count)=>{if(version===generation){stage.value=name;current.value=index;total.value=count;}}});
    if(disposed || version!==generation){await next.dispose();return;}plan.value=next;
    await prepareArchivePhotos(next,signal,(index,count)=>{stage.value='压缩精选照片';current.value=index;total.value=count;});
    const dates=[...new Set(next.entries.filter(row=>row.decision==='keep').map(row=>row.date).filter(Boolean))];if(dates.length===1)date.value=dates[0]!;
    if(!projectId.value){
      const first=files[0]!,root=(first.webkitRelativePath || first.name).split('/')[0]!.replace(/\.zip$/i,'').replace(/^【\d+】/,'').replace(/^第[^：:]{1,8}场[：:]?/,'');
      const matches=projects.value.filter(item=>next.entries.some(row=>row.source.path.split('/').some(part=>part===item.name || part===item.code)) || item.name===root);
      if(matches.length===1)projectId.value=matches[0]!.id;
      else if(root.length>=5){
        // 文件夹通常是活动名称，只用于辅助识别；无匹配不能覆盖用户正在选择的父项目目录。
        const candidates=(await projectApi.list(root,'',0,50)).items;
        if(candidates.length===1 && (candidates[0]!.name.includes(root)||root.includes(candidates[0]!.name))){
          projectId.value=candidates[0]!.id;
          if(!projects.value.some(item=>item.id===projectId.value))projects.value.unshift(candidates[0]!);
        }
      }
    }
    if(!activityName.value){activityName.value=(files[0]!.webkitRelativePath||files[0]!.name).split('/')[0]!.replace(/\.zip$/i,'').slice(0,160);}
    if(projectId.value)await loadActivities(projectId.value);matchActivity();assignTargets();applyRestore();
    if(restoring.value.length&&projectId.value){await loadProjects();await loadActivities(projectId.value);}stage.value='整理完成';
    notice.value='已自动整理。确认整批归属后即可一键归档，不需要逐个勾选文件。';
  }catch(cause){if(!disposed && version===generation)error.value=signal.aborted?'整理已取消，原文件未改动。':cause instanceof Error?cause.message:'整理失败，请重试。';}
  finally{if(version===generation)analyzing.value=false;}
}
function selected(event:Event){const input=event.target as HTMLInputElement;const files=Array.from(input.files || []);input.value='';void choose(files);}
// 已归档但尚未分享的课件允许补选讲师，重试时只追加共享引用。
function speakerChanged(row:SmartArchiveEntry){if(row.materialId&&!row.sharedId)row.status='ready';}
function changePhoto(row:SmartArchiveEntry){if(busy.value || !row.photo || row.status==='saved')return;row.photoOverride=row.decision!=='keep';void reselectPhotos();}
async function reselectPhotos(){
  if(!plan.value || busy.value || all.value.some(row=>row.status==='saved'))return;
  analyzing.value=true;controller=new AbortController();
  try{recommendArchivePhotos(plan.value,photoCount.value);await prepareArchivePhotos(plan.value,controller.signal,(index,count)=>{stage.value='更新精选照片';current.value=index;total.value=count;});assignTargets();}
  catch(cause){error.value=cause instanceof Error?cause.message:'照片处理失败。';}finally{analyzing.value=false;stage.value='整理完成';}
}
async function resolveResources(project:string,signal:AbortSignal){
  if(!publish.value || !usedCandidates.value.length || !auth.can('resource:manage') || !auth.can('resource:read'))return;
  for(let start=0;start<usedCandidates.value.length;start+=40){const result=await apiRequest<{key:string;id?:string;ambiguous:boolean;created:boolean}[]>(`/projects/${project}/historical-materials/resources`,{method:'POST',body:JSON.stringify({confirmed:true,candidates:usedCandidates.value.slice(start,start+40)}),signal});for(const item of result){if(item.id)resourceIds.value[item.key]=item.id;else if(item.ambiguous){resourceWarning.value='部分同名资源尚未关联，文件仍按项目归档，可从文件中心补关联。';for(const row of kept.value.filter(row=>row.speakerKey===item.key))row.speakerKey='';}}}
}
async function share(row:SmartArchiveEntry,signal:AbortSignal){
  const resource=resourceIds.value[row.speakerKey];if(!publish.value || !resource || !row.materialId || row.sharedId)return;
  const result=await apiRequest<{fileId:string}>(`/projects/${row.projectId}/historical-materials/${row.materialId}/shared-resource`,{method:'POST',body:JSON.stringify({resourceId:resource,confirmed:true}),signal});row.sharedId=result.fileId;
}
async function save(){
  if(!readyToSave.value || !plan.value)return;
  working.value=true;error.value='';notice.value='';controller=new AbortController();const signal=controller.signal;
  try{
    if(newProject.value||newActivity.value){
      stage.value='建立历史资料归属';
      const target=await apiRequest<{projectId:string;projectName:string;activityId:string|null;activityName:string}>('/historical-materials/target',{method:'POST',body:JSON.stringify({projectId:newProject.value?null:projectId.value,typeId:newProject.value?typeId.value:null,projectName:newProject.value?projectName.value:null,activityId:null,activityName:newActivity.value?activityName.value:null,date:date.value||kept.value[0]!.date}),signal});
      projectId.value=target.projectId;activityId.value=target.activityId||'';newProject.value=false;newActivity.value=false;
      await loadProjects();delete activities.value[projectId.value];await loadActivities(projectId.value);
    }
    assignTargets();const target=kept.value[0]?.projectId;if(!target)throw Error('请为本批材料选择目标项目。');
    stage.value='核对已归档文件';
    for(const project of new Set(kept.value.map(row=>row.projectId))){
      const entries=kept.value.filter(row=>row.projectId===project && row.status!=='saved' && !row.materialId);
      for(let index=0;index<entries.length;index+=500){const chunk=entries.slice(index,index+500),checks=await Promise.all(chunk.map(async row=>({importId:await archiveImportId(row),sha256:row.sourceHash,activityId:row.activityId || null}))),result=await apiRequest<{importId:string;duplicate:boolean;materialId?:string}[]>(`/projects/${project}/historical-materials/check`,{method:'POST',body:JSON.stringify(checks),signal});for(let i=0;i<chunk.length;i++){const match=result.find(item=>item.importId===checks[i]!.importId);if(match?.duplicate && match.materialId)chunk[i]!.materialId=match.materialId;}}
    }
    stage.value='匹配讲师与场地';
    try{await resolveResources(target,signal);}catch(cause){if(signal.aborted)throw cause;resourceWarning.value=cause instanceof Error?cause.message:'共享资源暂不可用，材料仍可归档，稍后从文件中心补关联。';}
    const rows=kept.value.filter(row=>row.status!=='saved');total.value=rows.length;current.value=0;
    let cursor=0;
    async function next(){while(cursor<rows.length&&!signal.aborted){const row=rows[cursor++]!;
      row.status='uploading';row.error='';row.progress=0;stage.value='归档材料';
      try{
        if(!row.materialId){
          const file=await loadArchiveUpload(row,signal);if(file.size>uploadLimit(file.name,policy.value))throw Error('保留文件超过当前单文件上传限制，请单独处理。');
          const body=new FormData();body.append('file',file);body.append('name',file.name);body.append('categoryId',row.categoryId);body.append('materialDate',row.date || date.value);body.append('originalPath',row.source.path);body.append('importId',await archiveImportId(row));if(row.activityId)body.append('activityId',row.activityId);
          const result=await uploadFile<{materialId:string;duplicate:boolean}>(`/projects/${row.projectId}/historical-materials`,body,value=>{row.progress=value;},signal,(_sent,_total,speed)=>{row.bytesPerSecond=speed;});row.materialId=result.materialId;
        }
        row.progress=100;await share(row,signal);row.status='saved';
      }catch(cause){row.status=signal.aborted?'cancelled':'failed';row.error=cause instanceof Error?cause.message:'归档失败，请重试。';}
      current.value++;
    }}
    // 最多两个文件并行，减少逐文件等待；大课件仍由既有大小额度、扫描队列及服务端授权控制。
    await Promise.all([next(),next()]);
    if(rows.some(row=>row.status==='saved'))emit('saved');
    const failures=kept.value.filter(row=>row.status==='failed'||row.status==='cancelled').length;
    notice.value=signal.aborted?'已停止发送后续文件。服务端可能已保存当前文件，重新归档会先核对，避免重复。':failures?'本批部分文件尚未完成，可重试；已归档文件不会重复上传。':'本批归档完成，原文件保持不变。';
  }catch(cause){error.value=cause instanceof Error?cause.message:'归档暂未完成。';}
  finally{working.value=false;}
}
interface RestoreRow {path:string;sourceHash:string;projectId:string;activityId:string;categoryId:string;date:string;materialId?:string;sharedId?:string;status:string}
function exportResult(){
  if(!plan.value)return;
  const result={version:2,entries:all.value.map(row=>({path:row.source.path,sourceHash:row.sourceHash,projectId:row.projectId,activityId:row.activityId,categoryId:row.categoryId,date:row.date || date.value,status:row.status,materialId:row.materialId,sharedId:row.sharedId,decision:row.decision,role:row.role,reason:row.reason,aliases:row.aliases}))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='智能归档结果与恢复清单.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function restore(event:Event){
  const input=event.target as HTMLInputElement,file=input.files?.[0];input.value='';if(!file)return;
  try{
    if(file.size>16*1024**2)throw Error('恢复清单最多 16 MiB。');
    const value:unknown=JSON.parse(await file.text());if(!value || typeof value!=='object' || !('version' in value) || !('entries' in value) || ![1,2].includes(Number(value.version)) || !Array.isArray(value.entries) || value.entries.length>20_000)throw Error('恢复清单格式不正确。');
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    restoring.value=value.entries.flatMap((item:unknown)=>{
      if(!item || typeof item!=='object')throw Error('恢复条目格式不正确。');const row=item as Record<string,unknown>,path=String(row.path || ''),hash=String(row.sourceHash || row.sha256 || '');
      if(!safeRelativePath(path))throw Error('恢复条目路径无效。');if(!hash)return [];if(!/^[a-f0-9]{64}$/i.test(hash))throw Error('恢复条目内容指纹无效。');
      const id=(name:string)=>{const value=String(row[name] || '');if(value && !uuid.test(value))throw Error('恢复条目编号无效。');return value;};
      return [{path,sourceHash:hash,projectId:id('projectId'),activityId:id('activityId'),categoryId:id('categoryId') || id('category'),date:/^\d{4}-\d{2}-\d{2}$/.test(String(row.date || ''))?String(row.date):'',materialId:id('materialId')||undefined,sharedId:id('sharedId')||undefined,status:String(row.status || 'ready')}];
    });applyRestore();if(projectId.value){await loadProjects();await loadActivities(projectId.value);}notice.value='恢复清单已读取，请重新选择原文件夹；系统按原路径与内容指纹恢复结果。';
  }catch(cause){error.value=cause instanceof Error?cause.message:'恢复清单读取失败。';}
}
onMounted(async()=>{try{[policy.value,categories.value]=await Promise.all([apiRequest<FilePolicy>('/resource-files/policy'),materialApi.categories()]);await loadProjects();if(projectId.value){await loadActivities(projectId.value);if(activityId.value){const activity=activities.value[projectId.value]?.find(item=>item.id===activityId.value);if(activity)date.value=new Date(activity.starts_at).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});}}}catch(cause){error.value=cause instanceof Error?cause.message:'归档配置读取失败。';}});
onBeforeUnmount(()=>{disposed=true;generation++;controller?.abort();void plan.value?.dispose();});
</script>
<template>
  <el-dialog class="history-archive-dialog smart-archive-dialog" :model-value="true" :title="$t('历史材料智能归档')" width="min(1120px, calc(100vw - 24px))" :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy" @close="emit('close')">
    <p class="smart-intro">{{ $t('选择文件夹或 ZIP，自动分类、合并相同内容副本。照片默认全部保留，可选精选；视频默认不上传。确认明细后再归档，原文件不改动。') }}</p>
    <p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p><p v-if="notice" class="smart-notice" role="status">{{ $t(notice) }}</p><p v-if="resourceWarning" role="status" class="smart-notice">{{ $t(resourceWarning) }}</p>
    <p class="smart-notice" role="note">支持常用文档、课件和图片。PPTX 课件单文件上限 {{ Math.floor(uploadLimit("课件.pptx",policy)/1024**2) }} MB；其他文件按当前策略最多 {{ Math.floor((policy?.maxBytes||50*1024**2)/1024**2) }} MB。视频默认排除；ZIP 按文件整理，RAR/7Z 请先解压。</p>
    <section class="smart-source" @dragover.prevent @drop.prevent="choose(Array.from($event.dataTransfer?.files || []))"><AppIcon name="folder" :size="32" /><strong>{{ $t('整包交给系统整理') }}</strong><p>{{ $t('大 ZIP 按条目读取，视频在本机排除；RAR/7Z 请先解压后选择文件夹。') }}</p><div class="smart-actions"><button type="button" class="primary-action" :disabled="busy" @click="folderInput?.click()">{{ $t('选择整个文件夹') }}</button><button type="button" class="secondary-action" :disabled="busy" @click="filesInput?.click()">{{ $t('选择 ZIP 或多个文件') }}</button><button type="button" class="identity-link" :disabled="busy" @click="restoreInput?.click()">{{ $t('恢复上次归档') }}</button></div><input ref="folderInput" class="smart-hidden" type="file" webkitdirectory multiple :disabled="busy" :aria-label="$t('选择上传文件夹')" @change="selected" /><input ref="filesInput" class="smart-hidden" type="file" multiple :disabled="busy" :aria-label="$t('选择上传文件')" @change="selected" /><input ref="restoreInput" class="smart-hidden" type="file" accept=".json" :disabled="busy" @change="restore" /></section>
    <div v-if="busy" class="smart-progress" role="status"><strong>{{ $t(stage) }}</strong><span>{{ current }}<template v-if="total"> / {{ total }}</template></span><progress v-if="total" :value="current" :max="total"></progress><button type="button" class="secondary-action" @click="controller?.abort()">{{ $t('取消后续处理') }}</button></div>
    <template v-if="plan">
      <div class="smart-summary"><button v-for="key in summaryKinds" :key="key" type="button" :class="{'is-selected':filter===key&&details}" @click="chooseFilter(key)"><span>{{ $t(labels[key]) }}</span><strong>{{ counts[key] }}</strong></button></div>
      <p class="smart-notice">将归档到：<strong>{{ targetSummary }}</strong>。本批 {{ counts.keep }} 份待保留、{{ counts.skip }} 份不上传、{{ counts.duplicate }} 份重复副本、{{ counts.review }} 份待处理；点击上方数量可直接查看原因。</p>
      <div class="smart-sizes"><span>{{ $t('来源文件') }} {{ sizes(sourceBytes) }}</span><AppIcon name="arrow-right" :size="16" /><strong>{{ $t('预计上传') }} {{ sizes(uploadBytes) }}</strong><small>{{ $t('包含已展开条目；照片按压缩副本计算。') }}</small></div>
      <p v-if="projectId && manageable[projectId]===false" role="status" class="identity-muted">{{ $t('当前账号仅可查看该项目，请选择可管理的归档项目。') }}</p><section class="smart-target"><header><h3>{{ $t('本批归档归属') }}</h3><p>{{ $t('整批选择一次即可，已识别的材料类别自动填写。') }}</p></header><div class="smart-actions smart-target-actions"><button type="button" class="secondary-action" :disabled="busy||all.some(row=>!!row.materialId)" @click="chooseNewProject">{{ newProject?'改选已有项目':'在这里新建历史项目' }}</button><button v-if="projectId||newProject" type="button" class="secondary-action" :disabled="busy||all.some(row=>!!row.materialId)" @click="newActivity=!newActivity">{{ newProject?(newActivity?'仅归入项目级材料':'同时建立历史活动'):(newActivity?'改选已有活动':'在这里新建历史活动') }}</button></div><div v-if="!newProject" class="smart-search"><input v-model="query" :placeholder="$t('搜索目标历史项目')" :disabled="busy" @keydown.enter.prevent="loadProjects" /><button type="button" class="secondary-action" :disabled="busy" @click="loadProjects">{{ $t('搜索') }}</button><button type="button" class="secondary-action" :disabled="busy" @click="showProjects">{{ $t('显示可选项目') }}</button></div><p v-if="!newProject && !projects.length && !busy" class="identity-muted" role="status">{{ $t('未找到目标项目。请搜索父项目名称或编号，而不是活动名称；未录入的历史项目与活动可在这里直接新建。') }}</p><div class="smart-target-fields" :class="{'is-creating':newProject||newActivity}"><label v-if="newProject">历史项目名称<input v-model="projectName" maxlength="160" :disabled="busy" /></label><label v-if="newProject">项目类型<ArtSelect v-model="typeId" :disabled="busy"><option value="">请选择项目类型</option><option v-for="type in catalog?.types||[]" :key="type.id" :value="type.id">{{ type.name }}</option></ArtSelect></label><label v-if="newActivity">历史活动名称<input v-model="activityName" maxlength="160" :disabled="busy" /></label><label v-if="!newProject">{{ $t('目标项目') }}<ArtSelect v-model="projectId" :disabled="newProject || busy || all.some(row=>!!row.materialId)" @change="projectChanged"><option value="">{{ $t('请选择一次归档项目') }}</option><option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option></ArtSelect></label><label v-if="!newProject&&!newActivity">{{ $t('活动') }}<ArtSelect v-model="activityId" :disabled="newProject || newActivity || busy || all.some(row=>!!row.materialId)" @change="assignTargets"><option value="">{{ $t('项目级材料（不关联具体活动）') }}</option><option v-for="activity in activities[projectId] || []" :key="activity.id" :value="activity.id">{{ activity.name }}</option></ArtSelect></label><label>{{ $t('历史材料日期') }}<ArtDatePicker v-model="date" type="date" :disabled="busy || all.some(row=>!!row.materialId)" /></label><label>{{ $t('活动照片处理') }}<ArtSelect v-model="photoCount" :disabled="busy || all.some(row=>row.status==='saved')" @change="reselectPhotos"><option :value="0">全部保留</option><option :value="3">3</option><option :value="5">5</option><option :value="10">10</option></ArtSelect></label></div>
        <p v-if="newProject||newActivity" class="smart-target-help">只在确认归档时建档，不生成当前执行任务；同名同日活动重试时复用。</p>
        <label v-if="auth.can('resource:manage')&&auth.can('resource:read')" class="smart-publish"><input v-model="publish" type="checkbox" :disabled="busy" />{{ $t('同步整理讲师课件与场地到共享资源，原课件只保存一份') }}</label><p v-if="publish && usedCandidates.length" class="smart-resource-list">{{ $t('本批将匹配或新增') }}：{{ usedCandidates.map(item=>item.name).join('、') }}</p><p v-if="pendingSpeakers" class="race-help">{{ $t('{0} 份课件讲师待关联，可先归入活动材料，不影响本批归档。',[pendingSpeakers]) }}</p>
      </section>
      <button type="button" class="identity-link smart-detail-toggle" @click="details=!details">{{ details?$t('收起文件明细'):$t('查看处理明细与少量待确认项') }}</button>
      <section v-if="details" class="smart-details"><div class="smart-detail-tabs"><button v-for="key in summaryKinds" :key="key" type="button" :aria-pressed="filter===key" @click="chooseFilter(key)">{{ $t(labels[key]) }}</button></div><p v-if="!filtered.length" class="identity-muted">{{ $t('此分类暂无文件') }}</p><ul><li v-for="row in visible" :key="row.id"><img v-if="row.photo" :src="row.photo.thumbnail" :alt="row.source.name" /><AppIcon v-else name="file" :size="22" /><div class="smart-file"><strong>{{ row.source.name }}</strong><small>{{ row.source.path }} · {{ sizes(row.source.size) }}</small><span>{{ $t(archiveRoleNames[row.role]) }} · {{ $t(row.reason) }}</span><label v-if="row.role==='COURSEWARE' && row.decision==='keep'">{{ $t('关联讲师（可稍后处理）') }}<ArtSelect v-model="row.speakerKey" :disabled="busy || !!row.sharedId" @change="speakerChanged(row)"><option value="">{{ $t('先归档，稍后关联') }}</option><option v-for="speaker in speakers" :key="speaker.key" :value="speaker.key">{{ speaker.name }} · {{ speaker.organization }}</option></ArtSelect></label><label v-if="row.decision==='keep'">{{ $t('材料分类') }}<ArtSelect v-model="row.categoryId" :disabled="busy || !!row.materialId"><option v-for="category in categories.filter(item=>item.status==='ACTIVE')" :key="category.id" :value="category.id">{{ category.name }}</option></ArtSelect></label><progress v-if="row.status==='uploading'" :value="row.progress" max="100"></progress><p v-if="row.error" role="alert">{{ $t(row.error) }}</p></div><div class="smart-file-state"><span v-if="row.decision==='keep'">{{ $t(uploadStatus(row)) }}</span><button v-if="row.photo && row.role==='PHOTO'" type="button" class="identity-link" :disabled="busy || all.some(item=>item.status==='saved')" @click="changePhoto(row)">{{ row.decision==='keep'?$t('换掉这张'):$t('保留这张') }}</button></div></li></ul><PaginationControl :page="page" :page-size="pageSize" :total="filtered.length" :busy="busy" @change="(next,size)=>{page=next;pageSize=size}" /></section>
    </template>
    <p v-if="policy && !policy.available" class="identity-error">{{ $t('文件服务未启用，可先整理预览，暂不能保存。') }}</p>
    <template #footer><div class="smart-footer"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t('关闭') }}</button><button v-if="plan" type="button" class="secondary-action" :disabled="busy" @click="exportResult">{{ $t('导出结果与恢复清单') }}</button><button type="button" class="primary-action" :disabled="!readyToSave" @click="save">{{ $t('一键归档') }}<template v-if="kept.length"> · {{ kept.filter(row=>row.status!=='saved').length }}</template></button></div></template>
  </el-dialog>
</template>
<style scoped>
/* 复用 Art 的主题与表单控件：默认呈现整批摘要，逐文件元数据只在用户展开时显示。 */
.smart-intro{margin:0 0 18px;line-height:1.8;color:var(--rs-text-secondary)}.smart-source{border:1px dashed var(--rs-border);border-radius:12px;background:var(--rs-surface-subtle);padding:26px;text-align:center;display:flex;align-items:center;flex-direction:column;gap:10px}.smart-source>strong{font-size:16px}.smart-source>p{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin:0}.smart-actions,.smart-footer{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}.smart-hidden{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;clip-path:inset(50%)}.smart-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-top:20px}.smart-summary button{text-align:left;border:1px solid var(--rs-border);border-radius:10px;padding:16px 18px;background:var(--rs-surface);color:var(--rs-text);cursor:pointer}.smart-summary span,.smart-summary strong{display:block}.smart-summary span{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.smart-summary strong{font-size:27px;margin-top:10px;font-variant-numeric:tabular-nums}.smart-summary .is-selected{border-color:var(--rs-primary);background:var(--rs-primary-soft)}.smart-sizes{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:16px 0;font-size:var(--rs-font-size-body)}.smart-sizes small{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.smart-target{padding:18px 0;border-block:1px solid var(--rs-border)}.smart-target h3{font-size:14px;margin:0}.smart-target header p{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.smart-target-fields{display:grid;grid-template-columns:1.5fr 1fr 1fr .8fr;gap:14px}.smart-target-actions{justify-content:flex-start;margin:14px 0}.smart-target-fields.is-creating{grid-template-columns:repeat(2,minmax(0,1fr))}.smart-target-fields input{box-sizing:border-box;width:100%;min-height:40px;padding:10px 12px;border:1px solid var(--rs-border);border-radius:7px;background:var(--rs-surface);color:var(--rs-text);font:inherit}.smart-target-help{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.8}.smart-target-fields label,.smart-file label{display:grid;gap:7px;font-size:var(--rs-font-size-body);min-width:0}.smart-search{display:flex;gap:10px;margin:14px 0}.smart-search input{flex:1;min-width:0;padding:10px 12px;border:1px solid var(--rs-border);border-radius:7px;background:var(--rs-surface);color:var(--rs-text)}.smart-publish{display:flex;align-items:center;gap:8px;font-size:var(--rs-font-size-body);margin-top:18px;line-height:1.8}.smart-resource-list{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.7}.smart-detail-toggle{margin-top:18px}.smart-detail-tabs{display:flex;gap:8px;margin:16px 0}.smart-detail-tabs button{border:0;border-radius:6px;background:var(--rs-surface-subtle);color:var(--rs-text-secondary);padding:7px 10px;cursor:pointer}.smart-detail-tabs button[aria-pressed=true]{background:var(--rs-primary-soft);color:var(--rs-primary)}.smart-details ul{list-style:none;padding:0;margin:0}.smart-details li{display:flex;gap:12px;padding:16px 0;border-bottom:1px solid var(--rs-border);align-items:flex-start}.smart-details li>img{width:76px;height:62px;object-fit:cover;border-radius:6px;flex-shrink:0}.smart-file{flex:1;min-width:0;display:grid;gap:7px}.smart-file strong{font-size:var(--rs-font-size-body);overflow-wrap:anywhere}.smart-file small,.smart-file>span{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.7;overflow-wrap:anywhere}.smart-file label{max-width:390px}.smart-file-state{display:grid;gap:8px;font-size:var(--rs-font-size-body);text-align:right;flex-shrink:0}.smart-footer{justify-content:flex-end}.smart-progress{display:flex;align-items:center;gap:12px;margin:18px 0;flex-wrap:wrap;font-size:var(--rs-font-size-body)}.smart-progress progress{flex:1;min-width:120px;accent-color:var(--rs-primary)}.smart-notice{padding:12px 14px;border-radius:8px;background:var(--rs-primary-soft);color:var(--rs-text);font-size:var(--rs-font-size-body);line-height:1.8}@media(max-width:800px){.smart-target-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.smart-summary{gap:8px}.smart-summary button{padding:12px}.smart-source{padding:20px 12px}}@media(max-width:500px){.smart-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.smart-target-fields,.smart-target-fields.is-creating{grid-template-columns:1fr}.smart-search{flex-wrap:wrap}.smart-file-state{max-width:80px}.smart-footer button{flex:1}.smart-source .smart-actions{align-items:stretch;flex-direction:column;width:100%}}
</style>
