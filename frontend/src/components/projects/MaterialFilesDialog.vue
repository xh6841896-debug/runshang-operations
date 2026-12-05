<!-- 项目材料按附件收集，文件名和相对路径来自已授权的文件记录。 -->
<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from "vue";
import { dateLocale } from "../../locales";
import { ApiError, apiRequest, uploadFile } from "../../api/http";
import type { MaterialItem } from "../../api/materials";
import { formatFileSize, type FilePolicy, type UploadAction } from "../../files/upload";
import UploadQueue from "../files/UploadQueue.vue";
import AppIcon from "../AppIcon.vue";
import ArtIcon from "../art/ArtIcon.vue";
import { Icon } from "@iconify/vue";
import imageIcon from "@iconify-icons/ri/image-line";

const ArtVideoPlayer=defineAsyncComponent(()=>import("../art/ArtVideoPlayer.vue"));
const props=defineProps<{projectId:string;item:MaterialItem}>();
const emit=defineEmits<{close:[]}>();
interface Version {id:string;version:number;filename:string;sizeBytes:number;uploadedAt:string;uploadedBy:string;description:string;originalPath?:string;voided?:boolean}
interface Files {
  uploadEnabled:boolean;
  canUpload:boolean;
  material:{original_path?:string;revision:number};
  versions:Version[];
}

const root=`/projects/${props.projectId}/materials/${props.item.id}`;
const policy=ref<FilePolicy>(),data=ref<Files>(),error=ref(""),loading=ref(false),working=ref(false);
const video=ref<{url:string;name:string}>();
// 仅用已授权附件的原始相对路径组织目录；无路径的历史附件仍可在根目录查看。
const directory=ref<string[]>([]);
const listing=computed(()=>{
  const folders=new Set<string>(), files:Version[]=[];
  for(const file of data.value?.versions || []){
    const parts=(file.originalPath || file.filename).replaceAll('\\','/').split('/').filter(Boolean);
    parts.pop();
    if(!directory.value.every((part,index)=>parts[index]===part))continue;
    const child=parts[directory.value.length];
    if(child)folders.add(child);else files.push(file);
  }
  return {folders:[...folders].sort((a,b)=>a.localeCompare(b,'zh-CN')),files};
});
let uploaded=false;
async function readFiles(){data.value=await apiRequest<Files>(`${root}/files`);}
async function load(){
  if(loading.value||working.value)return;
  loading.value=true;error.value="";
  try{
    await readFiles();
    if(data.value?.canUpload&&data.value.uploadEnabled&&!policy.value)policy.value=await apiRequest<FilePolicy>("/resource-files/policy");
  }catch(cause){error.value=cause instanceof Error?cause.message:"文件记录读取失败，请重试。";}
  finally{loading.value=false;}
}

// 队列按顺序追加，每份文件单独经过服务端扫描与修订校验，保留失败项以便补传。
const upload:UploadAction=async(row,progress,signal)=>{
  const current=data.value;
  if(!current?.canUpload)throw new Error("当前材料不允许上传。");
  error.value="";
  const form=new FormData();
  form.append("file",row.file);
  form.append("revision",String(current.material.revision));
  form.append("originalPath",row.path);
  // 队列条目在重试时保留标识，服务端已入库时直接返回原文件版本。
  form.append("uploadRequestId",row.id);
  let result:string;
  try{result=await uploadFile<string>(`${root}/files`,form,progress,signal);}
  catch(cause){
    // 并发更新后先回读再让用户决定是否补传，避免自动重复提交。
    if(cause instanceof ApiError&&cause.status===409) {
      try{await readFiles();}catch{/* 保留首次上传的失败原因。 */}
    }
    throw cause;
  }
  current.material.revision++;
  uploaded=true;
  return result;
};
async function uploadBusy(value:boolean){
  working.value=value;
  // 逐份追加只更新修订号；整批结束后再刷新列表，避免按文件重复读取全量记录。
  if(!value&&uploaded){
    uploaded=false;loading.value=true;
    try{await readFiles();}
    catch{error.value="文件已保存，列表刷新失败，请重试读取。";}
    finally{loading.value=false;}
  }
}

const isVideo=(name:string)=>/\.(mp4|webm|mov)$/i.test(name);
const isImage=(name:string)=>/\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(name);
async function openFile(file:Version,play=false){
  if(working.value||loading.value)return;
  working.value=true;error.value="";
  try{
    // 每次打开先取得短期地址；页面不从原路径推导私有对象的位置。
    const result=await apiRequest<{url:string}>(`${root}/files/${file.id}/download`,{method:"POST"});
    if(play){video.value={url:result.url,name:file.filename};return;}
    const anchor=document.createElement("a");
    anchor.href=result.url;anchor.rel="noreferrer";anchor.referrerPolicy="no-referrer";anchor.click();
  }catch(cause){error.value=cause instanceof Error?cause.message:"文件暂时无法打开，请重试。";}
  finally{working.value=false;}
}
onMounted(load);
</script>

