<script setup lang="ts">
import { longOperations,dismissOperation } from '../composables/useLongOperations';
/** 跨页面显示真实处理阶段，不以虚假百分比模拟服务端进度。 */
</script>
<template>
 <aside v-if="longOperations.length" class="operation-tray" aria-label="操作进度">
  <article v-for="task in longOperations" :key="task.id" role="status">
   <strong>{{ task.title }}</strong><p :class="{'identity-error':task.failed}">{{ task.message }}</p>
   <progress v-if="task.running" :aria-label="task.title" />
   <button v-if="task.running&&task.cancel" type="button" class="identity-link" @click="task.cancel">取消操作</button>
   <button v-if="!task.running" type="button" class="identity-link" @click="dismissOperation(task.id)">关闭</button>
  </article>
 </aside>
</template>
<style scoped>
/* 使用既有语义颜色，浮层避开手机底部导航，并允许长文件名换行。 */
.operation-tray{position:fixed;right:20px;bottom:24px;z-index:2100;width:min(340px,calc(100vw - 32px));max-height:45vh;overflow:auto;display:grid;gap:8px}.operation-tray article{padding:14px;background:var(--rs-surface);border:1px solid var(--rs-border);border-radius:8px;box-shadow:0 4px 16px #0001;overflow-wrap:anywhere}.operation-tray p{font-size:var(--rs-font-size-body);margin:8px 0}.operation-tray progress{width:100%;height:5px;display:block;margin:8px 0}@media(max-width:600px){.operation-tray{right:16px;bottom:80px}}
/* 状态卡片只展示进度，触摸和点击仅由卡片上的操作按钮接收。 */
.operation-tray,.operation-tray article{pointer-events:none}.operation-tray button{pointer-events:auto}
</style>
