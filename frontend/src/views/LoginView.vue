<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError, apiRequest } from "../api/http";
import { useAuthStore } from "../stores/auth";
import { preferredHome } from "../composables/useUserPreferences";
import { useInterfaceMotion } from "../composables/useInterfaceMotion";
import { useTransientMessage } from "../composables/useTransientMessage";
import LoginWorkspaceVisual from "../components/login/LoginWorkspaceVisual.vue";
import companyLogo from "../assets/company-logo.png";

// 员工登录门户只改变呈现方式；拼图答案与认证结论仍完全由服务端管理。
interface Puzzle { id: string; background: string; piece: string; top: number }
const auth = useAuthStore(), route = useRoute(), router = useRouter();
// 修改密码后的结果沿用统一浮层，登录表单不再插入成功消息而改变位置。
const notice = useTransientMessage();
const entering = ref(false), signingIn = ref(false), preparing = ref(false);
const username = ref(""), password = ref(""), rememberMe = ref(false), error = ref("");
const position = ref(0), puzzle = ref<Puzzle>(), ticket = ref(""), verifying = ref(false);
const showPassword = ref(false), helpOpen = ref(false), puzzleError = ref("");
const puzzleDialog = ref<HTMLDialogElement>(), puzzleTrigger = ref<HTMLButtonElement>();
const { motionEnabled } = useInterfaceMotion();
// 成功反馈保留可感知的停留时间；票据立即可用，关闭、换图与卸载均取消旧计时，避免影响后续窗口。
const successFeedbackDuration = 1400;
let successCloseTimer: ReturnType<typeof setTimeout> | undefined;
let disposed = false;
function clearSuccessClose() { clearTimeout(successCloseTimer); successCloseTimer = undefined; }

// 刷新挑战时清空旧票据，沿用 320×140 的服务端逻辑画布，不在浏览器保存认证数据。
async function resetSlide() {
  if (preparing.value) return;
  clearSuccessClose();
  preparing.value = true; position.value = 0; ticket.value = ""; puzzle.value = undefined; puzzleError.value = "";
  let decodeTimeout: ReturnType<typeof setTimeout> | undefined;
  try {
    // 换图绕过浏览器缓存；请求或图片解码超时后释放按钮，避免一次网络异常永久卡住刷新。
    const next = await apiRequest<Puzzle>("/auth/slide", { cache: "no-store", signal: AbortSignal.timeout(12000) });
    await Promise.race([
      Promise.all([next.background, next.piece].map(async source => { const image = new Image(); image.src = source; await image.decode(); })),
      new Promise<never>((_, reject) => { decodeTimeout = setTimeout(() => reject(new Error("拼图图片加载超时")), 8000); }),
    ]);
    puzzle.value = next;
  } catch (cause) { puzzleError.value = cause instanceof ApiError ? cause.message : "拼图加载失败，请重试。"; }
  finally { clearTimeout(decodeTimeout); preparing.value = false; }
}

// 窗口开关由原生 API 立即完成，CSS 只负责呈现；不依赖动画结束回调释放模态焦点边界。
function openPuzzle(event: MouseEvent) {
  // 已通过的挑战不再重开或重复提交；票据失效时认证失败会恢复为新挑战。
  if (ticket.value) return;
  const dialog = puzzleDialog.value;
  if (dialog && !dialog.open) {
    dialog.classList.toggle("business-puzzle-animated", motionEnabled.value && event.detail > 0);
    dialog.showModal();
  }
  if (!puzzle.value && !preparing.value) void resetSlide();
}
function closePuzzle(event?: Event) {
  clearSuccessClose();
  const dialog = puzzleDialog.value;
  if (!dialog?.open) return;
  const keyboard = event instanceof KeyboardEvent || (event instanceof MouseEvent && event.type === "click" && event.detail === 0);
  dialog.classList.toggle("business-puzzle-animated", motionEnabled.value && !keyboard);
  dialog.close();
}
function restorePuzzleFocus() {
  // close 事件异步到达时，窗口若已重开就不抢走当前焦点。
  if (puzzleDialog.value?.open) return;
  clearSuccessClose();
  puzzleTrigger.value?.focus();
}

// 服务端一次性票据是唯一通过依据；打勾动画只负责反馈，不改变票据有效期或延迟密码认证。
async function verify(event?: Event) {
  if (!puzzle.value || verifying.value || ticket.value || preparing.value) return;
  verifying.value = true; puzzleError.value = "";
  try {
    const result = await apiRequest<{ticket:string}>("/auth/slide", {method:"POST", body:JSON.stringify({id:puzzle.value.id,position:position.value})});
    if (disposed) return;
    ticket.value = result.ticket;
    if (puzzleDialog.value?.open) {
      clearSuccessClose();
      successCloseTimer = setTimeout(() => { successCloseTimer = undefined; closePuzzle(event); }, successFeedbackDuration);
    }
  } catch (cause) {
    const message = cause instanceof ApiError ? cause.message : "验证失败，请重试。";
    await resetSlide();
    // 新挑战加载成功后仍保留本次失败原因，避免错误提示在刷新时消失。
    if (!puzzleError.value) puzzleError.value = message;
  } finally { verifying.value = false; }
}

