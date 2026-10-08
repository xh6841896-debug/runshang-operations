<script setup lang="ts">
import { ref, watch } from "vue";

/** 仅用于异常修正等少量敏感操作，常见原因点选即可，补充文字仍为选填。 */
const value = defineModel<string>({ required: true });
const props = defineProps<{ options: string[] }>();
const initial = props.options.find(option => value.value === option || value.value.startsWith(`${option}；`));
const choice = ref(initial || (value.value ? "其他" : ""));
const detail = ref(initial ? value.value.slice(initial.length).replace(/^；/, "") : value.value);
watch([choice, detail], () => {
  value.value = choice.value ? [choice.value === "其他" ? "" : choice.value, detail.value.trim()].filter(Boolean).join("；") : "";
});
</script>

<template>
  <div class="reason-options">
    <label>变更原因（选填）<select v-model="choice"><option value="">不填写</option><option v-for="option in options" :key="option">{{ option }}</option><option>其他</option></select></label>
    <label v-if="choice">补充说明（选填）<input v-model="detail" maxlength="500" /></label>
  </div>
</template>

<style scoped>
/* 原因组件只占用有实际需要的行，不为普通保存附加表单负担。 */
.reason-options{display:grid;gap:12px}
</style>
