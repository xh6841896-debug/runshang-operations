<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
import OperationReason from "../OperationReason.vue";
import { ref } from "vue";
import { apiRequest } from "../../api/http";
import type { Resource } from "../../api/resources";
import ResourcePicker from "./ResourcePicker.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 管理员先预览影响再确认合并；目标及关联数量变化时服务端要求重新核对。 */
const props = defineProps<{ source: Resource }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const target = ref<string | null>(null), data = ref<{ source: Resource; target: Resource; usageCount: number; projects: { id: string; name: string; usages: number }[] }>(), busy = ref(false), error = ref(""), reason = ref(""), confirmed = ref(false);
async function preview() { if (!target.value || busy.value) return; busy.value = true; error.value = ""; confirmed.value = false; try { data.value = await apiRequest(`/resources/${props.source.id}/merge-preview?targetId=${target.value}`); } catch (cause) { error.value = formFeedback.message(cause, "合并预览失败。"); } finally { busy.value = false; } }
async function merge() { if (!data.value || busy.value || !confirmed.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/resources/${props.source.id}/merge`, { method: "POST", body: JSON.stringify({ targetId: data.value.target.id, sourceRevision: data.value.source.revision, targetRevision: data.value.target.revision, expectedUsageCount: data.value.usageCount, reason: reason.value, confirmed: confirmed.value }) }); emit("saved"); } catch (cause) { error.value = formFeedback.message(cause, "企业合并失败。"); } finally { busy.value = false; } }
</script>
<template><el-dialog :model-value="true" :title="$t('企业合并影响确认')" width="min(700px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><p>{{ $t("来源：") }}{{ source.name }}{{ $t("。合并后保留历史记录。") }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><ResourcePicker v-model="target" kind="ENTERPRISE" :label="$t('目标企业')" @update:model-value="data = undefined; confirmed = false" /><button class="secondary-action" :disabled="busy || !target || target === source.id" @click="preview">{{ $t("预览影响范围") }}</button><ArtForm v-field-errors="formFeedback" v-if="data" class="identity-form" @submit.prevent="merge"><p>{{ $t("合并到 ") }}{{ data.target.name }}{{ $t("，影响 ") }}{{ data.usageCount }}{{ $t(" 条使用记录。") }}</p><ul><li v-for="project in data.projects" :key="project.id">{{ project.name }}：{{ project.usages }}{{ $t(" 条") }}</li></ul><OperationReason v-model="reason" :options="['重复企业档案', '名称变更', '人工核实合并']" /><label class="project-check"><input name="confirmed" v-model="confirmed" required type="checkbox" />{{ $t("已核对来源、目标及影响项目，确认合并") }}</label><button class="primary-action" :disabled="busy || !confirmed">{{ $t("确认合并") }}</button></ArtForm></el-dialog></template>