async function submit() {
  if (signingIn.value || !ticket.value) return;
  error.value = ""; signingIn.value = true;
  try {
    // 加载反馈跟随真实认证进度，不为了播放动效额外延迟登录或站内跳转。
    await auth.login({username:username.value.trim(),password:password.value,rememberMe:rememberMe.value,verificationTicket:ticket.value});
    entering.value = true;
    const target = typeof route.query.redirect === "string" ? route.query.redirect : preferredHome();
    // 登录后只接受站内业务路径；临时密码账号优先进入安全设置。
    const safe = target.startsWith("/") && !target.startsWith("//") && !target.includes("\\") && !target.startsWith("/login") ? target : "/";
    await router.replace(auth.user?.passwordChangeRequired ? "/account/security" : safe);
  } catch (cause) { entering.value = false; error.value = cause instanceof ApiError ? cause.message : "登录失败，请稍后重试。"; await resetSlide(); }
  finally { signingIn.value = false; }
}
onMounted(() => { if (route.query.reason === "security-updated") notice.value = "密码已更新，请重新登录。"; void resetSlide(); });
onBeforeUnmount(() => { disposed = true; clearSuccessClose(); });
</script>

<template>
  <div class="business-login" :data-motion="motionEnabled ? 'on' : 'off'">
    <!-- 静态品牌介绍与真实认证表单分栏，避免循环装饰占用认证页资源。 -->
    <div class="business-backdrop" aria-hidden="true"></div>
    <Transition name="business-feedback">
      <div v-if="signingIn || entering" class="business-transition" role="status" aria-live="polite">
        <span class="business-spinner"></span>
        <h2>{{ entering ? $t("正在进入工作台") : $t("正在登录") }}</h2>
      </div>
    </Transition>

    <header class="business-header">
      <div class="business-brand" :aria-label="$t('润商网络')+' · '+$t('培训及会展项目管理系统')">
        <!-- 保留完整原版 Logo；产品文案与系统统一命名，品牌由容器统一朗读。 -->
        <img class="business-brand-mark" :src="companyLogo" width="5398" height="1506" alt="" aria-hidden="true" />
        <span class="business-brand-divider" aria-hidden="true"></span>
        <span class="business-brand-product">{{ $t("培训及会展项目管理系统") }}</span>
      </div>
    </header>

    <main class="business-stage">
      <section class="business-portal" aria-labelledby="login-title" :aria-busy="signingIn">
        <!-- 装饰与认证分栏；图形不包含账号信息，也不参与键盘导航。 -->
        <div class="business-visual-panel"><LoginWorkspaceVisual /></div>
        <div class="business-form-panel">
          <div class="business-form-heading">
            <h1 id="login-title">{{ $t("登录工作空间") }}</h1>
            <p>{{ $t("使用员工账号，继续今天的工作。") }}</p>
          </div>
          <form class="business-form" @submit.prevent="submit">
            <p v-if="error" id="login-error" role="alert" class="business-error">{{ $t(error) }}</p>
            <p v-else-if="route.query.reason === 'expired'" role="status" class="business-notice">{{ $t("登录已过期，请重新登录。") }}</p>
            <p v-else-if="route.query.reason === 'locked'" role="status" class="business-notice">{{ $t("工作空间已锁定，请重新登录后继续。") }}</p>
            <div class="business-field">
              <label for="username">{{ $t("员工账号") }}</label>
              <div class="business-input art-input-group">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg>
                <input id="username" v-model="username" name="username" autocomplete="username" required maxlength="128" :placeholder="$t('请输入员工账号')" :aria-describedby="error ? 'login-error' : undefined" />
              </div>
            </div>
            <div class="business-field">
              <label for="password">{{ $t("登录密码") }}</label>
              <div class="business-input art-input-group">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>
                <input id="password" v-model="password" name="password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" required maxlength="256" :placeholder="$t('请输入登录密码')" :aria-describedby="error ? 'login-error' : undefined" />
                <button type="button" class="business-icon-button business-password-toggle" :aria-label="showPassword ? $t('隐藏密码') : $t('显示密码')" :aria-pressed="showPassword" @click="showPassword = !showPassword">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path v-if="showPassword" d="m3 3 18 18"/></svg>
                </button>
              </div>
            </div>

            <div class="business-verification">
              <span class="business-field-label">{{ $t("安全验证") }}</span>
              <button id="verification-trigger" ref="puzzleTrigger" type="button" class="business-verification-trigger" :class="{ verified: ticket }" :disabled="signingIn || entering" aria-haspopup="dialog" aria-controls="puzzle-dialog" @click="openPuzzle">
                <svg class="business-verification-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 4 3.5 7 8 9 4.5-2 8-5 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg>
                <span aria-live="polite">{{ ticket ? $t("验证通过") : puzzleError ? $t("拼图加载或验证失败，点击重试") : $t("点击完成拼图验证") }}</span>
                <svg class="business-verification-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
              </button>
            </div>
            <div class="business-form-options">
              <label class="business-remember"><input v-model="rememberMe" type="checkbox" /><span>{{ $t("保持登录") }}</span></label>
              <button type="button" class="business-text-button" :aria-expanded="helpOpen" aria-controls="login-help" @click="helpOpen = !helpOpen">{{ $t("登录遇到问题？") }}</button>
            </div>
            <p v-if="helpOpen" id="login-help" class="business-notice" role="status">{{ $t("请联系系统管理员，确认账号状态或重置登录密码。") }}</p>
            <button type="submit" class="business-submit" :disabled="signingIn || entering || !ticket" aria-describedby="verification-hint">
              <span>{{ signingIn ? $t("登录中…") : $t("登录工作空间") }}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
            </button>
            <span id="verification-hint" class="business-sr-only">{{ ticket ? $t("安全验证已完成，可以登录。") : $t("请先完成安全验证，再登录。") }}</span>
          </form>
        </div>
      </section>
    </main>

    <!-- 原生弹窗保留真实挑战图片、键盘滑块和重试入口；演示原型的固定校验位置不进入正式源码。 -->
    <dialog id="puzzle-dialog" ref="puzzleDialog" class="business-puzzle-dialog" aria-labelledby="puzzle-title" aria-describedby="puzzle-help" @close="restorePuzzleFocus">
      <div class="business-dialog-heading">
        <h2 id="puzzle-title">{{ ticket ? $t("验证通过") : $t("安全验证") }}</h2>
        <button type="button" class="business-icon-button" :aria-label="$t('关闭验证窗口')" @click="closePuzzle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="business-puzzle-control" :aria-busy="preparing || verifying">
        <div class="business-puzzle-image">
          <template v-if="puzzle">
            <img class="business-puzzle-background" :src="puzzle.background" :alt="$t('拖动拼图，对齐图片中的缺口')" draggable="false" />
            <img class="business-puzzle-piece" :src="puzzle.piece" alt="" draggable="false" :style="{left:position/320*100+'%',top:puzzle.top/140*100+'%'}" />
          </template>
          <span v-if="preparing || verifying" class="business-puzzle-status" role="status"><span class="business-spinner small"></span>{{ preparing ? $t("正在加载拼图") : $t("正在校验拼图") }}</span>
          <!-- 勾线与圆环在成功后依次绘制，文字同步宣布；成功窗口仍可随时手动关闭。 -->
          <span v-else-if="ticket" class="business-puzzle-status business-puzzle-success" role="status" aria-live="polite">
            <svg class="business-success-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true"><circle cx="32" cy="32" r="27" pathLength="1"/><path d="m19 32 9 9 18-19" pathLength="1"/></svg>
            <strong>{{ $t("验证通过") }}</strong>
          </span>
          <span v-else-if="!puzzle" class="business-puzzle-status">{{ $t("拼图暂不可用，请点击换一张重试。") }}</span>
        </div>
        <label for="login-slide">{{ ticket ? $t("验证通过") : $t("拖动滑块，将拼图移入缺口") }}</label>
        <input id="login-slide" v-model.number="position" type="range" min="0" max="274" step="1" :disabled="!puzzle || !!ticket || verifying || preparing" :aria-valuetext="$t('已移动 ') + position + $t('，可用方向键微调并按回车校验')" aria-describedby="puzzle-help" @pointerup="verify" @keydown.enter.prevent="verify" />
        <!-- 键盘说明保留给辅助技术，弹窗只显示一处拖动指引。 -->
        <p id="puzzle-help" class="business-sr-only">{{ ticket ? $t("验证通过") : $t("可用方向键微调位置，按回车或点击校验拼图。") }}</p>
        <p v-if="puzzleError" role="alert" class="business-error">{{ $t(puzzleError) }}</p>
        <div class="business-puzzle-actions">
          <button type="button" class="business-text-button" :disabled="preparing || verifying || signingIn || !!ticket" @click="resetSlide">{{ $t("换一张") }}</button>
          <button type="button" class="business-puzzle-confirm" :disabled="!puzzle || !!ticket || verifying || preparing" @click="verify">{{ verifying ? $t("校验中…") : $t("校验拼图") }}</button>
        </div>
      </div>
    </dialog>
  </div>
</template>
