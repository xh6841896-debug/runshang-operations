<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import ArtInputSelect from "../art/ArtInputSelect.vue";
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
const PrivateDocumentPreview=defineAsyncComponent(()=>import("../files/PrivateDocumentPreview.vue"));
const preview=ref<{endpoint:string;name:string;choosePhoto?:boolean}>();
const ArtVideoPlayer=defineAsyncComponent(()=>import("../art/ArtVideoPlayer.vue"));
const video=ref<{url:string;name:string}>();
import { apiRequest, ApiError, uploadFile } from "../../api/http";
import { canPreviewDocument } from "../../files/archive-documents";
import { compressArchivePhoto } from "../../files/archive-photos";
import PrivateResourceImage from "./PrivateResourceImage.vue";
import UploadQueue from "../files/UploadQueue.vue";
import { safeUploadFilename, uploadLimit, type FilePolicy, type UploadAction } from "../../files/upload";
import type { Resource } from "../../api/resources";

/** 主档和项目资源使用同一上传队列；下载始终申请私有短时地址，不把本地选择当作已保存。 */
const props = defineProps<{ resourceId?: string; projectId?: string; usageId?: string; canEdit: boolean; canReadFiles?: boolean; resourceKind?: string; resourceName?: string; resourceRevision?:number; coverId?:string|null }>();
const emit = defineEmits<{ close: []; updated: []; photoUpdated: [resource: Resource] }>();
interface ResourceFile { filename:string; id: string; name: string; category: string; content_type: string; size_bytes: number; uploaded_at: string }
const rows = ref<ResourceFile[]>([]), busy = ref(false), uploading = ref(false), error = ref("");
const policy = ref<FilePolicy>(),photo=ref(props.coverId),revision=ref(props.resourceRevision),photoSet=ref(false);
const photoInput=ref<HTMLInputElement>(),savingPhoto=ref(false),photoError=ref(''),photoNotice=ref('');
const canSetPhoto = computed(() => !!props.resourceId && props.resourceKind === 'LECTURER' && props.canEdit && revision.value !== undefined);
const photoFormats = computed(() => policy.value?.extensions.filter(ext => ['jpg','jpeg','png'].includes(ext)) ?? []);
const canUploadPhoto = computed(() => !!policy.value?.available && photoFormats.value.length > 0);
const jpegExtension = computed(() => photoFormats.value.find(ext => ext === 'jpg' || ext === 'jpeg'));
const photoBlocked = computed(() => busy.value || uploading.value || savingPhoto.value);
let photoTransfer: AbortController | undefined;
watch(() => [props.resourceRevision, props.coverId] as const, ([nextRevision, nextCover]) => {
  revision.value=nextRevision; photo.value=nextCover;
});
// 主照片只引用同讲师的私有图片，由服务端检查权限和修订号；成功后把最新主档用于所有视图。
async function updateMainPhoto(fileId: string) {
  const saved = await apiRequest<Resource>(`/resources/${props.resourceId}/photo`, {method:'PUT',body:JSON.stringify({fileId,revision:revision.value})});
  photo.value=saved.coverId; revision.value=saved.revision; photoSet.value=true;
  photoNotice.value='主照片已更新。';
  emit('photoUpdated',saved);
}
async function setPhoto(fileId: string) {
  if (!canSetPhoto.value || photoBlocked.value) return;
  savingPhoto.value=true; photoError.value=''; photoNotice.value='';
  try { await updateMainPhoto(fileId); }
  catch (cause) {
    photoError.value=cause instanceof Error ? cause.message : '主照片未保存，请刷新后重试。';
    if (cause instanceof ApiError && cause.status===409) emit('updated');
  }
  finally { savingPhoto.value=false; }
}
const root = props.resourceId ? `/resources/${props.resourceId}/files` : `/projects/${props.projectId}/resource-usages/${props.usageId}/files`;
const images = computed(() => rows.value.filter(item => ['image/png', 'image/jpeg'].includes(item.content_type)));
const documents = computed(() => rows.value.filter(item => !['image/png', 'image/jpeg'].includes(item.content_type)));
const categories = computed(() => props.resourceKind === 'LECTURER' ? ['讲师照片', '课件', '资质证书', '其他资料'] : ['资源照片', '资质证书', '文字资料', '其他资料']);
async function read() { rows.value = await apiRequest<ResourceFile[]>(root); }
async function load() { busy.value = true; error.value = ""; try { await Promise.all([read(), apiRequest<FilePolicy>('/resource-files/policy').then(value => policy.value = value)]); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : '资源文件读取失败。'; } finally { busy.value = false; } }
function sendFile(file: File, name: string, category: string, reason: string, progress: (percent: number) => void, signal: AbortSignal) {
  const body = new FormData(); body.append('file', file); body.append('name', name); body.append('category', category); body.append('reason', reason);
  return uploadFile<string>(root, body, progress, signal);
}
async function refreshFileList() {
  // 已保存后列表刷新失败不能把同一上传标记失败，避免重试产生额外版本。
  try { await read(); } catch { error.value = '文件已保存，列表刷新失败，请重新读取。'; }
}
const upload: UploadAction = async (row, progress, signal) => {
  const result = await sendFile(row.file, row.name, row.category, '', progress, signal);
  await refreshFileList();
  emit('updated'); return result;
};
// PPTX 候选只在本机解码；选中的图片副本与手动上传共用私有存储、扫描和重编码入口。
async function savePhoto(source: Blob, page?: number) {
  const fromPptx = page !== undefined;
  if (!canSetPhoto.value || !canUploadPhoto.value || photoBlocked.value || (fromPptx && !jpegExtension.value)) return;
  const sourceName = preview.value?.name ?? '';
  const transfer = new AbortController();
  photoTransfer=transfer; savingPhoto.value=true; photoError.value=''; photoNotice.value='';
  let fileId: string | undefined;
  try {
    const original = fromPptx ? await compressArchivePhoto(new File([source], '讲师照片.jpg'), transfer.signal) : source as File;
    const filename = fromPptx ? `讲师照片.${jpegExtension.value}` : safeUploadFilename(original.name);
    const extension = filename.split('.').pop()?.toLowerCase() ?? '';
    if (!photoFormats.value.includes(extension) || !original.size || original.size > uploadLimit(filename,policy.value)) throw Error('照片格式或大小超出当前上传要求。');
    const file = new File([original], filename, {type:original.type});
    const reason = fromPptx ? `从 PPTX 第 ${page} 页选取：${sourceName}` : '';
    fileId=await sendFile(file, filename, '讲师照片', reason.slice(0,1000), () => {}, transfer.signal);
    await updateMainPhoto(fileId);
    if (fromPptx) preview.value=undefined;
  } catch (cause) {
    photoError.value=cause instanceof DOMException && cause.name==='InvalidStateError'
      ? '这张图片无法读取，请选择其他照片。'
      : cause instanceof Error ? cause.message : '主照片未保存，请刷新后重试。';
    // 已入库的图片保留在图库，修订号冲突或其他设置失败时回到图库，避免再次上传同一图片。
    if (fileId) { preview.value=undefined; photoNotice.value='照片已上传，可在图片列表重新设置为主照片。'; emit('updated'); }
  } finally {
    if (fileId) await refreshFileList();
    photoTransfer=undefined; savingPhoto.value=false;
  }
}
function pickPhoto(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value='';
  if (file) void savePhoto(file);
}
function openSlidePhoto(item: ResourceFile) {
  photoError.value=''; photoNotice.value='';
  preview.value={endpoint:`${root}/${item.id}/content`,name:item.filename,choosePhoto:true};
}
async function download(id: string) { error.value = ''; try { const result = await apiRequest<{url:string}>(`${root}/${id}/download`, {method:'POST'}); const link = document.createElement('a'); link.href = result.url; link.rel = 'noreferrer'; link.referrerPolicy = 'no-referrer'; link.click(); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : '下载失败，请重试。'; } }
// 播放复用既有服务端授权下载地址，不能通过猜文件路径绕过私有文件权限。
async function playVideo(id:string,name:string){error.value='';try{const result=await apiRequest<{url:string}>(`${root}/${id}/download`,{method:'POST'});video.value={url:result.url,name};}catch(cause){error.value=cause instanceof Error?cause.message:'视频读取失败，请重试。';}}
onMounted(load);
onBeforeUnmount(() => photoTransfer?.abort());
</script>
<template>
  <el-dialog :model-value="true" :title="resourceKind==='LECTURER'?$t('讲师照片与课件'):$t('资源图片与资料')" width="min(800px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!uploading && !savingPhoto" :show-close="!uploading && !savingPhoto" @close="emit('close')">
    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }} <button class="identity-link" @click="load">{{ $t("重试读取") }}</button></p><p v-if="busy" role="status">{{ $t("正在读取资料…") }}</p>
    <section v-if="canSetPhoto || images.length">
      <div class="photo-heading">
        <h3>{{ $t(canSetPhoto ? '主照片' : '图片') }}</h3>
        <button v-if="canSetPhoto" type="button" class="secondary-action" :disabled="photoBlocked || !canUploadPhoto" @click="photoInput?.click()">{{ $t('上传照片') }}</button>
        <input v-if="canSetPhoto" ref="photoInput" type="file" hidden :accept="photoFormats.map(ext => '.'+ext).join(',')" @change="pickPhoto" />
      </div>
      <p v-if="canSetPhoto" class="identity-muted">{{ $t('可上传照片，或从讲师资料的 PPTX 中选图。上传成功后将更新主照片。') }}</p>
      <template v-if="!preview?.choosePhoto">
        <p v-if="savingPhoto" role="status">{{ $t('正在保存主照片…') }}</p>
        <p v-if="photoNotice" role="status">{{ $t(photoNotice) }}</p>
        <p v-if="photoError" role="alert" class="identity-error">{{ $t(photoError) }}</p>
      </template>
      <div v-if="images.length" class="resource-gallery">
        <figure v-for="item in images" :key="item.id">
          <PrivateResourceImage :root="root" :file-id="item.id" :alt="item.name" />
          <figcaption><span>{{ item.name }}</span><div>
            <span v-if="photo===item.id && !photoSet" class="identity-muted">{{ $t('当前照片') }}</span>
            <button v-if="canSetPhoto" type="button" class="identity-link" :disabled="photoBlocked || (photoSet && photo===item.id)" @click="setPhoto(item.id)">{{ $t(photoSet && photo===item.id ? '已设为主照片' : '设为主照片') }}</button>
            <button type="button" class="identity-link" @click="download(item.id)">{{ $t("下载") }}</button>
          </div></figcaption>
        </figure>
      </div>
    </section>
    <section v-if="documents.length">
      <h3>{{ $t("文件资料") }}</h3>
      <ul class="resource-documents"><li v-for="item in documents" :key="item.id">
        <div><strong>{{ item.name }}</strong><small>{{ item.category }} · {{ (item.size_bytes/1024).toFixed(0) }} KB</small></div>
        <div class="identity-actions">
          <button v-if="canSetPhoto && canReadFiles && /\.pptx$/i.test(item.filename)" type="button" class="secondary-action" :disabled="photoBlocked" @click="openSlidePhoto(item)">{{ $t('从 PPTX 选照片') }}</button>
          <button v-if="resourceId && canPreviewDocument(item.filename)" class="secondary-action" @click="preview={endpoint:`${root}/${item.id}/content`,name:item.filename}">{{ $t("预览") }}</button>
          <button v-if="item.content_type.startsWith('video/')" class="secondary-action" @click="playVideo(item.id,item.name)">{{ $t("播放视频") }}</button>
          <button class="secondary-action" @click="download(item.id)">{{ $t("下载") }}</button>
        </div>
      </li></ul>
    </section>
    <UploadQueue v-if="canEdit" :policy="policy" :upload="upload" :blocked="savingPhoto" :category="resourceKind==='LECTURER'?$t('课件'):$t('文字资料')" @busy="uploading=$event"><template #metadata="{entry}"><label>{{ $t("资料名称") }}<input v-model="entry.name" required maxlength="160" :disabled="uploading || entry.status==='saved'" /></label><label>{{ $t("分类") }}<ArtInputSelect preference-key="resourceFileCategory" v-model="entry.category" :options="[...categories,...rows.map(row=>row.category)]" required maxlength="100" :disabled="uploading || entry.status==='saved'" /></label></template></UploadQueue>
    <PrivateDocumentPreview v-if="preview" :key="preview.endpoint" :endpoint="preview.endpoint" :name="preview.name" :preferred-text="preview.choosePhoto ? resourceName : undefined" :locked="savingPhoto" @close="preview=undefined">
      <template v-if="preview.choosePhoto" #tools>
        <p>{{ $t('请确认照片是这位讲师本人。选中的图片将保存到讲师档案。') }}</p>
        <p v-if="savingPhoto" role="status">{{ $t('正在保存主照片…') }}</p>
        <p v-if="photoError" role="alert" class="identity-error">{{ $t(photoError) }}</p>
        <p v-if="!jpegExtension || !policy?.available" role="status">{{ $t('当前文件策略未开放 JPEG 照片上传。') }}</p>
      </template>
      <template v-if="preview.choosePhoto" #imageAction="{blob,page,index}">
        <button type="button" class="primary-action" :aria-label="$t('用作主照片，第 {0} 张图片',[index+1])" :disabled="photoBlocked || !policy?.available || !jpegExtension" @click="savePhoto(blob,page)">{{ $t('用作主照片') }}</button>
      </template>
    </PrivateDocumentPreview>
    <el-dialog v-if="video" :model-value="true" :title="video.name" width="min(960px,calc(100vw - 32px))" append-to-body @close="video=undefined"><ArtVideoPlayer :key="video.url" :url="video.url" :name="video.name" /></el-dialog>
  </el-dialog>
</template>
<style scoped>
/* 主档文档通过重新鉴权的本机预览读取；项目快照附件继续保持原有的访问时间边界。 */
.resource-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.resource-gallery figure{margin:0}.resource-gallery figcaption{padding:8px 0;display:flex;justify-content:space-between;gap:12px;overflow-wrap:anywhere}.resource-documents{list-style:none;padding:0}.resource-documents li{display:flex;align-items:center;gap:16px;padding:16px 0;border-bottom:1px solid var(--rs-border)}.resource-documents li>div{flex:1;min-width:0;overflow-wrap:anywhere}.resource-documents small{display:block;color:var(--rs-text-secondary);margin-top:6px}@media(max-width:480px){.resource-gallery{grid-template-columns:1fr}}
.photo-heading,.resource-gallery figcaption,.resource-gallery figcaption div{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.photo-heading{justify-content:space-between}.photo-heading h3{margin:0}.resource-gallery figcaption button{min-height:24px}.resource-documents .identity-actions{justify-content:flex-end}
@media(max-width:600px){.resource-documents li{align-items:flex-start;flex-direction:column;gap:8px}.resource-documents .identity-actions{justify-content:flex-start}}
</style>
