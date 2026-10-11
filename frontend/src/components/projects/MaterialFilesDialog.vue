<script setup lang="ts">
import { useFormFeedback } from "../../composables/useFormFeedback";
import { useTransientMessage } from "../../composables/useTransientMessage";
import { onMounted, ref } from "vue";
import { apiRequest } from "../../api/http";
import { materialApi, type MaterialItem, type MaterialCategory } from "../../api/materials";
import OperationReason from "../OperationReason.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 上传、分类与定稿集中维护；签名地址只在授权下载时使用，历史版本和反馈继续保留。 */
const props = defineProps<{ projectId: string; item: MaterialItem; canEdit: boolean }>();
const emit = defineEmits<{ close: [] }>();
interface Version { id: string; version: number; filename: string; sizeBytes: number; uploadedAt: string; uploadedBy: string; description: string }
interface Review { id: string; versionId: string; action: string; recipient: string; feedback: string; resolution: string; occurredOn: string; actorName: string }
interface MaterialRecord { revision: number; final_version_id: string | null; supplementary: boolean; status: string; category_id: string | null; directory_name: string; name: string; description: string; required: boolean; work_id: string | null; activity_id: string | null; service_id: string | null; owner_id: string | null; due_date: string | null }
interface Files { uploadEnabled: boolean; material: MaterialRecord; versions: Version[]; reviews: Review[] }
const fileInput = ref<HTMLInputElement>();
const data = ref<Files>(), busy = ref(false), error = ref(""), notice = useTransientMessage(), selected = ref<File>(), reason = ref("");
const categories = ref<MaterialCategory[]>([]), category = ref<string | null>(null), directoryName = ref("项目材料");
const versionId = ref(""), action = ref("SUBMITTED"), recipient = ref(""), feedback = ref(""), resolution = ref(""), occurredOn = ref("");
const reviewLabels: Record<string, string> = { SUBMITTED: "已送审", FEEDBACK: "收到反馈", VOID: "已作废" };
const root = `/projects/${props.projectId}/materials/${props.item.id}`;
async function read() {
  const [files, cats] = await Promise.all([apiRequest<Files>(`${root}/files`), materialApi.categories()]);
  data.value = files; categories.value = cats;
  category.value = files.material.category_id || cats.find(item => item.status === "ACTIVE" && item.name === "过程记录")?.id || cats.find(item => item.status === "ACTIVE")?.id || null;
  directoryName.value = files.material.directory_name || "项目材料";
}
async function load() { busy.value = true; error.value = ""; try { await read(); } catch (cause) { error.value = formFeedback.message(cause, "文件记录读取失败。"); } finally { busy.value = false; } }
function fileChanged(event: Event) { selected.value = (event.target as HTMLInputElement).files?.[0]; }
// 分类修改使用服务端刚读取的清单与修订号，避免用弹窗打开前的旧属性覆盖并发更新。
async function classify() {
  if (!data.value) return;
  const item = data.value.material;
  if (category.value === item.category_id && directoryName.value === item.directory_name) return;
  await materialApi.save(props.projectId, props.item.id, { name: item.name, description: item.description, required: item.required, categoryId: category.value, workId: item.work_id, activityId: item.activity_id, serviceId: item.service_id, ownerId: item.owner_id, dueDate: item.due_date?.slice(0, 10) || null, directoryName: directoryName.value, revision: item.revision, reason: "" });
  item.revision++; item.category_id = category.value; item.directory_name = directoryName.value;
}
async function saveClassification() { if (busy.value) return; busy.value = true; error.value = ""; try { await classify(); notice.value = "分类已保存。"; } catch (cause) { error.value = formFeedback.message(cause, "分类保存失败。"); } finally { busy.value = false; } }
async function submit(path: string, body: BodyInit) { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`${root}${path}`, { method: "POST", body }); notice.value = "操作已保存。"; await read(); reason.value = ""; } catch (cause) { error.value = formFeedback.message(cause, "文件操作失败。"); } finally { busy.value = false; } }
async function upload() {
  if (!selected.value || !data.value || busy.value) return;
  busy.value = true; error.value = "";
  try { await classify(); const form = new FormData(); form.append("file", selected.value); form.append("revision", String(data.value.material.revision)); await apiRequest(`${root}/files`, { method: "POST", body: form }); notice.value = "文件已上传。"; selected.value = undefined; if (fileInput.value) fileInput.value.value = ""; await read(); }
  catch (cause) { error.value = formFeedback.message(cause, "上传失败。"); }
  finally { busy.value = false; }
}
async function finalVersion(id: string | null) {
  if (!data.value || busy.value) return;
  busy.value = true; error.value = "";
  try { if (id !== null) await classify(); await apiRequest(`${root}/final-version`, { method: "POST", body: JSON.stringify({ versionId: id, revision: data.value.material.revision, reason: id === null ? reason.value : "" }) }); notice.value = id === null ? "已取消定稿。" : "文件已定稿。"; reason.value = ""; await read(); }
  catch (cause) { error.value = formFeedback.message(cause, "定稿操作失败。"); }
  finally { busy.value = false; }
}
async function review() { await submit("/reviews", JSON.stringify({ versionId: versionId.value, action: action.value, recipient: recipient.value, feedback: feedback.value, resolution: resolution.value, occurredOn: occurredOn.value, reason: action.value === "VOID" ? reason.value : "" })); }
async function download(id: string) { if (busy.value) return; busy.value = true; error.value = ""; try { const result = await apiRequest<{ url: string }>(`${root}/files/${id}/download`, { method: "POST" }); const anchor = document.createElement("a"); anchor.href = result.url; anchor.rel = "noreferrer"; anchor.referrerPolicy = "no-referrer"; anchor.click(); } catch (cause) { error.value = formFeedback.message(cause, "下载授权失败。"); } finally { busy.value = false; } }
onMounted(load);
</script>
<template>
  <el-dialog :model-value="true" :title="`${item.name} · 文件`" width="min(800px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <p v-if="busy" role="status">正在处理文件…</p><p v-if="error" role="alert" class="identity-error">{{ error }}</p><p v-if="notice" role="status" class="identity-notice">{{ notice }}</p>
    <template v-if="data">
      <p v-if="!data.uploadEnabled" class="identity-muted">文件服务暂不可用。</p>
      <form v-field-errors="formFeedback" v-if="canEdit && !data.material.supplementary && !data.material.final_version_id && data.material.status !== 'EXEMPT'" class="identity-form" @submit.prevent="upload">
        <div class="identity-fields"><label>类别<select name="categoryId" v-model="category"><option :value="null">待分类</option><option v-for="cat in categories.filter(item => item.status === 'ACTIVE' || item.id === category)" :key="cat.id" :value="cat.id">{{ cat.name }}</option></select></label><label>归档目录<input name="directoryName" v-model="directoryName" required maxlength="100" /></label></div>
        <button type="button" class="identity-link" :disabled="busy" @click="saveClassification">保存分类</button>
        <label>文件<input name="file" ref="fileInput" type="file" required :disabled="!data.uploadEnabled" @change="fileChanged" /></label>
        <button class="primary-action" :disabled="busy || !data.uploadEnabled || !selected">上传并扫描</button>
      </form>
      <p v-if="!data.versions.length">暂无文件。</p>
      <ul><li v-for="version in data.versions" :key="version.id"><strong>V{{ version.version }} · {{ version.filename }}{{ data.material.final_version_id === version.id ? '（当前定稿）' : '' }}</strong><p>{{ version.uploadedBy }} · {{ new Date(version.uploadedAt).toLocaleString('zh-CN') }} · {{ version.sizeBytes }} 字节</p><p v-if="version.description">{{ version.description }}</p><div class="identity-actions"><button class="identity-link" :disabled="busy || !data.uploadEnabled" @click="download(version.id)">下载</button><button v-if="canEdit && !data.material.supplementary && !data.material.final_version_id && data.material.status !== 'EXEMPT'" class="identity-link" :disabled="busy" @click="finalVersion(version.id)">将此版定稿</button></div></li></ul>
      <details v-if="canEdit && !data.material.supplementary && data.material.final_version_id"><summary>取消定稿</summary><OperationReason v-model="reason" :options="['更新文件', '更正定稿版本', '重新核对']" /><button class="secondary-action" :disabled="busy" @click="finalVersion(null)">取消当前定稿</button></details>
      <details v-if="canEdit && !data.material.supplementary && !data.material.final_version_id && data.versions.length && data.material.status !== 'EXEMPT'"><summary>线下送审与反馈</summary><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="review"><label>版本<select name="versionId" v-model="versionId" required><option value="" disabled>请选择版本</option><option v-for="version in data.versions" :key="version.id" :value="version.id">V{{ version.version }} · {{ version.filename }}</option></select></label><label>操作<select name="action" v-model="action"><option value="SUBMITTED">登记送审</option><option value="FEEDBACK">登记反馈</option><option value="VOID">作废版本</option></select></label><label>发生日期<input name="occurredOn" v-model="occurredOn" type="date" required /></label><label>接收单位<input name="recipient" v-model="recipient" :required="action === 'SUBMITTED'" maxlength="200" /></label><label>反馈意见<textarea name="feedback" v-model="feedback" :required="action === 'FEEDBACK'" maxlength="3000" /></label><label>处理结果<textarea name="resolution" v-model="resolution" :required="action === 'FEEDBACK'" maxlength="3000" /></label><OperationReason v-if="action === 'VOID'" v-model="reason" :options="['文件内容有误', '重复文件', '已替换版本']" /><button class="primary-action" :disabled="busy">保存送审记录</button></form></details>
      <details v-if="data.reviews.length"><summary>送审历史</summary><ul><li v-for="record in data.reviews" :key="record.id">{{ record.occurredOn }} · {{ reviewLabels[record.action] || record.action }} · {{ record.recipient }} · {{ record.actorName }}<p>{{ record.feedback }} {{ record.resolution }}</p></li></ul></details>
    </template>
  </el-dialog>
</template>
