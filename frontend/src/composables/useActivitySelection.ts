import { inject, ref, watch, type InjectionKey, type Ref } from "vue";
/** 当前活动由项目页提供并同步到地址；只保存活动标识，所有业务读取仍经服务端项目授权。 */
export const projectActivityKey: InjectionKey<Ref<string>> = Symbol("project-activity");
export function useActivitySelection(activity: Ref<string>, changed: () => void) {
  const shared = inject(projectActivityKey, ref(""));
  let initialized = false;
  watch(activity, value => { if (initialized && shared.value !== value) shared.value = value; });
  watch(shared, value => { if (initialized && activity.value !== value) { activity.value = value; changed(); } });
  return (rows: { id: string }[]) => {
    // 无效直链不能悄悄落到另一场活动；无选择时才使用第一场。
    activity.value = shared.value ? (rows.some(item => item.id === shared.value) ? shared.value : "") : rows[0]?.id || "";
    initialized = true;
    if (activity.value) shared.value = activity.value;
  };
}
