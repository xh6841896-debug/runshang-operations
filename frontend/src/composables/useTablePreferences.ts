import { computed, reactive, watch, type Ref } from "vue";
import { useAuthStore } from "../stores/auth";

/** 表格仅保存列标识、密度和表格外观，不保存行内容；显示偏好按员工及业务页面隔离。 */
export interface TableColumn { id: string; label: string; required?: boolean }
interface TablePreference { columns: string[]; density: "comfortable" | "compact"; stripe: boolean; border: boolean }
export function useTablePreferences(scope: string, columns: TableColumn[] | Ref<TableColumn[]>) {
  const auth = useAuthStore();
  const definitions = computed(() => Array.isArray(columns) ? columns : columns.value);
  const account = computed(() => auth.user?.id || "");
  const value = reactive<TablePreference>({ columns: [], density: "comfortable", stripe: false, border: false });
  let restoring = false;
  // 列顺序来自当前账号的显示偏好；只接受已声明列，必需列即使被手改配置也不能隐藏。
  function normalize(input: unknown) {
    const keys=Array.isArray(input)?input:definitions.value.map(column=>column.id);
    const ordered=[...new Set(keys.filter((id):id is string=>typeof id==='string'&&definitions.value.some(column=>column.id===id)))];
    for(const column of definitions.value)if(column.required&&!ordered.includes(column.id))ordered.unshift(column.id);
    return ordered;
  }

  watch([account, definitions], () => {
    restoring = true;
    let saved: any;
    try { saved = account.value ? JSON.parse(localStorage.getItem(`runshang.table.v1:${account.value}:${scope}`) || "null") : null; }
    catch { /* 损坏或不可用的浏览器存储只回退显示设置，不阻断业务查询。 */ }
    value.columns = normalize(saved?.columns); value.density = saved?.density === "compact" ? "compact" : "comfortable";
    value.stripe = saved?.stripe === true; value.border = saved?.border === true;
    restoring = false;
  }, { immediate: true, flush: "sync" });
  watch(value, () => {
    if (restoring || !account.value) return;
    try { localStorage.setItem(`runshang.table.v1:${account.value}:${scope}`, JSON.stringify({ columns: normalize(value.columns), density: value.density, stripe: value.stripe, border: value.border })); }
    catch { /* 存储受限时当前页面仍可立即调整列。 */ }
  }, { deep: true, flush: "sync" });
  function toggle(id: string, checked: boolean) {
    if (definitions.value.find(column => column.id === id)?.required) return;
    value.columns = normalize(checked ? [...value.columns, id] : value.columns.filter(key => key !== id));
  }
  function reset() { value.columns = normalize(undefined); value.density = "comfortable"; value.stripe = false; value.border = false; }
  function reorder(ids:string[]){value.columns=normalize(ids.filter(id=>value.columns.includes(id)));}
  return { value, definitions, visible: computed(() => value.columns.map(id=>definitions.value.find(column=>column.id===id)).filter((column):column is TableColumn=>!!column)), toggle, reset, reorder };
}
