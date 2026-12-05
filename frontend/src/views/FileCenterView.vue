<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { apiRequest } from '../api/http';
import { fileDirectoryApi, fileEndpoint, type DirectoryFile, type DirectoryTrail, type FileDirectoryPage } from '../api/file-directory';
import { useAuthStore } from '../stores/auth';
import { useDefaultPageSize } from '../composables/useUserPreferences';
import DirectoryFolders, { type DirectoryFolder } from '../components/files/DirectoryFolders.vue';
import PaginationControl from '../components/PaginationControl.vue';
import PageState from '../components/PageState.vue';
import AppIcon from '../components/AppIcon.vue';
import ResourceFilesDialog from '../components/projects/ResourceFilesDialog.vue';
const ArtVideoPlayer=defineAsyncComponent(()=>import('../components/art/ArtVideoPlayer.vue'));
const video=ref<{url:string;name:string}>(),resourceFiles=ref<DirectoryFile>();
import { canPreviewDocument } from '../files/archive-documents';
import ArtContextMenu, { type ArtMenuItem } from '../components/art/ArtContextMenu.vue';
const PrivateDocumentPreview=defineAsyncComponent(()=>import('../components/files/PrivateDocumentPreview.vue'));
const HistoricalResourceLinkDialog=defineAsyncComponent(()=>import('../components/projects/HistoricalResourceLinkDialog.vue'));

