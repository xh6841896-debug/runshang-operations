<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError, apiRequest } from "../api/http";
import { useAuthStore } from "../stores/auth";
import { useInterfaceMotion } from "../composables/useInterfaceMotion";
import WorldExperienceMap from "../components/login/WorldExperienceMap.vue";
import brandLogo from "../assets/brand-logo-transparent.png";

// 员工登录门户只改变呈现方式；拼图答案与认证结论仍完全由服务端管理。
interface Puzzle { id: string; background: string; piece: string; top: number }
const auth = useAuthStore(), route = useRoute(), router = useRouter();
const entering = ref(false), signingIn = ref(false), preparing = ref(false);
const username = ref(""), password = ref(""), rememberMe = ref(false), error = ref("");
const position = ref(0), puzzle = ref<Puzzle>(), ticket = ref(""), verifying = ref(false);
const showPassword = ref(false), helpOpen = ref(false), puzzleError = ref("");
const puzzleDialog = ref<HTMLDialogElement>(), puzzleTrigger = ref<HTMLButtonElement>();
const loginSurface = ref<HTMLElement>();
const { motionEnabled } = useInterfaceMotion();
let backdropFrame = 0;

// 指针每帧只更新一次：聚光跟随鼠标，地图只做有限视差，表单与地图形状始终稳定。
function moveBackdrop(event: PointerEvent) {
  if (!motionEnabled.value || event.pointerType !== "mouse" || backdropFrame) return;
  const { clientX, clientY } = event;
  backdropFrame = requestAnimationFrame(() => {
    backdropFrame = 0;
    const surface = loginSurface.value;
    if (!surface) return;
    const bounds = surface.getBoundingClientRect(), x = clientX - bounds.left, y = clientY - bounds.top;
    surface.style.setProperty("--pointer-x", `${(x / bounds.width - .5) * 36}px`);
    surface.style.setProperty("--pointer-y", `${(y / bounds.height - .5) * 24}px`);
    // 保存鼠标中心坐标，聚光由 CSS 按自身尺寸居中；缩小光斑不会产生跟随位置偏移。
    surface.style.setProperty("--glow-x", `${x}px`);
    surface.style.setProperty("--glow-y", `${y}px`);
    surface.style.setProperty("--glow-visible", "1");
  });
}
function resetBackdrop() {
  cancelAnimationFrame(backdropFrame); backdropFrame = 0;
  // 聚光停在最后的鼠标位置淡出，避免重置坐标时飞回左上角；组件卸载后局部样式自然释放。
  ["--pointer-x", "--pointer-y", "--glow-visible"].forEach(name => loginSurface.value?.style.removeProperty(name));
}

// 刷新挑战时清空旧票据，沿用 320×140 的服务端逻辑画布，不在浏览器保存认证数据。
async function resetSlide() {
  if (preparing.value) return;
  preparing.value = true; position.value = 0; ticket.value = ""; puzzle.value = undefined; puzzleError.value = "";
  try {
    const next = await apiRequest<Puzzle>("/auth/slide");
    await Promise.all([next.background, next.piece].map(async source => { const image = new Image(); image.src = source; await image.decode(); }));
    puzzle.value = next;
  } catch (cause) { puzzleError.value = cause instanceof ApiError ? cause.message : "拼图加载失败，请重试。"; }
  finally { preparing.value = false; }
}

// 窗口开关由原生 API 立即完成，CSS 只负责呈现；不依赖动画结束回调释放模态焦点边界。
function openPuzzle(event: MouseEvent) {
  const dialog = puzzleDialog.value;
  if (dialog && !dialog.open) {
    dialog.classList.toggle("business-puzzle-animated", motionEnabled.value && event.detail > 0);
    dialog.showModal();
  }
  if (!puzzle.value && !preparing.value) void resetSlide();
}
function closePuzzle(event?: Event) {
  const dialog = puzzleDialog.value;
  if (!dialog?.open) return;
  const keyboard = event instanceof KeyboardEvent || (event instanceof MouseEvent && event.type === "click" && event.detail === 0);
  dialog.classList.toggle("business-puzzle-animated", motionEnabled.value && !keyboard);
  dialog.close();
}
function restorePuzzleFocus() {
  // close 事件异步到达时，窗口若已重开就不抢走当前焦点。
  if (puzzleDialog.value?.open) return;
  puzzleTrigger.value?.focus();
}

