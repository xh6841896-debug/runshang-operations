import { computed, reactive, watch, type Ref } from "vue";
import { useAuthStore } from "../stores/auth";

/** 表格仅保存列标识与密度，不保存行内容；显示偏好按员工及业务页面隔离。 */
export interface TableColumn { id: string; label: string; required?: boolean }
interface TablePreference { columns: string[]; density: "comfortable" | "compact" }
export function useTablePreferences(scope: string, columns: TableColumn[] | Ref<TableColumn[]>) {
  const auth = useAuthStore();
  const definitions = computed(() => Array.isArray(columns) ? columns : columns.value);
  const account = computed(() => auth.user?.id || "");
  const value = reactive<TablePreference>({ columns: [], density: "comfortable" });
  let restoring = false;
  function normalize(input: unknown) {
    const keys = Array.isArray(input) ? input : definitions.value.map(column => column.id);
    return definitions.value.filter(column => column.required || keys.includes(column.id)).map(column => column.id);
  }
  watch([account, definitions], () => {
    restoring = true;
    let saved: any;
    try { saved = account.value ? JSON.parse(localStorage.getItem(`runshang.table.v1:${account.value}:${scope}`) || "null") : null; }
    catch { /* 损坏或不可用的浏览器存储只回退显示设置，不阻断业务查询。 */ }
    value.columns = normalize(saved?.columns); value.density = saved?.density === "compact" ? "compact" : "comfortable";
    restoring = false;
  }, { immediate: true, flush: "sync" });
  watch(value, () => {
    if (restoring || !account.value) return;
    try { localStorage.setItem(`runshang.table.v1:${account.value}:${scope}`, JSON.stringify({ columns: normalize(value.columns), density: value.density })); }
    catch { /* 存储受限时当前页面仍可立即调整列。 */ }
  }, { deep: true, flush: "sync" });
  function toggle(id: string, checked: boolean) {
    if (definitions.value.find(column => column.id === id)?.required) return;
    value.columns = normalize(checked ? [...value.columns, id] : value.columns.filter(key => key !== id));
  }
  function reset() { value.columns = normalize(undefined); value.density = "comfortable"; }
  return { value, definitions, visible: computed(() => definitions.value.filter(column => value.columns.includes(column.id))), toggle, reset };
}
