<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, onMounted, onBeforeUnmount, ref, useId } from "vue";
import { apiRequest, ApiError } from "../../api/http";
import PrivateResourceImage from "./PrivateResourceImage.vue";
// 已保存图片只能使用授权地址；本地预览离开时撤销，上传说明选填且不自动编造用户原因。
const props = defineProps<{ resourceId?: string; projectId?: string; usageId?: string; canEdit: boolean; resourceKind?: string }>();
const emit = defineEmits<{ close: []; updated: [] }>();
interface ResourceFile { id:string; name:string; category:string; filename:string; content_type:string; size_bytes:number; uploaded_at:string; description:string }
const rows=ref<ResourceFile[]>([]), busy=ref(false), uploading=ref(false), error=ref(""), uploadError=ref(""), notice=useTransientMessage();
// 文件安全检查失败在文件输入下展示并关联读屏提示；列表读取和下载失败仍显示页面提示。
const uploadErrorId=useId();
// 资料名称等元数据使用字段反馈；文件安全检查失败仍紧邻所选文件，避免误标资料名称。
const formFeedback=useFormFeedback();
const file=ref<File>(), name=ref(""), category=ref(props.resourceKind==='LECTURER'?'讲师照片':'资源照片'), reason=ref(""), localPreview=ref(""), fileKey=ref(0);
interface FilePolicy { available:boolean; maxBytes:number; maxImagePixels?:number; extensions:string[] }
const policy=ref<FilePolicy>();
const root=props.resourceId?`/resources/${props.resourceId}/files`:`/projects/${props.projectId}/resource-usages/${props.usageId}/files`;
const images=computed(()=>rows.value.filter(item=>['image/png','image/jpeg'].includes(item.content_type)));
const documents=computed(()=>rows.value.filter(item=>!['image/png','image/jpeg'].includes(item.content_type)));
const accept=computed(()=>policy.value?.extensions.length?policy.value.extensions.map(ext=>`.${ext}`).join(','):'.png,.jpg,.jpeg,.pdf,.docx,.xlsx');
const limitText=computed(()=>policy.value?.available?`单文件不超过 ${Number((policy.value.maxBytes/1024/1024).toFixed(2))} MB${policy.value.maxImagePixels?`，图片不超过 ${policy.value.maxImagePixels/10000} 万像素`:''}`:'');
function clearPreview(){if(localPreview.value)URL.revokeObjectURL(localPreview.value);localPreview.value='';}
async function load(){busy.value=true;error.value='';try{const [items,limits]=await Promise.all([apiRequest<ResourceFile[]>(root),apiRequest<FilePolicy>('/resource-files/policy')]);rows.value=items;policy.value=limits;}catch(cause){error.value=cause instanceof ApiError?cause.message:'资源文件读取失败。';}finally{busy.value=false;}}
function choose(event:Event){
 clearPreview();notice.value='';uploadError.value='';formFeedback.errors.value={};file.value=(event.target as HTMLInputElement).files?.[0];
 if(!file.value)return;
 const maximum=policy.value?.maxBytes||50*1024*1024;
 if(file.value.size>maximum){uploadError.value=`文件超过 ${Number((maximum/1024/1024).toFixed(2))} MB 限制，请缩小文件后重试。`;file.value=undefined;return;}
 name.value=file.value.name;
 if(['image/png','image/jpeg'].includes(file.value.type)){localPreview.value=URL.createObjectURL(file.value);category.value=props.resourceKind==='LECTURER'?'讲师照片':'资源照片';}
 else category.value=props.resourceKind==='LECTURER'?'课件':'文字资料';
}
async function upload(){
 if(!file.value||uploading.value||!policy.value?.available)return;
 uploading.value=true;uploadError.value='';error.value='';notice.value='';
 const body=new FormData();body.append('file',file.value);body.append('name',name.value);body.append('category',category.value);body.append('reason',reason.value.trim());
 try{await apiRequest(root,{method:'POST',body});clearPreview();file.value=undefined;name.value='';reason.value='';fileKey.value++;await load();notice.value='资料已保存。';emit('updated');}
 catch(cause){
  if(cause instanceof ApiError && ['FILE_REJECTED','FILE_PROCESSING_FAILED','FILE_TOO_LARGE','INVALID_UPLOAD','SCAN_UNAVAILABLE','FILES_UNAVAILABLE'].includes(cause.code))uploadError.value=cause.message;
  else error.value=formFeedback.message(cause,'上传失败，文件尚未保存。');
 }
 finally{uploading.value=false;}
}
async function download(id:string){error.value='';try{const result=await apiRequest<{url:string}>(`${root}/${id}/download`,{method:'POST'});const link=document.createElement('a');link.href=result.url;link.rel='noreferrer';link.referrerPolicy='no-referrer';link.click();}catch(cause){error.value=cause instanceof ApiError?cause.message:'下载失败，请重试。';}}
onMounted(load);onBeforeUnmount(clearPreview);
</script>
<template>
<el-dialog :model-value="true" :title="resourceKind==='LECTURER'?'讲师照片与课件':'资源图片与资料'" width="min(800px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!uploading" :show-close="!uploading" @close="emit('close')">
<p v-if="error" role="alert" class="identity-error">{{ error }} <button v-if="!policy" class="identity-link" @click="load">重试</button></p><p v-if="notice" role="status" class="identity-notice">{{ notice }}</p><p v-if="busy" role="status">正在加载资料…</p>
<template v-else><section v-if="images.length"><h3>图片</h3><div class="resource-gallery"><figure v-for="item in images" :key="item.id"><PrivateResourceImage :root="root" :file-id="item.id" :alt="item.name" /><figcaption>{{ item.name }}<button class="identity-link" @click="download(item.id)">下载</button></figcaption></figure></div></section>
<section v-if="documents.length"><h3>{{ resourceKind==='LECTURER'?'课件与文字资料':'文字资料与资质' }}</h3><ul class="resource-documents"><li v-for="item in documents" :key="item.id"><div><strong>{{ item.name }}</strong><small>{{ item.category }} · {{ (item.size_bytes/1024).toFixed(0) }} KB · {{ new Date(item.uploaded_at).toLocaleDateString('zh-CN') }}</small></div><button class="secondary-action" @click="download(item.id)">下载</button></li></ul></section><p v-if="!rows.length" class="identity-muted">暂未上传图片或资料。</p></template>
<form v-if="canEdit" v-field-errors="formFeedback" class="identity-form resource-upload" @submit.prevent="upload">
<h3>添加图片或资料</h3><p v-if="policy && !policy.available" class="identity-notice">上传未启用，预览文件不会保存。</p>
<label class="file-drop" :class="{'file-drop-invalid':uploadError}">选择文件<input :key="fileKey" name="file" type="file" :accept="accept" :disabled="uploading" :aria-invalid="Boolean(uploadError)" :aria-describedby="uploadError?uploadErrorId:undefined" required @change="choose" /><small>{{ policy?.extensions.length?`支持 ${policy.extensions.join('、')}`:'图片支持 PNG / JPG，文字资料支持 PDF / Word / Excel' }}<template v-if="limitText"> · {{ limitText }}</template></small><small v-if="uploadError" :id="uploadErrorId" role="alert" class="file-upload-error">{{ uploadError }}</small></label>
<div v-if="localPreview" class="local-preview"><img :src="localPreview" alt="所选图片的本地预览" /><span>本地预览 · 尚未上传</span></div>
<template v-if="file"><label>资料名称<input v-model="name" name="name" required maxlength="160" /></label><fieldset><legend>分类</legend><div class="file-categories"><label v-for="option in (resourceKind==='LECTURER'?['讲师照片','课件','资质证书']:['资源照片','资质证书','文字资料'])" :key="option"><input v-model="category" name="category" type="radio" :value="option" required />{{ option }}</label></div></fieldset><details><summary>补充说明（选填）</summary><textarea v-model="reason" name="reason" maxlength="1000" aria-label="补充说明" /></details></template>
<button class="primary-action" :disabled="!file || uploading || !policy?.available">{{ uploading?'正在扫描并保存…':'上传资料' }}</button>
</form></el-dialog>
</template>
<style scoped>
/* 图片与文档分区展示，上传不暴露对象存储细节，失败时保留选择以便重试。 */
.file-drop-invalid,.file-drop-invalid input{border-color:var(--rs-danger)}.file-drop .file-upload-error{color:var(--rs-danger);font-size:12px;line-height:1.6}
.resource-gallery{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.resource-gallery figure{margin:0}.resource-gallery figcaption{padding:8px 0;display:flex;justify-content:space-between;gap:12px;overflow-wrap:anywhere}.resource-documents{list-style:none;padding:0}.resource-documents li{display:flex;align-items:center;gap:16px;padding:16px 0;border-bottom:1px solid var(--rs-border)}.resource-documents li>div{flex:1;min-width:0;overflow-wrap:anywhere}.resource-documents small{display:block;color:var(--rs-text-secondary);margin-top:6px}.resource-upload{margin-top:24px;padding-top:20px;border-top:1px solid var(--rs-border)}.resource-upload h3{margin:0}.file-drop{padding:20px;background:var(--rs-surface-subtle);border:1px dashed var(--rs-border-strong);border-radius:10px}.file-drop small{color:var(--rs-text-secondary)}.local-preview{display:grid;gap:8px;justify-items:center;background:var(--rs-surface-subtle);padding:12px;border-radius:10px}.local-preview img{max-height:140px;max-width:100%;object-fit:contain}.local-preview span{font-size:12px;color:var(--rs-text-secondary)}.file-categories{display:flex;flex-wrap:wrap;gap:16px}.identity-form .file-categories label{display:flex;align-items:center;gap:6px}.identity-form .file-categories input{width:16px;min-height:16px}@media(max-width:480px){.resource-gallery{grid-template-columns:1fr}}
</style>
