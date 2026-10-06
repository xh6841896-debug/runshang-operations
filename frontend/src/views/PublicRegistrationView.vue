<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { ApiError } from "../api/http";
import { registrationApi, type PublicActivity, type RegistrationPerson, type RegistrationReceipt } from "../api/registration";
import { authorized, beginWechat, inWechat, mayAutoAuthorize } from "../api/participants";

/** 手机报名不恢复员工会话或进入后台；个人资料仅用于当前活动，不写入浏览器持久存储。 */
const route = useRoute();
const activity = ref<PublicActivity>(), receipt = ref<RegistrationReceipt>(), loading = ref(true), sending = ref(false);
const error = ref(""), enterprise = ref(""), consent = ref(false);
const people = ref<Array<RegistrationPerson & { key: number }>>([{ key: 1, name: "", phone: "", position: "" }]);
const formElement = ref<HTMLFormElement>(), errorElement = ref<HTMLParagraphElement>();
const successElement = ref<HTMLDivElement>();
const registrationMode = ref<"self" | "delegate">("self"), selfKey = ref(1);
let nextKey = 2, submissionId = "", submittedPayload = "", contextVersion = 0;
function date(value: string) { return new Date(value).toLocaleString("zh-CN", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }); }
async function load() {
  const version = ++contextVersion, token = String(route.params.token);
  loading.value = true; error.value = "";
  try {
    const result = await registrationApi.activity(token); if (version !== contextVersion) return;
    activity.value = result;
    // 启用公众号后先验证本人微信再展示表单，不在浏览器缓存待提交的姓名或手机号。
    if (result.wechatIdentified) authorized();
    else if (result.wechatEnabled && result.wechatConfigured && result.accepting && inWechat() && mayAutoAuthorize()) { beginWechat("registration", token); return; }
  }
  catch (cause) { if (version === contextVersion) error.value = cause instanceof ApiError ? cause.message : "页面加载失败，请重试"; }
  finally { if (version === contextVersion) loading.value = false; }
}
function addPerson() { if (people.value.length < 20) people.value.push({ key: nextKey++, name: "", phone: "", position: "" }); }
async function submit() {
  if (sending.value || !activity.value?.accepting || !formElement.value?.reportValidity()) return;
  const participants = people.value.map(p => ({ name: p.name.trim(), phone: p.phone.trim(), position: p.position.trim() }));
  error.value = "";
  if (!enterprise.value.trim() || participants.some(p => !p.name)) { error.value = "请填写企业名称和参会人姓名"; return; }
  if (new Set(participants.map(p => p.phone)).size !== participants.length) { error.value = "参会人手机号不能重复"; return; }
  const selfIndex = activity.value.wechatEnabled && registrationMode.value === "self" ? people.value.findIndex(p => p.key === selfKey.value) : undefined;
  if (selfIndex !== undefined && selfIndex < 0) { error.value = "请选择本人参会信息"; return; }
  const payload = JSON.stringify({ enterpriseName: enterprise.value.trim(), participants, selfIndex });
  // 网络超时后使用同一提交编号重试；只有实际修改资料时才创建新的提交，避免重复名单。
  if (!submissionId || payload !== submittedPayload) { submissionId = newSubmissionId(); submittedPayload = payload; }
  sending.value = true;
  const version = contextVersion, token = String(route.params.token);
  try {
    const result = await registrationApi.submit(token, { submissionId, enterpriseName: enterprise.value.trim(), participants, consent: consent.value, selfIndex });
    if (version !== contextVersion) return;
    receipt.value = result;
    enterprise.value = ""; people.value = []; consent.value = false;
  } catch (cause) {
    if (version !== contextVersion) return;
    error.value = cause instanceof ApiError ? cause.message : "提交未确认，请重试";
    if (cause instanceof ApiError && ["REGISTRATION_CLOSED", "REGISTRATION_UNAVAILABLE"].includes(cause.code) && activity.value) activity.value.accepting = false;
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
  const key = nextKey++; people.value = [{ key, name: "", phone: "", position: "" }]; selfKey.value = key; registrationMode.value = "self";
  submissionId = ""; submittedPayload = ""; void load();
}, { immediate: true });
watch(error, async value => { if (value) { await nextTick(); errorElement.value?.focus(); } });
watch(receipt, async value => { if (value) { await nextTick(); successElement.value?.focus(); } });
onBeforeUnmount(() => { contextVersion++; });
</script>

