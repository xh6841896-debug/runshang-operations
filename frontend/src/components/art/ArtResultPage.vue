<script setup lang="ts">
import AppIcon from '../AppIcon.vue';
/** 采用 Art 结果页的状态圆标、居中标题、补充信息和动作区，只展示调用方已确认的处理结果。 */
defineProps<{type:'success'|'failure'|'info';title:string;message?:string}>();
</script>
<template>
 <section class="art-result-page" :data-result="type" aria-live="polite">
  <span class="art-result-icon"><AppIcon :name="type==='success'?'check':type==='failure'?'close':'file'" :size="64" /></span>
  <h1>{{$t(title)}}</h1><p v-if="message" class="art-result-message">{{$t(message)}}</p>
  <div v-if="$slots.default" class="art-result-content"><slot /></div><div class="art-result-actions"><slot name="actions" /></div>
 </section>
</template>
<style scoped>
/* 尺度来自 ArtResultPage；语义色让明暗主题保持相同层级，窄屏不横向溢出。 */
.art-result-page{text-align:center;background:var(--rs-surface);color:var(--rs-text);border-radius:var(--rs-radius-md);padding:56px clamp(20px,5vw,80px) 40px}.art-result-icon{display:inline-flex;align-items:center;justify-content:center;width:88px;height:88px;border-radius:50%;background:var(--rs-success);color:white}.art-result-page[data-result=failure] .art-result-icon{background:var(--rs-danger)}.art-result-page[data-result=info] .art-result-icon{background:var(--rs-primary)}.art-result-page h1{font-size:30px;font-weight:500;margin:32px 0 20px}.art-result-message{color:var(--rs-text-secondary);font-size:16px;line-height:1.7}.art-result-content{margin:30px auto 0;padding:22px 30px;border-radius:6px;background:var(--rs-surface-subtle);text-align:left;max-width:960px;overflow-wrap:anywhere}.art-result-actions{margin-top:40px;display:flex;justify-content:center;flex-wrap:wrap;gap:12px}@media(max-width:640px){.art-result-page{padding:28px 20px}.art-result-page h1{font-size:24px}.art-result-content{padding:18px}}
</style>
