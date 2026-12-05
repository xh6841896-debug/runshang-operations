<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 表单容器直接换为 ArtForm，原字段校验、提交事件和服务端权限保持在本业务组件。
import { useRoute, useRouter } from 'vue-router';
import { useOperationResult } from '../../composables/useOperationResult';
import { useTablePreferences } from "../../composables/useTablePreferences";
import TableDisplayMenu from "../workspace/TableDisplayMenu.vue";
import ArtBusinessTable from "../art/ArtBusinessTable.vue";
import { ElUpload, type UploadFile } from "element-plus";
import "element-plus/es/components/upload/style/css";
import AppIcon from "../AppIcon.vue";
import SpreadsheetLayoutButton from "./SpreadsheetLayoutButton.vue";
import { useFormFeedback } from "../../composables/useFormFeedback";
// 常规记录和导入无需解释操作原因，审计仍由服务端自动记录。
import {beginOperation} from "../../composables/useLongOperations";
import { computed, ref } from "vue";
import { apiRequest, downloadArchive } from "../../api/http";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
const route=useRoute(),router=useRouter(),operation=useOperationResult();
/** 预览显示错误及重复行，提交仅发送服务端批次和用户所选行号；成功行不重复写入。 */
const props = defineProps<{ projectId?: string; activityId?: string; kind: "ROSTER" | "ATTENDANCE" | "ONLINE" | "EVALUATION" | "ENTERPRISE" | "LECTURER" | "VENUE"; subjectId?: string }>();
// 共享资源走管理员专用接口，不伪造项目或活动上下文。
const sharedResource = computed(() => ["ENTERPRISE","LECTURER","VENUE"].includes(props.kind));
const importRoot = computed(() => sharedResource.value ? "/resources/imports" : `/projects/${props.projectId}/imports`);
const emit = defineEmits<{ close: []; saved: [] }>();
interface PreviewRow { row: number; data: Record<string, string>; error: string; warning: string }
const preview = ref<{ batchId: string; headers: string[]; rows: PreviewRow[]; expiresInMinutes: number }>(), selected = ref<number[]>([]), file = ref<File>(), busy = ref(false), error = ref(""), duplicates = ref(false), reason = ref("");
const results = ref<{ row: number; success: boolean; error?: string }[]>();
// Art 导入拖放区只选择文件，扫描及逐行提交继续由原服务端批次接口完成。
function choose(upload:UploadFile){preview.value=undefined;results.value=undefined;error.value='';file.value=upload.raw;if(file.value&&!/\.xlsx$/i.test(file.value.name)){file.value=undefined;error.value='请选择 XLSX 表格文件。';}}
function removeFile(){file.value=undefined;preview.value=undefined;results.value=undefined;}
const tableRows=computed(()=>preview.value?.rows.map(row=>({...row,id:String(row.row),name:'第'+row.row+'行'}))||[]);
const tableColumns=computed(()=>[{id:'row',label:'行号',minWidth:80,fixed:true,required:true},...(preview.value?.headers||[]).map(header=>({id:header,label:header,minWidth:150})),{id:'validation',label:'校验提示',minWidth:260,required:true}]);
// 导入预览也使用表格显示偏好，校验提示与行号始终可见，显示调整不改变所选提交行。
const tablePreferences=useTablePreferences('import:'+props.kind,tableColumns);
const visibleColumns=computed(()=>tablePreferences.visible.value.map(column=>tableColumns.value.find(item=>item.id===column.id)!));
async function read() { if (!file.value || busy.value) return; busy.value = true; error.value = ""; const progress=beginOperation("导入表格预览");progress.update("正在上传并校验表格…");const body = new FormData(); body.append("file", file.value); if (props.activityId) body.append("activityId", props.activityId); body.append("kind", props.kind); if (props.subjectId) body.append("subjectId", props.subjectId); try { const result = await apiRequest<NonNullable<typeof preview.value>>(importRoot.value, { method: "POST", body }); preview.value = result;progress.finish("预览已生成，请检查错误与重复行后确认。"); selected.value = result.rows.filter(row => !row.error && !row.warning).map(row => row.row); } catch (cause) { error.value = formFeedback.message(cause, "导入预览失败。");progress.finish(error.value,true); } finally { busy.value = false; } }
async function commit() { if (!preview.value || busy.value) return;const progress=beginOperation("导入所选记录");progress.update("正在提交，完成后将显示逐行结果。请勿重复提交。"); busy.value = true; error.value = ""; try { results.value = await apiRequest(`${importRoot.value}/commit`, { method: "POST", body: JSON.stringify({ batchId: preview.value.batchId, rows: selected.value, duplicatesConfirmed: duplicates.value, reason: reason.value }) });
 // 结果页使用服务端逐行响应，部分失败保留成功行，不引导用户重复导入整批数据。
 const rows=results.value||[],failed=rows.filter(row=>!row.success).length;progress.finish(`成功 ${rows.length-failed} 行，失败 ${failed} 行；失败记录可查看原因后重试。`,failed>0);
 const resultRoute=operation.publish({type:failed?'failure':'success',title:failed?(failed===rows.length?'导入失败':'导入已结束，部分记录未保存'):'导入完成',message:'逐行结果以服务端实际保存状态为准，已成功行不会重复写入。',lines:rows.map(row=>({label:'第 '+row.row+' 行',message:row.success?'已成功保存':row.error||'未保存'})),returnTo:route.fullPath});
 preview.value=undefined;selected.value=[];emit("saved");
 try {await router.push(resultRoute);} catch {error.value='导入已结束，结果页暂时无法打开，请查看下方逐行结果。';}
 } catch (cause) { error.value = formFeedback.message(cause, "导入提交失败，已成功行不会重复写入。");progress.finish(error.value,true); } finally { busy.value = false; } }