/** 文件中心按授权虚拟目录浏览；路由保留位置，刷新、返回和从材料中心进入均可直接定位。 */
const route=useRoute(),router=useRouter(),auth=useAuthStore(),defaultSize=useDefaultPageSize();
const emit=defineEmits<{working:[value:boolean]}>();
const result=ref<FileDirectoryPage>(),search=ref(''),source=ref(''),error=ref(''),notice=ref(''),loading=ref(false),working=ref(false);
// 目录打包与实际传输分别提示；原生单文件下载交由浏览器下载列表管理。
const favorites=ref<{folder:string;label:string;canOpen?:boolean}[]>([]);
const favoriteBusy=ref(false);
onMounted(()=>{void loadFavorites();});
async function loadFavorites(){try{favorites.value=await fileDirectoryApi.favorites();}catch{notice.value='收藏暂时无法读取，可继续浏览文件。';}}
async function favorite(){favoriteBusy.value=true;try{await fileDirectoryApi.favorite(folder.value,favorites.value.some(item=>item.folder===folder.value));await loadFavorites();}catch(cause){error.value=cause instanceof Error?cause.message:'收藏未保存，请重试。';}finally{favoriteBusy.value=false;}}
async function removeFavorite(path:string){favoriteBusy.value=true;try{await fileDirectoryApi.favorite(path,true);await loadFavorites();}catch(cause){error.value=cause instanceof Error?cause.message:'收藏移除失败，请重试。';}finally{favoriteBusy.value=false;}}
const selected=ref<string[]>([]),mode=ref<'grid'|'list'>('grid'),linking=ref<DirectoryFile>();
type Action='TRASH'|'RESTORE'|'PURGE';
const confirming=ref<{action:Action;rows:DirectoryFile[];folder:string;search:string;source:string;label:string}>(),purgeConfirmed=ref(false);
const contextMenu=ref<InstanceType<typeof ArtContextMenu>>(),contextFile=ref<DirectoryFile>(),contextFolder=ref<DirectoryFolder>();
const preview=ref<{endpoint:string;name:string}>();
const folder=computed(()=>typeof route.query.folder==='string'?route.query.folder:'');
// 查询框是未提交输入，文件列表和批量操作统一以路由中的已应用筛选为准。
const applied=computed(()=>({
 search:typeof route.query.search==='string'?route.query.search:'',
 source:typeof route.query.source==='string'?route.query.source:'',
}));
const recycled=computed(()=>route.query.recycled==='true'),page=computed(()=>Math.max(0,Number(route.query.page)||0));
const size=computed(()=>[10,20,25,50,100].includes(Number(route.query.pageSize))?Number(route.query.pageSize):defaultSize.value);
const files=computed(()=>result.value?.folders?[]:result.value?.items as DirectoryFile[]||[]);
const folders=computed(()=>result.value?.folders?result.value.items as DirectoryFolder[]:[]);
const trail=computed<DirectoryTrail[]>(()=>result.value?.breadcrumbs||[{id:'',name:recycled.value?'文件回收站':'全部文件'}]);
const busy=computed(()=>loading.value||working.value),selectedRows=computed(()=>files.value.filter(row=>selected.value.includes(row.id)));
const selectable=computed(()=>files.value.filter(canSelect)),allSelected=computed(()=>!!selectable.value.length&&selected.value.length===selectable.value.length);
const canClear=computed(()=>auth.can('project:file:purge')||auth.can('resource:file:purge'));
// 快捷菜单与显式按钮共用同一动作；手机与键盘用户无需依赖右键。
const contextItems=computed<ArtMenuItem[]>(()=>{
 if(contextFolder.value)return [{key:'open',label:'打开目录',icon:'folder'},{key:'download',label:'下载目录',icon:'download',disabled:!contextFolder.value.canDownload},{key:'trash',label:'删除目录内文件',separator:true,disabled:!contextFolder.value.canTrash}];
 const row=contextFile.value;if(!row)return [];
 const rows=selectedRows.value.some(item=>item.id===row.id)?selectedRows.value:[row];
 return recycled.value?[{key:'restore',label:rows.length>1?'恢复所选文件':'恢复文件',disabled:!rows.every(item=>item.canRestore)},{key:'purge',label:rows.length>1?'永久删除所选文件':'永久删除',separator:true,disabled:!rows.every(item=>item.canPurge)}]:[
  {key:'preview',label:'预览',disabled:!row.canDownload||!canPreviewDocument(row.filename)},{key:'download',label:'下载',icon:'download',disabled:!row.canDownload},
  {key:'manage',label:'查看源文件',icon:'file'},{key:'trash',label:rows.length>1?`删除所选文件（${rows.length}）`:'删除',separator:true,disabled:!rows.every(item=>item.canTrash)}];
});
let request=0;
async function load(){
 const current=++request;loading.value=true;error.value='';selected.value=[];result.value=undefined;
 try{const next=await fileDirectoryApi.list({folder:folder.value,...applied.value,page:page.value,pageSize:size.value,recycled:recycled.value});if(current===request)result.value=next;}
 catch(cause){if(current===request)error.value=cause instanceof Error?cause.message:'文件目录读取失败，请重试。';}
 finally{if(current===request)loading.value=false;}
}
function navigate(path=folder.value,nextPage=0,nextSize=size.value,trash=recycled.value,filters=applied.value){
 if(working.value)return;
 const query={...(path?{folder:path}:{}),view:'files',...(filters.search?{search:filters.search}:{}),...(filters.source?{source:filters.source}:{}),...(nextPage?{page:String(nextPage)}:{}),...(nextSize!==defaultSize.value?{pageSize:String(nextSize)}:{}),...(trash?{recycled:'true'}:{})};
 if(JSON.stringify(route.query)===JSON.stringify(query))void load();else void router.push({path:'/materials',query});
}
function applySearch(path=folder.value){navigate(path,0,size.value,recycled.value,{search:search.value,source:source.value});}
function openFolder(path:string){notice.value='';navigate(path);}
function toggle(row:DirectoryFile){selected.value=selected.value.includes(row.id)?selected.value.filter(id=>id!==row.id):[...selected.value,row.id];}
function selectAll(){selected.value=allSelected.value?[]:selectable.value.map(row=>row.id);}
function canSelect(row:DirectoryFile){return recycled.value?!!(row.canRestore||row.canPurge):!!(row.canTrash||row.canDownload&&row.canExport);}
function ask(action:Action,rows:DirectoryFile[]=selectedRows.value,directory?:DirectoryFolder){purgeConfirmed.value=false;confirming.value={action,rows:[...rows],folder:directory?.id||folder.value,...applied.value,label:directory?`“${directory.name}”内的 ${directory.count} 个文件`:rows.length===1?`“${rows[0]!.filename}”`:rows.length?`所选 ${rows.length} 个文件`:'当前筛选范围内有权永久删除的全部文件'};}
async function performBatch(){
 const value=confirming.value;if(!value||busy.value||value.action==='PURGE'&&!purgeConfirmed.value)return;
 working.value=true;error.value='';
 try{
  const result=await fileDirectoryApi.batch({action:value.action,folder:value.folder,source:value.source,search:value.search,items:value.rows.map(row=>({id:row.id,revision:row.recycleRevision})),confirmed:true});
  confirming.value=undefined;notice.value=`已${value.action==='TRASH'?'移入回收站':value.action==='RESTORE'?'恢复':'永久清空'} ${result.changed} 个文件。${result.retainedShared?'其他位置仍引用的原件已保留。':''}${result.cleanupPending?'列表已清空，部分私有对象的空间释放暂未完成。':''}`;
  working.value=false;if(!recycled.value&&value.action==='TRASH'&&folder.value)navigate('');else await load();
 }catch(cause){error.value=cause instanceof Error?cause.message:'文件操作失败，请刷新后重试。';}finally{working.value=false;}
}
function fileContext(event:MouseEvent,row:DirectoryFile){if(busy.value)return;contextFile.value=row;contextFolder.value=undefined;void contextMenu.value?.show(event);}
function folderContext(event:MouseEvent,row:DirectoryFolder){if(busy.value)return;contextFolder.value=row;contextFile.value=undefined;void contextMenu.value?.show(event);}
function contextAction(key:string){
 if(contextFolder.value){const item=contextFolder.value;if(key==='open')openFolder(item.id);else if(key==='download')void downloadGroup(item.id);else if(key==='trash')ask('TRASH',[],item);return;}
 const row=contextFile.value;if(!row)return;
 const rows=selectedRows.value.some(item=>item.id===row.id)?selectedRows.value:[row];
 if(key==='preview')previewFile(row);else if(key==='download')void download(row);else if(key==='manage')manage(row);else if(key==='trash')ask('TRASH',rows);else if(key==='restore')ask('RESTORE',rows);else if(key==='purge')ask('PURGE',rows);
}
function previewFile(row:DirectoryFile){if(row.canDownload&&canPreviewDocument(row.filename))preview.value={endpoint:fileEndpoint(row).replace(/\/download$/,'/content'),name:row.filename};}
async function download(row:DirectoryFile,play=false){if(busy.value)return;working.value=true;error.value='';try{const value=await apiRequest<{url:string}>(fileEndpoint(row),{method:'POST'});if(play){video.value={url:value.url,name:row.filename};return;}const link=document.createElement('a');link.href=value.url;link.rel='noreferrer';link.referrerPolicy='no-referrer';link.click();}catch(cause){error.value=cause instanceof Error?cause.message:'下载失败，请重试。';}finally{working.value=false;}}
async function downloadGroup(path=folder.value,ids:string[]=[]){
 if(busy.value)return;working.value=true;error.value='';
 try{await fileDirectoryApi.archive(path,ids,applied.value.source,{}, {search:applied.value.search});}
 catch(cause){if(!(cause instanceof DOMException&&cause.name==='AbortError'))error.value=cause instanceof Error?cause.message:'文件包下载失败，请重试。';}
 finally{working.value=false;}
}

