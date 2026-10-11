<script setup lang="ts">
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
<template><el-dialog :model-value="true" title="登记评价线下反馈" width="min(550px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert">{{ error }}</p><label>反馈日期<input name="feedbackDate" v-model="form.feedbackDate" type="date" required /></label><label>反馈方式<input name="channel" v-model="form.channel" maxlength="100" required /></label><label>反馈对象及内容<textarea name="notes" v-model="form.notes" maxlength="2000" required /></label><button class="primary-action" :disabled="busy">保存反馈记录</button></form></el-dialog></template>
