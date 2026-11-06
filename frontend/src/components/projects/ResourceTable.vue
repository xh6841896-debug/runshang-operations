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
 {id:'name',label:props.kind==='LECTURER'?'讲师 / 机构':'名称 / 分类',minWidth:210},
 ...(props.kind==='LECTURER'?[{id:'expertise',label:'擅长领域',minWidth:180}]:[]),
 {id:'region',label:'地区',minWidth:130},{id:'contact',label:'联系人 / 电话',minWidth:180},{id:'status',label:'状态',minWidth:80}
]);
const status:Record<string,string>={ACTIVE:'启用',DISABLED:'停用',REVIEW:'待复核',MERGED:'已合并'};
</script>
<template>
 <ArtBusinessTable :rows="rows" :columns="columns" label="共享资源列表" density="compact">
  <template #default="{row,column}">
   <div v-if="column.id==='name'" class="resource-name"><span v-if="kind==='LECTURER'" class="resource-avatar"><PrivateResourceImage v-if="row.coverId" :root="`/resources/${row.id}/files`" :file-id="row.coverId" :alt="row.name" /><span v-else aria-hidden="true">{{row.name.slice(0,1)}}</span></span><div><button type="button" class="identity-link" @click.stop="emit('open',row,$event)">{{row.name}}</button><small>{{kind==='LECTURER'?(row.profile.organization||resourceCategory(row)):resourceCategory(row)}}</small></div></div>
   <div v-else-if="column.id==='contact'" class="resource-contact"><span>{{row.profile.contact||'—'}}</span><a v-if="row.profile.phone" :href="`tel:${row.profile.phone}`" @click.stop>{{row.profile.phone}}</a><small v-else>—</small></div><span v-else-if="column.id==='status'">{{status[row.status]||row.status}}</span><span v-else-if="column.id==='region'">{{row.region||'—'}}</span><span v-else>{{row.profile[column.id as 'expertise'|'organization'|'contact'|'phone']||'—'}}</span>
  </template>
 </ArtBusinessTable>
</template>
<style scoped>
/* 机构与电话并入对应主列，常用桌面宽度即可看到完整字段；手机只在表格内部横向滚动。 */
.resource-name>div{flex:1;min-width:0}.resource-name small,.resource-contact small{display:block;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);overflow-wrap:anywhere}.resource-contact{display:grid;gap:2px}.resource-contact a{color:var(--rs-primary)}
.resource-name{display:flex;gap:10px;align-items:center;min-width:0}.resource-avatar{display:grid;place-items:center;width:38px;height:46px;flex:none;background:var(--rs-surface-subtle);color:var(--rs-text-secondary);border-radius:4px}.resource-avatar :deep(.private-image){width:38px;height:46px;aspect-ratio:auto}.resource-name button{text-align:left;white-space:normal;overflow-wrap:anywhere;font:inherit}.resource-name :deep(img){width:38px;height:46px;object-fit:cover;border-radius:4px}
</style>
