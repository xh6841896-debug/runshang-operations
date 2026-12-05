<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, ref } from "vue";
import { dateLocale } from "../../locales";
const ArtImageCropDialog=defineAsyncComponent(()=>import("../art/ArtImageCropDialog.vue"));
import AppIcon from "../AppIcon.vue";
import { fileKind, fingerprint, formatFileSize, safeRelativePath, safeUploadFilename, uploadPolicyIssue, type FilePolicy, type UploadAction, type UploadEntry } from "../../files/upload";
import { readDroppedFiles } from "../../files/file-drop";

/** 传输、扫描等待和已保存分别展示；队列逐个执行，失败保留文件，关闭时中止仍在传输的请求。 */
const props = withDefaults(defineProps<{ policy?: FilePolicy; upload: UploadAction; category?: string; folders?: boolean; compact?: boolean; prepare?: (files: File[]) => Promise<{file: File; path: string}[]>; blocked?: boolean }>(), { category: "资料" });
const emit = defineEmits<{ saved: [entry: UploadEntry]; changed: [entries: UploadEntry[]]; busy: [value: boolean] }>();
const cropEntry=ref<UploadEntry>();
const rows = ref<UploadEntry[]>([]), error = ref(""), working = ref(false), preparing = ref(false), input = ref<HTMLInputElement>(),folderInput=ref<HTMLInputElement>(),dragging=ref(false);
// 规则未到达时不展示静态候选格式，避免刚打开弹窗时先让用户选中随后会被拒绝的原件。
const accept = computed(() => props.policy?.extensions.map(ext => "." + ext).join(","));
const pickingDisabled = computed(() => !props.policy || working.value || preparing.value || props.blocked);
const enabled = computed(() => !!props.policy?.available && !props.blocked);
let controller: AbortController | undefined;
async function choose(files: File[]) {
  if (pickingDisabled.value) return;
  preparing.value = true; error.value = "";
  try {
    const entries = props.prepare ? await props.prepare(files) : files.map(file => ({ file, path: file.webkitRelativePath || file.name }));
    if (rows.value.length + entries.length > 500) throw new Error("每批最多 500 个文件，请分批导入。");
    for (const {file:sourceFile, path} of entries) {
      // 统一上传副本的名称，原路径和本机文件保持不变。
      const name=safeUploadFilename(sourceFile.name),file=name===sourceFile.name?sourceFile:new File([sourceFile],name,{type:sourceFile.type,lastModified:sourceFile.lastModified});
      let invalid = !safeRelativePath(path) ? "原路径无效" : uploadPolicyIssue(file.name,file.size,props.policy,dateLocale());
      let sha256 = "";
      // 本地文件可能已移动或尚未同步。留出逐文件失败记录，继续读取同批的其余文件。
      if (!invalid) {
        try { sha256 = await fingerprint(file); }
        catch { invalid = "文件读取失败，请检查原文件能否打开，然后重新选择该文件。"; }
      }
      const duplicate = !!sha256 && rows.value.some(row => row.sha256 === sha256 && row.path === path);
      rows.value.push({id: crypto.randomUUID(), file, path, name: file.name, category: props.category, projectId: "", activityId: "", sha256, status: invalid ? "failed" : duplicate ? "duplicate" : "ready", percent: 0, error: invalid || (duplicate ? "本队列已有相同路径和内容" : "")});
    }
    emit("changed", rows.value);
  } catch (cause) { error.value = cause instanceof Error ? cause.message : "文件读取失败。"; }
  finally { preparing.value = false; }
}
function selected(event: Event) {
  const selectedInput = event.currentTarget as HTMLInputElement;
  const files = Array.from(selectedInput.files || []);
  // 文件与文件夹选择框都在拿到 File 对象后复位，修正原件后可重新选择同一个路径。
  selectedInput.value = "";
  void choose(files);
}
async function drop(event:DragEvent) {
  dragging.value=false;
  if(pickingDisabled.value||!event.dataTransfer)return;
  if(!props.folders){await choose(Array.from(event.dataTransfer.files));return;}
  preparing.value=true;error.value="";
  try{
    const {files,unreadable}=await readDroppedFiles(event.dataTransfer,500);
    preparing.value=false;
    if(files.length)await choose(files);
    if(unreadable.length)error.value=[error.value,`无法读取 ${unreadable.length} 项：${unreadable.join("、")}`].filter(Boolean).join(" ");
    else if(!files.length)error.value="没有读取到文件，请选择有内容的文件夹。";
  }catch(cause){error.value=cause instanceof Error?cause.message:"文件夹读取失败，请重试。";}
  finally{preparing.value=false;}
}
async function run(only?: UploadEntry) {
  if (!enabled.value || working.value || preparing.value) return;
  working.value = true; emit("busy", true);
  try {
    for (const row of only ? [only] : rows.value.filter(row => row.status === "ready")) {
      controller = new AbortController(); row.status = "uploading"; row.error = ""; row.percent = 0;
      try { row.result = await props.upload(row, value => { row.percent = value; }, controller.signal); row.status = (row.result as {duplicate?:boolean})?.duplicate ? "duplicate" : "saved"; row.percent = 100; emit("saved", row); }
      catch (cause) { row.status = controller.signal.aborted ? "cancelled" : "failed"; row.error = cause instanceof Error ? cause.message : "保存失败，请重试。"; }
      emit("changed", rows.value);
      if (controller.signal.aborted) break;
    }
  } finally {
    // 已保存条目转入材料清单，释放大文件引用，未保存条目继续留在队列。
    if(props.compact)rows.value=rows.value.filter(row=>row.status!=="saved");
    controller=undefined;working.value=false;emit("busy",false);
  }
}
// 裁剪修改待上传副本后重新计算指纹与重复状态，原上传策略、扫描和服务端校验继续执行。
async function replaceCropped(file:File){
 const row=cropEntry.value;if(!row||working.value)return;preparing.value=true;error.value='';
 try{
  const issue=uploadPolicyIssue(file.name,file.size,props.policy,dateLocale());
  if(issue)throw new Error(issue);
  const sha=await fingerprint(file),path=row.path.slice(0,row.path.lastIndexOf('/')+1)+file.name;
  const duplicate=rows.value.some(item=>item.id!==row.id&&item.sha256===sha&&item.path===path);
  if(row.name===row.file.name)row.name=file.name;row.file=file;row.path=path;row.sha256=sha;row.status=duplicate?'duplicate':'ready';row.percent=0;row.error=duplicate?'本队列已有相同路径和内容':'';cropEntry.value=undefined;emit('changed',rows.value);
 }catch(cause){error.value=cause instanceof Error?cause.message:'裁剪文件处理失败。';}finally{preparing.value=false;}
}
function remove(row: UploadEntry) { rows.value = rows.value.filter(item => item !== row); emit("changed", rows.value); }
defineExpose({ rows, choose, run });
onBeforeUnmount(() => controller?.abort());
</script>
<template>
  <section class="upload-queue" :class="{'upload-queue-compact':compact}" :aria-label="$t('文件上传队列')">
    <div class="upload-drop" :class="{'is-dragging':dragging}" @dragover.prevent="dragging=true" @dragleave.self="dragging=false" @drop.prevent="drop">
      <span v-if="!compact" class="upload-drop-icon"><AppIcon name="file" :size="28" /></span><strong>{{ $t(folders?"拖放文件或文件夹到此处":"拖放文件到此处，或选择多个文件") }}</strong>
      <div class="upload-pick-actions"><button type="button" class="primary-action" :disabled="pickingDisabled" @click="input?.click()"><AppIcon name="plus" :size="16" />{{$t('选择文件')}}</button><button v-if="folders" type="button" class="secondary-action" :disabled="pickingDisabled" @click="folderInput?.click()">{{$t('选择文件夹')}}</button></div>
      <input ref="input" class="upload-file-input" tabindex="-1" aria-hidden="true" :aria-label="$t('选择上传文件')" name="file" type="file" multiple :accept="accept" :disabled="pickingDisabled" @change="selected" />
      <input v-if="folders" ref="folderInput" class="upload-file-input" tabindex="-1" aria-hidden="true" :aria-label="$t('选择上传文件夹')" type="file" webkitdirectory multiple :disabled="pickingDisabled" @change="selected" />
      <div v-if="policy?.available" class="upload-format-hint" role="note">
        <strong>{{ $t('文件格式与大小要求') }}</strong>
        <small>{{ $t('可保存的文件格式：{0}',[policy.extensions.join('、')]) }}</small>
        <small>{{ $t(policy.extensions.includes('pptx')&&policy.extensionMaxBytes?.pptx?'其他格式单文件最多 {0}':'单文件最多 {0}',[formatFileSize(policy.maxBytes,dateLocale())]) }}</small>
        <small v-if="policy.extensions.includes('pptx')&&policy.extensionMaxBytes?.pptx">PPTX · {{ $t('单文件最多 {0}',[formatFileSize(policy.extensionMaxBytes.pptx,dateLocale())]) }}</small>
        <small v-if="policy.imageResize?.extensions.some(ext=>policy?.extensions.includes(ext)) && policy.maxImagePixels">{{ $t('大尺寸 JPG、PNG 会自动缩小后保存，本机原图不受影响。') }}</small>
      </div>
    </div>
    <p v-if="!policy" role="status">{{ $t("读取上传规则后可选择文件。") }}</p>
    <p v-else-if="!policy.available" role="status">{{ $t("上传服务未启用或不可用：可选择文件查看，当前不能保存。") }}</p>
    <p v-if="preparing" role="status">{{ $t("正在读取文件与检查重复…") }}</p><p v-if="error" role="alert">{{ $t(error) }}</p>
    <ul><li v-for="row in rows" :key="row.id"><AppIcon name="file" :size="20" /><div class="upload-file-info"><strong>{{ row.file.name }}</strong><small>{{ $t(fileKind(row.file.name)) }} · {{ formatFileSize(row.file.size,dateLocale()) }}<template v-if="row.path!==row.file.name"> · {{ row.path }}</template></small><slot name="metadata" :entry="row"><label>{{ $t("资料名称") }}<input v-model="row.name" maxlength="160" :disabled="working || row.status==='saved'" /></label><label>{{ $t("分类") }}<input v-model="row.category" maxlength="40" :disabled="working || row.status==='saved'" /></label></slot><progress v-if="row.status==='uploading'" :value="row.percent" max="100" :aria-label="row.file.name+$t('上传进度')" /><span role="status">{{ row.status==='uploading' ? (row.percent===100 ? $t("传输完成，正在扫描并保存…") : $t("上传中 {0}%",[row.percent])) : ({ready:$t("待保存"),saved:$t("已保存"),failed:$t("失败"),cancelled:$t("已取消传输，请核对保存结果"),duplicate:$t("重复，已跳过")})[row.status] }}</span><p v-if="row.error" role="alert">{{ $t(row.error) }}</p></div><div class="upload-row-actions"><button v-if="!compact && !working && row.status!=='saved' && ['image/png','image/jpeg'].includes(row.file.type)" type="button" class="identity-link" :disabled="preparing" @click="cropEntry=row">{{ $t("裁剪图片") }}</button><button v-if="row.status==='uploading'" type="button" class="identity-link" @click="controller?.abort()">{{ $t("取消") }}</button><button v-if="['failed','cancelled'].includes(row.status) && row.sha256" type="button" class="identity-link" :disabled="working || !enabled" @click="run(row)">{{ row.status==='cancelled'?$t("核对后重试"):$t("重试") }}</button><button v-if="!working && row.status!=='saved'" type="button" class="identity-link" @click="remove(row)">{{ $t("移除") }}</button></div></li></ul>
    <slot name="before-save" />
    <button v-if="rows.some(row => row.status==='ready')" type="button" class="primary-action" :disabled="!enabled || working || preparing" @click="run()">{{ working ? $t("正在处理…") : $t("开始保存") }}</button>
    <ArtImageCropDialog v-if="cropEntry" :file="cropEntry.file" @close="cropEntry=undefined" @cropped="replaceCropped" />
  </section>
