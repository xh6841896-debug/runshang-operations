<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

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
function date(value: string) { return new Date(value).toLocaleString(dateLocale(), { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }); }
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
    <p v-if="loading" class="participant-state" role="status">{{ $t("正在识别…") }}</p>
    <template v-else-if="binding || checkin">
      <!-- 显示当前办理阶段，结果页保留活动锚点，不把参会人带入员工系统。 -->
      <nav class="participant-progress" :aria-label="$t('参与流程')"><a href="#participant-event">{{ $t("活动信息") }}</a><span :aria-current="!binding?.mine && checkin?.phase !== 'RECORDED' ? 'step' : undefined">{{ $t("本人确认") }}</span><span :aria-current="binding?.mine || checkin?.phase === 'RECORDED' ? 'step' : undefined">{{ $t("办理结果") }}</span></nav>
      <header id="participant-event" class="participant-event"><span>{{ isBinding ? $t("确认报名身份") : checkin?.node }}</span><h1>{{ binding?.activity || checkin?.activity }}</h1><p v-if="checkin">{{ date(checkin.startsAt) }} — {{ date(checkin.endsAt) }}</p></header>
      <div v-if="!configured" class="participant-state" role="status">{{ $t("微信绑定尚未开通") }}</div>
      <div v-else-if="!identified" class="participant-state"><p>{{ inWechat() ? $t("请重新识别微信身份") : $t("请在微信中打开此页面") }}</p><button v-if="inWechat()" class="participant-button" @click="recognize">{{ $t("微信识别") }}</button></div>
      <template v-else-if="isBinding && binding">
        <div v-if="binding.mine" ref="feedback" class="participant-state participant-success" tabindex="-1" role="status"><svg class="participant-check" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 24 8 8 15-16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>{{ confirmedNow ? $t("绑定成功") : $t("已绑定本人微信") }}</h2><p>{{ binding.name }}</p><small>{{ binding.rosterStatus === 'PENDING' ? $t("报名待审核") : $t("现场扫码即可确认签到") }}</small><a class="participant-back" href="#participant-event">{{ $t("返回活动信息") }}</a></div>
        <div v-else-if="binding.bound || !binding.accepting" class="participant-state" role="status">{{ binding.bound ? $t("该报名信息已绑定其他微信，请联系工作人员") : $t("当前报名信息不能绑定微信") }}</div>
        <div v-else class="participant-details"><p class="participant-instruction">{{ $t("请核对以下报名信息，确认后将绑定当前微信。") }}</p><h2>{{ binding.name }}</h2><p>{{ binding.enterprise }}</p><button class="participant-button" :disabled="sending" @click="confirm">{{ sending ? $t("正在绑定…") : $t("确认是本人，绑定微信") }}</button></div>
      </template>
      <template v-else-if="checkin">
        <div v-if="checkin.phase === 'RECORDED'" ref="feedback" class="participant-state participant-success" tabindex="-1" role="status"><svg class="participant-check" viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 24 8 8 15-16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><h2>{{ recordIsCheckin ? (confirmedNow ? $t("签到成功") : $t("已签到")) : $t("已有签到登记") }}</h2><p>{{ checkin.name }}</p><small v-if="checkin.checkedAt">{{ date(checkin.checkedAt) }}</small><a class="participant-back" href="#participant-event">{{ $t("返回活动信息") }}</a></div>
        <div v-else-if="checkin.phase === 'READY'" class="participant-details"><p class="participant-instruction">{{ $t("请核对本人信息，确认后登记本次签到。") }}</p><h2>{{ checkin.name }}</h2><p>{{ checkin.enterprise }}</p><button class="participant-button" :disabled="sending" @click="confirm">{{ sending ? $t("正在签到…") : $t("确认签到") }}</button></div>
        <div v-else class="participant-state" role="status"><p>{{ $t($t(phaseText[checkin.phase]) || $t("暂时无法签到")) }}</p></div>
      </template>
    </template>
    <h1 v-if="!loading && !binding && !checkin" class="participant-unavailable">{{ $t("暂时无法打开参与页面") }}</h1>
    <p v-if="error" ref="feedback" class="participant-error" tabindex="-1" role="alert">{{ $t(error) }}</p>
    <button v-if="!loading && !binding && !checkin" class="participant-button" @click="load">{{ $t("重新加载") }}</button>
  </PublicParticipantShell>
