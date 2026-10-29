<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { translateUi } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import type { Project } from '../../api/projects';
import { useTablePreferences } from '../../composables/useTablePreferences';
import { downloadTableExcel } from '../../utils/tableExcel';
import ArtBusinessTable from '../art/ArtBusinessTable.vue';
import ArtContextMenu from '../art/ArtContextMenu.vue';
import TableDisplayMenu from '../workspace/TableDisplayMenu.vue';
import ProjectStatusBadge from './ProjectStatusBadge.vue';
import ProjectProgress from './ProjectProgress.vue';
/** 项目表格直接换用 Art 表格能力；保留当前分页范围、列偏好、详情上下文及父级行点击保护。 */
const props=defineProps<{projects:Project[]}>();
const emit=defineEmits<{open:[event:MouseEvent,id:string]}>();
const route=useRoute(),router=useRouter(),selected=ref<string[]>([]),exporting=ref(false),contextRow=ref<Project>(),menu=ref<InstanceType<typeof ArtContextMenu>>();
const preferences=useTablePreferences('projects',[
 {id:'name',label:'项目名称',required:true},{id:'status',label:'状态'},{id:'region',label:'所属区域'},
 {id:'owner',label:'负责人'},{id:'progress',label:'完成进度'},{id:'date',label:'截止日期'},{id:'type',label:'项目类型'}
]);
const columns=computed(()=>preferences.visible.value.map(column=>({...column,minWidth:column.id==='name'?300:column.id==='progress'?200:140,fixed:column.id==='name',sortable:['name','status','region'].includes(column.id)})));
const statuses:Record<string,string>={DRAFT:'草稿',PENDING_CONFIRMATION:'待立项确认',ACTIVE:'执行中',PENDING_CLOSE:'待结项确认',CLOSED:'已结项',CANCELLED:'已取消'};
const chosen=computed(()=>selected.value.length?props.projects.filter(row=>selected.value.includes(row.id)):props.projects);
function text(row:Project,column:string){return column==='name'?row.name:column==='status'?translateUi(statuses[row.status]||row.status):column==='region'?row.region||'—':column==='owner'?row.managerName||translateUi('未分配'):column==='progress'?typeof row.progress==='number'?row.progress+'%':translateUi('暂无任务'):column==='date'?row.endDate?.slice(0,10)||translateUi('未设日期'):row.snapshot.typeName;}
async function exportRows(){if(exporting.value)return;exporting.value=true;try{await downloadTableExcel('项目清单',preferences.visible.value.map(column=>column.label),chosen.value.map(row=>preferences.visible.value.map(column=>text(row,column.id))),{filters:[route.query.search?'关键词：'+route.query.search:'',route.query.type?'项目类型：指定类型':''].filter(Boolean).join('；')||'无额外筛选',range:`${selected.value.length?'所选':'本页'} ${chosen.value.length} 个已授权项目，仅含当前显示列`});}catch{ElMessage.error(translateUi("Excel 导出未完成，请重试。"));}finally{exporting.value=false;}}
function context(row:Project,event:MouseEvent){contextRow.value=row;menu.value?.show(event);}
async function action(key:string){const row=contextRow.value;if(!row)return;if(key==='open')await router.push({path:'/projects/'+row.id,query:{returnTo:route.fullPath}});else if(key==='copy'){try{await navigator.clipboard.writeText(row.name+'（'+row.code+'）');ElMessage.success(translateUi("项目名称与编号已复制"));}catch{ElMessage.error(translateUi("复制未完成，请使用项目名称链接。"));}}else await exportRows();}
watch(()=>props.projects,()=>{selected.value=[];contextRow.value=undefined;});
</script>
<template>
 <div class="business-data-view" :data-table-density="preferences.value.density">
  <header class="business-table-tools"><span class="business-page-count">{{selected.length?$t("已选 ")+selected.length+$t(" 个项目"):$t("本页 ")+projects.length+$t(" 个项目")}}</span><div class="business-table-options"><button type="button" class="secondary-action" :disabled="exporting||!projects.length" @click="exportRows">{{exporting?$t("正在导出…"):selected.length?$t("导出所选 Excel"):$t("导出本页 Excel")}}</button><TableDisplayMenu :preferences="preferences" /></div></header>
  <ArtBusinessTable :rows="projects" :columns="columns" :label="$t('项目管理列表')" :density="preferences.value.density" :stripe="preferences.value.stripe" :border="preferences.value.border" selection :selected="selected" @selection="selected=$event" @open="(event,id)=>emit('open',event,id)" @context="context">
   <template #default="{row,column}"><template v-if="column.id==='name'"><RouterLink class="business-record-name" :title="row.name" :to="{path:'/projects/'+row.id,query:{returnTo:route.fullPath}}">{{row.name}}</RouterLink><small class="business-record-code">{{row.code}}</small></template><ProjectStatusBadge v-else-if="column.id==='status'" :status="row.status" /><ProjectProgress v-else-if="column.id==='progress'" :value="row.progress" /><span v-else>{{text(row,column.id)}}</span></template>
  </ArtBusinessTable>
  <ArtContextMenu ref="menu" :label="$t('项目快捷操作')" :items="[{key:'open',label:$t('打开项目'),icon:'folder'},{key:'copy',label:$t('复制名称与编号'),icon:'file'},{key:'export',label:selected.length?$t('导出所选 Excel'):$t('导出本页 Excel'),icon:'file',separator:true,disabled:exporting}]" @select="action" />
 </div>
</template>

<style scoped>
/* 长名称限制两行，编号保持相同起点；完整名称仍通过链接标题与可访问文本提供。 */
.business-record-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;line-height:24px}.business-record-code{white-space:nowrap}
</style>
