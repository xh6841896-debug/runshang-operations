<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
/** 页头从业务模块开始，父级可点击，当前页使用文本；长名称在窄屏仍可逐级返回。 */
import { computed } from "vue";
import { useRoute } from "vue-router";
import { readWorkspaceTrail, sectionLabels, workspaceSection, type WorkspaceCrumb } from "../../composables/useWorkspaceNavigation";
const route = useRoute(); const trail = readWorkspaceTrail();
const items = computed<WorkspaceCrumb[]>(() => {
  if (trail?.value?.path === route.path && trail.value.items.length) return trail.value.items;
  const section = workspaceSection(route); const root = sectionLabels[section]; const title = String(route.meta.title || "工作台");
  if (route.query.fromSettings === "1") return [{ label: "系统设置", to: "/settings?section=management" }, { label: title }];
  return root && root !== title ? [{ label: root, to: `/${section}` }, { label: title }] : [{ label: root || title }];
});
</script>
<template>
  <nav class="workspace-breadcrumbs" :aria-label="$t('页面位置')"><ol>
    <li v-for="(item, index) in items" :key="`${index}-${item.label}`">
      <span v-if="index" class="workspace-crumb-divider" aria-hidden="true">/</span>
      <RouterLink v-if="item.to && index < items.length - 1" :to="item.to" :title="item.label">{{ item.label }}</RouterLink>
      <span v-else aria-current="page" :title="item.label">{{ item.label }}</span>
    </li>
  </ol></nav>
</template>
