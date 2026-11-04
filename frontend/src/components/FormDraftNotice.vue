<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed } from "vue";
import type { FormDraft } from "../composables/useFormDraft";

/** 草稿只显示保存状态与恢复动作，明确区分自动保存草稿和正式提交。 */
const props = defineProps<{ draft: FormDraft }>();
const time = computed(() => props.draft.savedAt.value
  ? new Date(props.draft.savedAt.value).toLocaleTimeString(dateLocale(), { hour: "2-digit", minute: "2-digit" }) : "");
</script>

<template>
  <div v-if="draft.available.value || ['error','conflict','saving','saved'].includes(draft.status.value)" class="form-draft-notice" aria-live="polite" :class="{ 'draft-error': ['error', 'conflict'].includes(draft.status.value) }">
    <template v-if="draft.available.value">
      <span>{{ $t("有未提交的草稿") }}<span v-if="time"> · {{ time }}</span></span>
      <button type="button" class="identity-link" @click="draft.restore">{{ $t("恢复填写") }}</button>
      <button type="button" class="identity-link" @click="draft.discard">{{ $t("丢弃草稿") }}</button>
    </template>
    <template v-else-if="draft.status.value === 'error' || draft.status.value === 'conflict'">
      <span>{{ $t(draft.error.value) }}</span>
      <button v-if="draft.status.value !== 'conflict'" type="button" class="identity-link" @click="draft.retry">{{ $t("重试") }}</button>
    </template>
    <span v-else-if="draft.status.value === 'saving'">{{ $t("正在保存草稿…") }}</span>
    <span v-else-if="draft.status.value === 'saved'">{{ $t("草稿已保存 · ") }}{{ time }}</span>
  </div>
</template>

<style scoped>
/* 尚未产生草稿时不占空行，避免新建弹窗首个字段被空状态和网格间距推到底部。 */
.form-draft-notice { min-height: 24px; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; font-size: var(--rs-font-size-body); color: var(--rs-text-secondary); }
.draft-error { color: var(--rs-danger, #b42318); }
.form-draft-notice button { font-size: inherit; }
</style>
