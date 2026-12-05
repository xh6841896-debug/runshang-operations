<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ApiError, apiRequest, uploadFile } from '../../api/http';
import { projectApi, type Project, type ProjectCatalog } from '../../api/projects';
import { activityApi, type Activity } from '../../api/activities';
import { materialApi, type MaterialCategory } from '../../api/materials';
import { useAuthStore } from '../../stores/auth';
import type { FilePolicy } from '../../files/upload';
import { analyzeSmartArchive, archiveImportId, archiveRoleNames, loadArchiveUpload, prepareArchivePhotos, recommendArchivePhotos, type SmartArchiveEntry, type SmartArchivePlan } from '../../files/smart-archive';
import { archiveExtension } from '../../files/archive-sources';
import { dateLocale } from '../../locales';
import { readDroppedFiles } from '../../files/file-drop';
import { fingerprint, formatFileSize, safeRelativePath, safeUploadFilename, uploadPolicyIssue } from '../../files/upload';
import { translateUi } from '../../locales';
import AppIcon from '../AppIcon.vue';
import PaginationControl from '../PaginationControl.vue';

/** 按实际归档结果展示批次，补传沿用服务端归属、文件校验与幂等核对。 */
const props=defineProps<{projectId?:string;activityId?:string}>(),emit=defineEmits<{close:[];saved:[]}>();
const auth=useAuthStore(),policy=ref<FilePolicy>(),categories=ref<MaterialCategory[]>([]),projects=ref<Project[]>([]),activities=ref<Record<string,Activity[]>>({});
const plan=ref<SmartArchivePlan>(),projectId=ref(props.projectId || ''),activityId=ref(props.activityId || ''),date=ref(''),query=ref(''),photoCount=ref(0),publish=ref(auth.can('resource:manage')&&auth.can('resource:read'));
// 目标在点归档时才落库；同页补建，避免用户离开弹窗重新立项、创建活动。
const newProject=ref(false),newActivity=ref(false),projectName=ref(''),activityName=ref(''),typeId=ref(''),catalog=ref<ProjectCatalog>();
const filesInput=ref<HTMLInputElement>(),folderInput=ref<HTMLInputElement>(),restoreInput=ref<HTMLInputElement>(),replacementInput=ref<HTMLInputElement>();
const replacement=ref<SmartArchiveEntry>(),sourceName=ref(''),targetOpen=ref(true),submitted=ref(false);
// 本批仅自动复用能确认的档案；新建共享资源需要独立勾选。
const allowResourceCreate=ref(false),pendingResources=ref<Record<string,{name:string;reason:string}>>({});
const analyzing=ref(false),working=ref(false),readingDrop=ref(false),dropWarning=ref(''),stage=ref(''),current=ref(0),total=ref(0),error=ref(''),notice=ref('');
type Filter='pending'|'attention'|'saved'|'skipped'|'followup';
const filter=ref<Filter>('pending'),page=ref(0),pageSize=ref(25);
const issueSearch=ref('');
const restoring=ref<RestoreRow[]>([]),manageable=ref<Record<string,boolean>>({});
const restoredTargets=new Set<string>();
let generation=0,disposed=false,controller:AbortController|undefined;
const busy=computed(()=>analyzing.value || working.value || readingDrop.value);
const all=computed(()=>plan.value?.entries || []),kept=computed(()=>all.value.filter(row=>row.decision==='keep'));
const readyRows=computed(()=>kept.value.filter(row=>row.status==='ready'));
const retryRows=computed(()=>kept.value.filter(row=>row.repair==='retry'));
const hasSaved=computed(()=>kept.value.some(row=>!!row.materialId));
const buckets=computed<Record<Filter,SmartArchiveEntry[]>>(()=>({
  pending:kept.value.filter(row=>row.status==='ready'||row.status==='uploading'),
  attention:all.value.filter(row=>row.decision==='review'||row.decision==='keep'&&(row.status==='failed'||row.status==='cancelled')),
  saved:kept.value.filter(row=>row.status==='saved'),
  skipped:all.value.filter(row=>row.decision==='skip'||row.decision==='duplicate'),
  followup:kept.value.filter(row=>row.role==='COURSEWARE'&&row.status==='saved'&&!row.sharedId&&(publish.value||!row.speakerKey||!!row.shareError)),
}));
// 整批问题按文件路径和原因查询，修复一份后可留在当前问题列表处理下一份。
const filtered=computed(()=>{
  const rows=buckets.value[filter.value],keyword=issueSearch.value.trim().toLocaleLowerCase();
  return filter.value==='attention'&&keyword?rows.filter(row=>[row.source.path,row.error,row.reason].some(text=>text.toLocaleLowerCase().includes(keyword))):rows;
});
const visible=computed(()=>filtered.value.slice(page.value*pageSize.value,(page.value+1)*pageSize.value));
const uploadBytes=computed(()=>readyRows.value.reduce((sum,row)=>sum+(row.preparedSize ?? row.source.size),0));
const speakers=computed(()=>plan.value?.candidates.filter(item=>item.kind==='LECTURER') || []);
const usedCandidates=computed(()=>matchingCandidates(readyRows.value,true));
const pendingSpeakers=computed(()=>readyRows.value.filter(row=>row.role==='COURSEWARE' && !row.speakerKey).length);
// 禁用按钮与提示使用相同条件，避免预览已完成但员工不知道还缺什么。
function saveBlocker(rows:SmartArchiveEntry[]){
  if(!policy.value?.available)return '文件服务暂不可用，无法保存本批材料。';
  if(newProject.value){
    if(!projectName.value.trim())return '请填写历史项目名称。';
    if(!typeId.value)return '请选择项目类型。';
  }else{
    if(rows.some(row=>!(row.projectId||projectId.value)))return '请选择归档的目标项目。';
    if(rows.some(row=>manageable.value[row.projectId||projectId.value]===false))return '请选择有管理权限的归档项目。';
  }
  if(newActivity.value&&!activityName.value.trim())return '请填写历史活动名称。';
  if(!date.value&&(newActivity.value||rows.some(row=>!row.date)))return '请填写历史材料日期，再开始归档。';
  if(rows.some(row=>!row.categoryId))return '请为待归档文件选择材料分类。';
  return '';
}
function canSave(rows:SmartArchiveEntry[]){return !busy.value&&rows.length>0&&!saveBlocker(rows);}
const batchBlocker=computed(()=>!busy.value&&readyRows.value.length?saveBlocker(readyRows.value):'');
const sizes=(bytes:number)=>bytes<1024**2?`${Math.max(1,Math.round(bytes/1024))} KB`:bytes>=1024**3?`${(bytes/1024**3).toFixed(2)} GB`:`${(bytes/1024**2).toFixed(1)} MB`;
const summaryKinds=computed<Filter[]>(()=>submitted.value
  ?['saved','attention','pending','skipped','followup']
  :['pending','attention','saved','skipped','followup']);
