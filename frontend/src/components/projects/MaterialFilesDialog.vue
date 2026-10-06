<script setup lang="ts">
import { onMounted, ref } from "vue";
import { apiRequest, ApiError } from "../../api/http";
import type { MaterialItem } from "../../api/materials";

/** 文件下载先申请服务端授权；签名仅用于即时导航，不持久化，不显示为可复制的公共链接。 */
const props = defineProps<{ projectId: string; item: MaterialItem; canEdit: boolean }>();
const emit = defineEmits<{ close: [] }>();
interface Version { id: string; version: number; filename: string; sizeBytes: number; uploadedAt: string; uploadedBy: string; description: string }
interface Review { id: string; versionId: string; action: string; recipient: string; feedback: string; resolution: string; occurredOn: string; actorName: string }
interface Files { uploadEnabled: boolean; material: { revision: number; final_version_id: string | null; supplementary: boolean }; versions: Version[]; reviews: Review[] }
const data = ref<Files>(), busy = ref(false), error = ref(""), notice = ref(""), selected = ref<File>(), reason = ref("");
const versionId = ref(""), action = ref("SUBMITTED"), recipient = ref(""), feedback = ref(""), resolution = ref(""), occurredOn = ref("");
const reviewLabels: Record<string, string> = { SUBMITTED: "已送审", FEEDBACK: "收到反馈", VOID: "已作废" };
const root = `/projects/${props.projectId}/materials/${props.item.id}`;
async function load() { busy.value = true; error.value = ""; try { data.value = await apiRequest<Files>(`${root}/files`); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "文件记录读取失败。"; } finally { busy.value = false; } }
function fileChanged(event: Event) { selected.value = (event.target as HTMLInputElement).files?.[0]; }
async function submit(path: string, body: BodyInit) { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`${root}${path}`, { method: "POST", body }); notice.value = "操作已保存。"; await load(); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "文件操作失败。"; } finally { busy.value = false; } }
async function upload() { if (!selected.value || !data.value) return; const form = new FormData(); form.append("file", selected.value); form.append("revision", String(data.value.material.revision)); form.append("reason", reason.value); await submit("/files", form); }
async function finalVersion(id: string | null) { if (!data.value || !reason.value.trim()) { error.value = "请先填写操作原因。"; return; } await submit("/final-version", JSON.stringify({ versionId: id, revision: data.value.material.revision, reason: reason.value })); }
async function review() { await submit("/reviews", JSON.stringify({ versionId: versionId.value, action: action.value, recipient: recipient.value, feedback: feedback.value, resolution: resolution.value, occurredOn: occurredOn.value, reason: reason.value })); }
async function download(id: string) { if (busy.value) return; busy.value = true; error.value = ""; try { const result = await apiRequest<{ url: string }>(`${root}/files/${id}/download`, { method: "POST" }); const anchor = document.createElement("a"); anchor.href = result.url; anchor.rel = "noreferrer"; anchor.referrerPolicy = "no-referrer"; anchor.click(); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "下载授权失败。"; } finally { busy.value = false; } }
onMounted(load);
</script>
<template>
  <el-dialog :model-value="true" :title="`${item.name} · 文件版本`" width="min(800px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <p v-if="busy" role="status">正在处理文件记录…</p><p v-if="error" role="alert" class="identity-error">{{ error }}</p><p v-if="notice" role="status" class="identity-notice">{{ notice }}</p>
    <template v-if="data"><p v-if="!data.uploadEnabled" class="identity-muted">文件服务尚未完成安全配置，上传与下载暂不可用。</p><p v-if="!data.versions.length">暂无文件版本。</p><ul><li v-for="version in data.versions" :key="version.id"><strong>V{{ version.version }} · {{ version.filename }}{{ data.material.final_version_id === version.id ? '（当前定稿）' : '' }}</strong><p>{{ version.uploadedBy }} · {{ new Date(version.uploadedAt).toLocaleString('zh-CN') }} · {{ version.sizeBytes }} 字节</p><p>{{ version.description }}</p><div class="identity-actions"><button class="identity-link" :disabled="busy || !data.uploadEnabled" @click="download(version.id)">下载</button><button v-if="canEdit && !data.material.supplementary && !data.material.final_version_id" class="identity-link" :disabled="busy || !reason.trim()" @click="finalVersion(version.id)">将此版定稿</button></div></li></ul>
      <div v-if="canEdit && !data.material.supplementary" class="identity-form"><label>上传、定稿或送审操作原因<textarea v-model="reason" required maxlength="1000" /></label><button v-if="data.material.final_version_id" class="secondary-action" :disabled="busy || !reason.trim()" @click="finalVersion(null)">取消当前定稿</button><template v-else><form class="identity-form" @submit.prevent="upload"><label>上传新版本<input type="file" required :disabled="!data.uploadEnabled" @change="fileChanged" /></label><button class="primary-action" :disabled="busy || !reason.trim() || !data.uploadEnabled || !selected">上传并扫描</button></form><form v-if="data.versions.length" class="identity-form" @submit.prevent="review"><h3>线下送审与反馈</h3><label>版本<select v-model="versionId" required><option value="" disabled>请选择版本</option><option v-for="version in data.versions" :key="version.id" :value="version.id">V{{ version.version }} · {{ version.filename }}</option></select></label><label>操作<select v-model="action"><option value="SUBMITTED">登记送审</option><option value="FEEDBACK">登记反馈</option><option value="VOID">作废版本</option></select></label><label>发生日期<input v-model="occurredOn" type="date" required /></label><label>接收单位<input v-model="recipient" :required="action === 'SUBMITTED'" maxlength="200" /></label><label>反馈意见<textarea v-model="feedback" :required="action === 'FEEDBACK'" maxlength="3000" /></label><label>处理结果<textarea v-model="resolution" :required="action === 'FEEDBACK'" maxlength="3000" /></label><button class="primary-action" :disabled="busy || !reason.trim()">保存送审记录</button></form></template></div>
      <h3>送审历史</h3><p v-if="!data.reviews.length">暂无送审记录。</p><ul><li v-for="record in data.reviews" :key="record.id">{{ record.occurredOn }} · {{ reviewLabels[record.action] || record.action }} · {{ record.recipient }} · {{ record.actorName }}<p>{{ record.feedback }} {{ record.resolution }}</p></li></ul>
    </template>
  </el-dialog>
</template>

