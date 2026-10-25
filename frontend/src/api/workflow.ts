import { apiRequest } from "./http";

/** 全局中心只接收当前服务器分页，详情与修改仍复用原项目接口。 */
export type WorkflowKind = "activities" | "tasks" | "materials";
export interface WorkflowRecord {
  id: string; name: string; projectId: string; projectName: string; projectStatus: string; status: string;
  canManage: boolean; canExecute?: boolean; canUpload?: boolean; revision?: number; kind?: string;
  startsAt?: string; endsAt?: string; region?: string; venueDetails?: string; enabledModules?: string[];
  dueDate?: string; ownerName?: string; required?: boolean; activityName?: string; progress?: number; result?: string;
}
export interface WorkflowPage { items: WorkflowRecord[]; total: number; page: number; pageSize: number }
export interface WorkflowFilters { search?: string; status?: string; period?: string; mine?: boolean; projectId?: string; page?: number; pageSize?: number }
export const workflowApi = {
  list: (kind: WorkflowKind, filters: WorkflowFilters = {}) => {
    const query = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value !== undefined && value !== "") query.set(key, String(value)); });
    return apiRequest<WorkflowPage>(`/workflow/${kind}?${query}`);
  },
};
/** 直达原业务记录并保留页内定位，避免为同一条任务或材料另建编辑逻辑。 */
export function workflowLocation(kind: WorkflowKind, row: WorkflowRecord, activityTab = "agenda") {
  return { path: `/projects/${row.projectId}`, query: kind === "activities"
    ? { tab: "activities", activity: row.id, activityTab }
    : { tab: kind, focus: row.id } };
}
export function workflowDate(value?: string) {
  if (!value) return "未设日期";
  return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric", ...(value.includes("T") ? { hour: "2-digit", minute: "2-digit" } as const : {}), timeZone: "Asia/Shanghai" }).format(new Date(value));
}
