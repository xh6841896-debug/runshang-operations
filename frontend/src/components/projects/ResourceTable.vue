<script setup lang="ts">
import { computed } from 'vue';
import type { Resource, ResourceKind } from '../../api/resources';
import { resourceCategory } from '../../api/resources';
import ArtBusinessTable from '../art/ArtBusinessTable.vue';
import LecturerAvatar from './LecturerAvatar.vue';
/** 资源列表显示当前授权页；图片按需读取私有入口，电话范围与原详情一致。 */
const props=defineProps<{rows:Resource[];kind:ResourceKind}>();
const emit=defineEmits<{open:[row:Resource,event:Event]}>();
const columns=computed(()=>[
 {id:'name',label:props.kind==='LECTURER'?'讲师 / 机构':'名称 / 分类',minWidth:200},
 ...(props.kind==='LECTURER'?[{id:'expertise',label:'擅长领域',minWidth:260}]:[]),
 {id:'region',label:'地区',minWidth:130},{id:'contact',label:'联系人 / 电话',minWidth:180},{id:'status',label:'状态',minWidth:80}
]);
const status:Record<string,string>={ACTIVE:'启用',DISABLED:'停用',REVIEW:'待复核',MERGED:'已合并'};
</script>
<template>
 <ArtBusinessTable :rows="rows" :columns="columns" label="共享资源列表" density="compact">
  <template #default="{row,column}">
   <div v-if="column.id==='name'" class="resource-name" :class="{'lecturer-name':kind==='LECTURER'}"><LecturerAvatar v-if="kind==='LECTURER'" :resource="row" /><div class="resource-name-text"><button type="button" class="identity-link" @click.stop="emit('open',row,$event)">{{row.name}}</button><small>{{kind==='LECTURER'?(row.profile.organization||resourceCategory(row)):resourceCategory(row)}}</small></div></div>
   <div v-else-if="column.id==='contact'" class="resource-contact"><span v-if="row.profile.contact || !row.profile.phone">{{row.profile.contact||'—'}}</span><a v-if="row.profile.phone" :href="`tel:${row.profile.phone}`" @click.stop>{{row.profile.phone}}</a></div>
   <span v-else-if="column.id==='status'" :class="{'lecturer-status':kind==='LECTURER', active:row.status==='ACTIVE'}">{{ $t(status[row.status]||row.status) }}</span>
   <span v-else-if="column.id==='region'">{{row.region||'—'}}</span>
   <span v-else class="resource-expertise">{{row.profile.expertise?.trim()||'—'}}</span>
  </template>
 </ArtBusinessTable>
</template>
<style scoped>
/* 列表优先扫读姓名和两行擅长领域，全文通过姓名链接进入详情；窄屏只滚动表格。 */
.resource-name-text{flex:1;min-width:0}.resource-name small{display:block;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);overflow-wrap:anywhere}.resource-contact{display:grid;gap:2px}.resource-contact a{color:var(--rs-primary)}
.resource-name{display:flex;gap:10px;align-items:center;min-width:0}.resource-name button{text-align:left;white-space:normal;overflow-wrap:anywhere;font:inherit}
.lecturer-name button{font-weight:600;min-height:24px}.lecturer-name small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.resource-expertise{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;color:var(--rs-text-secondary)}
.lecturer-status{display:inline-block;line-height:1.5;padding:2px 8px;border-radius:5px;background:var(--rs-surface-subtle);color:var(--rs-text-secondary);white-space:nowrap}.lecturer-status.active{background:var(--rs-success-soft);color:var(--rs-success)}
</style>
