<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { apiRequest, ApiError } from '../api/http';
import { useAuthStore } from '../stores/auth';
import { dateLocale } from '../locales';
import { useTablePreferences } from '../composables/useTablePreferences';
import { useDefaultPageSize } from '../composables/useUserPreferences';
import ArtBusinessTable from '../components/art/ArtBusinessTable.vue';
import ArtSearchForm from '../components/art/ArtSearchForm.vue';
import ArtContextMenu from '../components/art/ArtContextMenu.vue';
import TableDisplayMenu from '../components/workspace/TableDisplayMenu.vue';
import PageState from '../components/PageState.vue';
import PaginationControl from '../components/PaginationControl.vue';
import ResourceFilesDialog from '../components/projects/ResourceFilesDialog.vue';
import { canPreviewDocument } from "../files/archive-documents";
const HistoricalResourceLinkDialog=defineAsyncComponent(()=>import('../components/projects/HistoricalResourceLinkDialog.vue'));
const linking=ref<FileEntry>();
const PrivateDocumentPreview=defineAsyncComponent(()=>import("../components/files/PrivateDocumentPreview.vue"));
const preview=ref<{endpoint:string;name:string}>();
const ArtVideoPlayer=defineAsyncComponent(()=>import('../components/art/ArtVideoPlayer.vue'));