const resourceWarning=ref('');
const labels:Record<Filter,string>={pending:'待归档',attention:'需处理',saved:'已归档',skipped:'已跳过',followup:'待关联课件'};
const statuses:Record<SmartArchiveEntry['status'],string>={ready:'待归档',uploading:'正在上传',saved:'已归档',failed:'未归档',cancelled:'已取消'};
const targetSummary=computed(()=>{
  const projectsInBatch=new Set(kept.value.map(row=>row.projectId).filter(Boolean));
  if(!newProject.value&&projectsInBatch.size>1)return '恢复清单中的多个项目（保留原归属）';
  const name=newProject.value?projectName.value:projects.value.find(p=>p.id===projectId.value)?.name||translateUi('请选择项目');
  const multipleActivities=projectsInBatch.size===1&&new Set(kept.value.filter(row=>row.projectId).map(row=>row.activityId)).size>1;
  const scope=newActivity.value?activityName.value:multipleActivities?'恢复清单中的多个活动（保留逐份归属）':(activities.value[projectId.value]||[]).find(a=>a.id===activityId.value)?.name||translateUi('项目级材料（不关联具体活动）');
  return `${name} / ${scope}`;
});
function uploadStatus(row:SmartArchiveEntry){
  if(row.decision==='review')return '未归档';
  if(row.decision==='duplicate')return '重复副本';
  if(row.decision==='skip')return '已跳过';
  if(row.status==='saved'&&row.alreadyArchived)return '已核对，原材料已归档';
  return row.status==='uploading'?(row.progress>=100?'正在校验和保存':`正在上传 ${row.progress}%${row.bytesPerSecond?` · ${(row.bytesPerSecond/1024).toFixed(0)} KB/s`:''}`):statuses[row.status];
}
function chooseFilter(value:Filter){filter.value=value;page.value=0;}
function showResult(){
  const priority:Filter[]=['attention','pending','saved','skipped'];
  chooseFilter(priority.find(key=>buckets.value[key].length)??'pending');
}

