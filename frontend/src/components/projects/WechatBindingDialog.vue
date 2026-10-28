<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
import { onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import { participantApi, type BindingCard } from "../../api/participants";

/** 员工点击后为指定人员生成个人确认链接；重置须再次确认，不能复用旧链接抢绑。 */
const props = defineProps<{ projectId: string; activityId: string; person: { id: string; name: string } }>();
const emit = defineEmits<{ close: [] }>();
const info = ref<BindingCard>(), busy = ref(true), resetting = ref(false), error = ref(""), notice = useTransientMessage();
const linkInput = ref<HTMLInputElement>();
async function manage(action: "ENABLE" | "ROTATE") {
  busy.value = true; error.value = ""; notice.value = "";
  try { info.value = await participantApi.bindingLink(props.projectId, props.activityId, props.person.id, action); resetting.value = false; }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "绑定链接读取失败"; }
  finally { busy.value = false; }
}
async function copy() {
  if (!info.value?.url) return;
  try { await navigator.clipboard.writeText(info.value.url); notice.value = "链接已复制"; }
  catch { linkInput.value?.focus(); linkInput.value?.select(); notice.value = "链接已选中，请复制"; }
}
onMounted(() => manage("ENABLE"));
</script>
<template><el-dialog :model-value="true" :title="$t('微信绑定')" width="min(480px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><div class="wechat-binding" :aria-busy="busy"><h3>{{ person.name }}</h3><p v-if="busy" role="status">{{ $t("正在处理…") }}</p><p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p><template v-if="info && !busy"><p>{{ info.bound ? $t("微信已绑定") : $t("待本人绑定") }}</p><label>{{ $t("个人确认链接") }}<input ref="linkInput" :value="info.url" readonly @focus="linkInput?.select()" /></label><button class="primary-action" @click="copy">{{ $t("复制链接") }}</button><button class="secondary-action" @click="resetting = true">{{ $t("重置绑定") }}</button><div v-if="resetting" class="wechat-binding-reset"><p>{{ $t("解除原微信，旧链接失效。") }}</p><div><button class="secondary-action" @click="resetting = false">{{ $t("取消") }}</button><button class="primary-action" @click="manage('ROTATE')">{{ $t("确认重置") }}</button></div></div></template><button v-if="error && !busy" class="secondary-action" @click="manage('ENABLE')">{{ $t("重试") }}</button></div></el-dialog></template>
<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 个人凭证只在项目管理授权内显示，链接控件和按钮等高，确认区与一般操作分隔。 */
.wechat-binding{display:grid;gap:16px}.wechat-binding h3,.wechat-binding p{margin:0}.wechat-binding label{display:grid;gap:8px;min-width:0}.wechat-binding input{width:100%;min-width:0;min-height:44px;padding:10px 12px;border:1px solid var(--rs-border-strong);border-radius:8px;background:var(--rs-surface);color:var(--rs-text);font:inherit}.wechat-binding button{min-height:44px}.wechat-binding-reset{display:grid;gap:12px;padding-top:16px;border-top:1px solid var(--rs-border)}.wechat-binding-reset>div{display:flex;gap:10px}.wechat-binding-reset button{flex:1}
</style>
