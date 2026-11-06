<script setup lang="ts">
import { computed } from 'vue';
import type { Resource, ResourceKind } from '../../api/resources';
import { resourceCategory } from '../../api/resources';
import ArtBusinessTable from '../art/ArtBusinessTable.vue';
import PrivateResourceImage from './PrivateResourceImage.vue';
/** 资源列表显示当前授权页；图片按需读取私有入口，电话范围与原详情一致。 */
const props=defineProps<{rows:Resource[];kind:ResourceKind}>();
const emit=defineEmits<{open:[row:Resource,event:Event]}>();
const columns=computed(()=>[
 {id:'name',label:props.kind==='LECTURER'?'讲师 / 机构':'名称',minWidth:240,fixed:true},
 {id:'category',label:'分类',minWidth:120},
 ...(props.kind==='LECTURER'?[{id:'expertise',label:'擅长领域',minWidth:220},{id:'organization',label:'所属机构',minWidth:180}]:[]),
 {id:'region',label:'地区',minWidth:170},{id:'contact',label:'联系人',minWidth:140},{id:'phone',label:'联系人电话',minWidth:160},{id:'status',label:'状态',minWidth:100}
]);
const status:Record<string,string>={ACTIVE:'启用',DISABLED:'停用',REVIEW:'待复核',MERGED:'已合并'};
</script>
<template>
 <ArtBusinessTable :rows="rows" :columns="columns" label="共享资源列表" density="compact">
  <template #default="{row,column}">
   <div v-if="column.id==='name'" class="resource-name"><span v-if="kind==='LECTURER'" class="resource-avatar"><PrivateResourceImage v-if="row.coverId" :root="`/resources/${row.id}/files`" :file-id="row.coverId" :alt="row.name" /><span v-else aria-hidden="true">{{row.name.slice(0,1)}}</span></span><button type="button" class="identity-link" @click.stop="emit('open',row,$event)">{{row.name}}</button></div>
   <span v-else-if="column.id==='category'">{{resourceCategory(row)}}</span><span v-else-if="column.id==='status'">{{status[row.status]||row.status}}</span><span v-else-if="column.id==='region'">{{row.region||'—'}}</span><span v-else>{{row.profile[column.id as 'expertise'|'organization'|'contact'|'phone']||'—'}}</span>
  </template>
 </ArtBusinessTable>
</template>
<style scoped>
/* 小头像仅辅助辨识；正文可换行，表格滚动保持页面宽度，避免大量卡片拉长页面。 */
.resource-name{display:flex;gap:10px;align-items:center;min-width:0}.resource-avatar{display:grid;place-items:center;width:38px;height:46px;flex:none;background:var(--rs-surface-subtle);color:var(--rs-text-secondary);border-radius:4px}.resource-avatar :deep(.private-image){width:38px;height:46px;aspect-ratio:auto}.resource-name button{text-align:left;white-space:normal;overflow-wrap:anywhere;font:inherit}.resource-name :deep(img){width:38px;height:46px;object-fit:cover;border-radius:4px}.resource-name>:first-child:not(button){width:38px;flex:none}
</style>
