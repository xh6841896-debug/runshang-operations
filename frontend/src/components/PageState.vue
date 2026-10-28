<script setup lang="ts">
import { computed } from "vue";
import AppIcon from "./AppIcon.vue";

// 业务页面共用的加载、空内容、错误和无权限状态，compact 用于状态陈列等小容器。
const props = withDefaults(
  defineProps<{
    kind: "loading" | "empty" | "error" | "forbidden";
    title: string;
    description?: string;
    compact?: boolean;
  }>(),
  { compact: false, description: "" },
);

// 状态种类决定语义图标；模板同时根据种类设置 ARIA role 与 busy 状态。
const icon = computed(() => ({
  loading: "refresh",
  empty: "inbox",
  error: "alert",
  forbidden: "lock",
})[props.kind]);
</script>

<template>
  <section
    :class="['page-state', `is-${kind}`, { compact }]"
    :role="kind === 'error' ? 'alert' : 'status'"
    :aria-busy="kind === 'loading'"
  >
    <!-- 错误使用 alert 主动播报，其余状态使用 status；操作按钮由默认插槽提供。 -->
    <span class="state-symbol"><AppIcon :name="icon" :size="23" /></span>
    <!-- 加载骨架只表达等待，不显示虚构统计；标题和状态播报仍向辅助技术提供真实状态。 -->
    <div v-if="kind==='loading'" class="state-skeleton" aria-hidden="true"><span /><span /><span /></div>
    <h2>{{ $t(title) }}</h2>
    <!-- 简单状态只展示标题；具体错误原因仍由调用方传入并保留。 -->
    <p v-if="description">{{ $t(description) }}</p>
    <div v-if="$slots.default" class="state-actions"><slot /></div>
  </section>
</template>