<template>
  <el-dialog :model-value="true" :title="$t('{0} · 文件',[item.name])" width="min(720px, calc(100vw - 24px))"
      :close-on-click-modal="false" :close-on-press-escape="!working" :show-close="!working" @close="emit('close')">
    <p v-if="loading" role="status">{{ $t("正在读取文件…") }}</p>
    <p v-if="error" role="alert" class="identity-error">{{ $t(error) }} <button type="button" class="identity-link" :disabled="loading||working" @click="load">{{ $t("重试读取") }}</button></p>
    <template v-if="data">
      <p v-if="data.material.original_path" class="materials-files-path">{{ $t("历史原路径：") }}{{ data.material.original_path }}</p>
      <template v-if="data.canUpload&&data.uploadEnabled">
        <p class="materials-files-hint">{{ $t("可一次上传多个文件或整个文件夹。文件保存后，材料自动标为已收集。") }}</p>
        <UploadQueue compact folders :policy="policy" :upload="upload" :blocked="loading" @busy="uploadBusy"><template #metadata /></UploadQueue>
      </template>
      <p v-else-if="!data.uploadEnabled" class="identity-muted">{{ $t("文件服务暂不可用。") }}</p>

      <section class="materials-files-saved" :aria-label="$t('已收集文件')">
        <h3>{{ $t("已收集文件") }} <span>{{ data.versions.length }}</span></h3>
        <p v-if="!data.versions.length" class="identity-muted">{{ $t("暂无文件。") }}</p>
        <nav v-if="directory.length" aria-label="材料目录"><button class="identity-link" @click="directory=[]">全部文件</button><template v-for="(name,i) in directory" :key="i"> / <button class="identity-link" @click="directory=directory.slice(0,i+1)">{{name}}</button></template></nav>
        <button v-for="name in listing.folders" :key="name" class="secondary-action" @click="directory.push(name)"><AppIcon name="folder" :size="16"/>{{name}}</button>
        <ul v-if="listing.files.length">
          <li v-for="file in listing.files" :key="file.id" class="materials-file">
            <span class="materials-file-icon"><Icon v-if="isImage(file.filename)" :icon="imageIcon" width="20" height="20" aria-hidden="true" /><ArtIcon v-else :name="isVideo(file.filename)?'play':'file'" :size="20" /></span>
            <div class="materials-file-info">
              <div class="materials-file-name"><strong>{{ file.filename }}</strong><span class="materials-file-version" :aria-label="$t('上传编号 {0}',[file.version])">V{{ file.version }}</span><span v-if="file.voided" class="materials-file-version">{{ $t("历史已作废") }}</span></div>
              <small>{{ formatFileSize(file.sizeBytes,dateLocale()) }} · {{ file.uploadedBy }} · <time :datetime="file.uploadedAt">{{ new Date(file.uploadedAt).toLocaleString(dateLocale()) }}</time></small>
              <small v-if="file.originalPath&&file.originalPath!==file.filename" class="materials-file-path">{{ file.originalPath }}</small>
              <small v-if="file.description">{{ file.description }}</small>
            </div>
            <div class="materials-file-actions">
              <button v-if="isVideo(file.filename)" type="button" class="identity-link" :disabled="working||!data.uploadEnabled" @click="openFile(file,true)">{{ $t("播放视频") }}</button>
              <button type="button" class="secondary-action" :disabled="working||!data.uploadEnabled" @click="openFile(file)"><AppIcon name="download" :size="16" />{{ $t("下载") }}</button>
            </div>
          </li>
        </ul>
      </section>
    </template>
    <el-dialog v-if="video" :model-value="true" :title="video.name" width="min(960px,calc(100vw - 32px))" append-to-body @close="video=undefined">
      <ArtVideoPlayer :key="video.url" :url="video.url" :name="video.name" />
    </el-dialog>
  </el-dialog>
</template>

<style scoped>
/* 文件身份、容量和可执行动作各占一栏，长路径在窄屏折行，上传编号只用作识别。 */
.materials-files-hint,.materials-files-path{margin:0 0 12px;color:var(--rs-text-secondary);line-height:1.55;overflow-wrap:anywhere}
.materials-files-saved{margin-top:20px}
.materials-files-saved h3{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:var(--rs-font-size-body)}
.materials-files-saved h3 span{color:var(--rs-text-secondary);font-weight:500}
.materials-files-saved ul{margin:0;padding:0;list-style:none;border-top:1px solid var(--rs-border)}
.materials-file{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:start;gap:12px;padding:12px 0;border-bottom:1px solid var(--rs-border)}
.materials-file-icon{display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:var(--rs-surface-subtle);color:var(--rs-primary)}
.materials-file-name,.materials-file-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.materials-file-name strong,.materials-file-info small{overflow-wrap:anywhere}
.materials-file-info small{display:block;margin-top:4px;color:var(--rs-text-secondary)}
.materials-file-version{padding:1px 6px;border:1px solid var(--rs-border);border-radius:5px;color:var(--rs-text-secondary);font-size:12px}
.materials-file-actions .secondary-action{display:flex;align-items:center;gap:5px}
@media(max-width:520px){.materials-file{grid-template-columns:auto minmax(0,1fr);gap:8px}.materials-file-actions{grid-column:2}}
</style>