</template>
<style scoped>
/* 队列使用系统表单与颜色，逐文件结果可读；窄屏元数据自动堆叠。 */
.upload-drop{display:grid;gap:12px;justify-items:start;padding:20px;border:1px dashed var(--rs-border-strong);border-radius:10px;background:var(--rs-surface-subtle)}.upload-queue small{display:block;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);line-height:1.7;overflow-wrap:anywhere}.upload-queue ul{list-style:none;padding:0}.upload-queue li{display:flex;gap:12px;padding:16px 0;border-bottom:1px solid var(--rs-border)}.upload-file-info{flex:1;min-width:0}.upload-file-info strong{overflow-wrap:anywhere}.upload-file-info label{display:inline-grid;gap:5px;margin:8px 12px 8px 0;font-size:var(--rs-font-size-body);max-width:100%}.upload-file-info input{min-width:0;max-width:100%;padding:7px;border:1px solid var(--rs-border);border-radius:5px}.upload-file-info progress{display:block;width:100%;margin:8px 0}.upload-file-info span,.upload-queue p{font-size:var(--rs-font-size-body);line-height:1.7}.upload-queue [role=alert]{color:var(--rs-danger)}.upload-row-actions{display:flex;align-items:start;gap:8px;flex-wrap:wrap}


/* 拾取按钮与原生文件输入分离，保留可测试的文件入口；格式和容量说明直接显示，不依赖折叠三角形。 */
.upload-drop{position:relative;justify-items:center;text-align:center;gap:14px;padding:28px 24px;border-radius:12px;transition:border-color .18s,background .18s}.upload-drop.is-dragging{border-color:var(--rs-primary);background:var(--rs-primary-soft)}.upload-drop-icon{display:grid;place-items:center;width:54px;height:54px;border-radius:14px;background:var(--rs-primary-soft);color:var(--rs-primary)}.upload-pick-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:10px}.upload-file-input{position:absolute!important;width:1px!important;height:1px!important;min-width:0!important;min-height:0!important;padding:0!important;border:0!important;opacity:0;pointer-events:none;overflow:hidden;clip-path:inset(50%)}.upload-format-hint{max-width:650px;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.7}.upload-format-hint small{padding-top:10px}.upload-drop strong{font-size:14px;font-weight:500}.upload-queue>ul:empty{display:none}@media(prefers-reduced-motion:reduce){.upload-drop{transition:none}}
.upload-queue-compact .upload-drop{gap:10px;padding:16px;background:var(--rs-surface-subtle)}
.upload-queue-compact .upload-format-hint small{padding-top:0}
.upload-queue-compact li{padding:10px 0}
</style>
