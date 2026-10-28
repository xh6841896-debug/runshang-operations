<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import ArtForm from "../art/ArtForm.vue";
import ArtQrCode from "../art/ArtQrCode.vue";
const checkInQr=ref<InstanceType<typeof ArtQrCode>>();
import { useFormFeedback } from "../../composables/useFormFeedback";
import { useTransientMessage } from "../../composables/useTransientMessage";
import { onMounted, ref } from "vue";
import { participantApi, type CheckInLink } from "../../api/participants";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 每个签到节点一个入口；开始结束时间由员工明确选择，换码与停用不会改动已有签到。 */
const props = defineProps<{ projectId: string; activityId: string; node: { id: string; name: string; occurs_at: string }; canManage: boolean }>();
const emit = defineEmits<{ close: [] }>();
const info = ref<CheckInLink>(), busy = ref(true), error = ref(""), notice = useTransientMessage(), rotating = ref(false);
const starts = ref(""), ends = ref(""), linkInput = ref<HTMLInputElement>();
const checkInForm = ref<InstanceType<typeof ArtForm>>();
function local(value: string) { const d = new Date(value); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
async function load() {
  busy.value = true; error.value = "";
  try {
    info.value = await participantApi.checkinLink(props.projectId, props.activityId, props.node.id);
    // 未发布时给可修改的节点时间建议，不在页面打开时自动保存或开启签到。
    starts.value = local(info.value.startsAt || new Date(new Date(props.node.occurs_at).getTime() - 30 * 60000).toISOString());
    ends.value = local(info.value.endsAt || new Date(new Date(props.node.occurs_at).getTime() + 90 * 60000).toISOString());
  } catch (cause) { error.value = formFeedback.message(cause, "签到码读取失败"); }
  finally { busy.value = false; }
}
async function manage(action: "ENABLE" | "DISABLE" | "ROTATE") {
  if (busy.value) return;
  if (action !== "DISABLE") {
    // 换码按钮也复用时间字段；错误定位到可修改的日期，而不是弹窗顶部。
    const fields: Record<string, string> = {}, start = new Date(starts.value).getTime(), end = new Date(ends.value).getTime();
    if (!Number.isFinite(start)) fields.startsAt = "请选择有效开始时间";
    if (!Number.isFinite(end)) fields.endsAt = "请选择有效结束时间";
    else if (Number.isFinite(start) && end <= start) fields.endsAt = "结束时间必须晚于开始时间";
    if (Object.keys(fields).length) {
      error.value = ""; formFeedback.form = checkInForm.value?.element || null; formFeedback.focus = true; formFeedback.errors.value = fields; return;
    }
  }
  busy.value = true; error.value = ""; notice.value = "";
  try { info.value = await participantApi.manageCheckin(props.projectId, props.activityId, props.node.id, action, action === "DISABLE" ? undefined : new Date(starts.value).toISOString(), action === "DISABLE" ? undefined : new Date(ends.value).toISOString()); rotating.value = false; }
  catch (cause) { error.value = formFeedback.message(cause, "签到码保存失败"); }
  finally { busy.value = false; }
}
async function copy() {
  if (!info.value?.url) return;
  try { await navigator.clipboard.writeText(info.value.url); notice.value = "链接已复制"; }
  catch { linkInput.value?.focus(); linkInput.value?.select(); notice.value = "链接已选中，请复制"; }
}
async function save() {
  if (!info.value?.url || busy.value) return;
  busy.value = true; error.value = "";
  try {
    // 复用 Art 本地二维码渲染与导出，不转发报名或签到凭据。
    await checkInQr.value?.download("签到码.png");
  } catch { error.value = "二维码保存失败，请重试"; }
  finally { busy.value = false; }
}
onMounted(load);
</script>
<template>
  <el-dialog :model-value="true" :title="$t('微信签到码')" width="min(520px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <div class="checkin-code" :aria-busy="busy"><h3>{{ node.name }}</h3><p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p><p v-if="busy" role="status">{{ $t("正在处理…") }}</p>
      <!-- 保存期间保留表单节点，服务端字段错误才能继续关联原输入框。 -->
      <template v-if="info"><p v-if="!info.configured" role="status">{{ $t("公众号待配置") }}</p><ArtForm ref="checkInForm" v-field-errors="formFeedback" class="checkin-window" @submit.prevent="manage('ENABLE')"><label>{{ $t("开始签到") }}<ArtDatePicker name="startsAt" v-model="starts" type="datetime-local" required :disabled="!canManage || busy" /></label><label>{{ $t("结束签到") }}<ArtDatePicker name="endsAt" v-model="ends" type="datetime-local" required :disabled="!canManage || busy" /></label><button v-if="canManage" class="primary-action" :disabled="busy">{{ info.enabled ? $t("保存时间") : $t("生成签到码") }}</button></ArtForm>
        <template v-if="info.enabled && info.url"><ArtQrCode ref="checkInQr" :value="info.url" :label="$t('当前节点的微信签到二维码')" /><label class="checkin-url">{{ $t("签到链接") }}<input ref="linkInput" :value="info.url" readonly @focus="linkInput?.select()" /></label><div class="checkin-actions"><button class="secondary-action" @click="copy">{{ $t("复制链接") }}</button><button class="secondary-action" @click="save">{{ $t("保存二维码") }}</button></div></template>
        <div v-if="info.enabled && canManage" class="checkin-actions"><button class="secondary-action" @click="rotating = true">{{ $t("重新生成") }}</button><button class="secondary-action" @click="manage('DISABLE')">{{ $t("停止签到") }}</button></div>
        <div v-if="rotating" class="checkin-reset"><p>{{ $t("旧签到码将失效。") }}</p><div class="checkin-actions"><button class="secondary-action" @click="rotating = false">{{ $t("取消") }}</button><button class="primary-action" @click="manage('ROTATE')">{{ $t("确认生成") }}</button></div></div>
      </template><button v-if="error && !info && !busy" class="secondary-action" @click="load">{{ $t("重试") }}</button>
    </div>
  </el-dialog>
</template>
<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 日期控件和操作按钮统一高度，小屏自动单列，二维码保持正方形且不超出弹窗。 */
.checkin-code{display:grid;gap:18px}.checkin-code h3,.checkin-code p{margin:0}.checkin-code img{justify-self:center;max-width:100%;height:auto}.checkin-window{display:grid;grid-template-columns:1fr 1fr;gap:16px}.checkin-window label,.checkin-url{display:grid;gap:8px;min-width:0}.checkin-window input,.checkin-url input{width:100%;min-width:0;min-height:44px;padding:10px 12px;border:1px solid var(--rs-border-strong);border-radius:8px;background:var(--rs-surface);color:var(--rs-text);font:inherit}.checkin-window button{grid-column:1/-1;min-height:44px}.checkin-actions{display:flex;flex-wrap:wrap;gap:10px}.checkin-actions button{flex:1;min-height:44px}.checkin-reset{display:grid;gap:12px;padding-top:16px;border-top:1px solid var(--rs-border)}@media(max-width:420px){.checkin-window{grid-template-columns:1fr}}
</style>
