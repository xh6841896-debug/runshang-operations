<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale, translateUi } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import brandLogo from "../assets/company-logo.png";
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ApiError } from "../api/http";
import { registrationApi, type PublicActivity, type RegistrationPerson, type RegistrationReceipt } from "../api/registration";
import { authorized, beginWechat, inWechat, mayAutoAuthorize } from "../api/participants";
import { coreFields, defaultRegistration, registrationStyle, type Answer, type Answers, type RegistrationField } from "../api/registration-pages";
import RegistrationFieldInput from "../components/projects/RegistrationFieldInput.vue";

/** 手机报名不恢复员工会话或进入后台；个人资料仅用于当前活动，不写入浏览器持久存储。 */
const route = useRoute();
const activity = ref<PublicActivity>(), receipt = ref<RegistrationReceipt>(), loading = ref(true), sending = ref(false);
const error = ref(""), enterprise = ref(""), consent = ref(false);
const outdated = ref(false);
const checkingReceipt = ref(false), uncertain = ref(false);
const people = ref<Array<RegistrationPerson & { key: number }>>([{ key: 1, name: "", phone: "", position: "" }]);
const formElement = ref<HTMLFormElement>(), errorElement = ref<HTMLParagraphElement>();
const successElement = ref<HTMLDivElement>();
const registrationMode = ref<"self" | "delegate">("self"), selfKey = ref(1);
// 自定义答案只在当前报名页内存中保存；提交时绑定发布版本，过期表单由服务端明确拒绝。
const enterpriseAnswers = ref<Answers>({}), personAnswers = ref<Record<number, Answers>>({});
const design = computed(() => activity.value?.design?.definition || defaultRegistration());
const enterpriseFields = computed(() => design.value.fields.filter(f => f.scope === "ENTERPRISE"));
const personFields = computed(() => design.value.fields.filter(f => f.scope === "PERSON"));
const pageStyle = computed(() => ({ ...registrationStyle(design.value), "--rs-primary": design.value.primaryColor }));
function personValue(person: RegistrationPerson & { key: number }, field: RegistrationField): Answer { return ["name","phone","position"].includes(field.id) ? person[field.id as keyof RegistrationPerson] : personAnswers.value[person.key]?.[field.id] || (field.type === "CHECKBOX" ? [] : ""); }
function setPerson(person: RegistrationPerson & { key: number }, field: RegistrationField, value: Answer) { if (["name","phone","position"].includes(field.id)) person[field.id as keyof RegistrationPerson] = String(value); else (personAnswers.value[person.key] ||= {})[field.id] = value; }
function customAnswers(scope: "ENTERPRISE" | "PERSON", values: Answers) { return Object.fromEntries(design.value.fields.filter(f => f.scope === scope && !coreFields.has(f.id)).map(f => [f.id, values[f.id] || (f.type === "CHECKBOX" ? [] : "")])); }
let nextKey = 2, submissionId = "", submittedPayload = "", contextVersion = 0;
const receiptLifetime = 24 * 60 * 60 * 1000;
// 标签页刷新只恢复短期随机凭证。姓名、手机号、答案和回执正文均不写入浏览器存储。
function storeReceiptKey(token: string, id: string) {
  try {
    const key = `runshang-registration:${token}`;
    if (id) sessionStorage.setItem(key, JSON.stringify({ id, expires: Date.now() + receiptLifetime }));
    else sessionStorage.removeItem(key);
  } catch { /* 浏览器禁用存储时，当前页仍可核查结果和重试。 */ }
}
function restoreReceiptKey(token: string): string {
  try {
    const saved = JSON.parse(sessionStorage.getItem(`runshang-registration:${token}`) || "null");
    if (saved && typeof saved.id === "string" && Date.now() < saved.expires) return saved.id;
    storeReceiptKey(token, "");
  } catch { /* 无法读取的凭证不用于查询。 */ }
  return "";
}
function showReceipt(result: RegistrationReceipt) {
  receipt.value = result; error.value = ""; uncertain.value = false;
  enterprise.value = ""; people.value = []; consent.value = false; enterpriseAnswers.value = {}; personAnswers.value = {};
}
function startAnotherRegistration() {
  // 同一企业超过单批人数时可继续报名，明确开始下一批才清除上一笔恢复凭证。
  storeReceiptKey(String(route.params.token), "");
  submissionId = ""; submittedPayload = ""; receipt.value = undefined;
  const key = nextKey++; people.value = [{ key, name: "", phone: "", position: "" }]; selfKey.value = key; registrationMode.value = "self";
}
async function checkReceipt() {
  if (!submissionId || checkingReceipt.value) return;
  const version = contextVersion, token = String(route.params.token);
  checkingReceipt.value = true;
  try {
    const result = await registrationApi.receipt(token, submissionId);
    if (version !== contextVersion) return;
    if (result) showReceipt(result);
    else error.value = "暂未查到报名结果，可使用同一编号重试";
  } catch (cause) {
    if (version === contextVersion) error.value = cause instanceof ApiError && cause.status < 500
      ? cause.message : "暂时无法确认报名结果，请恢复网络后查询或重试";
  } finally {
    if (version === contextVersion) checkingReceipt.value = false;
  }
}
function date(value: string) { return new Date(value).toLocaleString(dateLocale(), { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }); }
async function load() {
  const version = ++contextVersion, token = String(route.params.token);
  loading.value = true; error.value = "";
  try {
    const result = await registrationApi.activity(token); if (version !== contextVersion) return;
    activity.value = result;
    outdated.value = false;
    // 启用公众号后先验证本人微信再展示表单，不在浏览器缓存待提交的姓名或手机号。
    if (result.wechatIdentified) authorized();
    else if (result.wechatEnabled && result.wechatConfigured && result.accepting && inWechat() && mayAutoAuthorize()) { beginWechat("registration", token); return; }
    if (submissionId && (!result.wechatEnabled || result.wechatIdentified)) await checkReceipt();
  }
  catch (cause) { if (version === contextVersion) error.value = cause instanceof ApiError ? cause.message : "页面加载失败，请重试"; }
  finally { if (version === contextVersion) loading.value = false; }
}
function addPerson() { if (people.value.length < 20) people.value.push({ key: nextKey++, name: "", phone: "", position: "" }); }
async function submit() {
  if (sending.value || checkingReceipt.value || !activity.value?.accepting || !formElement.value?.reportValidity()) return;
  const participants = people.value.map(p => ({ name: p.name.trim(), phone: p.phone.trim(), position: p.position.trim() }));
  error.value = "";
  if (!enterprise.value.trim() || participants.some(p => !p.name)) { error.value = "请填写企业名称和参会人姓名"; return; }
  if (new Set(participants.map(p => p.phone)).size !== participants.length) { error.value = "参会人手机号不能重复"; return; }
  const selfIndex = activity.value.wechatEnabled && registrationMode.value === "self" ? people.value.findIndex(p => p.key === selfKey.value) : undefined;
  if (selfIndex !== undefined && selfIndex < 0) { error.value = "请选择本人参会信息"; return; }
  const custom = activity.value.design ? { version: activity.value.design.version, data: { enterprise: customAnswers("ENTERPRISE", enterpriseAnswers.value), participants: people.value.map(p => customAnswers("PERSON", personAnswers.value[p.key] || {})) } } : undefined;
  const payload = JSON.stringify({ enterpriseName: enterprise.value.trim(), participants, selfIndex, custom });
  // 不确定结果时即使重新填写也使用原编号；服务端会拦截对已提交内容的修改。
  if (!submissionId || (!uncertain.value && payload !== submittedPayload)) submissionId = newSubmissionId();
  submittedPayload = payload;
  sending.value = true;
  const version = contextVersion, token = String(route.params.token);
  storeReceiptKey(token, submissionId);
  try {
    const result = await registrationApi.submit(token, { submissionId, enterpriseName: enterprise.value.trim(), participants, consent: consent.value, selfIndex, custom });
    if (version !== contextVersion) return;
    showReceipt(result);
  } catch (cause) {
    if (version !== contextVersion) return;
    if (!(cause instanceof ApiError) || cause.status >= 500 || cause.status < 400 || cause.code === "REGISTRATION_CHANGED") {
      uncertain.value = true;
      await checkReceipt();
    } else {
      error.value = cause.message;
      if (!uncertain.value && cause.status !== 429) storeReceiptKey(token, "");
      if (cause.code === "REGISTRATION_PAGE_CHANGED") outdated.value = true;
      if (["REGISTRATION_CLOSED", "REGISTRATION_UNAVAILABLE"].includes(cause.code) && activity.value) activity.value.accepting = false;
    }
  } finally { if (version === contextVersion) sending.value = false; }
}
function newSubmissionId() {
  // 内网 HTTP 预览不支持 randomUUID 时，仍使用浏览器密码学随机源，避免 Math.random 充当凭证。
  const bytes = crypto.getRandomValues(new Uint8Array(16)); bytes[6] = (bytes[6]! & 15) | 64; bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
async function copyBinding(url: string) {
  try { await navigator.clipboard.writeText(url); }
  catch { error.value = "请长按下方链接复制"; }
}
// 路由切换时清空上一活动的资料，慢响应不能覆盖另一个活动的表单或报名结果。
watch(() => route.params.token, () => {
  activity.value = undefined; receipt.value = undefined; enterprise.value = ""; consent.value = false; sending.value = false;
  checkingReceipt.value = false; outdated.value = false;
  enterpriseAnswers.value = {}; personAnswers.value = {};
  const key = nextKey++; people.value = [{ key, name: "", phone: "", position: "" }]; selfKey.value = key; registrationMode.value = "self";
  submissionId = restoreReceiptKey(String(route.params.token)); uncertain.value = !!submissionId;
  submittedPayload = ""; void load();
}, { immediate: true });
watch(error, async value => { if (value) { await nextTick(); errorElement.value?.focus(); } });
watch(receipt, async value => { if (value) { await nextTick(); successElement.value?.focus(); } });
// 活动名称只进入文字标题；切换报名码时先清空旧名称，不能沿用前一个活动或系统品牌。
watch(()=>activity.value?.name,name=>{document.title=name||translateUi('活动报名');},{immediate:true});
onBeforeUnmount(() => { contextVersion++; });
</script>

<template>
  <main class="public-registration configured-registration" :style="pageStyle" :class="{ 'plain-registration': design.layout === 'plain' }">
    <header v-if="design.showLogo" class="registration-brand"><img :src="brandLogo" width="5398" height="1506" :alt="$t('润商网络')" /><span>{{ $t("活动报名") }}</span></header>
    <section class="registration-card" :aria-busy="loading || sending">
      <div v-if="loading" class="registration-state" role="status">{{ $t("正在加载活动…") }}</div>
      <template v-else-if="activity">
        <!-- 公开报名按活动、资料、回执单列展开；仅调整呈现，不改变微信授权和资料提交边界。 -->
        <nav class="registration-progress" :aria-label="$t('报名流程')"><a href="#registration-event">{{ $t("活动信息") }}</a><span :aria-current="!receipt ? 'step' : undefined">{{ $t("填写资料") }}</span><span :aria-current="receipt ? 'step' : undefined">{{ $t("提交结果") }}</span></nav>
        <div class="registration-body">
        <header id="registration-event" class="registration-event"><h1>{{ design.title || activity.name }}</h1><p v-if="design.intro" class="registration-intro">{{ design.intro }}</p><dl v-if="design.showEventInfo"><div><dt>{{ $t("活动时间") }}</dt><dd>{{ date(activity.startsAt) }}<br />{{ $t("至 ") }}{{ date(activity.endsAt) }}</dd></div><div v-if="activity.region"><dt>{{ $t("活动地区") }}</dt><dd>{{ activity.region }}</dd></div><div><dt>{{ $t("报名截止") }}</dt><dd>{{ date(activity.deadline) }}</dd></div></dl><p class="registration-privacy">{{ design.notice }}</p></header>
        <section class="registration-content" :aria-label="$t('报名办理')">
        <div v-if="receipt" ref="successElement" class="registration-state registration-success" role="status" tabindex="-1">
          <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 24 8 8 15-16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <h2>{{ $t("报名成功") }}</h2><p>{{ receipt.participants }}{{ $t(" 位参会人 · 待核验") }}</p><small>{{ $t("报名编号") }}：{{ receipt.number }}</small><small>{{ date(receipt.submittedAt) }}</small><p class="registration-result-note">{{ design.successMessage }}</p><a class="registration-back" href="#registration-event">{{ $t("返回活动信息") }}</a>
          <div v-if="receipt.bindingLinks?.length" class="registration-binding-links"><div v-for="card in receipt.bindingLinks" :key="card.rosterId"><strong>{{ card.name }}</strong><span v-if="card.bound">{{ $t("微信已绑定") }}</span><template v-else><button type="button" @click="copyBinding(card.url)">{{ $t("复制个人确认链接") }}</button><a :href="card.url">{{ card.url }}</a></template></div><p v-if="error" class="registration-error" role="alert">{{ $t(error) }}</p></div>
          <button v-if="activity.accepting" type="button" class="registration-add" @click="startAnotherRegistration">{{ $t("为其他参会人报名") }}</button>
        </div>
        <div v-else-if="activity.accepting && activity.wechatEnabled && (!activity.wechatConfigured || !activity.wechatIdentified)" class="registration-state"><h2>{{ activity.wechatConfigured ? $t("请使用微信报名") : $t("微信报名尚未开通") }}</h2><button v-if="activity.wechatConfigured && inWechat()" class="registration-add" @click="beginWechat('registration', String(route.params.token))">{{ $t("微信识别") }}</button></div>
        <form v-else-if="activity.accepting" ref="formElement" class="registration-form" @submit.prevent="submit">
          <div class="registration-form-heading"><h2>{{ $t("填写报名资料") }}</h2><p>{{ $t("支持为同一企业添加多位参会人。") }}</p></div>
          <div v-if="activity.wechatEnabled" class="registration-mode"><label><input v-model="registrationMode" type="radio" value="self" :disabled="sending" />{{ $t("本人报名") }}</label><label><input v-model="registrationMode" type="radio" value="delegate" :disabled="sending" />{{ $t("代他人报名") }}</label></div>
          <RegistrationFieldInput v-for="field in enterpriseFields" :key="field.id" :field="field" :name="field.id === 'enterpriseName' ? 'organization' : field.id" :model-value="field.id === 'enterpriseName' ? enterprise : enterpriseAnswers[field.id]" :disabled="sending" @update:model-value="field.id === 'enterpriseName' ? enterprise = String($event) : enterpriseAnswers[field.id] = $event" />
          <fieldset v-for="(person, index) in people" :key="person.key" :disabled="sending">
            <legend>{{ $t("参会人 ") }}{{ index + 1 }}</legend>
            <label v-if="activity.wechatEnabled && registrationMode === 'self'" class="registration-self"><input v-model="selfKey" type="radio" :value="person.key" :disabled="sending" />{{ $t("本人") }}</label>
            <div class="registration-person-fields"><RegistrationFieldInput v-for="field in personFields" :key="field.id" :field="field" :name="`person-${person.key}-${field.id}`" :model-value="personValue(person, field)" @update:model-value="setPerson(person, field, $event)" /></div>
            <button v-if="people.length > 1" type="button" class="registration-remove" :aria-label="$t('移除参会人{0}',[index + 1])" @click="people.splice(index, 1)">{{ $t("移除") }}</button>
          </fieldset>
          <button v-if="people.length < 20" type="button" class="registration-add" :disabled="sending" @click="addPerson">{{ $t("＋ 添加参会人") }}</button>
          <label class="registration-consent"><input v-model="consent" type="checkbox" required :disabled="sending" />{{ $t("同意将报名资料用于本次活动") }}</label>
          <p v-if="error" ref="errorElement" role="alert" tabindex="-1" class="registration-error">{{ $t(error) }}</p>
          <button v-if="outdated" type="button" class="registration-add" :disabled="sending" @click="load">{{ $t("刷新报名页面配置") }}</button>
          <p v-if="checkingReceipt" role="status">{{ $t("正在确认报名结果…") }}</p>
          <button v-else-if="uncertain" type="button" class="registration-add" :disabled="sending" @click="checkReceipt">{{ $t("查询报名结果") }}</button>
          <button class="registration-submit" :disabled="sending || checkingReceipt || !consent">{{ sending ? $t("正在提交…") : $t("提交报名") }}</button>
          <small class="registration-deadline">{{ $t("报名截止 ") }}{{ date(activity.deadline) }}</small>
        </form>
        <div v-else class="registration-state" role="status"><h2>{{ $t("报名已结束") }}</h2><p>{{ $t("如需咨询参会事宜，请联系活动工作人员。") }}</p><p v-if="error" role="alert" class="registration-error">{{ $t(error) }}</p><button v-if="uncertain" type="button" class="registration-add" :disabled="checkingReceipt" @click="checkReceipt">{{ $t("查询报名结果") }}</button></div>
        </section></div>
      </template>
      <div v-else class="registration-state"><h1>{{ $t("暂时无法报名") }}</h1><p role="alert" class="registration-error">{{ $t(error) }}</p><button class="registration-add" @click="load">{{ $t("重新加载") }}</button></div>
    </section>
  </main>
</template>

<style scoped>
/* 公开端使用独立黑白令牌，不继承员工偏好；资料仍只用于当前活动且不持久化到浏览器。 */
.public-registration { --rs-text:#171717; --rs-text-secondary:#666; --rs-border:#eaeaea; --rs-border-strong:#d4d4d4; --rs-primary:#171717; --rs-primary-hover:#333; --rs-primary-soft:#fafafa; --rs-danger:#c62828; min-height:100dvh; padding:32px 24px calc(32px + env(safe-area-inset-bottom)); background:#fff; color:var(--rs-text); font-family:var(--rs-font); font-size:14px; }
.registration-brand { display:flex; align-items:center; justify-content:space-between; gap:24px; max-width:1040px; margin:0 auto 48px; }.registration-brand img { width:168px; height:auto; max-width:65%; object-fit:contain; }.registration-brand>span { color:var(--rs-text-secondary); font-size:14px; }
.registration-card { max-width:1040px; margin:auto; }.registration-progress { display:flex; align-items:center; flex-wrap:wrap; gap:24px; margin-bottom:32px; color:var(--rs-text-secondary); font-size:14px; }.registration-progress a { color:inherit; text-decoration:none; }.registration-progress [aria-current] { color:var(--rs-text); font-weight:600; }.registration-progress span+span::before { content:"/"; margin-right:24px; color:#b7bab1; }
.registration-body { display:grid; grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr); gap:clamp(36px,7vw,100px); align-items:start; }.registration-event { padding:4px 0 0; scroll-margin-top:24px; }.registration-event h1 { margin:0 0 32px; font-size:32px; line-height:1.3; font-weight:650; letter-spacing:-.035em; overflow-wrap:anywhere; text-wrap:pretty; }.registration-event dl { display:grid; gap:22px; margin:0; }.registration-event dt { margin-bottom:6px; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); }.registration-event dd { margin:0; font-size:15px; line-height:1.8; font-variant-numeric:tabular-nums; }.registration-privacy { margin:32px 0 0; max-width:300px; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); line-height:1.8; }
.registration-content { min-width:0; padding:28px; background:#fff; border-radius:8px; }.registration-form { display:grid; gap:24px; }.registration-form-heading h2 { margin:0; font-size:22px; font-weight:600; letter-spacing:-.02em; }.registration-form-heading p { margin:8px 0 0; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); line-height:1.6; }
.registration-form label { display:grid; gap:8px; font-size:14px; font-weight:500; }.registration-form input:not([type=checkbox]):not([type=radio]) { width:100%; min-width:0; min-height:48px; border:1px solid var(--rs-border-strong); border-radius:5px; background:#fff; padding:12px; font:inherit; font-weight:400; color:var(--rs-text); transition:border-color 180ms,box-shadow 180ms; }.registration-form input:focus { outline:none; border-color:var(--rs-primary); outline:2px solid #26272426; outline-offset:2px; }.registration-form fieldset { position:relative; min-width:0; margin:0; padding:20px 0 0; border:0; border-top:1px solid var(--rs-border); }.registration-form legend { padding:0 12px 0 0; color:var(--rs-text); font-size:14px; font-weight:600; }.registration-person-fields { display:grid; grid-template-columns:1fr 1fr; gap:16px; }.registration-position { grid-column:1/-1; }.registration-remove { display:block; margin:8px -8px -8px auto; min-height:44px; padding:0 8px; border:0; background:transparent; color:var(--rs-text-secondary); font:inherit; font-size:var(--rs-font-size-body); cursor:pointer; }
.registration-add,.registration-submit { min-height:48px; border-radius:5px; font:inherit; font-size:14px; font-weight:500; cursor:pointer; transition:background 180ms,transform 180ms; }.registration-add { border:1px solid var(--rs-border-strong); background:#fff; color:var(--rs-text); padding:10px 16px; }.registration-submit { border:0; background:var(--rs-primary); color:#fff; }.registration-submit:hover:not(:disabled) { background:var(--rs-primary-hover); }.registration-add:hover:not(:disabled) { background:#f2f3ef; }.registration-add:active:not(:disabled),.registration-submit:active:not(:disabled) { transform:scale(.99); }.registration-submit:disabled,.registration-add:disabled { opacity:.45; cursor:default; }.registration-form .registration-consent { display:flex; align-items:center; gap:10px; min-height:44px; font-weight:400; font-size:var(--rs-font-size-body); line-height:1.6; }.registration-consent input { width:18px; height:18px; flex-shrink:0; accent-color:var(--rs-primary); }.registration-error { margin:0; padding:12px; color:var(--rs-danger); background:#fdebec; border-radius:5px; font-size:14px; line-height:1.6; }.registration-deadline { text-align:center; color:var(--rs-text-secondary); font-size:var(--rs-font-size-body); }
.registration-state { display:grid; justify-items:start; align-content:center; gap:16px; min-height:260px; padding:12px 0; line-height:1.7; }.registration-state h1,.registration-state h2,.registration-state p { margin:0; }.registration-state h2 { font-size:24px; font-weight:600; }.registration-success { color:#346538; }.registration-success small,.registration-result-note { color:var(--rs-text-secondary); font-size:14px; }.registration-back { display:inline-flex; align-items:center; min-height:44px; color:var(--rs-text); font-size:14px; text-underline-offset:4px; }
/* 本人选择只绑定一人；个人确认链接只展示姓名，不显示其他参会人手机号。 */
.registration-mode { display:flex; gap:24px; flex-wrap:wrap; }.registration-form .registration-mode label,.registration-form .registration-self { display:flex; align-items:center; gap:8px; min-height:44px; }.registration-mode input,.registration-self input { width:18px; height:18px; accent-color:var(--rs-primary); }.registration-self { margin-bottom:12px; }.registration-binding-links { width:100%; display:grid; gap:16px; margin-top:12px; color:var(--rs-text); }.registration-binding-links>div { display:grid; gap:8px; padding:16px; background:#f7f8f5; border-radius:5px; }.registration-binding-links span { color:#346538; font-size:var(--rs-font-size-body); }.registration-binding-links button { min-height:44px; border:1px solid var(--rs-border-strong); border-radius:5px; background:#fff; color:var(--rs-text); font:inherit; font-size:14px; cursor:pointer; }.registration-binding-links a { font-size:var(--rs-font-size-body); overflow-wrap:anywhere; color:var(--rs-text); }
button:focus-visible,a:focus-visible { outline:3px solid var(--rs-primary); outline-offset:3px; }
@media(max-width:700px) { .public-registration { padding:24px 20px calc(24px + env(safe-area-inset-bottom)); }.registration-brand { margin-bottom:32px; }.registration-brand img { width:150px; }.registration-progress { gap:16px; margin-bottom:24px; font-size:var(--rs-font-size-body); }.registration-progress span+span::before { margin-right:16px; }.registration-body { grid-template-columns:minmax(0,1fr); gap:28px; }.registration-event h1 { margin-bottom:20px; font-size:26px; }.registration-event dl { grid-template-columns:1fr 1fr; gap:16px; }.registration-event dl>div:first-child { grid-column:1/-1; }.registration-event dd { font-size:14px; }.registration-event dd br { display:none; }.registration-privacy { margin-top:20px; max-width:none; }.registration-content { padding:24px 20px; } }
@media(max-width:420px) { .public-registration { padding-inline:16px; }.registration-person-fields { grid-template-columns:minmax(0,1fr); }.registration-position { grid-column:auto; }.registration-content { padding:24px 16px; }.registration-event h1 { font-size:23px; } }
@media(prefers-reduced-motion:reduce) { *,*::before,*::after { transition:none !important; } }
/* 单列同时适配手机微信和桌面预览；活动摘要与办理表单靠边线区分，不依赖大阴影。 */
.registration-brand,.registration-card,
.registration-brand { margin-bottom:32px; }
.registration-brand img { width:150px; }
.registration-progress { gap:16px; margin-bottom:24px; font-size:var(--rs-font-size-body); }
.registration-progress a,.registration-back,.registration-binding-links a { color:#0070f3; }
.registration-progress span+span::before { margin-right:16px; color:#a3a3a3; }
.registration-body { grid-template-columns:minmax(0,1fr); gap:24px; }
.registration-event { padding:0 0 24px; border-bottom:1px solid var(--rs-border); }
.registration-event h1 { margin-bottom:20px; font-size:28px; line-height:1.4; letter-spacing:-.025em; }
.registration-event dl { gap:16px; grid-template-columns:minmax(0,1fr); }
.registration-event dd { font-size:14px; line-height:1.7; }
.registration-privacy { max-width:none; margin-top:20px; }
.registration-content { padding:24px; border:1px solid var(--rs-border); border-radius:6px; }
.registration-form { gap:20px; }
.registration-form-heading h2 { font-size:20px; }
.registration-person-fields { grid-template-columns:minmax(0,1fr); }
.registration-position { grid-column:auto; }
.registration-form input:not([type=checkbox]):not([type=radio]),.registration-add,.registration-submit,.registration-binding-links button { border-radius:6px; }
.registration-form input:focus { border-color:#0070f3; outline:2px solid #0070f326; outline-offset:2px; }
.registration-add:hover:not(:disabled) { background:#fafafa; }
.registration-state { min-height:220px; gap:14px; }
.registration-state h2 { font-size:22px; }
.registration-success { color:var(--rs-text); }
.registration-binding-links>div { background:#fafafa; border:1px solid var(--rs-border); border-radius:6px; }
.registration-binding-links span { color:#166534; }
.registration-error { border:1px solid #fecaca; background:#fff5f5; border-radius:6px; }
button:focus-visible,a:focus-visible { outline:2px solid #0070f3; outline-offset:3px; }

@media(max-width:700px) { .registration-event dl { grid-template-columns:minmax(0,1fr); }.registration-event dd br { display:initial; }.registration-content { padding:24px 20px; } }
@media(max-width:420px) { .registration-event h1 { font-size:24px; }.registration-content { padding:20px 16px; }.registration-form input:not([type=checkbox]):not([type=radio]) { font-size:16px; } }
/* 公开页只接受配置中的颜色、字号和圆角，介绍与说明始终作为纯文本显示。 */
.configured-registration { background:var(--form-background); font-size:var(--form-font); }.configured-registration .registration-event { padding:24px; background:var(--form-cover); border-radius:var(--form-radius); border-bottom:0; }.configured-registration .registration-content { border-radius:var(--form-radius); }.configured-registration .registration-submit { background:var(--form-primary); border-radius:var(--form-radius); font-size:var(--form-font); }.configured-registration .registration-submit:hover:not(:disabled) { filter:brightness(.93); background:var(--form-primary); }.plain-registration .registration-content { background:transparent; border-color:transparent; padding-inline:0; }.registration-intro,.registration-privacy,.registration-result-note { white-space:pre-wrap; overflow-wrap:anywhere; }.registration-intro { line-height:1.8; margin:0 0 20px; }
</style>
