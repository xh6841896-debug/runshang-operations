<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
// 保留所有历史入口与事件契约，统一转入智能归档；大包读取与 PDF worker 仅在打开弹窗时加载。
const SmartArchiveDialog=defineAsyncComponent(()=>import('./SmartArchiveDialog.vue'));
defineProps<{projectId?:string;activityId?:string}>();
const emit=defineEmits<{close:[];saved:[]}>();
</script>
<template><SmartArchiveDialog :project-id="projectId" :activity-id="activityId" @close="emit('close')" @saved="emit('saved')" /></template>
