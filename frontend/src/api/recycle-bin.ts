import { apiRequest } from "./http";
import type { PageResult } from "./projects";

/** 回收只传记录版本，操作者与管理范围由服务端确定；不提供永久删除接口。 */
export type RecycleKind = "PROJECT" | "RESOURCE" | "PROJECT_TYPE";
export interface RecycleItem { id: string; name: string; status: string; revision: number; deletedAt: string; deletedBy: string; kind?: string; code?: string }
export const recycleApi = {
  list: (kind: RecycleKind, page: number, pageSize: number) => apiRequest<PageResult<RecycleItem>>(`/recycle-bin?kind=${kind}&page=${page}&pageSize=${pageSize}`),
  trash: (kind: RecycleKind, id: string, revision: number) => apiRequest(`/recycle-bin/${kind}/${id}/trash`, { method: "POST", body: JSON.stringify({ revision }) }),
  restore: (kind: RecycleKind, id: string, revision: number) => apiRequest(`/recycle-bin/${kind}/${id}/restore`, { method: "POST", body: JSON.stringify({ revision }) }),
};
