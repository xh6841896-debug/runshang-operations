<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ApiError } from "../api/http";
import { authorized, beginWechat, inWechat, mayAutoAuthorize, participantApi, type BindingView, type CheckInView } from "../api/participants";
import PublicParticipantShell from "../components/PublicParticipantShell.vue";

/** 绑定和签到均先确认后 POST；异步响应不能串到另一个个人链接或签到节点，页面只展示本人资料。 */
const route = useRoute(), loading = ref(true), sending = ref(false), error = ref("");
const binding = ref<BindingView>(), checkin = ref<CheckInView>(), confirmedNow = ref(false);
const feedback = ref<HTMLElement>();
let version = 0;
const isBinding = computed(() => route.name === "public-binding");
const configured = computed(() => (binding.value || checkin.value)?.configured);
const identified = computed(() => (binding.value || checkin.value)?.identified);
const recordIsCheckin = computed(() => ["PRESENT", "LATE", "MAKEUP", "EARLY"].includes(checkin.value?.attendanceStatus || ""));
const phaseText: Record<string, string> = { UNBOUND: "请先打开个人报名确认链接绑定微信", PENDING: "报名待审核", NOT_ELIGIBLE: "当前不在正式名单中", NOT_STARTED: "签到尚未开始", CLOSED: "签到已关闭" };
function date(value: string) { return new Date(value).toLocaleString("zh-CN", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }); }
function recognize() { if (inWechat()) beginWechat(isBinding.value ? "binding" : "checkin", String(route.params.token)); }
async function load() {
  const current = ++version, token = String(route.params.token), bind = isBinding.value;
  loading.value = true; error.value = "";
  try {
    const data = bind ? await participantApi.binding(token) : await participantApi.checkin(token);
    if (current !== version) return;
    if (bind) binding.value = data as BindingView; else checkin.value = data as CheckInView;
    if (data.identified) authorized();
    else if (data.configured && inWechat() && mayAutoAuthorize()) { recognize(); return; }
  } catch (cause) { if (current === version) error.value = cause instanceof ApiError ? cause.message : "页面加载失败，请重试"; }
  finally { if (current === version) loading.value = false; }
}
async function confirm() {
  if (sending.value) return;
  const current = version, token = String(route.params.token), bind = isBinding.value;
  sending.value = true; error.value = "";
  try {
    const data = bind ? await participantApi.bind(token) : await participantApi.confirm(token);
    if (current !== version) return;
    if (bind) binding.value = data as BindingView; else checkin.value = data as CheckInView;
    confirmedNow.value = true; await nextTick(); feedback.value?.focus();
  } catch (cause) { if (current === version) error.value = cause instanceof ApiError ? cause.message : "提交未确认，请重试"; }
  finally { if (current === version) sending.value = false; }
}
watch(() => route.fullPath, () => { binding.value = undefined; checkin.value = undefined; confirmedNow.value = false; sending.value = false; void load(); }, { immediate: true });
watch(error, async value => { if (value) { await nextTick(); feedback.value?.focus(); } });
onBeforeUnmount(() => { version++; });
</script>
<template>
  <PublicParticipantShell :busy="loading || sending">
    <p v-if="loading" class="participant-state" role="status">正在识别…</p>
    <template v-else-if="binding || checkin">
      <header class="participant-event"><span>{{ isBinding ? '确认报名身份' : checkin?.node }}</span><h1>{{ binding?.activity || checkin?.activity }}</h1><p v-if="checkin">{{ date(checkin.startsAt) }} — {{ date(checkin.endsAt) }}</p></header>
      <div v-if="!configured" class="participant-state" role="status">微信绑定尚未开通</div>
      <div v-else-if="!identified" class="participant-state"><p>{{ inWechat() ? '请重新识别微信身份' : '请在微信中打开此页面' }}</p><button v-if="inWechat()" class="participant-button" @click="recognize">微信识别</button></div>
      <template v-else-if="isBinding && binding">
        <div v-if="binding.mine" ref="feedback" class="participant-state participant-success" tabindex="-1" role="status"><svg class="participant-check" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 24 8 8 15-16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>{{ confirmedNow ? '绑定成功' : '已绑定本人微信' }}</h2><p>{{ binding.name }}</p><small>{{ binding.rosterStatus === 'PENDING' ? '报名待审核' : '现场扫码即可确认签到' }}</small></div>
        <div v-else-if="binding.bound || !binding.accepting" class="participant-state" role="status">{{ binding.bound ? '该报名信息已绑定其他微信，请联系工作人员' : '当前报名信息不能绑定微信' }}</div>
        <div v-else class="participant-details"><h2>{{ binding.name }}</h2><p>{{ binding.enterprise }}</p><button class="participant-button" :disabled="sending" @click="confirm">{{ sending ? '正在绑定…' : '确认是本人，绑定微信' }}</button></div>
      </template>
      <template v-else-if="checkin">
        <div v-if="checkin.phase === 'RECORDED'" ref="feedback" class="participant-state participant-success" tabindex="-1" role="status"><svg class="participant-check" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 24 8 8 15-16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>{{ recordIsCheckin ? (confirmedNow ? '签到成功' : '已签到') : '已有签到登记' }}</h2><p>{{ checkin.name }}</p><small v-if="checkin.checkedAt">{{ date(checkin.checkedAt) }}</small></div>
        <div v-else-if="checkin.phase === 'READY'" class="participant-details"><h2>{{ checkin.name }}</h2><p>{{ checkin.enterprise }}</p><button class="participant-button" :disabled="sending" @click="confirm">{{ sending ? '正在签到…' : '确认签到' }}</button></div>
        <div v-else class="participant-state" role="status"><p>{{ phaseText[checkin.phase] || '暂时无法签到' }}</p></div>
      </template>
    </template>
    <p v-if="error" ref="feedback" class="participant-error" tabindex="-1" role="alert">{{ error }}</p>
    <button v-if="!loading && !binding && !checkin" class="participant-button" @click="load">重新加载</button>
  </PublicParticipantShell>
</template>
<style scoped>
/* 单列确认页保留清晰焦点、提交中状态和足够点击面积；不在 GET 或授权回跳时自动登记签到。 */
.participant-event{padding-bottom:24px;border-bottom:1px solid var(--rs-border);margin-bottom:24px}.participant-event span{font-size:13px;font-weight:700;color:var(--rs-primary)}.participant-event h1{margin:10px 0;font-size:25px;line-height:1.4;overflow-wrap:anywhere}.participant-event p,.participant-details p{color:var(--rs-text-secondary);font-size:14px;line-height:1.6}.participant-details h2{font-size:22px;margin:0}.participant-button{display:block;width:100%;min-height:48px;margin-top:24px;padding:12px 16px;border:0;border-radius:9px;background:var(--rs-primary);color:white;font:inherit;font-weight:600;cursor:pointer;transition:background 160ms,transform 160ms}.participant-button:hover{background:var(--rs-primary-hover)}.participant-button:active{transform:scale(.99)}.participant-button:disabled{opacity:.6;cursor:default}.participant-button:focus-visible{outline:3px solid var(--rs-primary);outline-offset:3px}.participant-state{display:grid;justify-items:center;gap:12px;padding:32px 0;text-align:center;line-height:1.6}.participant-state h2,.participant-state p{margin:0}.participant-success{color:var(--rs-secondary)}.participant-check{display:block}.participant-state small{color:var(--rs-text-secondary)}.participant-error{margin:20px 0 0;color:var(--rs-danger);font-size:14px;line-height:1.6}
</style>
