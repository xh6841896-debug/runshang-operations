<script setup lang="ts">
import {ref} from 'vue';
import type {ProjectHandover} from '../../api/projects';
import {kindLabels} from '../../api/execution';
/** 交接只列待完成责任，历史完成记录保留原署名；两个入口使用同一预览口径。 */
defineProps<{value:ProjectHandover}>();
const expanded=ref(false);
</script>
<template>
 <section class="handover-summary" aria-label="待交接工作">
  <h3>{{ $t('待交接工作') }}：{{value.work.length}} {{ $t('项工作') }} · {{value.materials.length}} {{ $t('项材料') }}</h3>
  <p v-if="!value.work.length&&!value.materials.length">{{ $t('没有未完成工作或待交材料。') }}</p>
  <template v-else><ul><li v-for="row in (expanded?value.work:value.work.slice(0,10))" :key="row.id">{{ $t(kindLabels[row.kind]) }} · {{row.name}}</li><li v-for="row in (expanded?value.materials:value.materials.slice(0,10))" :key="row.id">{{ $t('材料') }} · {{row.name}}</li></ul><button v-if="value.work.length>10||value.materials.length>10" type="button" class="identity-link" @click="expanded=!expanded">{{ $t(expanded?'收起交接明细':'展开全部交接明细') }}</button><p>{{ $t('确认后移交以上全部未完成责任，已完成记录保持原署名。') }}</p></template>
 </section>
</template>
<style scoped>
/* 预览在表单正文内自然换行，长明细由用户展开，避免再次产生双滚动条。 */
.handover-summary{padding:14px 16px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface-subtle);font-size:var(--rs-font-size-body)}h3{margin:0;font-size:inherit;font-weight:600}p{line-height:1.7;color:var(--rs-text-secondary);margin:8px 0 0}ul{padding-left:20px;line-height:1.8;overflow-wrap:anywhere}
</style>
