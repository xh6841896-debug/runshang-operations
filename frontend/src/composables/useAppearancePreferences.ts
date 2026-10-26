import { readonly, ref } from "vue";

export type Appearance = "classic" | "linear";
// 管理端统一使用原系统样式；不再读取旧黑白偏好，现有页面通过同一个只读值选择经典布局。
const appearance = readonly(ref<Appearance>("classic"));
export function useAppearancePreferences() { return appearance; }
