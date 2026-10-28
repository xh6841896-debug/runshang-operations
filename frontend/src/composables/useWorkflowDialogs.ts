import { ref } from "vue";
import { ApiError } from "../api/http";
import { focusedPage } from "../api/focused-page";
import { executionApi, type WorkKind, type WorkRecord } from "../api/execution";
import { materialApi, type MaterialItem } from "../api/materials";
import type { WorkflowRecord } from "../api/workflow";
import { useAuthStore } from "../stores/auth";

/** 聚合列表只含摘要，打开原有编辑器前读取完整授权记录，避免用缺失字段覆盖正式数据。 */
export function useWorkflowDialogs() {
  const auth = useAuthStore();
  const editing = ref<WorkRecord & Pick<WorkflowRecord, "projectId" | "projectName" | "projectStatus" | "canManage">>();
  const files = ref<MaterialItem & Pick<WorkflowRecord, "projectId" | "projectName" | "projectStatus" | "canManage">>();
  const opening = ref(false), openError = ref("");
  async function openRecord(row: WorkflowRecord, kind: "tasks" | "materials") {
    if (opening.value) return;
    const employee = auth.user?.id;
    opening.value = true; openError.value = "";
    try {
      if (kind === "tasks") {
        const result = await focusedPage(page => executionApi.work(row.projectId, row.kind as WorkKind, page, 25), 0, 25, row.id);
        const record = result.data.items.find(item => item.id === row.id);
        if (!record) throw new Error("record unavailable");
        if (employee === auth.user?.id) editing.value = { ...row, ...record };
      } else {
        const result = await focusedPage(page => materialApi.list(row.projectId, page, 25), 0, 25, row.id);
        const record = result.data.items.find(item => item.id === row.id);
        if (!record) throw new Error("record unavailable");
        if (employee === auth.user?.id) files.value = { ...row, ...record };
      }
    } catch (cause) { openError.value = cause instanceof ApiError ? cause.message : "记录已变更或不可访问，请刷新后重试。"; }
    finally { opening.value = false; }
  }
  return { editing, files, opening, openError, openRecord };
}
