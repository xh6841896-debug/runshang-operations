import { computed, reactive, ref, watch } from "vue";
import { useAuthStore } from "../stores/auth";

/** 工作区偏好只按员工保存显示选项；不保存业务数据或认证凭据。 */
export const NOTICE_KINDS = [
  "CONFIRMATION",
  "CLOSURE",
  "STAGE",
  "MILESTONE",
  "TASK",
  "EXECUTION",
  "ACTIVITY",
  "MATERIAL",
  "INDICATOR",
  "ISSUE",
  "ENTERPRISE_SERVICE",
];
interface UserPreferences {
  home: string;
  pageSize: number;
  density: string;
  unreadOnly: boolean;
  noticeKinds: string[];
}
const defaults = (): UserPreferences => ({
  home: "/",
  pageSize: 10,
  density: "comfortable",
  unreadOnly: false,
  noticeKinds: [...NOTICE_KINDS],
});
const accounts = new Map<string, UserPreferences>();
const anonymous = reactive(defaults());

/** 损坏的本机偏好回到默认值，切换员工后读取独立存储键。 */
export function useUserPreferences() {
  const auth = useAuthStore();
  return computed(() => {
    const id = auth.user?.id;
    if (!id) return anonymous;
    if (!accounts.has(id)) {
      const value = defaults();
      try {
        const saved = JSON.parse(localStorage.getItem("runshang.user-preferences.v1:" + id) || "null");
        if (["/", "/projects", "/races"].includes(saved?.home)) value.home = saved.home;
        if ([10, 20, 25, 50, 100].includes(saved?.pageSize)) value.pageSize = saved.pageSize;
        if (saved?.density === "compact") value.density = "compact";
        if (typeof saved?.unreadOnly === "boolean") value.unreadOnly = saved.unreadOnly;
        if (Array.isArray(saved?.noticeKinds))
          value.noticeKinds = NOTICE_KINDS.filter((kind) => saved.noticeKinds.includes(kind));
      } catch {
        /* 存储不可用不阻断登录和页面访问。 */
      }
      const state = reactive(value);
      watch(
        state,
        (next) => {
          try {
            localStorage.setItem("runshang.user-preferences.v1:" + id, JSON.stringify(next));
          } catch {
            /* 当前会话仍保留偏好，不将偏好发往业务接口。 */
          }
        },
        { deep: true, flush: "sync" },
      );
      accounts.set(id, state);
    }
    return accounts.get(id)!;
  });
}

/** 默认首页必须同时满足当前员工的菜单权限；这不是服务端授权的替代。 */
export function preferredHome(): string {
  const auth = useAuthStore();
  const home = useUserPreferences().value.home;
  return (home === "/projects" && !auth.can("project:read")) || (home === "/races" && !auth.can("race:read"))
    ? "/"
    : home;
}

export function usePreferredPageSize() {
  return ref(useUserPreferences().value.pageSize);
}
