// 重建组件使用 Vue、Router 和现有认证实现；不加载服务器的框架运行时或入口脚本。
export {
  withCtx,
  openBlock,
  createBlock,
  defineComponent,
  createElementBlock,
  createElementVNode,
  createCommentVNode,
  unref,
  computed,
  createTextVNode,
  resolveComponent,
  renderSlot,
  renderList,
  nextTick,
  onBeforeUnmount,
  withModifiers,
  withDirectives,
  ref,
  vModelCheckbox,
  toDisplayString,
  vModelRadio,
  watch,
  normalizeStyle,
  normalizeClass,
  createStaticVNode,
  onMounted,
  createVNode,
  vModelText,
  Fragment,
  vModelDynamic,
  withKeys,
  vModelSelect,
  onUnmounted,
  resolveDynamicComponent,
  readonly,
  vShow,
  Transition,
  resolveDirective,
  inject,
  reactive,
  useModel,
  mergeModels,
  provide,
  defineAsyncComponent,
  useId,
  Suspense,
} from "vue";
export { useRoute, useRouter, RouterLink, routeLocationKey, onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";
export { ElDrawer, ElDialog } from "element-plus";
export { ApiError, apiRequest, downloadArchive } from "../api/http";
export { useAuthStore } from "../stores/auth";
export {
  preferredHome,
  usePreferredPageSize,
  useUserPreferences,
  NOTICE_KINDS,
} from "../composables/useUserPreferences";
export { useFormFeedback } from "../composables/useFormFeedback";
export { appPath } from "../app-path";

// 动态组件交由 Vite 正常追踪和拆包，旧的预载提示不携带运行时静态资源地址。
export const preloadModule = (loader) => loader();
