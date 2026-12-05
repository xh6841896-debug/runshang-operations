import { computed, reactive, ref, watch } from "vue";
import { useAuthStore } from "../stores/auth";

export const noticeKinds = ["CONFIRMATION", "CLOSURE", "STAGE", "MILESTONE", "TASK", "EXECUTION", "ACTIVITY", "MATERIAL", "INDICATOR", "ISSUE", "ENTERPRISE_SERVICE"] as const;
export interface UserPreferences { home: "/" | "/projects" | "/activities" | "/tasks" | "/materials" | "/races"; pageSize: number; density: "comfortable" | "compact"; unreadOnly: boolean; noticeKinds: string[] }
const defaults = (): UserPreferences => ({ home: "/", pageSize: 10, density: "comfortable", unreadOnly: false, noticeKinds: [...noticeKinds] });
const accounts = new Map<string, UserPreferences>(), anonymous = reactive(defaults());

/** 工作习惯仅按员工保存到当前浏览器，不保存业务数据或凭据；旧值损坏时逐项恢复默认。 */
export function useUserPreferences() {
  const auth = useAuthStore();
  return computed(() => {
    const id = auth.user?.id;
    if (!id) return anonymous;
    if (!accounts.has(id)) {
      const value = defaults();
      try {
        const saved = JSON.parse(localStorage.getItem("runshang.user-preferences.v1:" + id) || "null");
        if (["/", "/projects", "/activities", "/tasks", "/materials", "/races"].includes(saved?.home)) value.home = saved.home;
        if ([10, 20, 25, 50, 100].includes(saved?.pageSize)) value.pageSize = saved.pageSize;
        if (saved?.density === "compact") value.density = "compact";
        if (typeof saved?.unreadOnly === "boolean") value.unreadOnly = saved.unreadOnly;
        if (Array.isArray(saved?.noticeKinds)) value.noticeKinds = noticeKinds.filter(kind => saved.noticeKinds.includes(kind));
      } catch { /* 本地存储不可用时仍允许本次会话调整工作习惯。 */ }
      const state = reactive(value);
      watch(state, value => { try { localStorage.setItem("runshang.user-preferences.v1:" + id, JSON.stringify(value)); } catch { /* 不阻断业务操作。 */ } }, { deep: true, flush: "sync" });
      accounts.set(id, state);
    }
    return accounts.get(id)!;
  });
}

/** 列表首次打开时采用默认条数，后续单页手动调整仍由原分页逻辑管理。 */
export function useDefaultPageSize() { return ref(useUserPreferences().value.pageSize); }

/** 默认首页只能选有权限的业务入口，不把个人偏好当作授权。 */
export function preferredHome() {
  const auth = useAuthStore(), home = useUserPreferences().value.home;
  return ["/projects", "/activities", "/tasks"].includes(home) && !auth.can("project:read")
    || home === "/materials" && !auth.can("project:read") && !auth.can("resource:read")
    || home === "/races" && !auth.can("race:read") ? "/" : home;
}
