<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { ref } from 'vue';
import { ElForm } from 'element-plus';
import 'element-plus/es/components/form/style/css';
import ArtIcon from './ArtIcon.vue';
// Art 搜索栏直接承载现有业务筛选值；展开只控制显示，不清空已选条件或改变接口查询语义。
const props=withDefaults(defineProps<{busy?:boolean;defaultExpanded?:boolean}>(),{defaultExpanded:true});
const emit=defineEmits<{search:[];reset:[]}>();
const expanded=ref(props.defaultExpanded);
</script>
<template><ElForm class="art-search-form" label-position="top" role="search" @submit.prevent="emit('search')"><div class="art-search-fields"><slot /><div v-if="$slots.advanced" v-show="expanded" class="art-search-advanced"><slot name="advanced" /></div><div class="art-search-actions"><button type="submit" class="primary-action" :disabled="busy"><ArtIcon name="search" :size="16" />{{busy?$t("查询中…"):$t("查询")}}</button><button type="button" class="secondary-action" :disabled="busy" @click="emit('reset')">{{ $t("重置") }}</button><button v-if="$slots.advanced" type="button" class="identity-link" :aria-expanded="expanded" @click="expanded=!expanded">{{expanded?$t("收起"):$t("展开")}}<ArtIcon name="down" :size="16" :class="{expanded}" /></button></div></div><div v-if="$slots.actions" class="art-search-extra"><slot name="actions" /></div></ElForm></template>
<style scoped>
/* 与 Art 搜索表单的卡片、栅格和动作区保持一致；组合搜索只绘制外框，复选框不参与普通字段伸展。 */
.art-search-fields :deep(label){flex:1 1 150px}.art-search-fields :deep(.workflow-search){flex:2 1 260px}.art-search-fields :deep(input:not([type=checkbox]):not([type=radio]):not(.el-input__inner):not(.el-range-input):not(.el-select__input):not(.art-date-constraint)),.art-search-fields :deep(select){width:100%;height:38px;min-height:38px;padding:8px 12px;border:1px solid var(--rs-border-strong);border-radius:6px;background:var(--rs-surface);color:var(--rs-text);font:inherit;box-sizing:border-box}.art-search-fields :deep(.art-input-group input){border:0;background:transparent}.art-search-fields :deep(.workflow-mine){flex:0 0 auto}
.art-search-form{display:flex;flex-wrap:wrap;align-items:end;gap:16px 24px;padding:20px;margin-bottom:20px;border:1px solid var(--rs-border);border-radius:var(--rs-radius-md);background:var(--rs-surface)}.art-search-fields,.art-search-advanced{display:flex;flex-wrap:wrap;align-items:end;gap:16px;min-width:0;flex:1}.art-search-advanced{display:contents}.art-search-fields :deep(label){display:grid;gap:8px;min-width:150px;font-size:14px;color:var(--rs-text)}.art-search-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.art-search-actions .identity-link{display:flex;align-items:center;gap:4px}.art-search-actions .expanded{transform:rotate(180deg)}.art-search-extra{display:flex;align-items:center;gap:12px;margin-left:auto}.art-search-fields :deep(.workflow-mine){display:flex;align-items:center;min-height:38px}@media(max-width:600px){.art-search-form{padding:16px}.art-search-fields,.art-search-advanced{width:100%}.art-search-fields :deep(label){min-width:0;flex:1 1 100%}.art-search-actions{width:100%}.art-search-extra{width:100%;justify-content:space-between}}
</style>
