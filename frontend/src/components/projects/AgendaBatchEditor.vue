<script setup lang="ts">
import { computed, ref } from 'vue';
import { VueDraggable } from 'vue-draggable-plus';
import { ApiError, apiRequest } from '../../api/http';
import { localDateTime, type Activity, type Agenda } from '../../api/activities';
import type { ProjectDetail } from '../../api/projects';
import ArtInputSelect from '../art/ArtInputSelect.vue';
import ResourcePicker from './ResourcePicker.vue';

/** 整张议程表只在保存时提交；排序不改时间，失败保留每行填写及服务端错误位置。 */
const props=defineProps<{project:ProjectDetail;activity:Activity;rows:Agenda[]}>();
const emit=defineEmits<{close:[];saved:[]}>();
const labels:Record<string,string>={CHECKIN:'签到',SPEECH:'致辞',POLICY:'政策宣讲',COURSE:'课程',INTERACTION:'互动'};
interface Draft {key:string;id?:string;revision:number;name:string;kind:string;startsAt:string;endsAt:string;lecturerId:string|null;description:string;conflictAcknowledged:boolean;details:boolean;error:string;conflict:boolean}
const drafts=ref<Draft[]>(props.rows.filter(row=>!row.cancelled).map(row=>({key:row.id,id:row.id,revision:row.revision,name:row.name,kind:labels[row.kind]||row.kind,startsAt:localDateTime(row.starts_at),endsAt:localDateTime(row.ends_at),lecturerId:row.lecturer_id,description:row.description,conflictAcknowledged:false,details:false,error:'',conflict:false})));
const paste=ref(''),busy=ref(false),error=ref('');
const options=computed(()=>[...new Set([...Object.values(labels),...drafts.value.map(row=>row.kind)])]);
function add(name='',after=drafts.value.length-1){
 const previous=drafts.value[after],start=previous?.endsAt||localDateTime(props.activity.starts_at);
 // 新行以可修改的草稿承接上一行时间；沿用上一行时长，首次默认半小时，不修改活动边界。
 const duration=previous?new Date(previous.endsAt).getTime()-new Date(previous.startsAt).getTime():30*60000;
 const end=Math.min(new Date(start).getTime()+(duration>0?duration:30*60000),new Date(props.activity.ends_at).getTime());
 drafts.value.splice(after+1,0,{key:crypto.randomUUID(),revision:0,name,kind:'课程',startsAt:start,endsAt:end>new Date(start).getTime()?localDateTime(new Date(end).toISOString()):'',lecturerId:null,description:'',conflictAcknowledged:false,details:false,error:'',conflict:false});
}
if(!drafts.value.length)add();
function duplicate(index:number){const row=drafts.value[index]!;add(row.name,index);const next=drafts.value[index+1]!;next.kind=row.kind;next.lecturerId=row.lecturerId;next.description=row.description;}
function move(index:number,delta:number){const [row]=drafts.value.splice(index,1);drafts.value.splice(index+delta,0,row!);}
function pasteNames(){const names=paste.value.split(/\r?\n/).map(value=>value.trim()).filter(Boolean),last=drafts.value.at(-1);if(names.length&&last&&!last.id&&!last.name.trim()&&!last.description&&!last.lecturerId)last.name=names.shift()!;for(const name of names)add(name);paste.value='';}
function overlap(index:number){const row=drafts.value[index]!;return drafts.value.some((other,position)=>position!==index&&row.startsAt<other.endsAt&&row.endsAt>other.startsAt)?'与其他议程时段重叠，请核对':'';}
async function save(){
 if(busy.value)return;error.value='';drafts.value.forEach(row=>{row.error='';row.conflict=false;});
 for(const row of drafts.value){if(!row.name.trim()||!row.kind.trim()||!row.startsAt||!row.endsAt)row.error='请填写名称、类型及起止时间';else if(row.endsAt<=row.startsAt||new Date(row.startsAt)<new Date(props.activity.starts_at)||new Date(row.endsAt)>new Date(props.activity.ends_at))row.error='起止时间须有效且位于活动时间内';}
 if(drafts.value.some(row=>row.error))return;
 busy.value=true;
 try{await apiRequest(`/projects/${props.project.id}/activities/${props.activity.id}/agenda`,{method:'PUT',body:JSON.stringify({activityRevision:props.activity.revision,items:drafts.value.map((row,index)=>({id:row.id||null,value:{name:row.name,kind:Object.entries(labels).find(([,text])=>text===row.kind)?.[0]||row.kind,sortOrder:index+1,startsAt:new Date(row.startsAt).toISOString(),endsAt:new Date(row.endsAt).toISOString(),lecturerId:row.lecturerId,description:row.description,revision:row.revision,conflictAcknowledged:row.conflictAcknowledged,reason:''}}))})});emit('saved');}
 catch(cause){error.value=cause instanceof Error?cause.message:'议程保存失败，请重试。';if(cause instanceof ApiError&&cause.details&&typeof cause.details==='object')for(const [field,message] of Object.entries(cause.details)){const match=field.match(/items[.\[]([0-9]+)/);const row=match?drafts.value[Number(match[1])]:undefined;if(row){row.error=String(message);row.conflict=cause.code==='LECTURER_CONFLICT';if(row.conflict)row.details=true;}}}
 finally{busy.value=false;}
}
</script>
<template>
 <el-dialog :model-value="true" title="批量编辑议程" width="min(1120px,calc(100vw - 24px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
  <p class="agenda-help">顺序自动编号，可拖动把手或上移、下移；调整顺序保留已填时间。新增行承接上一条结束时间，时长可修改。</p>
  <p v-if="error" role="alert" class="identity-error">{{error}}</p>
  <div class="agenda-paste"><label>批量添加名称（每行一条）<textarea v-model="paste" rows="2" :disabled="busy" placeholder="签到入场&#10;开场致辞&#10;主题课程" /></label><button type="button" class="secondary-action" :disabled="busy||!paste.trim()" @click="pasteNames">生成议程</button></div>
  <VueDraggable v-model="drafts" handle=".agenda-handle" :disabled="busy" class="agenda-editor-rows">
   <article v-for="(row,index) in drafts" :key="row.key" class="agenda-editor-row" :aria-label="`第${index+1}条议程`">
    <div class="agenda-row-actions"><button type="button" class="agenda-handle secondary-action" :disabled="busy" :aria-label="`拖动第${index+1}条议程`">⠿ {{index+1}}</button><button type="button" class="identity-link" :disabled="busy||index===0" @click="move(index,-1)">上移</button><button type="button" class="identity-link" :disabled="busy||index===drafts.length-1" @click="move(index,1)">下移</button><button type="button" class="identity-link" :disabled="busy" @click="duplicate(index)">复制</button><button v-if="!row.id" type="button" class="identity-link" :disabled="busy" @click="drafts.splice(index,1)">移除</button></div>
    <div class="agenda-editor-fields"><label>名称<input v-model="row.name" :disabled="busy" maxlength="160" /></label><label>类型<ArtInputSelect v-model="row.kind" :options="options" :disabled="busy" maxlength="100" /></label><label>开始<ArtDatePicker v-model="row.startsAt" type="datetime-local" :disabled="busy" /></label><label>结束<ArtDatePicker v-model="row.endsAt" type="datetime-local" :disabled="busy" /></label></div>
    <p v-if="row.error" role="alert" class="identity-error">{{row.error}}</p><p v-else-if="overlap(index)" class="agenda-help">{{overlap(index)}}</p>
    <button type="button" class="identity-link" :disabled="busy" :aria-expanded="row.details" @click="row.details=!row.details">{{row.details?'收起详细关联':'讲师与详细说明'}}</button>
    <div v-if="row.details" class="agenda-editor-details"><ResourcePicker v-if="project.enabledModules.includes('lecturers')" v-model="row.lecturerId" :project-id="project.id" kind="LECTURER" label="授课讲师 / 机构（可不选）" /><label>详细说明<textarea v-model="row.description" :disabled="busy" maxlength="2000" /></label><label v-if="row.conflict" class="project-check"><input v-model="row.conflictAcknowledged" type="checkbox" :disabled="busy" />已线下核对并接受讲师时段冲突</label></div>
   </article>
  </VueDraggable>
  <button type="button" class="secondary-action" :disabled="busy" @click="add()">新增一行</button>
  <template #footer><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button type="button" class="primary-action" :disabled="busy||!drafts.length" @click="save">{{busy?'正在保存…':'保存全部议程'}}</button></template>
 </el-dialog>
</template>
<style scoped>
/* 一行聚焦名称、类型与时间；窄屏自然换行，移动按钮始终可见，不依赖拖拽。 */
.agenda-help{color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);line-height:1.7}.agenda-paste{display:flex;align-items:flex-end;gap:12px;margin-bottom:16px}.agenda-paste label{flex:1}.agenda-editor-row{border:1px solid var(--rs-border);border-radius:8px;padding:14px;margin-bottom:12px}.agenda-row-actions{display:flex;gap:14px;align-items:center;margin-bottom:12px;flex-wrap:wrap}.agenda-handle{cursor:grab}.agenda-editor-fields{display:grid;grid-template-columns:1.3fr .9fr 1fr 1fr;gap:12px;margin-bottom:10px}label{display:grid;gap:6px;min-width:0;font-size:var(--rs-font-size-body)}input,textarea{box-sizing:border-box;width:100%;padding:9px 12px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface);color:var(--rs-text);font:inherit}.agenda-editor-details{display:grid;gap:12px;margin-top:12px}.project-check{display:flex}.project-check input{width:auto}@media(max-width:800px){.agenda-editor-fields{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:500px){.agenda-editor-fields{grid-template-columns:1fr}.agenda-paste{align-items:stretch;flex-direction:column}.agenda-row-actions{gap:12px}}
</style>
