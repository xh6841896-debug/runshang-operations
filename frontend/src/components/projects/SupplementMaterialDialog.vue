<script setup lang="ts">
import { useFormFeedback } from "../../composables/useFormFeedback";
import { ref } from "vue";
import { apiRequest } from "../../api/http";
import type { MaterialCategory } from "../../api/materials";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 补充归档沿用独立版本边界；材料日期和类别提供默认值，不要求填写日常操作原因。 */
const props = defineProps<{ projectId: string; categories: MaterialCategory[] }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const name = ref(""), category = ref(props.categories.find(item => item.status === "ACTIVE" && item.name === "过程记录")?.id || props.categories.find(item => item.status === "ACTIVE")?.id || ""), date = ref(new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })), reason = ref(""), file = ref<File>(), busy = ref(false), error = ref("");
function select(event: Event) { file.value = (event.target as HTMLInputElement).files?.[0]; }
async function save() { if (!file.value || busy.value) return; busy.value = true; error.value = ""; const body = new FormData(); body.append("file", file.value); body.append("name", name.value); body.append("categoryId", category.value); body.append("materialDate", date.value); body.append("reason", reason.value); try { await apiRequest(`/projects/${props.projectId}/supplementary-materials`, { method: "POST", body }); emit("saved"); } catch (cause) { error.value = formFeedback.message(cause, "补充归档失败。"); } finally { busy.value = false; } }
</script>
<template><el-dialog :model-value="true" title="关闭后补充归档" width="min(600px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert" class="identity-error">{{ error }}</p><label>材料名称<input name="name" v-model="name" required maxlength="160" /></label><label>类别<select name="categoryId" v-model="category" required><option value="" disabled>请选择类别</option><option v-for="item in categories.filter(c => c.status === 'ACTIVE')" :key="item.id" :value="item.id">{{ item.name }}</option></select></label><label>材料日期<input name="materialDate" v-model="date" type="date" required /></label><label>文件<input name="file" type="file" required @change="select" /></label><button class="primary-action" :disabled="busy">{{ busy ? '归档中…' : '扫描并追加归档' }}</button></form></el-dialog></template>
