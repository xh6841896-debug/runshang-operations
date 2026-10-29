import { readonly, ref } from "vue";

export type Appearance = "classic" | "linear" | "art";
// 视觉语言固定为 Art，亮暗、配色及布局由独立展示偏好管理。
const appearance = readonly(ref<Appearance>("art"));
export function useAppearancePreferences() { return appearance; }