/** 文件目录只接收服务端授权元数据；每次下载重新申请短时地址，不缓存签名或对象存储路径。 */
interface FileEntry{historical:boolean;id:string;filename:string;source:'PROJECT'|'RESOURCE';contentType:string;sizeBytes:number;uploadedAt:string;uploadedBy:string;ownerName:string;projectId:string|null;materialId:string|null;resourceId:string|null;resourceKind:string|null}
const auth=useAuthStore(),router=useRouter(),rows=ref<FileEntry[]>([]),total=ref(0),page=ref(0),size=useDefaultPageSize();
const search=ref(''),source=ref(''),busy=ref(false),error=ref(''),loadFailed=ref(false),downloading=ref(''),contextRow=ref<FileEntry>(),menu=ref<InstanceType<typeof ArtContextMenu>>();
const resourceFiles=ref<FileEntry>(),video=ref<{url:string;name:string}>();
const preferences=useTablePreferences('file-center',[{id:'filename',label:'文件名称',required:true},{id:'source',label:'来源'},{id:'ownerName',label:'所属项目或资源'},{id:'sizeBytes',label:'文件大小'},{id:'uploadedBy',label:'上传人'},{id:'uploadedAt',label:'上传时间'}]);
const columns=computed(()=>preferences.visible.value.map(column=>({...column,minWidth:['filename','ownerName'].includes(column.id)?260:150,fixed:column.id==='filename'})));
let request=0;
async function load(){const current=++request;busy.value=true;error.value='';loadFailed.value=false;rows.value=[];try{const result=await apiRequest<{items:FileEntry[];total:number}>('/files?'+new URLSearchParams({search:search.value,source:source.value,page:String(page.value),pageSize:String(size.value)}));if(current===request){rows.value=result.items;total.value=result.total;}}catch(cause){if(current===request){loadFailed.value=true;error.value=cause instanceof Error?cause.message:'文件目录读取失败，请重试。';}}finally{if(current===request)busy.value=false;}}
function endpoint(row:FileEntry){return row.source==='PROJECT'?`/projects/${row.projectId}/materials/${row.materialId}/files/${row.id}/download`:`/resources/${row.resourceId}/files/${row.id}/download`;}
async function download(row:FileEntry,play=false){if(downloading.value)return;downloading.value=row.id;error.value='';try{const result=await apiRequest<{url:string}>(endpoint(row),{method:'POST'});if(play){video.value={url:result.url,name:row.filename};return;}const link=document.createElement('a');link.href=result.url;link.rel='noreferrer';link.referrerPolicy='no-referrer';link.click();}catch(cause){error.value=cause instanceof ApiError?cause.message:'文件读取失败，请重试。';}finally{downloading.value='';}}
// 内容读取始终重新验证所属项目或共享资源，文件目录本身不授予额外访问权。
function previewFile(row:FileEntry){preview.value={endpoint:endpoint(row).replace(/\/download$/,'/content'),name:row.filename};}
function manage(row:FileEntry){if(row.source==='RESOURCE')resourceFiles.value=row;else void router.push({path:'/projects/'+row.projectId,query:{tab:'materials',focus:row.materialId}});}
function context(row:FileEntry,event:MouseEvent){contextRow.value=row;menu.value?.show(event);}
function action(key:string){const row=contextRow.value;if(!row)return;if(key==='manage')manage(row);else if(key==='preview')previewFile(row);else if(key==='share')linking.value=row;else void download(row,key==='play');}
const contextItems=computed(()=>[...(contextRow.value&&canPreviewDocument(contextRow.value.filename)?[{key:'preview',label:'预览',icon:'file'}]:[]),{key:'download',label:'下载文件',icon:'download',disabled:!!downloading.value},...(contextRow.value?.contentType.startsWith('video/')?[{key:'play',label:'播放视频',icon:'play',disabled:!!downloading.value}]:[]),...(contextRow.value?.historical&&auth.can('resource:read')&&auth.can('resource:manage')?[{key:'share',label:'关联讲师',icon:'user'}]:[]),{key:'manage',label:'管理源文件',icon:'folder',separator:true}]);
function display(row:FileEntry,column:string){if(column==='sizeBytes')return (row.sizeBytes/1024/1024).toFixed(2)+' MB';if(column==='uploadedAt')return new Date(row.uploadedAt).toLocaleString(dateLocale(),{hour12:false});return String(row[column as keyof FileEntry]??'—');}
onMounted(load);onUnmounted(()=>{request++;});
</script>
<template>
 <div class="page-wrap"><header class="page-heading"><h1>{{$t('文件中心')}}</h1><button class="secondary-action" :disabled="busy" @click="load">{{$t('刷新')}}</button></header>
  <ArtSearchForm @search="page=0;load()" @reset="search='';source='';page=0;load()"><label>{{$t('关键词')}}<span class="art-input-group"><input v-model="search" :placeholder="$t('文件名称或所属项目、资源')" maxlength="100" /></span></label><label>{{$t('文件来源')}}<ArtSelect v-model="source"><option value="">{{$t('全部来源')}}</option><option v-if="auth.can('project:read')" value="PROJECT">{{$t('项目材料')}}</option><option v-if="auth.can('resource:read')" value="RESOURCE">{{$t('共享资源')}}</option></ArtSelect></label></ArtSearchForm>
  <p class="identity-muted">{{$t('上传、版本和定稿请进入管理源文件，目录只显示本人有权访问的文件。')}}</p>
  <p v-if="error" role="alert" class="identity-error">{{$t(error)}} <button class="identity-link" @click="load">{{$t('重试')}}</button></p>
  <PageState v-if="busy" kind="loading" :title="$t('正在读取文件目录')" />
  <section v-else-if="!loadFailed" class="content-panel"><header class="business-table-tools"><span>{{$t('共 ')}}{{total}}{{$t(' 个文件')}}</span><TableDisplayMenu :preferences="preferences" /></header>
   <ArtBusinessTable :rows="rows" :columns="columns" :label="$t('文件目录')" :density="preferences.value.density" :stripe="preferences.value.stripe" :border="preferences.value.border" @context="context"><template #default="{row,column}"><span v-if="column.id==='source'">{{$t(row.source==='PROJECT'?'项目材料':'共享资源')}}</span><span v-else>{{display(row,column.id)}}</span></template><template #actions="{row}"><div class="identity-row-actions"><button v-if="canPreviewDocument(row.filename)" class="identity-link" @click="previewFile(row)">{{$t('预览')}}</button><button class="identity-link" :disabled="!!downloading" @click="download(row)">{{$t(downloading===row.id?'读取中…':'下载')}}</button><button v-if="row.historical&&auth.can('resource:read')&&auth.can('resource:manage')" class="identity-link" @click="linking=row">{{$t('关联讲师')}}</button><button class="identity-link" @click="manage(row)">{{$t('管理源文件')}}</button></div></template></ArtBusinessTable>
   <PaginationControl :page="page" :page-size="size" :total="total" :busy="busy" @change="(next,count)=>{page=next;size=count;load()}" />
  </section>
  <ArtContextMenu ref="menu" :items="contextItems" :label="$t('文件快捷操作')" @select="action" />
  <ResourceFilesDialog v-if="resourceFiles?.resourceId" :resource-id="resourceFiles.resourceId" :resource-kind="resourceFiles.resourceKind||undefined" :can-edit="auth.can('resource:manage')" @close="resourceFiles=undefined" @updated="load" />
  <HistoricalResourceLinkDialog v-if="linking?.projectId&&linking.materialId" :project-id="linking.projectId" :material-id="linking.materialId" :filename="linking.filename" @close="linking=undefined" @saved="linking=undefined;load()" />
  <PrivateDocumentPreview v-if="preview" :key="preview.endpoint" :endpoint="preview.endpoint" :name="preview.name" @close="preview=undefined" />
  <ElDialog v-if="video" :model-value="true" :title="video.name" width="min(960px,calc(100vw - 32px))" @close="video=undefined"><ArtVideoPlayer :url="video.url" :name="video.name" /></ElDialog>
 </div>
</template>
