<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { ref, watch } from "vue";
import { apiRequest, ApiError } from "../../api/http";
// 图片展示前重新申请授权短时地址；不将签名链接存入主档或浏览器持久存储。
const props = defineProps<{ root: string; fileId: string; alt: string }>();
const url = ref(""), error = ref(""), busy = ref(false);
let request = 0;
async function load() {
  const current = ++request; busy.value = true; error.value = ""; url.value = "";
  try { const result = await apiRequest<{url:string}>(`${props.root}/${props.fileId}/preview`, {method:"POST"}); if(current === request) url.value = result.url; }
  catch(cause) { if(current === request) error.value = cause instanceof ApiError ? cause.message : "图片加载失败"; }
  finally { if(current === request) busy.value = false; }
}
watch(()=>[props.root,props.fileId],load,{immediate:true});
</script>
<template><div class="private-image"><img v-if="url && !error" :src="url" :alt="alt" referrerpolicy="no-referrer" @error="error='图片已过期或暂不可用'" /><slot v-else name="fallback"><span v-if="busy" role="status">{{ $t("图片加载中…") }}</span><div v-else><span>{{ $t(error) }}</span><button type="button" class="identity-link" @click="load">{{ $t("重新加载") }}</button></div></slot></div></template>
<style scoped>
.private-image{aspect-ratio:16/9;background:var(--rs-surface-subtle);border-radius:10px;overflow:hidden;display:grid;place-items:center;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.private-image img{width:100%;height:100%;object-fit:cover}.private-image>div{padding:16px;display:grid;gap:8px;text-align:center}
</style>
