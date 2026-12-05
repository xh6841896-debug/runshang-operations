<script setup lang="ts">
import { computed } from "vue";
import type { Resource } from "../../api/resources";
import PrivateResourceImage from "./PrivateResourceImage.vue";

// 列表、卡片和详情统一使用当前授权的主照片。无照片或预览失败时保留姓名首字和固定占位。
const props = defineProps<{ resource: Pick<Resource, "id" | "coverId" | "name"> }>();
const initial = computed(() => Array.from(props.resource.name.trim())[0] || "—");
</script>

<template>
  <div class="lecturer-avatar">
    <PrivateResourceImage v-if="resource.coverId" :root="`/resources/${resource.id}/files`" :file-id="resource.coverId" :alt="resource.name">
      <template #fallback><span aria-hidden="true">{{ initial }}</span></template>
    </PrivateResourceImage>
    <span v-else aria-hidden="true">{{ initial }}</span>
  </div>
</template>

<style scoped>
/* 固定头像比例避免签名地址加载后引起整行位移，三处尺寸由调用组件按密度设置。 */
.lecturer-avatar{display:grid;place-items:center;flex:none;width:var(--lecturer-avatar-size,42px);aspect-ratio:1;border-radius:var(--lecturer-avatar-radius,9px);overflow:hidden;background:var(--rs-primary-soft);color:var(--rs-primary);font-size:var(--lecturer-avatar-font,16px);font-weight:600}
.lecturer-avatar :deep(.private-image){width:100%;height:100%;aspect-ratio:1;border-radius:inherit;background:inherit;color:inherit;font-size:inherit}
.lecturer-avatar :deep(img){object-position:center 35%}
</style>
