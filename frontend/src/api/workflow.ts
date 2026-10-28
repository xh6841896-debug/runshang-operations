import { dateLocale } from "../locales";
// 业务日期按界面语言格式化，仍固定上海业务时区，不改变接口日期值。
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
/** 详情地址归属原业务模块；返回列表携带非敏感筛选条件，业务对象仍使用原项目标识。 */
export function workflowLocation(kind: WorkflowKind, row: WorkflowRecord, activityTab = "agenda", returnTo?: string) {
  return { path: `/${kind}/${row.projectId}/${row.id}`, query: {
    ...(kind === "activities" ? { activityTab } : kind === "tasks" ? { kind: row.kind || "TASK" } : {}),
    ...(returnTo ? { returnTo } : {}),
  } };
}
export function workflowDate(value?: string) {
  if (!value) return "未设日期";
  return new Intl.DateTimeFormat(dateLocale(), { month: "numeric", day: "numeric", ...(value.includes("T") ? { hour: "2-digit", minute: "2-digit" } as const : {}), timeZone: "Asia/Shanghai" }).format(new Date(value));
}
