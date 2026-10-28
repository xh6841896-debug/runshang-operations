<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { onMounted, ref } from "vue";
import UploadQueue from "../files/UploadQueue.vue";
import { apiRequest, uploadFile, ApiError } from "../../api/http";
import { projectApi, type Project } from "../../api/projects";
import { activityApi, type Activity } from "../../api/activities";
import { materialApi, type MaterialCategory } from "../../api/materials";
import { type FilePolicy, type UploadAction, type UploadEntry } from "../../files/upload";
import { expandHistoricalFiles } from "../../files/historical-import";

/** 历史导入先预览并显式确认归属；不确定的目录不自动写入。恢复清单仅保存元数据，需要重新选择原文件。 */
const props = defineProps<{ projectId?: string; activityId?: string }>();
const emit = defineEmits<{close: []; saved: []}>();
const policy = ref<FilePolicy>(), categories = ref<MaterialCategory[]>([]), projects = ref<Project[]>([]), activities = ref<Record<string,Activity[]>>({});
const queue = ref<InstanceType<typeof UploadQueue>>(), rows = ref<UploadEntry[]>([]), busy = ref(false), checking = ref(false), error = ref(""), query = ref("");
const projectId = ref(props.projectId || ""), activityId = ref(props.activityId || ""), category = ref("");
const date = ref(new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Shanghai"}));
const confirmed = ref(false), resumes = ref<any[]>([]);
async function search() { try { projects.value = (await projectApi.list(query.value,"",0,50)).items; } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "项目搜索失败。"; } }
async function loadActivities(id: string) {
  if (!id || activities.value[id]) return;
  const detail = await projectApi.detail(id);
  activities.value[id] = detail.enabledModules.includes("activities") ? await activityApi.list(id) : [];
}
function changed(entries: UploadEntry[]) { rows.value = entries; }
async function prepare(files: File[]) {
  confirmed.value = false;
  return expandHistoricalFiles(files);
}
/** 只对唯一命中的项目/活动目录提出匹配；年份、企业及散文件保留待指定状态。 */
async function match() {
  checking.value = true; error.value = ""; confirmed.value = false;
  try {
    for (const row of rows.value.filter(row => row.status === "ready")) {
      const resume = resumes.value.find(item => item.path === row.path && item.sha256 === row.sha256);
      if (resume) { row.id=resume.id; row.projectId=resume.projectId; row.activityId=resume.activityId; row.category=resume.category; row.name=resume.name; }
      const candidates = projects.value.filter(project => row.path.split("/").some(part => part===project.name || part===project.code));
      row.projectId ||= projectId.value || (candidates.length===1 ? candidates[0]!.id : "");
      row.category = categories.value.some(item => item.id===row.category) ? row.category : category.value;
      if (row.projectId) {
        await loadActivities(row.projectId);
        const matches = activities.value[row.projectId]!.filter(item => row.path.split("/").includes(item.name));
        row.activityId ||= row.projectId===projectId.value ? activityId.value : matches.length===1 ? matches[0]!.id : "";
      }
    }
    for (const id of new Set(rows.value.filter(row => row.status==='ready').map(row => row.projectId).filter(Boolean))) {
      const entries=rows.value.filter(row=>row.projectId===id && row.status==='ready');
      const results=await apiRequest<{importId:string;duplicate:boolean}[]>(`/projects/${id}/historical-materials/check`,{method:"POST",body:JSON.stringify(entries.map(row=>({importId:row.id,sha256:row.sha256,activityId:row.activityId || null})))});
      for(const item of results) if(item.duplicate) { const row=entries.find(row=>row.id===item.importId)!;row.status='duplicate';row.error='目标项目 / 活动已存在此文件，已跳过。'; }
    }
  } catch(cause) { error.value=cause instanceof Error?cause.message:"匹配失败，请重试。"; }
  finally { checking.value=false; }
}
function assign() { confirmed.value=false; for(const row of rows.value.filter(row=>['ready','failed','cancelled','duplicate'].includes(row.status))) {row.projectId=projectId.value;row.activityId=activityId.value;row.category=category.value;if(row.sha256){row.status='ready';row.error='';}} }
const upload: UploadAction = async (row, progress, signal) => {
  if(!confirmed.value || !row.projectId || !row.category) throw new Error("请确认项目、活动与材料类别。");
  const body=new FormData();body.append("file",row.file);body.append("name",row.name);body.append("categoryId",row.category);body.append("materialDate",date.value);body.append("originalPath",row.path);body.append("importId",row.id);if(row.activityId)body.append("activityId",row.activityId);
  const result=await uploadFile(`/projects/${row.projectId}/historical-materials`,body,progress,signal);emit("saved");return result;
};
function exportResult() {
  const result={version:1,materialDate:date.value,entries:rows.value.map(({file,percent,...row})=>({...row,size:file.size}))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:"application/json"}));const link=document.createElement("a");link.href=url;link.download="历史归档结果与恢复清单.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function restore(event:Event) {
  try { const file=(event.target as HTMLInputElement).files?.[0];if(!file || file.size>2*1024*1024)throw new Error("恢复清单最多2MB。");const value=JSON.parse(await file.text());
    if(value.version!==1 || !Array.isArray(value.entries) || value.entries.length>500 || value.entries.some((row:any)=>!/^[-a-f0-9]{36}$/i.test(row.id) || !/^[a-f0-9]{64}$/.test(row.sha256)))throw new Error("恢复清单格式不正确。");resumes.value=value.entries;
    if(/^\d{4}-\d{2}-\d{2}$/.test(value.materialDate))date.value=value.materialDate;
  } catch(cause){error.value=cause instanceof Error?cause.message:"清单读取失败。";}
}
onMounted(async()=>{try{[policy.value,categories.value]=await Promise.all([apiRequest<FilePolicy>("/resource-files/policy"),materialApi.categories()]);category.value=categories.value.find(item=>item.status==='ACTIVE')?.id || '';await search();if(props.projectId){const detail=await projectApi.detail(props.projectId);if(!projects.value.some(p=>p.id===detail.id))projects.value.unshift(detail);await loadActivities(props.projectId);}}catch(cause){error.value=cause instanceof Error?cause.message:"归档配置读取失败。";}});
</script>
<template>
  <el-dialog :model-value="true" :title="$t('历史材料批量归档')" width="min(1100px, calc(100vw - 32px))" :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy" @close="emit('close')">
    <p>{{ $t("支持项目 / 活动目录、年份 / 企业目录和散文件。ZIP 展开后逐文件归档；RAR / 7Z 只保存原包。已结束项目保持原状态，历史材料独立追加定稿。") }}</p>
    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p>
    <ArtForm class="identity-form" @submit.prevent="search"><label>{{ $t("查找目标项目") }}<input v-model="query" :placeholder="$t('名称或编号（最多显示50项，请缩小范围）')" /></label><button class="secondary-action" :disabled="busy || checking">{{ $t("搜索项目") }}</button></ArtForm>
    <div class="archive-batch-fields"><label>{{ $t("批量项目") }}<select v-model="projectId" :disabled="busy" @change="activityId='';loadActivities(projectId)"><option value="">{{ $t("待指定") }}</option><option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }} · {{ project.status }}</option></select></label><label>{{ $t("活动") }}<select v-model="activityId" :disabled="busy"><option value="">{{ $t("项目整体") }}</option><option v-for="activity in activities[projectId] || []" :key="activity.id" :value="activity.id">{{ activity.name }}</option></select></label><label>{{ $t("材料分类") }}<select v-model="category" :disabled="busy"><option v-for="item in categories.filter(c=>c.status==='ACTIVE')" :key="item.id" :value="item.id">{{ item.name }}</option></select></label><label>{{ $t("材料日期") }}<ArtDatePicker v-model="date" type="date" required :disabled="busy" /></label><button class="secondary-action" :disabled="busy || checking" @click="assign">{{ $t("批量指定") }}</button><button class="secondary-action" :disabled="busy || checking" @click="match">{{ $t("预览匹配并检查重复") }}</button></div>
    <label>{{ $t("恢复上次清单") }}<input type="file" accept=".json" :disabled="busy" @change="restore" /></label><small>{{ $t("重新选择原文件后点击预览匹配，按原路径和内容恢复归属及稳定导入编号；服务端再次去重。") }}</small>
    <label class="archive-confirm"><input v-model="confirmed" type="checkbox" :disabled="busy || checking" />{{ $t("已核对每个文件的项目、活动和分类，确认独立追加归档") }}</label>
    <UploadQueue ref="queue" :policy="policy" :upload="upload" :prepare="prepare" folders :blocked="!confirmed || checking" @changed="changed" @busy="busy=$event"><template #metadata="{entry}"><div class="archive-row-fields"><label>{{ $t("项目") }}<select v-model="entry.projectId" :disabled="busy || entry.status==='saved'" @change="entry.activityId='';confirmed=false;loadActivities(entry.projectId)"><option value="">{{ $t("待指定") }}</option><option v-for="project in projects" :key="project.id" :value="project.id">{{ project.name }}</option></select></label><label>{{ $t("活动") }}<select v-model="entry.activityId" :disabled="busy || entry.status==='saved'" @change="confirmed=false"><option value="">{{ $t("项目整体") }}</option><option v-for="activity in activities[entry.projectId] || []" :key="activity.id" :value="activity.id">{{ activity.name }}</option></select></label><label>{{ $t("分类") }}<select v-model="entry.category" :disabled="busy || entry.status==='saved'" @change="confirmed=false"><option value="">{{ $t("待指定") }}</option><option v-for="item in categories.filter(c=>c.status==='ACTIVE')" :key="item.id" :value="item.id">{{ item.name }}</option></select></label></div></template></UploadQueue>
    <button v-if="rows.length" class="secondary-action" :disabled="busy" @click="exportResult">{{ $t("导出结果与恢复清单") }}</button>
  </el-dialog>
</template>
<style scoped>
/* 匹配结果与原路径同屏核对，目录猜测只作为预填，实际提交仍需员工确认。 */
.archive-batch-fields,.archive-row-fields{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}.archive-batch-fields label,.archive-row-fields label{display:grid;gap:6px;min-width:0;font-size:12px}.archive-batch-fields select,.archive-row-fields select{max-width:260px;padding:8px;border:1px solid var(--rs-border);border-radius:5px;background:var(--rs-surface);color:inherit}.archive-confirm{display:flex;gap:10px;margin:18px 0;font-size:13px}small{color:var(--rs-text-secondary);line-height:1.7}
</style>