// 只有服务端校验成功并返回一次性票据后，才关闭弹窗并允许密码认证。
async function verify(event?: Event) {
  if (!puzzle.value || verifying.value || ticket.value || preparing.value) return;
  verifying.value = true; puzzleError.value = "";
  try {
    ticket.value = (await apiRequest<{ticket:string}>("/auth/slide", {method:"POST", body:JSON.stringify({id:puzzle.value.id,position:position.value})})).ticket;
    closePuzzle(event);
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
    const target = typeof route.query.redirect === "string" ? route.query.redirect : "/";
    // 登录后只接受站内业务路径；临时密码账号优先进入安全设置。
    const safe = target.startsWith("/") && !target.startsWith("//") && !target.includes("\\") && !target.startsWith("/login") ? target : "/";
    await router.replace(auth.user?.passwordChangeRequired ? "/account/security" : safe);
  } catch (cause) { entering.value = false; error.value = cause instanceof ApiError ? cause.message : "登录失败，请稍后重试。"; await resetSlide(); }
  finally { signingIn.value = false; }
}
onMounted(() => { void resetSlide(); });
onUnmounted(resetBackdrop);
</script>

<template>
  <div ref="loginSurface" class="business-login" :data-motion="motionEnabled ? 'on' : 'off'" @pointermove="moveBackdrop" @pointerleave="resetBackdrop">
    <!-- 背景聚光跟随鼠标，地图独立放在左栏；所有装饰均不拦截登录输入。 -->
    <div class="business-backdrop" aria-hidden="true">
      <div class="business-pointer-glow"></div>
    </div>
    <Transition name="business-feedback">
      <div v-if="signingIn || entering" class="business-transition" role="status" aria-live="polite">
        <span class="business-spinner"></span>
        <h2>{{ entering ? '正在进入工作台' : '正在登录' }}</h2>
      </div>
    </Transition>

    <header class="business-header">
      <div class="business-brand" aria-label="润商网络项目管理系统">
        <!-- 公司 Logo 去除白底后保留透明通道与原比例；旁边已有品牌名称，图片不重复朗读。 -->
        <img class="business-brand-mark" :src="brandLogo" width="48" height="44" alt="" aria-hidden="true" />
        <span class="business-brand-copy"><strong>润商网络</strong><small>RUNSHANG</small></span>
        <span class="business-brand-divider" aria-hidden="true"></span>
        <span class="business-brand-product">项目管理系统</span>
      </div>
    </header>

    <main class="business-stage">
      <div class="business-world-map" aria-hidden="true"><WorldExperienceMap /></div>
      <section class="business-portal" aria-labelledby="login-title" :aria-busy="signingIn">
        <div class="business-form-panel">
          <div class="business-form-heading">
            <h1 id="login-title">欢迎回来</h1>
          </div>
          <form class="business-form" @submit.prevent="submit">
            <p v-if="error" id="login-error" role="alert" class="business-error">{{ error }}</p>
            <p v-else-if="route.query.reason === 'expired'" role="status" class="business-notice">登录已过期，请重新登录。</p>
            <div class="business-field">
              <label for="username">员工账号</label>
              <div class="business-input">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/></svg>
                <input id="username" v-model="username" name="username" autocomplete="username" required maxlength="128" placeholder="请输入员工账号" :aria-describedby="error ? 'login-error' : undefined" />
              </div>
            </div>
            <div class="business-field">
              <label for="password">登录密码</label>
              <div class="business-input">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>
                <input id="password" v-model="password" name="password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" required maxlength="256" placeholder="请输入登录密码" :aria-describedby="error ? 'login-error' : undefined" />
                <button type="button" class="business-icon-button business-password-toggle" :aria-label="showPassword ? '隐藏密码' : '显示密码'" :aria-pressed="showPassword" @click="showPassword = !showPassword">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path v-if="showPassword" d="m3 3 18 18"/></svg>
                </button>
              </div>
            </div>

            <div class="business-verification">
              <span class="business-field-label">安全验证</span>
              <button id="verification-trigger" ref="puzzleTrigger" type="button" class="business-verification-trigger" :class="{ verified: ticket }" :disabled="signingIn || entering" aria-haspopup="dialog" aria-controls="puzzle-dialog" @click="openPuzzle">
                <svg class="business-verification-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4 6v6c0 4 3.5 7 8 9 4.5-2 8-5 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/></svg>
                <span aria-live="polite">{{ ticket ? '验证通过' : puzzleError ? '拼图加载或验证失败，点击重试' : '点击完成拼图验证' }}</span>
                <svg class="business-verification-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
              </button>
            </div>
            <div class="business-form-options">
              <label class="business-remember"><input v-model="rememberMe" type="checkbox" /><span>保持登录</span></label>
              <button type="button" class="business-text-button" :aria-expanded="helpOpen" aria-controls="login-help" @click="helpOpen = !helpOpen">登录遇到问题？</button>
            </div>
            <p v-if="helpOpen" id="login-help" class="business-notice" role="status">请联系系统管理员，确认账号状态或重置登录密码。</p>
            <button type="submit" class="business-submit" :disabled="signingIn || entering || !ticket" aria-describedby="verification-hint">
              <span>{{ signingIn ? '登录中…' : '登录工作空间' }}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>
            </button>
            <span id="verification-hint" class="business-sr-only">{{ ticket ? '安全验证已完成，可以登录。' : '请先完成安全验证，再登录。' }}</span>
          </form>
        </div>
      </section>
    </main>

    <!-- 原生弹窗保留真实挑战图片、键盘滑块和重试入口；演示原型的固定校验位置不进入正式源码。 -->
    <dialog id="puzzle-dialog" ref="puzzleDialog" class="business-puzzle-dialog" aria-labelledby="puzzle-title" aria-describedby="puzzle-help" @close="restorePuzzleFocus">
      <div class="business-dialog-heading">
        <h2 id="puzzle-title">拖动滑块，完成拼图</h2>
        <button type="button" class="business-icon-button" aria-label="关闭验证窗口" @click="closePuzzle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
      </div>
      <div class="business-puzzle-control" :aria-busy="preparing || verifying">
        <div class="business-puzzle-image">
          <template v-if="puzzle">
            <img class="business-puzzle-background" :src="puzzle.background" alt="拖动拼图，对齐图片中的缺口" draggable="false" />
            <img class="business-puzzle-piece" :src="puzzle.piece" alt="" draggable="false" :style="{left:position/320*100+'%',top:puzzle.top/140*100+'%'}" />
          </template>
          <span v-if="preparing || verifying" class="business-puzzle-status" role="status"><span class="business-spinner small"></span>{{ preparing ? '正在加载拼图' : '正在校验拼图' }}</span>
          <span v-else-if="ticket" class="business-puzzle-status business-puzzle-success" role="status">验证通过</span>
          <span v-else-if="!puzzle" class="business-puzzle-status">拼图暂不可用，请点击换一张重试。</span>
        </div>
        <label for="login-slide">{{ ticket ? '验证通过' : '拖动滑块，将拼图移入缺口' }}</label>
        <input id="login-slide" v-model.number="position" type="range" min="0" max="274" step="1" :disabled="!puzzle || !!ticket || verifying || preparing" :aria-valuetext="'已移动 ' + position + '，可用方向键微调并按回车校验'" aria-describedby="puzzle-help" @pointerup="verify" @keydown.enter.prevent="verify" />
        <p id="puzzle-help" class="business-puzzle-help">可用方向键微调位置，按回车或点击校验拼图。</p>
        <p v-if="puzzleError" role="alert" class="business-error">{{ puzzleError }}</p>
        <div class="business-puzzle-actions">
          <button type="button" class="business-text-button" :disabled="preparing || verifying || signingIn" @click="resetSlide">换一张</button>
          <button type="button" class="business-puzzle-confirm" :disabled="!puzzle || !!ticket || verifying || preparing" @click="verify">{{ verifying ? '校验中…' : '校验拼图' }}</button>
        </div>
      </div>
    </dialog>
  </div>