async function recycle(row:DirectoryFile,restore=false){if(busy.value)return;working.value=true;error.value='';try{await fileDirectoryApi.recycle(row,restore);confirming.value=undefined;notice.value=restore?'文件已恢复。':'文件已移入回收站，可随时恢复。';working.value=false;if(!restore&&folder.value)navigate('');else await load();}catch(cause){error.value=cause instanceof Error?cause.message:'文件状态更新失败，请刷新后重试。';}finally{working.value=false;}}
function manage(row:DirectoryFile){if(row.source==='RESOURCE')resourceFiles.value=row;else void router.push({path:'/projects/'+row.projectId,query:{tab:'materials',focus:row.materialId}});}
watch(()=>route.fullPath,()=>{if(route.path==='/materials'&&route.query.view!=='files')return;search.value=applied.value.search;source.value=applied.value.source;confirming.value=undefined;void load();},{immediate:true});
watch(working,value=>emit('working',value));
defineExpose({load});
onBeforeUnmount(()=>{request++;});
</script>
<template>
 <div class="file-directory">
  <nav v-if="favorites.length&&!recycled" class="identity-actions" aria-label="常用目录"><strong>收藏目录</strong><span v-for="item in favorites" :key="item.folder"><button class="identity-link" :disabled="busy||item.canOpen===false" @click="openFolder(item.folder)">{{ item.label }}</button> <button type="button" class="identity-link" :disabled="favoriteBusy" :aria-label="'移除收藏'+item.label" @click="removeFavorite(item.folder)">移除</button></span></nav>
  <section class="content-panel directory-panel">
   <div class="directory-toolbar"><nav aria-label="文件位置"><button v-for="(item,index) in trail" :key="item.id" :disabled="busy||index===trail.length-1" @click="openFolder(item.id)">{{ item.name }}<span v-if="index<trail.length-1" aria-hidden="true"> / </span></button></nav><div class="directory-actions"><button v-if="folder&&!recycled" class="secondary-action" :disabled="busy||favoriteBusy" @click="favorite">{{ favorites.some(item=>item.folder===folder)?'取消收藏':'收藏本目录' }}</button><button :aria-pressed="mode==='grid'" :disabled="busy" class="secondary-action" @click="mode='grid'">缩略图</button><button :aria-pressed="mode==='list'" :disabled="busy" class="secondary-action" @click="mode='list'">列表</button><button class="identity-link" :disabled="busy" @click="load">刷新</button></div></div>
   <form class="directory-search" @submit.prevent="applySearch()"><label><span class="sr-only">搜索文件</span><input v-model="search" type="search" maxlength="100" placeholder="搜索文件、项目、活动或分类" :disabled="busy" /></label><label><span class="sr-only">文件来源</span><ArtSelect v-model="source" :disabled="busy" @change="applySearch('')"><option value="">全部来源</option><option v-if="auth.can('project:read')" value="PROJECT">项目材料</option><option v-if="auth.can('resource:read')" value="RESOURCE">共享资源</option></ArtSelect></label><button class="primary-action" :disabled="busy">搜索</button><button v-if="search" type="button" class="secondary-action" :disabled="busy" @click="search='';applySearch()">清空</button></form>
   <div class="directory-toolbar"><span class="identity-muted">共 {{ result?.total||0 }} {{ result?.folders?'个目录':'个文件' }}<span v-if="recycled"> · 普通删除后可恢复，永久清空后不可恢复</span></span><div class="directory-actions"><!-- 网格隐藏表头，全选放在始终可见的工具栏，避免用户找不到批量操作。 --><label v-if="files.length"><input type="checkbox" aria-label="选择本页全部文件" :checked="allSelected" :disabled="busy||!selectable.length" @change="selectAll" />全选本页</label><button v-if="selectedRows.length&&!recycled&&selectedRows.every(row=>row.canDownload&&row.canExport)" class="secondary-action" :disabled="busy" @click="downloadGroup(folder,selected)">下载所选（{{ selected.length }}）</button><button v-if="folder&&!recycled" class="secondary-action" :disabled="busy" @click="downloadGroup()">下载本目录</button><button v-if="selectedRows.length&&!recycled&&selectedRows.every(row=>row.canTrash)" class="secondary-action" :disabled="busy" @click="ask('TRASH')">批量删除（{{ selectedRows.length }}）</button><button v-if="selectedRows.length&&recycled&&selectedRows.every(row=>row.canRestore)" class="secondary-action" :disabled="busy" @click="ask('RESTORE')">恢复所选</button><button v-if="selectedRows.length&&recycled&&selectedRows.every(row=>row.canPurge)" class="secondary-action" :disabled="busy" @click="ask('PURGE')">永久删除所选</button><button v-if="recycled&&canClear&&(result?.total||0)>0" class="secondary-action" :disabled="busy" @click="ask('PURGE',[])">清空文件回收站</button></div></div>
   <p v-if="notice" class="identity-muted" role="status">{{ notice }}</p><p v-if="error" role="alert" class="identity-error">{{ error }} <button :disabled="busy" class="identity-link" @click="load">重试</button></p>
   <PageState v-if="loading" kind="loading" title="正在读取文件目录" />
   <template v-else-if="result">
    <DirectoryFolders v-if="result.folders&&folders.length" :items="folders" :mode="mode" :busy="busy" downloadable @open="openFolder" @download="downloadGroup($event)" @context="folderContext" />
    <div v-else-if="files.length" class="identity-table-scroll"><table class="identity-table directory-files" :class="{'directory-file-grid':mode==='grid'&&!recycled}" aria-label="归档文件"><thead><tr><th>选择</th><th>文件名称</th><th>所属项目或资源</th><th>大小</th><th>操作</th></tr></thead><tbody><tr v-for="row in files" :key="row.id" @dblclick="!recycled&&previewFile(row)" @contextmenu="fileContext($event,row)"><td><input type="checkbox" :aria-label="'选择'+row.filename" :checked="selected.includes(row.id)" :disabled="busy||!canSelect(row)" @change="toggle(row)" /></td><td><AppIcon name="file" :size="mode==='grid'?30:18" /><button v-if="!recycled&&row.canDownload&&canPreviewDocument(row.filename)" class="identity-link file-name" :disabled="busy" @click="previewFile(row)">{{ row.filename }}</button><strong v-else class="file-name">{{ row.filename }}</strong></td><td>{{ row.ownerName }}</td><td>{{ (row.sizeBytes/1024**2).toFixed(2) }} MB</td><td><div class="identity-row-actions"><template v-if="!recycled"><button v-if="row.canDownload&&canPreviewDocument(row.filename)" class="identity-link" :disabled="busy" @click="previewFile(row)">预览</button><button v-if="row.canDownload" class="identity-link" :disabled="busy" @click="download(row)">下载</button><button v-if="row.canDownload&&row.contentType.startsWith('video/')" class="identity-link" :disabled="busy" @click="download(row,true)">播放视频</button><button class="identity-link" :disabled="busy" @click="manage(row)">管理源文件</button><button v-if="row.historical&&auth.can('resource:manage')&&auth.can('resource:read')" class="identity-link" :disabled="busy" @click="linking=row">关联讲师</button><button v-if="row.canTrash" class="identity-link" :disabled="busy" @click="ask('TRASH',[row])">删除</button></template><template v-else><button v-if="row.canRestore" class="identity-link" :disabled="busy" @click="recycle(row,true)">恢复文件</button><button v-if="row.canPurge" class="identity-link" :disabled="busy" @click="ask('PURGE',[row])">永久删除</button></template></div></td></tr></tbody></table></div>
    <PageState v-else kind="empty" :title="applied.search?'没有符合条件的文件或目录':recycled?'文件回收站为空':'此目录暂无文件'" />
    <PaginationControl :page="page" :page-size="size" :total="result.total" :busy="busy" @change="(next,count)=>navigate(folder,next,count)" />
   </template>
  </section>
  <ArtContextMenu ref="contextMenu" :items="contextItems" label="文件快捷操作" @select="contextAction" />
  <ElDialog :model-value="!!confirming" :title="confirming?.action==='PURGE'?'永久清空文件':confirming?.action==='RESTORE'?'恢复文件':'删除文件'" width="min(500px,calc(100vw - 24px))" :close-on-click-modal="false" :close-on-press-escape="!working" :show-close="!working" @close="!working&&(confirming=undefined)">
   <p>{{ confirming?.action==='PURGE'?'永久清空':confirming?.action==='RESTORE'?'恢复':'移入回收站' }}{{ confirming?.label }}？</p>
   <p class="identity-muted">{{ confirming?.action==='PURGE'?'清空后不能恢复。审计记录保留；其他位置仍在使用的同一份原件不会误删。':'移入回收站的文件可恢复；不会删除所属项目或活动。' }}</p>
   <label v-if="confirming?.action==='PURGE'"><input v-model="purgeConfirmed" type="checkbox" :disabled="working" />我确认永久清空后不能恢复</label>
   <p v-if="error" role="alert" class="identity-error">{{ error }}</p>
   <template #footer><button class="secondary-action" :disabled="working" @click="confirming=undefined">取消</button><button class="primary-action" :disabled="working||confirming?.action==='PURGE'&&!purgeConfirmed" @click="performBatch">{{ working?'处理中…':confirming?.action==='PURGE'?'永久清空':confirming?.action==='RESTORE'?'确认恢复':'移入回收站' }}</button></template>
  </ElDialog>
  <ResourceFilesDialog v-if="resourceFiles?.resourceId" :resource-id="resourceFiles.resourceId" :resource-kind="resourceFiles.resourceKind||undefined" :can-edit="auth.can('resource:manage')" @close="resourceFiles=undefined" @updated="load" />
  <ElDialog v-if="video" :model-value="true" :title="video.name" width="min(960px,calc(100vw - 24px))" @close="video=undefined"><ArtVideoPlayer :url="video.url" :name="video.name" /></ElDialog>
  <PrivateDocumentPreview v-if="preview" :key="preview.endpoint" :endpoint="preview.endpoint" :name="preview.name" @close="preview=undefined" />
  <HistoricalResourceLinkDialog v-if="linking?.projectId&&linking.materialId" :project-id="linking.projectId" :material-id="linking.materialId" :filename="linking.filename" @close="linking=undefined" @saved="linking=undefined;load()" />
 </div>