async function template() { busy.value = true; error.value = ""; try { await downloadArchive(sharedResource.value ? "/resources/imports/template?kind="+props.kind : `/projects/${props.projectId}/export?${new URLSearchParams({ kind: props.kind, activityId: props.activityId || "", template: 'true', ...(props.subjectId ? { subjectId: props.subjectId } : {}) })}`, '导入模板.xlsx'); } catch (cause) { error.value = formFeedback.message(cause, "模板下载失败。"); } finally { busy.value = false; } }
</script>
<template><el-dialog :model-value="true" :title="$t('Excel 导入预览与确认')" width="min(1000px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><p v-if="sharedResource">{{ $t("支持单表 XLSX，每次最多 500 行。电话号码请使用文本单元格。") }}</p><p v-else>{{ $t("支持单表 XLSX，每次最多 500 行。手机号和ID请使用文本单元格；时间使用带时区的 ISO 格式，例如 2026-09-28T09:00:00+08:00。多选题用分号分隔。") }}</p><p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p><SpreadsheetLayoutButton :kind="kind" /><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="read"><button type="button" class="secondary-action" :disabled="busy" @click="template">{{ $t("下载当前导入模板") }}</button><ElUpload class="art-excel-import" drag accept=".xlsx" :auto-upload="false" :limit="1" :disabled="busy" :on-change="choose" :on-remove="removeFile"><AppIcon name="file" :size="38" /><strong>{{ $t("将 Excel 拖到此处，或点击选择文件") }}</strong><template #tip>{{ $t("选择文件后点击扫描，预览与校验通过后再确认导入；更换文件时先移除已选文件。") }}</template></ElUpload><button class="primary-action" :disabled="busy || !file">{{ $t("扫描并生成预览") }}</button></ArtForm><template v-if="preview"><p>{{ $t("预览 ") }}{{ preview.expiresInMinutes }}{{ $t(" 分钟内有效；红色错误行须修改文件后重新预览。") }}</p><div class="business-table-tools"><span>{{$t("导入预览")}}</span><TableDisplayMenu :preferences="tablePreferences" /></div><ArtBusinessTable :rows="tableRows" :columns="visibleColumns" :density="tablePreferences.value.density" :stripe="tablePreferences.value.stripe" :border="tablePreferences.value.border" :label="$t('Excel 导入预览')" :height="480" selection :selected="selected.map(String)" :disabled="busy" :selectable="row=>!row.error" @selection="selected=$event.map(Number)"><template #default="{row,column}"><span v-if="column.id==='row'">{{row.row}}</span><span v-else-if="column.id==='validation'" :class="row.error?'identity-error':row.warning?'identity-muted':''">{{row.error||row.warning||$t("校验通过")}}</span><span v-else>{{row.data[column.id]}}</span></template></ArtBusinessTable><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="commit"><label class="project-check"><input name="duplicates" v-model="duplicates" type="checkbox" />{{ $t("已核对所选重复提示，确认保留") }}</label><button class="primary-action" :disabled="busy || !selected.length">{{ $t("确认导入所选 ") }}{{ selected.length }}{{ $t(" 行") }}</button></ArtForm></template><section v-if="results" aria-live="polite"><h3>{{ $t("逐行导入结果") }}</h3><p>{{ $t("成功 ") }}{{ results.filter(row => row.success).length }}{{ $t(" 行；失败 ") }}{{ results.filter(row => !row.success).length }}{{ $t(" 行。") }}</p><ul><li v-for="row in results" :key="row.row">{{ $t("第 ") }}{{ row.row }}{{ $t(" 行：") }}{{ row.success ? $t("已成功保存") : row.error }}</li></ul></section></el-dialog></template>



<style scoped>
/* 导入弹窗直接使用 Art 拖放与数据表格样式，校验提示仍按服务端逐行显示。 */
.art-excel-import{width:100%}.art-excel-import :deep(.el-upload){display:block}.art-excel-import :deep(.el-upload-dragger){background:var(--rs-surface-subtle);border-color:var(--rs-border-strong);border-radius:10px}.art-excel-import strong{display:block;margin-top:12px;font-weight:500;color:var(--rs-text)}
</style>