</template>

<!-- 样式内联并保持 scoped，避免 Windows 下外部 style src 被解析到盘符根目录。 -->
<style scoped>
/* 仅登录门户占据文档时锁定外层滚动；选择器随组件卸载失效，无需用脚本维护或恢复滚动状态。 */
:global(html:has(.business-login)), :global(body:has(.business-login)) { height: 100dvh; min-height: 0; overflow: hidden; overscroll-behavior: none; }
/* 公司 Logo 的蓝橙配色只映射到登录门户；认证提示继续使用原有成功、错误语义。 */
.business-login {
  --rs-primary: var(--rs-brand-action);
  --rs-primary-hover: var(--rs-brand-action-hover);
  --rs-primary-pressed: var(--rs-brand-action-pressed);
  --rs-primary-soft: var(--rs-brand-blue-soft);
  --login-canvas: #f7fafb;
  --login-ease: cubic-bezier(.23, 1, .32, 1);
  --login-field-surface: #f7fafc;
  position: fixed;
  inset: 0;
  isolation: isolate;
  display: flex;
  width: 100%;
  height: 100dvh;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  padding: 0 clamp(24px, 2.2vw, 48px);
  color: var(--rs-text);
  background: radial-gradient(ellipse at 12% 18%, var(--rs-brand-orange-soft) 0, transparent 43%), radial-gradient(ellipse at 19% 62%, var(--rs-brand-blue-soft) 0, transparent 52%), linear-gradient(110deg, #f2f8fb, var(--login-canvas) 58%, #fdfcf9);
  font-family: "Segoe UI", var(--rs-font);
}
.business-backdrop { position: absolute; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
.business-backdrop::after { position: absolute; inset: 0; content: ""; background: linear-gradient(90deg, transparent 38%, #f7fafb45 64%, #fdfcf988); }
/* 聚光收紧为鼠标周围的小光点，只平移、不循环缩放；自身百分比居中，触屏不会触发。 */
.business-pointer-glow { position: absolute; top: 0; left: 0; width: 96px; height: 96px; border-radius: 50%; opacity: var(--glow-visible, 0); background: radial-gradient(ellipse at 42% 42%, color-mix(in srgb, var(--rs-brand-blue) 24%, transparent), transparent 60%), radial-gradient(ellipse at 60% 58%, color-mix(in srgb, var(--rs-brand-orange) 22%, transparent), transparent 65%); transform: translate3d(var(--glow-x, 0px), var(--glow-y, 0px), 0) translate(-50%, -50%); transition: transform 120ms ease-out, opacity 180ms ease !important; }
/* 品牌靠页面左上角定位，不再跟随居中的表单宽度；主区域为它预留顶部空间。 */
.business-header { position: absolute; top: 28px; left: clamp(24px, 2.2vw, 48px); z-index: 1; display: flex; align-items: center; gap: 16px; max-width: calc(100% - 48px); min-height: 48px; }
.business-brand { display: flex; align-items: center; gap: 12px; }
.business-brand-mark { display: block; flex-shrink: 0; width: 48px; height: 44px; object-fit: contain; }
.business-brand-copy { display: grid; gap: 2px; line-height: 1.3; white-space: nowrap; }
.business-brand-copy strong { font-size: 19px; font-weight: 700; letter-spacing: 1.5px; }
.business-brand-copy small { color: var(--rs-text-secondary); font-size: 9px; letter-spacing: 2.3px; }
.business-brand-divider { width: 1px; height: 25px; margin: 0 6px 0 9px; background: var(--rs-border-strong); }
.business-brand-product { color: var(--rs-text-secondary); font-size: 13px; letter-spacing: .8px; }
.business-login button svg, .business-input > svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.business-login button { transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease, transform 180ms var(--login-ease), box-shadow 180ms ease !important; }
.business-login :focus-visible { outline: 3px solid var(--rs-primary); outline-offset: 3px; }
.business-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* 右侧适度留白让登录框向左收，地图继续占满剩余空间；不恢复整页居中宽度限制。 */
.business-stage { display: grid; flex: 1; min-height: 0; grid-template-columns: minmax(0, 1fr) minmax(0, clamp(384px, 25vw, 520px)); grid-template-rows: minmax(0, 1fr); column-gap: clamp(24px, 2.2vw, 48px); align-items: center; justify-items: end; width: 100%; padding: 88px clamp(32px, 5vw, 144px) 24px 0; }
.business-world-map { width: 100%; min-width: 0; min-height: 0; pointer-events: none; }
.business-portal { position: relative; width: min(clamp(384px, 25vw, 520px), 100%); max-height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; border: 1px solid #fff; border-radius: 24px; background: #ffffffed; box-shadow: 0 24px 80px color-mix(in srgb, var(--rs-primary) 8%, transparent), 0 2px 8px color-mix(in srgb, var(--rs-primary) 3%, transparent), inset 0 0 0 1px #fff; animation: business-portal-in 420ms 60ms var(--login-ease) backwards !important; }
@keyframes business-portal-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }

/* 输入焦点使用边框与柔和光圈反馈；禁用主操作仍由服务端票据决定，不依赖动画状态。 */
.business-form-panel { min-width: 0; width: 100%; padding: 44px; }
.business-form-heading { text-align: center; }
.business-form-heading::before { display: block; width: 32px; height: 3px; margin: 0 auto 17px; border-radius: 2px; background: linear-gradient(90deg, var(--rs-brand-blue) 58%, var(--rs-brand-orange) 58%); content: ""; }
.business-form-heading h1 { margin: 0; font-size: 32px; line-height: 1.4; font-weight: 600; letter-spacing: -.6px; }
.business-form { margin-top: 32px; }
.business-field { margin-bottom: 22px; }
.business-field label, .business-field-label { display: block; margin-bottom: 9px; font-size: 13px; font-weight: 500; }
.business-input { display: flex; align-items: center; gap: 12px; min-height: 52px; padding: 0 14px; border: 1px solid var(--rs-border-strong); border-radius: 10px; background: var(--login-field-surface); transition: border-color 180ms ease, box-shadow 220ms ease, background-color 180ms ease !important; }
.business-input:focus-within { border-color: var(--rs-primary); background: white; box-shadow: 0 0 0 4px color-mix(in srgb, var(--rs-primary) 12%, transparent), 0 4px 14px color-mix(in srgb, var(--rs-primary) 5%, transparent); }
.business-input > svg { flex-shrink: 0; width: 18px; height: 18px; color: var(--rs-text-secondary); transition: color 180ms ease, transform 220ms var(--login-ease) !important; }
.business-input:focus-within > svg { color: var(--rs-primary); transform: scale(1.12); }
.business-input input { min-width: 0; width: 100%; height: 50px; padding: 0; border: 0; outline: none; color: var(--rs-text); background: transparent; font-size: 14px; }
/* 外层 focus-within 已完整覆盖输入区域；内层不再叠加全局方形 outline，键盘焦点仍清晰可见。 */
.business-input input:focus-visible { outline: none; }
.business-input input::placeholder { color: var(--rs-text-secondary); opacity: 1; }
.business-icon-button { display: grid; place-items: center; flex-shrink: 0; width: 44px; height: 44px; border: 0; border-radius: 7px; color: var(--rs-text-secondary); background: transparent; }
.business-password-toggle { margin-right: -5px; }
.business-login .business-password-toggle svg { width: 18px; height: 18px; }
.business-verification-trigger { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 10px 14px; border: 1px solid var(--rs-border-strong); border-radius: 10px; color: var(--rs-text-secondary); background: var(--login-field-surface); font-size: 13px; text-align: left; }
.business-verification-icon { flex-shrink: 0; color: var(--rs-primary); }
.business-login .business-verification-arrow { flex-shrink: 0; width: 15px; height: 15px; margin-left: auto; transition: transform 220ms var(--login-ease) !important; }
.business-verification-trigger.verified { border-color: #8cbfb0; color: var(--rs-success); background: var(--rs-success-soft); }
.business-verification-trigger.verified .business-verification-icon { color: var(--rs-success); }
.business-form-options { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 16px 0 20px; }
.business-remember { display: flex; align-items: center; gap: 8px; min-height: 44px; color: var(--rs-text-secondary); font-size: 12px; cursor: pointer; }
.business-remember input { width: 15px; height: 15px; margin: 0; accent-color: var(--rs-primary); }
.business-text-button { min-height: 44px; padding: 4px 0; border: 0; color: var(--rs-text-secondary); background: transparent; font-size: 12px; }
.business-submit { display: flex; align-items: center; justify-content: center; gap: 12px; width: 100%; min-height: 52px; padding: 0 18px; border: 0; border-radius: 10px; color: white; background: var(--rs-primary); font-size: 14px; font-weight: 500; letter-spacing: 1px; box-shadow: 0 4px 12px color-mix(in srgb, var(--rs-primary) 12%, transparent); }
.business-submit:disabled { background: color-mix(in srgb, var(--rs-primary) 55%, #9baeb5); box-shadow: none; }
.business-login .business-submit svg { width: 17px; height: 17px; transition: transform 220ms var(--login-ease) !important; }
.business-notice, .business-error { margin: 0 0 18px; padding: 10px 12px; border-left: 2px solid var(--rs-primary); color: var(--rs-text); background: var(--rs-primary-soft); font-size: 12px; line-height: 1.7; }
.business-error { border-color: var(--rs-danger); color: var(--rs-danger); background: var(--rs-danger-soft); }

/* 拼图缩放比例与提交坐标保持一致；原生模态语义、方向键与焦点恢复独立于装饰动效。 */
.business-puzzle-dialog { width: min(410px, calc(100% - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 25px; border: 1px solid var(--rs-border); border-radius: 14px; color: var(--rs-text); background: var(--rs-surface); box-shadow: 0 24px 80px #0003; }
/* 离场期间仅保留可见性，不保留模态状态或接收点击；不支持离散过渡时自然退化为立即关闭。 */
.business-puzzle-dialog.business-puzzle-animated { opacity: 0; transform: translateY(6px) scale(.98); pointer-events: none; transition: opacity 140ms ease, transform 140ms var(--login-ease), display 140ms allow-discrete, overlay 140ms allow-discrete !important; }
.business-puzzle-dialog.business-puzzle-animated[open] { opacity: 1; transform: none; pointer-events: auto; transition-duration: 200ms !important; }
@starting-style {
  .business-puzzle-dialog.business-puzzle-animated[open] { opacity: 0; transform: translateY(10px) scale(.97); }
}
.business-puzzle-dialog::backdrop { background: #0d192766; }
.business-dialog-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.business-dialog-heading h2 { margin: 0; font-size: 17px; font-weight: 600; }
.business-puzzle-image { position: relative; overflow: hidden; aspect-ratio: 320/140; margin-top: 20px; margin-bottom: 17px; border-radius: 6px; background: var(--rs-brand-blue-soft); }
.business-puzzle-background { display: block; width: 100%; height: 100%; }
.business-puzzle-piece { position: absolute; width: 14.375%; height: 32.857%; filter: drop-shadow(0 1px 2px #10203070); }
.business-puzzle-status { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; color: var(--rs-text-secondary); background: #f4f6fae8; font-size: 12px; text-align: center; }
.business-puzzle-success { color: var(--rs-success); background: #edf8f4e8; font-weight: 600; }
.business-puzzle-control > label { font-size: 12px; }
.business-puzzle-control input[type="range"] { width: 100%; height: 40px; margin: 12px 0 0; appearance: none; border-radius: 6px; background: var(--rs-brand-blue-soft); cursor: ew-resize; touch-action: pan-y; }
.business-puzzle-control input[type="range"]:disabled { cursor: default; opacity: .6; }
.business-puzzle-control input::-webkit-slider-thumb { width: 42px; height: 40px; appearance: none; border: 2px solid white; border-radius: 6px; background: var(--rs-primary); box-shadow: 0 1px 3px #1f2b3d30; }
.business-puzzle-control input::-moz-range-thumb { width: 40px; height: 38px; border: 2px solid white; border-radius: 6px; background: var(--rs-primary); }
.business-puzzle-help { margin: 8px 0 17px; color: var(--rs-text-secondary); font-size: 11px; line-height: 1.7; }
.business-puzzle-actions { display: flex; align-items: center; justify-content: space-between; margin-top: 17px; }
.business-puzzle-confirm { min-height: 44px; padding: 8px 18px; border: 0; border-radius: 7px; color: white; background: var(--rs-primary); font-size: 13px; }
.business-puzzle-confirm:disabled { opacity: .6; }
.business-text-button:disabled { color: var(--rs-text-faint); }

/* 加载层仅表示真实请求；短请求无需等待入场完成，离场也不阻挡恢复后的表单。 */
.business-transition { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; background: #f7fafbf5; }
.business-transition h2 { margin: 0; font-size: 18px; }
.business-spinner { display: inline-block; width: 32px; height: 32px; border: 3px solid var(--rs-brand-blue-soft); border-top-color: var(--rs-primary); border-radius: 50%; animation: business-login-spin .8s linear infinite !important; }
.business-spinner.small { width: 16px; height: 16px; border-width: 2px; }
.business-feedback-enter-active { transition: opacity 160ms ease 100ms !important; }
.business-feedback-leave-active { transition: opacity 120ms ease !important; pointer-events: none; }
.business-feedback-enter-from, .business-feedback-leave-to { opacity: 0; }
@keyframes business-login-spin { to { transform: rotate(360deg); } }

/* 按压反馈兼顾触屏，悬停位移只用于精确指针；键盘操作不位移，所有反馈均不延迟点击。 */
.business-login button:active:not(:disabled):not(:focus-visible) { transform: scale(.98); }
@media (hover: hover) and (pointer: fine) {
  .business-icon-button:hover { color: var(--rs-primary); background: var(--rs-primary-soft); }
  .business-input:hover:not(:focus-within) { border-color: color-mix(in srgb, var(--rs-primary) 45%, var(--rs-border-strong)); background: white; }
  .business-verification-trigger:hover:not(:disabled) { border-color: var(--rs-primary); background: var(--rs-primary-soft); box-shadow: 0 6px 18px color-mix(in srgb, var(--rs-primary) 9%, transparent); transform: translateY(-2px); }
  .business-verification-trigger:hover:not(:disabled) .business-verification-arrow { transform: translateX(4px); }
  .business-submit:hover:not(:disabled), .business-puzzle-confirm:hover:not(:disabled) { background: var(--rs-primary-hover); box-shadow: 0 8px 20px color-mix(in srgb, var(--rs-primary) 18%, transparent); transform: translateY(-2px); }
  .business-submit:hover:not(:disabled) svg { transform: translateX(4px); }
  .business-text-button:hover:not(:disabled) { color: var(--rs-primary); }
}

/* 窄屏将独立表单居中，地图退为低对比背景；保留卡片内部滚动以适应软键盘。 */
@media (min-width: 1600px) {
  .business-form-panel { padding: 48px 52px; }
  .business-form-heading h1 { font-size: 36px; }
  .business-field label, .business-field-label { font-size: 14px; }
  .business-input, .business-verification-trigger, .business-submit { min-height: 56px; }
  .business-input input { height: 54px; font-size: 16px; }
  .business-verification-trigger, .business-submit { font-size: 15px; }
  .business-remember, .business-text-button { font-size: 13px; }
}
@media (max-width: 1024px) {
  .business-stage { grid-template-columns: minmax(0, 1fr); justify-items: center; padding-right: 0; }
  .business-world-map { position: absolute; top: 52%; left: 50%; width: min(1100px, 120vw); opacity: .22; transform: translate(-50%, -50%); }
  .business-portal { width: min(440px, 100%); }
  .business-form-panel { padding: 40px; }
}
@media (max-width: 760px) {
  .business-login { padding: 0 24px; }
  .business-header { top: 24px; left: 24px; min-height: 42px; }
  .business-brand-mark { width: 42px; height: 38px; }
  .business-brand-copy strong { font-size: 17px; }
  .business-brand-product { font-size: 12px; }
  .business-stage { justify-items: center; padding: 96px 0 24px; }
  .business-portal { max-width: 440px; border-radius: 20px; }
  .business-form-panel { padding: 36px 30px; }
  .business-form-heading h1 { font-size: 29px; }
  .business-input input { font-size: 16px; }
}
@media (max-width: 380px) {
  .business-login { padding: 0 16px; }
  .business-header { left: 16px; max-width: calc(100% - 32px); }
  .business-brand-divider { margin: 0 2px; }
  .business-brand { gap: 9px; }
  .business-form-panel { padding: 32px 22px; }
  .business-form-options { gap: 6px; }
  .business-puzzle-dialog { padding: 20px; }
}
/* 高度受限时减少上下留白，品牌仍有预留空间；超出的表单内容继续在卡片内滚动。 */
@media (max-height: 680px) {
  .business-stage { padding-top: 88px; padding-bottom: 24px; }
  .business-form-panel { padding-block: 24px; }
}
</style>
