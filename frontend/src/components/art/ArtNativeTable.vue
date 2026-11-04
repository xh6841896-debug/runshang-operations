<script setup lang="ts">
import TableDisplayMenu from '../workspace/TableDisplayMenu.vue';
import { useTablePreferences } from '../../composables/useTablePreferences';
/** 存量业务表格保留合并单元格、权限动作及字段结构，共用 Art 的密度、斑马纹和边框偏好。 */
const props=defineProps<{scope:string}>();
const preferences=useTablePreferences('native:'+props.scope,[]);
</script>
<template>
 <table :data-art-stripe="preferences.value.stripe" :data-art-border="preferences.value.border" :data-art-density="preferences.value.density" class="art-native-table">
  <caption class="art-native-caption"><span class="art-native-options"><TableDisplayMenu :preferences="preferences" /></span></caption>
  <slot />
 </table>
</template>
<style scoped>
/* caption 保持原生表格语义，设置不混入数据行；工具栏透明以沿用页面表面，不额外铺白底。 */
.art-native-table{border-collapse:separate!important;border-spacing:0!important;border:0!important;box-shadow:none!important;width:100%}
.art-native-caption{text-align:right;caption-side:top;padding:0 0 14px;background:transparent}.art-native-options{display:inline-flex}
.art-native-table :deep(th),.art-native-table :deep(td){border-top:0!important;border-inline:0;background:var(--rs-surface);border-bottom:1px solid var(--rs-border)}
.art-native-table :deep(thead th){background:var(--rs-surface-subtle)}
.art-native-table[data-art-stripe=true] :deep(tbody tr:nth-child(even)>:is(td,th)){background:var(--rs-surface-subtle)}
.art-native-table :deep(tbody tr:hover>:is(td,th)){background:var(--rs-primary-soft)}
.art-native-table[data-art-border=true] :deep(:is(td,th)){border-inline-end:1px solid var(--rs-border)}
.art-native-table[data-art-density=compact] :deep(:is(td,th)){padding-block:8px!important}
</style>
