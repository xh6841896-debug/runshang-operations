import { computed } from "vue";
import { useArtPreferences } from "./useArtPreferences";

// 默认启用原版动效，允许员工显式关闭；系统减少动态仍由 CSS 优先尊重。
export function useInterfaceMotion() {
  const preferences=useArtPreferences();
  return { motionEnabled:computed(()=>preferences.value.motion) };
}