<template>
  <main class="public-registration">
    <header class="registration-brand"><span aria-hidden="true">润</span><strong>润商</strong></header>
    <section class="registration-card" :aria-busy="loading || sending">
      <div v-if="loading" class="registration-state" role="status">正在加载活动…</div>
      <template v-else-if="activity">
        <header class="registration-event"><span class="registration-kicker">企业报名</span><h1>{{ activity.name }}</h1><p>{{ date(activity.startsAt) }} — {{ date(activity.endsAt) }}</p><p v-if="activity.region">{{ activity.region }}</p></header>
        <div v-if="receipt" ref="successElement" class="registration-state registration-success" role="status" tabindex="-1">
          <svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 24 8 8 15-16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <h2>报名已提交</h2><p>{{ receipt.participants }} 位参会人 · 待核验</p><small>{{ date(receipt.submittedAt) }}</small>
          <div v-if="receipt.bindingLinks?.length" class="registration-binding-links"><div v-for="card in receipt.bindingLinks" :key="card.rosterId"><strong>{{ card.name }}</strong><span v-if="card.bound">微信已绑定</span><template v-else><button type="button" @click="copyBinding(card.url)">复制个人确认链接</button><a :href="card.url">{{ card.url }}</a></template></div><p v-if="error" class="registration-error" role="alert">{{ error }}</p></div>
        </div>
        <div v-else-if="activity.accepting && activity.wechatEnabled && (!activity.wechatConfigured || !activity.wechatIdentified)" class="registration-state"><h2>{{ activity.wechatConfigured ? '请使用微信报名' : '微信报名尚未开通' }}</h2><button v-if="activity.wechatConfigured && inWechat()" class="registration-add" @click="beginWechat('registration', String(route.params.token))">微信识别</button></div>
        <form v-else-if="activity.accepting" ref="formElement" class="registration-form" @submit.prevent="submit">
          <div v-if="activity.wechatEnabled" class="registration-mode"><label><input v-model="registrationMode" type="radio" value="self" :disabled="sending" />本人报名</label><label><input v-model="registrationMode" type="radio" value="delegate" :disabled="sending" />代他人报名</label></div>
          <label>企业名称<input v-model="enterprise" name="organization" autocomplete="organization" required maxlength="160" :disabled="sending" /></label>
          <fieldset v-for="(person, index) in people" :key="person.key" :disabled="sending">
            <legend>参会人 {{ index + 1 }}</legend>
            <label v-if="activity.wechatEnabled && registrationMode === 'self'" class="registration-self"><input v-model="selfKey" type="radio" :value="person.key" :disabled="sending" />本人</label>
            <div class="registration-person-fields"><label>姓名<input v-model="person.name" :name="`person-${person.key}-name`" autocomplete="name" required maxlength="100" /></label><label>手机号<input v-model="person.phone" :name="`person-${person.key}-phone`" type="tel" inputmode="tel" autocomplete="tel-national" pattern="1[3-9][0-9]{9}" title="请输入11位手机号" required maxlength="11" /></label><label class="registration-position">职务<input v-model="person.position" :name="`person-${person.key}-position`" autocomplete="organization-title" maxlength="100" /></label></div>
            <button v-if="people.length > 1" type="button" class="registration-remove" :aria-label="`移除参会人${index + 1}`" @click="people.splice(index, 1)">移除</button>
          </fieldset>
          <button v-if="people.length < 20" type="button" class="registration-add" :disabled="sending" @click="addPerson">＋ 添加参会人</button>
          <label class="registration-consent"><input v-model="consent" type="checkbox" required :disabled="sending" />同意将报名资料用于本次活动</label>
          <p v-if="error" ref="errorElement" role="alert" tabindex="-1" class="registration-error">{{ error }}</p>
          <button class="registration-submit" :disabled="sending || !consent">{{ sending ? '正在提交…' : '提交报名' }}</button>
          <small class="registration-deadline">报名截止 {{ date(activity.deadline) }}</small>
        </form>
        <div v-else class="registration-state" role="status"><h2>报名已结束</h2><p v-if="error" role="alert" class="registration-error">{{ error }}</p></div>
      </template>
      <div v-else class="registration-state"><h1>暂时无法报名</h1><p role="alert" class="registration-error">{{ error }}</p><button class="registration-add" @click="load">重新加载</button></div>
    </section>
  </main>
</template>

