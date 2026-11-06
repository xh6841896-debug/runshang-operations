<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtInputSelect from "../art/ArtInputSelect.vue";
import { defineAsyncComponent } from "vue";
const PrivateDocumentPreview=defineAsyncComponent(()=>import("../files/PrivateDocumentPreview.vue"));
const preview=ref<{endpoint:string;name:string}>();
const ArtVideoPlayer=defineAsyncComponent(()=>import("../art/ArtVideoPlayer.vue"));
const video=ref<{url:string;name:string}>();
import { computed, onMounted, ref } from "vue";
import { apiRequest, ApiError, uploadFile } from "../../api/http";
import { canPreviewDocument } from "../../files/archive-documents";
import PrivateResourceImage from "./PrivateResourceImage.vue";
import UploadQueue from "../files/UploadQueue.vue";
import type { FilePolicy, UploadAction } from "../../files/upload";

/** 主档和项目资源使用同一上传队列；下载始终申请私有短时地址，不把本地选择当作已保存。 */
const props = defineProps<{ resourceId?: string; projectId?: string; usageId?: string; canEdit: boolean; resourceKind?: string; resourceRevision?:number; coverId?:string|null }>();
const emit = defineEmits<{ close: []; updated: [] }>();
interface ResourceFile { filename:string; id: string; name: string; category: string; content_type: string; size_bytes: number; uploaded_at: string }
const rows = ref<ResourceFile[]>([]), busy = ref(false), uploading = ref(false), error = ref("");
const policy = ref<FilePolicy>(),photo=ref(props.coverId),revision=ref(props.resourceRevision),photoSet=ref(false);
// 设置主照片沿用资源维护权限和主档修订号；仅允许当前资源未删除的图片。
async function setPhoto(fileId:string){if(busy.value||uploading.value||revision.value===undefined)return;busy.value=true;error.value='';try{const saved=await apiRequest<{coverId:string;revision:number}>(`/resources/${props.resourceId}/photo`,{method:'PUT',body:JSON.stringify({fileId,revision:revision.value})});photo.value=saved.coverId;revision.value=saved.revision;photoSet.value=true;emit('updated');}catch(cause){error.value=cause instanceof Error?cause.message:'主照片未保存，请刷新后重试。';}finally{busy.value=false;}}
const root = props.resourceId ? `/resources/${props.resourceId}/files` : `/projects/${props.projectId}/resource-usages/${props.usageId}/files`;
const images = computed(() => rows.value.filter(item => ['image/png', 'image/jpeg'].includes(item.content_type)));
const documents = computed(() => rows.value.filter(item => !['image/png', 'image/jpeg'].includes(item.content_type)));
const categories = computed(() => props.resourceKind === 'LECTURER' ? ['讲师照片', '课件', '资质证书', '其他资料'] : ['资源照片', '资质证书', '文字资料', '其他资料']);
async function read() { rows.value = await apiRequest<ResourceFile[]>(root); }
async function load() { busy.value = true; error.value = ""; try { await Promise.all([read(), apiRequest<FilePolicy>('/resource-files/policy').then(value => policy.value = value)]); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : '资源文件读取失败。'; } finally { busy.value = false; } }
const upload: UploadAction = async (row, progress, signal) => {
  const body = new FormData(); body.append('file', row.file); body.append('name', row.name); body.append('category', row.category); body.append('reason', '');
  const result = await uploadFile(root, body, progress, signal);
  // 已保存后列表刷新失败不能把同一上传标记失败，避免重试产生额外版本。
  try { await read(); } catch { error.value = '文件已保存，列表刷新失败，请重新读取。'; }
  emit('updated'); return result;
};
async function download(id: string) { error.value = ''; try { const result = await apiRequest<{url:string}>(`${root}/${id}/download`, {method:'POST'}); const link = document.createElement('a'); link.href = result.url; link.rel = 'noreferrer'; link.referrerPolicy = 'no-referrer'; link.click(); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : '下载失败，请重试。'; } }
// 播放复用既有服务端授权下载地址，不能通过猜文件路径绕过私有文件权限。
async function playVideo(id:string,name:string){error.value='';try{const result=await apiRequest<{url:string}>(`${root}/${id}/download`,{method:'POST'});video.value={url:result.url,name};}catch(cause){error.value=cause instanceof Error?cause.message:'视频读取失败，请重试。';}}
onMounted(load);
</script>
<template>
  <el-dialog :model-value="true" :title="resourceKind==='LECTURER'?$t('讲师照片与课件'):$t('资源图片与资料')" width="min(800px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!uploading" :show-close="!uploading" @close="emit('close')">
    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }} <button class="identity-link" @click="load">{{ $t("重试读取") }}</button></p><p v-if="busy" role="status">{{ $t("正在读取资料…") }}</p>
    <section v-if="images.length"><h3>{{ $t("图片") }}</h3><div class="resource-gallery"><figure v-for="item in images" :key="item.id"><PrivateResourceImage :root="root" :file-id="item.id" :alt="item.name" /><figcaption>{{ item.name }}<span v-if="resourceId&&resourceKind==='LECTURER'&&canEdit&&revision!==undefined"><span v-if="photo===item.id">当前照片</span><button type="button" class="identity-link" :disabled="busy||uploading||(photoSet&&photo===item.id)" @click="setPhoto(item.id)">{{photoSet&&photo===item.id?'已设为主照片':'设为主照片'}}</button></span><button class="identity-link" @click="download(item.id)">{{ $t("下载") }}</button></figcaption></figure></div></section>
    <section v-if="documents.length"><h3>{{ $t("文件资料") }}</h3><ul class="resource-documents"><li v-for="item in documents" :key="item.id"><div><strong>{{ item.name }}</strong><small>{{ item.category }} · {{ (item.size_bytes/1024).toFixed(0) }} KB</small></div><div class="identity-actions"><button v-if="resourceId && canPreviewDocument(item.filename)" class="secondary-action" @click="preview={endpoint:`${root}/${item.id}/content`,name:item.filename}">{{ $t("预览") }}</button><button v-if="item.content_type.startsWith('video/')" class="secondary-action" @click="playVideo(item.id,item.name)">{{ $t("播放视频") }}</button><button class="secondary-action" @click="download(item.id)">{{ $t("下载") }}</button></div></li></ul></section>
    <UploadQueue v-if="canEdit" :policy="policy" :upload="upload" :category="resourceKind==='LECTURER'?$t('课件'):$t('文字资料')" @busy="uploading=$event"><template #metadata="{entry}"><label>{{ $t("资料名称") }}<input v-model="entry.name" required maxlength="160" :disabled="uploading || entry.status==='saved'" /></label><label>{{ $t("分类") }}<ArtInputSelect preference-key="resourceFileCategory" v-model="entry.category" :options="[...categories,...rows.map(row=>row.category)]" required maxlength="100" :disabled="uploading || entry.status==='saved'" /></label></template></UploadQueue>
    <PrivateDocumentPreview v-if="preview" :key="preview.endpoint" :endpoint="preview.endpoint" :name="preview.name" @close="preview=undefined" />
    <el-dialog v-if="video" :model-value="true" :title="video.name" width="min(960px,calc(100vw - 32px))" append-to-body @close="video=undefined"><ArtVideoPlayer :key="video.url" :url="video.url" :name="video.name" /></el-dialog>
  </el-dialog>
</template>
<style scoped>
/* 主档文档通过重新鉴权的本机预览读取；项目快照附件继续保持原有的访问时间边界。 */
.resource-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.resource-gallery figure{margin:0}.resource-gallery figcaption{padding:8px 0;display:flex;justify-content:space-between;gap:12px;overflow-wrap:anywhere}.resource-documents{list-style:none;padding:0}.resource-documents li{display:flex;align-items:center;gap:16px;padding:16px 0;border-bottom:1px solid var(--rs-border)}.resource-documents li>div{flex:1;min-width:0;overflow-wrap:anywhere}.resource-documents small{display:block;color:var(--rs-text-secondary);margin-top:6px}@media(max-width:480px){.resource-gallery{grid-template-columns:1fr}}
</style>
