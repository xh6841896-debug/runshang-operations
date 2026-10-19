import { computed, ref, type Ref } from "vue";
import { useAuthStore } from "../stores/auth";

// linear 延续既有紧凑模板的标识，由 App 映射为新黑白主题；classic 保留原系统基础样式。
export type Appearance = "classic" | "linear";
const preferences = new Map<string, Ref<Appearance>>();
const storageKey = (id: string) => "runshang.appearance.v1:" + id;

/** 偏好按员工隔离，仅接受既有的两个样式值；未知或损坏的历史配置默认使用新黑白主题。 */
function forAccount(id: string): Ref<Appearance> {
  const existing = preferences.get(id);
  if (existing) return existing;
  let saved: Appearance = "linear";
  try {
    if (localStorage.getItem(storageKey(id)) === "classic") saved = "classic";
  } catch { /* 浏览器禁止本地存储时仍允许在当前会话切换，不影响员工登录。 */ }
  const state = ref(saved);
  preferences.set(id, state);
  return state;
}

/** 根组件和业务页面共享当前账号偏好；登出不继承上一账号的外观，也不写入任何业务或身份数据。 */
export function useAppearancePreferences() {
  const auth = useAuthStore();
  return computed<Appearance>({
    get: () => auth.user?.id ? forAccount(auth.user.id).value : "linear",
    set: value => {
      const id = auth.user?.id;
      if (!id || (value !== "classic" && value !== "linear")) return;
      forAccount(id).value = value;
      try { localStorage.setItem(storageKey(id), value); }
      catch { /* 存储不可用只影响刷新后的保留，不阻断当前界面的即时切换。 */ }
    },
  });
}
