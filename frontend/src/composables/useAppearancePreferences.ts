import { computed, ref, type Ref } from "vue";
import { useAuthStore } from "../stores/auth";

export type Appearance = "classic" | "linear";
const preferences = new Map<string, Ref<Appearance>>();
const anonymous = ref<Appearance>("linear");
const storageKey = (id: string) => "runshang.appearance.v1:" + id;

/** 外观只保存一个允许的样式标识，按员工隔离；不写入项目数据或修改任何授权。 */
function forAccount(id: string | undefined): Ref<Appearance> {
  if (!id) return anonymous;
  const existing = preferences.get(id);
  if (existing) return existing;
  let saved: Appearance = "linear";
  try {
    if (localStorage.getItem(storageKey(id)) === "classic") saved = "classic";
  } catch { /* 存储不可用时仍可在当前会话切换外观。 */ }
  const state = ref(saved);
  preferences.set(id, state);
  return state;
}

/** 根组件与设置页共享同一偏好；新账号默认使用简约外观，经典外观可随时恢复。 */
export function useAppearancePreferences() {
  const auth = useAuthStore();
  const appearance = computed<Appearance>({
    get: () => forAccount(auth.user?.id).value,
    set: value => {
      if (value !== "classic" && value !== "linear") return;
      const id = auth.user?.id;
      forAccount(id).value = value;
      if (!id) return;
      try { localStorage.setItem(storageKey(id), value); }
      catch { /* 禁止本地存储不阻断即时切换，刷新后会回到默认外观。 */ }
    },
  });
  return appearance;
}
