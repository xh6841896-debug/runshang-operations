<script setup lang="ts">
import AppIcon from '../AppIcon.vue';
/** 两个材料入口共用真实目录展示；目录标识由服务端返回，数量代表完整授权集合。 */
export interface DirectoryFolder {canDownload?:boolean;canTrash?:boolean;id:string;name:string;count:number;pending?:number;completed?:number;sizeBytes?:number}
defineProps<{items:DirectoryFolder[];mode:'grid'|'list';busy:boolean;downloadable?:boolean}>();
const emit=defineEmits<{open:[id:string];download:[id:string];context:[event:MouseEvent,item:DirectoryFolder]}>();
</script>
<template>
 <ul class="directory-folders" :class="`directory-${mode}`" aria-label="材料目录">
  <li v-for="item in items" :key="item.id" @contextmenu="emit('context',$event,item)">
   <button type="button" class="directory-folder-open" :disabled="busy" :aria-label="'打开'+item.name" @click="emit('open',item.id)">
    <AppIcon name="folder" :size="mode==='grid'?34:24" /><span class="directory-folder-copy"><strong>{{ item.name }}</strong><small>{{ item.count }} 项<span v-if="item.pending!==undefined"> · {{ item.pending }} 项待处理</span><span v-else-if="item.sizeBytes!==undefined"> · {{ (item.sizeBytes/1024**2).toFixed(1) }} MB</span></small></span>
   </button>
   <button v-if="downloadable && item.canDownload" type="button" class="identity-link directory-folder-download" :disabled="busy" :aria-label="'下载'+item.name" @click="emit('download',item.id)"><AppIcon name="download" :size="15" />下载</button>
  </li>
 </ul>
</template>
<style scoped>
/* 目录名允许换行，操作按钮不依赖悬停；同一语义样式适配深色、键盘和手机。 */
.directory-folders{list-style:none;padding:0;margin:0;display:grid;gap:14px}.directory-grid{grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}.directory-folders li{min-width:0;position:relative;border:1px solid var(--rs-border);border-radius:10px;background:var(--rs-surface);display:flex;align-items:center}.directory-folder-open{display:flex;align-items:center;gap:14px;padding:20px;border:0;background:transparent;color:var(--rs-text);min-width:0;flex:1;text-align:left;cursor:pointer}.directory-folder-open>.app-icon{color:var(--rs-primary);flex-shrink:0}.directory-folder-copy{display:grid;gap:9px;min-width:0}.directory-folder-copy strong{font-size:14px;line-height:1.7;overflow-wrap:anywhere;font-weight:550}.directory-folder-copy small{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);line-height:1.6}.directory-grid li{align-items:stretch;flex-direction:column}.directory-grid .directory-folder-open{align-items:flex-start;flex-direction:column;min-height:134px}.directory-folder-download{margin:0 18px 14px;display:flex;align-items:center;gap:6px;align-self:flex-end}.directory-list li{border-radius:6px}.directory-list .directory-folder-open{padding:17px 20px}.directory-list .directory-folder-download{margin:0 20px}.directory-folder-open:hover{background:var(--rs-surface-subtle)}.directory-folder-open:focus-visible{outline:2px solid var(--rs-primary);outline-offset:2px;border-radius:8px}@media(max-width:500px){.directory-grid{grid-template-columns:1fr}.directory-grid .directory-folder-open{flex-direction:row;min-height:0;padding:16px}.directory-grid li{flex-direction:row;align-items:center}.directory-folder-download,.directory-list .directory-folder-download{margin:0 14px 0 0}.directory-folder-open{gap:10px}}
</style>
