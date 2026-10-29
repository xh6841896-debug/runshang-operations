<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { computed, ref } from "vue";
import { RouterLink } from "vue-router";
import { ApiError, apiRequest } from "../../api/http";

/** 从固定课件版本反查活动；关联目标用一个议程选项表达完整上下文，避免三级下拉重复填写。 */
const props = defineProps<{ lecturerId: string; resourceFileId?: string; materialVersionId?: string; history?: any[]; returnTo?: string; summary?: {usageCount:number;lastActivityName:string;lastUsedAt:string} }>();
const opened = ref(false), busy = ref(false), error = ref(""), message = ref("");
const usages = ref<any[]>([]), targets = ref<any[]>([]), target = ref("");
const loaded = ref(false);
// 次数按活动去重，展开后采用服务端实时可见记录；关联状态与授课确认始终分开。
const count = computed(() => loaded.value ? new Set(usages.value.map(item=>item.activityId)).size : props.summary?.usageCount);
const recent = computed(() => loaded.value ? usages.value[0]?.activityName : props.summary?.lastActivityName);
const writableTargets = computed(() => targets.value.filter(x => x.agendaId && x.canLink));
async function load() {
  opened.value = true; busy.value = true; error.value = "";
  try {
    const query = props.resourceFileId ? `resourceFileId=${props.resourceFileId}` : `materialVersionId=${props.materialVersionId}`;
    [usages.value, targets.value] = await Promise.all([
      apiRequest<any[]>(`/resources/${props.lecturerId}/courseware/usages?${query}`),
      props.history ? Promise.resolve(props.history) : apiRequest<any[]>(`/resources/${props.lecturerId}/history`),
    ]);
    loaded.value = true;
  } catch (e) { error.value = e instanceof ApiError ? e.message : "关联活动读取失败，请重试。"; }
  finally { busy.value = false; }
}
async function link() {
  const item = writableTargets.value.find(x => x.agendaId === target.value); if (!item || busy.value) return;
  busy.value = true; error.value = ""; message.value = "";
  try {
    const root = `/projects/${item.projectId}/activities/${item.activityId}/agenda/${item.agendaId}/courseware`;
    const state = await apiRequest<any>(root);
    await apiRequest(root, { method: "POST", body: JSON.stringify({ resourceFileId: props.resourceFileId, materialVersionId: props.materialVersionId, revision: state.material.revision }) });
    target.value = ""; message.value = "已关联到活动，项目材料已同步。"; await load();
  } catch (e) { error.value = e instanceof ApiError ? e.message : "关联失败，请重试。"; }
  finally { busy.value = false; }
}
function state(item: any) { return item.cancelled || item.activityStatus === "CANCELLED" ? "已取消" : item.confirmedAt ? "授课已确认" : "已关联 · 授课未确认"; }
</script>

<template>
  <div class="courseware-usage">
    <small v-if="count !== undefined">{{ $t("已关联 ") }}{{ count }}{{ $t(" 场活动") }}<span v-if="recent">{{ $t(" · 最近：") }}{{ recent }}</span></small>
    <button type="button" class="identity-link" :aria-expanded="opened" @click="opened ? opened = false : load()">{{ opened ? $t("收起关联活动") : $t("查看 / 关联活动") }}</button>
    <section v-if="opened" class="usage-body" :aria-busy="busy">
      <p v-if="error" role="alert">{{ $t(error) }} <button type="button" class="identity-link" :disabled="busy" @click="load">{{ $t("重试") }}</button></p>
      <p v-if="message" role="status">{{ $t(message) }}</p>
      <p v-if="busy && !usages.length">{{ $t("正在读取关联活动…") }}</p>
      <ul v-else-if="usages.length">
        <li v-for="item in usages" :key="item.id"><RouterLink :to="{ path: `/resources/${lecturerId}/activities/${item.projectId}/${item.activityId}`, query: { activityTab: 'agenda', returnTo: returnTo || `/resources?kind=LECTURER&resource=${lecturerId}` } }">{{ item.activityName }} · {{ item.agendaName }}</RouterLink><small>{{ item.projectName }} · {{ new Date(item.startsAt).toLocaleDateString(dateLocale()) }} · {{ state(item) }}</small></li>
      </ul>
      <p v-else-if="!error">{{ $t("尚未关联活动。") }}</p>
      <ArtForm v-if="writableTargets.length" @submit.prevent="link">
        <label>{{ $t("关联到讲师的议程") }}<ArtSelect v-model="target" :disabled="busy"><option value="">{{ $t("选择活动与议程") }}</option><option v-for="item in writableTargets" :key="item.agendaId" :value="item.agendaId">{{ item.projectName }} / {{ item.activityName }} / {{ item.agendaName }}</option></ArtSelect></label>
        <button class="secondary-action" :disabled="busy || !target">{{ $t("关联此版本") }}</button>
      </ArtForm>
    </section>
  </div>
</template>

<style scoped>
/* 历史和关联在文件行内展开，不叠加弹窗；状态与授课确认分别展示。 */
.courseware-usage { margin-top: 8px; }
.usage-body { padding: 12px 0; font-size: .875rem; }
.usage-body ul { padding: 0; margin: 0; list-style: none; }
.usage-body li { padding: 8px 0; }
.usage-body small { display: block; margin-top: 4px; color: var(--rs-text-secondary, #667085); line-height: 1.5; }
.usage-body a { color: var(--rs-primary, #2563eb); text-underline-offset: 3px; }
.usage-body form { display: grid; gap: 8px; margin-top: 12px; }
.usage-body label { display: grid; gap: 6px; }
.usage-body select { width: 100%; min-width: 0; padding: 8px; border: 1px solid var(--rs-border, #d0d5dd); background: var(--rs-surface, white); color: inherit; border-radius: 6px; }
.usage-body button { justify-self: start; }
[role="alert"] { color: var(--rs-danger, #b42318); }
</style>