</template>
<style scoped>
/* 文件列表与目录卡片使用同一服务端分页，窄屏操作换行而不隐藏下载或删除。 */
.directory-panel{padding:22px}.directory-toolbar{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:18px;flex-wrap:wrap}.directory-toolbar nav{display:flex;flex-wrap:wrap;gap:4px;min-width:0}.directory-toolbar nav button{border:0;background:transparent;color:var(--rs-primary);padding:4px 2px;cursor:pointer;overflow-wrap:anywhere;text-align:left}.directory-toolbar nav button:disabled{color:var(--rs-text);cursor:default}.directory-toolbar nav span{padding:0 8px;color:var(--rs-text-secondary)}.directory-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.directory-actions [aria-pressed=true]{border-color:var(--rs-primary);color:var(--rs-primary);background:var(--rs-primary-soft)}.directory-search{display:flex;align-items:center;gap:10px;margin:22px 0;flex-wrap:wrap}.directory-search>label:first-child{flex:1;min-width:180px}.directory-search>label:nth-child(2){width:150px}.directory-search input[type=search]{width:100%;padding:10px 12px;border:1px solid var(--rs-border);border-radius:7px;background:var(--rs-surface);color:var(--rs-text)}.directory-files td{vertical-align:middle}.file-name{overflow-wrap:anywhere;white-space:normal;line-height:1.7;text-align:left}.directory-files td:nth-child(2)>.app-icon{margin-right:10px;vertical-align:middle;color:var(--rs-primary)}.directory-file-grid{display:block;min-width:0!important}.directory-file-grid thead{display:none}.directory-file-grid tbody{display:grid;grid-template-columns:repeat(auto-fill,minmax(245px,1fr));gap:14px}.directory-file-grid tr{display:flex;flex-wrap:wrap;align-items:center;border:1px solid var(--rs-border);border-radius:10px;position:relative;padding:18px;gap:12px;min-width:0}.directory-file-grid td{display:block;border:0;padding:0!important;min-width:0}.directory-file-grid td:first-child{position:absolute;right:14px;top:14px}.directory-file-grid td:nth-child(2){width:100%;display:grid;gap:14px;padding-right:22px!important;min-height:82px}.directory-file-grid td:nth-child(3){flex:1;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.directory-file-grid td:nth-child(4){font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.directory-file-grid td:last-child{width:100%;margin-top:6px}.sr-only{position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}@media(max-width:600px){.directory-panel{padding:16px}.directory-file-grid tbody{grid-template-columns:1fr}.directory-toolbar{align-items:flex-start}.directory-search>label:nth-child(2){width:130px}.page-heading{align-items:stretch;flex-direction:column;gap:16px}.page-heading>div{width:100%;min-width:0}.page-heading h1{white-space:nowrap}.page-heading .identity-muted{line-height:1.8}}
</style>
