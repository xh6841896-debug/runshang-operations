<script setup lang="ts">
import PaginationControl from "../components/PaginationControl.vue";
import { computed, onMounted, ref } from "vue";
import { useAuthStore } from "../stores/auth";
import { identityApi, type IdentityLog } from "../api/identity";
import { projectApi, type Project } from "../api/projects";
import { ApiError } from "../api/http";
import { updateLabel } from "../api/workspace";
import AppIcon from "../components/AppIcon.vue";
import PageState from "../components/PageState.vue";
import "../styles/identity.css";

/** 只读审计复用已有身份/项目接口；不合并猜测认证日志，不提供修改或删除记录的操作。 */
const auth=useAuthStore(),canIdentity=computed(()=>!!auth.user?.roles.includes("SYSTEM_ADMIN") && auth.can("identity:manage"));
const scope=ref<"identity"|"project">(canIdentity.value ? "identity" : "project"),projects=ref<Project[]>([]),projectId=ref(""),projectSearch=ref(""),projectTotal=ref(0);
const logs=ref<IdentityLog[]>([]),selected=ref<IdentityLog>(),page=ref(0),busy=ref(false),error=ref(""),projectBusy=ref(false),projectError=ref("");
const query=ref(""),action=ref(""),from=ref(""),to=ref("");
const labels: Record<string,string>={DEPARTMENT_CREATE:"新建部门",DEPARTMENT_UPDATE:"调整部门",EMPLOYEE_CREATE:"创建员工",EMPLOYEE_UPDATE:"调整员工",ROLE_CREATE:"创建角色",ROLE_UPDATE:"调整角色",PASSWORD_RESET:"重置密码",PASSWORD_CHANGE:"修改密码",SESSIONS_REVOKE:"撤销会话",MFA_RESET:"重置验证器"};
const fieldLabels:Record<string,string>={name:"名称",code:"编码",displayName:"姓名",username:"账号",departmentId:"部门标识",roleIds:"角色",permissionIds:"权限",status:"状态",description:"说明",passwordChangeRequired:"需要修改临时密码",passwordChanged:"密码已变更",revision:"修订号",importantRole:"重要角色",systemRole:"系统角色",managerEmployeeId:"部门总监",parentId:"上级部门",sortOrder:"排序"};
function label(value:string){return labels[value] || updateLabel(value);}
const actionOptions=computed(()=>[...new Set(logs.value.map(item=>item.action))]);
const invalidDates=computed(()=>!!from.value && !!to.value && from.value>to.value);
const filtered=computed(()=>logs.value.filter(item=>!invalidDates.value && (!query.value || [item.actorName,item.resourceId,item.reason,label(item.action)].some(value=>(value || "").toLowerCase().includes(query.value.toLowerCase()))) && (!action.value || item.action===action.value) && (!from.value || localDay(item.occurredAt)>=from.value) && (!to.value || localDay(item.occurredAt)<=to.value)));
const actors=computed(()=>new Set(filtered.value.map(item=>item.actorName || "系统")).size);
// 两类审计统一显示页大小；身份审计未提供总数时仅用预读结果判断下一页。
const pageSize=ref(10),hasNext=ref(false),total=ref<number>();
let request=0;
function localDay(raw:string){const d=new Date(raw);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
// 成员与模块调整保存的是数组快照；逐项保留原始前后值，不能把有效列表误判为无快照。
function snapshot(raw:string):Record<string,unknown>{try{const value=JSON.parse(raw);if(Array.isArray(value))return Object.fromEntries(value.map((item,index)=>["第 "+(index+1)+" 项",item]));return value && typeof value==="object" ? value : {};}catch{return {};}}
const comparison=computed(()=>{if(!selected.value)return [];const before=snapshot(selected.value.beforeData),after=snapshot(selected.value.afterData);return [...new Set([...Object.keys(before),...Object.keys(after)])].filter(key=>!/(password|secret|token|credential)/i.test(key) || ["passwordChangeRequired","passwordChanged"].includes(key)).map(key=>({key,name:fieldLabels[key] || key,before:display(before[key]),after:display(after[key]),changed:JSON.stringify(before[key])!==JSON.stringify(after[key])}));});
function display(value:unknown):string{if(value===undefined || value===null)return "未设置";if(value===true)return "是";if(value===false)return "否";if(value==="ACTIVE")return "启用";if(value==="DISABLED")return "停用";return typeof value==="object" ? JSON.stringify(value) : String(value);}
async function findProjects(){projectBusy.value=true;projectError.value="";try{const result=await projectApi.list(projectSearch.value,"",0);projects.value=result.items;projectTotal.value=result.total;}catch(cause){projects.value=[];projectError.value=cause instanceof ApiError ? cause.message : "项目查找失败。";}finally{projectBusy.value=false;}}
async function load(next=page.value){
  const current=++request;busy.value=true;error.value="";logs.value=[];selected.value=undefined;
  try{let result:IdentityLog[]=[];
    if(scope.value==="identity" && canIdentity.value){const data=await identityApi.logPage(next,pageSize.value);result=data.items;hasNext.value=data.hasNext;total.value=undefined;}
    else if(projectId.value){const data=await projectApi.logs(projectId.value,next,pageSize.value);total.value=data.total;result=data.items.map(item=>({...item,resourceType:"project",resourceId:projectId.value,beforeData:JSON.stringify(item.beforeData),afterData:JSON.stringify(item.afterData)}));}
    if(current===request){logs.value=result;page.value=next;}
  }catch(cause){if(current===request)error.value=cause instanceof ApiError ? cause.message : "审计记录读取失败。";}
  finally{if(current===request)busy.value=false;}
}
function paginate(next:number,size:number){pageSize.value=size;void load(next);}
function choose(value:"identity"|"project"){scope.value=value;page.value=0;query.value="";action.value="";void load(0);}
function clear(){query.value="";action.value="";from.value="";to.value="";}
onMounted(()=>{void load(0);if(auth.can("project:read"))void findProjects();});
</script>
<template>
  <div class="page-wrap audit-page"><header class="page-heading"><h1>审计记录</h1><span class="audit-readonly"><AppIcon name="shield" :size="14" />只读</span></header>
    <section class="audit-summary"><div><AppIcon name="file" /><span><small>本页记录</small><strong>{{ filtered.length }} <em>条</em></strong></span></div><div><AppIcon name="users" /><span><small>涉及操作者</small><strong>{{ actors }} <em>人</em></strong></span></div><div><AppIcon name="clock" /><span><small>记录范围</small><strong class="audit-scope-title">{{ scope==='identity' ? '身份变更' : '项目日志' }}</strong></span></div></section>
    <section class="identity-panel"><nav class="identity-tabs" aria-label="审计范围"><button v-if="canIdentity" :class="{selected:scope==='identity'}" :aria-pressed="scope==='identity'" @click="choose('identity')">身份变更</button><button v-if="auth.can('project:read')" :class="{selected:scope==='project'}" :aria-pressed="scope==='project'" @click="choose('project')">项目日志</button></nav><div class="identity-panel-body">
      <div v-if="scope==='project'" class="audit-project-picker"><form @submit.prevent="findProjects"><label>查找项目<input v-model="projectSearch" placeholder="项目名称或编号" maxlength="160" /></label><button class="secondary-action" :disabled="projectBusy">查找</button></form><label>项目<select v-model="projectId" @change="load(0)"><option value="">请选择项目</option><option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option></select></label><p v-if="projectError" class="identity-error" role="alert">{{ projectError }}</p><p v-if="projectTotal>25" class="identity-muted">共 {{ projectTotal }} 个匹配项目，请缩小查找范围。</p></div>
      <form class="audit-filter" @submit.prevent><label class="audit-query">搜索本页<input v-model="query" type="search" placeholder="操作者、对象或原因" maxlength="160" /></label><label>操作类型<select v-model="action"><option value="">全部操作</option><option v-for="value in actionOptions" :key="value" :value="value">{{ label(value) }}</option></select></label><label>开始日期<input v-model="from" type="date" /></label><label>结束日期<input v-model="to" type="date" /></label><button class="identity-link" type="button" @click="clear">清除</button><button class="secondary-action" type="button" :disabled="busy" @click="load()">刷新</button></form>
      <p v-if="invalidDates" class="identity-error" role="alert">开始日期不能晚于结束日期。</p><PageState v-if="busy" kind="loading" title="正在读取审计记录" compact /><PageState v-else-if="error" kind="error" title="未能读取审计记录" :description="error" compact><button class="secondary-action" @click="load()">重试</button></PageState><PageState v-else-if="scope==='project' && !projectId" kind="empty" title="选择项目查看日志" compact /><PageState v-else-if="!filtered.length" kind="empty" :title="logs.length ? '没有符合筛选条件的记录' : '暂无记录'" compact />
      <div v-else class="identity-table-scroll"><table class="identity-table"><thead><tr><th>操作时间</th><th>操作类型</th><th>操作者</th><th>操作对象</th><th>原因</th><th>详情</th></tr></thead><tbody><tr v-for="entry in filtered" :key="entry.id"><td>{{ new Date(entry.occurredAt).toLocaleString('zh-CN',{hour12:false}) }}</td><td><span class="audit-action-tag">{{ label(entry.action) }}</span></td><td>{{ entry.actorName || '系统' }}</td><td>{{ entry.resourceType==='project' ? projects.find(p=>p.id===entry.resourceId)?.name || '项目' : entry.resourceType }}<small>{{ entry.resourceId }}</small></td><td>{{ entry.reason || '—' }}</td><td><button class="identity-link" @click="selected=entry">查看 →</button></td></tr></tbody></table></div>
      <PaginationControl aria-label="审计分页" v-if="!busy && !error && (scope==='identity' || projectId)" :page="page" :page-size="pageSize" :total="total" :has-next="hasNext" :busy="busy" @change="paginate" />
    </div></section>
    <el-dialog v-if="selected" :model-value="true" title="操作详情" width="min(800px, calc(100vw - 24px))" @close="selected=undefined"><dl class="audit-detail-meta"><div><dt>操作</dt><dd>{{ label(selected.action) }}</dd></div><div><dt>操作者</dt><dd>{{ selected.actorName || '系统' }}</dd></div><div><dt>时间</dt><dd>{{ new Date(selected.occurredAt).toLocaleString('zh-CN',{hour12:false}) }}</dd></div><div><dt>原因</dt><dd>{{ selected.reason || '—' }}</dd></div></dl><div class="identity-table-scroll"><table class="identity-table"><thead><tr><th>字段</th><th>变更前</th><th>变更后</th></tr></thead><tbody><tr v-for="field in comparison" :key="field.key" :class="{'audit-changed':field.changed}"><th>{{ field.name }}</th><td>{{ field.before }}</td><td>{{ field.after }}</td></tr><tr v-if="!comparison.length"><td colspan="3">无字段快照</td></tr></tbody></table></div><p class="audit-request">请求编号：{{ selected.requestId }}</p></el-dialog>
  </div>
</template>
<style scoped>
/* 摘要明确限定本页口径；宽记录表在局部滚动，敏感字段不参与前后值展示。 */
.audit-readonly{display:inline-flex;gap:6px;align-items:center;padding:5px 9px;border-radius:5px;background:var(--rs-primary-soft);color:var(--rs-primary);font-size:12px}.audit-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-bottom:24px}.audit-summary>div{display:flex;align-items:center;gap:14px;padding:22px 24px;background:white;border:1px solid var(--rs-border);border-radius:9px}.audit-summary svg{color:var(--rs-primary);width:38px;height:38px;padding:9px;border-radius:8px;background:var(--rs-primary-soft)}.audit-summary small{display:block;font-size:11px;color:var(--rs-text-secondary);margin-bottom:6px}.audit-summary strong{font-size:25px;font-weight:600}.audit-summary em{font-size:11px;font-style:normal;font-weight:400}.audit-summary .audit-scope-title{font-size:17px}.audit-filter{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;padding-bottom:24px}.audit-filter label,.audit-project-picker label{display:grid;gap:7px;font-size:12px}.audit-filter input,.audit-filter select,.audit-project-picker input,.audit-project-picker select{min-height:39px;padding:8px 10px;border:1px solid var(--rs-border-strong);border-radius:6px;background:white;font:inherit;color:var(--rs-text);min-width:0}.audit-query{flex:1;min-width:180px}.audit-filter input[type=date]{max-width:150px}.audit-project-picker{padding-bottom:24px;display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end}.audit-project-picker form{display:flex;align-items:flex-end;gap:10px}.audit-project-picker>label{flex:1;min-width:180px}.audit-action-tag{display:inline-block;padding:3px 7px;border-radius:4px;background:var(--rs-primary-soft);color:var(--rs-primary);white-space:nowrap;font-size:11px}.audit-detail-meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin:0 0 24px}.audit-detail-meta dt{font-size:11px;color:var(--rs-text-secondary);margin-bottom:6px}.audit-detail-meta dd{font-size:13px;margin:0;overflow-wrap:anywhere}.audit-changed td{background:#f3f8fc}.audit-request{font-size:11px;color:var(--rs-text-secondary);margin-top:20px;overflow-wrap:anywhere}.audit-page .identity-table td{max-width:320px;overflow-wrap:anywhere}
@media(max-width:700px){.audit-summary{gap:10px}.audit-summary>div{padding:16px 12px;gap:8px}.audit-summary svg{display:none}.audit-summary strong{font-size:22px}.audit-summary .audit-scope-title{font-size:13px}.audit-filter label{flex:1 1 130px}.audit-filter input[type=date]{max-width:100%}.audit-project-picker form{width:100%}.audit-project-picker form label{flex:1}.audit-detail-meta{grid-template-columns:minmax(0,1fr)}}
</style>
