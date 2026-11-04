<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import CustomMaterialModulesEditor from "./CustomMaterialModulesEditor.vue";
import type { CustomMaterialModule } from "../../api/projects";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { ref } from "vue";
import { apiRequest } from "../../api/http";
import { moduleLabels, type ProjectDetail } from "../../api/projects";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 项目调整不改变创建时冻结配置，已产生业务数据的模块由服务端拒绝关闭。 */
const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const customModules=ref<CustomMaterialModule[]>((props.project.customModules || []).map(module=>({...module})));
const modules = ref([...props.project.enabledModules]), reason = ref(""), busy = ref(false), error = ref("");
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/modules`, { method: "PUT", body: JSON.stringify({ modules: modules.value, customModules:customModules.value, revision: props.project.revision, reason: reason.value }) }); emit("saved"); } catch (cause) { error.value = formFeedback.message(cause, "模块调整失败。"); } finally { busy.value = false; } }
</script>
<template><el-dialog :model-value="true" :title="$t('调整当前项目模块')" width="min(560px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert">{{ $t(error) }}</p><label v-for="(label, key) in moduleLabels" :key="key" class="project-check"><input name="modules" v-model="modules" type="checkbox" :value="key" />{{ $t(label) }}</label><CustomMaterialModulesEditor v-model="customModules" :disabled="busy" /><button class="primary-action" :disabled="busy">{{ $t("保存项目模块") }}</button></ArtForm></el-dialog></template>
