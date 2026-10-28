import { computed, reactive, watch } from "vue";
import { useAuthStore } from "../stores/auth";

export interface WorkspaceWidgets { weather: boolean; calendar: boolean; updates: boolean }
// 日历作为每日计划入口默认显示；员工已保存的开关优先，天气和动态仍由员工选择。
const defaults = (): WorkspaceWidgets => ({ weather: false, calendar: true, updates: false });
const accountPreferences = new Map<string, WorkspaceWidgets>();
const anonymousPreferences = reactive(defaults());

/** 只保存当前账号的三个显示开关，不存业务数据、定位坐标或身份凭据；坏配置回到轻量默认值。 */
function forAccount(id: string | undefined): WorkspaceWidgets {
  if (!id) return anonymousPreferences;
  const existing = accountPreferences.get(id);
  if (existing) return existing;
  const value = defaults();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("runshang.workspace-widgets.v1:" + id) || "null");
    if (saved && typeof saved === "object") for (const key of Object.keys(value) as (keyof WorkspaceWidgets)[]) {
      const entry = (saved as Record<string, unknown>)[key];
      if (typeof entry === "boolean") value[key] = entry;
    }
  } catch { /* 浏览器禁止存储或旧值损坏时仍能使用工作台，本次显示设置保留在内存。 */ }
  const state = reactive(value); accountPreferences.set(id, state); return state;
}

/** 账号菜单与工作台共享同一份响应式偏好，路由切换不重置；换账号使用独立存储键。 */
export function useWorkspacePreferences() {
  const auth = useAuthStore();
  const widgets = computed(() => forAccount(auth.user?.id));
  watch(widgets, value => {
    const id = auth.user?.id;
    if (!id) return;
    try { localStorage.setItem("runshang.workspace-widgets.v1:" + id, JSON.stringify({ weather: value.weather, calendar: value.calendar, updates: value.updates })); }
    catch { /* 存储不可用不阻断显示切换，也不将偏好发送到业务接口。 */ }
  }, { deep: true, flush: "sync" });
  return widgets;
}
