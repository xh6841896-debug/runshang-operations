<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { ApiError } from "../../api/http";
import { registrationApi, type RegistrationLink } from "../../api/registration";
import type { Activity } from "../../api/activities";

/** 报名码只显示服务端授权的活动入口；二维码和链接不含参会人资料。 */
const props = defineProps<{ projectId: string; activity: Activity; canManage: boolean }>();
const emit = defineEmits<{ close: [] }>();
const info = ref<RegistrationLink>(), busy = ref(true), error = ref(""), notice = useTransientMessage(), rotating = ref(false);
const linkInput = ref<HTMLInputElement>();
const state = computed(() => !info.value?.enabled ? "未开启" : info.value.accepting ? "报名中" : "已停止报名");
async function load() {
  busy.value = true; error.value = "";
  try { info.value = await registrationApi.link(props.projectId, props.activity.id); }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "报名码读取失败"; }
  finally { busy.value = false; }
}
async function manage(action: "ENABLE" | "DISABLE" | "ROTATE") {
  if (busy.value) return; busy.value = true; error.value = ""; notice.value = "";
  try { info.value = await registrationApi.manage(props.projectId, props.activity.id, action); rotating.value = false; }
  catch (cause) { error.value = cause instanceof ApiError ? cause.message : "报名码更新失败"; }
  finally { busy.value = false; }
}
async function copyLink() {
  if (!info.value?.url) return;
  try { await navigator.clipboard.writeText(info.value.url); notice.value = "链接已复制"; }
  catch { linkInput.value?.focus(); linkInput.value?.select(); notice.value = "链接已选中，请复制"; }
}
async function saveQr() {
  if (!info.value?.qrDataUrl) return;
  busy.value = true; error.value = "";
  try {
    // 在浏览器本地转为 PNG，便于直接发给企业；编码内容不发送到图片转换网站。
    const picture = new Image(); picture.src = info.value.qrDataUrl; await picture.decode();
    const canvas = document.createElement("canvas"); canvas.width = 640; canvas.height = 640;
    const context = canvas.getContext("2d"); if (!context) throw new Error("无法生成图片");
    context.drawImage(picture, 0, 0, 640, 640);
    const anchor = document.createElement("a"); anchor.href = canvas.toDataURL("image/png"); anchor.download = "企业报名码.png"; anchor.click();
  } catch { error.value = "二维码保存失败，请重试"; }
  finally { busy.value = false; }
}
onMounted(load);
</script>

<template>
  <el-dialog :model-value="true" title="企业报名码" width="min(480px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <div class="registration-code" :aria-busy="busy">
      <h3>{{ activity.name }}</h3>
      <p class="registration-code-meta">{{ state }}<span v-if="info">{{ info.registrations }} 次报名</span></p>
      <!-- 设计入口不依赖报名码是否开启，先配置并发布页面，再决定何时开放报名。 -->
      <RouterLink v-if="canManage" class="secondary-action" :to="`/projects/${projectId}/activities/${activity.id}/registration-design`">设计报名页面</RouterLink>
      <p v-if="error" role="alert" class="identity-error">{{ error }}</p>
      <p v-if="busy" role="status">正在处理…</p>
      <template v-else-if="info">
        <p v-if="!info.addressConfigured" role="status">请先配置报名网址</p>
        <template v-else-if="info.enabled">
          <img :src="info.qrDataUrl" alt="本活动的企业报名二维码" width="256" height="256" />
          <label class="registration-code-link">报名链接<input ref="linkInput" :value="info.url" readonly @focus="linkInput?.select()" /></label>
          <div class="registration-code-actions"><button class="secondary-action" @click="copyLink">复制链接</button><button class="secondary-action" @click="saveQr">保存二维码</button></div>
        </template>
        <div v-if="canManage" class="registration-code-actions">
          <button v-if="!info.enabled && info.addressConfigured" class="primary-action" @click="manage('ENABLE')">生成报名码</button>
          <template v-else-if="info.enabled"><button v-if="info.addressConfigured" class="secondary-action" @click="rotating = true">重新生成</button><button class="secondary-action" @click="manage('DISABLE')">停止报名</button></template>
        </div>
        <div v-if="rotating" class="registration-code-confirm"><p>重新生成后，旧报名码失效。</p><div class="registration-code-actions"><button class="secondary-action" @click="rotating = false">取消</button><button class="primary-action" @click="manage('ROTATE')">确认生成</button></div></div>
      </template>

      <button v-if="error && !busy" class="secondary-action" @click="load">重试</button>
    </div>
  </el-dialog>
</template>

<style scoped>
/* 二维码保持正方形留白，操作按钮使用等高布局，避免再次出现面板错位。 */
.registration-code{display:grid;gap:18px}.registration-code h3,.registration-code p{margin:0}.registration-code-meta{display:flex;justify-content:space-between;color:var(--rs-text-secondary)}.registration-code img{justify-self:center;max-width:100%;height:auto}.registration-code-link{display:grid;gap:8px}.registration-code-link input{width:100%;min-width:0;min-height:44px;padding:10px 12px;border:1px solid var(--rs-border-strong);border-radius:8px;color:var(--rs-text);background:white}.registration-code-actions{display:flex;flex-wrap:wrap;gap:10px}.registration-code-actions button{flex:1;min-height:44px}.registration-code-confirm{display:grid;gap:12px;padding-top:16px;border-top:1px solid var(--rs-border)}
</style>