<style scoped>
/* 手机优先，沿用系统品牌令牌；提交反馈独立呈现，控件等高并给键盘和安全区域留出空间。 */
.public-registration{min-height:100svh;padding:24px 16px calc(32px + env(safe-area-inset-bottom));background:var(--rs-canvas);color:var(--rs-text);font-family:var(--rs-font)}.registration-brand{display:flex;align-items:center;gap:10px;max-width:620px;margin:0 auto 24px}.registration-brand span{display:grid;place-items:center;width:36px;height:36px;border-radius:10px;background:var(--rs-primary);color:white;font-size:22px;font-weight:700}.registration-brand strong{font-size:18px}.registration-card{max-width:620px;margin:auto;background:white;border:1px solid var(--rs-border);border-radius:20px;padding:28px;box-shadow:0 12px 36px #1f3d6210}.registration-event{padding-bottom:24px;border-bottom:1px solid var(--rs-border);margin-bottom:24px}.registration-kicker{color:var(--rs-primary);font-size:13px;font-weight:700}.registration-event h1{font-size:26px;line-height:1.4;margin:10px 0 16px;overflow-wrap:anywhere}.registration-event p{margin:6px 0;color:var(--rs-text-secondary);font-size:14px}.registration-form{display:grid;gap:20px}.registration-form label{display:grid;gap:8px;font-size:14px;font-weight:600}.registration-form input:not([type=checkbox]):not([type=radio]){width:100%;min-width:0;min-height:48px;border:1px solid var(--rs-border-strong);border-radius:9px;background:white;padding:12px;font:inherit;font-weight:400;color:var(--rs-text);transition:border-color 160ms,box-shadow 160ms}.registration-form input:focus{outline:none;border-color:var(--rs-primary);box-shadow:0 0 0 3px var(--rs-primary-soft)}.registration-form fieldset{position:relative;min-width:0;margin:0;padding:20px 16px;border:1px solid var(--rs-border);border-radius:12px}.registration-form legend{padding:0 6px;color:var(--rs-text-secondary);font-size:13px}.registration-person-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px}.registration-position{grid-column:1/-1}.registration-remove{display:block;margin:12px 0 0 auto;min-height:44px;padding:0 10px;border:0;background:white;color:var(--rs-text-secondary);font:inherit;cursor:pointer}.registration-add,.registration-submit{min-height:48px;border-radius:9px;font:inherit;font-weight:600;cursor:pointer;transition:background 160ms,transform 160ms}.registration-add{border:1px solid var(--rs-border);background:var(--rs-primary-soft);color:var(--rs-primary);padding:10px 16px}.registration-submit{border:0;background:var(--rs-primary);color:white}.registration-submit:hover{background:var(--rs-primary-hover)}.registration-add:active,.registration-submit:active{transform:scale(.99)}.registration-submit:disabled,.registration-add:disabled{opacity:.6;cursor:default}.registration-form .registration-consent{display:flex;align-items:center;gap:10px;min-height:44px;font-weight:400;font-size:13px}.registration-consent input{width:18px;height:18px;flex-shrink:0;accent-color:var(--rs-primary)}.registration-error{margin:0;color:var(--rs-danger);font-size:14px;line-height:1.6}.registration-deadline{text-align:center;color:var(--rs-text-secondary);font-size:12px}.registration-state{display:grid;justify-items:center;gap:12px;padding:40px 0;text-align:center}.registration-state h1,.registration-state h2,.registration-state p{margin:0}.registration-success{color:var(--rs-secondary)}.registration-success h2{margin-top:8px;font-size:24px}.registration-success small{color:var(--rs-text-secondary)}button:focus-visible{outline:3px solid var(--rs-primary);outline-offset:3px}@media(max-width:420px){.public-registration{padding-top:18px}.registration-card{padding:24px 20px;border-radius:16px}.registration-event h1{font-size:23px}.registration-person-fields{grid-template-columns:1fr}.registration-position{grid-column:auto}}
/* 本人选择只绑定一人；个人确认链接仅交给对应参会人，不显示其他手机号。 */
.registration-mode{display:flex;gap:20px;flex-wrap:wrap}.registration-form .registration-mode label,.registration-form .registration-self{display:flex;align-items:center;gap:8px;min-height:44px}.registration-mode input,.registration-self input{width:18px;height:18px;accent-color:var(--rs-primary)}.registration-self{margin-bottom:12px}.registration-binding-links{width:100%;display:grid;gap:16px;margin-top:16px;text-align:left;color:var(--rs-text)}.registration-binding-links>div{display:grid;gap:8px;padding:16px;border:1px solid var(--rs-border);border-radius:10px}.registration-binding-links span{color:var(--rs-secondary);font-size:13px}.registration-binding-links button{min-height:44px;border:1px solid var(--rs-border);border-radius:8px;background:var(--rs-primary-soft);color:var(--rs-primary);font:inherit;cursor:pointer}.registration-binding-links a{font-size:12px;overflow-wrap:anywhere;color:var(--rs-primary)}
</style>
