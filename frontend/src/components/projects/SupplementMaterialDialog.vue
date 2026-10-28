<script setup lang="ts">
import { ref } from "vue";
import type { MaterialCategory } from "../../api/materials";
import HistoricalArchiveDialog from "./HistoricalArchiveDialog.vue";
/** 关闭后补充归档复用统一历史队列；全部处理完关闭时才通知父页刷新，不能首文件成功就销毁队列。 */
defineProps<{projectId: string; categories: MaterialCategory[]}>();
const emit=defineEmits<{close: [];saved: []}>();
const changed=ref(false);
</script>
<template><HistoricalArchiveDialog :project-id="projectId" @saved="changed=true" @close="changed ? emit('saved') : emit('close')" /></template>
