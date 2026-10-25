<script setup lang="ts">
import { computed } from "vue";
import type { FormDraft } from "../composables/useFormDraft";

/** 草稿只显示保存状态与恢复动作，明确区分自动保存草稿和正式提交。 */
const props = defineProps<{ draft: FormDraft }>();
const time = computed(() => props.draft.savedAt.value
  ? new Date(props.draft.savedAt.value).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }) : "");
</script>

<template>
  <div class="form-draft-notice" aria-live="polite" :class="{ 'draft-error': ['error', 'conflict'].includes(draft.status.value) }">
    <template v-if="draft.available.value">
      <span>有未提交的草稿<span v-if="time"> · {{ time }}</span></span>
      <button type="button" class="identity-link" @click="draft.restore">恢复填写</button>
      <button type="button" class="identity-link" @click="draft.discard">丢弃草稿</button>
    </template>
    <template v-else-if="draft.status.value === 'error' || draft.status.value === 'conflict'">
      <span>{{ draft.error.value }}</span>
      <button v-if="draft.status.value !== 'conflict'" type="button" class="identity-link" @click="draft.retry">重试</button>
    </template>
    <span v-else-if="draft.status.value === 'saving'">正在保存草稿…</span>
    <span v-else-if="draft.status.value === 'saved'">草稿已保存 · {{ time }}</span>
  </div>
</template>

<style scoped>
/* 状态位留出一行，保存反馈不会推挤正在填写的字段。 */
.form-draft-notice { min-height: 24px; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; font-size: 12px; color: var(--rs-text-secondary); }
.draft-error { color: var(--rs-danger, #b42318); }
.form-draft-notice button { font-size: inherit; }
</style>
