import { apiRequest } from "./http";
import { requestPage } from "./pagination";
import type { PageResult } from "./projects";

/** 材料状态由服务端文件流程或豁免产生，编辑清单不接受手工完成状态。 */
export interface MaterialCategory { id: string; name: string; description: string; status: "ACTIVE" | "DISABLED"; revision: number }
export interface MaterialItem {
  // 上传能力由服务端按当前项目状态和材料职责计算，不能用全局管理角色替代。
  activityId: string | null; serviceId: string | null; supplementary: boolean; canUpload: boolean;
  id: string; name: string; description: string; required: boolean; categoryId: string | null; categoryName: string | null;
  workId: string | null; workName: string | null; ownerId: string | null; ownerName: string | null; dueDate: string | null;
  customModuleId?: string | null; directoryName: string; status: string; revision: number; exemptionReason: string; exemptedByName: string | null; exemptedAt: string | null;
}
export type MaterialInput = Pick<MaterialItem, "name" | "description" | "required" | "categoryId" | "workId" | "ownerId" | "dueDate" | "directoryName" | "revision" | "activityId" | "serviceId"> & { reason: string; customModuleId?:string | null };
export const materialStates: Record<string, string> = { MISSING: "未收集", UPLOADED: "已上传", PENDING: "待确认", COMPLETED: "已收集", EXEMPT: "已豁免" };
export const materialApi = {
  categories: () => apiRequest<MaterialCategory[]>("/material-categories"),
  category: (id: string | undefined, value: Omit<MaterialCategory, "id"> & { reason: string }) => apiRequest<string>(`/material-categories${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body: JSON.stringify(value) }),
  // 材料清单只读取当前显示页所需的服务端页。
  list: (project: string, page: number, pageSize = 25, customModuleId?:string,activityId?:string) => requestPage<MaterialItem>(`/projects/${project}/materials?${new URLSearchParams({...customModuleId?{customModuleId}:{},...activityId?{activityId}:{}})}`, page, pageSize),
  save: (project: string, id: string | undefined, value: MaterialInput) => apiRequest<string>(`/projects/${project}/materials${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body: JSON.stringify(value) }),
  exemption: (project: string, item: MaterialItem, enabled: boolean, reason: string) => apiRequest<void>(`/projects/${project}/materials/${item.id}/exemption?enabled=${enabled}`, { method: "POST", body: JSON.stringify({ revision: item.revision, reason }) }),
};
