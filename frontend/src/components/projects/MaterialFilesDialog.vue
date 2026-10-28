<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { defineAsyncComponent } from "vue";
const ArtVideoPlayer=defineAsyncComponent(()=>import("../art/ArtVideoPlayer.vue"));
const video=ref<{url:string;name:string}>();
import { useFormFeedback } from "../../composables/useFormFeedback";
import { useTransientMessage } from "../../composables/useTransientMessage";
import { onMounted, ref } from "vue";
import UploadQueue from "../files/UploadQueue.vue";
import type { FilePolicy, UploadAction } from "../../files/upload";
import { apiRequest, uploadFile } from "../../api/http";
import { materialApi, type MaterialItem, type MaterialCategory } from "../../api/materials";
import OperationReason from "../OperationReason.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 上传、分类与定稿集中维护；签名地址只在授权下载时使用，历史版本和反馈继续保留。 */
const props = defineProps<{ projectId: string; item: MaterialItem; canEdit: boolean }>();
const emit = defineEmits<{ close: [] }>();
interface Version { id: string; version: number; filename: string; sizeBytes: number; uploadedAt: string; uploadedBy: string; description: string }
interface Review { id: string; versionId: string; action: string; recipient: string; feedback: string; resolution: string; occurredOn: string; actorName: string }
interface MaterialRecord { original_path?: string; revision: number; final_version_id: string | null; supplementary: boolean; status: string; category_id: string | null; directory_name: string; name: string; description: string; required: boolean; work_id: string | null; activity_id: string | null; service_id: string | null; owner_id: string | null; due_date: string | null }
interface Files { uploadEnabled: boolean; canUpload: boolean; material: MaterialRecord; versions: Version[]; reviews: Review[] }
const policy = ref<FilePolicy>();
const data = ref<Files>(), busy = ref(false), error = ref(""), notice = useTransientMessage(), reason = ref("");
const categories = ref<MaterialCategory[]>([]), category = ref<string | null>(null), directoryName = ref("项目材料");
const versionId = ref(""), action = ref("SUBMITTED"), recipient = ref(""), feedback = ref(""), resolution = ref(""), occurredOn = ref("");
const reviewLabels: Record<string, string> = { SUBMITTED: "已送审", FEEDBACK: "收到反馈", VOID: "已作废" };
const root = `/projects/${props.projectId}/materials/${props.item.id}`;
async function read() {
  const [files, cats, limits] = await Promise.all([apiRequest<Files>(`${root}/files`), materialApi.categories(), apiRequest<FilePolicy>("/resource-files/policy")]);
  policy.value = limits;
  data.value = files; categories.value = cats;
  category.value = files.material.category_id || cats.find(item => item.status === "ACTIVE" && item.name === "过程记录")?.id || cats.find(item => item.status === "ACTIVE")?.id || null;
  directoryName.value = files.material.directory_name || "项目材料";
}
async function load() { busy.value = true; error.value = ""; try { await read(); } catch (cause) { error.value = formFeedback.message(cause, "文件记录读取失败。"); } finally { busy.value = false; } }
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
// 串行队列每次读取最新修订号，不能把多个文件同时写入同一材料版本号。
const upload: UploadAction = async (row, progress, signal) => {
  await read(); if (!data.value?.canUpload) throw new Error("当前材料不允许上传。");
  if (props.canEdit) await classify();
  const form = new FormData(); form.append("file", row.file); form.append("revision", String(data.value.material.revision));
  const result = await uploadFile(`${root}/files`, form, progress, signal);
  try { await read(); } catch { error.value = "文件已保存，列表刷新失败，请重试读取。"; }
  return result;
};
async function finalVersion(id: string | null) {
  if (!data.value || busy.value) return;
  busy.value = true; error.value = "";
  try { if (id !== null) await classify(); await apiRequest(`${root}/final-version`, { method: "POST", body: JSON.stringify({ versionId: id, revision: data.value.material.revision, reason: id === null ? reason.value : "" }) }); notice.value = id === null ? "已取消定稿。" : "文件已定稿。"; reason.value = ""; await read(); }
  catch (cause) { error.value = formFeedback.message(cause, "定稿操作失败。"); }
  finally { busy.value = false; }
}
async function review() { await submit("/reviews", JSON.stringify({ versionId: versionId.value, action: action.value, recipient: recipient.value, feedback: feedback.value, resolution: resolution.value, occurredOn: occurredOn.value, reason: action.value === "VOID" ? reason.value : "" })); }
async function download(id: string) { if (busy.value) return; busy.value = true; error.value = ""; try { const result = await apiRequest<{ url: string }>(`${root}/files/${id}/download`, { method: "POST" }); const anchor = document.createElement("a"); anchor.href = result.url; anchor.rel = "noreferrer"; anchor.referrerPolicy = "no-referrer"; anchor.click(); } catch (cause) { error.value = formFeedback.message(cause, "下载授权失败。"); } finally { busy.value = false; } }
// 播放复用既有服务端授权下载地址，不能通过猜文件路径绕过私有文件权限。
async function playVideo(id:string,name:string){error.value='';try{const result=await apiRequest<{url:string}>(`${root}/files/${id}/download`,{method:'POST'});video.value={url:result.url,name};}catch(cause){error.value=cause instanceof Error?cause.message:'视频读取失败，请重试。';}}
onMounted(load);
</script>
<template>
  <el-dialog :model-value="true" :title="$t('{0} · 文件',[item.name])" width="min(800px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <p v-if="busy" role="status">{{ $t("正在处理文件…") }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p>
    <template v-if="data"><p v-if="data.material.original_path" class="identity-muted">{{ $t("历史原路径：") }}{{ data.material.original_path }}</p>
      <p v-if="!data.uploadEnabled" class="identity-muted">{{ $t("文件服务暂不可用。") }}</p>
      <ArtForm v-field-errors="formFeedback" v-if="data.canUpload" class="identity-form" @submit.prevent="saveClassification">
        <template v-if="canEdit"><div class="identity-fields"><label>{{ $t("类别") }}<ArtSelect name="categoryId" v-model="category"><option :value="null">{{ $t("待分类") }}</option><option v-for="cat in categories.filter(item => item.status === 'ACTIVE' || item.id === category)" :key="cat.id" :value="cat.id">{{ cat.name }}</option></ArtSelect></label><label>{{ $t("归档目录") }}<input name="directoryName" v-model="directoryName" required maxlength="100" /></label></div>
        <button type="button" class="identity-link" :disabled="busy" @click="saveClassification">{{ $t("保存分类") }}</button></template>
      </ArtForm>
      <UploadQueue v-if="data.canUpload" :policy="policy" :upload="upload" :blocked="!data.uploadEnabled" @busy="busy=$event"><template #metadata><small>{{ $t("上传到当前材料，按文件分别追加不可变版本。") }}</small></template></UploadQueue>
      <p v-if="!data.versions.length">{{ $t("暂无文件。") }}</p>
      <ul><li v-for="version in data.versions" :key="version.id"><strong>V{{ version.version }} · {{ version.filename }}{{ data.material.final_version_id === version.id ? $t("（当前定稿）") : '' }}</strong><p>{{ version.uploadedBy }} · {{ new Date(version.uploadedAt).toLocaleString(dateLocale()) }} · {{ version.sizeBytes }}{{ $t(" 字节") }}</p><p v-if="version.description">{{ version.description }}</p><div class="identity-actions"><button v-if="/\.(mp4|webm|mov)$/i.test(version.filename)" class="identity-link" :disabled="busy || !data.uploadEnabled" @click="playVideo(version.id,version.filename)">{{ $t("播放视频") }}</button><button class="identity-link" :disabled="busy || !data.uploadEnabled" @click="download(version.id)">{{ $t("下载") }}</button><button v-if="canEdit && !data.material.supplementary && !data.material.final_version_id && data.material.status !== 'EXEMPT'" class="identity-link" :disabled="busy" @click="finalVersion(version.id)">{{ $t("将此版定稿") }}</button></div></li></ul>
      <details v-if="canEdit && !data.material.supplementary && data.material.final_version_id"><summary>{{ $t("取消定稿") }}</summary><OperationReason v-model="reason" :options="['更新文件', '更正定稿版本', '重新核对']" /><button class="secondary-action" :disabled="busy" @click="finalVersion(null)">{{ $t("取消当前定稿") }}</button></details>
      <details v-if="canEdit && !data.material.supplementary && !data.material.final_version_id && data.versions.length && data.material.status !== 'EXEMPT'"><summary>{{ $t("线下送审与反馈") }}</summary><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="review"><label>{{ $t("版本") }}<ArtSelect name="versionId" v-model="versionId" required><option value="" disabled>{{ $t("请选择版本") }}</option><option v-for="version in data.versions" :key="version.id" :value="version.id">V{{ version.version }} · {{ version.filename }}</option></ArtSelect></label><label>{{ $t("操作") }}<ArtSelect name="action" v-model="action"><option value="SUBMITTED">{{ $t("登记送审") }}</option><option value="FEEDBACK">{{ $t("登记反馈") }}</option><option value="VOID">{{ $t("作废版本") }}</option></ArtSelect></label><label>{{ $t("发生日期") }}<ArtDatePicker name="occurredOn" v-model="occurredOn" type="date" required /></label><label>{{ $t("接收单位") }}<input name="recipient" v-model="recipient" :required="action === 'SUBMITTED'" maxlength="200" /></label><label>{{ $t("反馈意见") }}<textarea name="feedback" v-model="feedback" :required="action === 'FEEDBACK'" maxlength="3000" /></label><label>{{ $t("处理结果") }}<textarea name="resolution" v-model="resolution" :required="action === 'FEEDBACK'" maxlength="3000" /></label><OperationReason v-if="action === 'VOID'" v-model="reason" :options="['文件内容有误', '重复文件', '已替换版本']" /><button class="primary-action" :disabled="busy">{{ $t("保存送审记录") }}</button></ArtForm></details>
      <details v-if="data.reviews.length"><summary>{{ $t("送审历史") }}</summary><ul><li v-for="record in data.reviews" :key="record.id">{{ record.occurredOn }} · {{ $t($t(reviewLabels[record.action]) || record.action) }} · {{ record.recipient }} · {{ record.actorName }}<p>{{ record.feedback }} {{ record.resolution }}</p></li></ul></details>
    </template>
    <el-dialog v-if="video" :model-value="true" :title="video.name" width="min(960px,calc(100vw - 32px))" append-to-body @close="video=undefined"><ArtVideoPlayer :key="video.url" :url="video.url" :name="video.name" /></el-dialog>
  </el-dialog>
</template>
