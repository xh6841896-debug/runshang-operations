<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ApiError, apiRequest } from "../api/http";
import { useAuthStore } from "../stores/auth";
import { useInterfaceMotion } from "../composables/useInterfaceMotion";
import { useTransientMessage } from "../composables/useTransientMessage";
import LoginWorkspaceVisual from "../components/login/LoginWorkspaceVisual.vue";
import brandLogo from "../assets/brand-logo-transparent.png";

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

// 刷新挑战时清空旧票据，沿用 320×140 的服务端逻辑画布，不在浏览器保存认证数据。
async function resetSlide() {
  if (preparing.value) return;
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
onMounted(() => { if (route.query.reason === "security-updated") notice.value = "密码已更新，请重新登录。"; void resetSlide(); });
</script>

<template>
  <div class="business-login" :data-motion="motionEnabled ? 'on' : 'off'">
    <!-- 浅色背景覆盖窗口，大面板左侧为本地动态视觉，右侧沿用真实登录表单。 -->
    <div class="business-backdrop" aria-hidden="true"></div>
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
      <section class="business-portal" aria-labelledby="login-title" :aria-busy="signingIn">
        <!-- 装饰与认证分栏；图形不包含账号信息，也不参与键盘导航。 -->
        <div class="business-visual-panel"><LoginWorkspaceVisual /></div>
        <div class="business-form-panel">
          <div class="business-form-heading">
            <h1 id="login-title">登录工作空间</h1>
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

<!-- 登录样式独立隔离，保证全屏铺底、分栏布局与业务页面互不影响。 -->
<style scoped>
/* 登录固定覆盖可视窗口；只有最外层在短屏滚动，避免表单与页面出现双滚动条。 */
:global(html:has(.business-login)), :global(body:has(.business-login)), :global(#app:has(.business-login)) { height:100dvh; min-height:0; margin:0; padding:0; overflow:hidden; }
.business-login { --login-ease:cubic-bezier(.22,1,.36,1); --login-field-surface:#fff; position:fixed; inset:0; width:100dvw; height:100dvh; isolation:isolate; overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain; color:var(--rs-text); background:#eff6f4; font-family:var(--rs-font); }
.business-backdrop { position:fixed; inset:0; z-index:-1; overflow:hidden; pointer-events:none; background:linear-gradient(130deg,#f6f8f2 0%,#edf6f4 46%,#eaf2f8 100%); }
.business-backdrop::before { position:absolute; inset:-20%; content:""; background:radial-gradient(ellipse at 12% 15%,#d5eae0c0,transparent 40%),radial-gradient(ellipse at 85% 90%,#d3e6f3c0,transparent 45%); animation:business-ambient-drift 18s ease-in-out infinite !important; }
.business-backdrop::after { position:absolute; inset:0; content:""; background-image:radial-gradient(#73988a28 .7px,transparent .7px); background-size:9px 9px; opacity:.28; }
@keyframes business-ambient-drift { 50% { transform:translate(3%,2%) scale(1.04); } }
.business-header { position:absolute; top:clamp(24px,3.8vw,48px); left:clamp(24px,4vw,64px); z-index:2; max-width:calc(100% - 48px); }
.business-brand { display:flex; align-items:center; gap:12px; color:#27453f; }
.business-brand-mark { display:block; width:44px; height:44px; flex-shrink:0; object-fit:contain; }
.business-brand-copy { display:grid; gap:2px; line-height:1.3; white-space:nowrap; }
.business-brand-copy strong { font-size:18px; font-weight:650; letter-spacing:1.2px; }
.business-brand-copy small { color:#7b9690; font-size:9px; letter-spacing:2.4px; }
.business-brand-divider { width:1px; height:28px; margin:0 4px; background:#b7cdc5; }
.business-brand-product { color:#67847b; font-size:12px; letter-spacing:.6px; }
.business-stage { display:grid; width:100%; min-height:100dvh; padding:96px 32px; place-items:center; }
.business-portal { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); position:relative; width:min(1040px,100%); min-height:586px; overflow:hidden; border:1px solid #ffffffd9; border-radius:22px; background:#fff; box-shadow:0 24px 90px #456e6314,0 4px 18px #456e6309; animation:business-portal-in 520ms var(--login-ease) backwards !important; }
@keyframes business-portal-in { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:none; } }
.business-visual-panel { position:relative; min-height:100%; overflow:hidden; background:linear-gradient(145deg,#eaf4eb,#edf8f4 45%,#e5f1f4); }
.business-visual-panel::before { position:absolute; content:""; width:76%; aspect-ratio:1; border:1px solid #ffffffb3; border-radius:50%; left:12%; top:17%; box-shadow:0 0 0 56px #ffffff28,0 0 0 112px #ffffff17; }
.business-form-panel { width:100%; padding:48px clamp(32px,4vw,64px) 42px; align-self:center; }
.business-form-heading { margin-bottom:30px; }
.business-form-heading h1 { margin:0; color:#24413b; font-size:28px; line-height:1.4; font-weight:650; letter-spacing:-.7px; }
.business-form { margin-top:0; }
.business-field { margin-bottom: 22px; }
.business-field label, .business-field-label { display: block; margin-bottom: 9px; font-size: 12px; font-weight: 500; }
.business-input { display: flex; align-items: center; gap: 12px; min-height: 50px; padding: 0 14px; border: 1px solid var(--rs-border-strong); border-radius: 7px; background: var(--login-field-surface); transition: border-color 180ms, box-shadow 180ms; }
.business-input:focus-within { border-color: var(--rs-primary); box-shadow: 0 0 0 3px #1267a710; }
.business-input input { min-width: 0; width: 100%; height: 48px; padding: 0; border: 0; outline: none; color: var(--rs-text); background: transparent; font-size: 14px; }
.business-input input:focus-visible { outline: none; }
.business-input input::placeholder { color: var(--rs-text-faint); }
.business-login button svg, .business-input > svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.business-input > svg { flex-shrink: 0; width: 17px; height: 17px; color: var(--rs-text-secondary); }
.business-login button { transition: background-color 180ms, border-color 180ms, color 180ms, transform 180ms var(--login-ease), box-shadow 180ms; }
.business-login :focus-visible { outline: 3px solid var(--rs-primary); outline-offset: 3px; }
.business-sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.business-icon-button { display: grid; place-items: center; flex-shrink: 0; width: 40px; height: 40px; border: 0; border-radius: 5px; color: var(--rs-text-secondary); background: transparent; }
.business-password-toggle { margin-right: -5px; }
.business-login .business-password-toggle svg { width: 18px; height: 18px; }
.business-verification-trigger { display: flex; align-items: center; gap: 11px; width: 100%; min-height: 50px; padding: 10px 14px; border: 1px solid var(--rs-border-strong); border-radius: 7px; color: var(--rs-text-secondary); background: var(--rs-surface-subtle); font-size: 12px; text-align: left; }
.business-verification-icon { flex-shrink: 0; color: var(--rs-primary); }
.business-login .business-verification-arrow { flex-shrink: 0; width: 14px; height: 14px; margin-left: auto; }
.business-verification-trigger.verified { border-color: #93c2af; color: var(--rs-success); background: var(--rs-success-soft); }
.business-verification-trigger.verified .business-verification-icon { color: var(--rs-success); }
.business-form-options { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 13px 0 18px; }
.business-remember { display: flex; align-items: center; gap: 8px; min-height: 44px; color: var(--rs-text-secondary); font-size: 12px; cursor: pointer; }
.business-remember input { width: 15px; height: 15px; margin: 0; accent-color: var(--rs-primary); }
.business-text-button { min-height: 44px; padding: 4px 0; border: 0; color: var(--rs-text-secondary); background: transparent; font-size: 12px; }
.business-submit { display: flex; align-items: center; justify-content: center; gap: 12px; width: 100%; min-height: 50px; padding: 0 18px; border: 0; border-radius: 7px; color: #fff; background: var(--rs-primary); font-size: 14px; font-weight: 500; }
.business-submit:disabled { opacity: .55; box-shadow: none; }
.business-login .business-submit svg { width: 17px; height: 17px; }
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

/* 窄屏将装饰压成上方小幅动态视觉；表单保持完整，短窗口只滚动整个登录面板。 */
@media (max-width:900px) {
  .business-form-panel { padding:38px 30px; }
  .business-portal { min-height:560px; grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr); }
  .business-brand-product { font-size:11px; }
}
@media (max-width:700px) {
  .business-header { top:22px; left:22px; max-width:calc(100% - 44px); }
  .business-brand { gap:10px; }.business-brand-mark { width:38px; height:38px; }.business-brand-copy strong { font-size:16px; }
  .business-brand-product,.business-brand-divider { display:none; }
  .business-stage { padding:84px 20px; }
  .business-portal { width:min(440px,100%); min-height:0; grid-template-columns:minmax(0,1fr); border-radius:18px; }
  .business-visual-panel { min-height:126px; height:126px; }
  .business-visual-panel :deep(.login-visual-art) { width:250px; height:258px; transform:translateY(-2px); }
  .business-visual-panel::before { width:260px; top:-90px; left:calc(50% - 130px); }
  .business-form-panel { padding:27px 26px 29px; }
  .business-form-heading { margin-bottom:23px; }.business-form-heading h1 { font-size:25px; }
  .business-field { margin-bottom:18px; }.business-form-options { margin-block:9px 14px; }
  .business-input input { font-size:16px; }
}
@media (max-width:360px) {
  .business-stage { padding-inline:14px; }.business-form-panel { padding-inline:20px; }.business-form-options { gap:8px; }
  .business-visual-panel { min-height:104px; height:104px; }
}
@media (min-width:701px) and (max-height:730px) {
  .business-header { top:19px; }.business-stage { padding-block:82px; }
  .business-portal { min-height:0; }.business-form-panel { padding-block:32px; }
  .business-form-heading { margin-bottom:23px; }.business-field { margin-bottom:18px; }
}
</style>
