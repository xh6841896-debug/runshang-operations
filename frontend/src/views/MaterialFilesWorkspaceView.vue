<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from "vue";
import { useRoute } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import { useAuthStore } from "../stores/auth";

// 统一入口只组织办理路径，材料清单和文件操作仍各用既有授权接口。
const MaterialCenter = defineAsyncComponent(() => import("./MaterialCenterView.vue"));
const FileCenter = defineAsyncComponent(() => import("./FileCenterView.vue"));
const HistoricalArchive = defineAsyncComponent(() => import("../components/projects/HistoricalArchiveDialog.vue"));
const route = useRoute();
const auth = useAuthStore();
const canReadMaterials = computed(() => auth.can("project:read"));
const canArchive = computed(() => canReadMaterials.value && (auth.can("project:manage") || auth.can("project:assigned-manage")));
const section = computed(() => route.query.view !== "files" && canReadMaterials.value ? "materials" : route.query.recycled === "true" ? "recycle" : "files");
const descriptions = {
  materials: "按项目查看应交材料、负责人和收集状态，打开材料即可上传或查看附件。",
  files: "查找已上传的项目材料和共享资源，预览或下载文件。",
  recycle: "查找和恢复已删除的文件。"
};
const pane = ref<{ load: () => void }>();
const working = ref(false);
const archiving = ref(false);
// 从项目目录打开时预选归属，弹窗继续按服务端权限校验并允许用户修改。
const projectFolder = computed(() => {
  const folder = route.query.folder;
  return section.value !== "recycle" && typeof folder === "string" && folder.startsWith("PROJECT/") ? folder : "";
});
const archiveTarget = computed(() => {
  const [, projectId, activity] = projectFolder.value.split("/");
  return { projectId, activityId: activity === "project" ? undefined : activity };
});

// 项目、活动与分类目录共用定位标识。共享资源目录和回收站筛选仅属于文件视图。
function destination(view: "materials" | "files" | "recycle") {
  if (view === section.value) return { path: "/materials", query: route.query, hash: route.hash };
  const folder = view === "recycle" ? "" : projectFolder.value;
  return { path: "/materials", query: { ...(folder ? { folder } : {}), ...(view !== "materials" ? { view: "files" } : {}), ...(view === "recycle" ? { recycled: "true" } : {}) } };
}
</script>

<template>
  <div class="materials-workspace">
    <header class="page-heading">
      <h1>{{ $t("材料与文件") }}</h1>
      <button v-if="canArchive" class="primary-action archive-action" :disabled="working" @click="archiving = true">
        <AppIcon name="folder" :size="17" aria-hidden="true" />{{ $t("历史批量归档") }}
      </button>
    </header>
    <nav class="materials-sections" :aria-label="$t('材料与文件视图')">
      <RouterLink v-if="canReadMaterials" :to="destination('materials')" :aria-current="section === 'materials' ? 'page' : undefined" :aria-disabled="working || undefined" @click="working && $event.preventDefault()">{{ $t("材料清单") }}</RouterLink>
      <RouterLink :to="destination('files')" :aria-current="section === 'files' ? 'page' : undefined" :aria-disabled="working || undefined" @click="working && $event.preventDefault()">{{ $t("已上传文件") }}</RouterLink>
      <RouterLink :to="destination('recycle')" :aria-current="section === 'recycle' ? 'page' : undefined" :aria-disabled="working || undefined" @click="working && $event.preventDefault()">{{ $t("文件回收站") }}</RouterLink>
    </nav>
    <p class="materials-description">{{ $t(descriptions[section]) }}</p>
    <MaterialCenter v-if="section === 'materials'" ref="pane" @working="working = $event" />
    <FileCenter v-else ref="pane" @working="working = $event" />
    <HistoricalArchive v-if="archiving" v-bind="archiveTarget" @saved="pane?.load()" @close="archiving = false" />
  </div>
</template>

<style scoped>
/* 工作台把入口、归档动作和三种查看方式排在正文之前，窄屏时操作仍可换行。 */
.materials-workspace .page-heading{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
.materials-workspace h1{margin:0}
.archive-action{display:inline-flex;align-items:center;gap:7px}
.materials-sections{display:flex;flex-wrap:wrap;gap:0 20px;border-bottom:1px solid var(--rs-border)}
.materials-sections a{display:flex;align-items:center;min-height:44px;margin-bottom:-1px;padding:8px 4px;border-bottom:2px solid transparent;color:var(--rs-text-secondary);font-weight:600;text-decoration:none}
.materials-sections a:hover,.materials-sections a[aria-current="page"]{color:var(--rs-primary)}
.materials-sections a[aria-current="page"]{border-bottom-color:var(--rs-primary)}
.materials-sections a:focus-visible{outline:2px solid var(--rs-primary);outline-offset:-2px}
.materials-sections a[aria-disabled="true"]{cursor:wait;opacity:.6}
.materials-description{margin:12px 0 16px;color:var(--rs-text-secondary);line-height:1.65}
@media (max-width:600px){.materials-sections{gap:0 12px}.materials-sections a{padding-inline:2px}}
</style>
