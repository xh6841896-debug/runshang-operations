<script setup lang="ts">
import { useFormExit } from "../../composables/useFormExit";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { onMounted, ref, watch } from "vue";
import { useFormDraft } from "../../composables/useFormDraft";
import FormDraftNotice from "../FormDraftNotice.vue";
import { apiRequest } from "../../api/http";
import { activityTypeName, activityDelivery, deliveryModes, localDateTime, type Activity } from "../../api/activities";
import ResourcePicker from "./ResourcePicker.vue";
import RegionPicker from "../RegionPicker.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 活动开始、结束和报名截止均精确到分钟；场地只提供一个入口，历史保障与场地补充资料随编辑保留。 */
const props = defineProps<{ projectId: string; defaultRegion?: string; item?: Activity; copy?: boolean }>();
const emit = defineEmits<{ close: []; saved: [id: string] }>();
const item = props.item;
const form = ref({ name: props.copy && item ? `${item.name}（副本）` : item?.name || "", kind: activityTypeName(item?.kind || "集中培训"), deliveryMode: activityDelivery(item), startsAt: localDateTime(item?.starts_at), endsAt: localDateTime(item?.ends_at), region: item?.region ?? props.defaultRegion ?? "", capacity: (item?.capacity ?? null) as number | string | null, rosterDeadline: localDateTime(item?.roster_deadline), venueId: item?.venue_id || null, venueDetails: item?.venue_details || "", logistics: item?.logistics || "", meetingUrl: item?.meeting_url || "", revision: item?.revision || 0 });
const busy = ref(false), error = ref("");
const { requestClose } = useFormExit(() => form.value, () => emit("close"));
// 编辑、复制和新建草稿分别保存；复制时只平移尚未手工改动的日期。
const keepLecturers = ref(true);
let automaticDeadline = form.value.rosterDeadline;
const originalDuration = item ? new Date(item.ends_at).getTime() - new Date(item.starts_at).getTime() : 0;
watch(() => form.value.startsAt, (next, previous) => {
  if (!props.copy || !previous || !next || !originalDuration) return;
  const offset = new Date(next).getTime() - new Date(previous).getTime();
  if (!Number.isFinite(offset)) return;
  const previousEnd = localDateTime(new Date(new Date(previous).getTime() + originalDuration).toISOString());
  if (form.value.endsAt === previousEnd) form.value.endsAt = localDateTime(new Date(new Date(next).getTime() + originalDuration).toISOString());
  if (automaticDeadline && form.value.rosterDeadline === automaticDeadline) {
    automaticDeadline = localDateTime(new Date(new Date(automaticDeadline).getTime() + offset).toISOString());
    form.value.rosterDeadline = automaticDeadline;
  }
});
const draft = useFormDraft({
  key: () => props.copy && item ? `activity-copy:${props.projectId}:${item.id}` : item ? `activity-edit:${props.projectId}:${item.id}` : `activity-new:${props.projectId}`,
  value: () => ({ ...form.value, keepLecturers: keepLecturers.value }),
  apply: value => { const { keepLecturers: keep, ...fields } = value; form.value = fields; keepLecturers.value = keep !== false; },
});
onMounted(draft.load);
async function closeForm() { await draft.flush(); if (draft.isSaved()) emit("close"); else await requestClose(); }
async function save() {
  if (busy.value) return; busy.value = true; error.value = "";
  try {
    const venueId = form.value.venueId;
    const venueDetails = venueId ? (venueId === item?.venue_id ? item?.venue_details || "" : "") : form.value.venueDetails;
    const id = await apiRequest<string>(`/projects/${props.projectId}/activities${props.copy && item ? `/${item.id}/copy?keepLecturers=${keepLecturers.value}` : item ? `/${item.id}` : ""}`, { method: item && !props.copy ? "PUT" : "POST", body: JSON.stringify({ ...form.value, venueId, venueDetails, capacity: form.value.capacity === null || form.value.capacity === "" ? null : Number(form.value.capacity), startsAt: new Date(form.value.startsAt).toISOString(), endsAt: new Date(form.value.endsAt).toISOString(), rosterDeadline: form.value.rosterDeadline ? new Date(form.value.rosterDeadline).toISOString() : null }) });
    await draft.clear();
    emit("saved", id);
  } catch (cause) { error.value = formFeedback.message(cause, "活动保存失败，请检查日期。"); }
  finally { busy.value = false; }
}
</script>
<template>
  <el-dialog :before-close="closeForm" :model-value="true" :title="copy ? '复制活动计划' : item ? '编辑活动' : '新建活动'" width="min(720px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form v-field-errors="formFeedback" class="identity-form" @submit.prevent="save">
      <FormDraftNotice :draft="draft" />
      <label v-if="copy" class="identity-checkbox"><input v-model="keepLecturers" type="checkbox" />保留原讲师安排（仍检查时间冲突）</label>
      <p v-if="error" role="alert" class="identity-error">{{ error }}</p>
      <label>活动名称<input name="name" v-model="form.name" required maxlength="160" /></label>
      <div class="identity-fields">
        <label>活动类型<input name="kind" v-model="form.kind" list="activity-kind-options" maxlength="100" /><datalist id="activity-kind-options"><option value="集中培训" /><option value="上门辅导" /><option value="交流研讨" /><option value="项目会议" /></datalist></label>
        <label>举办方式<select name="deliveryMode" v-model="form.deliveryMode"><option v-for="(label, value) in deliveryModes" :key="value" :value="value">{{ label }}</option></select></label>
        <label>开始时间<input name="startsAt" v-model="form.startsAt" type="datetime-local" step="60" required /></label>
        <label>结束时间<input name="endsAt" v-model="form.endsAt" :min="form.startsAt || undefined" type="datetime-local" step="60" required /></label>
      </div>
      <label v-if="['ONLINE','HYBRID'].includes(form.deliveryMode)">会议 / 直播链接<input name="meetingUrl" v-model="form.meetingUrl" type="url" maxlength="1000" placeholder="https://" /></label>
      <!-- 地点与报名限制直接填写，不再通过折叠或地点模式切换才能录入。 --><div class="identity-form">
        <label>地区<RegionPicker name="region" v-model="form.region" /></label>
        <div class="identity-fields"><label>人数上限<input name="capacity" v-model.number="form.capacity" type="number" min="0" max="100000" placeholder="不限" /></label><label>名单收集截止<input name="rosterDeadline" v-model="form.rosterDeadline" :max="form.startsAt || undefined" type="datetime-local" step="60" /></label></div>
        <ResourcePicker name="venueId" :project-id="projectId" v-if="form.deliveryMode !== 'ONLINE'" v-model="form.venueId" kind="VENUE" label="地点" />
        <label v-if="form.deliveryMode !== 'ONLINE' && !form.venueId">地点名称 / 地址<input name="venueDetails" v-model="form.venueDetails" maxlength="2000" /></label>
      </div>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="closeForm">取消</button><button class="primary-action" :disabled="busy">{{ busy ? '保存中…' : '保存并安排议程' }}</button></div>
    </form>
  </el-dialog>
</template>
