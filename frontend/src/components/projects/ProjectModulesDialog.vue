<script setup lang="ts">
import { ref } from "vue";
import { apiRequest, ApiError } from "../../api/http";
import { moduleLabels, type ProjectDetail } from "../../api/projects";
/** 项目调整不改变来源模板，已产生业务数据的模块由服务端拒绝关闭。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const modules = ref([...props.project.enabledModules]), reason = ref(""), busy = ref(false), error = ref("");
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/modules`, { method: "PUT", body: JSON.stringify({ modules: modules.value, revision: props.project.revision, reason: reason.value }) }); emit("saved"); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "模块调整失败。"; } finally { busy.value = false; } }
</script>
<template><el-dialog :model-value="true" title="调整当前项目模块" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><form class="identity-form" @submit.prevent="save"><p v-if="error" role="alert">{{ error }}</p><label v-for="(label, key) in moduleLabels" :key="key" class="project-check"><input v-model="modules" type="checkbox" :value="key" />{{ label }}</label><label>调整原因<textarea v-model="reason" required maxlength="1000" /></label><button class="primary-action" :disabled="busy">保存项目模块</button></form></el-dialog></template>