</template>
<style scoped>
/* 单列参会办理按活动、身份、结果排列，明确确认动作；GET 和微信回跳都不会自动登记。 */
.participant-progress { display:flex; flex-wrap:wrap; gap:20px; margin:0 0 30px; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); }.participant-progress a { color:inherit; text-decoration:none; }.participant-progress [aria-current] { color:var(--rs-text); font-weight:600; }
.participant-event { margin-bottom:32px; scroll-margin-top:24px; }.participant-event>span { display:block; margin-bottom:8px; color:var(--rs-text-secondary); font-size:14px; }.participant-event h1 { margin:0; font-size:28px; font-weight:650; line-height:1.35; letter-spacing:-.035em; overflow-wrap:anywhere; }.participant-event>p { margin:14px 0 0; color:var(--rs-text-secondary); font-size:14px; line-height:1.8; font-variant-numeric:tabular-nums; }
.participant-details { padding:24px; background:#f7f8f5; border-radius:5px; }.participant-details h2 { margin:24px 0 6px; font-size:24px; font-weight:600; }.participant-details p { color:var(--rs-text-secondary); font-size:14px; line-height:1.7; margin:0; }.participant-details .participant-instruction { color:var(--rs-text); }
.participant-button { display:block; width:100%; min-height:48px; margin-top:28px; padding:12px 16px; border:0; border-radius:5px; background:var(--rs-primary); color:#fff; font:inherit; font-size:15px; font-weight:500; cursor:pointer; transition:background 180ms,transform 180ms; }.participant-button:hover:not(:disabled) { background:var(--rs-primary-hover); }.participant-button:active:not(:disabled) { transform:scale(.99); }.participant-button:disabled { opacity:.45; cursor:default; }.participant-button:focus-visible,.participant-back:focus-visible,.participant-progress a:focus-visible { outline:3px solid var(--rs-primary); outline-offset:3px; }
.participant-state { display:grid; justify-items:start; gap:16px; padding:28px 0; line-height:1.7; }.participant-state h2,.participant-state p { margin:0; }.participant-state h2 { color:var(--rs-text); font-size:26px; font-weight:600; letter-spacing:-.02em; }.participant-success { color:var(--rs-secondary); }.participant-check { display:block; margin-bottom:8px; }.participant-state small { color:var(--rs-text-secondary); font-size:14px; font-variant-numeric:tabular-nums; }.participant-back { display:inline-flex; align-items:center; min-height:44px; margin-top:8px; color:var(--rs-text); font-size:14px; text-underline-offset:4px; }.participant-error { margin:20px 0 0; padding:12px; color:var(--rs-danger); background:#fdebec; border-radius:5px; font-size:14px; line-height:1.7; }.participant-unavailable { margin:28px 0; font-size:25px; line-height:1.4; letter-spacing:-.02em; }
@media(max-width:420px) { .participant-progress { gap:16px; margin-bottom:24px; font-size:var(--rs-font-size-body); }.participant-event h1 { font-size:23px; }.participant-details { padding:20px 16px; }.participant-state h2 { font-size:23px; } }
@media(prefers-reduced-motion:reduce) { .participant-button { transition:none; } }
/* 微信身份确认与签到沿用原判断和确认后提交；黑白层级只区分活动、本人资料及最终回执。 */
.participant-progress { margin-bottom:24px; gap:16px; }
.participant-progress a,.participant-back { color:#0070f3; }
.participant-event { margin-bottom:24px; padding-bottom:24px; border-bottom:1px solid var(--rs-border); }
.participant-event h1 { font-size:26px; letter-spacing:-.025em; }
.participant-event>span,.participant-event>p { font-size:var(--rs-font-size-body); }
.participant-details { padding:24px; border:1px solid var(--rs-border); border-radius:6px; background:#fafafa; }
.participant-details h2 { margin-top:22px; font-size:22px; }
.participant-button { border-radius:6px; font-size:14px; }
.participant-success { color:var(--rs-text); }
.participant-state { gap:14px; padding:20px 0; }
.participant-state h2 { font-size:24px; }
.participant-state small { font-size:var(--rs-font-size-body); }
.participant-error { border:1px solid #fecaca; background:#fff5f5; border-radius:6px; }
.participant-button:focus-visible,.participant-back:focus-visible,.participant-progress a:focus-visible { outline:2px solid #0070f3; outline-offset:3px; }
@media(max-width:420px) { .participant-event h1,.participant-state h2 { font-size:23px; }.participant-details { padding:20px 16px; } }
</style>
