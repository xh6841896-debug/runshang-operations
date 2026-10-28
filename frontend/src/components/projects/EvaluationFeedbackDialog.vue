<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
// 常规记录和导入无需解释操作原因，审计仍由服务端自动记录。
import { ref } from "vue";
import { apiRequest } from "../../api/http";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 记录线下反馈讲师的事实，系统不会向讲师发送消息。 */
const props = defineProps<{ projectId: string; activityId: string; surveyId: string }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const form = ref({ feedbackDate: "", channel: "", notes: "", reason: "" }), busy = ref(false), error = ref("");
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.projectId}/activities/${props.activityId}/surveys/${props.surveyId}/feedback`, { method: "POST", body: JSON.stringify(form.value) }); emit("saved"); } catch (cause) { error.value = formFeedback.message(cause, "反馈记录保存失败。"); } finally { busy.value = false; } }
</script>
<template><el-dialog :model-value="true" :title="$t('登记评价线下反馈')" width="min(550px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert">{{ $t(error) }}</p><label>{{ $t("反馈日期") }}<ArtDatePicker name="feedbackDate" v-model="form.feedbackDate" type="date" required /></label><label>{{ $t("反馈方式") }}<input name="channel" v-model="form.channel" maxlength="100" required /></label><label>{{ $t("反馈对象及内容") }}<textarea name="notes" v-model="form.notes" maxlength="2000" required /></label><button class="primary-action" :disabled="busy">{{ $t("保存反馈记录") }}</button></ArtForm></el-dialog></template>