// 浏览器只提前提示已有文件策略。内容、安全扫描和项目授权仍由服务端逐文件核验。
function fileIssue(name:string,size:number){
  return uploadPolicyIssue(name,size,policy.value,dateLocale());
}
function flagUnsupported(rows:SmartArchiveEntry[]){
  for(const row of rows){
    // 活动照片提交的是压缩后的 JPEG；原照片格式不用于判断上传副本。
    const issue=fileIssue(row.role==='PHOTO'&&!row.resizeOnServer?'照片.jpg':row.source.name,row.preparedSize??row.source.size);
    if(!issue)continue;
    row.status='failed';row.repair='replace';row.error=issue;
  }
}
async function loadProjects(){error.value='';try{projects.value=(await projectApi.list(query.value,'',0,50)).items;if(projectId.value&&!projects.value.some(item=>item.id===projectId.value))projects.value.unshift(await projectApi.detail(projectId.value));}catch(cause){error.value=cause instanceof Error?cause.message:'项目目录读取失败。';}}
async function showProjects(){query.value='';await loadProjects();}
// 活动入口也可由名单、签到等模块启用，与项目详情保持一致，不漏掉旧项目的场次。
async function loadActivities(id:string){if(!id || activities.value[id])return;const project=await projectApi.detail(id);manageable.value[id]=project.canManage;activities.value[id]=project.enabledModules.some(module=>['activities','lecturers','roster','attendance','evaluation'].includes(module))?await activityApi.list(id):[];}
function categoryFor(row:SmartArchiveEntry){
  const names=row.role==='PHOTO'?['现场照片']:row.role==='PLAN'?['项目方案']:row.role==='PUBLICITY'?['成果文件','现场物料图片']:row.role==='COURSEWARE'?['讲师课件','课件','成果文件']:row.role==='RECORD'&&/签到/.test(row.source.path)?['签到表','过程记录']:['过程记录','成果文件'];
  return names.map(name=>categories.value.find(item=>item.status==='ACTIVE'&&item.name===name)?.id).find(Boolean)||categories.value.find(item=>item.status==='ACTIVE')?.id || '';
}
function assignTargets(overrideRestored=false){
  for(const row of all.value){
    if(row.materialId || row.status==='saved')continue;
    // 恢复清单以逐份记录的归属为准。只有用户明确改选整批目标或新建目标才覆盖。
    if(overrideRestored)restoredTargets.delete(row.id);
    if(!restoredTargets.has(row.id)){row.projectId=projectId.value;row.activityId=projectId.value?activityId.value:'';}
    row.categoryId ||= categoryFor(row);
    // 活动只以用户看到的整批选择为准，不能在后台偷偷给单个文件选择另一场。
  }
}
async function projectChanged(){
  const target=projectId.value;activityId.value='';assignTargets(true);
  try{await loadActivities(target);if(target===projectId.value){matchActivity();assignTargets();}}
  catch(cause){if(target===projectId.value)error.value=cause instanceof Error?cause.message:'活动目录读取失败。';}
}
function matchActivity(){
  if(activityId.value||newActivity.value)return;const matches=(activities.value[projectId.value]||[]).filter(item=>all.value.length&&all.value.every(row=>row.source.path.includes(item.name)));
  if(matches.length===1)activityId.value=matches[0]!.id;
}
async function chooseNewProject(){
  try{newProject.value=!newProject.value;if(newProject.value){catalog.value ||= await projectApi.catalog();if(catalog.value.types.length===1)typeId.value=catalog.value.types[0]!.id;newActivity.value=true;}}
  catch(cause){newProject.value=false;error.value=cause instanceof Error?cause.message:'项目类型读取失败，请重试。';}
}
function applyRestore(){
  // 路径和内容指纹必须同时吻合。索引保留首个匹配条目，避免大清单为每个文件重复遍历。
  const index=new Map<string,RestoreRow>();
  for(const item of restoring.value){
    const key=item.path+'\0'+item.sourceHash;
    if(!index.has(key))index.set(key,item);
  }
  for(const row of all.value){
    const saved=index.get(row.source.path+'\0'+row.sourceHash);
    if(!saved)continue;
    row.projectId=saved.projectId;row.activityId=saved.activityId;row.categoryId=saved.categoryId || row.categoryId;row.date=saved.date || row.date;
    if(saved.projectId)restoredTargets.add(row.id);
    // 清单提供原归属，是否已经入库以本次服务端核对为准。
    Object.assign(row,{materialId:undefined,sharedId:undefined,alreadyArchived:false,status:'ready',repair:undefined,error:'',errorRequestId:undefined});
  }
    // 恢复后的单一归属同步到可见选择器，避免清单已有目标却被空选择框阻止继续。
    const projects=new Set(kept.value.map(row=>row.projectId).filter(Boolean));
    if(projects.size===1){projectId.value=[...projects][0]!;const activities=new Set(kept.value.map(row=>row.activityId));activityId.value=activities.size===1?[...activities][0]!:'';}
}
async function choose(files:File[]){
  if(working.value||!files.length||!policy.value)return;
  const version=++generation;controller?.abort();controller=new AbortController();const signal=controller.signal;
  analyzing.value=true;error.value='';notice.value='';resourceWarning.value='';date.value='';
  submitted.value=false;targetOpen.value=true;allowResourceCreate.value=false;pendingResources.value={};issueSearch.value='';chooseFilter('pending');
  const previous=plan.value;plan.value=undefined;restoredTargets.clear();await previous?.dispose();
  try{
    const next=await analyzeSmartArchive(files,{signal,photoCount:photoCount.value,imageResize:policy.value.imageResize,progress:(name,index,count)=>{if(version===generation){stage.value=name;current.value=index;total.value=count;}}});
    if(disposed || version!==generation){await next.dispose();return;}plan.value=next;
    const first=files[0]!;
    sourceName.value=(first.webkitRelativePath || '').split('/')[0]||(files.length===1?first.name:'');
    await prepareArchivePhotos(next,signal,(index,count)=>{stage.value='压缩精选照片';current.value=index;total.value=count;});
    const dates=[...new Set(next.entries.filter(row=>row.decision==='keep').map(row=>row.date).filter(Boolean))];if(dates.length===1)date.value=dates[0]!;
    if(!projectId.value){
      const root=(first.webkitRelativePath || first.name).split('/')[0]!.replace(/\.(?:zip|rar)$/i,'').replace(/^【\d+】/,'').replace(/^第[^：:]{1,8}场[：:]?/,'');
      const matches=projects.value.filter(item=>next.entries.some(row=>row.source.path.split('/').some(part=>part===item.name || part===item.code)) || item.name===root);
      if(matches.length===1)projectId.value=matches[0]!.id;
      else if(root.length>=5){
        // 文件夹通常是活动名称，只用于辅助识别；无匹配不能覆盖用户正在选择的父项目目录。
        try {
          const candidates=(await projectApi.list(root,'',0,50)).items;
          if(candidates.length===1 && (candidates[0]!.name.includes(root)||root.includes(candidates[0]!.name))){
            projectId.value=candidates[0]!.id;
            if(!projects.value.some(item=>item.id===projectId.value))projects.value.unshift(candidates[0]!);
          }
        } catch {
          // 建议项目查询失败时仍呈现文件和逐项问题，用户可以手动选择归档归属。
          notice.value='暂时无法自动匹配项目，请手动选择归档项目。';
        }
      }
    }
    if(!activityName.value){activityName.value=(files[0]!.webkitRelativePath||files[0]!.name).split('/')[0]!.replace(/\.(?:zip|rar)$/i,'').slice(0,160);}
    if(projectId.value)await loadActivities(projectId.value);matchActivity();assignTargets();applyRestore();
    if(restoring.value.length&&projectId.value){await loadProjects();await loadActivities(projectId.value);}
    // 文件没有可识别日期时使用当前活动日期，仍允许在提交前手动修改。
    const startsAt=activities.value[projectId.value]?.find(item=>item.id===activityId.value)?.starts_at;
    if(!date.value&&startsAt)date.value=new Date(startsAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
    flagUnsupported(readyRows.value);showResult();
    stage.value='整理完成';
  }catch(cause){if(!disposed && version===generation)error.value=signal.aborted?'整理已取消，原文件未改动。':cause instanceof Error?cause.message:'整理失败，请重试。';}
  finally{if(version===generation)analyzing.value=false;}
}
function selected(event:Event){const input=event.target as HTMLInputElement;const files=Array.from(input.files || []);input.value='';dropWarning.value='';void choose(files);}
async function drop(event:DragEvent){
  if(busy.value||!policy.value||!event.dataTransfer)return;
  readingDrop.value=true;dropWarning.value='';
  try{
    const {files,unreadable}=await readDroppedFiles(event.dataTransfer);
    if(disposed)return;
    if(unreadable.length)dropWarning.value=`无法读取 ${unreadable.length} 项：${unreadable.join('、')}`;
    if(files.length)await choose(files);
    else if(!unreadable.length)dropWarning.value='没有读取到文件，请选择有内容的文件夹。';
  }catch(cause){dropWarning.value=cause instanceof Error?cause.message:'文件夹读取失败，请重试。';}
  finally{readingDrop.value=false;}
}
function changePhoto(row:SmartArchiveEntry){if(busy.value||!row.photo||hasSaved.value)return;row.photoOverride=row.decision!=='keep';void reselectPhotos();}
async function reselectPhotos(){
  if(!plan.value || busy.value || all.value.some(row=>row.status==='saved'))return;
  analyzing.value=true;controller=new AbortController();
  try{recommendArchivePhotos(plan.value,photoCount.value);await prepareArchivePhotos(plan.value,controller.signal,(index,count)=>{stage.value='更新精选照片';current.value=index;total.value=count;});assignTargets();flagUnsupported(readyRows.value);}
  catch(cause){error.value=cause instanceof Error?cause.message:'照片处理失败。';}finally{analyzing.value=false;stage.value='整理完成';}
}
function matchingCandidates(rows:SmartArchiveEntry[],includeVenue:boolean){
  const speakerKeys=new Set(rows.map(row=>row.speakerKey));
  return plan.value?.candidates.filter(item=>item.kind==='VENUE'?includeVenue:speakerKeys.has(item.key))??[];
}
const resourceReasons:Record<string,string>={
  ADDRESS_REQUIRED:'缺少带门牌的详细地址，请在资源中心确认场地。',
  ORGANIZATION_REQUIRED:'缺少讲师机构，请在「已上传文件」中选择已有讲师。',
  RESOURCE_CONFLICT:'发现同名、同地址或暂不可用的档案，需人工确认。',
  NO_MATCH:'没有匹配的共享档案，需人工确认。',
};
async function resolveResources(project:string,rows:SmartArchiveEntry[],signal:AbortSignal,includeVenue=false){
  const ids=new Map<string,string>();
  if(!publish.value||!auth.can('resource:manage')||!auth.can('resource:read'))return ids;
  const candidates=matchingCandidates(rows,includeVenue);
  for(let start=0;start<candidates.length;start+=40){
    const batch=candidates.slice(start,start+40);
    const result=await apiRequest<{key:string;id?:string;ambiguous:boolean;reason?:string}[]>(`/projects/${project}/historical-materials/resources`,{
      method:'POST',body:JSON.stringify({confirmed:true,allowCreate:allowResourceCreate.value,candidates:batch}),signal,
    });
    for(const item of result){
      if(item.id){ids.set(item.key,item.id);delete pendingResources.value[item.key];}
      else if(item.ambiguous){
        const name=batch.find(candidate=>candidate.key===item.key)?.name;
        if(name)pendingResources.value[item.key]={name,reason:resourceReasons[item.reason||'']||resourceReasons.RESOURCE_CONFLICT!};
      }
    }
  }
  return ids;
}
async function share(row:SmartArchiveEntry,resource:string|undefined,signal:AbortSignal){
  if(!publish.value||!row.speakerKey||!row.materialId||row.sharedId)return;
  try{
    if(!resource)throw Error(pendingResources.value[row.speakerKey]?.reason||'讲师暂未同步，可稍后关联。');
    const result=await apiRequest<{fileId:string}>(`/projects/${row.projectId}/historical-materials/${row.materialId}/shared-resource`,{
      method:'POST',body:JSON.stringify({resourceId:resource,confirmed:true}),signal,
    });
    row.sharedId=result.fileId;row.shareError='';
  }catch(cause){row.shareError=cause instanceof Error?cause.message:'讲师关联失败，请稍后重试。';}
}
// 只追加已有材料的共享关联，上传状态和原归档记录保持独立。
async function linkSpeaker(row:SmartArchiveEntry){
  if(busy.value||!publish.value||!row.speakerKey||!row.materialId)return;
  working.value=true;stage.value='关联讲师';current.value=0;total.value=0;
  const action=new AbortController();controller=action;
  try{
    const ids=await resolveResources(row.projectId,[row],action.signal);
    await share(row,ids.get(row.speakerKey),action.signal);
    if(row.sharedId)emit('saved');
  }catch(cause){row.shareError=cause instanceof Error?cause.message:'讲师关联失败，请稍后重试。';}
  finally{working.value=false;}
}
function requestReplacement(row:SmartArchiveEntry){replacement.value=row;replacementInput.value?.click();}
async function replaceFile(event:Event){
  const input=event.target as HTMLInputElement,file=input.files?.[0],row=replacement.value;
  input.value='';replacement.value=undefined;
  if(!file||!row||busy.value||row.materialId)return;
  // 替换文件的本地校验不使用上一次服务端请求的编号。
  row.errorRequestId=undefined;
  const name=safeUploadFilename(file.name),issue=fileIssue(name,file.size);
  if(issue){row.error=issue;return;}
  const path=row.source.path.replace(/[^/]+$/,()=>name);
  if(!safeRelativePath(path)){row.error='替换文件的路径过长，请缩短文件名后重试。';return;}
  const upload=name===file.name?file:new File([file],name,{type:file.type,lastModified:0});
  // 修改本条的上传快照和幂等指纹，保留材料类别、日期及活动归属。
  analyzing.value=true;stage.value='校验替换文件';current.value=0;total.value=0;
  const action=new AbortController();controller=action;
  try{
    const sourceHash=await fingerprint(upload);
    if(action.signal.aborted||disposed)return;
    Object.assign(row,{
      source:{path,name,size:upload.size,extension:archiveExtension(name),open:async()=>upload},
      sourceHash,preparedFile:upload,preparedSize:upload.size,photo:undefined,progress:0,
      decision:'keep',status:'ready',repair:undefined,error:'',alreadyArchived:false,reason:'已选择替换文件。',
    });
    assignTargets();
  }catch{row.error='无法读取替换文件，请重新选择。';}
  finally{analyzing.value=false;}
  if(row.status==='ready'){
    // 首次保存前只更新预览，仍由用户确认整批归属；已确认的批次才原位补传。
    if(submitted.value&&canSave([row]))await save([row]);
    else {
      targetOpen.value=!hasSaved.value;
      if(!buckets.value.attention.length)chooseFilter('pending');
      else page.value=Math.min(page.value,Math.max(0,Math.ceil(filtered.value.length/pageSize.value)-1));
    }
  }
}
// 服务端拒绝、未发出和结果未知都逐行留档。重试会先按原导入标识核对是否已经入库。
function markArchiveFailure(row:SmartArchiveEntry,cause:unknown,signal:AbortSignal,unsent=false){
  if(unsent&&row.materialId){
    row.status='saved';row.progress=100;row.error='';row.errorRequestId=undefined;row.repair=undefined;
    return;
  }
  row.status=signal.aborted?'cancelled':'failed';
  row.repair=!unsent&&cause instanceof ApiError&&(cause.code==='FILE_REJECTED'||cause.status===413)?'replace':'retry';
  const message=cause instanceof Error?cause.message:'归档失败，请重试。';
  row.error=unsent?(signal.aborted?'本文件尚未发送，可以继续归档。':translateUi('本文件尚未发送。{0}',[message])):message;
  row.errorRequestId=cause instanceof ApiError?cause.requestId:undefined;
}
async function save(rows=readyRows.value){
  if(!plan.value||!canSave(rows))return;
  working.value=true;error.value='';notice.value='';resourceWarning.value='';
  controller=new AbortController();const signal=controller.signal;
  submitted.value=true;targetOpen.value=false;chooseFilter('pending');
  current.value=0;total.value=rows.length;stage.value='核对归档目标';
  try{
    if(newProject.value||newActivity.value){
      stage.value='建立历史资料归属';
      const target=await apiRequest<{projectId:string;projectName:string;activityId:string|null;activityName:string}>('/historical-materials/target',{method:'POST',body:JSON.stringify({projectId:newProject.value?null:projectId.value,typeId:newProject.value?typeId.value:null,projectName:newProject.value?projectName.value:null,activityId:null,activityName:newActivity.value?activityName.value:null,date:date.value||kept.value[0]!.date}),signal});
      projectId.value=target.projectId;activityId.value=target.activityId||'';newProject.value=false;newActivity.value=false;
      assignTargets(true);
      await loadProjects();delete activities.value[projectId.value];await loadActivities(projectId.value);
    }
    assignTargets();
    stage.value='核对已归档文件';
    for(const project of new Set(rows.map(row=>row.projectId))){
      const projectRows=rows.filter(row=>row.projectId===project);
      const entries=projectRows.filter(row=>!row.materialId);
      for(let index=0;index<entries.length;index+=500){
        const chunk=entries.slice(index,index+500);
        const checks=await Promise.all(chunk.map(async row=>({importId:await archiveImportId(row),sha256:row.sourceHash,activityId:row.activityId||null})));
        try{
          const result=await apiRequest<{importId:string;duplicate:boolean;materialId?:string}[]>(`/projects/${project}/historical-materials/check`,{
            method:'POST',body:JSON.stringify(checks),signal,
          });
          const found=new Map(result.filter(item=>item.duplicate).map(item=>[item.importId,item.materialId]));
          chunk.forEach((row,i)=>{row.materialId=found.get(checks[i]!.importId);row.alreadyArchived=!!row.materialId;});
        }catch(cause){
          // 核对临时失败时交给原上传接口逐条鉴权、扫描和幂等核对；权限等业务错误仍终止本次提交。
          if(signal.aborted||!(cause instanceof ApiError&&(cause.code==='FILE_IN_RECYCLE_BIN'||[502,503,504].includes(cause.status))))throw cause;
        }
      }
    }
    let cursor=0;
    async function next(){while(cursor<rows.length&&!signal.aborted){const row=rows[cursor++]!;
      row.status='uploading';row.error='';row.errorRequestId=undefined;row.repair=undefined;row.progress=0;row.bytesPerSecond=undefined;stage.value='归档材料';
      try{
        if(!row.materialId){
          const file=await loadArchiveUpload(row,signal),issue=fileIssue(file.name,file.size);
          if(issue)throw new ApiError(400,'FILE_REJECTED',issue);
          const body=new FormData();body.append('file',file);body.append('name',file.name);body.append('categoryId',row.categoryId);body.append('materialDate',row.date || date.value);body.append('originalPath',row.source.path);body.append('importId',await archiveImportId(row));if(row.activityId)body.append('activityId',row.activityId);
          const result=await uploadFile<{materialId:string;duplicate:boolean}>(`/projects/${row.projectId}/historical-materials`,body,value=>{row.progress=value;},signal,(_sent,_total,speed)=>{row.bytesPerSecond=speed;});
          // 字节已发完或 HTTP 成功都不足以确认入库；缺少回执时用原导入标识重查。
          if(!result?.materialId)throw Error('服务端未返回归档编号，请核对后重试。');
          row.materialId=result.materialId;row.alreadyArchived=result.duplicate;
        }
        row.progress=100;row.status='saved';
      }catch(cause){markArchiveFailure(row,cause,signal);}
      current.value++;
    }}
    // 最多两个文件并行，减少逐文件等待；大课件仍由既有大小额度、扫描队列及服务端授权控制。
    await Promise.all([next(),next()]);
    if(signal.aborted)for(const row of rows.slice(cursor))markArchiveFailure(row,undefined,signal,true);
    const saved=rows.filter(row=>row.status==='saved');
    if(!signal.aborted&&publish.value&&saved.length){
      // 先确认材料入库，再处理共享资源；失败或取消的批次不提前新增档案。
      stage.value='匹配讲师与场地';
      for(const project of new Set(saved.map(row=>row.projectId))){
        if(signal.aborted)break;
        const projectRows=saved.filter(row=>row.projectId===project);
        try{
          const ids=await resolveResources(project,projectRows,signal,true);
          for(const row of projectRows){if(signal.aborted)break;await share(row,ids.get(row.speakerKey),signal);}
        }catch(cause){
          if(!signal.aborted)resourceWarning.value='共享资源暂时无法同步，请稍后补关联。';
        }
      }
    }
    if(saved.length)emit('saved');
    notice.value=signal.aborted?'已停止发送后续文件。继续归档时会先核对已保存结果。'
      :!buckets.value.attention.length&&!buckets.value.pending.length?'本批归档完成，原文件保持不变。':'';
  }catch(cause){
    error.value=cause instanceof Error?cause.message:'归档暂未完成。';
    targetOpen.value=!hasSaved.value;
    for(const row of rows)if(row.status!=='saved')markArchiveFailure(row,cause,signal,true);
    if(rows.some(row=>row.status==='saved'))emit('saved');
  }finally{working.value=false;showResult();}
}
interface RestoreRow {path:string;sourceHash:string;projectId:string;activityId:string;categoryId:string;date:string;materialId?:string;sharedId?:string;status:string}
function exportResult(){
  if(!plan.value)return;
  const result={version:2,entries:all.value.map(row=>({path:row.source.path,sourceHash:row.sourceHash,projectId:row.projectId,activityId:row.activityId,categoryId:row.categoryId,date:row.date || date.value,status:row.status,materialId:row.materialId,sharedId:row.sharedId,decision:row.decision,role:row.role,reason:row.reason,error:row.error,requestId:row.errorRequestId,shareError:row.shareError,aliases:row.aliases}))};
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
    });applyRestore();flagUnsupported(readyRows.value);if(projectId.value){await loadProjects();await loadActivities(projectId.value);}notice.value='恢复清单已读取，请重新选择原文件夹；系统按原路径与内容指纹恢复结果。';
  }catch(cause){error.value=cause instanceof Error?cause.message:'恢复清单读取失败。';}
}
onMounted(async()=>{try{[policy.value,categories.value]=await Promise.all([apiRequest<FilePolicy>('/resource-files/policy'),materialApi.categories()]);await loadProjects();if(projectId.value){await loadActivities(projectId.value);if(activityId.value){const activity=activities.value[projectId.value]?.find(item=>item.id===activityId.value);if(activity)date.value=new Date(activity.starts_at).toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});}}}catch(cause){error.value=cause instanceof Error?cause.message:'归档配置读取失败。';}});
onBeforeUnmount(()=>{disposed=true;generation++;controller?.abort();void plan.value?.dispose();});
</script>
<template>
  <el-dialog
    class="history-archive-dialog smart-archive-dialog" :model-value="true"
    :title="$t('历史材料智能归档')" width="min(1000px, calc(100vw - 24px))"
    :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy" @close="emit('close')"
  >
    <input ref="folderInput" class="smart-hidden" type="file" webkitdirectory multiple :disabled="busy" :aria-label="$t('选择上传文件夹')" @change="selected" />
    <input ref="filesInput" class="smart-hidden" type="file" multiple :disabled="busy" :aria-label="$t('选择上传文件')" @change="selected" />
    <input ref="restoreInput" class="smart-hidden" type="file" accept=".json" :aria-label="$t('恢复上次归档')" :disabled="busy" @change="restore" />
    <input ref="replacementInput" class="smart-hidden" type="file" :aria-label="$t('选择替换文件')" :disabled="busy" @change="replaceFile" />

    <p v-if="error" class="smart-alert" role="alert">{{ $t(error) }}</p>
    <p v-if="policy && !policy.available" class="smart-alert" role="alert">{{ $t('文件服务未启用，可先整理预览，暂不能保存。') }}</p>
    <p v-if="notice && (!submitted || buckets.attention.length || buckets.pending.length)" class="smart-message" role="status">{{ $t(notice) }}</p>

    <p v-if="dropWarning" class="smart-message" role="alert">{{ dropWarning }}</p>
    <section v-if="!plan" class="smart-source" @dragover.prevent @drop.prevent="drop">
      <span class="smart-source-icon"><AppIcon name="folder" :size="22" /></span>
      <h3>{{ $t('选择要归档的材料') }}</h3>
      <div role="note">
        <p>{{ $t('可拖入文件、文件夹、ZIP 或 RAR。7Z、加密包和分卷包请先在本机解压。') }}</p>
        <p v-if="policy?.available">
          {{ $t('可保存的文件格式：{0}', [policy.extensions.join('、')]) }} ·
          {{ $t(policy.extensions.includes('pptx')&&policy.extensionMaxBytes?.pptx?'其他格式单文件最多 {0}':'单文件最多 {0}',[formatFileSize(policy.maxBytes,dateLocale())]) }}
          <span v-if="policy.extensions.includes('pptx')&&policy.extensionMaxBytes?.pptx"> · PPTX {{ $t('单文件最多 {0}',[formatFileSize(policy.extensionMaxBytes.pptx,dateLocale())]) }}</span>
        </p>
        <p v-if="policy?.available&&policy.imageResize?.extensions.some(ext=>policy?.extensions.includes(ext)) && policy.maxImagePixels">{{ $t('大尺寸 JPG、PNG 会自动缩小后保存，本机原图不受影响。') }}</p>
      </div>
      <div class="smart-actions">
        <button type="button" class="primary-action" :disabled="busy||!policy" @click="folderInput?.click()">{{ $t('选择整个文件夹') }}</button>
        <button type="button" class="secondary-action" :disabled="busy||!policy" @click="filesInput?.click()">{{ $t('选择文件或压缩包') }}</button>
      </div>
      <button type="button" class="identity-link" :disabled="busy" @click="restoreInput?.click()">{{ $t('恢复上次归档') }}</button>
    </section>

    <p v-if="readingDrop&&!analyzing" role="status">{{ $t("正在读取文件夹…") }}</p>
    <div v-if="analyzing||working" class="smart-progress">
      <div role="status"><strong>{{ $t(stage) }}</strong><span v-if="total">{{ current }} / {{ total }}</span></div>
      <progress v-if="total" :value="current" :max="total" :aria-label="$t('归档进度')"></progress>
      <button type="button" class="secondary-action" @click="controller?.abort()">{{ $t('停止') }}</button>
    </div>

    <template v-if="plan">
      <header class="smart-batch" @dragover.prevent @drop.prevent="!submitted&&drop($event)">
        <div class="smart-batch-title">
          <AppIcon name="folder" :size="18" />
          <strong v-if="sourceName">{{ sourceName }}</strong>
          <span>{{ $t('{0} 份文件',[all.length]) }}</span>
        </div>
        <div v-if="!submitted" class="smart-actions">
          <button type="button" class="identity-link" :disabled="busy" @click="folderInput?.click()">{{ $t('更换文件夹') }}</button>
          <button type="button" class="identity-link" :disabled="busy" @click="filesInput?.click()">{{ $t('更换文件') }}</button>
        </div>
      </header>

      <section class="smart-target">
        <div class="smart-target-summary">
          <p>{{ $t(hasSaved?'归档至':'将归档到') }} <strong>{{ targetSummary }}</strong></p>
          <button v-if="!hasSaved" type="button" class="identity-link" :disabled="busy"
            aria-controls="smart-target-form" :aria-expanded="targetOpen" @click="targetOpen=!targetOpen">
            {{ targetOpen?$t('收起设置'):$t('编辑归档归属') }}
          </button>
        </div>
        <div v-if="targetOpen && !hasSaved" id="smart-target-form" class="smart-target-panel">
          <div v-if="!newProject" class="smart-search">
            <input v-model="query" :placeholder="$t('搜索目标历史项目')" :aria-label="$t('搜索目标历史项目')" :disabled="busy" @keydown.enter.prevent="loadProjects" />
            <button type="button" class="secondary-action" :disabled="busy" @click="loadProjects">{{ $t('搜索') }}</button>
            <button type="button" class="identity-link" :disabled="busy" @click="showProjects">{{ $t('显示可选项目') }}</button>
          </div>
          <p v-if="!newProject&&!projects.length&&!busy" class="smart-message" role="status">{{ $t('未找到目标项目。请搜索父项目名称或编号，而不是活动名称；未录入的历史项目与活动可在这里直接新建。') }}</p>
          <div class="smart-target-fields">
            <label v-if="newProject">{{ $t('历史项目名称') }}<input v-model="projectName" maxlength="160" :disabled="busy" /></label>
            <label v-if="newProject">{{ $t('项目类型') }}
              <ArtSelect v-model="typeId" :disabled="busy">
                <option value="">{{ $t('请选择项目类型') }}</option>
                <option v-for="type in catalog?.types||[]" :key="type.id" :value="type.id">{{ type.name }}</option>
              </ArtSelect>
            </label>
            <label v-if="!newProject">{{ $t('目标项目') }}
              <ArtSelect v-model="projectId" :disabled="busy" @change="projectChanged">
                <option value="">{{ $t('请选择一次归档项目') }}</option>
                <option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option>
              </ArtSelect>
            </label>
            <label v-if="newActivity">{{ $t('历史活动名称') }}<input v-model="activityName" maxlength="160" :disabled="busy" /></label>
            <label v-if="!newProject&&!newActivity">{{ $t('活动') }}
              <ArtSelect v-model="activityId" :disabled="busy" @change="assignTargets(true)">
                <option value="">{{ $t('项目级材料（不关联具体活动）') }}</option>
                <option v-for="activity in activities[projectId]||[]" :key="activity.id" :value="activity.id">{{ activity.name }}</option>
              </ArtSelect>
            </label>
            <label>{{ $t('历史材料日期') }}<ArtDatePicker v-model="date" type="date" :disabled="busy" /></label>
          </div>
          <p v-if="projectId&&manageable[projectId]===false" class="smart-alert" role="status">{{ $t('当前账号仅可查看该项目，请选择可管理的归档项目。') }}</p>
          <div class="smart-target-tools">
            <div class="smart-actions">
              <button type="button" class="identity-link" :disabled="busy" @click="chooseNewProject">
                {{ $t(newProject?'改选已有项目':'在这里新建历史项目') }}
              </button>
              <button v-if="projectId||newProject" type="button" class="identity-link" :disabled="busy" @click="newActivity=!newActivity">
                {{ $t(newProject?(newActivity?'仅归入项目级材料':'同时建立历史活动'):(newActivity?'改选已有活动':'在这里新建历史活动')) }}
              </button>
            </div>
            <label v-if="all.some(row=>row.photo&&row.role==='PHOTO')" class="smart-photo-select">
              {{ $t('活动照片处理') }}
              <ArtSelect v-model="photoCount" :disabled="busy" @change="reselectPhotos">
                <option :value="0">{{ $t('全部保留') }}</option>
                <option :value="3">3</option><option :value="5">5</option><option :value="10">10</option>
              </ArtSelect>
            </label>
          </div>
          <label v-if="auth.can('resource:manage')&&auth.can('resource:read')" class="smart-publish">
            <input v-model="publish" type="checkbox" :disabled="busy" />
            {{ $t('同步整理讲师课件与场地到共享资源，原课件只保存一份') }}
          </label>
          <label v-if="publish&&usedCandidates.length" class="smart-publish">
            <input v-model="allowResourceCreate" type="checkbox" :disabled="busy" />
            {{ $t('允许新建信息完整且没有匹配档案的资源') }}
          </label>
          <p v-if="publish&&usedCandidates.length" class="smart-message">{{ $t('本批将核对共享资源') }} · {{ usedCandidates.map(item=>item.name).join('、') }}</p>
        </div>
      </section>

      <section class="smart-results" :aria-label="$t('文件归档明细')">
        <div class="smart-results-heading">
          <h3>{{ $t(submitted?'归档结果':'归档预览') }}</h3>
          <span v-if="!submitted&&readyRows.length">{{ $t('预计上传') }} {{ sizes(uploadBytes) }}</span>
          <span v-else-if="notice&&!buckets.attention.length&&!buckets.pending.length" role="status">{{ $t(notice) }}</span>
        </div>
        <div class="smart-summary" role="group" :aria-label="$t('按归档状态筛选')">
          <button v-for="key in summaryKinds" v-show="buckets[key].length||filter===key" :key="key" type="button"
            :class="{'smart-attention-tab':key==='attention'}" :aria-pressed="filter===key" @click="chooseFilter(key)">
            {{ $t(labels[key]) }} <strong>{{ buckets[key].length }}</strong>
          </button>
        </div>
        <div v-if="filter==='attention'" class="smart-issue-tools">
          <p>{{ $t('这里汇总本批所有文件夹的问题。可按文件名或路径查找，并直接在对应行替换或重试。') }}</p>
          <input v-model="issueSearch" type="search" :aria-label="$t('搜索问题文件')" :placeholder="$t('搜索问题文件')" :disabled="busy" @input="page=0" />
          <p v-if="readyRows.length" role="status">{{ $t('{0} 份已通过检查的文件可以先归档。',[readyRows.length]) }}</p>
        </div>
        <p v-if="resourceWarning" class="smart-message" role="status">{{ $t(resourceWarning) }}</p>
        <details v-if="Object.keys(pendingResources).length" class="smart-message">
          <summary>{{ $t('待确认共享资源 {0} 项',[Object.keys(pendingResources).length]) }}</summary>
          <ul><li v-for="(item,key) in pendingResources" :key="key"><strong>{{ item.name }}</strong> · {{ $t(item.reason) }}</li></ul>
        </details>
        <p v-if="!filtered.length" class="smart-empty">{{ $t(filter==='attention'&&issueSearch.trim()?'没有匹配的问题文件':'此分类暂无文件') }}</p>
        <ul v-else class="smart-file-list" :aria-label="$t(labels[filter])">
          <li v-for="row in visible" :key="row.id" class="smart-file-row">
            <img v-if="row.photo" class="smart-file-icon" :src="row.photo.thumbnail" alt="" />
            <span v-else class="smart-file-icon"><AppIcon name="file" :size="18" /></span>
            <div class="smart-file">
              <strong>{{ row.source.name }}</strong>
              <small>{{ $t(archiveRoleNames[row.role]) }} · {{ sizes(row.source.size) }}<template v-if="row.source.path.includes('/')"> · {{ row.source.path.slice(0,row.source.path.lastIndexOf('/')) }}</template></small>
              <p v-if="row.error||row.decision!=='keep'||row.resizeOnServer" class="smart-file-reason" :class="{'is-error':filter==='attention'}">{{ $t(row.error||row.reason) }}</p>
              <p v-if="row.errorRequestId" class="smart-file-hint">{{ $t('请求编号 {0}',[row.errorRequestId]) }}</p>
              <p v-if="row.error.includes('嵌入内容')" class="smart-file-hint">{{ $t('可先导出 PDF，或移除嵌入对象后重新选择。') }}</p>
              <p v-if="row.shareError&&filter==='followup'" class="smart-file-hint">{{ $t(row.shareError) }}</p>
              <label v-if="row.role==='COURSEWARE'&&row.decision==='keep'&&!row.sharedId&&(filter==='pending'||filter==='followup'&&publish&&speakers.length)">
                {{ $t('关联讲师（可稍后处理）') }}
                <ArtSelect v-model="row.speakerKey" :disabled="busy">
                  <option value="">{{ $t('先归档，稍后关联') }}</option>
                  <option v-for="speaker in speakers" :key="speaker.key" :value="speaker.key">{{ speaker.name }} · {{ speaker.organization }}</option>
                </ArtSelect>
              </label>
              <p v-else-if="filter==='followup'&&!row.shareError" class="smart-file-hint">{{ $t('可在「已上传文件」中关联讲师。') }}</p>
              <label v-if="row.decision==='keep'&&!row.materialId&&filter==='pending'">
                {{ $t('材料分类') }}
                <ArtSelect v-model="row.categoryId" :disabled="busy">
                  <option v-for="category in categories.filter(item=>item.status==='ACTIVE')" :key="category.id" :value="category.id">{{ category.name }}</option>
                </ArtSelect>
              </label>
              <progress v-if="row.status==='uploading'" :value="row.progress" max="100" :aria-label="$t('归档进度')"></progress>
            </div>
            <div class="smart-file-state">
              <span class="smart-status" :class="{'is-error':filter==='attention','is-saved':row.status==='saved'}">{{ $t(uploadStatus(row)) }}</span>
              <button v-if="row.repair==='replace'||row.decision==='review'" type="button" class="secondary-action" :disabled="busy||!policy?.available" @click="requestReplacement(row)">{{ $t('替换文件') }}</button>
              <button v-else-if="row.repair==='retry'" type="button" class="secondary-action" :disabled="!canSave([row])" @click="save([row])">{{ $t('重试') }}</button>
              <button v-else-if="filter==='followup'&&row.speakerKey&&publish" type="button" class="secondary-action" :disabled="busy" @click="linkSpeaker(row)">{{ $t('保存关联') }}</button>
              <button v-else-if="row.photo&&row.role==='PHOTO'&&!hasSaved" type="button" class="identity-link" :disabled="busy" @click="changePhoto(row)">
                {{ row.decision==='keep'?$t('换掉这张'):$t('保留这张') }}
              </button>
            </div>
          </li>
        </ul>
        <PaginationControl v-if="filtered.length>pageSize" :page="page" :page-size="pageSize" :total="filtered.length" :busy="busy" @change="(next,size)=>{page=next;pageSize=size}" />
        <p v-if="!submitted&&pendingSpeakers" class="smart-message">{{ $t('{0} 份课件讲师待关联，可先归入活动材料，不影响本批归档。',[pendingSpeakers]) }}</p>
      </section>
    </template>

    <template #footer>
      <div class="smart-footer">
        <p v-if="batchBlocker" class="smart-blocker" role="status">{{ $t(batchBlocker) }}</p>
        <button v-if="plan" type="button" class="identity-link" :disabled="busy" @click="exportResult">{{ $t('导出结果与恢复清单') }}</button>
        <div class="smart-actions">
          <button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t('关闭') }}</button>
          <button v-if="submitted&&retryRows.length>1" type="button" class="secondary-action" :disabled="!canSave(retryRows)" @click="save(retryRows)">
            {{ $t('重试 {0} 份',[retryRows.length]) }}
          </button>
          <button v-if="readyRows.length" type="button" class="primary-action" :disabled="!canSave(readyRows)" @click="save()">
            {{ $t('归档 {0} 份',[readyRows.length]) }}
          </button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
