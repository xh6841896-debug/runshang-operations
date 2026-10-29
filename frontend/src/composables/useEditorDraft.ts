
import { translateUi } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";
import { ElMessageBox } from "element-plus";
/** 编辑器草稿仅保留于内存，离开页面与关闭窗口均提醒，保存成功后再更新基线。 */
export function useEditorDraft(value: () => unknown) {
  const baseline = ref(JSON.stringify(value()));
  const dirty = computed(() => JSON.stringify(value()) !== baseline.value);
  function reset() { baseline.value = JSON.stringify(value()); }
  async function confirmDiscard() { if (!dirty.value) return true; try { await ElMessageBox.confirm(translateUi("尚有未保存的修改，确定放弃吗？"), translateUi("离开编辑器"), { confirmButtonText: translateUi("放弃修改"), cancelButtonText: translateUi("继续编辑"), type: "warning" }); return true; } catch { return false; } }
  onBeforeRouteLeave(confirmDiscard);
  onBeforeRouteUpdate((to,from) => to.path === from.path ? true : confirmDiscard());
  function unload(event: BeforeUnloadEvent) { if (dirty.value) { event.preventDefault(); event.returnValue = ""; } }
  onMounted(() => window.addEventListener("beforeunload", unload));
  onBeforeUnmount(() => window.removeEventListener("beforeunload", unload));
  return { dirty, reset, confirmDiscard };
}