/* 批次归属、筛选与文件列表共用一块连续内容区，异常状态使用现有语义颜色。 */
.smart-hidden{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none;clip-path:inset(50%)}
.smart-actions,.smart-footer,.smart-batch,.smart-batch-title,.smart-target-summary,.smart-target-tools,.smart-results-heading,.smart-progress,.smart-progress>div{display:flex;align-items:center;gap:10px}
.smart-actions{flex-wrap:wrap}
.smart-source{display:grid;justify-items:center;gap:12px;padding:28px 16px;border:1px dashed var(--rs-border-strong);border-radius:10px;background:var(--rs-surface-subtle);text-align:center}
.smart-source h3,.smart-source p,.smart-target-summary p,.smart-results-heading h3{margin:0}
.smart-source p,.smart-message,.smart-batch-title span,.smart-target-summary p,.smart-results-heading span,.smart-file small,.smart-file-hint{color:var(--rs-text-secondary)}
.smart-source .smart-actions{justify-content:center}
.smart-source-icon,.smart-file-icon{display:grid;place-items:center;flex-shrink:0;width:34px;height:34px;border:1px solid var(--rs-border);border-radius:7px;background:var(--rs-surface-subtle);color:var(--rs-text-secondary)}
img.smart-file-icon{object-fit:cover}
.smart-progress{padding:10px 0;flex-wrap:wrap}
.smart-progress progress{flex:1;min-width:90px;accent-color:var(--rs-primary)}
.smart-batch,.smart-target-summary,.smart-target-tools,.smart-results-heading{justify-content:space-between;flex-wrap:wrap}
.smart-batch{padding:0 0 10px;border-bottom:1px solid var(--rs-border)}
.smart-batch-title{min-width:0;flex-wrap:wrap}
.smart-batch-title strong,.smart-target-summary p,.smart-file strong,.smart-file small,.smart-file p{overflow-wrap:anywhere}
.smart-target{padding:10px 0;border-bottom:1px solid var(--rs-border)}
.smart-target-summary strong{color:var(--rs-text);margin-inline-start:7px;font-weight:600}
.smart-target-panel{display:grid;gap:11px;margin-top:10px;padding:12px;background:var(--rs-surface-subtle);border-radius:8px}
.smart-target-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.smart-target-fields label,.smart-file label{display:grid;gap:5px;min-width:0}
.smart-target-fields input,.smart-search input{box-sizing:border-box;min-width:0;width:100%;min-height:36px;padding:7px 10px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface);color:var(--rs-text);font:inherit}
.smart-search{display:flex;align-items:center;gap:8px}
.smart-search input{flex:1;min-width:130px}
.smart-photo-select,.smart-publish{display:flex;align-items:center;gap:8px;color:var(--rs-text-secondary)}
.smart-photo-select :deep(.el-select){width:106px}
.smart-results{padding-top:15px}
.smart-results-heading h3{font-size:16px;font-weight:650}
.smart-summary{display:flex;gap:16px;flex-wrap:wrap;border-bottom:1px solid var(--rs-border)}
.smart-summary button{padding:10px 2px 9px;border:0;border-bottom:2px solid transparent;background:none;color:var(--rs-text-secondary);cursor:pointer;font:inherit}
.smart-summary button:hover,.smart-summary button[aria-pressed="true"]{color:var(--rs-text)}
.smart-summary button[aria-pressed="true"]{border-bottom-color:var(--rs-primary);font-weight:600}
.smart-summary strong{margin-inline-start:4px;font-variant-numeric:tabular-nums;font-weight:600}
.smart-summary .smart-attention-tab strong,.smart-status.is-error,.smart-file-reason.is-error,.smart-alert{color:var(--rs-danger)}
.smart-issue-tools{display:grid;gap:6px;padding:10px 0;color:var(--rs-text-secondary)}
.smart-issue-tools p{margin:0}
.smart-issue-tools input{width:min(100%,24rem)}
.smart-file-list{list-style:none;margin:0;padding:0}
.smart-file-row{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:11px;align-items:start;padding:12px 0;border-bottom:1px solid var(--rs-border)}
.smart-file{display:grid;gap:4px;min-width:0}
.smart-file strong{font-weight:600;color:var(--rs-text)}
.smart-file small,.smart-file-hint,.smart-status{font-size:12px}
.smart-file p{margin:0}
.smart-file label{max-width:340px;margin-top:4px;color:var(--rs-text-secondary)}
.smart-file progress{max-width:100%;accent-color:var(--rs-primary)}
.smart-file-state{display:flex;align-items:center;gap:10px}
.smart-file-state .secondary-action{min-height:30px;padding:5px 10px;font-size:12px}
.smart-status{color:var(--rs-text-secondary)}
.smart-status.is-saved{color:var(--rs-success)}
.smart-message,.smart-alert,.smart-empty{margin:8px 0;line-height:1.65}
.smart-empty{padding:12px 0;color:var(--rs-text-secondary)}
.smart-footer{justify-content:space-between;flex-wrap:wrap}
.smart-blocker{flex-basis:100%;margin:0;text-align:start;color:var(--rs-text-secondary)}
.smart-footer .smart-actions{margin-inline-start:auto}
@media(max-width:700px){
  .smart-target-fields{grid-template-columns:repeat(2,minmax(0,1fr))}
  .smart-search{flex-wrap:wrap}
  .smart-file-state{align-items:flex-end;flex-direction:column;gap:6px}
}
@media(max-width:480px){
  .smart-target-fields{grid-template-columns:1fr}
  .smart-batch{align-items:flex-start}
  .smart-summary{gap:10px}
  .smart-source{padding:18px 10px}
}
</style>
